import React, { useEffect, useMemo, useState } from 'react';
import { Chess, PieceSymbol, Square } from 'chess.js';
import {
  ArrowRight,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Clock,
  Flame,
  Lightbulb,
  RotateCcw,
  Sun,
} from 'lucide-react';
import {
  getCurrentDayKey,
  getCurrentMonthKey,
  getCurrentWeekKey,
  getDailyPuzzle,
  getMonthlyPuzzles,
  getNextRotationCountdowns,
  getRussianDayLabel,
  getRussianMonthLabel,
  getRussianWeekLabel,
  getStandardPuzzles,
  getWeeklyPuzzles,
} from '../data/puzzles';
import type { ChessPuzzle, ExtendedBoardTheme, PieceStyle, PuzzleBucket } from '../types/chess';
import { detectMoveFx, type BoardMoveAnnotation } from '../utils/moveEvaluation';
import { playChessSound } from '../utils/sound';
import { ChessBoardView } from './ChessBoardView';

interface Props {
  boardTheme: ExtendedBoardTheme;
  pieceStyle?: PieceStyle;
  soundEnabled: boolean;
  puzzleRating: number;
  solvedPuzzleIds: string[];
  weeklySolvedIds: string[];
  monthlySolvedIds: string[];
  onSolvePuzzle: (puzzle: ChessPuzzle) => void;
}

export const PuzzlesHubView: React.FC<Props> = ({
  boardTheme,
  pieceStyle = 'classic',
  soundEnabled,
  puzzleRating,
  solvedPuzzleIds,
  weeklySolvedIds,
  monthlySolvedIds,
  onSolvePuzzle,
}) => {
  // Lightweight 60s tick keeps countdowns and midnight/week/month rollover fresh automatically
  const [nowDate, setNowDate] = useState<Date>(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNowDate(new Date()), 60000);
    return () => window.clearInterval(timer);
  }, []);

  const dayKey = getCurrentDayKey(nowDate);
  const weekKey = getCurrentWeekKey(nowDate);
  const monthKey = getCurrentMonthKey(nowDate);

  const dailyPuzzle = useMemo(() => getDailyPuzzle(nowDate), [dayKey]);
  const weeklyPuzzles = useMemo(() => getWeeklyPuzzles(nowDate), [weekKey]);
  const monthlyPuzzles = useMemo(() => getMonthlyPuzzles(nowDate), [monthKey]);
  const standardPuzzles = useMemo(() => getStandardPuzzles(), []);
  const countdowns = useMemo(() => getNextRotationCountdowns(nowDate), [nowDate]);

  const [bucket, setBucket] = useState<PuzzleBucket>('daily');
  const [selectedPuzzleId, setSelectedPuzzleId] = useState<string>(() => getDailyPuzzle().id);
  const [moveIndex, setMoveIndex] = useState(0);
  const [fen, setFen] = useState<string>(() => getDailyPuzzle().fen);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [moveAnnotation, setMoveAnnotation] = useState<BoardMoveAnnotation | null>(null);
  const [status, setStatus] = useState<{ state: 'solving' | 'wrong' | 'solved'; message: string }>({
    state: 'solving',
    message: 'Найдите сильнейший ход в позиции.',
  });
  const [showHint, setShowHint] = useState(false);

  const bucketPuzzles = useMemo(() => {
    if (bucket === 'daily') return [dailyPuzzle];
    if (bucket === 'weekly') return weeklyPuzzles;
    if (bucket === 'monthly') return monthlyPuzzles;
    return standardPuzzles;
  }, [bucket, dailyPuzzle, weeklyPuzzles, monthlyPuzzles, standardPuzzles]);

  const activePuzzle = useMemo(
    () => bucketPuzzles.find((p) => p.id === selectedPuzzleId) || bucketPuzzles[0],
    [bucketPuzzles, selectedPuzzleId]
  );

  // If a day/week/month rolls over while open, reset the board to the newly rotated puzzle
  useEffect(() => {
    if (!bucketPuzzles.some((p) => p.id === selectedPuzzleId)) {
      const nextFirst = bucketPuzzles[0];
      if (nextFirst) {
        setSelectedPuzzleId(nextFirst.id);
        setMoveIndex(0);
        setFen(nextFirst.fen);
        setLastMove(null);
        setMoveAnnotation(null);
        setShowHint(false);
        setStatus({
          state: 'solving',
          message: 'Появилось новое задание! Найдите сильнейший ход.',
        });
      }
    }
  }, [bucketPuzzles, selectedPuzzleId]);

  const loadPuzzle = (puzzle: ChessPuzzle) => {
    setSelectedPuzzleId(puzzle.id);
    setMoveIndex(0);
    setFen(puzzle.fen);
    setLastMove(null);
    setMoveAnnotation(null);
    setShowHint(false);
    setStatus({
      state: 'solving',
      message: 'Найдите сильнейший ход в позиции.',
    });
  };

  const handleBucketChange = (nextBucket: PuzzleBucket) => {
    setBucket(nextBucket);
    const list =
      nextBucket === 'daily'
        ? [dailyPuzzle]
        : nextBucket === 'weekly'
          ? weeklyPuzzles
          : nextBucket === 'monthly'
            ? monthlyPuzzles
            : standardPuzzles;
    if (list[0]) loadPuzzle(list[0]);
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
      const wrongKey = `wrong_${Date.now()}_${from}${to}`;
      setMoveAnnotation({
        from,
        to,
        san: attemptedMove.san,
        classification: 'blunder',
        fx: null,
        moveKey: wrongKey,
      });
      window.setTimeout(() => {
        setMoveAnnotation((curr) => (curr?.moveKey === wrongKey ? null : curr));
      }, 950);
      playChessSound('blunder', soundEnabled);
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
    const isFinalSolve = nextIdx >= activePuzzle.solutionUci.length;
    const isMateOrBig =
      chess.isCheckmate() || /жертв|тактик|гамбит/i.test(activePuzzle.theme || '');
    const solvedClass = isFinalSolve && isMateOrBig ? 'brilliant' : isFinalSolve ? 'great' : 'best';
    setMoveAnnotation({
      from: attemptedMove.from,
      to: attemptedMove.to,
      san: attemptedMove.san,
      classification: solvedClass,
      fx: detectMoveFx(attemptedMove),
      moveKey: `ok_${activePuzzle.id}_${moveIndex}_${attemptedMove.from}${attemptedMove.to}`,
    });

    if (isFinalSolve) {
      playChessSound(solvedClass === 'brilliant' ? 'brilliant' : 'puzzle_ok', soundEnabled);
      setMoveIndex(nextIdx);
      setStatus({
        state: 'solved',
        message: activePuzzle.explanation,
      });
      onSolvePuzzle(activePuzzle);
      return true;
    }

    // Play opponent reply automatically
    playChessSound(
      attemptedMove.promotion
        ? 'promote'
        : attemptedMove.flags.includes('k') || attemptedMove.flags.includes('q')
          ? 'castle'
          : attemptedMove.captured
            ? 'capture'
            : 'great',
      soundEnabled
    );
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
        setMoveAnnotation(null);
        setMoveIndex(nextIdx + 1);
        playChessSound(replyMove.captured ? 'capture' : 'move', soundEnabled);
      }
    }, 560);

    return true;
  };

  const handleNextPuzzle = () => {
    if (bucketPuzzles.length <= 1) {
      handleBucketChange('weekly');
      return;
    }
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

  const isDailySolved = solvedPuzzleIds.includes(dailyPuzzle.id);
  const weeklyDoneCount = weeklyPuzzles.filter((p) => weeklySolvedIds.includes(p.id)).length;
  const monthlyDoneCount = monthlyPuzzles.filter((p) => monthlySolvedIds.includes(p.id)).length;

  const isPuzzleSolved = (p: ChessPuzzle) => {
    if (p.bucket === 'weekly') return weeklySolvedIds.includes(p.id);
    if (p.bucket === 'monthly') return monthlySolvedIds.includes(p.id);
    return solvedPuzzleIds.includes(p.id);
  };

  const isCurrentSolved = isPuzzleSolved(activePuzzle);

  const hintHighlight =
    showHint && activePuzzle.solutionUci[moveIndex]
      ? { from: activePuzzle.solutionUci[moveIndex].slice(0, 2) }
      : null;

  const activePeriodSubtitle =
    activePuzzle.bucket === 'daily'
      ? `${getRussianDayLabel(nowDate)} · обновится через ${countdowns.daily}`
      : activePuzzle.bucket === 'weekly'
        ? `${getRussianWeekLabel(nowDate)} · обновится через ${countdowns.weekly}`
        : activePuzzle.bucket === 'monthly'
          ? `${getRussianMonthLabel(nowDate)} · обновится через ${countdowns.monthly}`
          : 'Постоянный тактический практикум';

  return (
    <div className="space-y-6">
      {/* Header & Progress Summary */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#D4A853]">Тактический центр</p>
          <h1 className="font-display text-3xl font-bold text-white text-balance">
            Задание дня, недели и месяца
          </h1>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-4 sm:gap-6 text-sm">
          <div>
            <p className="text-xs text-slate-400">Тактический рейтинг</p>
            <p className="font-mono-tabular text-lg font-bold text-[#D4A853]">{puzzleRating}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400">День · {countdowns.daily}</p>
            <p className="font-mono-tabular text-lg font-bold text-amber-300">
              {isDailySolved ? '1' : '0'} / 1
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Неделя · {countdowns.weekly}</p>
            <p className="font-mono-tabular text-lg font-bold text-white">
              {weeklyDoneCount} / {weeklyPuzzles.length}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">Месяц · {countdowns.monthly}</p>
            <p className="font-mono-tabular text-lg font-bold text-emerald-400">
              {monthlyDoneCount} / {monthlyPuzzles.length}
            </p>
          </div>
        </div>
      </div>

      {/* Category Switcher Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-[#161F29] border border-slate-800 w-full sm:w-fit">
        <button
          type="button"
          onClick={() => handleBucketChange('daily')}
          className={`min-h-[42px] flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition whitespace-nowrap cursor-pointer ${
            bucket === 'daily' ? 'bg-[#D4A853] text-[#0E141B]' : 'text-slate-300 hover:text-white'
          }`}
        >
          <Sun className="w-4 h-4 shrink-0" />
          <span>День ({isDailySolved ? '1' : '0'}/1)</span>
        </button>

        <button
          type="button"
          onClick={() => handleBucketChange('weekly')}
          className={`min-h-[42px] flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition whitespace-nowrap cursor-pointer ${
            bucket === 'weekly' ? 'bg-[#D4A853] text-[#0E141B]' : 'text-slate-300 hover:text-white'
          }`}
        >
          <Calendar className="w-4 h-4 shrink-0" />
          <span>Неделя ({weeklyDoneCount}/{weeklyPuzzles.length})</span>
        </button>

        <button
          type="button"
          onClick={() => handleBucketChange('monthly')}
          className={`min-h-[42px] flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition whitespace-nowrap cursor-pointer ${
            bucket === 'monthly' ? 'bg-[#D4A853] text-[#0E141B]' : 'text-slate-300 hover:text-white'
          }`}
        >
          <CalendarDays className="w-4 h-4 shrink-0" />
          <span>Месяц ({monthlyDoneCount}/{monthlyPuzzles.length})</span>
        </button>

        <button
          type="button"
          onClick={() => handleBucketChange('standard')}
          className={`min-h-[42px] flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition whitespace-nowrap cursor-pointer ${
            bucket === 'standard' ? 'bg-[#D4A853] text-[#0E141B]' : 'text-slate-300 hover:text-white'
          }`}
        >
          <Flame className="w-4 h-4 shrink-0" />
          <span>Тактика ({standardPuzzles.length})</span>
        </button>
      </div>

      {/* Main Split: Board + Puzzle List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-3">
          <div className="max-w-[540px] mx-auto flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#161F29] border border-slate-800 text-xs sm:text-sm">
            <span className="font-semibold text-white truncate">
              {sideToMove === 'w' ? 'Ход белых' : 'Ход чёрных'} · {activePuzzle.theme}
            </span>
            <span className="font-mono-tabular text-[#D4A853] font-semibold shrink-0">
              {activePuzzle.rating} ELO
            </span>
          </div>

          <ChessBoardView
            fen={fen}
            orientation={sideToMove}
            theme={boardTheme}
            pieceStyle={pieceStyle}
            interactive={status.state !== 'solved'}
            allowedColor={sideToMove}
            lastMove={lastMove}
            moveAnnotation={moveAnnotation}
            outcome={status.state === 'solved' ? 'win' : null}
            highlightSquares={hintHighlight}
            onMove={handleMove}
          />
        </div>

        <div className="lg:col-span-5 space-y-4">
          {/* Active Puzzle Card */}
          <div className="bg-[#161F29] border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs text-slate-400 flex items-center gap-1.5 flex-wrap">
                  <Clock className="w-3.5 h-3.5 text-[#D4A853] shrink-0" />
                  <span>{activePeriodSubtitle}</span>
                </p>
                <h2 className="font-display text-2xl font-bold text-white mt-1">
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
                <span>{bucket === 'daily' ? 'К неделе' : 'Следующая'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Puzzle List for Active Bucket */}
          <div className="bg-[#161F29] border border-slate-800 rounded-2xl p-4 space-y-2 max-h-[420px] overflow-y-auto club-scroll">
            {bucket === 'daily' && (
              <p className="text-xs text-slate-400 px-1 pb-1">
                Новое задание дня открывается автоматически каждые сутки в 00:00.
              </p>
            )}
            {bucketPuzzles.map((p, i) => {
              const isSelected = p.id === activePuzzle.id;
              const solved = isPuzzleSolved(p);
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
                      {bucket === 'daily' ? p.title : `${i + 1}. ${p.title}`}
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
