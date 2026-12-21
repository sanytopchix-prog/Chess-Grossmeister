import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  AdminLogAction,
  AdminLogRecord,
  AdminRoleRecord,
  AnnouncementCategory,
  AnnouncementRecord,
  BannedUserRecord,
  TournamentStatus,
} from '../types/chess';
import {
  ANNOUNCEMENT_CATEGORIES,
  BOOTSTRAP_ADMIN_EMAIL,
  STARTER_CLUB_NEWS,
  validateAdminPlayerEdit,
  validateAnnouncementDraft,
  validateBanReason,
  type AdminPlayerEditDraft,
  type AnnouncementDraft,
} from '../utils/adminValidation';
import { clampRating, getRankTitle, sanitizeDisplayName } from './ratingService';

function toMillis(ts: unknown): number {
  const maybe = ts as { toMillis?: () => number } | undefined;
  return maybe && typeof maybe.toMillis === 'function' ? maybe.toMillis() : Date.now();
}

function makeDocId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function isBootstrapAdminEmail(email: string | null | undefined, emailVerified: boolean): boolean {
  return Boolean(emailVerified && email && email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL);
}

export async function checkUserAdminStatus(params: {
  uid: string;
  email: string | null;
  emailVerified: boolean;
}): Promise<{ isAdmin: boolean; isRootOwner: boolean }> {
  const isRootOwner = isBootstrapAdminEmail(params.email, params.emailVerified);
  if (isRootOwner) {
    return { isAdmin: true, isRootOwner: true };
  }
  if (!params.emailVerified) {
    return { isAdmin: false, isRootOwner: false };
  }
  try {
    const snap = await getDoc(doc(db, 'admins', params.uid));
    return { isAdmin: snap.exists(), isRootOwner: false };
  } catch {
    return { isAdmin: false, isRootOwner: false };
  }
}

export async function checkUserBanStatus(uid: string): Promise<BannedUserRecord | null> {
  try {
    const snap = await getDoc(doc(db, 'banned_users', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid: String(data.uid || snap.id),
      displayName: String(data.displayName || 'Игрок'),
      reason: String(data.reason || 'Доступ ограничен администратором'),
      bannedByUid: String(data.bannedByUid || ''),
      bannedByName: String(data.bannedByName || 'Администратор'),
      createdAtMs: toMillis(data.createdAt),
    };
  } catch {
    return null;
  }
}

// --- Public Club Announcements ---

export async function fetchAnnouncements(maxCount = 10): Promise<AnnouncementRecord[]> {
  try {
    const q = query(
      collection(db, 'announcements'),
      where('pinned', 'in', [true, false]),
      limit(Math.max(1, Math.min(20, maxCount)))
    );
    const snap = await getDocs(q);
    const rows: AnnouncementRecord[] = snap.docs.map((d) => {
      const data = d.data();
      const rawCat = String(data.category || 'club') as AnnouncementCategory;
      const category: AnnouncementCategory = ANNOUNCEMENT_CATEGORIES.includes(rawCat)
        ? rawCat
        : 'club';
      return {
        announcementId: String(data.announcementId || d.id),
        title: String(data.title || 'Новость'),
        body: String(data.body || ''),
        category,
        pinned: Boolean(data.pinned),
        authorUid: String(data.authorUid || ''),
        authorName: String(data.authorName || 'Администрация'),
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
    return rows.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.createdAtMs - a.createdAtMs;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'announcements');
  }
}

// --- Admin Queries ---

export async function fetchAdminRoles(): Promise<AdminRoleRecord[]> {
  try {
    const q = query(collection(db, 'admins'), limit(25));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          uid: String(data.uid || d.id),
          displayName: String(data.displayName || 'Администратор'),
          grantedByUid: String(data.grantedByUid || ''),
          createdAtMs: toMillis(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admins');
  }
}

export async function fetchBannedUsers(): Promise<BannedUserRecord[]> {
  try {
    const q = query(collection(db, 'banned_users'), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          uid: String(data.uid || d.id),
          displayName: String(data.displayName || 'Игрок'),
          reason: String(data.reason || ''),
          bannedByUid: String(data.bannedByUid || ''),
          bannedByName: String(data.bannedByName || 'Администратор'),
          createdAtMs: toMillis(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'banned_users');
  }
}

export async function fetchAdminLogs(): Promise<AdminLogRecord[]> {
  try {
    const q = query(collection(db, 'admin_logs'), limit(40));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          logId: String(data.logId || d.id),
          actorUid: String(data.actorUid || ''),
          actorName: String(data.actorName || 'Администратор'),
          action: (data.action || 'update_player') as AdminLogAction,
          targetId: String(data.targetId || ''),
          details: String(data.details || ''),
          createdAtMs: toMillis(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin_logs');
  }
}

// --- Audit Helper ---

function buildLogPayload(params: {
  actorUid: string;
  actorName: string;
  action: AdminLogAction;
  targetId: string;
  details: string;
}) {
  const logId = makeDocId('log');
  const safeTargetId = params.targetId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || 'club';
  return {
    logId,
    data: {
      logId,
      actorUid: params.actorUid,
      actorName: sanitizeDisplayName(params.actorName),
      action: params.action,
      targetId: safeTargetId,
      details: params.details.trim().slice(0, 240),
      createdAt: serverTimestamp(),
    },
  };
}

// --- Admin Mutations (with atomic Audit Log entries) ---

export async function adminUpdateLeaderboardPlayer(params: {
  actorUid: string;
  actorName: string;
  targetUid: string;
  draft: AdminPlayerEditDraft;
}): Promise<void> {
  const checked = validateAdminPlayerEdit(params.draft);
  if (!checked.ok || !checked.sanitized) {
    throw new Error(checked.error || 'Некорректные данные игрока.');
  }
  const s = checked.sanitized;
  const elo = clampRating(s.elo);
  const puzzleRating = clampRating(s.puzzleRating);
  const log = buildLogPayload({
    actorUid: params.actorUid,
    actorName: params.actorName,
    action: 'update_player',
    targetId: params.targetUid,
    details: `${s.displayName} · ELO ${elo}, задачи ${puzzleRating}${s.isPublic ? '' : ', скрыт'}`,
  });

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'leaderboard', params.targetUid), {
      displayName: s.displayName,
      elo,
      rankTitle: getRankTitle(elo),
      puzzleRating,
      isPublic: s.isPublic,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'admin_logs', log.logId), log.data);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `leaderboard/${params.targetUid}`);
  }
}

export async function adminBanUser(params: {
  actorUid: string;
  actorName: string;
  targetUid: string;
  targetName: string;
  reason: string;
}): Promise<void> {
  const checked = validateBanReason(params.reason);
  if (!checked.ok || !checked.sanitized) {
    throw new Error(checked.error || 'Укажите причину блокировки.');
  }
  const log = buildLogPayload({
    actorUid: params.actorUid,
    actorName: params.actorName,
    action: 'ban_user',
    targetId: params.targetUid,
    details: `${sanitizeDisplayName(params.targetName)}: ${checked.sanitized}`,
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'banned_users', params.targetUid), {
      uid: params.targetUid,
      displayName: sanitizeDisplayName(params.targetName),
      reason: checked.sanitized,
      bannedByUid: params.actorUid,
      bannedByName: sanitizeDisplayName(params.actorName),
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'admin_logs', log.logId), log.data);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `banned_users/${params.targetUid}`);
  }
}

export async function adminUnbanUser(params: {
  actorUid: string;
  actorName: string;
  targetUid: string;
  targetName: string;
}): Promise<void> {
  const log = buildLogPayload({
    actorUid: params.actorUid,
    actorName: params.actorName,
    action: 'unban_user',
    targetId: params.targetUid,
    details: `Снята блокировка с ${sanitizeDisplayName(params.targetName)}`,
  });

  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'banned_users', params.targetUid));
    batch.set(doc(db, 'admin_logs', log.logId), log.data);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `banned_users/${params.targetUid}`);
  }
}

export async function adminSetTournamentStatus(params: {
  actorUid: string;
  actorName: string;
  tournamentId: string;
  title: string;
  status: TournamentStatus;
}): Promise<void> {
  const log = buildLogPayload({
    actorUid: params.actorUid,
    actorName: params.actorName,
    action: 'update_tournament',
    targetId: params.tournamentId,
    details: `«${params.title.slice(0, 60)}» → ${params.status}`,
  });

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'tournaments', params.tournamentId), {
      status: params.status,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'admin_logs', log.logId), log.data);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tournaments/${params.tournamentId}`);
  }
}

export async function adminDeleteTournament(params: {
  actorUid: string;
  actorName: string;
  tournamentId: string;
  title: string;
}): Promise<void> {
  const log = buildLogPayload({
    actorUid: params.actorUid,
    actorName: params.actorName,
    action: 'delete_tournament',
    targetId: params.tournamentId,
    details: `Удалён турнир «${params.title.slice(0, 60)}»`,
  });

  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'tournaments', params.tournamentId));
    batch.set(doc(db, 'admin_logs', log.logId), log.data);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `tournaments/${params.tournamentId}`);
  }
}

export async function adminRemoveParticipant(params: {
  actorUid: string;
  actorName: string;
  tournamentId: string;
  participantUid: string;
  participantName: string;
}): Promise<void> {
  const log = buildLogPayload({
    actorUid: params.actorUid,
    actorName: params.actorName,
    action: 'remove_participant',
    targetId: params.participantUid,
    details: `Исключён ${sanitizeDisplayName(params.participantName)} из ${params.tournamentId}`,
  });

  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'tournaments', params.tournamentId, 'participants', params.participantUid));
    batch.set(doc(db, 'admin_logs', log.logId), log.data);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.DELETE,
      `tournaments/${params.tournamentId}/participants/${params.participantUid}`
    );
  }
}

export async function adminCreateAnnouncement(params: {
  actorUid: string;
  actorName: string;
  draft: AnnouncementDraft;
}): Promise<void> {
  const checked = validateAnnouncementDraft(params.draft);
  if (!checked.ok || !checked.sanitized) {
    throw new Error(checked.error || 'Некорректные данные объявления.');
  }
  const s = checked.sanitized;
  const announcementId = makeDocId('ann');
  const log = buildLogPayload({
    actorUid: params.actorUid,
    actorName: params.actorName,
    action: 'create_announcement',
    targetId: announcementId,
    details: `«${s.title}»${s.pinned ? ' (закреплено)' : ''}`,
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'announcements', announcementId), {
      announcementId,
      title: s.title,
      body: s.body,
      category: s.category,
      pinned: s.pinned,
      authorUid: params.actorUid,
      authorName: sanitizeDisplayName(params.actorName),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'admin_logs', log.logId), log.data);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `announcements/${announcementId}`);
  }
}

export async function adminUpdateAnnouncement(params: {
  actorUid: string;
  actorName: string;
  announcementId: string;
  draft: AnnouncementDraft;
}): Promise<void> {
  const checked = validateAnnouncementDraft(params.draft);
  if (!checked.ok || !checked.sanitized) {
    throw new Error(checked.error || 'Некорректные данные новости.');
  }
  const s = checked.sanitized;
  const log = buildLogPayload({
    actorUid: params.actorUid,
    actorName: params.actorName,
    action: 'update_announcement',
    targetId: params.announcementId,
    details: `Обновлена новость «${s.title}»`,
  });

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'announcements', params.announcementId), {
      title: s.title,
      body: s.body,
      category: s.category,
      pinned: s.pinned,
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'admin_logs', log.logId), log.data);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `announcements/${params.announcementId}`);
  }
}

export async function adminPublishStarterNews(params: {
  actorUid: string;
  actorName: string;
}): Promise<void> {
  const batch = writeBatch(db);
  const authorName = sanitizeDisplayName(params.actorName);
  try {
    for (const draft of STARTER_CLUB_NEWS) {
      const checked = validateAnnouncementDraft(draft);
      if (!checked.ok || !checked.sanitized) continue;
      const s = checked.sanitized;
      const announcementId = makeDocId('ann');
      batch.set(doc(db, 'announcements', announcementId), {
        announcementId,
        title: s.title,
        body: s.body,
        category: s.category,
        pinned: s.pinned,
        authorUid: params.actorUid,
        authorName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const log = buildLogPayload({
      actorUid: params.actorUid,
      actorName: authorName,
      action: 'create_announcement',
      targetId: 'starter_news',
      details: `Опубликованы стартовые новости (${STARTER_CLUB_NEWS.length})`,
    });
    batch.set(doc(db, 'admin_logs', log.logId), log.data);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'announcements');
  }
}

export async function adminToggleAnnouncementPin(params: {
  announcementId: string;
  pinned: boolean;
}): Promise<void> {
  try {
    await updateDoc(doc(db, 'announcements', params.announcementId), {
      pinned: params.pinned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `announcements/${params.announcementId}`);
  }
}

export async function adminDeleteAnnouncement(params: {
  actorUid: string;
  actorName: string;
  announcementId: string;
  title: string;
}): Promise<void> {
  const log = buildLogPayload({
    actorUid: params.actorUid,
    actorName: params.actorName,
    action: 'delete_announcement',
    targetId: params.announcementId,
    details: `Удалено «${params.title.slice(0, 60)}»`,
  });

  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'announcements', params.announcementId));
    batch.set(doc(db, 'admin_logs', log.logId), log.data);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `announcements/${params.announcementId}`);
  }
}

export async function rootGrantAdmin(params: {
  actorUid: string;
  actorName: string;
  targetUid: string;
  targetName: string;
}): Promise<void> {
  const log = buildLogPayload({
    actorUid: params.actorUid,
    actorName: params.actorName,
    action: 'grant_admin',
    targetId: params.targetUid,
    details: `Выданы права администратора: ${sanitizeDisplayName(params.targetName)}`,
  });

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'admins', params.targetUid), {
      uid: params.targetUid,
      displayName: sanitizeDisplayName(params.targetName),
      grantedByUid: params.actorUid,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'admin_logs', log.logId), log.data);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `admins/${params.targetUid}`);
  }
}

export async function rootRevokeAdmin(params: {
  actorUid: string;
  actorName: string;
  targetUid: string;
  targetName: string;
}): Promise<void> {
  const log = buildLogPayload({
    actorUid: params.actorUid,
    actorName: params.actorName,
    action: 'revoke_admin',
    targetId: params.targetUid,
    details: `Сняты права администратора: ${sanitizeDisplayName(params.targetName)}`,
  });

  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'admins', params.targetUid));
    batch.set(doc(db, 'admin_logs', log.logId), log.data);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admins/${params.targetUid}`);
  }
}
