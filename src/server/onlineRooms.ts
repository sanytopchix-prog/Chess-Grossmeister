import crypto from 'node:crypto';
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import type {
  MatchmakingQueueStats,
  OnlineChatMessage,
  OnlineGameState,
  OnlinePlayerInfo,
  OnlineRoomSummary,
  TimeControlId,
} from '../types/chess.ts';
import { getTimeControlConfig, normalizeTimeControlId } from '../utils/timeControls.ts';

export interface QueueEntry {
  clientId: string;
  uid: string | null;
  name: string;
  elo: number;
  timeControl: TimeControlId;
  joinedAtMs: number;
}

interface PlayerSeat {
  token: string;
  uid: string | null;
  name: string;
  elo: number;
  connected: boolean;
}

interface InternalRoom {
  roomId: string;
  gameNumber: number;
  status: 'waiting' | 'playing' | 'finished';
  isPublic: boolean;
  timeControl: TimeControlId;
  chess: Chess;
  lastMove: { from: string; to: string } | null;
  white: PlayerSeat | null;
  black: PlayerSeat | null;
  whiteTimeMs: number | null;
  blackTimeMs: number | null;
  turnStartedAtMs: number | null;
  drawOfferedBy: Color | null;
  rematchOfferedBy: Color | null;
  result: { winner: 'w' | 'b' | 'draw'; reason: string } | null;
  chat: OnlineChatMessage[];
  createdAtMs: number;
  updatedAtMs: number;
}

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function timeControlSeconds(tc: TimeControlId): number | null {
  return getTimeControlConfig(tc).seconds;
}

function timeControlIncrementMs(tc: TimeControlId): number {
  return getTimeControlConfig(tc).incrementSeconds * 1000;
}

function sanitizeName(name: string): string {
  const cleaned = String(name || '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 40);
  return cleaned.length >= 2 ? cleaned : 'Игрок клуба';
}

function sanitizeElo(elo: number): number {
  const n = Number(elo);
  if (!Number.isFinite(n)) return 1100;
  return Math.max(400, Math.min(3500, Math.round(n)));
}

function sanitizeRoomId(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

function generateRoomCode(existing: Map<string, InternalRoom>): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += ROOM_ALPHABET[crypto.randomInt(ROOM_ALPHABET.length)];
    }
    if (!existing.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

function generateToken(): string {
  return crypto.randomBytes(16).toString('hex');
}

function toPublicPlayer(seat: PlayerSeat | null): OnlinePlayerInfo | null {
  if (!seat) return null;
  return {
    name: seat.name,
    elo: seat.elo,
    uid: seat.uid,
    connected: seat.connected,
  };
}

export class OnlineRoomManager {
  private rooms = new Map<string, InternalRoom>();
  private queue: QueueEntry[] = [];

  public getRoomCount(): number {
    return this.rooms.size;
  }

  public getQueueStats(): MatchmakingQueueStats {
    let blitz_5 = 0;
    let rapid_10 = 0;
    let unlimited = 0;
    const byControl: Partial<Record<TimeControlId, number>> = {};
    for (const entry of this.queue) {
      byControl[entry.timeControl] = (byControl[entry.timeControl] || 0) + 1;
      if (entry.timeControl === 'blitz_5') blitz_5 += 1;
      else if (entry.timeControl === 'unlimited') unlimited += 1;
      else if (entry.timeControl === 'rapid_10') rapid_10 += 1;
    }
    return {
      blitz_5,
      rapid_10,
      unlimited,
      total: this.queue.length,
      byControl,
    };
  }

  public cancelMatchmaking(clientId: string): boolean {
    const before = this.queue.length;
    this.queue = this.queue.filter((entry) => entry.clientId !== clientId);
    return this.queue.length !== before;
  }

  public enqueueMatchmaking(params: {
    clientId: string;
    name: string;
    elo: number;
    uid?: string | null;
    timeControl?: TimeControlId;
    nowMs?: number;
  }):
    | { matched: false; timeControl: TimeControlId; queueStats: MatchmakingQueueStats }
    | {
        matched: true;
        roomId: string;
        timeControl: TimeControlId;
        selfToken: string;
        selfColor: Color;
        selfState: OnlineGameState;
        opponentClientId: string;
        opponentToken: string;
        opponentColor: Color;
        opponentState: OnlineGameState;
        queueStats: MatchmakingQueueStats;
      } {
    const now = params.nowMs ?? Date.now();
    this.pruneExpiredRooms(now);
    this.cancelMatchmaking(params.clientId);

    const tc: TimeControlId = normalizeTimeControlId(params.timeControl);
    const cleanName = sanitizeName(params.name);
    const cleanElo = sanitizeElo(params.elo);
    const cleanUid = params.uid ? String(params.uid).slice(0, 128) : null;

    let bestIndex = -1;
    let bestDiff = Number.POSITIVE_INFINITY;
    for (let i = 0; i < this.queue.length; i++) {
      const candidate = this.queue[i];
      if (candidate.timeControl !== tc || candidate.clientId === params.clientId) continue;
      const diff = Math.abs(candidate.elo - cleanElo);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIndex = i;
      }
    }

    if (bestIndex === -1) {
      this.queue.push({
        clientId: params.clientId,
        uid: cleanUid,
        name: cleanName,
        elo: cleanElo,
        timeControl: tc,
        joinedAtMs: now,
      });
      return {
        matched: false,
        timeControl: tc,
        queueStats: this.getQueueStats(),
      };
    }

    const [opponent] = this.queue.splice(bestIndex, 1);
    const selfColor: Color = crypto.randomInt(2) === 0 ? 'w' : 'b';
    const opponentColor: Color = selfColor === 'w' ? 'b' : 'w';

    const roomId = generateRoomCode(this.rooms);
    const selfToken = generateToken();
    const opponentToken = generateToken();

    const baseSec = timeControlSeconds(tc);
    const baseMs = baseSec === null ? null : baseSec * 1000;

    const selfSeat: PlayerSeat = {
      token: selfToken,
      uid: cleanUid,
      name: cleanName,
      elo: cleanElo,
      connected: true,
    };

    const opponentSeat: PlayerSeat = {
      token: opponentToken,
      uid: opponent.uid,
      name: opponent.name,
      elo: opponent.elo,
      connected: true,
    };

    const room: InternalRoom = {
      roomId,
      gameNumber: 1,
      status: 'playing',
      isPublic: false,
      timeControl: tc,
      chess: new Chess(),
      lastMove: null,
      white: selfColor === 'w' ? selfSeat : opponentSeat,
      black: selfColor === 'b' ? selfSeat : opponentSeat,
      whiteTimeMs: baseMs,
      blackTimeMs: baseMs,
      turnStartedAtMs: null,
      drawOfferedBy: null,
      rematchOfferedBy: null,
      result: null,
      chat: [],
      createdAtMs: now,
      updatedAtMs: now,
    };

    this.rooms.set(roomId, room);

    return {
      matched: true,
      roomId,
      timeControl: tc,
      selfToken,
      selfColor,
      selfState: this.serializeForColor(room, selfColor, now),
      opponentClientId: opponent.clientId,
      opponentToken,
      opponentColor,
      opponentState: this.serializeForColor(room, opponentColor, now),
      queueStats: this.getQueueStats(),
    };
  }

  public getOpenRooms(): OnlineRoomSummary[] {
    const list: OnlineRoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (room.status === 'waiting' && room.isPublic) {
        const host = room.white || room.black;
        if (!host) continue;
        list.push({
          roomId: room.roomId,
          hostName: host.name,
          hostElo: host.elo,
          hostColor: room.white ? 'w' : 'b',
          timeControl: room.timeControl,
          createdAtMs: room.createdAtMs,
        });
      }
    }
    return list.sort((a, b) => b.createdAtMs - a.createdAtMs).slice(0, 30);
  }

  public createRoom(params: {
    name: string;
    elo: number;
    uid?: string | null;
    colorChoice?: 'w' | 'b' | 'random';
    timeControl?: TimeControlId;
    isPublic?: boolean;
    nowMs?: number;
  }): { roomId: string; playerToken: string; color: Color; state: OnlineGameState } {
    const now = params.nowMs ?? Date.now();
    this.pruneExpiredRooms(now);

    const roomId = generateRoomCode(this.rooms);
    const token = generateToken();
    const tc: TimeControlId = normalizeTimeControlId(params.timeControl);
    const baseSec = timeControlSeconds(tc);
    const baseMs = baseSec === null ? null : baseSec * 1000;

    let color: Color = 'w';
    if (params.colorChoice === 'b') color = 'b';
    else if (params.colorChoice === 'random') color = crypto.randomInt(2) === 0 ? 'w' : 'b';

    const seat: PlayerSeat = {
      token,
      uid: params.uid ? String(params.uid).slice(0, 128) : null,
      name: sanitizeName(params.name),
      elo: sanitizeElo(params.elo),
      connected: true,
    };

    const room: InternalRoom = {
      roomId,
      gameNumber: 1,
      status: 'waiting',
      isPublic: params.isPublic !== false,
      timeControl: tc,
      chess: new Chess(),
      lastMove: null,
      white: color === 'w' ? seat : null,
      black: color === 'b' ? seat : null,
      whiteTimeMs: baseMs,
      blackTimeMs: baseMs,
      turnStartedAtMs: null,
      drawOfferedBy: null,
      rematchOfferedBy: null,
      result: null,
      chat: [],
      createdAtMs: now,
      updatedAtMs: now,
    };

    this.rooms.set(roomId, room);
    return {
      roomId,
      playerToken: token,
      color,
      state: this.serializeForColor(room, color, now),
    };
  }

  public joinRoom(params: {
    roomId: string;
    name: string;
    elo: number;
    uid?: string | null;
    playerToken?: string | null;
    nowMs?: number;
  }):
    | { ok: true; roomId: string; playerToken: string; color: Color; state: OnlineGameState }
    | { ok: false; error: string } {
    const now = params.nowMs ?? Date.now();
    const roomId = sanitizeRoomId(params.roomId);
    const room = this.rooms.get(roomId);
    if (!room) {
      return { ok: false, error: 'Комната не найдена или уже закрыта.' };
    }

    // Check reconnect by existing token
    if (params.playerToken) {
      if (room.white && room.white.token === params.playerToken) {
        room.white.connected = true;
        room.white.name = sanitizeName(params.name);
        room.white.elo = sanitizeElo(params.elo);
        room.updatedAtMs = now;
        return {
          ok: true,
          roomId,
          playerToken: room.white.token,
          color: 'w',
          state: this.serializeForColor(room, 'w', now),
        };
      }
      if (room.black && room.black.token === params.playerToken) {
        room.black.connected = true;
        room.black.name = sanitizeName(params.name);
        room.black.elo = sanitizeElo(params.elo);
        room.updatedAtMs = now;
        return {
          ok: true,
          roomId,
          playerToken: room.black.token,
          color: 'b',
          state: this.serializeForColor(room, 'b', now),
        };
      }
    }

    if (room.status !== 'waiting' || (room.white && room.black)) {
      return { ok: false, error: 'В этой комнате уже играют два соперника.' };
    }

    const token = generateToken();
    const seat: PlayerSeat = {
      token,
      uid: params.uid ? String(params.uid).slice(0, 128) : null,
      name: sanitizeName(params.name),
      elo: sanitizeElo(params.elo),
      connected: true,
    };

    const assignedColor: Color = room.white ? 'b' : 'w';
    if (assignedColor === 'w') room.white = seat;
    else room.black = seat;

    room.status = 'playing';
    room.turnStartedAtMs = null; // Clocks start ticking after White's first move
    room.updatedAtMs = now;

    return {
      ok: true,
      roomId,
      playerToken: token,
      color: assignedColor,
      state: this.serializeForColor(room, assignedColor, now),
    };
  }

  public makeMove(params: {
    roomId: string;
    playerToken: string;
    from: Square;
    to: Square;
    promotion?: PieceSymbol;
    nowMs?: number;
  }): { ok: true; room: InternalRoom } | { ok: false; error: string } {
    const now = params.nowMs ?? Date.now();
    const room = this.rooms.get(sanitizeRoomId(params.roomId));
    if (!room) return { ok: false, error: 'Комната не найдена.' };
    if (room.status !== 'playing') return { ok: false, error: 'Партия не активна.' };

    const color = this.findColorByToken(room, params.playerToken);
    if (!color) return { ok: false, error: 'Нет прав для хода в этой комнате.' };
    if (room.chess.turn() !== color) return { ok: false, error: 'Сейчас ход соперника.' };

    // Deduct elapsed time for the active side before applying move
    if (room.chess.history().length > 0 && room.turnStartedAtMs !== null) {
      const elapsed = Math.max(0, now - room.turnStartedAtMs);
      if (color === 'w' && room.whiteTimeMs !== null) {
        room.whiteTimeMs = Math.max(0, room.whiteTimeMs - elapsed);
        if (room.whiteTimeMs === 0) {
          this.finishRoom(room, 'b', 'Время белых истекло.', now);
          return { ok: true, room };
        }
      } else if (color === 'b' && room.blackTimeMs !== null) {
        room.blackTimeMs = Math.max(0, room.blackTimeMs - elapsed);
        if (room.blackTimeMs === 0) {
          this.finishRoom(room, 'w', 'Время чёрных истекло.', now);
          return { ok: true, room };
        }
      }
    }

    try {
      const move = room.chess.move({
        from: params.from,
        to: params.to,
        promotion: params.promotion || 'q',
      });
      if (!move) {
        return { ok: false, error: 'Невозможный ход.' };
      }

      // Award Fischer increment after a valid move (on timed games once clocks run)
      const incMs = timeControlIncrementMs(room.timeControl);
      if (incMs > 0 && room.turnStartedAtMs !== null) {
        if (color === 'w' && room.whiteTimeMs !== null) {
          room.whiteTimeMs += incMs;
        } else if (color === 'b' && room.blackTimeMs !== null) {
          room.blackTimeMs += incMs;
        }
      }

      room.lastMove = { from: move.from, to: move.to };
      room.drawOfferedBy = null;
      room.updatedAtMs = now;
      room.turnStartedAtMs = now;

      if (room.chess.isGameOver()) {
        if (room.chess.isCheckmate()) {
          const winner: Color = room.chess.turn() === 'w' ? 'b' : 'w';
          this.finishRoom(room, winner, 'Мат на доске.', now);
        } else if (room.chess.isStalemate()) {
          this.finishRoom(room, 'draw', 'Пат — у стороны нет легальных ходов.', now);
        } else if (room.chess.isThreefoldRepetition()) {
          this.finishRoom(room, 'draw', 'Троекратное повторение позиции.', now);
        } else if (room.chess.isInsufficientMaterial()) {
          this.finishRoom(room, 'draw', 'Недостаточно материала для мата.', now);
        } else {
          this.finishRoom(room, 'draw', 'Ничья по правилам ФИДЕ.', now);
        }
      }

      return { ok: true, room };
    } catch {
      return { ok: false, error: 'Невозможный ход.' };
    }
  }

  public resign(params: {
    roomId: string;
    playerToken: string;
    nowMs?: number;
  }): { ok: true; room: InternalRoom } | { ok: false; error: string } {
    const now = params.nowMs ?? Date.now();
    const room = this.rooms.get(sanitizeRoomId(params.roomId));
    if (!room) return { ok: false, error: 'Комната не найдена.' };
    if (room.status !== 'playing') return { ok: false, error: 'Партия уже завершена.' };

    const color = this.findColorByToken(room, params.playerToken);
    if (!color) return { ok: false, error: 'Нет прав.' };

    const winner: Color = color === 'w' ? 'b' : 'w';
    const reason = color === 'w' ? 'Белые сдались.' : 'Чёрные сдались.';
    this.finishRoom(room, winner, reason, now);
    return { ok: true, room };
  }

  public offerDraw(params: {
    roomId: string;
    playerToken: string;
    nowMs?: number;
  }): { ok: true; room: InternalRoom } | { ok: false; error: string } {
    const now = params.nowMs ?? Date.now();
    const room = this.rooms.get(sanitizeRoomId(params.roomId));
    if (!room) return { ok: false, error: 'Комната не найдена.' };
    if (room.status !== 'playing') return { ok: false, error: 'Партия не активна.' };

    const color = this.findColorByToken(room, params.playerToken);
    if (!color) return { ok: false, error: 'Нет прав.' };

    room.drawOfferedBy = color;
    room.updatedAtMs = now;
    return { ok: true, room };
  }

  public respondDraw(params: {
    roomId: string;
    playerToken: string;
    accept: boolean;
    nowMs?: number;
  }): { ok: true; room: InternalRoom } | { ok: false; error: string } {
    const now = params.nowMs ?? Date.now();
    const room = this.rooms.get(sanitizeRoomId(params.roomId));
    if (!room) return { ok: false, error: 'Комната не найдена.' };
    if (room.status !== 'playing' || !room.drawOfferedBy) {
      return { ok: false, error: 'Нет активного предложения ничьей.' };
    }

    const color = this.findColorByToken(room, params.playerToken);
    if (!color || color === room.drawOfferedBy) {
      return { ok: false, error: 'Ответить на предложение может только соперник.' };
    }

    if (params.accept) {
      this.finishRoom(room, 'draw', 'Ничья по соглашению сторон.', now);
    } else {
      room.drawOfferedBy = null;
      room.updatedAtMs = now;
    }
    return { ok: true, room };
  }

  public requestRematch(params: {
    roomId: string;
    playerToken: string;
    nowMs?: number;
  }): { ok: true; room: InternalRoom } | { ok: false; error: string } {
    const now = params.nowMs ?? Date.now();
    const room = this.rooms.get(sanitizeRoomId(params.roomId));
    if (!room) return { ok: false, error: 'Комната не найдена.' };
    if (room.status !== 'finished') return { ok: false, error: 'Партия ещё не завершена.' };
    if (!room.white || !room.black) return { ok: false, error: 'Соперник покинул комнату.' };

    const color = this.findColorByToken(room, params.playerToken);
    if (!color) return { ok: false, error: 'Нет прав.' };

    if (room.rematchOfferedBy && room.rematchOfferedBy !== color) {
      // Both players agreed — swap colors and start fresh game!
      const prevWhite = room.white;
      room.white = room.black;
      room.black = prevWhite;
      room.gameNumber += 1;
      room.status = 'playing';
      room.chess = new Chess();
      room.lastMove = null;
      room.drawOfferedBy = null;
      room.rematchOfferedBy = null;
      room.result = null;
      const baseSec = timeControlSeconds(room.timeControl);
      const baseMs = baseSec === null ? null : baseSec * 1000;
      room.whiteTimeMs = baseMs;
      room.blackTimeMs = baseMs;
      room.turnStartedAtMs = null;
      room.updatedAtMs = now;
    } else {
      room.rematchOfferedBy = color;
      room.updatedAtMs = now;
    }
    return { ok: true, room };
  }

  public sendChat(params: {
    roomId: string;
    playerToken: string;
    text: string;
    nowMs?: number;
  }): { ok: true; room: InternalRoom } | { ok: false; error: string } {
    const now = params.nowMs ?? Date.now();
    const room = this.rooms.get(sanitizeRoomId(params.roomId));
    if (!room) return { ok: false, error: 'Комната не найдена.' };

    const color = this.findColorByToken(room, params.playerToken);
    if (!color) return { ok: false, error: 'Нет прав.' };

    const cleaned = String(params.text || '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 160);
    if (!cleaned) return { ok: false, error: 'Пустое сообщение.' };

    const seat = color === 'w' ? room.white : room.black;
    if (!seat) return { ok: false, error: 'Игрок не найден.' };

    room.chat.push({
      id: `${now}_${crypto.randomInt(10000)}`,
      senderName: seat.name,
      senderColor: color,
      text: cleaned,
      timestampMs: now,
    });
    if (room.chat.length > 40) {
      room.chat = room.chat.slice(room.chat.length - 40);
    }
    room.updatedAtMs = now;
    return { ok: true, room };
  }

  public setConnected(roomId: string, playerToken: string, connected: boolean, nowMs?: number): InternalRoom | null {
    const now = nowMs ?? Date.now();
    const room = this.rooms.get(sanitizeRoomId(roomId));
    if (!room) return null;

    if (room.white && room.white.token === playerToken) {
      room.white.connected = connected;
      room.updatedAtMs = now;
    } else if (room.black && room.black.token === playerToken) {
      room.black.connected = connected;
      room.updatedAtMs = now;
    }
    return room;
  }

  public leaveRoom(roomId: string, playerToken: string, nowMs?: number): InternalRoom | null {
    const now = nowMs ?? Date.now();
    const cleanId = sanitizeRoomId(roomId);
    const room = this.rooms.get(cleanId);
    if (!room) return null;

    const color = this.findColorByToken(room, playerToken);
    if (!color) return null;

    if (room.status === 'waiting') {
      this.rooms.delete(cleanId);
      return null;
    }

    if (room.status === 'playing') {
      const winner: Color = color === 'w' ? 'b' : 'w';
      const reason =
        color === 'w' ? 'Белые покинули партию.' : 'Чёрные покинули партию.';
      this.finishRoom(room, winner, reason, now);
    }

    if (color === 'w') room.white = null;
    else room.black = null;

    if (!room.white && !room.black) {
      this.rooms.delete(cleanId);
      return null;
    }

    room.updatedAtMs = now;
    return room;
  }

  public checkTimeouts(nowMs?: number): InternalRoom[] {
    const now = nowMs ?? Date.now();
    const timedOut: InternalRoom[] = [];
    for (const room of this.rooms.values()) {
      if (
        room.status === 'playing' &&
        room.chess.history().length > 0 &&
        room.turnStartedAtMs !== null
      ) {
        const elapsed = Math.max(0, now - room.turnStartedAtMs);
        const turn = room.chess.turn();
        if (turn === 'w' && room.whiteTimeMs !== null && room.whiteTimeMs - elapsed <= 0) {
          room.whiteTimeMs = 0;
          this.finishRoom(room, 'b', 'Время белых истекло.', now);
          timedOut.push(room);
        } else if (turn === 'b' && room.blackTimeMs !== null && room.blackTimeMs - elapsed <= 0) {
          room.blackTimeMs = 0;
          this.finishRoom(room, 'w', 'Время чёрных истекло.', now);
          timedOut.push(room);
        }
      }
    }
    return timedOut;
  }

  public getRoomStateForToken(roomId: string, playerToken: string, nowMs?: number): OnlineGameState | null {
    const room = this.rooms.get(sanitizeRoomId(roomId));
    if (!room) return null;
    const color = this.findColorByToken(room, playerToken);
    if (!color) return null;
    return this.serializeForColor(room, color, nowMs ?? Date.now());
  }

  public getTokensInRoom(roomId: string): { w?: string; b?: string } {
    const room = this.rooms.get(sanitizeRoomId(roomId));
    if (!room) return {};
    return {
      w: room.white?.token,
      b: room.black?.token,
    };
  }

  public serializeForColor(room: InternalRoom, yourColor: Color, nowMs: number): OnlineGameState {
    let whiteTimeMs = room.whiteTimeMs;
    let blackTimeMs = room.blackTimeMs;
    if (
      room.status === 'playing' &&
      room.chess.history().length > 0 &&
      room.turnStartedAtMs !== null
    ) {
      const elapsed = Math.max(0, nowMs - room.turnStartedAtMs);
      if (room.chess.turn() === 'w' && whiteTimeMs !== null) {
        whiteTimeMs = Math.max(0, whiteTimeMs - elapsed);
      } else if (room.chess.turn() === 'b' && blackTimeMs !== null) {
        blackTimeMs = Math.max(0, blackTimeMs - elapsed);
      }
    }

    return {
      roomId: room.roomId,
      gameNumber: room.gameNumber,
      status: room.status,
      isPublic: room.isPublic,
      timeControl: room.timeControl,
      yourColor,
      fen: room.chess.fen(),
      pgn: room.chess.pgn(),
      history: room.chess.history(),
      lastMove: room.lastMove,
      turn: room.chess.turn(),
      white: toPublicPlayer(room.white),
      black: toPublicPlayer(room.black),
      whiteTimeMs,
      blackTimeMs,
      incrementSeconds: getTimeControlConfig(room.timeControl).incrementSeconds,
      serverNowMs: nowMs,
      turnStartedAtMs: room.turnStartedAtMs,
      drawOfferedBy: room.drawOfferedBy,
      rematchOfferedBy: room.rematchOfferedBy,
      result: room.result,
      chat: room.chat,
    };
  }

  private findColorByToken(room: InternalRoom, token: string): Color | null {
    if (room.white && room.white.token === token) return 'w';
    if (room.black && room.black.token === token) return 'b';
    return null;
  }

  private finishRoom(room: InternalRoom, winner: 'w' | 'b' | 'draw', reason: string, nowMs: number) {
    room.status = 'finished';
    room.drawOfferedBy = null;
    room.turnStartedAtMs = null;
    room.result = { winner, reason };
    room.updatedAtMs = nowMs;
  }

  private pruneExpiredRooms(nowMs: number) {
    const waitingTtl = 30 * 60 * 1000;
    const finishedTtl = 2 * 60 * 60 * 1000;
    for (const [id, room] of this.rooms.entries()) {
      const age = nowMs - room.updatedAtMs;
      if (room.status === 'waiting' && age > waitingTtl) {
        this.rooms.delete(id);
      } else if (room.status === 'finished' && age > finishedTtl) {
        this.rooms.delete(id);
      }
    }
  }
}
