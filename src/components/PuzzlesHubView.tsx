import React, { useMemo, useState } from 'react';
import { Chess, PieceSymbol, Square } from 'chess.js';
import {
  ArrowRight,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Flame,
  Lightbulb,
  RotateCcw,
} from 'lucide-react';
import { getCurrentWeekKey, getRussianMonthLabel, PUZZLES } from '../data/puzzles';
import type { BoardTheme, ChessPuzzle, PuzzleBucket } from '../types/chess';
import { playChessSound } from '../utils/sound';
import { ChessBoardView } from './ChessBoardView';

interface Props {
  boardTheme: BoardTheme;
  soundEnabled: boolean;
  puzzleRating: number;
  solvedPuzzleIds: string[];
  weeklySolvedIds: string[];
  monthlySolvedIds: string[];
  onSolvePuzzle: (puzzle: ChessPuzzle) => void;
}

export const PuzzlesHubView: React.FC<Props> = ({
  boardTheme,
  soundEnabled,
  puzzleRating,
  solvedPuzzleIds,
  weeklySolvedIds,
  monthlySolvedIds,
  onSolvePuzzle,
}) => {
  const [bucket, setBucket] = useState<PuzzleBucket>('weekly');
  const [selectedPuzzleId, setSelectedPuzzleId] = useState<string>('week_1');
  const [moveIndex, setMoveIndex] = useState(0);
  const [fen, setFen] = useState(() => PUZZLES.find((p) => p.id === 'week_1')?.fen || PUZZLES[0].fen);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [status, setStatus] = useState<{ state: 'solving' | 'wrong' | 'solved'; message: string }>({
    state: 'solving',
    message: 'Найдите сильнейший ход в позиции.',
  });
  const [showHint, setShowHint] = useState(false);

  const bucketPuzzles = useMemo(() => PUZZLES.filter((p) => p.bucket === bucket), [bucket]);

  const activePuzzle = useMemo(
    () => PUZZLES.find((p) => p.id === selectedPuzzleId) || bucketPuzzles[0],
    [bucketPuzzles, selectedPuzzleId]
  );

  const loadPuzzle = (puzzle: ChessPuzzle) => {
    setSelectedPuzzleId(puzzle.id);
    setMoveIndex(0);
    setFen(puzzle.fen);
    setLastMove(null);
    setShowHint(false);
    setStatus({
      state: 'solving',
      message: 'Найдите сильнейший ход в позиции.',
    });
  };

  const handleBucketChange = (nextBucket: PuzzleBucket) => {
    setBucket(nextBucket);
    const first = PUZZLES.find((p) => p.bucket === nextBucket);
    if (first) loadPuzzle(first);
  };

  const handleMove = (from: Square, to: Square, promotion?: PieceSymbol) => {
    if (status.state === 'solved') return false;

    const expectedUci = activePuzzle.solutionUci[moveIndex];
    if (!expectedUci) return false;

    const uci = `${from}${to}${promotion || ''}`;
    const chess = new Chess(fen);
    const attemptedMove = chess.move({
      from,
      to,
      promotion: (expectedUci[4] as PieceSymbol) || promotion || 'q',
    });

    if (!attemptedMove) return false;

    // Allow immediate checkmate even if alternate notation
    const isExactMatch = uci === expectedUci || `${from}${to}` === expectedUci;
    const isMateAlternative = chess.isCheckmate() && moveIndex === activePuzzle.solutionUci.length - 1;

    if (!isExactMatch && !isMateAlternative) {
      playChessSound('puzzle_fail', soundEnabled);
      setStatus({
        state: 'wrong',
        message: 'Этот ход не ведёт к решающему перевесу. Попробуйте другой вариант.',
      });
      return false;
    }

    setFen(chess.fen());
    setLastMove({ from: attemptedMove.from, to: attemptedMove.to });
    setShowHint(false);

    const nextIdx = moveIndex + 1;
    if (nextIdx >= activePuzzle.solutionUci.length) {
      playChessSound('puzzle_ok', soundEnabled);
      setMoveIndex(nextIdx);
      setStatus({
        state: 'solved',
        message: activePuzzle.explanation,
      });
      onSolvePuzzle(activePuzzle);
      return true;
    }

    // Play opponent reply automatically
    playChessSound(attemptedMove.captured ? 'capture' : 'move', soundEnabled);
    setStatus({ state: 'solving', message: 'Точный ход! Продолжайте атаку...' });

    const replyUci = activePuzzle.solutionUci[nextIdx];
    window.setTimeout(() => {
      const replyChess = new Chess(chess.fen());
      const replyMove = replyChess.move({
        from: replyUci.slice(0, 2) as Square,
        to: replyUci.slice(2, 4) as Square,
        promotion: (replyUci[4] as PieceSymbol) || undefined,
      });
      if (replyMove) {
        setFen(replyChess.fen());
        setLastMove({ from: replyMove.from, to: replyMove.to });
        setMoveIndex(nextIdx + 1);
        playChessSound(replyMove.captured ? 'capture' : 'move', soundEnabled);
      }
    }, 420);

    return true;
  };

  const handleNextPuzzle = () => {
    const idx = bucketPuzzles.findIndex((p) => p.id === activePuzzle.id);
    const next = bucketPuzzles[(idx + 1) % bucketPuzzles.length];
    if (next) loadPuzzle(next);
  };

  const sideToMove = useMemo(() => {
    try {
      return new Chess(activePuzzle.fen).turn();
    } catch {
      return 'w';
    }
  }, [activePuzzle.fen]);

  const weeklyTotal = PUZZLES.filter((p) => p.bucket === 'weekly').length;
  const monthlyTotal = PUZZLES.filter((p) => p.bucket === 'monthly').length;
  const standardTotal = PUZZLES.filter((p) => p.bucket === 'standard').length;

  const isCurrentSolved =
    solvedPuzzleIds.includes(activePuzzle.id) ||
    weeklySolvedIds.includes(activePuzzle.id) ||
    monthlySolvedIds.includes(activePuzzle.id);

  const hintHighlight =
    showHint && activePuzzle.solutionUci[moveIndex]
      ? { from: activePuzzle.solutionUci[moveIndex].slice(0, 2) }
      : null;

  return (
    <div className="space-y-6">
      {/* Header & Progress Summary */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#D4A853]">Тактический центр</p>
          <h1 className="font-display text-3xl font-bold text-white text-balance">
            Задачи, испытания недели и месяца
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-sm">
          <div>
            <p className="text-xs text-slate-400">Тактический рейтинг</p>
            <p className="font-mono-tabular text-lg font-bold text-[#D4A853]">{puzzleRating}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Неделя ({getCurrentWeekKey()})</p>
            <p className="font-mono-tabular text-lg font-bold text-white">
              {weeklySolvedIds.length} / {weeklyTotal}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">{getRussianMonthLabel()}</p>
            <p className="font-mono-tabular text-lg font-bold text-emerald-400">
              {monthlySolvedIds.length} / {monthlyTotal}
            </p>
          </div>
        </div>
      </div>

      {/* Category Switcher Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-[#161F29] border border-slate-800 w-fit">
        <button
          type="button"
          onClick={() => handleBucketChange('weekly')}
          className={`min-h-[42px] flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition whitespace-nowrap cursor-pointer ${
            bucket === 'weekly' ? 'bg-[#D4A853] text-[#0E141B]' : 'text-slate-300 hover:text-white'
          }`}
        >
          <Calendar className="w-4 h-4" />
          <span>Задачи недели ({weeklySolvedIds.length}/{weeklyTotal})</span>
        </button>

        <button
          type="button"
          onClick={() => handleBucketChange('monthly')}
          className={`min-h-[42px] flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition whitespace-nowrap cursor-pointer ${
            bucket === 'monthly' ? 'bg-[#D4A853] text-[#0E141B]' : 'text-slate-300 hover:text-white'
          }`}
        >
          <CalendarDays className="w-4 h-4" />
          <span>Задачи месяца ({monthlySolvedIds.length}/{monthlyTotal})</span>
        </button>

        <button
          type="button"
          onClick={() => handleBucketChange('standard')}
          className={`min-h-[42px] flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition whitespace-nowrap cursor-pointer ${
            bucket === 'standard' ? 'bg-[#D4A853] text-[#0E141B]' : 'text-slate-300 hover:text-white'
          }`}
        >
          <Flame className="w-4 h-4" />
          <span>Тренировка тактики ({standardTotal})</span>
        </button>
      </div>

      {/* Main Split: Board + Puzzle List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-3">
          <div className="max-w-[540px] mx-auto flex items-center justify-between px-3 py-2.5 rounded-xl bg-[#161F29] border border-slate-800 text-xs sm:text-sm">
            <span className="font-semibold text-white">
              {sideToMove === 'w' ? 'Ход белых' : 'Ход чёрных'} · {activePuzzle.theme}
            </span>
            <span className="font-mono-tabular text-[#D4A853] font-semibold">
              Уровень {activePuzzle.rating}
            </span>
          </div>

          <ChessBoardView
            fen={fen}
            orientation={sideToMove}
            theme={boardTheme}
            interactive={status.state !== 'solved'}
            allowedColor={sideToMove}
            lastMove={lastMove}
            outcome={status.state === 'solved' ? 'win' : null}
            highlightSquares={hintHighlight}
            onMove={handleMove}
          />
        </div>

        <div className="lg:col-span-5 space-y-4">
          {/* Active Puzzle Card */}
          <div className="bg-[#161F29] border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-slate-400">
                  {activePuzzle.bucket === 'weekly'
                    ? `Неделя ${getCurrentWeekKey()}`
                    : activePuzzle.bucket === 'monthly'
                      ? getRussianMonthLabel()
                      : 'Тактический практикум'}
                  {' · '}
                  <span className="font-mono-tabular">{activePuzzle.rating} ELO</span>
                </p>
                <h2 className="font-display text-2xl font-bold text-white mt-0.5">
                  {activePuzzle.title}
                </h2>
              </div>
              {isCurrentSolved && <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />}
            </div>

            <div
              key={`${activePuzzle.id}-${status.state}-${status.message}`}
              className={`p-3.5 rounded-xl border text-sm leading-relaxed transition-colors duration-200 ${
                status.state === 'solved'
                  ? 'bg-emerald-950/50 border-emerald-700/50 text-emerald-200 animate-subpanel-in'
                  : status.state === 'wrong'
                    ? 'bg-rose-950/50 border-rose-700/50 text-rose-200 animate-subtle-shake'
                    : 'bg-[#0E141B] border-slate-800 text-slate-200 animate-subpanel-in'
              }`}
            >
              {status.message}
            </div>

            {showHint && status.state !== 'solved' && (
              <p className="text-xs text-sky-300 bg-sky-950/40 border border-sky-700/40 rounded-xl p-3 animate-subpanel-in">
                Подсказка: {activePuzzle.hint}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowHint(true)}
                disabled={status.state === 'solved'}
                className="min-h-[44px] flex-1 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-300 hover:bg-sky-500/25 disabled:opacity-40 text-xs font-semibold flex items-center justify-center gap-1.5 ui-press cursor-pointer"
              >
                <Lightbulb className="w-4 h-4" />
                <span>Подсказка</span>
              </button>

              <button
                type="button"
                onClick={() => loadPuzzle(activePuzzle)}
                className="min-h-[44px] px-4 rounded-xl bg-[#0E141B] border border-slate-700 text-slate-200 hover:border-slate-500 text-xs font-semibold flex items-center justify-center gap-1.5 ui-press cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Сброс</span>
              </button>

              <button
                type="button"
                onClick={handleNextPuzzle}
                className="min-h-[44px] px-4 rounded-xl bg-[#D4A853] text-[#0E141B] hover:brightness-110 text-xs font-semibold flex items-center justify-center gap-1.5 ui-press cursor-pointer"
              >
                <span>Следующая</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Puzzle List for Active Bucket */}
          <div className="bg-[#161F29] border border-slate-800 rounded-2xl p-4 space-y-2 max-h-[340px] overflow-y-auto club-scroll">
            {bucketPuzzles.map((p, i) => {
              const isSelected = p.id === activePuzzle.id;
              const solved =
                solvedPuzzleIds.includes(p.id) ||
                weeklySolvedIds.includes(p.id) ||
                monthlySolvedIds.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => loadPuzzle(p)}
                  className={`w-full min-h-[52px] p-3 rounded-xl border text-left flex items-center justify-between gap-3 transition cursor-pointer ${
                    isSelected
                      ? 'bg-[#1D2836] border-[#D4A853]'
                      : 'bg-[#0E141B] border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">
                      {i + 1}. {p.title}
                    </p>
                    <p className="text-xs text-slate-400">
                      {p.theme} · <span className="font-mono-tabular">{p.rating} ELO</span>
                    </p>
                  </div>
                  {solved ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  ) : (
                    <span className="text-xs text-slate-500 shrink-0">Решить</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
