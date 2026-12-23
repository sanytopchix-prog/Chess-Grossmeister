import { useCallback, useEffect, useRef, useState } from 'react';
import type { PieceSymbol, Square } from 'chess.js';
import type {
  MatchmakingQueueStats,
  OnlineGameState,
  OnlineRoomSummary,
  TimeControlId,
} from '../types/chess';
import { resolveOnlineWsUrl } from '../utils/onlineEndpoint';

const SESSION_KEY = 'gm_online_session_v1';

interface StoredSession {
  roomId: string;
  playerToken: string;
}

function loadSession(): StoredSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (parsed.roomId && parsed.playerToken) {
      return { roomId: parsed.roomId, playerToken: parsed.playerToken };
    }
    return null;
  } catch {
    return null;
  }
}

function saveSession(session: StoredSession | null) {
  try {
    if (!session) sessionStorage.removeItem(SESSION_KEY);
    else sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage errors
  }
}

export function useOnlineChess(params: {
  enabled: boolean;
  playerName: string;
  playerElo: number;
  uid: string | null;
  initialRoomCode?: string | null;
}) {
  const { enabled, playerName, playerElo, uid, initialRoomCode } = params;

  const [connectionState, setConnectionState] = useState<'idle' | 'connecting' | 'connected' | 'reconnecting'>('idle');
  const [openRooms, setOpenRooms] = useState<OnlineRoomSummary[]>([]);
  const [queueStats, setQueueStats] = useState<MatchmakingQueueStats>({
    blitz_5: 0,
    rapid_10: 0,
    unlimited: 0,
    total: 0,
  });
  const [isSearchingMatch, setIsSearchingMatch] = useState(false);
  const [searchTimeControl, setSearchTimeControl] = useState<TimeControlId | null>(null);
  const [matchFoundCount, setMatchFoundCount] = useState(0);
  const [gameState, setGameState] = useState<OnlineGameState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pingMs, setPingMs] = useState<number | null>(null);
  const [serverClockOffsetMs, setServerClockOffsetMs] = useState<number>(0);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const pingTimerRef = useRef<number | null>(null);
  const sessionRef = useRef<StoredSession | null>(loadSession());
  const pendingInitialRoomRef = useRef<string | null>(initialRoomCode || null);
  const playerInfoRef = useRef({ playerName, playerElo, uid });

  playerInfoRef.current = { playerName, playerElo, uid };

  const sendPayload = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }, []);

  useEffect(() => {
    const isFileMode = typeof window !== 'undefined' && window.location.protocol === 'file:';
    if (!enabled || isFileMode) {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (pingTimerRef.current) {
        window.clearInterval(pingTimerRef.current);
        pingTimerRef.current = null;
      }
      setConnectionState('idle');
      setIsSearchingMatch(false);
      setSearchTimeControl(null);
      setPingMs(null);
      return;
    }

    let disposed = false;
    let attempt = 0;

    const connect = () => {
      if (disposed) return;
      setConnectionState(attempt === 0 ? 'connecting' : 'reconnecting');

      const wsUrl =
        typeof window !== 'undefined' ? resolveOnlineWsUrl(window.location) : null;
      if (!wsUrl) {
        setConnectionState('idle');
        return;
      }
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) {
          ws.close();
          return;
        }
        attempt = 0;
        setConnectionState('connected');
        setError(null);

        const info = playerInfoRef.current;
        const inviteCode = pendingInitialRoomRef.current;
        const existingSession = sessionRef.current;

        if (inviteCode) {
          pendingInitialRoomRef.current = null;
          ws.send(
            JSON.stringify({
              type: 'join_room',
              roomId: inviteCode,
              name: info.playerName,
              elo: info.playerElo,
              uid: info.uid,
              playerToken: existingSession?.roomId === inviteCode ? existingSession.playerToken : undefined,
            })
          );
        } else if (existingSession) {
          ws.send(
            JSON.stringify({
              type: 'join_room',
              roomId: existingSession.roomId,
              name: info.playerName,
              elo: info.playerElo,
              uid: info.uid,
              playerToken: existingSession.playerToken,
            })
          );
        } else {
          ws.send(JSON.stringify({ type: 'list_rooms' }));
        }

        // Measure initial RTT immediately on connect for accurate clock sync
        ws.send(JSON.stringify({ type: 'ping', clientSentAtMs: Date.now() }));

        if (pingTimerRef.current) window.clearInterval(pingTimerRef.current);
        pingTimerRef.current = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping', clientSentAtMs: Date.now() }));
          }
        }, 8000);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as Record<string, unknown>;
          if (msg.type === 'pong') {
            const now = Date.now();
            const sentAt = typeof msg.clientSentAtMs === 'number' ? msg.clientSentAtMs : null;
            const serverNow = typeof msg.serverNowMs === 'number' ? msg.serverNowMs : null;
            if (sentAt !== null && now >= sentAt) {
              const rtt = now - sentAt;
              setPingMs(rtt);
              if (serverNow !== null) {
                setServerClockOffsetMs(serverNow - (sentAt + rtt / 2));
              }
            }
            return;
          }
          if (msg.type === 'lobby') {
            setOpenRooms((msg.rooms as OnlineRoomSummary[]) || []);
          } else if (msg.type === 'queue_stats') {
            if (msg.stats) {
              setQueueStats(msg.stats as MatchmakingQueueStats);
            }
          } else if (msg.type === 'matchmaking_status') {
            const searching = Boolean(msg.searching);
            setIsSearchingMatch(searching);
            setSearchTimeControl(searching ? ((msg.timeControl as TimeControlId) || null) : null);
            if (msg.stats) {
              setQueueStats(msg.stats as MatchmakingQueueStats);
            }
          } else if (msg.type === 'joined_room') {
            const roomId = String(msg.roomId);
            const playerToken = String(msg.playerToken);
            const nextSession = { roomId, playerToken };
            sessionRef.current = nextSession;
            saveSession(nextSession);
            setIsSearchingMatch(false);
            setSearchTimeControl(null);
            if (msg.viaMatchmaking) {
              setMatchFoundCount((c) => c + 1);
            }
            setGameState(msg.state as OnlineGameState);
            setError(null);
          } else if (msg.type === 'room_state') {
            setGameState(msg.state as OnlineGameState);
          } else if (msg.type === 'left_room') {
            sessionRef.current = null;
            saveSession(null);
            setIsSearchingMatch(false);
            setSearchTimeControl(null);
            setGameState(null);
          } else if (msg.type === 'error') {
            const message = String(msg.message || 'Ошибка соединения');
            // Clear stale stored session if room no longer exists
            if (message.includes('не найдена') && sessionRef.current) {
              sessionRef.current = null;
              saveSession(null);
              setGameState(null);
            } else {
              setError(message);
            }
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (pingTimerRef.current) {
          window.clearInterval(pingTimerRef.current);
          pingTimerRef.current = null;
        }
        setIsSearchingMatch(false);
        setSearchTimeControl(null);
        setPingMs(null);
        if (disposed) return;
        attempt += 1;
        setConnectionState('reconnecting');
        const base = Math.min(4000, 400 * Math.pow(1.6, attempt - 1));
        const jitter = Math.floor(Math.random() * 250);
        reconnectTimerRef.current = window.setTimeout(connect, base + jitter);
      };
    };

    connect();

    return () => {
      disposed = true;
      if (reconnectTimerRef.current) {
        window.clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (pingTimerRef.current) {
        window.clearInterval(pingTimerRef.current);
        pingTimerRef.current = null;
      }
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [enabled]);

  const findMatch = useCallback(
    (tc: TimeControlId) => {
      setError(null);
      setIsSearchingMatch(true);
      setSearchTimeControl(tc);
      sendPayload({
        type: 'find_match',
        name: playerInfoRef.current.playerName,
        elo: playerInfoRef.current.playerElo,
        uid: playerInfoRef.current.uid,
        timeControl: tc,
      });
    },
    [sendPayload]
  );

  const cancelMatch = useCallback(() => {
    setIsSearchingMatch(false);
    setSearchTimeControl(null);
    sendPayload({ type: 'cancel_match' });
  }, [sendPayload]);

  const createRoom = useCallback(
    (opts: { colorChoice: 'w' | 'b' | 'random'; timeControl: TimeControlId; isPublic: boolean }) => {
      setError(null);
      setIsSearchingMatch(false);
      setSearchTimeControl(null);
      sendPayload({
        type: 'create_room',
        name: playerInfoRef.current.playerName,
        elo: playerInfoRef.current.playerElo,
        uid: playerInfoRef.current.uid,
        colorChoice: opts.colorChoice,
        timeControl: opts.timeControl,
        isPublic: opts.isPublic,
      });
    },
    [sendPayload]
  );

  const joinRoom = useCallback(
    (roomId: string) => {
      const cleaned = roomId.trim().toUpperCase();
      if (!cleaned) {
        setError('Введите код комнаты.');
        return;
      }
      setError(null);
      setIsSearchingMatch(false);
      setSearchTimeControl(null);
      sendPayload({
        type: 'join_room',
        roomId: cleaned,
        name: playerInfoRef.current.playerName,
        elo: playerInfoRef.current.playerElo,
        uid: playerInfoRef.current.uid,
      });
    },
    [sendPayload]
  );

  const leaveRoom = useCallback(() => {
    sessionRef.current = null;
    saveSession(null);
    setIsSearchingMatch(false);
    setSearchTimeControl(null);
    setGameState(null);
    setError(null);
    sendPayload({ type: 'leave_room' });
  }, [sendPayload]);

  const sendMove = useCallback(
    (from: Square, to: Square, promotion?: PieceSymbol) => {
      return sendPayload({
        type: 'move',
        from,
        to,
        promotion,
      });
    },
    [sendPayload]
  );

  const resign = useCallback(() => {
    sendPayload({ type: 'resign' });
  }, [sendPayload]);

  const offerDraw = useCallback(() => {
    sendPayload({ type: 'offer_draw' });
  }, [sendPayload]);

  const respondDraw = useCallback(
    (accept: boolean) => {
      sendPayload({ type: 'respond_draw', accept });
    },
    [sendPayload]
  );

  const requestRematch = useCallback(() => {
    sendPayload({ type: 'rematch' });
  }, [sendPayload]);

  const sendChat = useCallback(
    (text: string) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      sendPayload({ type: 'chat', text: cleaned });
    },
    [sendPayload]
  );

  const refreshLobby = useCallback(() => {
    sendPayload({ type: 'list_rooms' });
  }, [sendPayload]);

  return {
    connectionState,
    openRooms,
    queueStats,
    isSearchingMatch,
    searchTimeControl,
    matchFoundCount,
    gameState,
    pingMs,
    serverClockOffsetMs,
    error,
    clearError: () => setError(null),
    findMatch,
    cancelMatch,
    createRoom,
    joinRoom,
    leaveRoom,
    sendMove,
    resign,
    offerDraw,
    respondDraw,
    requestRematch,
    sendChat,
    refreshLobby,
  };
}
