import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { analyzeCoachHint, selectBotMove } from './chessAI.ts';

test('selectBotMove returns legal moves across depths 1-4 and mistake settings', () => {
  const startFen = new Chess().fen();
  for (const depth of [1, 2, 3, 4]) {
    const move = selectBotMove(startFen, depth, 0);
    assert.ok(move, `expected move at depth ${depth}`);
    const chess = new Chess(startFen);
    const applied = chess.move(move);
    assert.ok(applied);
  }

  // Test mistake mode returns legal moves on a complex middlegame position
  const midFen = 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 4 7';
  for (let i = 0; i < 12; i++) {
    const move = selectBotMove(midFen, 2, 0.99);
    assert.ok(move);
    assert.ok(new Chess(midFen).move(move));
  }
});

test('selectBotMove finds mate-in-1 when available at depth >= 2', () => {
  // White Qxf7# or Qxf7 mate-in-1 (Scholar's mate setup)
  const mateFen = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
  const move = selectBotMove(mateFen, 2, 0);
  assert.ok(move);
  assert.equal(move.san, 'Qxf7#');
});

test('analyzeCoachHint finds checkmate or strong move with Russian explanation', () => {
  const mateFen = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
  const hint = analyzeCoachHint(mateFen);
  assert.ok(hint);
  assert.equal(hint.san, 'Qxf7#');
  assert.match(hint.reason, /мат/i);

  const startHint = analyzeCoachHint(new Chess().fen());
  assert.ok(startHint);
  assert.ok(startHint.reason.length > 10);
});
