import assert from 'node:assert/strict';
import test from 'node:test';
import { Chess, type PieceSymbol, type Square } from 'chess.js';
import {
  ALL_PUZZLE_POOLS_FOR_TESTS,
  getCurrentDayKey,
  getCurrentMonthKey,
  getCurrentWeekKey,
  getDailyPuzzle,
  getMonthlyPuzzles,
  getNextRotationCountdowns,
  getRussianDayLabel,
  getRussianWeekLabel,
  getWeeklyPuzzles,
} from './puzzles.ts';

function verifyPuzzleLine(id: string, fen: string, solutionUci: string[]) {
  const chess = new Chess(fen);
  assert.ok(solutionUci.length >= 1, `${id}: solutionUci must be non-empty`);
  for (const uci of solutionUci) {
    const move = chess.move({
      from: uci.slice(0, 2) as Square,
      to: uci.slice(2, 4) as Square,
      promotion: (uci[4] as PieceSymbol) || undefined,
    });
    assert.ok(move, `${id}: illegal move ${uci} in FEN ${chess.fen()}`);
  }
}

test('every puzzle in daily, weekly, monthly, and standard pools has legal moves', () => {
  for (const [poolName, list] of Object.entries(ALL_PUZZLE_POOLS_FOR_TESTS)) {
    for (const p of list) {
      verifyPuzzleLine(`${poolName}:${p.id}`, p.fen, p.solutionUci);
    }
  }
});

test('daily puzzle rotates every single day with a unique date-scoped id', () => {
  const day1 = new Date(2026, 11, 22, 12, 0, 0);
  const day2 = new Date(2026, 11, 23, 12, 0, 0);
  const p1 = getDailyPuzzle(day1);
  const p2 = getDailyPuzzle(day2);

  assert.equal(p1.id, `daily_${getCurrentDayKey(day1)}`);
  assert.equal(p2.id, `daily_${getCurrentDayKey(day2)}`);
  assert.notEqual(p1.id, p2.id);
  assert.notEqual(p1.title, p2.title);
  assert.equal(p1.bucket, 'daily');
});

test('weekly puzzles rotate every week and return 5 distinct puzzles', () => {
  const week1 = new Date(2026, 11, 22, 12, 0, 0);
  const week2 = new Date(2026, 11, 29, 12, 0, 0);
  const list1 = getWeeklyPuzzles(week1);
  const list2 = getWeeklyPuzzles(week2);

  assert.equal(list1.length, 5);
  assert.equal(list2.length, 5);
  assert.equal(new Set(list1.map((p) => p.id)).size, 5);
  assert.notEqual(getCurrentWeekKey(week1), getCurrentWeekKey(week2));
  assert.notEqual(list1[0].title, list2[0].title);
  assert.ok(list1.every((p) => p.id.endsWith(getCurrentWeekKey(week1))));
});

test('monthly puzzles rotate every month and return 4 distinct puzzles', () => {
  const month1 = new Date(2026, 11, 22, 12, 0, 0);
  const month2 = new Date(2027, 0, 2, 12, 0, 0);
  const list1 = getMonthlyPuzzles(month1);
  const list2 = getMonthlyPuzzles(month2);

  assert.equal(list1.length, 4);
  assert.equal(list2.length, 4);
  assert.equal(new Set(list1.map((p) => p.id)).size, 4);
  assert.notEqual(getCurrentMonthKey(month1), getCurrentMonthKey(month2));
  assert.notEqual(list1[0].title, list2[0].title);
  assert.ok(list1.every((p) => p.id.endsWith(getCurrentMonthKey(month1))));
});

test('Russian labels and rotation countdowns return readable strings', () => {
  const date = new Date(2026, 11, 22, 14, 30, 0);
  assert.equal(getRussianDayLabel(date), '22 декабря 2026');
  assert.equal(getRussianWeekLabel(date), '21 дек — 27 дек');
  const cd = getNextRotationCountdowns(date);
  assert.match(cd.daily, /ч|мин/);
  assert.match(cd.weekly, /дн|ч/);
  assert.match(cd.monthly, /дн/);
});
