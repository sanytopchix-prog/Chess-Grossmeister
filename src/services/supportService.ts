import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  SupportTicketCategory,
  SupportTicketRecord,
  SupportTicketStatus,
} from '../types/chess';
import {
  SUPPORT_CATEGORIES,
  SUPPORT_STATUSES,
  validateSupportReply,
  validateSupportTicketDraft,
  type SupportReplyDraft,
  type SupportTicketDraft,
} from '../utils/supportValidation';
import { sanitizeDisplayName } from './ratingService';

function toMillis(ts: unknown): number {
  const maybe = ts as { toMillis?: () => number } | undefined;
  return maybe && typeof maybe.toMillis === 'function' ? maybe.toMillis() : Date.now();
}

function makeDocId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function mapSupportTicket(docId: string, data: Record<string, unknown>): SupportTicketRecord {
  const rawCat = String(data.category || 'other') as SupportTicketCategory;
  const rawStatus = String(data.status || 'open') as SupportTicketStatus;
  return {
    ticketId: String(data.ticketId || docId),
    uid: String(data.uid || ''),
    displayName: String(data.displayName || 'Игрок'),
    email: String(data.email || ''),
    category: SUPPORT_CATEGORIES.includes(rawCat) ? rawCat : 'other',
    subject: String(data.subject || ''),
    message: String(data.message || ''),
    status: SUPPORT_STATUSES.includes(rawStatus) ? rawStatus : 'open',
    adminReply: String(data.adminReply || ''),
    adminReplierName: String(data.adminReplierName || ''),
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

export async function createSupportTicket(params: {
  uid: string;
  displayName: string;
  email: string;
  draft: SupportTicketDraft;
}): Promise<SupportTicketRecord> {
  const checked = validateSupportTicketDraft(params.draft);
  if (!checked.ok || !checked.sanitized) {
    throw new Error(checked.error || 'Проверьте заполнение полей обращения.');
  }

  const s = checked.sanitized;
  const ticketId = makeDocId('tkt');
  const safeName = sanitizeDisplayName(params.displayName);
  const safeEmail = (params.email || '').trim().slice(0, 120);

  try {
    await setDoc(doc(db, 'support_tickets', ticketId), {
      ticketId,
      uid: params.uid,
      displayName: safeName,
      email: safeEmail,
      category: s.category,
      subject: s.subject,
      message: s.message,
      status: 'open',
      adminReply: '',
      adminReplierName: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = Date.now();
    return {
      ticketId,
      uid: params.uid,
      displayName: safeName,
      email: safeEmail,
      category: s.category,
      subject: s.subject,
      message: s.message,
      status: 'open',
      adminReply: '',
      adminReplierName: '',
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `support_tickets/${ticketId}`);
  }
}

export async function fetchUserSupportTickets(uid: string): Promise<SupportTicketRecord[]> {
  try {
    const q = query(
      collection(db, 'support_tickets'),
      where('uid', '==', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapSupportTicket(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'support_tickets');
  }
}

export async function adminFetchAllSupportTickets(): Promise<SupportTicketRecord[]> {
  try {
    const q = query(collection(db, 'support_tickets'), limit(80));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapSupportTicket(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => {
        const order: Record<SupportTicketStatus, number> = {
          open: 0,
          answered: 1,
          closed: 2,
        };
        if (order[a.status] !== order[b.status]) return order[a.status] - order[b.status];
        return b.updatedAtMs - a.updatedAtMs;
      });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'support_tickets');
  }
}

export async function adminReplySupportTicket(params: {
  actorUid: string;
  actorName: string;
  ticketId: string;
  subject: string;
  draft: SupportReplyDraft;
}): Promise<void> {
  const checked = validateSupportReply(params.draft);
  if (!checked.ok || !checked.sanitized) {
    throw new Error(checked.error || 'Некорректный ответ.');
  }

  const s = checked.sanitized;
  const actorName = sanitizeDisplayName(params.actorName);
  const logId = makeDocId('log');
  const safeTargetId = params.ticketId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || 'ticket';
  const action = s.adminReply.length > 0 ? 'reply_support_ticket' : 'update_support_ticket';

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'support_tickets', params.ticketId), {
      status: s.status,
      adminReply: s.adminReply,
      adminReplierName: s.adminReply.length > 0 ? actorName : '',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'admin_logs', logId), {
      logId,
      actorUid: params.actorUid,
      actorName,
      action,
      targetId: safeTargetId,
      details: `«${params.subject.slice(0, 60)}» → ${s.status}`.slice(0, 240),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `support_tickets/${params.ticketId}`);
  }
}
