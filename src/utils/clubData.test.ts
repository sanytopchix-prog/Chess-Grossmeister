import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFriendshipId,
  getFriendshipWithPlayer,
  parsePgnReplay,
  validateTournamentDraft,
} from './clubData.ts';
import type { FriendshipRecord } from '../types/chess.ts';

test('buildFriendshipId produces deterministic sorted canonical ID', () => {
  assert.equal(buildFriendshipId('userB', 'userA'), 'userA_userB');
  assert.equal(buildFriendshipId('userA', 'userB'), 'userA_userB');
});

test('getFriendshipWithPlayer identifies accepted, outgoing, and incoming relations', () => {
  const records: FriendshipRecord[] = [
    {
      friendshipId: 'me_peer1',
      users: ['me', 'peer1'],
      requesterUid: 'me',
      recipientUid: 'peer1',
      requesterName: 'Я',
      recipientName: 'Друг',
      status: 'accepted',
      createdAtMs: 1,
      updatedAtMs: 2,
    },
    {
      friendshipId: 'me_peer2',
      users: ['me', 'peer2'],
      requesterUid: 'me',
      recipientUid: 'peer2',
      requesterName: 'Я',
      recipientName: 'Соперник',
      status: 'pending',
      createdAtMs: 1,
      updatedAtMs: 1,
    },
    {
      friendshipId: 'me_peer3',
      users: ['me', 'peer3'],
      requesterUid: 'peer3',
      recipientUid: 'me',
      requesterName: 'Гость',
      recipientName: 'Я',
      status: 'pending',
      createdAtMs: 1,
      updatedAtMs: 1,
    },
  ];

  assert.equal(getFriendshipWithPlayer(records, 'me', 'peer1')?.relation, 'friends');
  assert.equal(getFriendshipWithPlayer(records, 'me', 'peer2')?.relation, 'outgoing');
  assert.equal(getFriendshipWithPlayer(records, 'me', 'peer3')?.relation, 'incoming');
  assert.equal(getFriendshipWithPlayer(records, 'me', 'unknown'), null);
  assert.equal(getFriendshipWithPlayer(records, 'me', 'me'), null);
});

test('parsePgnReplay generates step-by-step FENs, move pairs, and last moves', () => {
  const replay = parsePgnReplay('1. e4 e5 2. Nf3 Nc6 3. Bb5');
  assert.equal(replay.valid, true);
  assert.deepEqual(replay.moves, ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']);
  assert.equal(replay.fens.length, 6);
  assert.deepEqual(replay.lastMoves[1], { from: 'e2', to: 'e4' });
  assert.deepEqual(replay.lastMoves[5], { from: 'f1', to: 'b5' });
  assert.equal(replay.movePairs.length, 3);
  assert.equal(replay.movePairs[0].w, 'e4');
  assert.equal(replay.movePairs[0].b, 'e5');
  assert.equal(replay.movePairs[2].b, undefined);

  const empty = parsePgnReplay('');
  assert.equal(empty.valid, true);
  assert.equal(empty.fens.length, 1);

  const broken = parsePgnReplay('1. invalidMoveXYZ');
  assert.equal(broken.valid, false);
  assert.equal(broken.fens.length, 1);
});

test('validateTournamentDraft enforces title length, player limits, and date format', () => {
  assert.equal(
    validateTournamentDraft({
      title: 'А',
      description: 'Описание',
      timeControl: 'blitz_5',
      format: 'arena',
      maxPlayers: 8,
      startDate: '2026-12-30',
    }).ok,
    false
  );

  assert.equal(
    validateTournamentDraft({
      title: 'Кубок зимы',
      description: '',
      timeControl: 'rapid_10',
      format: 'swiss',
      maxPlayers: 64,
      startDate: '2026-12-30',
    }).ok,
    false
  );

  assert.equal(
    validateTournamentDraft({
      title: 'Кубок зимы',
      description: '',
      timeControl: 'rapid_10',
      format: 'swiss',
      maxPlayers: 16,
      startDate: '30-12-2026',
    }).ok,
    false
  );

  for (const badDate of ['2026-99-99', '2026-00-10', '2026-12-32', '2026-13-01']) {
    assert.equal(
      validateTournamentDraft({
        title: 'Кубок зимы',
        description: '',
        timeControl: 'rapid_10',
        format: 'swiss',
        maxPlayers: 16,
        startDate: badDate,
      }).ok,
      false,
      `expected ${badDate} to be rejected`
    );
  }

  const valid = validateTournamentDraft({
    title: '  Вечерний   блиц  ',
    description: '  Турнир выходного дня  ',
    timeControl: 'blitz_5',
    format: 'arena',
    maxPlayers: 12,
    startDate: '2026-12-25',
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.sanitized?.title, 'Вечерний блиц');
  assert.equal(valid.sanitized?.description, 'Турнир выходного дня');
  assert.equal(valid.sanitized?.maxPlayers, 12);
});
