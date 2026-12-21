import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import type { PieceSymbol, Square } from 'chess.js';
import { OnlineRoomManager } from './src/server/onlineRooms.ts';
import type { TimeControlId } from './src/types/chess.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface ClientSocketMeta {
  clientId: string;
  ws: WebSocket;
  roomId: string | null;
  playerToken: string | null;
}

const roomManager = new OnlineRoomManager();
const clients = new Set<ClientSocketMeta>();

function sendJson(ws: WebSocket, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastLobby() {
  const rooms = roomManager.getOpenRooms();
  const payload = JSON.stringify({ type: 'lobby', rooms });
  for (const client of clients) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}

function broadcastQueueStats() {
  const stats = roomManager.getQueueStats();
  const payload = JSON.stringify({ type: 'queue_stats', stats });
  for (const client of clients) {
    if (client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
    }
  }
}

function broadcastRoomState(roomId: string) {
  const now = Date.now();
  const tokens = roomManager.getTokensInRoom(roomId);
  for (const client of clients) {
    if (client.roomId !== roomId || !client.playerToken) continue;
    if (client.playerToken === tokens.w || client.playerToken === tokens.b) {
      const state = roomManager.getRoomStateForToken(roomId, client.playerToken, now);
      if (state) {
        sendJson(client.ws, { type: 'room_state', state });
      }
    }
  }
}

function leaveCurrentRoomIfAny(meta: ClientSocketMeta) {
  if (meta.roomId && meta.playerToken) {
    const prevRoomId = meta.roomId;
    roomManager.leaveRoom(prevRoomId, meta.playerToken);
    meta.roomId = null;
    meta.playerToken = null;
    broadcastRoomState(prevRoomId);
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: roomManager.getRoomCount() });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: roomManager.getOpenRooms() });
  });

  app.get('/api/download/offline', (_req, res) => {
    const offlinePath = path.resolve(__dirname, 'dist', 'grossmeister-offline.html');
    if (!fs.existsSync(offlinePath)) {
      res.status(404).json({ error: 'Автономная сборка ещё не готова.' });
      return;
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="Grossmeister-Chess.html"');
    res.sendFile(offlinePath);
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    try {
      const pathname = new URL(req.url || '/', 'http://localhost').pathname;
      if (pathname === '/ws') {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws) => {
    const meta: ClientSocketMeta = {
      clientId: crypto.randomUUID(),
      ws,
      roomId: null,
      playerToken: null,
    };
    clients.add(meta);

    // Send initial open lobby list and matchmaking queue stats
    sendJson(ws, { type: 'lobby', rooms: roomManager.getOpenRooms() });
    sendJson(ws, { type: 'queue_stats', stats: roomManager.getQueueStats() });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(raw.toString()) as Record<string, unknown>;
      } catch {
        sendJson(ws, { type: 'error', message: 'Некорректный формат сообщения.' });
        return;
      }

      const type = String(msg.type || '');

      if (type === 'ping') {
        sendJson(ws, { type: 'pong' });
        return;
      }

      if (type === 'list_rooms') {
        sendJson(ws, { type: 'lobby', rooms: roomManager.getOpenRooms() });
        sendJson(ws, { type: 'queue_stats', stats: roomManager.getQueueStats() });
        return;
      }

      if (type === 'find_match') {
        leaveCurrentRoomIfAny(meta);
        broadcastLobby();

        const res = roomManager.enqueueMatchmaking({
          clientId: meta.clientId,
          name: String(msg.name || 'Игрок'),
          elo: Number(msg.elo || 1100),
          uid: typeof msg.uid === 'string' ? msg.uid : null,
          timeControl: (msg.timeControl as TimeControlId) || 'rapid_10',
        });

        if (!res.matched) {
          sendJson(ws, {
            type: 'matchmaking_status',
            searching: true,
            timeControl: res.timeControl,
            stats: res.queueStats,
          });
          broadcastQueueStats();
          return;
        }

        meta.roomId = res.roomId;
        meta.playerToken = res.selfToken;

        let oppMeta: ClientSocketMeta | null = null;
        for (const candidate of clients) {
          if (candidate.clientId === res.opponentClientId) {
            oppMeta = candidate;
            break;
          }
        }

        sendJson(ws, {
          type: 'matchmaking_status',
          searching: false,
          timeControl: res.timeControl,
          stats: res.queueStats,
        });
        sendJson(ws, {
          type: 'joined_room',
          roomId: res.roomId,
          playerToken: res.selfToken,
          state: res.selfState,
          viaMatchmaking: true,
        });

        if (oppMeta && oppMeta.ws.readyState === WebSocket.OPEN) {
          oppMeta.roomId = res.roomId;
          oppMeta.playerToken = res.opponentToken;
          sendJson(oppMeta.ws, {
            type: 'matchmaking_status',
            searching: false,
            timeControl: res.timeControl,
            stats: res.queueStats,
          });
          sendJson(oppMeta.ws, {
            type: 'joined_room',
            roomId: res.roomId,
            playerToken: res.opponentToken,
            state: res.opponentState,
            viaMatchmaking: true,
          });
        } else {
          roomManager.setConnected(res.roomId, res.opponentToken, false);
          broadcastRoomState(res.roomId);
        }

        broadcastQueueStats();
        return;
      }

      if (type === 'cancel_match') {
        const removed = roomManager.cancelMatchmaking(meta.clientId);
        sendJson(ws, {
          type: 'matchmaking_status',
          searching: false,
          stats: roomManager.getQueueStats(),
        });
        if (removed) broadcastQueueStats();
        return;
      }

      if (type === 'create_room') {
        if (roomManager.cancelMatchmaking(meta.clientId)) {
          broadcastQueueStats();
        }
        leaveCurrentRoomIfAny(meta);

        const created = roomManager.createRoom({
          name: String(msg.name || 'Игрок'),
          elo: Number(msg.elo || 1100),
          uid: typeof msg.uid === 'string' ? msg.uid : null,
          colorChoice:
            msg.colorChoice === 'b' || msg.colorChoice === 'random' ? msg.colorChoice : 'w',
          timeControl: (msg.timeControl as TimeControlId) || 'rapid_10',
          isPublic: msg.isPublic !== false,
        });

        meta.roomId = created.roomId;
        meta.playerToken = created.playerToken;

        sendJson(ws, {
          type: 'joined_room',
          roomId: created.roomId,
          playerToken: created.playerToken,
          state: created.state,
        });
        broadcastLobby();
        return;
      }

      if (type === 'join_room') {
        if (roomManager.cancelMatchmaking(meta.clientId)) {
          broadcastQueueStats();
        }
        const targetRoomId = String(msg.roomId || '');
        if (meta.roomId && meta.playerToken && meta.roomId !== targetRoomId.trim().toUpperCase()) {
          leaveCurrentRoomIfAny(meta);
        }

        const res = roomManager.joinRoom({
          roomId: targetRoomId,
          name: String(msg.name || 'Игрок'),
          elo: Number(msg.elo || 1100),
          uid: typeof msg.uid === 'string' ? msg.uid : null,
          playerToken: typeof msg.playerToken === 'string' ? msg.playerToken : null,
        });

        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.error });
          return;
        }

        meta.roomId = res.roomId;
        meta.playerToken = res.playerToken;

        sendJson(ws, {
          type: 'joined_room',
          roomId: res.roomId,
          playerToken: res.playerToken,
          state: res.state,
        });
        broadcastRoomState(res.roomId);
        broadcastLobby();
        return;
      }

      if (type === 'leave_room') {
        if (roomManager.cancelMatchmaking(meta.clientId)) {
          broadcastQueueStats();
        }
        if (meta.roomId && meta.playerToken) {
          leaveCurrentRoomIfAny(meta);
          sendJson(ws, { type: 'left_room' });
          broadcastLobby();
        }
        return;
      }

      if (!meta.roomId || !meta.playerToken) {
        sendJson(ws, { type: 'error', message: 'Вы не находитесь в игровой комнате.' });
        return;
      }

      if (type === 'move') {
        const res = roomManager.makeMove({
          roomId: meta.roomId,
          playerToken: meta.playerToken,
          from: String(msg.from || '') as Square,
          to: String(msg.to || '') as Square,
          promotion: typeof msg.promotion === 'string' ? (msg.promotion as PieceSymbol) : undefined,
        });
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.error });
          broadcastRoomState(meta.roomId);
          return;
        }
        broadcastRoomState(meta.roomId);
        return;
      }

      if (type === 'resign') {
        const res = roomManager.resign({
          roomId: meta.roomId,
          playerToken: meta.playerToken,
        });
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.error });
          return;
        }
        broadcastRoomState(meta.roomId);
        return;
      }

      if (type === 'offer_draw') {
        const res = roomManager.offerDraw({
          roomId: meta.roomId,
          playerToken: meta.playerToken,
        });
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.error });
          return;
        }
        broadcastRoomState(meta.roomId);
        return;
      }

      if (type === 'respond_draw') {
        const res = roomManager.respondDraw({
          roomId: meta.roomId,
          playerToken: meta.playerToken,
          accept: Boolean(msg.accept),
        });
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.error });
          return;
        }
        broadcastRoomState(meta.roomId);
        return;
      }

      if (type === 'rematch') {
        const res = roomManager.requestRematch({
          roomId: meta.roomId,
          playerToken: meta.playerToken,
        });
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.error });
          return;
        }
        broadcastRoomState(meta.roomId);
        return;
      }

      if (type === 'chat') {
        const res = roomManager.sendChat({
          roomId: meta.roomId,
          playerToken: meta.playerToken,
          text: String(msg.text || ''),
        });
        if (!res.ok) {
          sendJson(ws, { type: 'error', message: res.error });
          return;
        }
        broadcastRoomState(meta.roomId);
      }
    });

    ws.on('close', () => {
      clients.delete(meta);
      if (roomManager.cancelMatchmaking(meta.clientId)) {
        broadcastQueueStats();
      }
      if (meta.roomId && meta.playerToken) {
        const room = roomManager.setConnected(meta.roomId, meta.playerToken, false);
        if (room) {
          broadcastRoomState(meta.roomId);
        }
      }
    });
  });

  // Periodic timeout check for active timed games
  setInterval(() => {
    const timedOut = roomManager.checkTimeouts(Date.now());
    for (const room of timedOut) {
      broadcastRoomState(room.roomId);
    }
  }, 1000);

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        ws: {
          server,
          path: '/vite-hmr',
        },
        watch: process.env.DISABLE_HMR === 'true' ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT || 3000);
  server.listen(port, '0.0.0.0', () => {
    console.log(`Chess server running at http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
