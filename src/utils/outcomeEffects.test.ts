import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOutcomeParticles,
  formatEloDelta,
  getKingBadges,
  getOutcomeTheme,
  interpolateEloDelta,
} from './outcomeEffects';

test('buildOutcomeParticles returns deterministic confetti for win and subtle motes for draw', () => {
  const winA = buildOutcomeParticles('win');
  const winB = buildOutcomeParticles('win');
  const draw = buildOutcomeParticles('draw');
  const loss = buildOutcomeParticles('loss');

  assert.equal(winA.length, 22);
  assert.deepEqual(winA, winB);
  assert.equal(draw.length, 8);
  assert.equal(loss.length, 0);

  for (const p of [...winA, ...draw]) {
    assert.ok(p.leftPct >= 0 && p.leftPct <= 100);
    assert.ok(p.durationMs >= 1000);
    assert.ok(p.sizePx >= 4);
  }
});

test('getKingBadges places crown/checkmate badges on Fool Mate kings and half badges on draw', () => {
  const foolsMateFen = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
  const mateBadges = getKingBadges({
    fen: foolsMateFen,
    outcome: 'win',
    winnerColor: 'b',
    isCheckmate: true,
  });

  assert.equal(mateBadges.length, 2);
  const blackBadge = mateBadges.find((b) => b.color === 'b');
  const whiteBadge = mateBadges.find((b) => b.color === 'w');
  assert.deepEqual(blackBadge, { square: 'e8', color: 'b', kind: 'win', symbol: 'crown' });
  assert.deepEqual(whiteBadge, { square: 'e1', color: 'w', kind: 'loss', symbol: 'checkmate' });

  const drawBadges = getKingBadges({
    fen: foolsMateFen,
    outcome: 'draw',
    winnerColor: null,
  });
  assert.ok(drawBadges.every((b) => b.symbol === 'half' && b.kind === 'draw'));
});

test('interpolateEloDelta eases monotonically from zero to target delta', () => {
  assert.equal(interpolateEloDelta(24, 0), 0);
  assert.equal(interpolateEloDelta(24, 1), 24);
  assert.equal(interpolateEloDelta(-18, 0), 0);
  assert.equal(interpolateEloDelta(-18, 1), -18);

  const mid = interpolateEloDelta(24, 0.5);
  assert.ok(mid > 12 && mid < 24);
  assert.equal(interpolateEloDelta(24, 1.5), 24);
  assert.equal(interpolateEloDelta(24, -0.5), 0);
});

test('getOutcomeTheme and formatEloDelta produce Chess.com-style colors and concise deltas', () => {
  const win = getOutcomeTheme('win');
  const loss = getOutcomeTheme('loss');
  const draw = getOutcomeTheme('draw');

  assert.equal(win.accentColor, '#81B64C');
  assert.equal(loss.accentColor, '#E04F4E');
  assert.match(draw.badgeText, /½/);
  assert.equal(formatEloDelta(16), '+16');
  assert.equal(formatEloDelta(-12), '-12');
  assert.equal(formatEloDelta(0), '0');
});
