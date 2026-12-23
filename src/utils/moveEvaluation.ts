import { Chess, type Color, type Move, type PieceSymbol } from 'chess.js';
import { evaluateBoard, isBookMove } from '../engine/chessAI.ts';

export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder';

export interface MoveBadgeMeta {
  kind: MoveClassification;
  symbol: string;
  label: string;
  colorHex: string;
  tintRgba: string;
  ringColor: string;
  priority: number;
}

export const MOVE_CLASSIFICATION_META: Record<MoveClassification, MoveBadgeMeta> = {
  brilliant: {
    kind: 'brilliant',
    symbol: '!!',
    label: 'Бриллиантовый ход',
    colorHex: '#26C2A3',
    tintRgba: 'rgba(38, 194, 163, 0.38)',
    ringColor: 'rgba(38, 194, 163, 0.9)',
    priority: 100,
  },
  great: {
    kind: 'great',
    symbol: '!',
    label: 'Сильный ход',
    colorHex: '#5B8BBF',
    tintRgba: 'rgba(91, 139, 191, 0.38)',
    ringColor: 'rgba(91, 139, 191, 0.9)',
    priority: 90,
  },
  best: {
    kind: 'best',
    symbol: '★',
    label: 'Лучший ход',
    colorHex: '#81B64C',
    tintRgba: 'rgba(129, 182, 76, 0.34)',
    ringColor: 'rgba(129, 182, 76, 0.85)',
    priority: 80,
  },
  excellent: {
    kind: 'excellent',
    symbol: '✓',
    label: 'Отличный ход',
    colorHex: '#96BC4B',
    tintRgba: 'rgba(150, 188, 75, 0.28)',
    ringColor: 'rgba(150, 188, 75, 0.72)',
    priority: 70,
  },
  good: {
    kind: 'good',
    symbol: '●',
    label: 'Хороший ход',
    colorHex: '#96AF8B',
    tintRgba: 'rgba(150, 175, 139, 0.24)',
    ringColor: 'rgba(150, 175, 139, 0.6)',
    priority: 60,
  },
  book: {
    kind: 'book',
    symbol: 'B',
    label: 'Теория',
    colorHex: '#A88865',
    tintRgba: 'rgba(168, 136, 101, 0.30)',
    ringColor: 'rgba(168, 136, 101, 0.75)',
    priority: 50,
  },
  inaccuracy: {
    kind: 'inaccuracy',
    symbol: '?!',
    label: 'Неточность',
    colorHex: '#F7C631',
    tintRgba: 'rgba(247, 198, 49, 0.30)',
    ringColor: 'rgba(247, 198, 49, 0.85)',
    priority: 40,
  },
  mistake: {
    kind: 'mistake',
    symbol: '?',
    label: 'Ошибка',
    colorHex: '#E58F2A',
    tintRgba: 'rgba(229, 143, 42, 0.34)',
    ringColor: 'rgba(229, 143, 42, 0.88)',
    priority: 30,
  },
  blunder: {
    kind: 'blunder',
    symbol: '??',
    label: 'Зевок',
    colorHex: '#CA3431',
    tintRgba: 'rgba(202, 52, 49, 0.40)',
    ringColor: 'rgba(202, 52, 49, 0.92)',
    priority: 20,
  },
};

export type MoveFxKind = 'capture' | 'castle' | 'promote' | 'check' | null;

export interface BoardMoveAnnotation {
  from: string;
  to: string;
  san: string;
  classification: MoveClassification;
  fx: MoveFxKind;
  moveKey: string;
}

const MATERIAL_VALUES: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

export interface ClassifyMoveInput {
  moverColor: Color;
  evalBeforeWhiteCp: number;
  evalAfterWhiteCp: number;
  ply: number;
  isBook: boolean;
  isCheckmate: boolean;
  isCheck: boolean;
  isCapture: boolean;
  isPromotion: boolean;
  isSacrifice: boolean;
  matchesBestMove: boolean;
}

/**
 * Pure Chess.com-style move quality classifier using centipawn loss
 * and tactical indicators (book, sacrifice, checkmate, check, promotion).
 */
export function classifyMoveFromEval(input: ClassifyMoveInput): MoveClassification {
  if (input.isBook && input.ply <= 10) return 'book';

  const beforeMover = input.moverColor === 'w' ? input.evalBeforeWhiteCp : -input.evalBeforeWhiteCp;
  const afterMover = input.moverColor === 'w' ? input.evalAfterWhiteCp : -input.evalAfterWhiteCp;
  const cpLoss = Math.max(0, beforeMover - afterMover);
  const evalGain = afterMover - beforeMover;

  if (input.isCheckmate) {
    return input.isSacrifice ? 'brilliant' : 'great';
  }

  // Brilliant: genuine sacrifice that keeps or boosts advantage (or leads to mate)
  if (input.isSacrifice && cpLoss <= 55 && afterMover >= -20) {
    return 'brilliant';
  }

  // Great: sharp forcing move or best move producing a big swing
  if (
    (input.matchesBestMove || cpLoss <= 15) &&
    (evalGain >= 130 || (input.isPromotion && cpLoss <= 20) || (input.isCheck && afterMover >= 180 && beforeMover < 180))
  ) {
    return 'great';
  }

  if (input.matchesBestMove || cpLoss <= 18) return 'best';
  if (cpLoss <= 45) return 'excellent';
  if (cpLoss <= 95) return 'good';
  if (cpLoss <= 190) return 'inaccuracy';
  if (cpLoss <= 340) return 'mistake';
  return 'blunder';
}

export function detectMoveFx(move: Pick<Move, 'san' | 'captured' | 'flags' | 'promotion'>): MoveFxKind {
  if (move.san.includes('#') || move.san.includes('+')) return 'check';
  if (move.promotion) return 'promote';
  if (move.flags.includes('k') || move.flags.includes('q')) return 'castle';
  if (move.captured) return 'capture';
  return null;
}

/**
 * Checks whether a move leaves the moved piece hanging (en prise) to a cheaper enemy piece
 * or sacrifices material for a tactical continuation.
 */
function detectPieceSacrifice(afterChess: Chess, move: Move): boolean {
  if (move.piece === 'p' || move.piece === 'k') return false;
  const movedValue = MATERIAL_VALUES[move.piece];
  const capturedValue = move.captured ? MATERIAL_VALUES[move.captured] : 0;

  // Immediate checkmate or big piece capture is only a sacrifice if enemy could recapture for net gain
  const oppMoves = afterChess.moves({ verbose: true });
  const recaptures = oppMoves.filter((m) => m.to === move.to && Boolean(m.captured));
  if (recaptures.length === 0) return false;

  const cheapestAttacker = recaptures.reduce(
    (min, m) => Math.min(min, MATERIAL_VALUES[m.piece]),
    Infinity
  );

  // Moved piece is strictly more valuable than what it captured AND can be taken by opponent
  if (movedValue >= 3 && movedValue - capturedValue >= 2) {
    return cheapestAttacker <= movedValue;
  }
  return false;
}

function shallowEvalWhiteCp(chess: Chess): number {
  if (chess.isGameOver()) return evaluateBoard(chess);
  // 1-ply capture check to avoid horizon blunders when scoring candidate moves
  const standPat = evaluateBoard(chess);
  const isWhite = chess.turn() === 'w';
  const forcing = chess
    .moves({ verbose: true })
    .filter((m) => Boolean(m.captured || m.promotion || m.san.includes('#')))
    .slice(0, 8);

  if (forcing.length === 0) return standPat;

  let best = standPat;
  for (const m of forcing) {
    chess.move(m);
    const score = evaluateBoard(chess);
    chess.undo();
    if (isWhite ? score > best : score < best) {
      best = score;
    }
  }
  return best;
}

/**
 * Fast client-side move evaluator designed to run right after a move lands
 * without blocking pointer interactions.
 */
export function evaluatePlayedMove(
  beforeFen: string,
  move: { from: string; to: string; promotion?: PieceSymbol },
  ply = 1
): BoardMoveAnnotation | null {
  try {
    const beforeChess = new Chess(beforeFen);
    const moverColor = beforeChess.turn();
    const legal = beforeChess.moves({ verbose: true });
    if (legal.length === 0) return null;

    // Book lookup fast path
    const isBook = isBookMove(beforeFen, `${move.from}${move.to}`);
    if (isBook && ply <= 10) {
      const bookApplied = beforeChess.move({
        from: move.from,
        to: move.to,
        promotion: move.promotion || 'q',
      });
      if (!bookApplied) return null;
      return {
        from: bookApplied.from,
        to: bookApplied.to,
        san: bookApplied.san,
        classification: 'book',
        fx: detectMoveFx(bookApplied),
        moveKey: `${ply}_${bookApplied.from}${bookApplied.to}_${bookApplied.san}`,
      };
    }

    const standPatBeforeWhiteCp = evaluateBoard(beforeChess);
    let bestWhiteCp = moverColor === 'w' ? -Infinity : Infinity;
    let bestUci = '';

    // Fast 1-ply + capture search across legal moves
    for (const cand of legal) {
      beforeChess.move(cand);
      const sc = shallowEvalWhiteCp(beforeChess);
      beforeChess.undo();
      if (moverColor === 'w' ? sc > bestWhiteCp : sc < bestWhiteCp) {
        bestWhiteCp = sc;
        bestUci = `${cand.from}${cand.to}${cand.promotion || ''}`;
      }
    }

    const applied = beforeChess.move({
      from: move.from,
      to: move.to,
      promotion: move.promotion || 'q',
    });
    if (!applied) return null;

    const afterWhiteCp = shallowEvalWhiteCp(beforeChess);
    const playedUci = `${applied.from}${applied.to}${applied.promotion || ''}`;
    const isSacrifice = detectPieceSacrifice(beforeChess, applied);
    const matchesBest =
      playedUci === bestUci || `${applied.from}${applied.to}` === bestUci.slice(0, 4);

    // For cpLoss compare against best move; for swing detection compare against prior static eval
    const beforeMoverStatic = moverColor === 'w' ? standPatBeforeWhiteCp : -standPatBeforeWhiteCp;
    const afterMoverCp = moverColor === 'w' ? afterWhiteCp : -afterWhiteCp;
    const bestMoverCp = moverColor === 'w' ? bestWhiteCp : -bestWhiteCp;
    const swungFromPrior = afterMoverCp - beforeMoverStatic >= 130;

    let classification = classifyMoveFromEval({
      moverColor,
      evalBeforeWhiteCp: bestWhiteCp,
      evalAfterWhiteCp: afterWhiteCp,
      ply,
      isBook,
      isCheckmate: beforeChess.isCheckmate(),
      isCheck: beforeChess.inCheck(),
      isCapture: Boolean(applied.captured),
      isPromotion: Boolean(applied.promotion),
      isSacrifice,
      matchesBestMove: matchesBest,
    });

    if (
      classification === 'best' &&
      swungFromPrior &&
      bestMoverCp - afterMoverCp <= 15
    ) {
      classification = 'great';
    }

    return {
      from: applied.from,
      to: applied.to,
      san: applied.san,
      classification,
      fx: detectMoveFx(applied),
      moveKey: `${ply}_${applied.from}${applied.to}_${applied.san}`,
    };
  } catch {
    return null;
  }
}
