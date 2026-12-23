import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  MOVE_CLASSIFICATION_META,
  classifyMoveFromEval,
  detectMoveFx,
  evaluatePlayedMove,
} from './moveEvaluation.ts';

describe('moveEvaluation classifier and FX detector', () => {
  it('defines metadata for all 9 Chess.com-style classifications', () => {
    const keys = Object.keys(MOVE_CLASSIFICATION_META);
    assert.equal(keys.length, 9);
    for (const k of [
      'brilliant',
      'great',
      'best',
      'excellent',
      'good',
      'book',
      'inaccuracy',
      'mistake',
      'blunder',
    ]) {
      assert.ok(keys.includes(k), `missing classification ${k}`);
    }
  });

  it('classifies every move quality bucket accurately', () => {
    const base = {
      moverColor: 'w' as const,
      evalBeforeWhiteCp: 100,
      evalAfterWhiteCp: 100,
      ply: 14,
      isBook: false,
      isCheckmate: false,
      isCheck: false,
      isCapture: false,
      isPromotion: false,
      isSacrifice: false,
      matchesBestMove: false,
    };

    assert.equal(classifyMoveFromEval({ ...base, ply: 4, isBook: true }), 'book');
    assert.equal(
      classifyMoveFromEval({ ...base, isSacrifice: true, evalAfterWhiteCp: 95 }),
      'brilliant'
    );
    assert.equal(
      classifyMoveFromEval({ ...base, isCheckmate: true, isSacrifice: true }),
      'brilliant'
    );
    assert.equal(
      classifyMoveFromEval({ ...base, isCheckmate: true, isSacrifice: false }),
      'great'
    );
    assert.equal(
      classifyMoveFromEval({ ...base, matchesBestMove: true, evalBeforeWhiteCp: 50, evalAfterWhiteCp: 240 }),
      'great'
    );
    assert.equal(
      classifyMoveFromEval({ ...base, matchesBestMove: true, evalAfterWhiteCp: 100 }),
      'best'
    );
    assert.equal(classifyMoveFromEval({ ...base, evalAfterWhiteCp: 65 }), 'excellent');
    assert.equal(classifyMoveFromEval({ ...base, evalAfterWhiteCp: 25 }), 'good');
    assert.equal(classifyMoveFromEval({ ...base, evalAfterWhiteCp: -40 }), 'inaccuracy');
    assert.equal(classifyMoveFromEval({ ...base, evalAfterWhiteCp: -180 }), 'mistake');
    assert.equal(classifyMoveFromEval({ ...base, evalAfterWhiteCp: -450 }), 'blunder');
  });

  it('detects special move FX with proper priority', () => {
    assert.equal(detectMoveFx({ san: 'Qxf7#', captured: 'p', flags: 'c' }), 'check');
    assert.equal(detectMoveFx({ san: 'e8=Q', flags: 'np', promotion: 'q' }), 'promote');
    assert.equal(detectMoveFx({ san: 'O-O', flags: 'k' }), 'castle');
    assert.equal(detectMoveFx({ san: 'O-O-O', flags: 'q' }), 'castle');
    assert.equal(detectMoveFx({ san: 'Nxd5', captured: 'p', flags: 'c' }), 'capture');
    assert.equal(detectMoveFx({ san: 'e4', flags: 'b' }), null);
  });

  it('evaluates opening book e2e4, Scholars mate Qxf7#, and a queen blunder', () => {
    const startFen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    const book = evaluatePlayedMove(startFen, { from: 'e2', to: 'e4' }, 1);
    assert.ok(book);
    assert.equal(book.classification, 'book');
    assert.equal(book.san, 'e4');

    const scholarsFen = 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4';
    const mate = evaluatePlayedMove(scholarsFen, { from: 'h5', to: 'f7' }, 7);
    assert.ok(mate);
    assert.equal(mate.fx, 'check');
    assert.ok(mate.classification === 'brilliant' || mate.classification === 'great');

    const blunderFen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5Q2/PPPP1PPP/RNB1KBNR w KQkq - 0 2';
    const blunder = evaluatePlayedMove(blunderFen, { from: 'f3', to: 'f6' }, 3);
    // f6 hangs queen for nothing (captured by queen or pawn? black pawn on g7 captures f6)
    assert.ok(blunder);
    assert.equal(blunder.classification, 'blunder');
  });
});
