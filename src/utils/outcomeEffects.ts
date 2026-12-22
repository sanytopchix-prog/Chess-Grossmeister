import { Chess, type Color, type Square } from 'chess.js';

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
  headerBg: string;
  borderClass: string;
  titleClass: string;
  accentColor: string;
  scrimStyle: string;
  haloColor: string;
  primaryButtonClass: string;
}

export interface KingBadgeInfo {
  square: Square;
  color: Color;
  kind: 'win' | 'loss' | 'draw';
  symbol: 'crown' | 'checkmate' | 'resign' | 'half';
}

const WIN_COLORS = ['#81B64C', '#F5D061', '#FFFFFF', '#A3D160', '#D4A853'];
const DRAW_COLORS = ['#CBD5E1', '#8B8987', '#E2E8F0', '#A8A29E'];

function pseudoRandom(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Generates deterministic, GPU-friendly confetti descriptors for Chess.com-style outcomes.
 */
export function buildOutcomeParticles(kind: OutcomeKind): OutcomeParticle[] {
  if (kind === 'loss') return [];

  const count = kind === 'win' ? 22 : 8;
  const palette = kind === 'win' ? WIN_COLORS : DRAW_COLORS;
  const particles: OutcomeParticle[] = [];

  for (let i = 0; i < count; i++) {
    const r1 = pseudoRandom(i + 3);
    const r2 = pseudoRandom(i + 37);
    const r3 = pseudoRandom(i + 71);
    const r4 = pseudoRandom(i + 109);
    const r5 = pseudoRandom(i + 157);

    if (kind === 'win') {
      const spread = (r1 - 0.5) * 2;
      particles.push({
        id: i,
        leftPct: 50 + spread * 30,
        topPct: 28 + (r2 - 0.5) * 14,
        driftX: spread * (65 + r3 * 85),
        riseY: -(48 + r4 * 72),
        sizePx: 6 + Math.round(r3 * 5),
        delayMs: Math.round(r2 * 280),
        durationMs: 1150 + Math.round(r5 * 700),
        rotateDeg: Math.round((r4 - 0.5) * 460),
        color: palette[i % palette.length],
        shape: i % 3 === 0 ? 'bar' : i % 3 === 1 ? 'diamond' : 'dot',
      });
    } else {
      const side = i % 2 === 0 ? -1 : 1;
      const tier = Math.floor(i / 2);
      particles.push({
        id: i,
        leftPct: 50 + side * (16 + tier * 7),
        topPct: 38 + (r2 - 0.5) * 22,
        driftX: side * (18 + r3 * 28),
        riseY: (r4 - 0.5) * 16,
        sizePx: 4 + Math.round(r3 * 3),
        delayMs: 160 + tier * 90,
        durationMs: 1650 + Math.round(r5 * 500),
        rotateDeg: 45,
        color: palette[i % palette.length],
        shape: 'dot',
      });
    }
  }

  return particles;
}

/**
 * Finds both kings' squares in the given FEN and returns Chess.com-style corner badges.
 */
export function getKingBadges(params: {
  fen: string;
  outcome: OutcomeKind | null;
  winnerColor?: Color | null;
  isCheckmate?: boolean;
}): KingBadgeInfo[] {
  if (!params.outcome) return [];

  let chess: Chess;
  try {
    chess = new Chess(params.fen);
  } catch {
    return [];
  }

  const files = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const board = chess.board();
  let whiteKing: Square | null = null;
  let blackKing: Square | null = null;

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.type === 'k') {
        const sq = `${files[c]}${8 - r}` as Square;
        if (p.color === 'w') whiteKing = sq;
        else blackKing = sq;
      }
    }
  }

  if (params.outcome === 'draw' || !params.winnerColor) {
    const out: KingBadgeInfo[] = [];
    if (whiteKing) out.push({ square: whiteKing, color: 'w', kind: 'draw', symbol: 'half' });
    if (blackKing) out.push({ square: blackKing, color: 'b', kind: 'draw', symbol: 'half' });
    return out;
  }

  const isMate = Boolean(params.isCheckmate || chess.isCheckmate());
  const out: KingBadgeInfo[] = [];

  if (whiteKing) {
    const won = params.winnerColor === 'w';
    out.push({
      square: whiteKing,
      color: 'w',
      kind: won ? 'win' : 'loss',
      symbol: won ? 'crown' : isMate ? 'checkmate' : 'resign',
    });
  }
  if (blackKing) {
    const won = params.winnerColor === 'b';
    out.push({
      square: blackKing,
      color: 'b',
      kind: won ? 'win' : 'loss',
      symbol: won ? 'crown' : isMate ? 'checkmate' : 'resign',
    });
  }

  return out;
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
        badgeText: '1 — 0 · Победа',
        headerBg: 'linear-gradient(135deg, #81B64C 0%, #6A9A3A 100%)',
        borderClass: 'border-[#81B64C]/70 shadow-[0_24px_64px_rgba(129,182,76,0.28)]',
        titleClass: 'text-white',
        accentColor: '#81B64C',
        scrimStyle:
          'radial-gradient(circle at 50% 44%, rgba(129,182,76,0.20) 0%, rgba(10,16,22,0.58) 60%, rgba(6,10,14,0.72) 100%)',
        haloColor: 'rgba(129,182,76,0.5)',
        primaryButtonClass:
          'bg-[#81B64C] text-white hover:bg-[#91C45B] shadow-[0_6px_0_0_#537D2C,0_10px_24px_rgba(129,182,76,0.25)] active:translate-y-[2px]',
      };
    case 'loss':
      return {
        kind: 'loss',
        badgeText: '0 — 1 · Поражение',
        headerBg: 'linear-gradient(135deg, #474442 0%, #2F2D2B 100%)',
        borderClass: 'border-[#CA3431]/50 shadow-[0_24px_64px_rgba(0,0,0,0.48)]',
        titleClass: 'text-white',
        accentColor: '#E04F4E',
        scrimStyle:
          'radial-gradient(circle at 50% 44%, rgba(202,52,49,0.16) 0%, rgba(12,16,22,0.62) 60%, rgba(6,9,13,0.76) 100%)',
        haloColor: 'rgba(202,52,49,0.34)',
        primaryButtonClass:
          'bg-[#81B64C] text-white hover:bg-[#91C45B] shadow-[0_6px_0_0_#537D2C,0_10px_20px_rgba(0,0,0,0.28)] active:translate-y-[2px]',
      };
    case 'draw':
      return {
        kind: 'draw',
        badgeText: '½ — ½ · Ничья',
        headerBg: 'linear-gradient(135deg, #625F5C 0%, #484543 100%)',
        borderClass: 'border-slate-400/45 shadow-[0_24px_64px_rgba(0,0,0,0.4)]',
        titleClass: 'text-white',
        accentColor: '#CBD5E1',
        scrimStyle:
          'radial-gradient(circle at 50% 44%, rgba(148,163,184,0.14) 0%, rgba(12,16,22,0.58) 60%, rgba(6,9,13,0.72) 100%)',
        haloColor: 'rgba(203,213,225,0.34)',
        primaryButtonClass:
          'bg-[#81B64C] text-white hover:bg-[#91C45B] shadow-[0_6px_0_0_#537D2C,0_10px_20px_rgba(0,0,0,0.25)] active:translate-y-[2px]',
      };
  }
}

export function formatEloDelta(value: number): string {
  return value > 0 ? `+${value}` : `${value}`;
}
