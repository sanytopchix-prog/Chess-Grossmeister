import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getCurrentMonthKey, getCurrentWeekKey } from '../data/puzzles';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type { BoardTheme, LeaderboardEntry, MatchRecord, UserProgress } from '../types/chess';

const LOCAL_STORAGE_KEY = 'gm_chess_progress_v1';

export function getRankTitle(elo: number): string {
  if (elo >= 2200) return 'Гроссмейстер';
  if (elo >= 2000) return 'Международный мастер';
  if (elo >= 1800) return 'Мастер ФИДЕ';
  if (elo >= 1600) return 'КМС';
  if (elo >= 1400) return 'I разряд';
  if (elo >= 1200) return 'II разряд';
  if (elo >= 1000) return 'III разряд';
  return 'Новичок';
}

export function calculateEloDelta(playerElo: number, opponentElo: number, score: 1 | 0.5 | 0): number {
  const expected = 1 / (1 + Math.pow(10, (opponentElo - playerElo) / 400));
  const kFactor = playerElo < 1400 ? 32 : 24;
  return Math.round(kFactor * (score - expected));
}

export function clampRating(val: number): number {
  return Math.max(400, Math.min(3500, Math.round(val)));
}

export function sanitizeDisplayName(name: string): string {
  const cleaned = name.trim().replace(/\s+/g, ' ').slice(0, 40);
  return cleaned.length >= 2 ? cleaned : 'Игрок клуба';
}

export function createDefaultProgress(): UserProgress {
  return {
    uid: 'local',
    displayName: 'Гость клуба',
    email: '',
    elo: 1100,
    puzzleRating: 1100,
    wins: 0,
    losses: 0,
    draws: 0,
    solvedPuzzleIds: [],
    completedLessonIds: [],
    weeklyPeriodKey: getCurrentWeekKey(),
    weeklySolvedIds: [],
    monthlyPeriodKey: getCurrentMonthKey(),
    monthlySolvedIds: [],
    boardTheme: 'walnut',
    soundEnabled: true,
  };
}

export function normalizePeriods(p: UserProgress): UserProgress {
  const currentWeek = getCurrentWeekKey();
  const currentMonth = getCurrentMonthKey();
  let updated = { ...p };
  if (updated.weeklyPeriodKey !== currentWeek) {
    updated = { ...updated, weeklyPeriodKey: currentWeek, weeklySolvedIds: [] };
  }
  if (updated.monthlyPeriodKey !== currentMonth) {
    updated = { ...updated, monthlyPeriodKey: currentMonth, monthlySolvedIds: [] };
  }
  return updated;
}

export function loadLocalProgress(): UserProgress {
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return createDefaultProgress();
    const parsed = JSON.parse(raw) as Partial<UserProgress>;
    const merged: UserProgress = {
      ...createDefaultProgress(),
      ...parsed,
      elo: clampRating(parsed.elo ?? 1100),
      puzzleRating: clampRating(parsed.puzzleRating ?? 1100),
      solvedPuzzleIds: Array.isArray(parsed.solvedPuzzleIds) ? parsed.solvedPuzzleIds.slice(0, 200) : [],
      completedLessonIds: Array.isArray(parsed.completedLessonIds) ? parsed.completedLessonIds.slice(0, 100) : [],
      weeklySolvedIds: Array.isArray(parsed.weeklySolvedIds) ? parsed.weeklySolvedIds.slice(0, 50) : [],
      monthlySolvedIds: Array.isArray(parsed.monthlySolvedIds) ? parsed.monthlySolvedIds.slice(0, 50) : [],
    };
    return normalizePeriods(merged);
  } catch {
    return createDefaultProgress();
  }
}

export function saveLocalProgress(progress: UserProgress): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

export async function ensureUserCloudProfile(user: User, localProgress: UserProgress): Promise<UserProgress> {
  const userPath = `users/${user.uid}`;
  const lbPath = `leaderboard/${user.uid}`;

  try {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);

    const currentWeek = getCurrentWeekKey();
    const currentMonth = getCurrentMonthKey();

    if (snap.exists()) {
      const data = snap.data();
      const cloudProgress: UserProgress = normalizePeriods({
        uid: user.uid,
        displayName: sanitizeDisplayName(String(data.displayName || user.displayName || 'Игрок клуба')),
        email: String(data.email || user.email || '').slice(0, 120),
        elo: clampRating(Number(data.elo ?? 1100)),
        puzzleRating: clampRating(Number(data.puzzleRating ?? 1100)),
        wins: localProgress.wins,
        losses: localProgress.losses,
        draws: localProgress.draws,
        solvedPuzzleIds: Array.isArray(data.solvedPuzzleIds) ? data.solvedPuzzleIds.slice(0, 200) : [],
        completedLessonIds: Array.isArray(data.completedLessonIds) ? data.completedLessonIds.slice(0, 100) : [],
        weeklyPeriodKey: String(data.weeklyPeriodKey || currentWeek).slice(0, 16),
        weeklySolvedIds: Array.isArray(data.weeklySolvedIds) ? data.weeklySolvedIds.slice(0, 50) : [],
        monthlyPeriodKey: String(data.monthlyPeriodKey || currentMonth).slice(0, 16),
        monthlySolvedIds: Array.isArray(data.monthlySolvedIds) ? data.monthlySolvedIds.slice(0, 50) : [],
        boardTheme: (['walnut', 'emerald', 'slate'].includes(String(data.boardTheme))
          ? data.boardTheme
          : 'walnut') as BoardTheme,
        soundEnabled: typeof data.soundEnabled === 'boolean' ? data.soundEnabled : true,
      });

      // Pull win/loss/draw totals and authoritative admin-approved fields from leaderboard doc if present
      const lbSnap = await getDoc(doc(db, 'leaderboard', user.uid));
      if (lbSnap.exists()) {
        const lbData = lbSnap.data();
        const lbName =
          typeof lbData.displayName === 'string' && lbData.displayName.trim().length >= 2
            ? sanitizeDisplayName(lbData.displayName)
            : cloudProgress.displayName;
        const lbElo = typeof lbData.elo === 'number' ? clampRating(lbData.elo) : cloudProgress.elo;
        const lbPuzzle =
          typeof lbData.puzzleRating === 'number'
            ? clampRating(lbData.puzzleRating)
            : cloudProgress.puzzleRating;

        cloudProgress.wins = Number(lbData.wins ?? 0);
        cloudProgress.losses = Number(lbData.losses ?? 0);
        cloudProgress.draws = Number(lbData.draws ?? 0);
        cloudProgress.displayName = lbName;
        cloudProgress.elo = lbElo;
        cloudProgress.puzzleRating = lbPuzzle;

        // Reconcile private users/{uid} if admin changed rating or name on leaderboard/{uid}
        const userElo = clampRating(Number(data.elo ?? 1100));
        const userPuzzle = clampRating(Number(data.puzzleRating ?? 1100));
        if (userElo !== lbElo || userPuzzle !== lbPuzzle) {
          try {
            const syncBatch = writeBatch(db);
            syncBatch.update(userRef, {
              elo: lbElo,
              puzzleRating: lbPuzzle,
              updatedAt: serverTimestamp(),
            });
            syncBatch.update(doc(db, 'leaderboard', user.uid), {
              elo: lbElo,
              puzzleRating: lbPuzzle,
              updatedAt: serverTimestamp(),
            });
            await syncBatch.commit();
          } catch {
            // Non-fatal: next explicit sync will retry
          }
        }
      } else {
        await setDoc(doc(db, 'leaderboard', user.uid), {
          uid: user.uid,
          displayName: cloudProgress.displayName,
          rankTitle: getRankTitle(cloudProgress.elo),
          elo: cloudProgress.elo,
          puzzleRating: cloudProgress.puzzleRating,
          wins: cloudProgress.wins,
          losses: cloudProgress.losses,
          draws: cloudProgress.draws,
          puzzlesSolved: cloudProgress.solvedPuzzleIds.length,
          weeklySolved: cloudProgress.weeklySolvedIds.length,
          monthlySolved: cloudProgress.monthlySolvedIds.length,
          isPublic: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      saveLocalProgress(cloudProgress);
      return cloudProgress;
    }

    // First time login: seed cloud from local progress
    const displayName = sanitizeDisplayName(
      localProgress.displayName !== 'Гость клуба' ? localProgress.displayName : (user.displayName || 'Игрок клуба')
    );
    const normalized = normalizePeriods({
      ...localProgress,
      uid: user.uid,
      displayName,
      email: String(user.email || '').slice(0, 120),
    });

    const batch = writeBatch(db);
    batch.set(userRef, {
      uid: user.uid,
      displayName: normalized.displayName,
      email: normalized.email,
      elo: normalized.elo,
      puzzleRating: normalized.puzzleRating,
      solvedPuzzleIds: normalized.solvedPuzzleIds.slice(0, 200),
      completedLessonIds: normalized.completedLessonIds.slice(0, 100),
      weeklyPeriodKey: normalized.weeklyPeriodKey.slice(0, 16),
      weeklySolvedIds: normalized.weeklySolvedIds.slice(0, 50),
      monthlyPeriodKey: normalized.monthlyPeriodKey.slice(0, 16),
      monthlySolvedIds: normalized.monthlySolvedIds.slice(0, 50),
      boardTheme: normalized.boardTheme,
      soundEnabled: normalized.soundEnabled,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'leaderboard', user.uid), {
      uid: user.uid,
      displayName: normalized.displayName,
      rankTitle: getRankTitle(normalized.elo),
      elo: normalized.elo,
      puzzleRating: normalized.puzzleRating,
      wins: normalized.wins,
      losses: normalized.losses,
      draws: normalized.draws,
      puzzlesSolved: normalized.solvedPuzzleIds.length,
      weeklySolved: normalized.weeklySolvedIds.length,
      monthlySolved: normalized.monthlySolvedIds.length,
      isPublic: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    saveLocalProgress(normalized);
    return normalized;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${userPath} / ${lbPath}`);
  }
}

export async function syncProgressToCloud(uid: string, progress: UserProgress): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return;
  }
  const normalized = normalizePeriods(progress);
  const targetElo = clampRating(normalized.elo);
  const targetPuzzle = clampRating(normalized.puzzleRating);

  try {
    const userRef = doc(db, 'users', uid);
    const lbRef = doc(db, 'leaderboard', uid);
    const [userSnap, lbSnap] = await Promise.all([getDoc(userRef), getDoc(lbRef)]);
    if (!userSnap.exists() || !lbSnap.exists()) {
      return;
    }

    const lbData = lbSnap.data();
    const prevElo = clampRating(Number(lbData.elo ?? 1100));
    const prevPuzzle = clampRating(Number(lbData.puzzleRating ?? 1100));
    const prevWins = Math.max(0, Math.round(Number(lbData.wins ?? 0)));
    const prevLosses = Math.max(0, Math.round(Number(lbData.losses ?? 0)));
    const prevDraws = Math.max(0, Math.round(Number(lbData.draws ?? 0)));
    const prevPuzzlesSolved = Math.max(0, Math.round(Number(lbData.puzzlesSolved ?? 0)));

    // Guarantee bounded +/-200 deltas and monotonic counter steps required by security rules
    const nextElo = clampRating(Math.max(prevElo - 200, Math.min(prevElo + 200, targetElo)));
    const nextPuzzle = clampRating(Math.max(prevPuzzle - 200, Math.min(prevPuzzle + 200, targetPuzzle)));
    const nextWins = Math.max(prevWins, Math.min(prevWins + 5, Math.min(100000, Math.round(normalized.wins))));
    const nextLosses = Math.max(prevLosses, Math.min(prevLosses + 5, Math.min(100000, Math.round(normalized.losses))));
    const nextDraws = Math.max(prevDraws, Math.min(prevDraws + 5, Math.min(100000, Math.round(normalized.draws))));
    const nextPuzzlesSolved = Math.max(
      prevPuzzlesSolved,
      Math.min(prevPuzzlesSolved + 5, Math.min(100000, normalized.solvedPuzzleIds.length))
    );
    const safeName =
      typeof lbData.displayName === 'string' && lbData.displayName.trim().length >= 2
        ? sanitizeDisplayName(lbData.displayName)
        : sanitizeDisplayName(normalized.displayName);

    const batch = writeBatch(db);
    batch.update(userRef, {
      elo: nextElo,
      puzzleRating: nextPuzzle,
      solvedPuzzleIds: normalized.solvedPuzzleIds.slice(0, 200),
      completedLessonIds: normalized.completedLessonIds.slice(0, 100),
      weeklyPeriodKey: normalized.weeklyPeriodKey.slice(0, 16),
      weeklySolvedIds: normalized.weeklySolvedIds.slice(0, 50),
      monthlyPeriodKey: normalized.monthlyPeriodKey.slice(0, 16),
      monthlySolvedIds: normalized.monthlySolvedIds.slice(0, 50),
      updatedAt: serverTimestamp(),
    });
    batch.update(lbRef, {
      displayName: safeName,
      rankTitle: getRankTitle(nextElo),
      elo: nextElo,
      puzzleRating: nextPuzzle,
      wins: nextWins,
      losses: nextLosses,
      draws: nextDraws,
      puzzlesSolved: nextPuzzlesSolved,
      weeklySolved: Math.min(1000, normalized.weeklySolvedIds.length),
      monthlySolved: Math.min(1000, normalized.monthlySolvedIds.length),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid} + leaderboard/${uid}`);
  }
}

export async function updatePreferencesInCloud(
  uid: string,
  displayName: string,
  boardTheme: BoardTheme,
  soundEnabled: boolean
): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return;
  }
  const safeName = sanitizeDisplayName(displayName);
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      displayName: safeName,
      boardTheme,
      soundEnabled,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'leaderboard', uid), {
      displayName: safeName,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid} + leaderboard/${uid}`);
  }
}

export async function recordMatchInCloud(uid: string, match: Omit<MatchRecord, 'matchId' | 'uid' | 'createdAtMs'>): Promise<void> {
  if (!auth.currentUser || auth.currentUser.uid !== uid || !auth.currentUser.emailVerified) {
    return;
  }
  const matchId = `m_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  try {
    await setDoc(doc(db, 'match_history', matchId), {
      matchId,
      uid,
      opponentId: match.opponentId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64),
      opponentName: match.opponentName.slice(0, 50),
      opponentElo: clampRating(match.opponentElo),
      mode: match.mode,
      result: match.result,
      playerColor: match.playerColor,
      movesCount: Math.max(0, Math.min(1000, match.movesCount)),
      eloDelta: Math.max(-200, Math.min(200, match.eloDelta)),
      pgn: match.pgn.slice(0, 3900),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `match_history/${matchId}`);
  }
}

export async function fetchUserMatches(uid: string): Promise<MatchRecord[]> {
  try {
    const q = query(collection(db, 'match_history'), where('uid', '==', uid), limit(25));
    const snap = await getDocs(q);
    const rows: MatchRecord[] = snap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt as { toMillis?: () => number } | undefined;
      return {
        matchId: String(data.matchId || d.id),
        uid: String(data.uid),
        opponentId: String(data.opponentId),
        opponentName: String(data.opponentName),
        opponentElo: Number(data.opponentElo ?? 1000),
        mode: data.mode === 'teacher' ? 'teacher' : data.mode === 'online' ? 'online' : 'bot',
        result: (data.result === 'win' || data.result === 'loss' ? data.result : 'draw') as 'win' | 'loss' | 'draw',
        playerColor: data.playerColor === 'b' ? 'b' : 'w',
        movesCount: Number(data.movesCount ?? 0),
        eloDelta: Number(data.eloDelta ?? 0),
        pgn: String(data.pgn ?? ''),
        createdAtMs: ts && typeof ts.toMillis === 'function' ? ts.toMillis() : Date.now(),
      };
    });
    return rows.sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'match_history');
  }
}

export function subscribeLeaderboard(
  onData: (entries: LeaderboardEntry[]) => void,
  onError: (err: Error) => void
): () => void {
  const q = query(
    collection(db, 'leaderboard'),
    where('elo', '>=', 400),
    where('elo', '<=', 3500),
    orderBy('elo', 'desc'),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const list: LeaderboardEntry[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          uid: String(data.uid || d.id),
          displayName: String(data.displayName || 'Игрок'),
          rankTitle: String(data.rankTitle || getRankTitle(Number(data.elo ?? 1100))),
          elo: Number(data.elo ?? 1100),
          puzzleRating: Number(data.puzzleRating ?? 1100),
          wins: Number(data.wins ?? 0),
          losses: Number(data.losses ?? 0),
          draws: Number(data.draws ?? 0),
          puzzlesSolved: Number(data.puzzlesSolved ?? 0),
          weeklySolved: Number(data.weeklySolved ?? 0),
          monthlySolved: Number(data.monthlySolved ?? 0),
          isPublic: Boolean(data.isPublic ?? true),
        };
      });
      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'leaderboard');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}
