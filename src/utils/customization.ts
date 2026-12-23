import type { BoardTheme, ExtendedBoardTheme, PieceStyle } from '../types/chess.ts';

export interface BoardThemeDefinition {
  id: ExtendedBoardTheme;
  label: string;
  light: string;
  dark: string;
  coordLight: string;
  coordDark: string;
  frame: string;
}

export const BOARD_THEMES: BoardThemeDefinition[] = [
  {
    id: 'walnut',
    label: 'Орех',
    light: '#EAD9C1',
    dark: '#9B6B46',
    coordLight: '#7A5132',
    coordDark: '#F3E6D3',
    frame: '#3B281B',
  },
  {
    id: 'emerald',
    label: 'Клуб',
    light: '#ECECD4',
    dark: '#527D57',
    coordLight: '#3C6141',
    coordDark: '#F3F3E4',
    frame: '#233827',
  },
  {
    id: 'slate',
    label: 'Сланец',
    light: '#DCE2EA',
    dark: '#56697F',
    coordLight: '#3E4E61',
    coordDark: '#EDF1F6',
    frame: '#263140',
  },
  {
    id: 'wood_classic',
    label: 'Дуб',
    light: '#F0D9B5',
    dark: '#B58863',
    coordLight: '#7A563B',
    coordDark: '#F8ECD8',
    frame: '#493120',
  },
  {
    id: 'ocean',
    label: 'Океан',
    light: '#D7EBF2',
    dark: '#3C7A96',
    coordLight: '#28576D',
    coordDark: '#EDF7FA',
    frame: '#1B3A49',
  },
  {
    id: 'graphite',
    label: 'Графит',
    light: '#CBD2DC',
    dark: '#4A515E',
    coordLight: '#333842',
    coordDark: '#E5E9EF',
    frame: '#20242B',
  },
  {
    id: 'royal',
    label: 'Королевская',
    light: '#EAE3F2',
    dark: '#6C548A',
    coordLight: '#493760',
    coordDark: '#F4EFFA',
    frame: '#2E213D',
  },
];

export const BOARD_THEME_MAP: Record<ExtendedBoardTheme, BoardThemeDefinition> = BOARD_THEMES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<ExtendedBoardTheme, BoardThemeDefinition>
);

export interface PieceStyleDefinition {
  id: PieceStyle;
  label: string;
  description: string;
}

export const PIECE_STYLES: PieceStyleDefinition[] = [
  { id: 'classic', label: 'Классика', description: 'Традиционный Стаунтон' },
  { id: 'neo', label: 'Нео', description: 'Чёткие современные силуэты' },
  { id: 'outline', label: 'Контур', description: 'Минималистичная графика' },
  { id: 'royal', label: 'Люкс', description: 'Золотой и обсидиановый оттенок' },
];

const CUSTOM_THEME_KEY = 'gm_extended_board_theme_v1';
const PIECE_STYLE_KEY = 'gm_piece_style_v1';

export function isExtendedBoardTheme(raw: unknown): raw is ExtendedBoardTheme {
  return typeof raw === 'string' && raw in BOARD_THEME_MAP;
}

export function isPieceStyle(raw: unknown): raw is PieceStyle {
  return raw === 'classic' || raw === 'neo' || raw === 'outline' || raw === 'royal';
}

export function getBoardThemeDef(theme: ExtendedBoardTheme | BoardTheme | undefined): BoardThemeDefinition {
  if (theme && isExtendedBoardTheme(theme)) return BOARD_THEME_MAP[theme];
  return BOARD_THEME_MAP.walnut;
}

/**
 * Maps extended local board themes into the Firestore-validated enum
 * ['walnut', 'emerald', 'slate'] so cloud sync never violates existing rules.
 */
export function toCloudBoardTheme(theme: ExtendedBoardTheme): BoardTheme {
  if (theme === 'walnut' || theme === 'emerald' || theme === 'slate') return theme;
  if (theme === 'wood_classic') return 'walnut';
  if (theme === 'ocean' || theme === 'graphite' || theme === 'royal') return 'slate';
  return 'walnut';
}

export function loadCustomizationPreferences(fallbackBoardTheme: BoardTheme = 'walnut'): {
  boardTheme: ExtendedBoardTheme;
  pieceStyle: PieceStyle;
} {
  try {
    const rawTheme = localStorage.getItem(CUSTOM_THEME_KEY);
    const rawStyle = localStorage.getItem(PIECE_STYLE_KEY);
    return {
      boardTheme: isExtendedBoardTheme(rawTheme) ? rawTheme : fallbackBoardTheme,
      pieceStyle: isPieceStyle(rawStyle) ? rawStyle : 'classic',
    };
  } catch {
    return { boardTheme: fallbackBoardTheme, pieceStyle: 'classic' };
  }
}

export function saveCustomizationPreferences(prefs: {
  boardTheme?: ExtendedBoardTheme;
  pieceStyle?: PieceStyle;
}): void {
  try {
    if (prefs.boardTheme) localStorage.setItem(CUSTOM_THEME_KEY, prefs.boardTheme);
    if (prefs.pieceStyle) localStorage.setItem(PIECE_STYLE_KEY, prefs.pieceStyle);
  } catch {
    // Ignore storage quota / privacy errors
  }
}
