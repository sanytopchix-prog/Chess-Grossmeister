import React from 'react';
import {
  Bot,
  Clock,
  Crown,
  Handshake,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type { LocalCheatState } from '../utils/localCheats';

interface LocalCheatsPanelProps {
  cheatState: LocalCheatState;
  cheatUsedInMatch: boolean;
  isGameOver: boolean;
  isLocalTwoPlayer: boolean;
  lastNotice: string | null;
  onToggleFreezeBot: () => void;
  onToggleWeakBot: () => void;
  onToggleFreezeClock: () => void;
  onAutoBestMove: () => void;
  onAddPlayerTime: () => void;
  onRemoveEnemyPiece: () => void;
  onPromotePawn: () => void;
  onSpawnQueen: () => void;
  onForceUndo: () => void;
  onInstantOutcome: (kind: 'win' | 'loss' | 'draw') => void;
  onClose: () => void;
}

export const LocalCheatsPanel: React.FC<LocalCheatsPanelProps> = ({
  cheatState,
  cheatUsedInMatch,
  isGameOver,
  isLocalTwoPlayer,
  lastNotice,
  onToggleFreezeBot,
  onToggleWeakBot,
  onToggleFreezeClock,
  onAutoBestMove,
  onAddPlayerTime,
  onRemoveEnemyPiece,
  onPromotePawn,
  onSpawnQueen,
  onForceUndo,
  onInstantOutcome,
  onClose,
}) => {
  return (
    <div
      data-testid="local-cheats-panel"
      className="bg-[#121A24] border border-amber-500/40 rounded-2xl p-4 space-y-3.5 shadow-[0_12px_32px_rgba(0,0,0,0.35)] animate-subpanel-in"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <Zap className="w-4 h-4 text-[#D4A853] shrink-0" />
            <h3 className="font-display text-base font-bold text-white leading-tight">
              Локальные читы (APK)
            </h3>
          </div>
          <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
            Работают только офлайн против бота или на одном экране. Рейтинг и таблица лидеров не затрагиваются.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Скрыть панель читов"
          className="w-8 h-8 rounded-lg bg-[#0E141B] border border-slate-700 text-slate-400 hover:text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {cheatUsedInMatch && (
        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-500/12 border border-amber-500/35 text-[11px] text-amber-200">
          <ShieldAlert className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span>Режим песочницы активен: результат этой партии не влияет на ELO и статистику.</span>
        </div>
      )}

      {lastNotice && (
        <p className="text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-2.5 py-1.5">
          {lastNotice}
        </p>
      )}

      {/* Toggles */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {!isLocalTwoPlayer && (
          <button
            type="button"
            aria-pressed={cheatState.freezeBot}
            onClick={onToggleFreezeBot}
            className={`min-h-[40px] px-2.5 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              cheatState.freezeBot
                ? 'bg-[#D4A853]/20 border-[#D4A853] text-[#F5D061]'
                : 'bg-[#0E141B] border-slate-700 text-slate-300 hover:border-slate-500'
            }`}
          >
            <Bot className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{cheatState.freezeBot ? 'Бот на паузе' : 'Стоп бот'}</span>
          </button>
        )}

        {!isLocalTwoPlayer && (
          <button
            type="button"
            aria-pressed={cheatState.weakBot}
            onClick={onToggleWeakBot}
            className={`min-h-[40px] px-2.5 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              cheatState.weakBot
                ? 'bg-[#D4A853]/20 border-[#D4A853] text-[#F5D061]'
                : 'bg-[#0E141B] border-slate-700 text-slate-300 hover:border-slate-500'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{cheatState.weakBot ? 'Поддаётся: вкл' : 'Бот поддаётся'}</span>
          </button>
        )}

        <button
          type="button"
          aria-pressed={cheatState.freezePlayerClock}
          onClick={onToggleFreezeClock}
          className={`min-h-[40px] px-2.5 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
            cheatState.freezePlayerClock
              ? 'bg-[#D4A853]/20 border-[#D4A853] text-[#F5D061]'
              : 'bg-[#0E141B] border-slate-700 text-slate-300 hover:border-slate-500'
          }`}
        >
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{cheatState.freezePlayerClock ? 'Часы стоят' : 'Стоп часы'}</span>
        </button>
      </div>

      {/* Action Cheats */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={isGameOver}
          onClick={onAutoBestMove}
          className="min-h-[40px] px-2.5 py-2 rounded-xl bg-sky-500/15 border border-sky-500/35 text-sky-200 hover:bg-sky-500/25 disabled:opacity-40 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
        >
          <Zap className="w-3.5 h-3.5 shrink-0" />
          <span>Автоход</span>
        </button>

        <button
          type="button"
          disabled={isGameOver}
          onClick={onAddPlayerTime}
          className="min-h-[40px] px-2.5 py-2 rounded-xl bg-[#0E141B] border border-slate-700 text-slate-200 hover:border-slate-500 disabled:opacity-40 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
        >
          <Clock className="w-3.5 h-3.5 shrink-0" />
          <span>+5 мин себе</span>
        </button>

        <button
          type="button"
          disabled={isGameOver}
          onClick={onRemoveEnemyPiece}
          className="min-h-[40px] px-2.5 py-2 rounded-xl bg-rose-500/12 border border-rose-500/35 text-rose-200 hover:bg-rose-500/20 disabled:opacity-40 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5 shrink-0" />
          <span>Убрать фигуру</span>
        </button>

        <button
          type="button"
          disabled={isGameOver}
          onClick={onPromotePawn}
          className="min-h-[40px] px-2.5 py-2 rounded-xl bg-emerald-500/12 border border-emerald-500/35 text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-40 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
        >
          <Crown className="w-3.5 h-3.5 shrink-0" />
          <span>Пешку в ферзя</span>
        </button>

        <button
          type="button"
          disabled={isGameOver}
          onClick={onSpawnQueen}
          className="min-h-[40px] px-2.5 py-2 rounded-xl bg-emerald-500/12 border border-emerald-500/35 text-emerald-200 hover:bg-emerald-500/20 disabled:opacity-40 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span>+1 ферзь</span>
        </button>

        <button
          type="button"
          disabled={isGameOver}
          onClick={onForceUndo}
          className="min-h-[40px] px-2.5 py-2 rounded-xl bg-[#0E141B] border border-slate-700 text-slate-200 hover:border-slate-500 disabled:opacity-40 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
          <span>Шаг назад</span>
        </button>
      </div>

      {/* Instant Outcomes for Sandbox & Animation Preview */}
      <div className="pt-2 border-t border-slate-800 space-y-1.5">
        <p className="text-[11px] font-medium text-slate-400">Мгновенный исход (без ELO)</p>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={isGameOver}
            onClick={() => onInstantOutcome('win')}
            className="min-h-[36px] rounded-xl bg-[#81B64C]/20 border border-[#81B64C]/50 text-[#A8DF6E] hover:bg-[#81B64C]/30 disabled:opacity-40 text-xs font-semibold flex items-center justify-center gap-1 transition cursor-pointer"
          >
            <Crown className="w-3.5 h-3.5" />
            <span>Победа</span>
          </button>
          <button
            type="button"
            disabled={isGameOver}
            onClick={() => onInstantOutcome('loss')}
            className="min-h-[36px] rounded-xl bg-[#CA3431]/20 border border-[#CA3431]/50 text-[#F87171] hover:bg-[#CA3431]/30 disabled:opacity-40 text-xs font-semibold flex items-center justify-center gap-1 transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Поражение</span>
          </button>
          <button
            type="button"
            disabled={isGameOver}
            onClick={() => onInstantOutcome('draw')}
            className="min-h-[36px] rounded-xl bg-slate-700/40 border border-slate-500/40 text-slate-200 hover:bg-slate-700/60 disabled:opacity-40 text-xs font-semibold flex items-center justify-center gap-1 transition cursor-pointer"
          >
            <Handshake className="w-3.5 h-3.5" />
            <span>Ничья</span>
          </button>
        </div>
      </div>
    </div>
  );
};
