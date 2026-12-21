import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  FriendshipRecord,
  MatchRecord,
  SavedGameRecord,
  TimeControlId,
  TournamentFormat,
  TournamentParticipantRecord,
  TournamentRecord,
  TournamentStatus,
} from '../types/chess';
import { buildFriendshipId, sortUserPair, validateTournamentDraft, type TournamentDraft } from '../utils/clubData';
import { clampRating, sanitizeDisplayName } from './ratingService';

function toMillis(ts: unknown): number {
  const maybe = ts as { toMillis?: () => number } | undefined;
  return maybe && typeof maybe.toMillis === 'function' ? maybe.toMillis() : Date.now();
}

function makeDocId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

// --- Friendships ---

export function subscribeUserFriendships(
  uid: string,
  onData: (items: FriendshipRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'friendships'),
    where('users', 'array-contains', uid),
    limit(50)
  );

  return onSnapshot(
    q,
    (snap) => {
      const rows: FriendshipRecord[] = snap.docs.map((d) => {
        const data = d.data();
        const rawUsers = Array.isArray(data.users) ? data.users : ['', ''];
        return {
          friendshipId: String(data.friendshipId || d.id),
          users: [String(rawUsers[0] || ''), String(rawUsers[1] || '')],
          requesterUid: String(data.requesterUid || ''),
          recipientUid: String(data.recipientUid || ''),
          requesterName: String(data.requesterName || 'Игрок клуба'),
          recipientName: String(data.recipientName || 'Игрок клуба'),
          status: data.status === 'accepted' ? 'accepted' : 'pending',
          createdAtMs: toMillis(data.createdAt),
          updatedAtMs: toMillis(data.updatedAt),
        };
      });
      onData(rows.sort((a, b) => b.updatedAtMs - a.updatedAtMs));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'friendships');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function sendFriendRequest(params: {
  requesterUid: string;
  requesterName: string;
  recipientUid: string;
  recipientName: string;
}): Promise<void> {
  if (params.requesterUid === params.recipientUid) return;
  const users = sortUserPair(params.requesterUid, params.recipientUid);
  const friendshipId = buildFriendshipId(params.requesterUid, params.recipientUid);
  const path = `friendships/${friendshipId}`;
  try {
    const [reqSnap, recSnap] = await Promise.all([
      getDoc(doc(db, 'leaderboard', params.requesterUid)),
      getDoc(doc(db, 'leaderboard', params.recipientUid)),
    ]);
    const requesterName = reqSnap.exists()
      ? String(reqSnap.data().displayName || sanitizeDisplayName(params.requesterName))
      : sanitizeDisplayName(params.requesterName);
    const recipientName = recSnap.exists()
      ? String(recSnap.data().displayName || sanitizeDisplayName(params.recipientName))
      : sanitizeDisplayName(params.recipientName);
    await setDoc(doc(db, 'friendships', friendshipId), {
      friendshipId,
      users,
      requesterUid: params.requesterUid,
      recipientUid: params.recipientUid,
      requesterName,
      recipientName,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function acceptFriendRequest(friendshipId: string): Promise<void> {
  const path = `friendships/${friendshipId}`;
  try {
    await updateDoc(doc(db, 'friendships', friendshipId), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeFriendship(friendshipId: string): Promise<void> {
  const path = `friendships/${friendshipId}`;
  try {
    await deleteDoc(doc(db, 'friendships', friendshipId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Tournaments ---

export async function fetchTournaments(): Promise<TournamentRecord[]> {
  try {
    const q = query(
      collection(db, 'tournaments'),
      where('status', 'in', ['open', 'active', 'finished']),
      limit(30)
    );
    const snap = await getDocs(q);
    const rows: TournamentRecord[] = snap.docs.map((d) => {
      const data = d.data();
      const tc: TimeControlId =
        data.timeControl === 'blitz_5' || data.timeControl === 'unlimited'
          ? data.timeControl
          : 'rapid_10';
      const fmt: TournamentFormat =
        data.format === 'swiss' || data.format === 'round_robin' ? data.format : 'arena';
      const status: TournamentStatus =
        data.status === 'active' || data.status === 'finished' ? data.status : 'open';
      return {
        tournamentId: String(data.tournamentId || d.id),
        title: String(data.title || 'Турнир клуба'),
        description: String(data.description || ''),
        creatorUid: String(data.creatorUid || ''),
        creatorName: String(data.creatorName || 'Организатор'),
        timeControl: tc,
        format: fmt,
        maxPlayers: Math.max(4, Math.min(32, Number(data.maxPlayers ?? 16))),
        startDate: String(data.startDate || ''),
        status,
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
    return rows.sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'tournaments');
  }
}

export async function createTournament(params: {
  creatorUid: string;
  creatorName: string;
  draft: TournamentDraft;
}): Promise<string> {
  const checked = validateTournamentDraft(params.draft);
  if (!checked.ok || !checked.sanitized) {
    throw new Error(checked.error || 'Некорректные данные турнира.');
  }

  const tournamentId = makeDocId('t');
  const s = checked.sanitized;
  const path = `tournaments/${tournamentId}`;
  try {
    const lbSnap = await getDoc(doc(db, 'leaderboard', params.creatorUid));
    if (!lbSnap.exists()) {
      throw new Error('Профиль клуба ещё не создан. Обновите страницу и повторите попытку.');
    }
    const creatorName = String(lbSnap.data().displayName || sanitizeDisplayName(params.creatorName));
    await setDoc(doc(db, 'tournaments', tournamentId), {
      tournamentId,
      title: s.title,
      description: s.description,
      creatorUid: params.creatorUid,
      creatorName,
      timeControl: s.timeControl,
      format: s.format,
      maxPlayers: s.maxPlayers,
      startDate: s.startDate,
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return tournamentId;
  } catch (error) {
    if (error instanceof Error && error.message.includes('Профиль клуба ещё не создан')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function transitionTournamentStatus(
  tournamentId: string,
  nextStatus: 'active' | 'finished'
): Promise<void> {
  const path = `tournaments/${tournamentId}`;
  try {
    await updateDoc(doc(db, 'tournaments', tournamentId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchTournamentParticipants(
  tournamentId: string
): Promise<TournamentParticipantRecord[]> {
  const path = `tournaments/${tournamentId}/participants`;
  try {
    const q = query(collection(db, 'tournaments', tournamentId, 'participants'), limit(32));
    const snap = await getDocs(q);
    const rows: TournamentParticipantRecord[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid || d.id),
        displayName: String(data.displayName || 'Игрок клуба'),
        elo: clampRating(Number(data.elo ?? 1100)),
        joinedAtMs: toMillis(data.joinedAt),
      };
    });
    return rows.sort((a, b) => b.elo - a.elo);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function joinTournament(params: {
  tournamentId: string;
  uid: string;
  displayName: string;
  elo: number;
}): Promise<void> {
  const path = `tournaments/${params.tournamentId}/participants/${params.uid}`;
  try {
    const lbSnap = await getDoc(doc(db, 'leaderboard', params.uid));
    if (!lbSnap.exists()) {
      throw new Error('Профиль клуба ещё не создан. Откройте «Рейтинг» и повторите попытку.');
    }
    const lbData = lbSnap.data();
    const displayName = String(lbData.displayName || sanitizeDisplayName(params.displayName));
    const elo = clampRating(Number(lbData.elo ?? params.elo));
    await setDoc(doc(db, 'tournaments', params.tournamentId, 'participants', params.uid), {
      uid: params.uid,
      displayName,
      elo,
      joinedAt: serverTimestamp(),
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('Профиль клуба ещё не создан')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function leaveTournament(tournamentId: string, uid: string): Promise<void> {
  const path = `tournaments/${tournamentId}/participants/${uid}`;
  try {
    await deleteDoc(doc(db, 'tournaments', tournamentId, 'participants', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Saved Games / Annotated Studies ---

export async function fetchSavedGames(uid: string): Promise<SavedGameRecord[]> {
  try {
    const q = query(collection(db, 'saved_games'), where('uid', '==', uid), limit(40));
    const snap = await getDocs(q);
    const rows: SavedGameRecord[] = snap.docs.map((d) => {
      const data = d.data();
      return {
        gameId: String(data.gameId || d.id),
        uid: String(data.uid || uid),
        title: String(data.title || 'Сохранённая партия'),
        whiteName: String(data.whiteName || 'Белые'),
        blackName: String(data.blackName || 'Чёрные'),
        result: data.result === 'win' || data.result === 'loss' ? data.result : 'draw',
        pgn: String(data.pgn || ''),
        notes: String(data.notes || ''),
        sourceMatchId: String(data.sourceMatchId || ''),
        createdAtMs: toMillis(data.createdAt),
        updatedAtMs: toMillis(data.updatedAt),
      };
    });
    return rows.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'saved_games');
  }
}

export async function saveGameFromMatch(params: {
  uid: string;
  playerName: string;
  match: MatchRecord;
  title?: string;
  notes?: string;
}): Promise<SavedGameRecord> {
  const gameId = makeDocId('sg');
  const whiteName = params.match.playerColor === 'w' ? params.playerName : params.match.opponentName;
  const blackName = params.match.playerColor === 'b' ? params.playerName : params.match.opponentName;
  const defaultTitle = `${whiteName} — ${blackName}`;
  const title = (params.title || defaultTitle).trim().slice(0, 80);
  const safeTitle = title.length >= 2 ? title : 'Партия клуба';
  const notes = (params.notes || '').trim().slice(0, 500);
  const path = `saved_games/${gameId}`;

  const safeSourceMatchId = params.match.matchId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128);

  try {
    await setDoc(doc(db, 'saved_games', gameId), {
      gameId,
      uid: params.uid,
      title: safeTitle,
      whiteName: whiteName.slice(0, 50),
      blackName: blackName.slice(0, 50),
      result: params.match.result,
      pgn: params.match.pgn.slice(0, 3900),
      notes,
      sourceMatchId: safeSourceMatchId,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = Date.now();
    return {
      gameId,
      uid: params.uid,
      title: safeTitle,
      whiteName: whiteName.slice(0, 50),
      blackName: blackName.slice(0, 50),
      result: params.match.result,
      pgn: params.match.pgn.slice(0, 3900),
      notes,
      sourceMatchId: safeSourceMatchId,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSavedGameNotes(
  gameId: string,
  title: string,
  notes: string
): Promise<void> {
  const cleanTitle = title.trim().slice(0, 80);
  if (cleanTitle.length < 2) {
    throw new Error('Название должно содержать минимум 2 символа.');
  }
  const path = `saved_games/${gameId}`;
  try {
    await updateDoc(doc(db, 'saved_games', gameId), {
      title: cleanTitle,
      notes: notes.trim().slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSavedGame(gameId: string): Promise<void> {
  const path = `saved_games/${gameId}`;
  try {
    await deleteDoc(doc(db, 'saved_games', gameId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
