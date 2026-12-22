import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Color, PieceSymbol, Square } from 'chess.js';
import type { BoardTheme } from '../types/chess';
import { getKingBadges, type OutcomeKind } from '../utils/outcomeEffects';
import {
  BoardPiece,
  parseFenPieces,
  reconcileBoardPieces,
  squareToGridPosition,
} from '../utils/boardPieces';
import { ChessPieceSvg } from './ChessPieceSvg';

interface Props {
  fen: string;
  orientation?: Color;
  theme?: BoardTheme;
  interactive?: boolean;
  allowedColor?: Color | 'both';
  lastMove?: { from: string; to: string } | null;
  highlightSquares?: { from?: string; to?: string } | null;
  outcome?: OutcomeKind | null;
  winnerColor?: Color | null;
  isCheckmate?: boolean;
  onMove: (from: Square, to: Square, promotion?: PieceSymbol) => boolean | void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

const THEME_PALETTES: Record<BoardTheme, { light: string; dark: string; coordLight: string; coordDark: string }> = {
  walnut: {
    light: '#EAD9C1',
    dark: '#9B6B46',
    coordLight: '#7A5132',
    coordDark: '#F3E6D3',
  },
  emerald: {
    light: '#ECECD4',
    dark: '#527D57',
    coordLight: '#3C6141',
    coordDark: '#F3F3E4',
  },
  slate: {
    light: '#DCE2EA',
    dark: '#56697F',
    coordLight: '#3E4E61',
    coordDark: '#EDF1F6',
  },
};

interface DragState {
  pointerId: number;
  pieceId: string;
  fromSquare: Square;
  startX: number;
  startY: number;
  dx: number;
  dy: number;
  isDragging: boolean;
  hoverSquare: Square | null;
}

export const ChessBoardView: React.FC<Props> = ({
  fen,
  orientation = 'w',
  theme = 'walnut',
  interactive = true,
  allowedColor = 'both',
  lastMove = null,
  highlightSquares = null,
  outcome = null,
  winnerColor = null,
  isCheckmate = false,
  onMove,
}) => {
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square; color: Color } | null>(null);
  const [dragState, setDragState] = useState<DragState | null>(null);

  const boardRef = useRef<HTMLDivElement | null>(null);
  const pieceCounterRef = useRef<number>(1);
  const suppressNextClickRef = useRef<boolean>(false);

  const [trackedPieces, setTrackedPieces] = useState<BoardPiece[]>(() => parseFenPieces(fen, 'p1'));
  const prevFenRef = useRef<string>(fen);

  useEffect(() => {
    if (prevFenRef.current !== fen) {
      prevFenRef.current = fen;
      setTrackedPieces((prev) => reconcileBoardPieces(prev, fen, lastMove, pieceCounterRef));
      setSelectedSquare(null);
      setDragState(null);
    }
  }, [fen, lastMove]);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const palette = THEME_PALETTES[theme];
  const turn = chess.turn();

  const legalTargets = useMemo(() => {
    if (!selectedSquare) return new Map<string, boolean>();
    const moves = chess.moves({ square: selectedSquare, verbose: true });
    const map = new Map<string, boolean>();
    for (const m of moves) {
      map.set(m.to, Boolean(m.captured));
    }
    return map;
  }, [chess, selectedSquare]);

  const kingInCheckSquare = useMemo(() => {
    if (!chess.inCheck()) return null;
    const board = chess.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const piece = board[r][c];
        if (piece && piece.type === 'k' && piece.color === turn) {
          return `${FILES[c]}${8 - r}`;
        }
      }
    }
    return null;
  }, [chess, turn]);

  const kingBadges = useMemo(
    () =>
      getKingBadges({
        fen,
        outcome,
        winnerColor,
        isCheckmate,
      }),
    [fen, outcome, winnerColor, isCheckmate]
  );

  const losingKingSquare = useMemo(
    () => kingBadges.find((b) => b.kind === 'loss')?.square || null,
    [kingBadges]
  );

  const displayRanks = orientation === 'w' ? RANKS : [...RANKS].reverse();
  const displayFiles = orientation === 'w' ? FILES : [...FILES].reverse();

  const canControlPiece = (pieceColor: Color): boolean => {
    if (!interactive) return false;
    if (allowedColor === 'both') return pieceColor === turn;
    return pieceColor === allowedColor && pieceColor === turn;
  };

  const tryExecuteMove = (from: Square, to: Square) => {
    const moves = chess.moves({ square: from, verbose: true });
    const matching = moves.filter((m) => m.to === to);
    if (matching.length === 0) return false;

    const needsPromotion = matching.some((m) => Boolean(m.promotion));
    if (needsPromotion) {
      setPendingPromotion({ from, to, color: turn });
      setSelectedSquare(null);
      return true;
    }

    onMove(from, to);
    setSelectedSquare(null);
    return true;
  };

  const getSquareFromPoint = (clientX: number, clientY: number): Square | null => {
    const el = boardRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return null;
    }
    const col = Math.min(7, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * 8)));
    const row = Math.min(7, Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * 8)));
    const file = displayFiles[col];
    const rank = displayRanks[row];
    return `${file}${rank}` as Square;
  };

  const handleSquareClick = (sq: Square) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    if (!interactive || pendingPromotion) return;

    const piece = chess.get(sq);

    if (selectedSquare) {
      if (selectedSquare === sq) {
        setSelectedSquare(null);
        return;
      }
      if (legalTargets.has(sq)) {
        tryExecuteMove(selectedSquare, sq);
        return;
      }
      if (piece && canControlPiece(piece.color)) {
        setSelectedSquare(sq);
        return;
      }
      setSelectedSquare(null);
      return;
    }

    if (piece && canControlPiece(piece.color)) {
      setSelectedSquare(sq);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!interactive || pendingPromotion || e.button !== 0) return;
    const sq = getSquareFromPoint(e.clientX, e.clientY);
    if (!sq) return;

    const piece = chess.get(sq);
    const tracked = trackedPieces.find((p) => p.square === sq);
    if (!piece || !tracked || !canControlPiece(piece.color)) return;

    setDragState({
      pointerId: e.pointerId,
      pieceId: tracked.id,
      fromSquare: sq,
      startX: e.clientX,
      startY: e.clientY,
      dx: 0,
      dy: 0,
      isDragging: false,
      hoverSquare: sq,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    const movedEnough = dragState.isDragging || Math.hypot(dx, dy) > 6;
    const hoverSquare = movedEnough ? getSquareFromPoint(e.clientX, e.clientY) : dragState.hoverSquare;

    if (movedEnough && !dragState.isDragging) {
      try {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.setPointerCapture(e.pointerId);
        }
      } catch {
        // Ignore if pointer capture is unavailable
      }
      if (selectedSquare !== dragState.fromSquare) {
        setSelectedSquare(dragState.fromSquare);
      }
    }

    setDragState((prev) =>
      prev
        ? {
            ...prev,
            dx,
            dy,
            isDragging: movedEnough,
            hoverSquare,
          }
        : null
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (dragState.isDragging) {
      suppressNextClickRef.current = true;
      const targetSq = getSquareFromPoint(e.clientX, e.clientY);
      if (targetSq && targetSq !== dragState.fromSquare) {
        tryExecuteMove(dragState.fromSquare, targetSq);
      }
    }
    setDragState(null);
  };

  const handlePointerCancel = () => {
    setDragState(null);
  };

  return (
    <div className="relative w-full max-w-[540px] mx-auto select-none">
      <div
        ref={boardRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        className={`relative aspect-square w-full rounded-xl overflow-hidden shadow-[0_18px_45px_rgba(0,0,0,0.45)] border-2 touch-none transition-[border-color,box-shadow] duration-500 ${
          outcome === 'win'
            ? 'board-outcome-win border-[#81B64C]/75'
            : outcome === 'loss'
              ? 'board-outcome-loss border-[#CA3431]/70'
              : outcome === 'draw'
                ? 'border-slate-400/60'
                : 'border-[#253140]'
        }`}
      >
        {/* Board Squares Grid */}
        <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
          {displayRanks.map((rank, rIdx) =>
            displayFiles.map((file, fIdx) => {
              const sq = `${file}${rank}` as Square;
              const fileIdx = FILES.indexOf(file);
              const rankIdx = Number(rank) - 1;
              const isLight = (fileIdx + rankIdx) % 2 === 1;

              const isSelected = selectedSquare === sq;
              const isLastFrom = lastMove?.from === sq;
              const isLastTo = lastMove?.to === sq;
              const isHintFrom = highlightSquares?.from === sq;
              const isHintTo = highlightSquares?.to === sq;
              const isLegalTarget = legalTargets.has(sq);
              const isCaptureTarget = legalTargets.get(sq) === true;
              const isCheckKing = kingInCheckSquare === sq;
              const isDragHover = Boolean(dragState?.isDragging && dragState.hoverSquare === sq && isLegalTarget);

              const bg = isLight ? palette.light : palette.dark;
              const coordColor = isLight ? palette.coordLight : palette.coordDark;

              return (
                <button
                  key={sq}
                  type="button"
                  aria-label={`Клетка ${sq}`}
                  onClick={() => handleSquareClick(sq)}
                  style={{ backgroundColor: bg }}
                  className="relative flex items-center justify-center w-full h-full focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#D4A853] transition-colors duration-150 cursor-pointer"
                >
                  {/* Last move overlay */}
                  {(isLastFrom || isLastTo) && (
                    <span className="absolute inset-0 bg-[#D4A853]/35 pointer-events-none transition-opacity duration-200" />
                  )}

                  {/* Selected square overlay */}
                  {isSelected && (
                    <span className="absolute inset-0 bg-[#10B981]/40 pointer-events-none transition-opacity duration-150" />
                  )}

                  {/* Drag hover highlight */}
                  {isDragHover && (
                    <span className="absolute inset-0 ring-3 ring-inset ring-white/75 bg-white/15 pointer-events-none" />
                  )}

                  {/* Hint highlight */}
                  {(isHintFrom || isHintTo) && (
                    <span className="absolute inset-0 ring-3 ring-inset ring-sky-400 bg-sky-400/25 pointer-events-none transition-opacity duration-200" />
                  )}

                  {/* King in check radial glow */}
                  {isCheckKing && (
                    <span
                      className="absolute inset-0 pointer-events-none animate-check-glow"
                      style={{
                        background: 'radial-gradient(circle, rgba(220,38,38,0.88) 0%, rgba(220,38,38,0.22) 65%, transparent 100%)',
                      }}
                    />
                  )}

                  {/* Rank coordinate on left column */}
                  {fIdx === 0 && (
                    <span
                      style={{ color: coordColor }}
                      className="absolute top-0.5 left-1 text-[10px] sm:text-[11px] font-bold leading-none pointer-events-none opacity-85"
                    >
                      {rank}
                    </span>
                  )}

                  {/* File coordinate on bottom row */}
                  {rIdx === 7 && (
                    <span
                      style={{ color: coordColor }}
                      className="absolute bottom-0.5 right-1 text-[10px] sm:text-[11px] font-bold leading-none pointer-events-none opacity-85"
                    >
                      {file}
                    </span>
                  )}

                  {/* Legal move indicator */}
                  {isLegalTarget && !isCaptureTarget && (
                    <span className="relative z-20 w-[28%] h-[28%] rounded-full bg-black/25 pointer-events-none animate-legal-dot" />
                  )}
                  {isLegalTarget && isCaptureTarget && (
                    <span className="absolute inset-1 z-20 rounded-full border-[4px] border-black/30 pointer-events-none animate-legal-dot" />
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* GPU-Composited Sliding Pieces Layer */}
        <div className="absolute inset-0 pointer-events-none">
          {trackedPieces.map((piece) => {
            const { col, row } = squareToGridPosition(piece.square, orientation);
            const isBeingDragged = dragState?.isDragging && dragState.pieceId === piece.id;
            const isLastMoved = lastMove?.to === piece.square;

            const transform = isBeingDragged
              ? `translate3d(calc(${col * 100}% + ${dragState.dx}px), calc(${row * 100}% + ${dragState.dy}px), 0) scale(1.14)`
              : `translate3d(${col * 100}%, ${row * 100}%, 0)`;

            return (
              <div
                key={piece.id}
                style={{
                  width: '12.5%',
                  height: '12.5%',
                  transform,
                }}
                className={`absolute top-0 left-0 flex items-center justify-center ${
                  isBeingDragged
                    ? 'z-30 drop-shadow-[0_12px_18px_rgba(0,0,0,0.55)]'
                    : isLastMoved
                      ? 'z-20 chess-piece-glide'
                      : 'z-10 chess-piece-glide'
                }`}
              >
                <div
                  key={isLastMoved && lastMove ? `${lastMove.from}-${lastMove.to}` : 'idle'}
                  className={`w-[86%] h-[86%] flex items-center justify-center transition-transform duration-500 ${
                    isLastMoved && !isBeingDragged ? 'animate-piece-settle' : ''
                  } ${
                    losingKingSquare === piece.square && piece.type === 'k'
                      ? 'animate-board-king-tilt'
                      : ''
                  }`}
                >
                  <ChessPieceSvg type={piece.type} color={piece.color} />
                </div>
              </div>
            );
          })}

          {/* Chess.com-style On-Board King Outcome Badges (Crown / # / Flag / ½) */}
          {kingBadges.map((badge) => {
            const { col, row } = squareToGridPosition(badge.square, orientation);
            return (
              <div
                key={`badge-${badge.square}-${badge.symbol}`}
                style={{
                  width: '12.5%',
                  height: '12.5%',
                  transform: `translate3d(${col * 100}%, ${row * 100}%, 0)`,
                }}
                className="absolute top-0 left-0 z-25 pointer-events-none"
              >
                <span
                  aria-hidden="true"
                  className={`absolute ${row === 0 ? 'top-0.5' : '-top-1'} ${col === 7 ? 'right-0.5' : '-right-1'} w-[44%] h-[44%] min-w-[22px] min-h-[22px] max-w-[30px] max-h-[30px] rounded-full border-2 border-[#1C2024] shadow-[0_3px_10px_rgba(0,0,0,0.45)] flex items-center justify-center text-white font-mono-tabular font-extrabold text-[11px] sm:text-xs animate-king-badge-pop ${
                    badge.kind === 'win'
                      ? 'bg-[#81B64C]'
                      : badge.kind === 'loss'
                        ? 'bg-[#CA3431]'
                        : 'bg-[#8B8987]'
                  }`}
                >
                  {badge.symbol === 'crown' ? (
                    <svg viewBox="0 0 24 24" className="w-[62%] h-[62%]" fill="currentColor">
                      <path d="M3 18L4.5 7.5L9.5 12L12 5L14.5 12L19.5 7.5L21 18H3Z" />
                    </svg>
                  ) : badge.symbol === 'checkmate' ? (
                    '#'
                  ) : badge.symbol === 'resign' ? (
                    '×'
                  ) : (
                    '½'
                  )}
                </span>
              </div>
            );
          })}
        </div>

        {/* Pawn Promotion Picker */}
        {pendingPromotion && (
          <div className="absolute inset-0 z-30 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-[#161F29] border border-slate-700 rounded-2xl p-4 shadow-2xl text-center animate-modal-in">
              <p className="text-sm font-semibold text-slate-200 mb-3">Выберите фигуру для превращения</p>
              <div className="flex items-center gap-2">
                {(['q', 'r', 'b', 'n'] as PieceSymbol[]).map((promo) => (
                  <button
                    key={promo}
                    type="button"
                    onClick={() => {
                      onMove(pendingPromotion.from, pendingPromotion.to, promo);
                      setPendingPromotion(null);
                    }}
                    className="w-14 h-14 rounded-xl bg-[#0E141B] border border-slate-600 hover:border-[#D4A853] hover:scale-105 active:scale-95 p-2 transition-all duration-150 cursor-pointer"
                    aria-label={`Превратить в ${promo}`}
                  >
                    <ChessPieceSvg type={promo} color={pendingPromotion.color} />
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
