import { Chess, Move, PieceSymbol } from 'chess.js';
import type { CoachHint } from '../types/chess';

const PIECE_VALUES: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// Piece-square tables from White's perspective (rank 8 at index 0 -> rank 1 at index 7)
const PAWN_PST = [
  [0,  0,  0,  0,  0,  0,  0,  0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [5,  5, 10, 25, 25, 10,  5,  5],
  [0,  0,  0, 22, 22,  0,  0,  0],
  [5, -5,-10,  0,  0,-10, -5,  5],
  [5, 10, 10,-20,-20, 10, 10,  5],
  [0,  0,  0,  0,  0,  0,  0,  0],
];

const KNIGHT_PST = [
  [-50,-40,-30,-30,-30,-30,-40,-50],
  [-40,-20,  0,  0,  0,  0,-20,-40],
  [-30,  0, 10, 15, 15, 10,  0,-30],
  [-30,  5, 15, 20, 20, 15,  5,-30],
  [-30,  0, 15, 20, 20, 15,  0,-30],
  [-30,  5, 10, 15, 15, 10,  5,-30],
  [-40,-20,  0,  5,  5,  0,-20,-40],
  [-50,-40,-30,-30,-30,-30,-40,-50],
];

const BISHOP_PST = [
  [-20,-10,-10,-10,-10,-10,-10,-20],
  [-10,  0,  0,  0,  0,  0,  0,-10],
  [-10,  0,  5, 10, 10,  5,  0,-10],
  [-10,  5,  5, 10, 10,  5,  5,-10],
  [-10,  0, 10, 10, 10, 10,  0,-10],
  [-10, 10, 10, 10, 10, 10, 10,-10],
  [-10,  5,  0,  0,  0,  0,  5,-10],
  [-20,-10,-10,-10,-10,-10,-10,-20],
];

const ROOK_PST = [
  [0,  0,  0,  0,  0,  0,  0,  0],
  [5, 10, 10, 10, 10, 10, 10,  5],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [-5,  0,  0,  0,  0,  0,  0, -5],
  [0,  0,  0,  5,  5,  0,  0,  0],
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
  [20, 30, 10,  0,  0, 10, 30, 20],
];

function getPstValue(type: PieceSymbol, color: 'w' | 'b', row: number, col: number): number {
  const r = color === 'w' ? row : 7 - row;
  switch (type) {
    case 'p': return PAWN_PST[r][col];
    case 'n': return KNIGHT_PST[r][col];
    case 'b': return BISHOP_PST[r][col];
    case 'r': return ROOK_PST[r][col];
    case 'q': return QUEEN_PST[r][col];
    case 'k': return KING_MID_PST[r][col];
  }
}

/**
 * Evaluates board score from White's perspective in centipawns.
 */
export function evaluateBoard(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -99999 : 99999;
  }
  if (chess.isDraw() || chess.isStalemate() || chess.isThreefoldRepetition() || chess.isInsufficientMaterial()) {
    return 0;
  }

  const board = chess.board();
  let score = 0;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece) continue;
      const val = PIECE_VALUES[piece.type] + getPstValue(piece.type, piece.color, r, c);
      score += piece.color === 'w' ? val : -val;
    }
  }
  return score;
}

function orderMoves(moves: Move[]): Move[] {
  return moves.sort((a, b) => {
    let scoreA = 0;
    let scoreB = 0;
    if (a.captured) scoreA += 10 * PIECE_VALUES[a.captured] - PIECE_VALUES[a.piece];
    if (b.captured) scoreB += 10 * PIECE_VALUES[b.captured] - PIECE_VALUES[b.piece];
    if (a.promotion) scoreA += PIECE_VALUES[a.promotion];
    if (b.promotion) scoreB += PIECE_VALUES[b.promotion];
    if (a.san.includes('+')) scoreA += 45;
    if (b.san.includes('+')) scoreB += 45;
    return scoreB - scoreA;
  });
}

function minimax(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizingWhite: boolean
): number {
  if (depth === 0 || chess.isGameOver()) {
    const evalScore = evaluateBoard(chess);
    // Prefer faster checkmates
    if (evalScore > 90000) return evalScore + depth * 10;
    if (evalScore < -90000) return evalScore - depth * 10;
    return evalScore;
  }

  const moves = orderMoves(chess.moves({ verbose: true }));

  if (maximizingWhite) {
    let maxEval = -Infinity;
    for (const move of moves) {
      chess.move(move);
      const ev = minimax(chess, depth - 1, alpha, beta, false);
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
      const ev = minimax(chess, depth - 1, alpha, beta, true);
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
  const moves = orderMoves(chess.moves({ verbose: true }));
  if (moves.length === 0) return null;

  const isWhite = chess.turn() === 'w';

  // Intentional club-rookie human imperfection when configured
  if (mistakeChance > 0 && Math.random() < mistakeChance) {
    const poolSize = Math.min(moves.length, 5);
    return moves[Math.floor(Math.random() * poolSize)];
  }

  let bestMove = moves[0];
  let bestScore = isWhite ? -Infinity : Infinity;
  const topCandidates: { move: Move; score: number }[] = [];

  for (const move of moves) {
    chess.move(move);
    const score = minimax(chess, Math.max(0, depth - 1), -Infinity, Infinity, !isWhite);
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

  // Slight variety among near-equal moves so games aren't identical
  const tied = topCandidates.filter((c) => Math.abs(c.score - bestScore) <= 8);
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
