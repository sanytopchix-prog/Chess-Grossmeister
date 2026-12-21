import React, { useEffect, useMemo, useState } from 'react';
import {
  buildOutcomeParticles,
  formatEloDelta,
  getOutcomeTheme,
  interpolateEloDelta,
  type OutcomeKind,
} from '../utils/outcomeEffects';

interface Props {
  kind: OutcomeKind;
  title: string;
  subtitle: string;
  scoreLabel?: string;
  eloDelta: number | null;
  primaryLabel: string;
  primaryDisabled?: boolean;
  onPrimaryAction: () => void;
  secondaryLabel?: string;
  onSecondaryAction?: () => void;
}

const WinEmblem: React.FC = () => (
  <svg
    viewBox="0 0 88 88"
    className="w-20 h-20 mx-auto overflow-visible"
    aria-hidden="true"
  >
    <circle
      cx="44"
      cy="44"
      r="36"
      fill="rgba(212,168,83,0.12)"
      stroke="#D4A853"
      strokeWidth="1.75"
      strokeOpacity="0.65"
    />
    <path
      d="M21 56 L26 32 L36.5 43 L44 25 L51.5 43 L62 32 L67 56 Z"
      fill="url(#winCrownFill)"
      stroke="#FBE4A0"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
    <rect x="21" y="58.5" width="46" height="5.5" rx="2.75" fill="#D4A853" />
    <circle cx="26" cy="29.5" r="2.7" fill="#FBE4A0" />
    <circle cx="44" cy="22.5" r="3.2" fill="#FFF3C7" />
    <circle cx="62" cy="29.5" r="2.7" fill="#FBE4A0" />
    <defs>
      <linearGradient id="winCrownFill" x1="21" y1="24" x2="67" y2="62" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FDE68A" />
        <stop offset="55%" stopColor="#D4A853" />
        <stop offset="100%" stopColor="#9A6F22" />
      </linearGradient>
    </defs>
  </svg>
);

const LossEmblem: React.FC = () => (
  <svg
    viewBox="0 0 88 88"
    className="w-20 h-20 mx-auto overflow-visible"
    aria-hidden="true"
  >
    <circle
      cx="44"
      cy="44"
      r="36"
      fill="rgba(244,63,94,0.08)"
      stroke="#FB7185"
      strokeWidth="1.5"
      strokeOpacity="0.4"
      strokeDasharray="4 4"
    />
    {/* Ground shadow beneath the toppled king */}
    <ellipse cx="47" cy="64" rx="24" ry="4" fill="rgba(0,0,0,0.45)" />
    {/* Fallen king silhouette animated by CSS class */}
    <g className="animate-king-topple" style={{ transformOrigin: '44px 58px', transformBox: 'view-box' }}>
      <path d="M44 18 L44 27 M39.5 22.5 L48.5 22.5" stroke="#FDA4AF" strokeWidth="2.4" strokeLinecap="round" />
      <path
        d="M36 33 C36 28.5 52 28.5 52 33 C52 37 48.5 41 48 45 L51.5 54 L36.5 54 L40 45 C39.5 41 36 37 36 33 Z"
        fill="#334155"
        stroke="#FDA4AF"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <rect x="33" y="54" width="22" height="5.5" rx="2.5" fill="#475569" stroke="#FDA4AF" strokeWidth="1.4" />
    </g>
  </svg>
);

const DrawEmblem: React.FC = () => (
  <svg
    viewBox="0 0 88 88"
    className="w-20 h-20 mx-auto overflow-visible"
    aria-hidden="true"
  >
    <circle
      cx="44"
      cy="44"
      r="36"
      fill="rgba(203,213,225,0.08)"
      stroke="#CBD5E1"
      strokeWidth="1.5"
      strokeOpacity="0.55"
    />
    {/* Equilibrium beam */}
    <g className="animate-draw-balance" style={{ transformOrigin: '44px 42px', transformBox: 'view-box' }}>
      <line x1="22" y1="42" x2="66" y2="42" stroke="#D4A853" strokeWidth="2" strokeLinecap="round" />
      <circle cx="44" cy="42" r="3.5" fill="#D4A853" />
      {/* White pawn side */}
      <circle cx="28" cy="31" r="5" fill="#F1F5F9" stroke="#94A3B8" strokeWidth="1.4" />
      <path d="M22.5 51 L25 38 L31 38 L33.5 51 Z" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="1.4" strokeLinejoin="round" />
      {/* Dark pawn side */}
      <circle cx="60" cy="31" r="5" fill="#1E293B" stroke="#CBD5E1" strokeWidth="1.4" />
      <path d="M54.5 51 L57 38 L63 38 L65.5 51 Z" fill="#334155" stroke="#CBD5E1" strokeWidth="1.4" strokeLinejoin="round" />
    </g>
    <line x1="30" y1="60" x2="58" y2="60" stroke="#94A3B8" strokeWidth="1.8" strokeLinecap="round" strokeOpacity="0.65" />
    <path d="M44 45 L44 60" stroke="#D4A853" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

export const GameOutcomeOverlay: React.FC<Props> = ({
  kind,
  title,
  subtitle,
  scoreLabel,
  eloDelta,
  primaryLabel,
  primaryDisabled = false,
  onPrimaryAction,
  secondaryLabel,
  onSecondaryAction,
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
    const startDelay = 280;
    const duration = 680;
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

  return (
    <div
      data-testid="game-outcome-overlay"
      data-outcome={kind}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      style={{ background: theme.scrimStyle }}
      className="absolute inset-0 z-20 flex items-center justify-center p-4 rounded-xl max-w-[540px] mx-auto overflow-hidden animate-outcome-scrim"
    >
      {/* Expanding radial halo ring */}
      <span
        aria-hidden="true"
        style={{ borderColor: theme.haloColor }}
        className={`pointer-events-none absolute w-40 h-40 rounded-full border-2 ${
          kind === 'win'
            ? 'animate-halo-win'
            : kind === 'draw'
              ? 'animate-halo-draw'
              : 'animate-halo-loss'
        }`}
      />

      {/* Deterministic outcome particles (win & draw only) */}
      {particles.length > 0 && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          {particles.map((p) => (
            <span
              key={p.id}
              style={
                {
                  left: `${p.leftPct}%`,
                  top: `${p.topPct}%`,
                  width: p.shape === 'bar' ? `${p.sizePx * 1.8}px` : `${p.sizePx}px`,
                  height: p.shape === 'bar' ? `${Math.max(3, Math.round(p.sizePx * 0.55))}px` : `${p.sizePx}px`,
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

      {/* Main Outcome Card */}
      <div
        className={`relative z-10 w-full max-w-[310px] bg-[#141D27]/96 border rounded-2xl p-6 text-center space-y-3 ${theme.borderClass} ${
          kind === 'win'
            ? 'animate-outcome-card-win'
            : kind === 'draw'
              ? 'animate-outcome-card-draw'
              : 'animate-outcome-card-loss'
        }`}
      >
        <div className="pt-1">
          {kind === 'win' ? (
            <div className="animate-crown-rise">
              <WinEmblem />
            </div>
          ) : kind === 'loss' ? (
            <LossEmblem />
          ) : (
            <DrawEmblem />
          )}
        </div>

        <p
          style={{ color: theme.accentColor }}
          className="text-xs font-semibold tracking-wide font-mono-tabular"
        >
          {scoreLabel || theme.badgeText}
        </p>

        <h2 className={`font-display text-3xl font-bold leading-tight text-balance ${theme.titleClass}`}>
          {title}
        </h2>

        <p className="text-sm text-slate-300 leading-relaxed">{subtitle}</p>

        {eloDelta !== null && (
          <div className="pt-1">
            <span
              className={`inline-block font-mono-tabular text-xl font-bold animate-elo-pop ${
                eloDelta > 0
                  ? 'text-emerald-400'
                  : eloDelta < 0
                    ? 'text-rose-400'
                    : 'text-slate-300'
              }`}
            >
              {formatEloDelta(animatedDelta)}
            </span>
          </div>
        )}

        <div className="space-y-2 pt-2">
          <button
            type="button"
            disabled={primaryDisabled}
            onClick={onPrimaryAction}
            className={`w-full min-h-[44px] rounded-xl font-semibold text-sm active:scale-[0.97] disabled:opacity-60 transition-all duration-200 cursor-pointer ${theme.primaryButtonClass}`}
          >
            {primaryLabel}
          </button>

          {secondaryLabel && onSecondaryAction && (
            <button
              type="button"
              onClick={onSecondaryAction}
              className="w-full min-h-[42px] rounded-xl bg-[#0E141B] border border-slate-700 text-slate-200 hover:border-slate-500 active:scale-[0.98] font-semibold text-xs transition-all duration-150 cursor-pointer"
            >
              {secondaryLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
