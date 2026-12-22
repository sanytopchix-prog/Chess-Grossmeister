import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { isNativeWebViewShell, type LocationLike } from './onlineEndpoint';

export type CheatPlayMode = 'bot' | 'teacher' | 'local' | 'online';

export interface LocalCheatState {
  freezeBot: boolean;
  weakBot: boolean;
  freezePlayerClock: boolean;
}

export const INITIAL_LOCAL_CHEAT_STATE: LocalCheatState = {
  freezeBot: false,
  weakBot: false,
  freezePlayerClock: false,
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

const PIECE_RANK_VALUE: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

/**
 * Local cheats are strictly restricted to the native Android APK shell
 * (Capacitor / Ionic WebView) and offline/local play modes — never online.
 */
export function isLocalCheatsAllowed(loc: LocationLike, playMode: CheatPlayMode): boolean {
  if (playMode === 'online') return false;
  return isNativeWebViewShell(loc);
}

function stripCastlingForSquare(castling: string, square: Square): string {
  if (castling === '-') return '-';
  let next = castling;
  if (square === 'h1') next = next.replace('K', '');
  if (square === 'a1') next = next.replace('Q', '');
  if (square === 'h8') next = next.replace('k', '');
  if (square === 'a8') next = next.replace('q', '');
  if (square === 'e1') next = next.replace('K', '').replace('Q', '');
  if (square === 'e8') next = next.replace('k', '').replace('q', '');
  return next.length > 0 ? next : '-';
}

function tryBuildFen(
  chess: Chess,
  board: ({ type: PieceSymbol; color: Color; square: Square } | null)[][],
  removedOrChangedSquare?: Square
): string | null {
  const ranks: string[] = [];
  for (let r = 0; r < 8; r++) {
    let empty = 0;
    let rankStr = '';
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (!cell) {
        empty += 1;
      } else {
        if (empty > 0) {
          rankStr += String(empty);
          empty = 0;
        }
        rankStr += cell.color === 'w' ? cell.type.toUpperCase() : cell.type;
      }
    }
    if (empty > 0) rankStr += String(empty);
    ranks.push(rankStr);
  }

  const parts = chess.fen().split(' ');
  const turn = parts[1] || 'w';
  const castling = removedOrChangedSquare
    ? stripCastlingForSquare(parts[2] || '-', removedOrChangedSquare)
    : parts[2] || '-';
  const enPassant = '-';
  const halfMove = parts[4] || '0';
  const fullMove = parts[5] || '1';
  const candidate = `${ranks.join('/')} ${turn} ${castling} ${enPassant} ${halfMove} ${fullMove}`;

  try {
    const check = new Chess(candidate);
    const all = check.board().flat().filter(Boolean);
    const whiteKings = all.filter((p) => p && p.type === 'k' && p.color === 'w').length;
    const blackKings = all.filter((p) => p && p.type === 'k' && p.color === 'b').length;
    if (whiteKings !== 1 || blackKings !== 1) return null;
    return check.fen();
  } catch {
    return null;
  }
}

/**
 * Removes the strongest non-king opponent piece while keeping a valid chess position.
 */
export function removeStrongestEnemyPiece(
  fen: string,
  playerColor: Color
): { fen: string; square: Square; piece: PieceSymbol } | null {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return null;
  }

  const enemyColor: Color = playerColor === 'w' ? 'b' : 'w';
  const board = chess.board();
  const candidates: { r: number; c: number; square: Square; piece: PieceSymbol; value: number }[] = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || p.color !== enemyColor || p.type === 'k') continue;
      candidates.push({
        r,
        c,
        square: `${FILES[c]}${8 - r}` as Square,
        piece: p.type,
        value: PIECE_RANK_VALUE[p.type],
      });
    }
  }

  // Prefer highest value piece; tie-break toward center proximity
  candidates.sort((a, b) => {
    if (b.value !== a.value) return b.value - a.value;
    const distA = Math.abs(a.c - 3.5) + Math.abs(a.r - 3.5);
    const distB = Math.abs(b.c - 3.5) + Math.abs(b.r - 3.5);
    return distA - distB;
  });

  for (const cand of candidates) {
    const clone = board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
    clone[cand.r][cand.c] = null;
    const nextFen = tryBuildFen(chess, clone, cand.square);
    if (nextFen) {
      return { fen: nextFen, square: cand.square, piece: cand.piece };
    }
  }

  return null;
}

/**
 * Promotes the most advanced player pawn into a queen while keeping a valid position.
 */
export function promotePlayerPawnToQueen(
  fen: string,
  playerColor: Color
): { fen: string; square: Square } | null {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return null;
  }

  const board = chess.board();
  const pawns: { r: number; c: number; square: Square; advancement: number }[] = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || p.color !== playerColor || p.type !== 'p') continue;
      pawns.push({
        r,
        c,
        square: `${FILES[c]}${8 - r}` as Square,
        advancement: playerColor === 'w' ? 7 - r : r,
      });
    }
  }

  pawns.sort((a, b) => b.advancement - a.advancement);

  for (const pawn of pawns) {
    const clone = board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
    clone[pawn.r][pawn.c] = { type: 'q', color: playerColor, square: pawn.square };
    const nextFen = tryBuildFen(chess, clone);
    if (nextFen) {
      return { fen: nextFen, square: pawn.square };
    }
  }

  return null;
}

/**
 * Places an extra queen for the player on the best available empty square on their half of the board.
 */
export function spawnExtraQueen(
  fen: string,
  playerColor: Color
): { fen: string; square: Square } | null {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return null;
  }

  const board = chess.board();
  const preferredRows = playerColor === 'w' ? [5, 4, 6, 7, 3, 2, 1, 0] : [2, 3, 1, 0, 4, 5, 6, 7];
  const preferredCols = [3, 4, 2, 5, 1, 6, 0, 7];

  for (const r of preferredRows) {
    for (const c of preferredCols) {
      if (board[r][c] !== null) continue;
      const square = `${FILES[c]}${8 - r}` as Square;
      const clone = board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
      clone[r][c] = { type: 'q', color: playerColor, square };
      const nextFen = tryBuildFen(chess, clone);
      if (nextFen) {
        return { fen: nextFen, square };
      }
    }
  }

  return null;
}
