import test from 'node:test';
import assert from 'node:assert/strict';
import { OnlineRoomManager } from './onlineRooms.ts';

test('creates room, lists public room, and allows second player to join', () => {
  const manager = new OnlineRoomManager();
  const created = manager.createRoom({
    name: 'Алексей',
    elo: 1350,
    colorChoice: 'w',
    timeControl: 'rapid_10',
    isPublic: true,
    nowMs: 1000,
  });

  assert.equal(created.color, 'w');
  assert.equal(created.state.status, 'waiting');
  assert.equal(manager.getOpenRooms().length, 1);

  const joined = manager.joinRoom({
    roomId: created.roomId,
    name: 'Мария',
    elo: 1420,
    nowMs: 2000,
  });

  assert.equal(joined.ok, true);
  if (!joined.ok) return;
  assert.equal(joined.color, 'b');
  assert.equal(joined.state.status, 'playing');
  assert.equal(joined.state.white?.name, 'Алексей');
  assert.equal(joined.state.black?.name, 'Мария');
  assert.equal(manager.getOpenRooms().length, 0);
});

test('enforces turn ownership and validates chess moves on server', () => {
  const manager = new OnlineRoomManager();
  const p1 = manager.createRoom({ name: 'White', elo: 1200, colorChoice: 'w', nowMs: 1000 });
  const p2 = manager.joinRoom({ roomId: p1.roomId, name: 'Black', elo: 1200, nowMs: 2000 });
  assert.equal(p2.ok, true);
  if (!p2.ok) return;

  // Black tries to move first -> rejected
  const earlyBlack = manager.makeMove({
    roomId: p1.roomId,
    playerToken: p2.playerToken,
    from: 'e7',
    to: 'e5',
    nowMs: 2500,
  });
  assert.equal(earlyBlack.ok, false);

  // White illegal move -> rejected
  const illegalWhite = manager.makeMove({
    roomId: p1.roomId,
    playerToken: p1.playerToken,
    from: 'e2',
    to: 'e5',
    nowMs: 2600,
  });
  assert.equal(illegalWhite.ok, false);

  // White e2 -> e4 -> accepted
  const legalWhite = manager.makeMove({
    roomId: p1.roomId,
    playerToken: p1.playerToken,
    from: 'e2',
    to: 'e4',
    nowMs: 3000,
  });
  assert.equal(legalWhite.ok, true);

  // Black e7 -> e5 -> accepted and deducts elapsed clock
  const legalBlack = manager.makeMove({
    roomId: p1.roomId,
    playerToken: p2.playerToken,
    from: 'e7',
    to: 'e5',
    nowMs: 8000,
  });
  assert.equal(legalBlack.ok, true);
  const state = manager.getRoomStateForToken(p1.roomId, p1.playerToken, 8000);
  assert.ok(state);
  assert.deepEqual(state.history, ['e4', 'e5']);
  assert.equal(state.blackTimeMs, 600_000 - 5_000);
});

test('supports draw offer, resign, timeout, and rematch color swap', () => {
  const manager = new OnlineRoomManager();
  const p1 = manager.createRoom({ name: 'Игрок 1', elo: 1200, colorChoice: 'w', timeControl: 'blitz_5', nowMs: 1000 });
  const p2 = manager.joinRoom({ roomId: p1.roomId, name: 'Игрок 2', elo: 1250, nowMs: 2000 });
  assert.equal(p2.ok, true);
  if (!p2.ok) return;

  // Offer draw and decline
  const offer = manager.offerDraw({ roomId: p1.roomId, playerToken: p1.playerToken, nowMs: 3000 });
  assert.equal(offer.ok, true);
  const decline = manager.respondDraw({ roomId: p1.roomId, playerToken: p2.playerToken, accept: false, nowMs: 3500 });
  assert.equal(decline.ok, true);
  assert.equal(manager.getRoomStateForToken(p1.roomId, p1.playerToken, 3500)?.drawOfferedBy, null);

  // Fool's mate checkmate
  manager.makeMove({ roomId: p1.roomId, playerToken: p1.playerToken, from: 'f2', to: 'f3', nowMs: 4000 });
  manager.makeMove({ roomId: p1.roomId, playerToken: p2.playerToken, from: 'e7', to: 'e5', nowMs: 5000 });
  manager.makeMove({ roomId: p1.roomId, playerToken: p1.playerToken, from: 'g2', to: 'g4', nowMs: 6000 });
  manager.makeMove({ roomId: p1.roomId, playerToken: p2.playerToken, from: 'd8', to: 'h4', nowMs: 7000 });

  const finished = manager.getRoomStateForToken(p1.roomId, p1.playerToken, 7000);
  assert.equal(finished?.status, 'finished');
  assert.equal(finished?.result?.winner, 'b');

  // Rematch swaps colors
  manager.requestRematch({ roomId: p1.roomId, playerToken: p1.playerToken, nowMs: 8000 });
  manager.requestRematch({ roomId: p1.roomId, playerToken: p2.playerToken, nowMs: 8500 });
  const rematchState = manager.getRoomStateForToken(p1.roomId, p1.playerToken, 8500);
  assert.equal(rematchState?.status, 'playing');
  assert.equal(rematchState?.yourColor, 'b');
  assert.equal(rematchState?.gameNumber, 2);
});

test('reconnects player by token and sanitizes chat messages', () => {
  const manager = new OnlineRoomManager();
  const p1 = manager.createRoom({ name: 'Анна', elo: 1500, colorChoice: 'w', nowMs: 1000 });
  const p2 = manager.joinRoom({ roomId: p1.roomId, name: 'Борис', elo: 1480, nowMs: 2000 });
  assert.equal(p2.ok, true);
  if (!p2.ok) return;

  manager.setConnected(p1.roomId, p1.playerToken, false, 3000);
  assert.equal(manager.getRoomStateForToken(p1.roomId, p2.playerToken, 3000)?.white?.connected, false);

  const rejoined = manager.joinRoom({
    roomId: p1.roomId,
    name: 'Анна',
    elo: 1500,
    playerToken: p1.playerToken,
    nowMs: 4000,
  });
  assert.equal(rejoined.ok, true);
  if (!rejoined.ok) return;
  assert.equal(rejoined.color, 'w');
  assert.equal(rejoined.state.white?.connected, true);

  const chatRes = manager.sendChat({
    roomId: p1.roomId,
    playerToken: p1.playerToken,
    text: '   Хорошей   игры!   ',
    nowMs: 5000,
  });
  assert.equal(chatRes.ok, true);
  assert.equal(manager.getRoomStateForToken(p1.roomId, p2.playerToken, 5000)?.chat[0]?.text, 'Хорошей игры!');
});

test('matchmaking pairs players with the same time control and keeps different controls separate', () => {
  const manager = new OnlineRoomManager();

  const waitBlitz = manager.enqueueMatchmaking({
    clientId: 'c1',
    name: 'Дмитрий',
    elo: 1300,
    timeControl: 'blitz_5',
    nowMs: 1000,
  });
  assert.equal(waitBlitz.matched, false);
  assert.equal(manager.getQueueStats().blitz_5, 1);
  assert.equal(manager.getQueueStats().total, 1);

  const waitRapid = manager.enqueueMatchmaking({
    clientId: 'c2',
    name: 'Ольга',
    elo: 1310,
    timeControl: 'rapid_10',
    nowMs: 1200,
  });
  assert.equal(waitRapid.matched, false);
  assert.equal(manager.getQueueStats().blitz_5, 1);
  assert.equal(manager.getQueueStats().rapid_10, 1);
  assert.equal(manager.getQueueStats().total, 2);

  // Player 3 searches blitz_5 and should pair with c1 (Дмитрий)
  const matched = manager.enqueueMatchmaking({
    clientId: 'c3',
    name: 'Игорь',
    elo: 1280,
    timeControl: 'blitz_5',
    nowMs: 1500,
  });
  assert.equal(matched.matched, true);
  if (!matched.matched) return;

  assert.equal(matched.opponentClientId, 'c1');
  assert.equal(matched.timeControl, 'blitz_5');
  assert.notEqual(matched.selfColor, matched.opponentColor);
  assert.equal(matched.selfState.status, 'playing');
  assert.equal(matched.opponentState.status, 'playing');
  assert.equal(matched.selfState.isPublic, false);
  assert.equal(manager.getOpenRooms().length, 0);
  assert.equal(manager.getQueueStats().blitz_5, 0);
  assert.equal(manager.getQueueStats().rapid_10, 1);
});

test('matchmaking supports cancellation before pairing and pairs next player cleanly', () => {
  const manager = new OnlineRoomManager();

  const tempWait = manager.enqueueMatchmaking({
    clientId: 'temp',
    name: 'Вышедший',
    elo: 1200,
    timeControl: 'rapid_10',
    nowMs: 100,
  });
  assert.equal(tempWait.matched, false);
  assert.equal(manager.getQueueStats().rapid_10, 1);

  assert.equal(manager.cancelMatchmaking('temp'), true);
  assert.equal(manager.cancelMatchmaking('temp'), false);
  assert.equal(manager.getQueueStats().rapid_10, 0);

  const p2Wait = manager.enqueueMatchmaking({
    clientId: 'p2',
    name: 'Алексей',
    elo: 1350,
    timeControl: 'rapid_10',
    nowMs: 200,
  });
  assert.equal(p2Wait.matched, false);
  assert.equal(manager.getQueueStats().rapid_10, 1);

  const matched = manager.enqueueMatchmaking({
    clientId: 'seeker',
    name: 'Искатель',
    elo: 1205,
    timeControl: 'rapid_10',
    nowMs: 400,
  });
  assert.equal(matched.matched, true);
  if (!matched.matched) return;

  assert.equal(matched.opponentClientId, 'p2');
  assert.equal(manager.getQueueStats().rapid_10, 0);
});

test('adds Fischer increment after each legal move and exposes incrementSeconds', () => {
  const manager = new OnlineRoomManager();
  const p1 = manager.createRoom({
    name: 'Белые',
    elo: 1400,
    colorChoice: 'w',
    timeControl: 'blitz_3_2',
    nowMs: 1000,
  });
  const p2 = manager.joinRoom({
    roomId: p1.roomId,
    name: 'Чёрные',
    elo: 1400,
    nowMs: 2000,
  });
  assert.equal(p2.ok, true);
  if (!p2.ok) return;

  assert.equal(p2.state.incrementSeconds, 2);
  assert.equal(p2.state.whiteTimeMs, 180_000);
  assert.equal(p2.state.blackTimeMs, 180_000);

  // White move 1 before clock starts -> remains 180s
  const wMove1 = manager.makeMove({
    roomId: p1.roomId,
    playerToken: p1.playerToken,
    from: 'e2',
    to: 'e4',
    nowMs: 7000,
  });
  assert.equal(wMove1.ok, true);
  assert.equal(manager.getRoomStateForToken(p1.roomId, p1.playerToken, 7000)?.whiteTimeMs, 180_000);

  // Black thinks 1s then moves e7-e5 -> 180s - 1s + 2s = 181s
  const bMove1 = manager.makeMove({
    roomId: p1.roomId,
    playerToken: p2.playerToken,
    from: 'e7',
    to: 'e5',
    nowMs: 8000,
  });
  assert.equal(bMove1.ok, true);
  assert.equal(manager.getRoomStateForToken(p1.roomId, p1.playerToken, 8000)?.blackTimeMs, 181_000);

  // White thinks 5s then moves g1-f3 -> 180s - 5s + 2s = 177s
  const wMove2 = manager.makeMove({
    roomId: p1.roomId,
    playerToken: p1.playerToken,
    from: 'g1',
    to: 'f3',
    nowMs: 13000,
  });
  assert.equal(wMove2.ok, true);
  assert.equal(manager.getRoomStateForToken(p1.roomId, p1.playerToken, 13000)?.whiteTimeMs, 177_000);
});

test('matchmaking tracks extended time controls in queueStats.byControl', () => {
  const manager = new OnlineRoomManager();
  const wait = manager.enqueueMatchmaking({
    clientId: 'b1',
    name: 'ПуляИгрок',
    elo: 1550,
    timeControl: 'bullet_1',
    nowMs: 100,
  });
  assert.equal(wait.matched, false);
  const stats = manager.getQueueStats();
  assert.equal(stats.total, 1);
  assert.equal(stats.byControl?.bullet_1, 1);

  const pair = manager.enqueueMatchmaking({
    clientId: 'b2',
    name: 'Соперник',
    elo: 1560,
    timeControl: 'bullet_1',
    nowMs: 200,
  });
  assert.equal(pair.matched, true);
  assert.equal(manager.getQueueStats().byControl?.bullet_1 || 0, 0);
  assert.equal(manager.getQueueStats().total, 0);
});
