import { Chess, type Color } from 'chess.js';
import type { GameVariant } from '../types/chess.ts';

export interface GameVariantInfo {
  id: GameVariant;
  label: string;
  shortLabel: string;
  description: string;
  isRated: boolean;
}

export const GAME_VARIANTS: GameVariantInfo[] = [
  {
    id: 'classic',
    label: 'Классика',
    shortLabel: 'Классика',
    description: 'Стандартные шахматы с обычной расстановкой и учётом рейтинга.',
    isRated: true,
  },
  {
    id: 'chess960',
    label: 'Шахматы 960',
    shortLabel: '960',
    description: 'Случайная симметричная расстановка фигур Фишера: разнопольные слоны и король между ладьями.',
    isRated: false,
  },
  {
    id: 'three_check',
    label: 'Три шаха',
    shortLabel: '3 шаха',
    description: 'Побеждает тот, кто первым объявит 3 шаха сопернику или поставит мат.',
    isRated: false,
  },
  {
    id: 'handicap_n',
    label: 'Фора: без коня',
    shortLabel: '-Конь',
    description: 'Тренировочная партия: у соперника снят один конь с начала игры.',
    isRated: false,
  },
  {
    id: 'handicap_r',
    label: 'Фора: без ладьи',
    shortLabel: '-Ладья',
    description: 'Тренировочная партия: у соперника снята ладья для отработки реализации перевеса.',
    isRated: false,
  },
  {
    id: 'handicap_q',
    label: 'Фора: без ферзя',
    shortLabel: '-Ферзь',
    description: 'Отличный режим для обучения: у соперника нет ферзя.',
    isRated: false,
  },
];

export function getVariantInfo(variant: GameVariant): GameVariantInfo {
  return GAME_VARIANTS.find((v) => v.id === variant) || GAME_VARIANTS[0];
}

/**
 * Generates a valid Fischer Random (Chess960) back-rank arrangement of length 8.
 * Guarantees: bishops on opposite-colored squares and king placed between the two rooks.
 */
export function generateChess960BackRank(rng: () => number = Math.random): string {
  const rank = Array<string>(8).fill('');

  // 1. Place dark-squared bishop (indices 0, 2, 4, 6 on rank 1)
  const evenSquares = [0, 2, 4, 6];
  rank[evenSquares[Math.floor(rng() * evenSquares.length)]] = 'b';

  // 2. Place light-squared bishop (indices 1, 3, 5, 7 on rank 1)
  const oddSquares = [1, 3, 5, 7];
  rank[oddSquares[Math.floor(rng() * oddSquares.length)]] = 'b';

  // Helper to get remaining empty indices
  const empty = () =>
    rank
      .map((val, idx) => (val === '' ? idx : -1))
      .filter((idx) => idx !== -1);

  // 3. Place Queen
  const qPool = empty();
  rank[qPool[Math.floor(rng() * qPool.length)]] = 'q';

  // 4. Place two Knights
  for (let i = 0; i < 2; i++) {
    const nPool = empty();
    rank[nPool[Math.floor(rng() * nPool.length)]] = 'n';
  }

  // 5. Remaining 3 squares MUST be Rook - King - Rook in order
  const rkr = empty();
  rank[rkr[0]] = 'r';
  rank[rkr[1]] = 'k';
  rank[rkr[2]] = 'r';

  return rank.join('');
}

export function generateChess960Fen(rng: () => number = Math.random): string {
  const blackBack = generateChess960BackRank(rng);
  const whiteBack = blackBack.toUpperCase();
  // Castling disabled in chess.js standard FEN mode to guarantee legal play across arbitrary rook indices
  return `${blackBack}/pppppppp/8/8/8/8/PPPPPPPP/${whiteBack} w - - 0 1`;
}

/**
 * Removes one piece from the opponent side to build a handicap starting position.
 */
export function buildHandicapFen(
  variant: 'handicap_q' | 'handicap_r' | 'handicap_n',
  playerColor: Color
): string {
  const chess = new Chess();
  const oppColor: Color = playerColor === 'w' ? 'b' : 'w';
  const oppRank = oppColor === 'w' ? '1' : '8';

  const targetSquare =
    variant === 'handicap_q'
      ? `d${oppRank}`
      : variant === 'handicap_r'
        ? `a${oppRank}`
        : `b${oppRank}`;

  chess.remove(targetSquare as 'a1');

  // If opponent rook on a-file was removed, strip its castling right cleanly via FEN reconstruction
  if (variant === 'handicap_r') {
    const parts = chess.fen().split(' ');
    const removeFlag = oppColor === 'w' ? 'Q' : 'q';
    const nextCastling = parts[2].replace(removeFlag, '') || '-';
    parts[2] = nextCastling;
    return parts.join(' ');
  }

  return chess.fen();
}

export function createVariantStartingFen(
  variant: GameVariant,
  playerColor: Color,
  rng: () => number = Math.random
): string {
  if (variant === 'chess960') return generateChess960Fen(rng);
  if (variant === 'handicap_q' || variant === 'handicap_r' || variant === 'handicap_n') {
    return buildHandicapFen(variant, playerColor);
  }
  return new Chess().fen();
}
