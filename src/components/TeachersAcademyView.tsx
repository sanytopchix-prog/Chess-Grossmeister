import React, { useMemo, useState } from 'react';
import { Chess, PieceSymbol, Square } from 'chess.js';
import { BookOpen, CheckCircle2, RotateCcw, Swords } from 'lucide-react';
import { LESSONS, TEACHERS } from '../data/opponents';
import type { ChessLesson, ExtendedBoardTheme, PieceStyle, TeacherProfile } from '../types/chess';
import { detectMoveFx, type BoardMoveAnnotation } from '../utils/moveEvaluation';
import { playChessSound } from '../utils/sound';
import { ChessBoardView } from './ChessBoardView';

interface Props {
  boardTheme: ExtendedBoardTheme;
  pieceStyle?: PieceStyle;
  soundEnabled: boolean;
  completedLessonIds: string[];
  onCompleteLesson: (lessonId: string, xpReward: number) => void;
  onStartSparring: (teacherId: string) => void;
}

export const TeachersAcademyView: React.FC<Props> = ({
  boardTheme,
  pieceStyle = 'classic',
  soundEnabled,
  completedLessonIds,
  onCompleteLesson,
  onStartSparring,
}) => {
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(TEACHERS[0].id);
  const [activeLesson, setActiveLesson] = useState<ChessLesson>(() => LESSONS[0]);
  const [stepIdx, setStepIdx] = useState(0);
  const [fen, setFen] = useState(() => LESSONS[0].initialFen);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [moveAnnotation, setMoveAnnotation] = useState<BoardMoveAnnotation | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'info' | 'ok' | 'err'; text: string }>({
    type: 'info',
    text: LESSONS[0].steps[0].prompt,
  });
  const [lessonFinished, setLessonFinished] = useState(false);
  const [showHint, setShowHint] = useState(false);

  const selectedTeacher: TeacherProfile = useMemo(
    () => TEACHERS.find((t) => t.id === selectedTeacherId) || TEACHERS[0],
    [selectedTeacherId]
  );

  const teacherLessons = useMemo(
    () => LESSONS.filter((l) => l.teacherId === selectedTeacher.id),
    [selectedTeacher.id]
  );

  const startLesson = (lesson: ChessLesson) => {
    setActiveLesson(lesson);
    setStepIdx(0);
    setFen(lesson.initialFen);
    setLastMove(null);
    setMoveAnnotation(null);
    setLessonFinished(false);
    setShowHint(false);
    setFeedback({
      type: 'info',
      text: lesson.steps[0].prompt,
    });
  };

  const handleTeacherSelect = (teacherId: string) => {
    setSelectedTeacherId(teacherId);
    const first = LESSONS.find((l) => l.teacherId === teacherId);
    if (first) startLesson(first);
  };

  const handleLessonMove = (from: Square, to: Square, promotion?: PieceSymbol) => {
    if (lessonFinished) return false;
    const step = activeLesson.steps[stepIdx];
    if (!step) return false;

    const uci = `${from}${to}${promotion || ''}`;
    const expected = step.expectedMoveUci;

    if (uci !== expected && `${from}${to}` !== expected) {
      const wrongKey = `lesson_err_${Date.now()}_${from}${to}`;
      setMoveAnnotation({
        from,
        to,
        san: `${from}-${to}`,
        classification: 'mistake',
        fx: null,
        moveKey: wrongKey,
      });
      window.setTimeout(() => {
        setMoveAnnotation((curr) => (curr?.moveKey === wrongKey ? null : curr));
      }, 900);
      playChessSound('puzzle_fail', soundEnabled);
      setFeedback({
        type: 'err',
        text: `Неточный ход (${from}→${to}). Попробуйте ещё раз: ${step.prompt}`,
      });
      return false;
    }

    const chess = new Chess(fen);
    const move = chess.move({ from, to, promotion: (expected[4] as PieceSymbol) || promotion || 'q' });
    if (!move) return false;

    setFen(chess.fen());
    setLastMove({ from: move.from, to: move.to });
    setShowHint(false);
    const isFinalStep = stepIdx + 1 >= activeLesson.steps.length;
    setMoveAnnotation({
      from: move.from,
      to: move.to,
      san: move.san,
      classification: isFinalStep ? 'great' : 'best',
      fx: detectMoveFx(move),
      moveKey: `lesson_ok_${activeLesson.id}_${stepIdx}_${move.from}${move.to}`,
    });
    playChessSound(
      move.promotion
        ? 'promote'
        : move.flags.includes('k') || move.flags.includes('q')
          ? 'castle'
          : move.captured
            ? 'capture'
            : isFinalStep
              ? 'great'
              : 'move',
      soundEnabled
    );

    const advanceAfterReply = (nextFen: string) => {
      const nextStepIdx = stepIdx + 1;
      if (nextStepIdx >= activeLesson.steps.length) {
        setLessonFinished(true);
        playChessSound('win', soundEnabled);
        setFeedback({ type: 'ok', text: step.successNote });
        onCompleteLesson(activeLesson.id, activeLesson.xpReward);
      } else {
        setStepIdx(nextStepIdx);
        setFeedback({
          type: 'ok',
          text: `${step.successNote} Следующий шаг: ${activeLesson.steps[nextStepIdx].prompt}`,
        });
      }
      setFen(nextFen);
    };

    if (step.replyMoveUci) {
      setFeedback({ type: 'ok', text: step.successNote });
      window.setTimeout(() => {
        const replyChess = new Chess(chess.fen());
        const r = step.replyMoveUci!;
        const replyMove = replyChess.move({
          from: r.slice(0, 2) as Square,
          to: r.slice(2, 4) as Square,
          promotion: (r[4] as PieceSymbol) || undefined,
        });
        if (replyMove) {
          setLastMove({ from: replyMove.from, to: replyMove.to });
          setMoveAnnotation(null);
          playChessSound('move', soundEnabled);
          advanceAfterReply(replyChess.fen());
        }
      }, 450);
    } else {
      advanceAfterReply(chess.fen());
    }

    return true;
  };

  const boardOrientation = useMemo(() => {
    try {
      return new Chess(activeLesson.initialFen).turn();
    } catch {
      return 'w';
    }
  }, [activeLesson.initialFen]);

  const activeHintSquare = showHint && activeLesson.steps[stepIdx]
    ? { from: activeLesson.steps[stepIdx].expectedMoveUci.slice(0, 2) }
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#D4A853]">Школа мастерства</p>
          <h1 className="font-display text-3xl font-bold text-white text-balance">
            Наставники и интерактивные уроки
          </h1>
        </div>
        <p className="text-sm text-slate-400">
          Пройдено уроков: <span className="font-mono-tabular font-semibold text-white">{completedLessonIds.length} / {LESSONS.length}</span>
        </p>
      </div>

      {/* Teachers Roster */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {TEACHERS.map((teacher) => {
          const isSelected = teacher.id === selectedTeacher.id;
          return (
            <div
              key={teacher.id}
              onClick={() => handleTeacherSelect(teacher.id)}
              className={`rounded-2xl border p-4 transition cursor-pointer flex flex-col justify-between gap-4 ${
                isSelected
                  ? 'bg-[#1A2431] border-[#D4A853]'
                  : 'bg-[#161F29] border-slate-800 hover:border-slate-600'
              }`}
            >
              <div className="flex items-start gap-3.5">
                {teacher.imageUrl ? (
                  <img
                    src={teacher.imageUrl}
                    alt={teacher.name}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-xl object-cover shrink-0 border border-slate-700"
                  />
                ) : (
                  <div
                    style={{ backgroundColor: `${teacher.accentHex}22`, color: teacher.accentHex }}
                    className="w-16 h-16 rounded-xl flex items-center justify-center font-display text-2xl font-bold shrink-0 border border-slate-700"
                  >
                    {teacher.name[0]}
                  </div>
                )}
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-white truncate">{teacher.name}</h2>
                  <p className="text-xs text-[#D4A853] font-medium">
                    {teacher.title} · {teacher.elo} ELO
                  </p>
                  <p className="text-xs text-slate-400 mt-1">{teacher.specialty}</p>
                </div>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">{teacher.bio}</p>

              <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleTeacherSelect(teacher.id);
                  }}
                  className="flex-1 min-h-[40px] rounded-xl bg-[#0E141B] border border-slate-700 hover:border-slate-500 text-xs font-semibold text-slate-200 transition cursor-pointer"
                >
                  Уроки тренера
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onStartSparring(teacher.id);
                  }}
                  className="flex-1 min-h-[40px] rounded-xl bg-[#D4A853] text-[#0E141B] hover:brightness-110 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Swords className="w-3.5 h-3.5" />
                  <span>Спарринг</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Interactive Lesson Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7">
          <ChessBoardView
            fen={fen}
            orientation={boardOrientation}
            theme={boardTheme}
            pieceStyle={pieceStyle}
            interactive={!lessonFinished}
            lastMove={lastMove}
            moveAnnotation={moveAnnotation}
            highlightSquares={activeHintSquare}
            onMove={handleLessonMove}
          />
        </div>

        <div className="lg:col-span-5 space-y-4">
          <div className="bg-[#161F29] border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-slate-400">
                  {selectedTeacher.name} · {activeLesson.category} · {activeLesson.difficulty}
                </p>
                <h3 className="font-display text-2xl font-bold text-white mt-0.5">
                  {activeLesson.title}
                </h3>
              </div>
              {completedLessonIds.includes(activeLesson.id) && (
                <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0" />
              )}
            </div>

            <p className="text-sm text-slate-300 leading-relaxed">{activeLesson.intro}</p>

            <div
              className={`p-3.5 rounded-xl border text-sm leading-relaxed ${
                feedback.type === 'ok'
                  ? 'bg-emerald-950/50 border-emerald-700/50 text-emerald-200'
                  : feedback.type === 'err'
                    ? 'bg-rose-950/50 border-rose-700/50 text-rose-200'
                    : 'bg-[#0E141B] border-slate-800 text-slate-200'
              }`}
            >
              {feedback.text}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowHint(true)}
                disabled={lessonFinished}
                className="min-h-[44px] flex-1 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-300 hover:bg-sky-500/25 disabled:opacity-40 text-xs font-semibold transition cursor-pointer"
              >
                Показать фигуру
              </button>
              <button
                type="button"
                onClick={() => startLesson(activeLesson)}
                className="min-h-[44px] px-4 rounded-xl bg-[#0E141B] border border-slate-700 text-slate-200 hover:border-slate-500 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Заново</span>
              </button>
            </div>
          </div>

          {/* Lessons by this teacher */}
          <div className="bg-[#161F29] border border-slate-800 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-white px-1">
              <BookOpen className="w-4 h-4 text-[#D4A853]" />
              <span>Уроки наставника ({teacherLessons.length})</span>
            </div>

            {teacherLessons.map((lesson) => {
              const isCurrent = lesson.id === activeLesson.id;
              const done = completedLessonIds.includes(lesson.id);
              return (
                <button
                  key={lesson.id}
                  type="button"
                  onClick={() => startLesson(lesson)}
                  className={`w-full min-h-[54px] p-3 rounded-xl border text-left flex items-center justify-between gap-3 transition cursor-pointer ${
                    isCurrent
                      ? 'bg-[#1D2836] border-[#D4A853]'
                      : 'bg-[#0E141B] border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{lesson.title}</p>
                    <p className="text-xs text-slate-400">
                      {lesson.category} · +{lesson.xpReward} к рейтингу обучения
                    </p>
                  </div>
                  {done ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  ) : (
                    <span className="text-xs text-slate-500 shrink-0">Открыть</span>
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
