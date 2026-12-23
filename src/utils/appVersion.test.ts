import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  compareVersions,
  isUpdateAvailable,
  shouldShowWhatsNew,
} from './appVersion.ts';

describe('appVersion helpers', () => {
  it('compares semver strings accurately', () => {
    assert.equal(compareVersions('2.5.0', '2.5.0'), 0);
    assert.equal(compareVersions('v2.5.0', '2.5.0'), 0);
    assert.ok(compareVersions('2.5.1', '2.5.0') > 0);
    assert.ok(compareVersions('2.10.0', '2.9.9') > 0);
    assert.ok(compareVersions('3.0.0', '2.99.99') > 0);
    assert.ok(compareVersions('2.4.9', '2.5.0') < 0);
  });

  it('detects updates for newer semver or changed buildId on same version', () => {
    assert.equal(
      isUpdateAvailable('2.5.0', 'b1', { version: '2.5.1', buildId: 'b1' }),
      true
    );
    assert.equal(
      isUpdateAvailable('2.5.0', 'b1', { version: '2.5.0', buildId: 'b2' }),
      true
    );
    assert.equal(
      isUpdateAvailable('2.5.0', 'b1', { version: '2.5.0', buildId: 'b1' }),
      false
    );
    assert.equal(
      isUpdateAvailable('2.5.0', 'b1', { version: '2.4.9', buildId: 'b9' }),
      false
    );
    assert.equal(isUpdateAvailable('2.5.0', 'b1', null), false);
  });

  it('shows whats new only when user previously saw an older version', () => {
    assert.equal(shouldShowWhatsNew('2.5.0', null), false);
    assert.equal(shouldShowWhatsNew('2.5.0', ''), false);
    assert.equal(shouldShowWhatsNew('2.5.0', '2.5.0'), false);
    assert.equal(shouldShowWhatsNew('2.5.0', '2.6.0'), false);
    assert.equal(shouldShowWhatsNew('2.5.0', '2.4.0'), true);
    assert.equal(shouldShowWhatsNew('2.5.1', '2.5.0'), true);
  });
});
