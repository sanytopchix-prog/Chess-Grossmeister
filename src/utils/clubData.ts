import { Chess } from 'chess.js';
import type {
  FriendshipRecord,
  TimeControlId,
  TournamentFormat,
  TournamentStatus,
} from '../types/chess.ts';

export interface ReplayData {
  valid: boolean;
  fens: string[];
  moves: string[];
  lastMoves: ({ from: string; to: string } | null)[];
  movePairs: { num: number; w: string; wIdx: number; b?: string; bIdx?: number }[];
}

export interface TournamentDraft {
  title: string;
  description: string;
  timeControl: TimeControlId;
  format: TournamentFormat;
  maxPlayers: number;
  startDate: string;
}

export function sortUserPair(uidA: string, uidB: string): [string, string] {
  return uidA < uidB ? [uidA, uidB] : [uidB, uidA];
}

export function buildFriendshipId(uidA: string, uidB: string): string {
  const [first, second] = sortUserPair(uidA, uidB);
  return `${first}_${second}`;
}

export function getFriendshipWithPlayer(
  friendships: FriendshipRecord[],
  currentUid: string | null,
  targetUid: string
): { record: FriendshipRecord; relation: 'friends' | 'outgoing' | 'incoming' } | null {
  if (!currentUid || currentUid === targetUid) return null;
  const id = buildFriendshipId(currentUid, targetUid);
  const record = friendships.find((f) => f.friendshipId === id);
  if (!record) return null;
  if (record.status === 'accepted') return { record, relation: 'friends' };
  if (record.requesterUid === currentUid) return { record, relation: 'outgoing' };
  return { record, relation: 'incoming' };
}

export function parsePgnReplay(pgn: string): ReplayData {
  const initialChess = new Chess();
  const initialFen = initialChess.fen();

  const cleaned = String(pgn || '').trim();
  if (!cleaned) {
    return {
      valid: true,
      fens: [initialFen],
      moves: [],
      lastMoves: [null],
      movePairs: [],
    };
  }

  try {
    const parser = new Chess();
    parser.loadPgn(cleaned);
    const verboseMoves = parser.history({ verbose: true });

    const stepper = new Chess();
    const fens: string[] = [stepper.fen()];
    const moves: string[] = [];
    const lastMoves: ({ from: string; to: string } | null)[] = [null];

    for (const mv of verboseMoves) {
      const applied = stepper.move({
        from: mv.from,
        to: mv.to,
        promotion: mv.promotion,
      });
      if (!applied) break;
      fens.push(stepper.fen());
      moves.push(applied.san);
      lastMoves.push({ from: applied.from, to: applied.to });
    }

    const movePairs: ReplayData['movePairs'] = [];
    for (let i = 0; i < moves.length; i += 2) {
      movePairs.push({
        num: i / 2 + 1,
        w: moves[i],
        wIdx: i + 1,
        b: moves[i + 1],
        bIdx: moves[i + 1] !== undefined ? i + 2 : undefined,
      });
    }

    return {
      valid: true,
      fens,
      moves,
      lastMoves,
      movePairs,
    };
  } catch {
    return {
      valid: false,
      fens: [initialFen],
      moves: [],
      lastMoves: [null],
      movePairs: [],
    };
  }
}

export function validateTournamentDraft(draft: TournamentDraft): {
  ok: boolean;
  error?: string;
  sanitized?: TournamentDraft;
} {
  const title = draft.title.trim().replace(/\s+/g, ' ');
  if (title.length < 3 || title.length > 60) {
    return { ok: false, error: 'Название турнира должно содержать от 3 до 60 символов.' };
  }

  const description = draft.description.trim().replace(/\s+/g, ' ').slice(0, 240);
  const maxPlayers = Math.round(Number(draft.maxPlayers));
  if (!Number.isFinite(maxPlayers) || maxPlayers < 4 || maxPlayers > 32) {
    return { ok: false, error: 'Количество участников должно быть от 4 до 32.' };
  }

  const startDate = draft.startDate.trim();
  if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(startDate)) {
    return { ok: false, error: 'Укажите дату проведения в формате ГГГГ-ММ-ДД.' };
  }

  const timeControl: TimeControlId =
    draft.timeControl === 'blitz_5' || draft.timeControl === 'unlimited'
      ? draft.timeControl
      : 'rapid_10';
  const format: TournamentFormat =
    draft.format === 'swiss' || draft.format === 'round_robin' ? draft.format : 'arena';

  return {
    ok: true,
    sanitized: {
      title,
      description,
      timeControl,
      format,
      maxPlayers,
      startDate,
    },
  };
}

export function formatTournamentFormatLabel(fmt: TournamentFormat): string {
  if (fmt === 'swiss') return 'Швейцарская система';
  if (fmt === 'round_robin') return 'Круговая система';
  return 'Арена';
}

export function formatTournamentStatusLabel(status: TournamentStatus): string {
  if (status === 'active') return 'Идёт сейчас';
  if (status === 'finished') return 'Завершён';
  return 'Открыта регистрация';
}

export function formatTimeControlLabel(tc: TimeControlId): string {
  if (tc === 'blitz_5') return '5 мин';
  if (tc === 'rapid_10') return '10 мин';
  return 'Без часов';
}
