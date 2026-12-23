import type { TimeControlId } from '../types/chess.ts';

export interface TimeControlConfig {
  id: TimeControlId;
  label: string;
  shortLabel: string;
  category: 'bullet' | 'blitz' | 'rapid' | 'classical' | 'unlimited';
  seconds: number | null;
  incrementSeconds: number;
}

export const TIME_CONTROLS: TimeControlConfig[] = [
  { id: 'bullet_1', label: '1+0', shortLabel: '1 мин', category: 'bullet', seconds: 60, incrementSeconds: 0 },
  { id: 'bullet_2_1', label: '2+1', shortLabel: '2+1', category: 'bullet', seconds: 120, incrementSeconds: 1 },
  { id: 'blitz_3', label: '3+0', shortLabel: '3 мин', category: 'blitz', seconds: 180, incrementSeconds: 0 },
  { id: 'blitz_3_2', label: '3+2', shortLabel: '3+2', category: 'blitz', seconds: 180, incrementSeconds: 2 },
  { id: 'blitz_5', label: '5+0', shortLabel: '5 мин', category: 'blitz', seconds: 300, incrementSeconds: 0 },
  { id: 'rapid_10', label: '10+0', shortLabel: '10 мин', category: 'rapid', seconds: 600, incrementSeconds: 0 },
  { id: 'rapid_15_10', label: '15+10', shortLabel: '15+10', category: 'rapid', seconds: 900, incrementSeconds: 10 },
  { id: 'classical_30', label: '30+0', shortLabel: '30 мин', category: 'classical', seconds: 1800, incrementSeconds: 0 },
  { id: 'unlimited', label: '∞', shortLabel: 'Без часов', category: 'unlimited', seconds: null, incrementSeconds: 0 },
];

export const ONLINE_TIME_CONTROLS: TimeControlId[] = [
  'bullet_1',
  'blitz_3',
  'blitz_3_2',
  'blitz_5',
  'rapid_10',
  'rapid_15_10',
  'unlimited',
];

export const TIME_CONTROL_MAP: Record<TimeControlId, TimeControlConfig> = TIME_CONTROLS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<TimeControlId, TimeControlConfig>
);

export function normalizeTimeControlId(raw: unknown): TimeControlId {
  if (typeof raw === 'string' && raw in TIME_CONTROL_MAP) {
    return raw as TimeControlId;
  }
  return 'rapid_10';
}

export function getTimeControlConfig(tc: TimeControlId): TimeControlConfig {
  return TIME_CONTROL_MAP[tc] || TIME_CONTROL_MAP.rapid_10;
}

export function formatTimeControlShort(tc: TimeControlId): string {
  const cfg = getTimeControlConfig(tc);
  return cfg.category === 'unlimited' ? 'Без часов' : cfg.label;
}

export function formatTimeControlFull(tc: TimeControlId): string {
  const cfg = getTimeControlConfig(tc);
  if (cfg.category === 'unlimited') return 'Без часов';
  const cat =
    cfg.category === 'bullet'
      ? 'Пуля'
      : cfg.category === 'blitz'
        ? 'Блиц'
        : cfg.category === 'rapid'
          ? 'Рапид'
          : 'Классика';
  return `${cat} ${cfg.label}`;
}
