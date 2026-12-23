import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import {
  buildHandicapFen,
  createVariantStartingFen,
  generateChess960BackRank,
  generateChess960Fen,
  GAME_VARIANTS,
} from './chessVariants.ts';

test('generateChess960BackRank produces valid Fischer Random setups', () => {
  for (let i = 0; i < 60; i++) {
    const rank = generateChess960BackRank();
    assert.equal(rank.length, 8);
    assert.equal(rank.split('').sort().join(''), 'bbknnqrr');
  }
});

test('generateChess960BackRank guarantees opposite bishops and king between rooks', () => {
  for (let i = 0; i < 100; i++) {
    const rank = generateChess960BackRank();
    const sorted = rank.split('').sort().join('');
    assert.equal(sorted, 'bbknnqrr');

    const bishopIndices = [...rank].map((ch, idx) => (ch === 'b' ? idx : -1)).filter((x) => x >= 0);
    assert.equal(bishopIndices.length, 2);
    assert.notEqual(bishopIndices[0] % 2, bishopIndices[1] % 2);

    const rookIndices = [...rank].map((ch, idx) => (ch === 'r' ? idx : -1)).filter((x) => x >= 0);
    const kingIndex = rank.indexOf('k');
    assert.ok(rookIndices[0] < kingIndex && kingIndex < rookIndices[1]);

    const fen = generateChess960Fen();
    const chess = new Chess(fen);
    assert.ok(chess.moves().length > 10);
  }
});

test('buildHandicapFen removes exact opponent piece and keeps legal FEN', () => {
  const qWhite = new Chess(buildHandicapFen('handicap_q', 'w'));
  assert.equal(qWhite.get('d8'), undefined);
  assert.equal(qWhite.get('d1')?.type, 'q');

  const qBlack = new Chess(buildHandicapFen('handicap_q', 'b'));
  assert.equal(qBlack.get('d1'), undefined);
  assert.equal(qBlack.get('d8')?.type, 'q');

  const rWhite = buildHandicapFen('handicap_r', 'w');
  assert.equal(new Chess(rWhite).get('a8'), undefined);
  assert.equal(rWhite.split(' ')[2].includes('q'), false);

  const nWhite = new Chess(buildHandicapFen('handicap_n', 'w'));
  assert.equal(nWhite.get('b8'), undefined);
  assert.equal(nWhite.get('g8')?.type, 'n');

  assert.equal(GAME_VARIANTS.length, 6);
  const classic = new Chess(createVariantStartingFen('classic', 'w'));
  assert.equal(classic.moves().length, 20);
});
