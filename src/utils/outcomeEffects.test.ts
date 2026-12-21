import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildOutcomeParticles,
  formatEloDelta,
  getOutcomeTheme,
  interpolateEloDelta,
} from './outcomeEffects';

test('buildOutcomeParticles returns deterministic celebratory particles for win and subtle motes for draw', () => {
  const winA = buildOutcomeParticles('win');
  const winB = buildOutcomeParticles('win');
  const draw = buildOutcomeParticles('draw');
  const loss = buildOutcomeParticles('loss');

  assert.equal(winA.length, 18);
  assert.deepEqual(winA, winB);
  assert.equal(draw.length, 10);
  assert.equal(loss.length, 0);

  for (const p of [...winA, ...draw]) {
    assert.ok(p.leftPct >= 0 && p.leftPct <= 100);
    assert.ok(p.durationMs >= 1000);
    assert.ok(p.sizePx >= 4);
  }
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

test('getOutcomeTheme and formatEloDelta produce distinct outcome styles and labels', () => {
  const win = getOutcomeTheme('win');
  const loss = getOutcomeTheme('loss');
  const draw = getOutcomeTheme('draw');

  assert.notEqual(win.accentColor, loss.accentColor);
  assert.notEqual(loss.accentColor, draw.accentColor);
  assert.match(draw.badgeText, /½/);
  assert.equal(formatEloDelta(16), '+16 ELO');
  assert.equal(formatEloDelta(-12), '-12 ELO');
  assert.equal(formatEloDelta(0), '0 ELO');
});
