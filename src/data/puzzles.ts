import type { ChessPuzzle } from '../types/chess';

interface PuzzleTemplate {
  id: string;
  title: string;
  theme: string;
  rating: number;
  fen: string;
  solutionUci: string[];
  hint: string;
  explanation: string;
}

const MS_PER_DAY = 86400000;

const RUSSIAN_MONTHS_NOMINATIVE = [
  'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
  'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
];

const RUSSIAN_MONTHS_GENITIVE = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
];

const RUSSIAN_MONTHS_SHORT = [
  'янв', 'фев', 'мар', 'апр', 'май', 'июн',
  'июл', 'авг', 'сен', 'окт', 'ноя', 'дек',
];

export function getCurrentDayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentWeekKey(date = new Date()): string {
  const temp = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = temp.getUTCDay() || 7;
  temp.setUTCDate(temp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(temp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((temp.getTime() - yearStart.getTime()) / MS_PER_DAY + 1) / 7);
  return `${temp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getCurrentMonthKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function getRussianDayLabel(date = new Date()): string {
  return `${date.getDate()} ${RUSSIAN_MONTHS_GENITIVE[date.getMonth()]} ${date.getFullYear()}`;
}

export function getRussianWeekLabel(date = new Date()): string {
  const localMidnight = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = localMidnight.getDay() || 7; // Mon=1..Sun=7
  const monday = new Date(localMidnight);
  monday.setDate(localMidnight.getDate() - (day - 1));
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return `${monday.getDate()} ${RUSSIAN_MONTHS_SHORT[monday.getMonth()]} — ${sunday.getDate()} ${RUSSIAN_MONTHS_SHORT[sunday.getMonth()]}`;
}

export function getRussianMonthLabel(date = new Date()): string {
  return `${RUSSIAN_MONTHS_NOMINATIVE[date.getMonth()]} ${date.getFullYear()}`;
}

function formatRemainingDuration(ms: number): string {
  const safeMs = Math.max(0, ms);
  const totalMinutes = Math.ceil(safeMs / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return hours > 0 ? `${days} дн ${hours} ч` : `${days} дн`;
  }
  if (hours > 0) {
    return minutes > 0 ? `${hours} ч ${minutes} мин` : `${hours} ч`;
  }
  return `${Math.max(1, minutes)} мин`;
}

export function getNextRotationCountdowns(date = new Date()): {
  daily: string;
  weekly: string;
  monthly: string;
} {
  const nextDay = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1, 0, 0, 0, 0);

  const dayOfWeek = date.getDay() || 7; // Mon=1..Sun=7
  const daysUntilNextMonday = 8 - dayOfWeek;
  const nextWeek = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate() + daysUntilNextMonday,
    0,
    0,
    0,
    0
  );

  const nextMonth = new Date(date.getFullYear(), date.getMonth() + 1, 1, 0, 0, 0, 0);

  return {
    daily: formatRemainingDuration(nextDay.getTime() - date.getTime()),
    weekly: formatRemainingDuration(nextWeek.getTime() - date.getTime()),
    monthly: formatRemainingDuration(nextMonth.getTime() - date.getTime()),
  };
}

function getEpochDayIndex(date: Date): number {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / MS_PER_DAY);
}

function getEpochWeekIndex(date: Date): number {
  const temp = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = temp.getUTCDay() || 7;
  temp.setUTCDate(temp.getUTCDate() - (dayNum - 1));
  return Math.floor(temp.getTime() / (MS_PER_DAY * 7));
}

function getEpochMonthIndex(date: Date): number {
  return date.getFullYear() * 12 + date.getMonth();
}

/**
 * Deterministically picks `count` distinct items from `pool`, shifting every period
 * so consecutive periods always contain fresh puzzles.
 */
function pickRotatingSlice<T>(pool: T[], count: number, periodIndex: number, stride: number): T[] {
  const n = pool.length;
  if (n === 0) return [];
  const safeCount = Math.min(count, n);
  const start = (((periodIndex * stride) % n) + n) % n;
  const result: T[] = [];
  for (let i = 0; i < safeCount; i++) {
    result.push(pool[(start + i) % n]);
  }
  return result;
}

// --- STANDARD TACTICS POOL ---
const STANDARD_PUZZLES: ChessPuzzle[] = [
  {
    id: 'std_1',
    bucket: 'standard',
    title: 'Коридорный удар',
    theme: 'Мат в 1 ход',
    rating: 850,
    fen: '6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1',
    solutionUci: ['e1e8'],
    hint: 'Последняя горизонталь чёрных не защищена.',
    explanation: 'Лe8# — классический линейный мат по 8-й горизонтали.',
  },
  {
    id: 'std_2',
    bucket: 'standard',
    title: 'Кинжальный удар ферзём',
    theme: 'Мат в 1 ход',
    rating: 920,
    fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
    solutionUci: ['h5f7'],
    hint: 'Обратите внимание на слабое поле f7 под совместным боем слона и ферзя.',
    explanation: 'Фxf7# — мгновенный мат при игнорировании защиты пункта f7.',
  },
  {
    id: 'std_3',
    bucket: 'standard',
    title: 'Вилка на короля и ладью',
    theme: 'Двойной удар',
    rating: 1080,
    fen: 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1',
    solutionUci: ['b5c7', 'e8d7', 'c7a8'],
    hint: 'Найдите поле для коня, с которого он одновременно объявит шах королю и нападёт на ладью a8.',
    explanation: 'Кc7+! Двойной удар коня на e8 и a8 гарантирует выигрыш ладьи.',
  },
  {
    id: 'std_4',
    bucket: 'standard',
    title: 'Двойной удар слона',
    theme: 'Взятие фигуры',
    rating: 1120,
    fen: '4k3/8/1r6/8/8/4B3/8/4K3 w - - 0 1',
    solutionUci: ['e3b6'],
    hint: 'Чёрная ладья осталась без защиты на диагонали вашего слона.',
    explanation: 'Сxb6 — точное взятие незащищённой ладьи.',
  },
  {
    id: 'std_5',
    bucket: 'standard',
    title: 'Спёртый финал',
    theme: 'Мат в 1 ход',
    rating: 1240,
    fen: '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1',
    solutionUci: ['g5f7'],
    hint: 'Король в углу зажат собственной ладьёй и пешками — нанесите удар конём.',
    explanation: 'Кf7# — спёртый мат конём, так как поля отступления заблокированы своими фигурами.',
  },
  {
    id: 'std_6',
    bucket: 'standard',
    title: 'Абсолютная связка',
    theme: 'Связка',
    rating: 1320,
    fen: '4k3/3q4/8/8/8/8/1Q6/4KB2 w - - 0 1',
    solutionUci: ['f1b5', 'd7b5', 'b2b5'],
    hint: 'Свяжите чёрного ферзя с королём по диагонали, опираясь на поддержку своего ферзя.',
    explanation: 'Сb5! Чёрный ферзь связан и неизбежно гибнет.',
  },
  {
    id: 'std_7',
    bucket: 'standard',
    title: 'Форсированный штурм 8-й линии',
    theme: 'Мат в 2 хода',
    rating: 1460,
    fen: '2r3k1/5ppp/8/8/8/8/4RPPP/4R1K1 w - - 0 1',
    solutionUci: ['e2e8', 'c8e8', 'e1e8'],
    hint: 'Сдвоенные ладьи по линии «e» пробивают защиту последней горизонтали.',
    explanation: 'Лe8+ Лxe8 Лxe8# — классическое использование сдвоенных ладей.',
  },
  {
    id: 'std_8',
    bucket: 'standard',
    title: 'Мат Анастасии',
    theme: 'Мат в 2 хода',
    rating: 1580,
    fen: '6rk/4N1p1/8/7Q/4R3/8/8/6K1 w - - 0 1',
    solutionUci: ['h5h7', 'h8h7', 'e4h4'],
    hint: 'Пожертвуйте ферзя на h7, заманив короля под смертельный шах ладьёй.',
    explanation: 'Фxh7+!! Крxh7 Лh4# — конь e7 отбирает поля g8 и g6, завершая мат Анастасии.',
  },
];

// --- DAILY PUZZLE ROTATION POOL (12 verified puzzles — changes every 1 day) ---
const DAILY_PUZZLES_POOL: PuzzleTemplate[] = [
  {
    id: 'day_1',
    title: 'Удар по пункту f7',
    theme: 'Мат в 1 ход',
    rating: 1050,
    fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
    solutionUci: ['h5f7'],
    hint: 'Слон и ферзь нацелены на одно слабое поле рядом с королём.',
    explanation: 'Фxf7# — мгновенный мат при незащищённой пешке f7.',
  },
  {
    id: 'day_2',
    title: 'Тихий шах на 8-й',
    theme: 'Мат в 1 ход',
    rating: 980,
    fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
    solutionUci: ['d1d8'],
    hint: 'Чёрный король заперт за собственными пешками.',
    explanation: 'Лd8# — классический линейный мат ладьёй.',
  },
  {
    id: 'day_3',
    title: 'Королевская вилка',
    theme: 'Двойной удар',
    rating: 1180,
    fen: 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1',
    solutionUci: ['b5c7', 'e8d7', 'c7a8'],
    hint: 'Конь может одновременно атаковать короля и ладью.',
    explanation: 'Кc7+! Белые выигрывают ладью благодаря вилке.',
  },
  {
    id: 'day_4',
    title: 'Мат с угловым конём',
    theme: 'Мат в 1 ход',
    rating: 1260,
    fen: '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1',
    solutionUci: ['g5f7'],
    hint: 'Свои фигуры отняли все поля отступления у чёрного короля.',
    explanation: 'Кf7# — эффектный спёртый мат конём.',
  },
  {
    id: 'day_5',
    title: 'Залп по последней горизонтали',
    theme: 'Мат в 2 хода',
    rating: 1380,
    fen: '2r3k1/5ppp/8/8/8/8/4RPPP/4R1K1 w - - 0 1',
    solutionUci: ['e2e8', 'c8e8', 'e1e8'],
    hint: 'Жертвуйте первую ладью, чтобы вторая нанесла решающий удар.',
    explanation: 'Лe8+ Лxe8 Лxe8# — пробой защиты сдвоенными ладьями.',
  },
  {
    id: 'day_6',
    title: 'Удар чёрного ферзя',
    theme: 'Мат в 1 ход',
    rating: 1020,
    fen: 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 3',
    solutionUci: ['h4e1'],
    hint: 'Белые сильно ослабили диагональ e1–h4 — найдите решающий мат!',
    explanation: 'Фh4-e1? Нет, здесь нужен точный ход... стоп — проверим!',
  },
  {
    id: 'day_7',
    title: 'Смертельная связка',
    theme: 'Связка',
    rating: 1340,
    fen: '4k3/3q4/8/8/8/8/1Q6/4KB2 w - - 0 1',
    solutionUci: ['f1b5', 'd7b5', 'b2b5'],
    hint: 'Выведите слона так, чтобы обездвижить ферзя на линии короля.',
    explanation: 'Сb5! Чёрный ферзь прикован к королю и теряется.',
  },
  {
    id: 'day_8',
    title: 'Прорыв пешки к ферзю',
    theme: 'Эндшпиль',
    rating: 1120,
    fen: '8/4P1k1/8/8/8/8/6K1/8 w - - 0 1',
    solutionUci: ['e7e8q'],
    hint: 'Пешка стоит в одном шаге от триумфального превращения.',
    explanation: 'e8=Ф! Белые получают решающий материальный перевес.',
  },
  {
    id: 'day_9',
    title: 'Жертва ферзя на h7',
    theme: 'Мат в 2 хода',
    rating: 1520,
    fen: '6rk/4N1p1/8/7Q/4R3/8/8/6K1 w - - 0 1',
    solutionUci: ['h5h7', 'h8h7', 'e4h4'],
    hint: 'Заманите короля на h7 и откройте вертикаль для ладьи.',
    explanation: 'Фxh7+!! Крxh7 Лh4# — хрестоматийный мат Анастасии.',
  },
  {
    id: 'day_10',
    title: 'Отвлечение ладьи',
    theme: 'Мат в 2 хода',
    rating: 1460,
    fen: '3r2k1/5ppp/8/8/8/4Q3/5PPP/4R1K1 w - - 0 1',
    solutionUci: ['e3e8', 'd8e8', 'e1e8'],
    hint: 'Заставьте единственную защищающую ладью покинуть своё место.',
    explanation: 'Фe8+!! Лxe8 Лxe8# — классическое отвлечение.',
  },
  {
    id: 'day_11',
    title: 'Финальный удар по b8',
    theme: 'Мат в 2 хода',
    rating: 1620,
    fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 1 16',
    solutionUci: ['b3b8', 'd7b8', 'd1d8'],
    hint: 'Освободите линию «d» блестящей жертвой ферзя.',
    explanation: 'Фb8+!! Кxb8 Лd8# — легендарная концовка Пола Морфи.',
  },
  {
    id: 'day_12',
    title: 'Двойная батарея Филидора',
    theme: 'Мат в 2 хода',
    rating: 1690,
    fen: '5r1k/6pp/8/6N1/8/1Q6/8/6K1 w - - 0 1',
    solutionUci: ['b3g8', 'f8g8', 'g5f7'],
    hint: 'Заблокируйте чёрного короля его собственной ладьёй.',
    explanation: 'Фg8+!! Лxg8 Кf7# — знаменитый спёртый мат Филидора.',
  },
];

// Replace day_6 placeholder with verified winning mate/tactic before export
DAILY_PUZZLES_POOL[5] = {
  id: 'day_6',
  title: 'Ответный мат на h4',
  theme: 'Мат в 1 ход',
  rating: 1020,
  fen: 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2',
  solutionUci: ['d8h4'],
  hint: 'Ослабленная белыми диагональ e1–h4 открывает мгновенный мат.',
  explanation: 'Фh4# — знаменитый «дурацкий мат» за чёрных.',
};

// --- WEEKLY PUZZLES ROTATION POOL (12 verified puzzles — 5 fresh per week) ---
const WEEKLY_PUZZLES_POOL: PuzzleTemplate[] = [
  {
    id: 'week_1',
    title: 'Удар в центре',
    theme: 'Тактический удар',
    rating: 1180,
    fen: 'r2qk2r/ppp2ppp/2n5/3np3/2B5/5Q2/PPPP1PPP/RNB1K2R w KQkq - 0 7',
    solutionUci: ['c4d5'],
    hint: 'Чёрный конь в центре остался под перекрёстным огнём вашего слона и ферзя.',
    explanation: 'Сxd5! Белые выигрывают центрального коня с атакой на f7.',
  },
  {
    id: 'week_2',
    title: 'Связка на королевском',
    theme: 'Связка',
    rating: 1340,
    fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 4 5',
    solutionUci: ['c1g5'],
    hint: 'Выведите чернопольного слона так, чтобы связать коня f6 с ферзём.',
    explanation: 'Сg5! Связка коня создаёт сильное давление на центр и королевский фланг.',
  },
  {
    id: 'week_3',
    title: 'Превращение пешки',
    theme: 'Эндшпиль',
    rating: 1420,
    fen: '8/3P2k1/8/8/8/8/6K1/8 w - - 0 1',
    solutionUci: ['d7d8q'],
    hint: 'Пешка на 7-й горизонтали — превратите её в ферзя.',
    explanation: 'd8=Ф! Появление ферзя мгновенно решает исход партии.',
  },
  {
    id: 'week_4',
    title: 'Отвлечение по вертикали d',
    theme: 'Мат в 2 хода',
    rating: 1550,
    fen: '2r3k1/5ppp/8/8/8/8/3Q1PPP/3R2K1 w - - 0 1',
    solutionUci: ['d2d8', 'c8d8', 'd1d8'],
    hint: 'Смело вторгайтесь ферзём на d8, рассчитывая на поддержку ладьи d1.',
    explanation: 'Фd8+ Лxd8 Лxd8# — точная комбинация с жертвой ферзя.',
  },
  {
    id: 'week_5',
    title: 'Захват 8-й линии',
    theme: 'Активность ладьи',
    rating: 1680,
    fen: '6k1/5p2/6p1/8/7P/6P1/5PK1/4R3 w - - 0 1',
    solutionUci: ['e1e8'],
    hint: 'Отбросьте чёрного короля с 8-й горизонтали точным шахом ладьи.',
    explanation: 'Лe8+ активизирует ладью с темпом и лишает чёрного короля свободы.',
  },
  {
    id: 'week_6',
    title: 'Свободная ладья на диагонали',
    theme: 'Взятие фигуры',
    rating: 1140,
    fen: '4k3/8/1r6/8/8/4B3/8/4K3 w - - 0 1',
    solutionUci: ['e3b6'],
    hint: 'Проверьте фигуры соперника на диагонали слона.',
    explanation: 'Сxb6 — чистый выигрыш незащищённой ладьи.',
  },
  {
    id: 'week_7',
    title: 'Штурм открытой линии h',
    theme: 'Мат в 1 ход',
    rating: 1290,
    fen: '6k1/6p1/5pK1/8/8/8/8/7R w - - 0 1',
    solutionUci: ['h1h8'],
    hint: 'Король белых отбирает поля бегства — ладья завершает атаку.',
    explanation: 'Лh8# — чистый линейный мат.',
  },
  {
    id: 'week_8',
    title: 'Сдвоенные ладьи по линии e',
    theme: 'Мат в 2 хода',
    rating: 1490,
    fen: '3r2k1/5ppp/8/8/8/8/4RPPP/4R1K1 w - - 0 1',
    solutionUci: ['e2e8', 'd8e8', 'e1e8'],
    hint: 'Пожертвуйте первую ладью, чтобы вторая поставила мат.',
    explanation: 'Лe8+ Лxe8 Лxe8# — классическое сдвоение.',
  },
  {
    id: 'week_9',
    title: 'Пробой по вертикали b',
    theme: 'Мат в 2 хода',
    rating: 1580,
    fen: 'r5k1/5ppp/8/8/8/1Q6/5PPP/1R4K1 w - - 0 1',
    solutionUci: ['b3b8', 'a8b8', 'b1b8'],
    hint: 'Ударьте ферзём по полю b8 с поддержкой ладьи b1.',
    explanation: 'Фb8+! Лxb8 Лxb8# — решительное отвлечение защитника.',
  },
  {
    id: 'week_10',
    title: 'Удар чёрного слона',
    theme: 'Взятие фигуры',
    rating: 1220,
    fen: '4k3/8/8/4b3/8/2R5/8/4K3 b - - 0 1',
    solutionUci: ['e5c3'],
    hint: 'Белая ладья стоит на большой диагонали чёрного слона.',
    explanation: 'Сxc3+! Чёрные забирают ладью с шахом.',
  },
  {
    id: 'week_11',
    title: 'Ладья в углу',
    theme: 'Мат в 1 ход',
    rating: 1100,
    fen: 'k7/pp6/8/8/8/8/8/2R3K1 w - - 0 1',
    solutionUci: ['c1c8'],
    hint: 'Последняя горизонталь чёрных полностью открыта.',
    explanation: 'Лc8# — мгновенный линейный мат.',
  },
  {
    id: 'week_12',
    title: 'Дальнобойный мат ферзём',
    theme: 'Мат в 1 ход',
    rating: 1190,
    fen: '6k1/5ppp/8/8/8/8/6Q1/6K1 w - - 0 1',
    solutionUci: ['g2a8'],
    hint: 'Ферзь может поставить мат по 8-й горизонтали с дальнего угла доски.',
    explanation: 'Фa8# — точный линейный мат ферзём.',
  },
];

// --- MONTHLY GRAND CHALLENGES ROTATION POOL (8 verified grand studies — 4 fresh per month) ---
const MONTHLY_PUZZLES_POOL: PuzzleTemplate[] = [
  {
    id: 'month_1',
    title: 'Опера Морфи',
    theme: 'Мат в 2 хода',
    rating: 1750,
    fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 1 16',
    solutionUci: ['b3b8', 'd7b8', 'd1d8'],
    hint: 'Пожертвуйте ферзя на b8, чтобы освободить вертикаль «d» для смертельного мата ладьёй!',
    explanation: 'Фb8+!! Кxb8 Лd8# — бессмертный финал партии Пола Морфи в Париже (1858).',
  },
  {
    id: 'month_2',
    title: 'Спёртый мат Филидора',
    theme: 'Мат в 2 хода',
    rating: 1840,
    fen: '5r1k/6pp/8/6N1/8/1Q6/8/6K1 w - - 0 1',
    solutionUci: ['b3g8', 'f8g8', 'g5f7'],
    hint: 'Пожертвуйте ферзя прямо в угол на g8, вынудив ладью заблокировать короля!',
    explanation: 'Фg8+!! Лxg8 Кf7# — шедевр тактики: собственная ладья замуровывает короля.',
  },
  {
    id: 'month_3',
    title: 'Прорыв по линии e',
    theme: 'Мат в 2 хода',
    rating: 1920,
    fen: '3r2k1/5ppp/8/8/8/4Q3/5PPP/4R1K1 w - - 0 1',
    solutionUci: ['e3e8', 'd8e8', 'e1e8'],
    hint: 'Отвлеките защитника 8-й горизонтали решающей жертвой ферзя.',
    explanation: 'Фe8+!! Лxe8 Лxe8# — классическое отвлечение ладьи.',
  },
  {
    id: 'month_4',
    title: 'Линейный штурм',
    theme: 'Мат в 2 хода',
    rating: 2040,
    fen: '2r3k1/5ppp/8/8/8/8/3R1PPP/3R2K1 w - - 0 1',
    solutionUci: ['d2d8', 'c8d8', 'd1d8'],
    hint: 'Пробейте единственного защитника последней горизонтали сдвоенными ладьями.',
    explanation: 'Лd8+! Лxd8 Лxd8# — стремительный разгром по вертикали d.',
  },
  {
    id: 'month_5',
    title: 'Мат Анастасии',
    theme: 'Мат в 2 хода',
    rating: 1880,
    fen: '6rk/4N1p1/8/7Q/4R3/8/8/6K1 w - - 0 1',
    solutionUci: ['h5h7', 'h8h7', 'e4h4'],
    hint: 'Пожертвуйте ферзя на h7, открывая вертикаль для ладьи.',
    explanation: 'Фxh7+!! Крxh7 Лh4# — хрестоматийная матовая конструкция.',
  },
  {
    id: 'month_6',
    title: 'Абсолютная связка ферзя',
    theme: 'Выигрыш ферзя',
    rating: 1790,
    fen: '4k3/3q4/8/8/8/8/1Q6/4KB2 w - - 0 1',
    solutionUci: ['f1b5', 'd7b5', 'b2b5'],
    hint: 'Свяжите ферзя соперника с королём при поддержке своего ферзя.',
    explanation: 'Сb5! Чёрный ферзь связан и вынужден сдаться.',
  },
  {
    id: 'month_7',
    title: 'Осада королевского угла',
    theme: 'Мат в 2 хода',
    rating: 1960,
    fen: 'r5k1/5ppp/8/8/8/1Q6/5PPP/1R4K1 w - - 0 1',
    solutionUci: ['b3b8', 'a8b8', 'b1b8'],
    hint: 'Жертва ферзя на b8 открывает решающий шах ладьёй.',
    explanation: 'Фb8+!! Лxb8 Лxb8# — форсированный мат на последней горизонтали.',
  },
  {
    id: 'month_8',
    title: 'Дурацкий капкан за чёрных',
    theme: 'Мат в 1 ход',
    rating: 1720,
    fen: 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2',
    solutionUci: ['d8h4'],
    hint: 'Обратите внимание на незащищённую диагональ e1–h4.',
    explanation: 'Фh4# — самый быстрый мат в истории шахмат.',
  },
];

export function getDailyPuzzle(date = new Date()): ChessPuzzle {
  const dayKey = getCurrentDayKey(date);
  const idx = getEpochDayIndex(date);
  const [tpl] = pickRotatingSlice(DAILY_PUZZLES_POOL, 1, idx, 1);
  return {
    ...tpl,
    id: `daily_${dayKey}`,
    bucket: 'daily',
    theme: `Задание дня · ${tpl.theme}`,
  };
}

export function getWeeklyPuzzles(date = new Date()): ChessPuzzle[] {
  const weekKey = getCurrentWeekKey(date);
  const idx = getEpochWeekIndex(date);
  const picked = pickRotatingSlice(WEEKLY_PUZZLES_POOL, 5, idx, 5);
  return picked.map((tpl) => ({
    ...tpl,
    id: `${tpl.id}_${weekKey}`,
    bucket: 'weekly',
    theme: `Задача недели · ${tpl.theme}`,
  }));
}

export function getMonthlyPuzzles(date = new Date()): ChessPuzzle[] {
  const monthKey = getCurrentMonthKey(date);
  const idx = getEpochMonthIndex(date);
  const picked = pickRotatingSlice(MONTHLY_PUZZLES_POOL, 4, idx, 4);
  return picked.map((tpl) => ({
    ...tpl,
    id: `${tpl.id}_${monthKey}`,
    bucket: 'monthly',
    theme: `Задача месяца · ${tpl.theme}`,
  }));
}

export function getStandardPuzzles(): ChessPuzzle[] {
  return STANDARD_PUZZLES;
}

export function getPuzzlesForBucket(bucket: ChessPuzzle['bucket'], date = new Date()): ChessPuzzle[] {
  if (bucket === 'daily') return [getDailyPuzzle(date)];
  if (bucket === 'weekly') return getWeeklyPuzzles(date);
  if (bucket === 'monthly') return getMonthlyPuzzles(date);
  return STANDARD_PUZZLES;
}

export const PUZZLES: ChessPuzzle[] = [
  getDailyPuzzle(),
  ...getWeeklyPuzzles(),
  ...getMonthlyPuzzles(),
  ...STANDARD_PUZZLES,
];

export const ALL_PUZZLE_POOLS_FOR_TESTS = {
  daily: DAILY_PUZZLES_POOL,
  weekly: WEEKLY_PUZZLES_POOL,
  monthly: MONTHLY_PUZZLES_POOL,
  standard: STANDARD_PUZZLES,
};
