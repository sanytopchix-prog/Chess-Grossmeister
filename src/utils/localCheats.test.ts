import assert from 'node:assert/strict';
import test from 'node:test';
import { Chess } from 'chess.js';
import {
  isLocalCheatsAllowed,
  promotePlayerPawnToQueen,
  removeStrongestEnemyPiece,
  spawnExtraQueen,
} from './localCheats.ts';

test('isLocalCheatsAllowed permits only APK WebView shells in offline/local modes', () => {
  const apkLoc = { protocol: 'https:', hostname: 'localhost', host: 'localhost', port: '' };
  const capLoc = { protocol: 'capacitor:', hostname: 'localhost', host: 'localhost', port: '' };
  const webLoc = {
    protocol: 'https:',
    hostname: 'remix-studio-6836.ai.studio',
    host: 'remix-studio-6836.ai.studio',
    port: '',
  };
  const devLoc = { protocol: 'http:', hostname: 'localhost', host: 'localhost:3000', port: '3000' };

  assert.equal(isLocalCheatsAllowed(apkLoc, 'bot'), true);
  assert.equal(isLocalCheatsAllowed(apkLoc, 'teacher'), true);
  assert.equal(isLocalCheatsAllowed(capLoc, 'local'), true);
  assert.equal(isLocalCheatsAllowed(apkLoc, 'online'), false);
  assert.equal(isLocalCheatsAllowed(capLoc, 'online'), false);
  assert.equal(isLocalCheatsAllowed(webLoc, 'bot'), false);
  assert.equal(isLocalCheatsAllowed(devLoc, 'bot'), false);
});

test('removeStrongestEnemyPiece removes enemy queen and keeps FEN valid', () => {
  const start = new Chess().fen();
  const res = removeStrongestEnemyPiece(start, 'w');
  assert.ok(res);
  assert.equal(res.piece, 'q');
  assert.equal(res.square, 'd8');

  const updated = new Chess(res.fen);
  assert.equal(updated.get('d8'), undefined);
  assert.equal(updated.get('e8')?.type, 'k');
});

test('removeStrongestEnemyPiece strips castling rights when removing a corner rook', () => {
  const fen = 'r3k3/8/8/8/8/8/8/4K3 w q - 0 1';
  const res = removeStrongestEnemyPiece(fen, 'w');
  assert.ok(res);
  assert.equal(res.square, 'a8');
  assert.equal(res.fen.split(' ')[2], '-');
});

test('promotePlayerPawnToQueen upgrades the most advanced player pawn', () => {
  const fen = '4k3/8/3P4/8/8/8/P7/4K3 w - - 0 1';
  const res = promotePlayerPawnToQueen(fen, 'w');
  assert.ok(res);
  assert.equal(res.square, 'd6');
  const updated = new Chess(res.fen);
  assert.equal(updated.get('d6')?.type, 'q');
  assert.equal(updated.get('d6')?.color, 'w');
});

test('spawnExtraQueen adds a valid queen on an empty square', () => {
  const start = new Chess().fen();
  const res = spawnExtraQueen(start, 'w');
  assert.ok(res);
  const updated = new Chess(res.fen);
  const placed = updated.get(res.square);
  assert.equal(placed?.type, 'q');
  assert.equal(placed?.color, 'w');
});
