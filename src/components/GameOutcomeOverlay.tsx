import React, { useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import {
  buildOutcomeParticles,
  formatEloDelta,
  getOutcomeTheme,
  interpolateEloDelta,
  type OutcomeKind,
} from '../utils/outcomeEffects';

export interface OutcomePlayerInfo {
  name: string;
  elo?: number;
  imageUrl?: string | null;
  won: boolean;
  draw: boolean;
}

interface Props {
  kind: OutcomeKind;
  title: string;
  subtitle: string;
  scoreLabel?: string;
  eloDelta: number | null;
  currentRating?: number | null;
  leftPlayer?: OutcomePlayerInfo;
  rightPlayer?: OutcomePlayerInfo;
  lossSymbol?: 'checkmate' | 'resign';
  primaryLabel: string;
  primaryDisabled?: boolean;
  onPrimaryAction: () => void;
  secondaryLabel?: string;
  onSecondaryAction?: () => void;
  onInspectBoard?: () => void;
}

const MiniCrown: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden="true">
    <path d="M3 18L4.5 7.5L9.5 12L12 5L14.5 12L19.5 7.5L21 18H3ZM4 20H20V21.5H4V20Z" />
  </svg>
);

const PlayerTile: React.FC<{ player: OutcomePlayerInfo }> = ({ player }) => {
  const initial = (player.name || 'И')[0]?.toUpperCase() || 'И';
  return (
    <div className="flex flex-col items-center gap-1.5 min-w-0 flex-1">
      <div className="relative">
        <div
          className={`w-12 h-12 rounded-xl overflow-hidden flex items-center justify-center font-display text-lg font-bold border-3 transition-transform duration-300 ${
            player.won
              ? 'border-[#81B64C] bg-[#81B64C]/20 text-white shadow-[0_0_0_3px_rgba(129,182,76,0.22)]'
              : player.draw
                ? 'border-slate-400/70 bg-slate-700/50 text-slate-100'
                : 'border-slate-600/70 bg-[#0E141B] text-slate-400 opacity-80'
          }`}
        >
          {player.imageUrl ? (
            <img
              src={player.imageUrl}
              alt={player.name}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            <span>{initial}</span>
          )}
        </div>
        {player.won && (
          <span
            aria-hidden="true"
            className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-[#81B64C] text-white border-2 border-[#1E2024] flex items-center justify-center shadow-md animate-king-badge-pop"
          >
            <MiniCrown className="w-3.5 h-3.5" />
          </span>
        )}
      </div>
      <p
        className={`text-xs font-semibold truncate max-w-[104px] ${
          player.won ? 'text-white' : player.draw ? 'text-slate-200' : 'text-slate-400'
        }`}
      >
        {player.name}
      </p>
      {typeof player.elo === 'number' && (
        <span className="text-[11px] font-mono-tabular text-slate-400 leading-none">
          {player.elo}
        </span>
      )}
    </div>
  );
};

export const GameOutcomeOverlay: React.FC<Props> = ({
  kind,
  title,
  subtitle,
  scoreLabel,
  eloDelta,
  currentRating = null,
  leftPlayer,
  rightPlayer,
  lossSymbol = 'checkmate',
  primaryLabel,
  primaryDisabled = false,
  onPrimaryAction,
  secondaryLabel,
  onSecondaryAction,
  onInspectBoard,
}) => {
  const theme = getOutcomeTheme(kind);
  const particles = useMemo(() => buildOutcomeParticles(kind), [kind]);
  const [animatedDelta, setAnimatedDelta] = useState<number>(0);

  useEffect(() => {
    if (eloDelta === null) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setAnimatedDelta(eloDelta);
      return;
    }

    setAnimatedDelta(0);
    let rafId = 0;
    const startDelay = 260;
    const duration = 640;
    const startTime = performance.now() + startDelay;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      if (elapsed < 0) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }
      const progress = Math.min(1, elapsed / duration);
      setAnimatedDelta(interpolateEloDelta(eloDelta, progress));
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [eloDelta, kind]);

  const badgeLabel = scoreLabel || theme.badgeText;

  return (
    <div
      data-testid="game-outcome-overlay"
      data-outcome={kind}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      style={{ background: theme.scrimStyle }}
      className="absolute inset-0 z-25 flex items-center justify-center p-4 rounded-xl max-w-[540px] mx-auto overflow-hidden animate-outcome-scrim"
    >
      {/* Chess.com-style confetti burst on Victory & subtle motes on Draw */}
      {particles.length > 0 && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {particles.map((p) => (
            <span
              key={p.id}
              style={
                {
                  left: `${p.leftPct}%`,
                  top: `${p.topPct}%`,
                  width: p.shape === 'bar' ? `${p.sizePx * 1.9}px` : `${p.sizePx}px`,
                  height: p.shape === 'bar' ? `${Math.max(4, Math.round(p.sizePx * 0.55))}px` : `${p.sizePx}px`,
                  backgroundColor: p.color,
                  borderRadius: p.shape === 'dot' ? '9999px' : '2px',
                  '--drift-x': `${p.driftX}px`,
                  '--rise-y': `${p.riseY}px`,
                  '--spin': `${p.rotateDeg}deg`,
                  animationDelay: `${p.delayMs}ms`,
                  animationDuration: `${p.durationMs}ms`,
                } as React.CSSProperties
              }
              className={`absolute opacity-0 ${
                kind === 'win' ? 'animate-outcome-spark' : 'animate-outcome-mote'
              }`}
            />
          ))}
        </div>
      )}

      {/* Chess.com-inspired compact outcome card */}
      <div
        className={`relative z-10 w-full max-w-[320px] rounded-2xl overflow-hidden bg-[#212428] border ${theme.borderClass} ${
          kind === 'win'
            ? 'animate-outcome-card-win'
            : kind === 'draw'
              ? 'animate-outcome-card-draw'
              : 'animate-outcome-card-loss'
        }`}
      >
        {/* Solid Colored Header Banner */}
        <div
          style={{ background: theme.headerBg }}
          className="relative px-5 pt-4 pb-3.5 text-center text-white"
        >
          {onInspectBoard && (
            <button
              type="button"
              aria-label="Закрыть окно итогов"
              onClick={onInspectBoard}
              className="absolute top-2.5 right-2.5 w-8 h-8 rounded-lg bg-black/20 hover:bg-black/35 text-white/90 hover:text-white flex items-center justify-center transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          <div className="flex justify-center mb-1.5">
            {kind === 'win' ? (
              <div className="w-10 h-10 rounded-full bg-white/18 flex items-center justify-center animate-crown-rise">
                <MiniCrown className="w-5 h-5 text-white drop-shadow" />
              </div>
            ) : kind === 'loss' ? (
              <div className="w-10 h-10 rounded-full bg-[#CA3431]/90 flex items-center justify-center font-mono-tabular text-lg font-bold text-white animate-king-badge-pop">
                {lossSymbol === 'checkmate' ? '#' : '×'}
              </div>
            ) : (
              <div className="w-10 h-10 rounded-full bg-white/16 flex items-center justify-center font-mono-tabular text-lg font-bold text-white animate-draw-balance">
                ½
              </div>
            )}
          </div>

          <h2 className="font-display text-2xl sm:text-[26px] font-bold leading-tight text-white text-balance drop-shadow-sm">
            {title}
          </h2>
          <p className="text-xs font-medium text-white/88 mt-1">{subtitle}</p>
        </div>

        {/* Body: Matchup, Rating Delta & CTAs */}
        <div className="px-5 py-3.5 space-y-3 text-center">
          {leftPlayer && rightPlayer && (
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <PlayerTile player={leftPlayer} />
              <div className="flex flex-col items-center gap-0.5 shrink-0 px-1">
                <span className="text-[11px] font-bold font-mono-tabular text-slate-300">
                  {badgeLabel.split('·')[0].trim()}
                </span>
                <span className="text-[10px] text-slate-500 font-semibold">vs</span>
              </div>
              <PlayerTile player={rightPlayer} />
            </div>
          )}

          {!leftPlayer && (
            <p
              style={{ color: theme.accentColor }}
              className="text-xs font-semibold font-mono-tabular"
            >
              {badgeLabel}
            </p>
          )}

          {eloDelta !== null && (
            <div className="flex items-center justify-center gap-2 py-2 rounded-xl bg-[#16191D] border border-slate-700/70 animate-elo-pop">
              <span className="text-xs text-slate-400">Рейтинг</span>
              {typeof currentRating === 'number' && (
                <span className="font-mono-tabular text-base font-bold text-white">
                  {currentRating}
                </span>
              )}
              <span
                className={`font-mono-tabular text-base font-extrabold px-2 py-0.5 rounded-md ${
                  eloDelta > 0
                    ? 'bg-[#81B64C]/20 text-[#9FE05B]'
                    : eloDelta < 0
                      ? 'bg-[#CA3431]/20 text-[#F87171]'
                      : 'bg-slate-700/50 text-slate-300'
                }`}
              >
                {formatEloDelta(animatedDelta)}
              </span>
            </div>
          )}

          <div className="space-y-2 pt-0.5">
            <button
              type="button"
              disabled={primaryDisabled}
              onClick={onPrimaryAction}
              className={`w-full min-h-[42px] rounded-xl font-bold text-sm disabled:opacity-60 transition-all duration-150 cursor-pointer ${theme.primaryButtonClass}`}
            >
              {primaryLabel}
            </button>

            <div className="flex items-center gap-2">
              {onInspectBoard && (
                <button
                  type="button"
                  onClick={onInspectBoard}
                  className="flex-1 min-h-[38px] rounded-xl bg-[#2D3136] hover:bg-[#383D44] text-slate-200 font-semibold text-xs transition-colors cursor-pointer"
                >
                  Посмотреть доску
                </button>
              )}
              {secondaryLabel && onSecondaryAction && (
                <button
                  type="button"
                  onClick={onSecondaryAction}
                  className="flex-1 min-h-[40px] rounded-xl bg-[#2D3136] hover:bg-[#383D44] text-slate-200 font-semibold text-xs transition-colors cursor-pointer"
                >
                  {secondaryLabel}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
