import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCw,
  Save,
  SkipBack,
  SkipForward,
  Trash2,
  X,
} from 'lucide-react';
import type { ExtendedBoardTheme, MatchRecord, PieceStyle, SavedGameRecord } from '../types/chess';
import { parsePgnReplay } from '../utils/clubData';
import { ChessBoardView } from './ChessBoardView';

export type ReplaySource =
  | { kind: 'match'; match: MatchRecord; whiteName: string; blackName: string }
  | { kind: 'saved'; game: SavedGameRecord };

interface Props {
  source: ReplaySource | null;
  boardTheme: ExtendedBoardTheme;
  pieceStyle?: PieceStyle;
  isAuthenticated: boolean;
  alreadySavedMatchIds: Set<string>;
  onClose: () => void;
  onSaveMatchToArchive?: (match: MatchRecord, title: string, notes: string) => Promise<void>;
  onUpdateSavedNotes?: (gameId: string, title: string, notes: string) => Promise<void>;
  onDeleteSavedGame?: (gameId: string) => Promise<void>;
}

export const MatchReplayModal: React.FC<Props> = ({
  source,
  boardTheme,
  pieceStyle = 'classic',
  isAuthenticated,
  alreadySavedMatchIds,
  onClose,
  onSaveMatchToArchive,
  onUpdateSavedNotes,
  onDeleteSavedGame,
}) => {
  const [step, setStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [orientation, setOrientation] = useState<'w' | 'b'>('w');
  const [titleInput, setTitleInput] = useState('');
  const [notesInput, setNotesInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const pgn = source ? (source.kind === 'match' ? source.match.pgn : source.game.pgn) : '';
  const replay = useMemo(() => parsePgnReplay(pgn), [pgn]);

  useEffect(() => {
    if (!source) return;
    setStep(0);
    setIsPlaying(false);
    setNotice(null);
    if (source.kind === 'match') {
      setOrientation(source.match.playerColor);
      setTitleInput(`${source.whiteName} — ${source.blackName}`);
      setNotesInput('');
    } else {
      setOrientation('w');
      setTitleInput(source.game.title);
      setNotesInput(source.game.notes);
    }
  }, [source]);

  useEffect(() => {
    if (!source) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && ['INPUT', 'TEXTAREA'].includes(target.tagName);
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (inInput) return;
      if (e.key === 'ArrowRight') {
        setIsPlaying(false);
        setStep((s) => Math.min(replay.fens.length - 1, s + 1));
      } else if (e.key === 'ArrowLeft') {
        setIsPlaying(false);
        setStep((s) => Math.max(0, s - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [source, replay.fens.length, onClose]);

  useEffect(() => {
    if (!isPlaying || !source) return;
    if (step >= replay.fens.length - 1) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setStep((s) => Math.min(replay.fens.length - 1, s + 1));
    }, 900);
    return () => window.clearTimeout(timer);
  }, [isPlaying, step, replay.fens.length, source]);

  if (!source) return null;

  const isSaved =
    source.kind === 'saved' || alreadySavedMatchIds.has(source.match.matchId);
  const currentFen = replay.fens[step] || replay.fens[0];
  const currentLastMove = replay.lastMoves[step] || null;
  const whiteLabel = source.kind === 'match' ? source.whiteName : source.game.whiteName;
  const blackLabel = source.kind === 'match' ? source.blackName : source.game.blackName;
  const resultLabel =
    (source.kind === 'match' ? source.match.result : source.game.result) === 'win'
      ? 'Победа'
      : (source.kind === 'match' ? source.match.result : source.game.result) === 'loss'
        ? 'Поражение'
        : 'Ничья';

  const handleSave = async () => {
    if (source.kind === 'match' && onSaveMatchToArchive) {
      setBusy(true);
      setNotice(null);
      try {
        await onSaveMatchToArchive(source.match, titleInput, notesInput);
        setNotice('Партия сохранена в ваш архив.');
      } catch (err) {
        setNotice(err instanceof Error ? err.message : 'Не удалось сохранить партию.');
      } finally {
        setBusy(false);
      }
    } else if (source.kind === 'saved' && onUpdateSavedNotes) {
      setBusy(true);
      setNotice(null);
      try {
        await onUpdateSavedNotes(source.game.gameId, titleInput, notesInput);
        setNotice('Заметки обновлены.');
      } catch (err) {
        setNotice(err instanceof Error ? err.message : 'Не удалось обновить заметки.');
      } finally {
        setBusy(false);
      }
    }
  };

  const handleDelete = async () => {
    if (source.kind !== 'saved' || !onDeleteSavedGame) return;
    setBusy(true);
    try {
      await onDeleteSavedGame(source.game.gameId);
      onClose();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Не удалось удалить партию.');
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-3 sm:p-5 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="replay-modal-title"
        className="w-full max-w-4xl rounded-2xl bg-[#161F29] border border-slate-700 p-4 sm:p-6 shadow-2xl space-y-4 my-auto animate-modal-in"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#D4A853]">
              Разбор партии · {resultLabel} · {replay.moves.length} полуходов
            </p>
            <h2
              id="replay-modal-title"
              className="font-display text-2xl font-bold text-white truncate"
            >
              {whiteLabel} — {blackLabel}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Закрыть разбор партии"
            onClick={onClose}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg bg-[#0E141B] border border-slate-700 text-slate-300 hover:text-white cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
          {/* Board Column */}
          <div className="md:col-span-7 space-y-3">
            <div className="max-w-[440px] mx-auto">
              <ChessBoardView
                fen={currentFen}
                orientation={orientation}
                theme={boardTheme}
                pieceStyle={pieceStyle}
                interactive={false}
                lastMove={currentLastMove}
                onMove={() => false}
              />
            </div>

            <div className="max-w-[440px] mx-auto flex items-center justify-between gap-2 bg-[#0E141B] border border-slate-800 rounded-xl p-2">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="В начало"
                  onClick={() => {
                    setIsPlaying(false);
                    setStep(0);
                  }}
                  disabled={step === 0}
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
                >
                  <SkipBack className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Предыдущий ход"
                  onClick={() => {
                    setIsPlaying(false);
                    setStep((s) => Math.max(0, s - 1));
                  }}
                  disabled={step === 0}
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label={isPlaying ? 'Пауза' : 'Автопросмотр'}
                  onClick={() => {
                    if (step >= replay.fens.length - 1) setStep(0);
                    setIsPlaying((p) => !p);
                  }}
                  disabled={replay.moves.length === 0}
                  className="min-h-[38px] px-3 flex items-center justify-center gap-1.5 rounded-lg bg-[#D4A853] text-[#0E141B] text-xs font-semibold hover:brightness-110 disabled:opacity-40 cursor-pointer"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span className="font-mono-tabular">
                    {step}/{replay.moves.length}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label="Следующий ход"
                  onClick={() => {
                    setIsPlaying(false);
                    setStep((s) => Math.min(replay.fens.length - 1, s + 1));
                  }}
                  disabled={step >= replay.fens.length - 1}
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="В конец"
                  onClick={() => {
                    setIsPlaying(false);
                    setStep(replay.fens.length - 1);
                  }}
                  disabled={step >= replay.fens.length - 1}
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-300 hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
                >
                  <SkipForward className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                aria-label="Перевернуть доску"
                onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                className="min-h-[38px] px-2.5 flex items-center gap-1 rounded-lg bg-[#161F29] border border-slate-700 text-xs text-slate-200 hover:border-slate-500 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Доска</span>
              </button>
            </div>
          </div>

          {/* Moves & Notes Column */}
          <div className="md:col-span-5 space-y-4">
            <div className="bg-[#0E141B] border border-slate-800 rounded-xl p-3">
              <p className="text-xs font-semibold text-slate-300 mb-2">Ходы партии</p>
              <div className="h-[170px] overflow-y-auto club-scroll space-y-1 text-xs font-mono-tabular">
                {!replay.valid ? (
                  <p className="text-rose-300 py-8 text-center">
                    Не удалось прочитать запись ходов (PGN).
                  </p>
                ) : replay.movePairs.length === 0 ? (
                  <p className="text-slate-500 py-8 text-center">Ходы не записаны.</p>
                ) : (
                  replay.movePairs.map((pair) => (
                    <div key={pair.num} className="grid grid-cols-12 items-center gap-1">
                      <span className="col-span-2 text-slate-500">{pair.num}.</span>
                      <button
                        type="button"
                        onClick={() => {
                          setIsPlaying(false);
                          setStep(pair.wIdx);
                        }}
                        className={`col-span-5 text-left px-2 py-1 rounded cursor-pointer transition-colors ${
                          step === pair.wIdx
                            ? 'bg-[#D4A853]/25 text-[#D4A853] font-bold'
                            : 'text-slate-200 hover:bg-slate-800'
                        }`}
                      >
                        {pair.w}
                      </button>
                      {pair.b && pair.bIdx !== undefined ? (
                        <button
                          type="button"
                          onClick={() => {
                            setIsPlaying(false);
                            setStep(pair.bIdx!);
                          }}
                          className={`col-span-5 text-left px-2 py-1 rounded cursor-pointer transition-colors ${
                            step === pair.bIdx
                              ? 'bg-[#D4A853]/25 text-[#D4A853] font-bold'
                              : 'text-slate-300 hover:bg-slate-800'
                          }`}
                        >
                          {pair.b}
                        </button>
                      ) : (
                        <span className="col-span-5" />
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            {isAuthenticated && (
              <div className="bg-[#0E141B] border border-slate-800 rounded-xl p-3.5 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <Bookmark className="w-4 h-4 text-[#D4A853]" />
                  <span>
                    {source.kind === 'saved'
                      ? 'Название и заметки'
                      : isSaved
                        ? 'Уже в архиве'
                        : 'Сохранить в архив'}
                  </span>
                </div>

                {(source.kind === 'saved' || !isSaved) && (
                  <>
                    <input
                      type="text"
                      value={titleInput}
                      onChange={(e) => setTitleInput(e.target.value)}
                      maxLength={80}
                      placeholder="Название партии"
                      aria-label="Название партии"
                      className="w-full min-h-[38px] rounded-lg bg-[#161F29] border border-slate-700 px-3 text-xs text-white focus:outline-none focus:border-[#D4A853]"
                    />
                    <textarea
                      value={notesInput}
                      onChange={(e) => setNotesInput(e.target.value)}
                      maxLength={500}
                      rows={3}
                      placeholder="Разбор ключевых ходов, ошибки или идеи..."
                      aria-label="Заметки к партии"
                      className="w-full rounded-lg bg-[#161F29] border border-slate-700 p-2.5 text-xs text-white resize-none focus:outline-none focus:border-[#D4A853]"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy || titleInput.trim().length < 2}
                        onClick={handleSave}
                        className="flex-1 min-h-[38px] rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>
                          {busy
                            ? 'Сохранение...'
                            : source.kind === 'saved'
                              ? 'Сохранить заметки'
                              : 'В архив'}
                        </span>
                      </button>
                      {source.kind === 'saved' && onDeleteSavedGame && (
                        <button
                          type="button"
                          aria-label="Удалить из архива"
                          disabled={busy}
                          onClick={handleDelete}
                          className="min-h-[38px] px-3 rounded-lg bg-rose-950/50 border border-rose-700/50 text-rose-300 hover:bg-rose-900/50 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </>
                )}

                {notice && <p className="text-xs text-emerald-400">{notice}</p>}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
