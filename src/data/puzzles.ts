import type { ChessPuzzle } from '../types/chess';

export function getCurrentWeekKey(date = new Date()): string {
  const temp = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = temp.getUTCDay() || 7;
  temp.setUTCDate(temp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(temp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((temp.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${temp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getCurrentMonthKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function getRussianMonthLabel(date = new Date()): string {
  const months = [
    'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
    'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь',
  ];
  return `${months[date.getMonth()]} ${date.getFullYear()}`;
}

export const PUZZLES: ChessPuzzle[] = [
  // --- STANDARD TACTICS ---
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

  // --- WEEKLY CHALLENGES ---
  {
    id: 'week_1',
    bucket: 'weekly',
    title: 'Недельный блиц №1: Удар в центре',
    theme: 'Задача недели',
    rating: 1180,
    fen: 'r2qk2r/ppp2ppp/2n5/3np3/2B5/5Q2/PPPP1PPP/RNB1K2R w KQkq - 0 7',
    solutionUci: ['c4d5'],
    hint: 'Чёрный конь в центре остался под перекрёстным огнём вашего слона и ферзя.',
    explanation: 'Сxd5! Белые выигрывают центрального коня с атакой на f7.',
  },
  {
    id: 'week_2',
    bucket: 'weekly',
    title: 'Недельный блиц №2: Связка на королевском',
    theme: 'Задача недели',
    rating: 1340,
    fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 4 5',
    solutionUci: ['c1g5'],
    hint: 'Выведите чернопольного слона так, чтобы связать коня f6 с ферзём.',
    explanation: 'Сg5! Связка коня создаёт сильное давление на центр и королевский фланг.',
  },
  {
    id: 'week_3',
    bucket: 'weekly',
    title: 'Недельный блиц №3: Превращение пешки',
    theme: 'Задача недели',
    rating: 1420,
    fen: '8/3P2k1/8/8/8/8/6K1/8 w - - 0 1',
    solutionUci: ['d7d8q'],
    hint: 'Пешка на 7-й горизонтали — превратите её в ферзя.',
    explanation: 'd8=Ф! Появление ферзя мгновенно решает исход партии.',
  },
  {
    id: 'week_4',
    bucket: 'weekly',
    title: 'Недельный блиц №4: Отвлечение по вертикали d',
    theme: 'Задача недели',
    rating: 1550,
    fen: '2r3k1/5ppp/8/8/8/8/3Q1PPP/3R2K1 w - - 0 1',
    solutionUci: ['d2d8', 'c8d8', 'd1d8'],
    hint: 'Смело вторгайтесь ферзём на d8, рассчитывая на поддержку ладьи d1.',
    explanation: 'Фd8+ Лxd8 Лxd8# — точная комбинация с жертвой ферзя.',
  },
  {
    id: 'week_5',
    bucket: 'weekly',
    title: 'Недельный финал №5: Захват 8-й линии',
    theme: 'Задача недели',
    rating: 1680,
    fen: '6k1/5p2/6p1/8/7P/6P1/5PK1/4R3 w - - 0 1',
    solutionUci: ['e1e8'],
    hint: 'Отбросьте чёрного короля с 8-й горизонтали точным шахом ладьи.',
    explanation: 'Лe8+ активизирует ладью с темпом и лишает чёрного короля свободы.',
  },

  // --- MONTHLY GRAND CHALLENGES ---
  {
    id: 'month_1',
    bucket: 'monthly',
    title: 'Этюд месяца №1: Опера Морфи',
    theme: 'Задача месяца',
    rating: 1750,
    fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 1 16',
    solutionUci: ['b3b8', 'd7b8', 'd1d8'],
    hint: 'Пожертвуйте ферзя на b8, чтобы освободить вертикаль «d» для смертельного мата ладьёй!',
    explanation: 'Фb8+!! Кxb8 Лd8# — бессмертный финал партии Пола Морфи в Париже (1858).',
  },
  {
    id: 'month_2',
    bucket: 'monthly',
    title: 'Этюд месяца №2: Спёртый мат Филидора',
    theme: 'Задача месяца',
    rating: 1840,
    fen: '5r1k/6pp/8/6N1/8/1Q6/8/6K1 w - - 0 1',
    solutionUci: ['b3g8', 'f8g8', 'g5f7'],
    hint: 'Пожертвуйте ферзя прямо в угол на g8, вынудив ладью заблокировать короля!',
    explanation: 'Фg8+!! Лxg8 Кf7# — шедевр тактики: собственная ладья замуровывает короля.',
  },
  {
    id: 'month_3',
    bucket: 'monthly',
    title: 'Этюд месяца №3: Прорыв по линии e',
    theme: 'Задача месяца',
    rating: 1920,
    fen: '3r2k1/5ppp/8/8/8/4Q3/5PPP/4R1K1 w - - 0 1',
    solutionUci: ['e3e8', 'd8e8', 'e1e8'],
    hint: 'Отвлеките защитника 8-й горизонтали решающей жертвой ферзя.',
    explanation: 'Фe8+!! Лxe8 Лxe8# — классическое отвлечение ладьи.',
  },
  {
    id: 'month_4',
    bucket: 'monthly',
    title: 'Гранд-задача месяца №4: Линейный штурм',
    theme: 'Задача месяца',
    rating: 2040,
    fen: '2r3k1/5ppp/8/8/8/8/3R1PPP/3R2K1 w - - 0 1',
    solutionUci: ['d2d8', 'c8d8', 'd1d8'],
    hint: 'Пробейте единственного защитника последней горизонтали сдвоенными ладьями.',
    explanation: 'Лd8+! Лxd8 Лxd8# — стремительный разгром по вертикали d.',
  },
];
