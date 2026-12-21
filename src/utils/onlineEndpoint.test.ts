import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_ONLINE_CLUB_ORIGIN,
  isNativeWebViewShell,
  resolveOnlineWsUrl,
} from './onlineEndpoint.ts';

test('returns null for offline file:// bundles', () => {
  assert.equal(
    resolveOnlineWsUrl({ protocol: 'file:', hostname: '', host: '', port: '' }),
    null
  );
});

test('uses current origin for local dev with port and hosted HTTPS web origins', () => {
  assert.equal(
    resolveOnlineWsUrl({
      protocol: 'http:',
      hostname: 'localhost',
      host: 'localhost:3000',
      port: '3000',
    }),
    'ws://localhost:3000/ws'
  );
  assert.equal(
    resolveOnlineWsUrl({
      protocol: 'https:',
      hostname: 'example.run.app',
      host: 'example.run.app',
      port: '',
    }),
    'wss://example.run.app/ws'
  );
});

test('routes Capacitor Android APK shell to the hosted online club WebSocket', () => {
  const expectedWs = DEFAULT_ONLINE_CLUB_ORIGIN.replace(/^https:/, 'wss:') + '/ws';
  assert.equal(
    isNativeWebViewShell({ protocol: 'https:', hostname: 'localhost', host: 'localhost', port: '' }),
    true
  );
  assert.equal(
    resolveOnlineWsUrl({ protocol: 'https:', hostname: 'localhost', host: 'localhost', port: '' }),
    expectedWs
  );
  assert.equal(
    resolveOnlineWsUrl({ protocol: 'capacitor:', hostname: 'localhost', host: 'localhost', port: '' }),
    expectedWs
  );
});
