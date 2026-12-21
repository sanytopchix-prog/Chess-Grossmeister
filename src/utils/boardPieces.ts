import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';

export interface BoardPiece {
  id: string;
  square: Square;
  type: PieceSymbol;
  color: Color;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

export function parseFenPieces(fen: string, prefix = 'p'): BoardPiece[] {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    chess = new Chess();
  }
  const board = chess.board();
  const pieces: BoardPiece[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (cell) {
        const sq = `${FILES[c]}${8 - r}` as Square;
        pieces.push({
          id: `${prefix}_${cell.color}${cell.type}_${sq}`,
          square: sq,
          type: cell.type,
          color: cell.color,
        });
      }
    }
  }
  return pieces;
}

/**
 * Reconciles previous tracked board pieces with a new FEN and optional lastMove
 * so moved pieces (including castling rooks) retain their React keys and glide smoothly.
 */
export function reconcileBoardPieces(
  prevPieces: BoardPiece[],
  nextFen: string,
  lastMove: { from: string; to: string } | null,
  counterRef: { current: number }
): BoardPiece[] {
  let nextChess: Chess;
  try {
    nextChess = new Chess(nextFen);
  } catch {
    nextChess = new Chess();
  }

  const board = nextChess.board();
  const targetMap = new Map<Square, { type: PieceSymbol; color: Color }>();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (cell) {
        const sq = `${FILES[c]}${8 - r}` as Square;
        targetMap.set(sq, { type: cell.type, color: cell.color });
      }
    }
  }

  if (prevPieces.length === 0) {
    counterRef.current += 1;
    return parseFenPieces(nextFen, `p${counterRef.current}`);
  }

  const prevBySquare = new Map<Square, BoardPiece>();
  for (const p of prevPieces) {
    prevBySquare.set(p.square, p);
  }

  // Detect castling rook move alongside king move
  let castlingRookMove: { from: Square; to: Square } | null = null;
  if (lastMove) {
    const movedPiece = prevBySquare.get(lastMove.from as Square);
    if (movedPiece && movedPiece.type === 'k') {
      if (lastMove.from === 'e1' && lastMove.to === 'g1') {
        castlingRookMove = { from: 'h1', to: 'f1' };
      } else if (lastMove.from === 'e1' && lastMove.to === 'c1') {
        castlingRookMove = { from: 'a1', to: 'd1' };
      } else if (lastMove.from === 'e8' && lastMove.to === 'g8') {
        castlingRookMove = { from: 'h8', to: 'f8' };
      } else if (lastMove.from === 'e8' && lastMove.to === 'c8') {
        castlingRookMove = { from: 'a8', to: 'd8' };
      }
    }
  }

  // Count how many target squares would fail to match cleanly (detect board reset / jump)
  const usedIds = new Set<string>();
  const result: BoardPiece[] = [];
  let unmatchedCount = 0;

  // First assign moved piece(s) from lastMove
  const forcedMoves = new Map<Square, Square>();
  if (lastMove) {
    forcedMoves.set(lastMove.to as Square, lastMove.from as Square);
    if (castlingRookMove) {
      forcedMoves.set(castlingRookMove.to, castlingRookMove.from);
    }
  }

  // 1. Place forced moved pieces first so they claim their original ID even on capture
  for (const [toSq, fromSq] of forcedMoves.entries()) {
    const target = targetMap.get(toSq);
    const prevMover = prevBySquare.get(fromSq);
    if (target && prevMover && prevMover.color === target.color) {
      usedIds.add(prevMover.id);
      result.push({
        id: prevMover.id,
        square: toSq,
        type: target.type,
        color: target.color,
      });
    }
  }

  // 2. Place remaining stationary pieces
  for (const [sq, target] of targetMap.entries()) {
    if (forcedMoves.has(sq)) {
      // Already placed unless forced move didn't match
      if (result.some((r) => r.square === sq)) continue;
    }
    const prevAtSq = prevBySquare.get(sq);
    if (
      prevAtSq &&
      !usedIds.has(prevAtSq.id) &&
      prevAtSq.type === target.type &&
      prevAtSq.color === target.color &&
      (!lastMove || sq !== (lastMove.from as Square))
    ) {
      usedIds.add(prevAtSq.id);
      result.push({
        id: prevAtSq.id,
        square: sq,
        type: target.type,
        color: target.color,
      });
    } else {
      unmatchedCount += 1;
      counterRef.current += 1;
      result.push({
        id: `p${counterRef.current}_${target.color}${target.type}_${sq}`,
        square: sq,
        type: target.type,
        color: target.color,
      });
    }
  }

  // If many squares changed at once (e.g. puzzle switch or undo), re-seed cleanly
  if (unmatchedCount > 3) {
    counterRef.current += 1;
    return parseFenPieces(nextFen, `p${counterRef.current}`);
  }

  return result;
}

export function squareToGridPosition(
  square: Square,
  orientation: Color
): { col: number; row: number } {
  const fileIdx = FILES.indexOf(square[0] as (typeof FILES)[number]);
  const rankNum = Number(square[1]); // 1..8
  if (orientation === 'w') {
    return { col: fileIdx, row: 8 - rankNum };
  }
  return { col: 7 - fileIdx, row: rankNum - 1 };
}
