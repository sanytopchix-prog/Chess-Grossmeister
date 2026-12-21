export type OutcomeKind = 'win' | 'loss' | 'draw';

export interface OutcomeParticle {
  id: number;
  leftPct: number;
  topPct: number;
  driftX: number;
  riseY: number;
  sizePx: number;
  delayMs: number;
  durationMs: number;
  rotateDeg: number;
  color: string;
  shape: 'diamond' | 'bar' | 'dot';
}

export interface OutcomeTheme {
  kind: OutcomeKind;
  badgeText: string;
  borderClass: string;
  titleClass: string;
  accentColor: string;
  scrimStyle: string;
  haloColor: string;
  primaryButtonClass: string;
}

const WIN_COLORS = ['#D4A853', '#F3D27A', '#10B981', '#FDE68A', '#E2B95F'];
const DRAW_COLORS = ['#CBD5E1', '#D4A853', '#94A3B8', '#E2E8F0'];

function pseudoRandom(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Generates deterministic, GPU-friendly particle descriptors for game outcomes.
 * Defeat intentionally returns zero celebratory particles.
 */
export function buildOutcomeParticles(kind: OutcomeKind): OutcomeParticle[] {
  if (kind === 'loss') return [];

  const count = kind === 'win' ? 18 : 10;
  const palette = kind === 'win' ? WIN_COLORS : DRAW_COLORS;
  const particles: OutcomeParticle[] = [];

  for (let i = 0; i < count; i++) {
    const r1 = pseudoRandom(i + 1);
    const r2 = pseudoRandom(i + 31);
    const r3 = pseudoRandom(i + 67);
    const r4 = pseudoRandom(i + 101);
    const r5 = pseudoRandom(i + 149);

    if (kind === 'win') {
      const angleSpread = (r1 - 0.5) * 2;
      particles.push({
        id: i,
        leftPct: 50 + angleSpread * 38,
        topPct: 48 + (r2 - 0.5) * 20,
        driftX: angleSpread * (42 + r3 * 54),
        riseY: -(68 + r4 * 96),
        sizePx: 5 + Math.round(r3 * 6),
        delayMs: Math.round(r2 * 420),
        durationMs: 1250 + Math.round(r5 * 850),
        rotateDeg: Math.round((r4 - 0.5) * 320),
        color: palette[i % palette.length],
        shape: i % 3 === 0 ? 'bar' : i % 3 === 1 ? 'diamond' : 'dot',
      });
    } else {
      // Gentle horizontal equilibrium motes radiating softly from center
      const side = i % 2 === 0 ? -1 : 1;
      const tier = Math.floor(i / 2);
      particles.push({
        id: i,
        leftPct: 50 + side * (12 + tier * 6),
        topPct: 44 + (r2 - 0.5) * 26,
        driftX: side * (22 + r3 * 36),
        riseY: (r4 - 0.5) * 22,
        sizePx: 4 + Math.round(r3 * 4),
        delayMs: 120 + tier * 95,
        durationMs: 1800 + Math.round(r5 * 600),
        rotateDeg: 45,
        color: palette[i % palette.length],
        shape: i % 2 === 0 ? 'diamond' : 'dot',
      });
    }
  }

  return particles;
}

/**
 * Eases an integer ELO delta from 0 to targetDelta using cubic ease-out.
 */
export function interpolateEloDelta(targetDelta: number, progress: number): number {
  const clamped = Math.max(0, Math.min(1, progress));
  const eased = 1 - Math.pow(1 - clamped, 3);
  const value = Math.round(targetDelta * eased);
  return value === 0 ? 0 : value;
}

export function getOutcomeTheme(kind: OutcomeKind): OutcomeTheme {
  switch (kind) {
    case 'win':
      return {
        kind: 'win',
        badgeText: '1 — 0 · Триумф',
        borderClass: 'border-[#D4A853]/70 shadow-[0_24px_64px_rgba(212,168,83,0.22)]',
        titleClass: 'text-[#F6DC93]',
        accentColor: '#D4A853',
        scrimStyle:
          'radial-gradient(circle at 50% 42%, rgba(212,168,83,0.22) 0%, rgba(16,185,129,0.12) 38%, rgba(7,11,16,0.78) 100%)',
        haloColor: 'rgba(212,168,83,0.45)',
        primaryButtonClass:
          'bg-[#D4A853] text-[#0E141B] hover:brightness-110 shadow-[0_8px_22px_rgba(212,168,83,0.28)]',
      };
    case 'loss':
      return {
        kind: 'loss',
        badgeText: '0 — 1 · Партия окончена',
        borderClass: 'border-rose-500/40 shadow-[0_24px_64px_rgba(127,29,29,0.28)]',
        titleClass: 'text-rose-200',
        accentColor: '#FB7185',
        scrimStyle:
          'radial-gradient(circle at 50% 44%, rgba(159,18,57,0.20) 0%, rgba(15,23,42,0.78) 54%, rgba(6,9,13,0.88) 100%)',
        haloColor: 'rgba(244,63,94,0.28)',
        primaryButtonClass:
          'bg-slate-100 text-[#0E141B] hover:bg-white shadow-[0_8px_22px_rgba(15,23,42,0.35)]',
      };
    case 'draw':
      return {
        kind: 'draw',
        badgeText: '½ — ½ · Равенство сил',
        borderClass: 'border-slate-400/45 shadow-[0_24px_64px_rgba(148,163,184,0.18)]',
        titleClass: 'text-slate-100',
        accentColor: '#CBD5E1',
        scrimStyle:
          'radial-gradient(circle at 50% 44%, rgba(203,213,225,0.16) 0%, rgba(30,41,59,0.68) 48%, rgba(7,11,16,0.80) 100%)',
        haloColor: 'rgba(203,213,225,0.34)',
        primaryButtonClass:
          'bg-[#D4A853] text-[#0E141B] hover:brightness-110 shadow-[0_8px_22px_rgba(212,168,83,0.20)]',
      };
  }
}

export function formatEloDelta(value: number): string {
  return value > 0 ? `+${value} ELO` : `${value} ELO`;
}
