import { Chess, type Move, type PieceSymbol } from 'chess.js';
import type { CoachHint } from '../types/chess.ts';

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 335,
  r: 500,
  q: 900,
  k: 20000,
};

// Piece-square tables from White's perspective (rank 8 at index 0 -> rank 1 at index 7)
const PAWN_PST = [
  [0,  0,  0,  0,  0,  0,  0,  0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [10, 10, 22, 32, 32, 22, 10, 10],
  [5,  5, 12, 28, 28, 12,  5,  5],
  [0,  0,  4, 24, 24,  4,  0,  0],
  [5, -5,-10,  2,  2,-10, -5,  5],
  [5, 10, 10,-20,-20, 10, 10,  5],
  [0,  0,  0,  0,  0,  0,  0,  0],
];

const KNIGHT_PST = [
  [-50,-40,-30,-30,-30,-30,-40,-50],
  [-40,-20,  0,  0,  0,  0,-20,-40],
  [-30,  0, 12, 16, 16, 12,  0,-30],
  [-30,  5, 16, 22, 22, 16,  5,-30],
  [-30,  0, 16, 22, 22, 16,  0,-30],
  [-30,  5, 12, 16, 16, 12,  5,-30],
  [-40,-20,  0,  5,  5,  0,-20,-40],
  [-50,-40,-30,-30,-30,-30,-40,-50],
];

const BISHOP_PST = [
  [-20,-10,-10,-10,-10,-10,-10,-20],
  [-10,  0,  0,  0,  0,  0,  0,-10],
  [-10,  0,  6, 12, 12,  6,  0,-10],
  [-10,  5,  6, 12, 12,  6,  5,-10],
  [-10,  0, 12, 12, 12, 12,  0,-10],
  [-10, 10, 10, 10, 10, 10, 10,-10],
  [-10,  5,  0,  0,  0,  0,  5,-10],
  [-20,-10,-10,-10,-10,-10,-10,-20],
];

const ROOK_PST = [
  [0,  0,  0,  0,  0,  0,  0,  0],
  [6, 12, 12, 12, 12, 12, 12,  6],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [0,  0,  0,  6,  6,  0,  0,  0],
];

const QUEEN_PST = [
  [-20,-10,-10, -5, -5,-10,-10,-20],
  [-10,  0,  0,  0,  0,  0,  0,-10],
  [-10,  0,  5,  5,  5,  5,  0,-10],
  [-5,  0,  5,  5,  5,  5,  0, -5],
  [0,  0,  5,  5,  5,  5,  0, -5],
  [-10,  5,  5,  5,  5,  5,  0,-10],
  [-10,  0,  5,  0,  0,  0,  0,-10],
  [-20,-10,-10, -5, -5,-10,-10,-20],
];

const KING_MID_PST = [
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-30,-40,-40,-50,-50,-40,-40,-30],
  [-20,-30,-30,-40,-40,-30,-30,-20],
  [-10,-20,-20,-20,-20,-20,-20,-10],
  [20, 20,  0,  0,  0,  0, 20, 20],
  [20, 32, 12,  0,  0, 12, 32, 20],
];

const KING_END_PST = [
  [-50,-40,-30,-20,-20,-30,-40,-50],
  [-30,-20,-10,  0,  0,-10,-20,-30],
  [-30,-10, 20, 30, 30, 20,-10,-30],
  [-30,-10, 30, 42, 42, 30,-10,-30],
  [-30,-10, 30, 42, 42, 30,-10,-30],
  [-30,-10, 20, 30, 30, 20,-10,-30],
  [-30,-30,  0,  0,  0,  0,-30,-30],
  [-50,-30,-30,-30,-30,-30,-30,-50],
];

// Compact opening book keyed by piece placement + turn for natural variety & faster play
const OPENING_BOOK: Record<string, string[]> = {
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w': ['e2e4', 'd2d4', 'c2c4', 'g1f3'],
  'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b': ['e7e5', 'c7c5', 'e7e6', 'c7c6'],
  'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b': ['d7d5', 'g8f6', 'e7e6'],
  'rnbqkbnr/pppppppp/8/8/2P5/8/PP1PPPPP/RNBQKBNR b': ['e7e5', 'c7c5', 'g8f6'],
  'rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b': ['d7d5', 'g8f6', 'c7c5'],
  'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w': ['g1f3', 'f1c4', 'b1c3'],
  'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w': ['g1f3', 'b1c3', 'c2c3'],
  'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b': ['b8c6', 'g8f6', 'd7d6'],
  'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w': ['f1b5', 'f1c4', 'd2d4'],
  'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R b': ['f8c5', 'g8f6'],
  'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b': ['a7a6', 'g8f6'],
  'rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w': ['c2c4', 'g1f3', 'c1f4'],
  'rnbqkbnr/ppp1pppp/8/3p4/2PP4/8/PP2PPPP/RNBQKBNR b': ['e7e6', 'c7c6', 'd5c4'],
};

function getOpeningKey(fen: string): string {
  const parts = fen.split(' ');
  return `${parts[0]} ${parts[1]}`;
}

export function isBookMove(fen: string, fromToUci: string): boolean {
  const list = OPENING_BOOK[getOpeningKey(fen)];
  if (!list) return false;
  return list.includes(fromToUci.slice(0, 4));
}

function getPstValue(
  type: PieceSymbol,
  color: 'w' | 'b',
  row: number,
  col: number,
  endgameWeight: number
): number {
  const r = color === 'w' ? row : 7 - row;
  switch (type) {
    case 'p': return PAWN_PST[r][col];
    case 'n': return KNIGHT_PST[r][col];
    case 'b': return BISHOP_PST[r][col];
    case 'r': return ROOK_PST[r][col];
    case 'q': return QUEEN_PST[r][col];
    case 'k': {
      const mid = KING_MID_PST[r][col];
      const end = KING_END_PST[r][col];
      return Math.round(mid * (1 - endgameWeight) + end * endgameWeight);
    }
  }
}

/**
 * Evaluates board score from White's perspective in centipawns.
 */
export function evaluateBoard(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -99999 : 99999;
  }
  if (
    chess.isDraw() ||
    chess.isStalemate() ||
    chess.isThreefoldRepetition() ||
    chess.isInsufficientMaterial()
  ) {
    return 0;
  }

  const board = chess.board();
  let nonPawnMaterial = 0;
  let whiteBishops = 0;
  let blackBishops = 0;
  const whitePawnFiles = [0, 0, 0, 0, 0, 0, 0, 0];
  const blackPawnFiles = [0, 0, 0, 0, 0, 0, 0, 0];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece) continue;
      if (piece.type !== 'p' && piece.type !== 'k') {
        nonPawnMaterial += PIECE_VALUES[piece.type];
      }
      if (piece.type === 'b') {
        if (piece.color === 'w') whiteBishops += 1;
        else blackBishops += 1;
      } else if (piece.type === 'p') {
        if (piece.color === 'w') whitePawnFiles[c] += 1;
        else blackPawnFiles[c] += 1;
      }
    }
  }

  // Smooth endgame phase interpolation (0 = full middlegame, 1 = pure pawn endgame)
  const endgameWeight = Math.max(0, Math.min(1, 1 - nonPawnMaterial / 5200));

  let score = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece) continue;
      let val = PIECE_VALUES[piece.type] + getPstValue(piece.type, piece.color, r, c, endgameWeight);

      // Small open-file bonus for rooks
      if (piece.type === 'r') {
        const ownPawns = piece.color === 'w' ? whitePawnFiles[c] : blackPawnFiles[c];
        const oppPawns = piece.color === 'w' ? blackPawnFiles[c] : whitePawnFiles[c];
        if (ownPawns === 0 && oppPawns === 0) val += 18;
        else if (ownPawns === 0) val += 10;
      }

      score += piece.color === 'w' ? val : -val;
    }
  }

  // Bishop pair bonus
  if (whiteBishops >= 2) score += 28;
  if (blackBishops >= 2) score -= 28;

  // Mild doubled-pawn penalty
  for (let c = 0; c < 8; c++) {
    if (whitePawnFiles[c] > 1) score -= (whitePawnFiles[c] - 1) * 14;
    if (blackPawnFiles[c] > 1) score += (blackPawnFiles[c] - 1) * 14;
  }

  return score;
}

function scoreMoveOrder(m: Move): number {
  let s = 0;
  if (m.captured) s += 10 * PIECE_VALUES[m.captured] - PIECE_VALUES[m.piece];
  if (m.promotion) s += PIECE_VALUES[m.promotion] + 100;
  if (m.san.includes('#')) s += 50000;
  else if (m.san.includes('+')) s += 55;
  if (m.flags.includes('k') || m.flags.includes('q')) s += 45;
  if (m.to === 'd4' || m.to === 'd5' || m.to === 'e4' || m.to === 'e5') s += 12;
  return s;
}

function orderMoves(moves: Move[]): Move[] {
  return moves.sort((a, b) => scoreMoveOrder(b) - scoreMoveOrder(a));
}

function quiescence(
  chess: Chess,
  alpha: number,
  beta: number,
  maximizingWhite: boolean,
  qDepth: number
): number {
  const standPat = evaluateBoard(chess);
  if (qDepth === 0 || chess.isGameOver()) return standPat;

  if (maximizingWhite) {
    if (standPat >= beta) return beta;
    if (standPat > alpha) alpha = standPat;
  } else {
    if (standPat <= alpha) return alpha;
    if (standPat < beta) beta = standPat;
  }

  const captures = orderMoves(
    chess.moves({ verbose: true }).filter((m) => Boolean(m.captured || m.promotion))
  );

  for (const move of captures) {
    chess.move(move);
    const score = quiescence(chess, alpha, beta, !maximizingWhite, qDepth - 1);
    chess.undo();

    if (maximizingWhite) {
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    } else {
      if (score <= alpha) return alpha;
      if (score < beta) beta = score;
    }
  }
  return maximizingWhite ? alpha : beta;
}

function minimax(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizingWhite: boolean,
  useQuiescence: boolean,
  deadlineMs: number,
  nodes: { count: number }
): number {
  nodes.count += 1;
  if (chess.isGameOver()) {
    const evalScore = evaluateBoard(chess);
    if (evalScore > 90000) return evalScore + depth * 10;
    if (evalScore < -90000) return evalScore - depth * 10;
    return evalScore;
  }

  if (depth === 0 || (nodes.count % 128 === 0 && Date.now() >= deadlineMs)) {
    return useQuiescence && Date.now() < deadlineMs
      ? quiescence(chess, alpha, beta, maximizingWhite, 2)
      : evaluateBoard(chess);
  }

  const moves = orderMoves(chess.moves({ verbose: true }));

  if (maximizingWhite) {
    let maxEval = -Infinity;
    for (const move of moves) {
      chess.move(move);
      const ev = minimax(chess, depth - 1, alpha, beta, false, useQuiescence, deadlineMs, nodes);
      chess.undo();
      if (ev > maxEval) maxEval = ev;
      if (ev > alpha) alpha = ev;
      if (beta <= alpha) break;
    }
    return maxEval;
  } else {
    let minEval = Infinity;
    for (const move of moves) {
      chess.move(move);
      const ev = minimax(chess, depth - 1, alpha, beta, true, useQuiescence, deadlineMs, nodes);
      chess.undo();
      if (ev < minEval) minEval = ev;
      if (ev < beta) beta = ev;
      if (beta <= alpha) break;
    }
    return minEval;
  }
}

export function selectBotMove(fen: string, depth: number, mistakeChance: number): Move | null {
  const chess = new Chess(fen);
  const legalMoves = chess.moves({ verbose: true });
  if (legalMoves.length === 0) return null;

  const isWhite = chess.turn() === 'w';
  const clampedDepth = Math.max(1, Math.min(4, Math.round(depth)));
  const useQuiescence = clampedDepth >= 2;

  // Book move lookup for stronger, varied openings (skip if bot intentionally blunder-prone on random roll)
  const bookMoves = OPENING_BOOK[getOpeningKey(fen)];
  if (bookMoves && Math.random() >= mistakeChance * 0.6) {
    const validBook = legalMoves.filter((m) => bookMoves.includes(`${m.from}${m.to}`));
    if (validBook.length > 0) {
      return validBook[Math.floor(Math.random() * validBook.length)];
    }
  }

  const moves = orderMoves(legalMoves);

  // If the bot makes a human-like mistake, evaluate at depth 1 and pick from genuinely weaker/mid moves
  // (Fixes previous bug where picking from top-5 orderMoves accidentally picked strong captures!)
  if (mistakeChance > 0 && Math.random() < mistakeChance && moves.length > 1) {
    const quickScored = moves.map((move) => {
      chess.move(move);
      const s = evaluateBoard(chess);
      chess.undo();
      return { move, score: isWhite ? s : -s };
    });
    quickScored.sort((a, b) => b.score - a.score);

    // Avoid hanging mate immediately unless bot is very weak
    const startIdx = 1;
    const endIdx = Math.min(
      quickScored.length,
      clampedDepth === 1 ? Math.max(4, Math.ceil(quickScored.length * 0.65)) : Math.max(3, Math.min(7, quickScored.length))
    );
    const pool = quickScored.slice(startIdx, endIdx);
    if (pool.length > 0) {
      return pool[Math.floor(Math.random() * pool.length)].move;
    }
    return quickScored[quickScored.length - 1].move;
  }

  const budgetMs = clampedDepth >= 4 ? 1100 : clampedDepth === 3 ? 650 : 350;
  const deadlineMs = Date.now() + budgetMs;
  const nodes = { count: 0 };

  let bestMove = moves[0];
  let bestScore = isWhite ? -Infinity : Infinity;
  const topCandidates: { move: Move; score: number }[] = [];

  for (const move of moves) {
    if (topCandidates.length > 0 && Date.now() >= deadlineMs) break;
    chess.move(move);
    const score = minimax(
      chess,
      Math.max(0, clampedDepth - 1),
      -Infinity,
      Infinity,
      !isWhite,
      useQuiescence,
      deadlineMs,
      nodes
    );
    chess.undo();

    topCandidates.push({ move, score });

    if (isWhite) {
      if (score > bestScore) {
        bestScore = score;
        bestMove = move;
      }
    } else {
      if (score < bestScore) {
        bestScore = score;
        bestMove = move;
      }
    }
  }

  // Natural variety among virtually equal lines
  const tolerance = clampedDepth >= 3 ? 6 : 12;
  const tied = topCandidates.filter((c) => Math.abs(c.score - bestScore) <= tolerance);
  if (tied.length > 1) {
    return tied[Math.floor(Math.random() * tied.length)].move;
  }
  return bestMove;
}

const PIECE_NAMES_RU: Record<PieceSymbol, string> = {
  p: 'пешку',
  n: 'коня',
  b: 'слона',
  r: 'ладью',
  q: 'ферзя',
  k: 'короля',
};

export function analyzeCoachHint(fen: string): CoachHint | null {
  const chess = new Chess(fen);
  const moves = orderMoves(chess.moves({ verbose: true }));
  if (moves.length === 0) return null;

  const best = selectBotMove(fen, 3, 0);
  if (!best) return null;

  const reasons: string[] = [];
  if (best.san.includes('#')) {
    reasons.push('Этот ход ставит немедленный мат королю соперника.');
  } else if (best.san.includes('+')) {
    reasons.push('Шах нарушает координацию соперника и даёт вам темп.');
  }

  if (best.captured) {
    reasons.push(`Выгодное взятие (${PIECE_NAMES_RU[best.captured]}) усиливает материальный перевес.`);
  }
  if (best.flags.includes('k') || best.flags.includes('q')) {
    reasons.push('Рокировка уводит короля в безопасность и соединяет ладьи.');
  }
  if (best.promotion) {
    reasons.push('Превращение пешки приносит решающее усиление в партии.');
  }

  const centerSquares = new Set(['d4', 'd5', 'e4', 'e5', 'c4', 'c5', 'f4', 'f5']);
  if (reasons.length === 0) {
    if (centerSquares.has(best.to)) {
      reasons.push(`Ход ${best.san} укрепляет контроль над центром доски.`);
    } else if (best.piece === 'n' || best.piece === 'b') {
      reasons.push(`Развитие лёгкой фигуры на ${best.to} повышает активность вашей позиции.`);
    } else {
      reasons.push(`Ход ${best.san} улучшает координацию фигур и готовит план атаки.`);
    }
  }

  return {
    from: best.from,
    to: best.to,
    san: best.san,
    reason: reasons.join(' '),
  };
}
