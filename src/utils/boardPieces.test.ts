import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { parseFenPieces, reconcileBoardPieces, squareToGridPosition } from './boardPieces.ts';

test('keeps piece ID when moving pawn from e2 to e4', () => {
  const counter = { current: 0 };
  const chess = new Chess();
  const initial = parseFenPieces(chess.fen(), 'init');
  const e2Before = initial.find((p) => p.square === 'e2');
  assert.ok(e2Before);

  chess.move('e4');
  const after = reconcileBoardPieces(initial, chess.fen(), { from: 'e2', to: 'e4' }, counter);
  const e4After = after.find((p) => p.square === 'e4');
  assert.ok(e4After);
  assert.equal(e4After.id, e2Before.id);
  assert.equal(after.find((p) => p.square === 'e2'), undefined);
});

test('keeps both king and rook IDs during kingside castling', () => {
  const counter = { current: 0 };
  const chess = new Chess('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4');
  const before = parseFenPieces(chess.fen(), 'castle');
  const kingBefore = before.find((p) => p.square === 'e1');
  const rookBefore = before.find((p) => p.square === 'h1');
  assert.ok(kingBefore && rookBefore);

  chess.move('O-O');
  const after = reconcileBoardPieces(before, chess.fen(), { from: 'e1', to: 'g1' }, counter);
  assert.equal(after.find((p) => p.square === 'g1')?.id, kingBefore.id);
  assert.equal(after.find((p) => p.square === 'f1')?.id, rookBefore.id);
});

test('maps squares to visual grid coordinates for both orientations', () => {
  assert.deepEqual(squareToGridPosition('a8', 'w'), { col: 0, row: 0 });
  assert.deepEqual(squareToGridPosition('h1', 'w'), { col: 7, row: 7 });
  assert.deepEqual(squareToGridPosition('a8', 'b'), { col: 7, row: 7 });
  assert.deepEqual(squareToGridPosition('h1', 'b'), { col: 0, row: 0 });
});
