import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, Color, PieceSymbol, Square } from 'chess.js';
import {
  Bot,
  Flag,
  Globe,
  GraduationCap,
  Lightbulb,
  Palette,
  RotateCcw,
  RotateCw,
  Swords,
  Users,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { BOTS, TEACHERS } from '../data/opponents';
import { analyzeCoachHint, selectBotMove } from '../engine/chessAI';
import { useOnlineChess } from '../hooks/useOnlineChess';
import type {
  BotProfile,
  CoachHint,
  ExtendedBoardTheme,
  GameVariant,
  PieceStyle,
  TeacherProfile,
  TimeControlId,
} from '../types/chess';
import {
  createVariantStartingFen,
  GAME_VARIANTS,
  getVariantInfo,
} from '../utils/chessVariants';
import { getBoardThemeDef } from '../utils/customization';
import {
  INITIAL_LOCAL_CHEAT_STATE,
  isLocalCheatsAllowed,
  promotePlayerPawnToQueen,
  removeStrongestEnemyPiece,
  spawnExtraQueen,
  type LocalCheatState,
} from '../utils/localCheats';
import {
  MOVE_CLASSIFICATION_META,
  evaluatePlayedMove,
  type BoardMoveAnnotation,
} from '../utils/moveEvaluation';
import type { OutcomeKind } from '../utils/outcomeEffects';
import { playChessSound } from '../utils/sound';
import { getTimeControlConfig, TIME_CONTROLS } from '../utils/timeControls';
import { ChessBoardView } from './ChessBoardView';
import { CustomizationPanel } from './CustomizationPanel';
import { GameOutcomeOverlay } from './GameOutcomeOverlay';
import { LocalCheatsPanel } from './LocalCheatsPanel';
import { OnlineLobbyControls } from './OnlineArenaPanel';
import { OnlineMatchSidebar } from './OnlineMatchSidebar';

interface Props {
  playerName: string;
  playerElo: number;
  uid: string | null;
  boardTheme: ExtendedBoardTheme;
  pieceStyle: PieceStyle;
  soundEnabled: boolean;
  initialOpponentId?: string | null;
  initialRoomCode?: string | null;
  onChangeBoardTheme: (theme: ExtendedBoardTheme) => void;
  onChangePieceStyle: (style: PieceStyle) => void;
  onToggleSound: () => void;
  onMatchFinished: (params: {
    opponentId: string;
    opponentName: string;
    opponentElo: number;
    mode: 'bot' | 'teacher' | 'online';
    result: 'win' | 'loss' | 'draw';
    playerColor: 'w' | 'b';
    movesCount: number;
    pgn: string;
  }) => number; // returns eloDelta
}

function formatClock(seconds: number | null): string {
  if (seconds === null) return '∞';
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const PlayArenaView: React.FC<Props> = ({
  playerName,
  playerElo,
  uid,
  boardTheme,
  pieceStyle,
  soundEnabled,
  initialOpponentId,
  initialRoomCode,
  onChangeBoardTheme,
  onChangePieceStyle,
  onToggleSound,
  onMatchFinished,
}) => {
  const allOpponents: (BotProfile | TeacherProfile)[] = useMemo(() => [...BOTS, ...TEACHERS], []);

  const [playMode, setPlayMode] = useState<'bot' | 'teacher' | 'online' | 'local'>(() => {
    if (initialRoomCode) return 'online';
    if (initialOpponentId && TEACHERS.some((t) => t.id === initialOpponentId)) return 'teacher';
    return 'bot';
  });
  const [selectedOpponentId, setSelectedOpponentId] = useState<string>(() => {
    if (initialOpponentId && allOpponents.some((o) => o.id === initialOpponentId)) return initialOpponentId;
    return BOTS.find((b) => b.id === 'bot_astra')?.id || BOTS[0].id;
  });
  const [colorChoice, setColorChoice] = useState<'w' | 'b' | 'random'>('w');
  const [timeControl, setTimeControl] = useState<TimeControlId>('rapid_10');
  const [gameVariant, setGameVariant] = useState<GameVariant>('classic');
  const [customizationOpen, setCustomizationOpen] = useState(false);
  const [checksGiven, setChecksGiven] = useState<{ w: number; b: number }>({ w: 0, b: 0 });
  const checksGivenRef = useRef<{ w: number; b: number }>({ w: 0, b: 0 });

  // Local / Bot / Teacher active game state
  const [fen, setFen] = useState<string>(() => new Chess().fen());
  const [playerColor, setPlayerColor] = useState<Color>('w');
  const [orientation, setOrientation] = useState<Color>('w');
  const [moveList, setMoveList] = useState<string[]>([]);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [moveAnnotation, setMoveAnnotation] = useState<BoardMoveAnnotation | null>(null);
  const [isBotThinking, setIsBotThinking] = useState(false);
  const [coachHint, setCoachHint] = useState<CoachHint | null>(null);
  const [gameOverInfo, setGameOverInfo] = useState<{
    kind: OutcomeKind;
    title: string;
    subtitle: string;
    scoreLabel?: string;
    eloDelta: number | null;
    winnerColor: Color | null;
    isCheckmate: boolean;
  } | null>(null);
  const [outcomeCardHidden, setOutcomeCardHidden] = useState(false);

  const [whiteTime, setWhiteTime] = useState<number | null>(600);
  const [blackTime, setBlackTime] = useState<number | null>(600);

  // Local APK-only cheats (never active online, never affects ELO/cloud)
  const [cheatsOpen, setCheatsOpen] = useState(false);
  const [cheatState, setCheatState] = useState<LocalCheatState>(INITIAL_LOCAL_CHEAT_STATE);
  const [cheatUsedInMatch, setCheatUsedInMatch] = useState(false);
  const [cheatNotice, setCheatNotice] = useState<string | null>(null);
  const cheatUsedRef = useRef<boolean>(false);

  const cheatsAllowed =
    typeof window !== 'undefined' && isLocalCheatsAllowed(window.location, playMode);

  const chessRef = useRef<Chess>(new Chess());
  const matchReportedRef = useRef<boolean>(false);
  const botTimerRef = useRef<number | null>(null);

  // Online multiplayer hook
  const online = useOnlineChess({
    enabled: playMode === 'online',
    playerName,
    playerElo,
    uid,
    initialRoomCode,
  });

  const [onlineOrientation, setOnlineOrientation] = useState<Color>('w');
  const [onlineTickNow, setOnlineTickNow] = useState<number>(() => Date.now());
  const onlineSyncAtRef = useRef<number>(Date.now());
  const onlinePrevHistoryLenRef = useRef<number>(0);
  const onlinePrevFenRef = useRef<string | null>(null);
  const onlineReportedGameRef = useRef<string | null>(null);
  const evalTokenRef = useRef<number>(0);
  const [onlineMoveAnnotation, setOnlineMoveAnnotation] = useState<BoardMoveAnnotation | null>(null);
  const [onlineEloDelta, setOnlineEloDelta] = useState<number | null>(null);

  const scheduleMoveAnnotation = useCallback(
    (
      beforeFen: string,
      move: { from: string; to: string; promotion?: PieceSymbol },
      ply: number,
      target: 'local' | 'online'
    ) => {
      const token = ++evalTokenRef.current;
      window.setTimeout(() => {
        if (evalTokenRef.current !== token) return;
        const ann = evaluatePlayedMove(beforeFen, move, ply);
        if (!ann || evalTokenRef.current !== token) return;
        if (target === 'online') {
          setOnlineMoveAnnotation(ann);
        } else {
          setMoveAnnotation(ann);
        }
        if (ann.classification === 'brilliant') {
          playChessSound('brilliant', soundEnabled);
        } else if (ann.classification === 'great' && ann.fx !== 'check') {
          playChessSound('great', soundEnabled);
        } else if (ann.classification === 'blunder') {
          playChessSound('blunder', soundEnabled);
        }
      }, 0);
    },
    [soundEnabled]
  );

  const currentOpponent = useMemo(
    () => allOpponents.find((o) => o.id === selectedOpponentId) || BOTS[0],
    [allOpponents, selectedOpponentId]
  );

  useEffect(() => {
    if (initialOpponentId) {
      const isTeacher = TEACHERS.some((t) => t.id === initialOpponentId);
      setPlayMode(isTeacher ? 'teacher' : 'bot');
      setSelectedOpponentId(initialOpponentId);
    }
  }, [initialOpponentId]);

  useEffect(() => {
    if (initialRoomCode) {
      setPlayMode('online');
    }
  }, [initialRoomCode]);

  // Sync orientation, sounds, and end-of-game reporting for online games
  useEffect(() => {
    const gs = online.gameState;
    if (!gs) {
      onlinePrevHistoryLenRef.current = 0;
      onlinePrevFenRef.current = null;
      setOnlineMoveAnnotation(null);
      setOnlineEloDelta(null);
      return;
    }

    onlineSyncAtRef.current = Date.now();
    setOnlineTickNow(Date.now());
    setOnlineOrientation(gs.yourColor);

    if (gs.history.length === 0) {
      setOnlineMoveAnnotation(null);
    } else if (gs.history.length > onlinePrevHistoryLenRef.current) {
      const lastSan = gs.history[gs.history.length - 1] || '';
      if (lastSan.includes('#') || lastSan.includes('+')) playChessSound('check', soundEnabled);
      else if (lastSan.includes('=')) playChessSound('promote', soundEnabled);
      else if (lastSan.startsWith('O-O')) playChessSound('castle', soundEnabled);
      else if (lastSan.includes('x')) playChessSound('capture', soundEnabled);
      else playChessSound('move', soundEnabled);

      if (onlinePrevFenRef.current && gs.lastMove) {
        scheduleMoveAnnotation(onlinePrevFenRef.current, gs.lastMove, gs.history.length, 'online');
      }
    }
    onlinePrevHistoryLenRef.current = gs.history.length;
    onlinePrevFenRef.current = gs.fen;

    if (gs.status === 'finished' && gs.result) {
      const reportKey = `${gs.roomId}_${gs.gameNumber}`;
      if (onlineReportedGameRef.current !== reportKey) {
        onlineReportedGameRef.current = reportKey;
        const myResult: 'win' | 'loss' | 'draw' =
          gs.result.winner === 'draw'
            ? 'draw'
            : gs.result.winner === gs.yourColor
              ? 'win'
              : 'loss';

        if (myResult === 'win') playChessSound('win', soundEnabled);
        else if (myResult === 'loss') playChessSound('lose', soundEnabled);
        else playChessSound('draw', soundEnabled);

        const opp = gs.yourColor === 'w' ? gs.black : gs.white;
        const delta = onMatchFinished({
          opponentId: opp?.uid || `online_${opp?.name || 'guest'}`,
          opponentName: opp?.name || 'Соперник по сети',
          opponentElo: opp?.elo || 1100,
          mode: 'online',
          result: myResult,
          playerColor: gs.yourColor,
          movesCount: gs.history.length,
          pgn: gs.pgn,
        });
        setOnlineEloDelta(delta);
      }
    } else if (gs.status === 'playing') {
      setOnlineEloDelta(null);
    }
  }, [online.gameState, onMatchFinished, scheduleMoveAnnotation, soundEnabled]);

  // Tactile sound cue when automatic matchmaking finds an opponent
  useEffect(() => {
    if (online.matchFoundCount > 0) {
      playChessSound('move', soundEnabled);
    }
  }, [online.matchFoundCount, soundEnabled]);

  // Smooth online clock display tick
  useEffect(() => {
    const gs = online.gameState;
    if (playMode !== 'online' || !gs || gs.status !== 'playing' || gs.history.length === 0) return;
    const timer = window.setInterval(() => {
      setOnlineTickNow(Date.now());
    }, 250);
    return () => window.clearInterval(timer);
  }, [playMode, online.gameState]);

  const startNewGame = useCallback(
    (
      overrideOppId?: string,
      overrideMode?: 'bot' | 'teacher' | 'local',
      overrideVariant?: GameVariant,
      overrideTimeControl?: TimeControlId
    ) => {
      if (botTimerRef.current) {
        window.clearTimeout(botTimerRef.current);
        botTimerRef.current = null;
      }
      const modeToUse = overrideMode ?? (playMode === 'online' ? 'bot' : playMode);
      const variantToUse = overrideVariant ?? gameVariant;
      const tcToUse = overrideTimeControl ?? timeControl;
      const chosenColor: Color =
        colorChoice === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : colorChoice;

      const startFen = createVariantStartingFen(variantToUse, chosenColor);
      const fresh = new Chess(startFen);
      chessRef.current = fresh;
      matchReportedRef.current = false;

      const tcSeconds = getTimeControlConfig(tcToUse).seconds;
      setWhiteTime(tcSeconds);
      setBlackTime(tcSeconds);
      setFen(fresh.fen());
      setPlayerColor(chosenColor);
      setOrientation(modeToUse === 'local' ? 'w' : chosenColor);
      setMoveList([]);
      setLastMove(null);
      setMoveAnnotation(null);
      evalTokenRef.current += 1;
      setCoachHint(null);
      setGameOverInfo(null);
      setOutcomeCardHidden(false);
      setIsBotThinking(false);
      checksGivenRef.current = { w: 0, b: 0 };
      setChecksGiven({ w: 0, b: 0 });
      cheatUsedRef.current = false;
      setCheatUsedInMatch(false);
      setCheatNotice(null);

      if (overrideOppId) setSelectedOpponentId(overrideOppId);
      if (overrideVariant) setGameVariant(overrideVariant);
      if (overrideTimeControl) setTimeControl(overrideTimeControl);
    },
    [colorChoice, gameVariant, playMode, timeControl]
  );

  const finalizeGame = useCallback(
    (
      result: 'win' | 'loss' | 'draw',
      title: string,
      subtitle: string,
      opts?: { scoreLabel?: string; winnerColor?: Color | null; isCheckmate?: boolean }
    ) => {
      if (matchReportedRef.current) return;
      matchReportedRef.current = true;
      setIsBotThinking(false);
      setOutcomeCardHidden(false);

      if (result === 'win') playChessSound('win', soundEnabled);
      else if (result === 'loss') playChessSound('lose', soundEnabled);
      else playChessSound('draw', soundEnabled);

      let eloDelta: number | null = null;
      const isSandboxCheatMatch = cheatUsedRef.current;
      const isRatedVariant = gameVariant === 'classic';
      if (!isSandboxCheatMatch && isRatedVariant && (playMode === 'bot' || playMode === 'teacher')) {
        eloDelta = onMatchFinished({
          opponentId: currentOpponent.id,
          opponentName: currentOpponent.name,
          opponentElo: currentOpponent.elo,
          mode: playMode,
          result,
          playerColor,
          movesCount: chessRef.current.history().length,
          pgn: chessRef.current.pgn(),
        });
      }
      const displaySubtitle =
        isSandboxCheatMatch && !subtitle.includes('песочница')
          ? `${subtitle} · песочница (без ELO)`
          : !isRatedVariant && !subtitle.includes('без ELO')
            ? `${subtitle} · ${getVariantInfo(gameVariant).shortLabel} (без ELO)`
            : subtitle;
      setGameOverInfo({
        kind: result,
        title,
        subtitle: displaySubtitle,
        scoreLabel: opts?.scoreLabel,
        eloDelta,
        winnerColor: opts?.winnerColor ?? null,
        isCheckmate: Boolean(opts?.isCheckmate),
      });
    },
    [currentOpponent, gameVariant, onMatchFinished, playMode, playerColor, soundEnabled]
  );

  const checkEndOfGame = useCallback(() => {
    const c = chessRef.current;

    // Three-Check variant win condition
    if (gameVariant === 'three_check') {
      const counts = checksGivenRef.current;
      if (counts.w >= 3 || counts.b >= 3) {
        const winnerColor: Color = counts.w >= 3 ? 'w' : 'b';
        if (playMode === 'local') {
          finalizeGame(
            'win',
            winnerColor === 'w' ? 'Победа белых!' : 'Победа чёрных!',
            'Три шаха сопернику',
            { scoreLabel: winnerColor === 'w' ? '1 — 0' : '0 — 1', winnerColor, isCheckmate: false }
          );
        } else {
          const playerWon = winnerColor === playerColor;
          finalizeGame(
            playerWon ? 'win' : 'loss',
            playerWon ? 'Победа!' : 'Поражение',
            playerWon ? 'Вы объявили 3 шаха!' : `${currentOpponent.name} объявил 3 шаха`,
            { scoreLabel: winnerColor === 'w' ? '1 — 0' : '0 — 1', winnerColor, isCheckmate: false }
          );
        }
        return true;
      }
    }

    if (!c.isGameOver()) return false;

    if (c.isCheckmate()) {
      const winnerColor: Color = c.turn() === 'w' ? 'b' : 'w';
      if (playMode === 'local') {
        finalizeGame(
          'win',
          winnerColor === 'w' ? 'Победа белых!' : 'Победа чёрных!',
          'Мат на доске',
          {
            scoreLabel: winnerColor === 'w' ? '1 — 0 · Победа' : '0 — 1 · Победа',
            winnerColor,
            isCheckmate: true,
          }
        );
      } else {
        const playerWon = winnerColor === playerColor;
        finalizeGame(
          playerWon ? 'win' : 'loss',
          playerWon ? 'Победа!' : 'Поражение',
          playerWon
            ? `Мат сопернику ${currentOpponent.name}`
            : `${currentOpponent.name} поставил мат`,
          {
            scoreLabel: winnerColor === 'w' ? '1 — 0' : '0 — 1',
            winnerColor,
            isCheckmate: true,
          }
        );
      }
      return true;
    }

    let drawReason = 'Ничья по правилам ФИДЕ';
    if (c.isStalemate()) drawReason = 'Пат';
    else if (c.isThreefoldRepetition()) drawReason = 'Троекратное повторение';
    else if (c.isInsufficientMaterial()) drawReason = 'Недостаточно фигур';

    finalizeGame('draw', 'Ничья', drawReason, { winnerColor: null, isCheckmate: false });
    return true;
  }, [currentOpponent.name, finalizeGame, gameVariant, playMode, playerColor]);

  // Close local cheats immediately if switching to online mode
  useEffect(() => {
    if (!cheatsAllowed && cheatsOpen) {
      setCheatsOpen(false);
    }
  }, [cheatsAllowed, cheatsOpen]);

  // Trigger bot move when it's AI's turn
  useEffect(() => {
    if (playMode === 'local' || playMode === 'online' || gameOverInfo) return;
    if (cheatsAllowed && cheatState.freezeBot) {
      setIsBotThinking(false);
      return;
    }
    const c = chessRef.current;
    if (c.isGameOver()) return;
    if (c.turn() === playerColor) return;

    setIsBotThinking(true);
    const delay = 480 + Math.floor(Math.random() * 350);

    botTimerRef.current = window.setTimeout(() => {
      const activeChess = chessRef.current;
      if (activeChess.isGameOver() || activeChess.turn() === playerColor) {
        setIsBotThinking(false);
        return;
      }

      const botDepth = cheatsAllowed && cheatState.weakBot ? 1 : currentOpponent.depth;
      const botMistake =
        cheatsAllowed && cheatState.weakBot ? 0.95 : currentOpponent.mistakeChance;

      const aiMove = selectBotMove(activeChess.fen(), botDepth, botMistake);

      if (aiMove) {
        const beforeFen = activeChess.fen();
        const moverColor = activeChess.turn();
        const appliedBotMove = activeChess.move(aiMove);

        // Award Fischer increment after AI move
        const inc = getTimeControlConfig(timeControl).incrementSeconds;
        if (inc > 0) {
          if (moverColor === 'w') setWhiteTime((prev) => (prev === null ? null : prev + inc));
          else setBlackTime((prev) => (prev === null ? null : prev + inc));
        }

        if (activeChess.inCheck()) {
          checksGivenRef.current = {
            ...checksGivenRef.current,
            [moverColor]: checksGivenRef.current[moverColor] + 1,
          };
          setChecksGiven(checksGivenRef.current);
        }

        const nextHistory = activeChess.history();
        setFen(activeChess.fen());
        setMoveList(nextHistory);
        setLastMove({ from: aiMove.from, to: aiMove.to });
        setCoachHint(null);

        if (activeChess.inCheck()) playChessSound('check', soundEnabled);
        else if (appliedBotMove.promotion) playChessSound('promote', soundEnabled);
        else if (appliedBotMove.flags.includes('k') || appliedBotMove.flags.includes('q')) playChessSound('castle', soundEnabled);
        else if (aiMove.captured) playChessSound('capture', soundEnabled);
        else playChessSound('move', soundEnabled);

        if (gameVariant === 'classic') {
          scheduleMoveAnnotation(
            beforeFen,
            { from: aiMove.from, to: aiMove.to, promotion: appliedBotMove.promotion },
            nextHistory.length,
            'local'
          );
        } else {
          setMoveAnnotation(null);
        }

        checkEndOfGame();
      }
      setIsBotThinking(false);
    }, delay);

    return () => {
      if (botTimerRef.current) {
        window.clearTimeout(botTimerRef.current);
        botTimerRef.current = null;
      }
    };
  }, [
    fen,
    playMode,
    playerColor,
    currentOpponent,
    gameOverInfo,
    soundEnabled,
    checkEndOfGame,
    cheatsAllowed,
    cheatState.freezeBot,
    cheatState.weakBot,
    gameVariant,
    scheduleMoveAnnotation,
    timeControl,
  ]);

  // Local / AI chess clock tick
  useEffect(() => {
    if (playMode === 'online' || gameOverInfo || moveList.length === 0) return;
    const activeTurn = chessRef.current.turn();
    if (activeTurn === 'w' && whiteTime === null) return;
    if (activeTurn === 'b' && blackTime === null) return;
    if (cheatsAllowed && cheatState.freezePlayerClock && activeTurn === playerColor) return;

    const timer = window.setInterval(() => {
      if (activeTurn === 'w') {
        setWhiteTime((prev) => {
          if (prev === null) return null;
          if (prev <= 1) {
            const playerLost = playMode !== 'local' && playerColor === 'w';
            finalizeGame(
              playMode === 'local' ? 'win' : playerLost ? 'loss' : 'win',
              playMode === 'local' ? 'Победа чёрных' : playerLost ? 'Поражение' : 'Победа!',
              'По времени (флаг упал у белых)',
              { scoreLabel: '0 — 1', winnerColor: 'b', isCheckmate: false }
            );
            return 0;
          }
          return prev - 1;
        });
      } else {
        setBlackTime((prev) => {
          if (prev === null) return null;
          if (prev <= 1) {
            const playerLost = playMode !== 'local' && playerColor === 'b';
            finalizeGame(
              playMode === 'local' ? 'win' : playerLost ? 'loss' : 'win',
              playMode === 'local' ? 'Победа белых' : playerLost ? 'Поражение' : 'Победа!',
              'По времени (флаг упал у чёрных)',
              { scoreLabel: '1 — 0', winnerColor: 'w', isCheckmate: false }
            );
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);

    return () => window.clearInterval(timer);
  }, [
    fen,
    gameOverInfo,
    moveList.length,
    whiteTime,
    blackTime,
    playMode,
    playerColor,
    finalizeGame,
    cheatsAllowed,
    cheatState.freezePlayerClock,
  ]);

  const handlePlayerMove = (from: Square, to: Square, promotion?: PieceSymbol): boolean => {
    if (playMode === 'online') {
      const gs = online.gameState;
      if (!gs || gs.status !== 'playing' || gs.turn !== gs.yourColor) return false;
      return online.sendMove(from, to, promotion);
    }

    if (gameOverInfo || isBotThinking) return false;
    const c = chessRef.current;
    if (playMode !== 'local' && c.turn() !== playerColor) return false;

    try {
      const beforeFen = c.fen();
      const moverColor = c.turn();
      const move = c.move({ from, to, promotion: promotion || 'q' });
      if (!move) return false;

      // Award Fischer increment after player move
      const inc = getTimeControlConfig(timeControl).incrementSeconds;
      if (inc > 0) {
        if (moverColor === 'w') setWhiteTime((prev) => (prev === null ? null : prev + inc));
        else setBlackTime((prev) => (prev === null ? null : prev + inc));
      }

      if (c.inCheck()) {
        checksGivenRef.current = {
          ...checksGivenRef.current,
          [moverColor]: checksGivenRef.current[moverColor] + 1,
        };
        setChecksGiven(checksGivenRef.current);
      }

      const nextHistory = c.history();
      setFen(c.fen());
      setMoveList(nextHistory);
      setLastMove({ from: move.from, to: move.to });
      setCoachHint(null);

      if (c.inCheck()) playChessSound('check', soundEnabled);
      else if (move.promotion) playChessSound('promote', soundEnabled);
      else if (move.flags.includes('k') || move.flags.includes('q')) playChessSound('castle', soundEnabled);
      else if (move.captured) playChessSound('capture', soundEnabled);
      else playChessSound('move', soundEnabled);

      if (gameVariant === 'classic') {
        scheduleMoveAnnotation(
          beforeFen,
          { from: move.from, to: move.to, promotion: move.promotion },
          nextHistory.length,
          'local'
        );
      } else {
        setMoveAnnotation(null);
      }

      checkEndOfGame();
      return true;
    } catch {
      return false;
    }
  };

  const handleRequestHint = () => {
    if (gameOverInfo || isBotThinking || playMode === 'online') return;
    const hint = analyzeCoachHint(chessRef.current.fen());
    setCoachHint(hint);
  };

  const handleUndo = () => {
    if (playMode === 'online' || gameOverInfo || isBotThinking || moveList.length === 0) return;
    const c = chessRef.current;
    if (playMode === 'local') {
      c.undo();
    } else {
      if (c.turn() === playerColor && c.history().length >= 2) {
        c.undo();
        c.undo();
      } else if (c.turn() !== playerColor && c.history().length >= 1) {
        c.undo();
      }
    }
    setFen(c.fen());
    setMoveList(c.history());
    setLastMove(null);
    setMoveAnnotation(null);
    evalTokenRef.current += 1;
    setCoachHint(null);
  };

  const handleResign = () => {
    if (playMode === 'online') {
      online.resign();
      return;
    }
    if (gameOverInfo || moveList.length === 0) return;
    if (playMode === 'local') {
      const turn = chessRef.current.turn();
      const winnerColor: Color = turn === 'w' ? 'b' : 'w';
      finalizeGame(
        'win',
        turn === 'w' ? 'Победа чёрных' : 'Победа белых',
        turn === 'w' ? 'Белые сдались' : 'Чёрные сдались',
        { scoreLabel: winnerColor === 'w' ? '1 — 0' : '0 — 1', winnerColor, isCheckmate: false }
      );
    } else {
      const winnerColor: Color = playerColor === 'w' ? 'b' : 'w';
      finalizeGame('loss', 'Поражение', 'Вы сдались', {
        scoreLabel: winnerColor === 'w' ? '1 — 0' : '0 — 1',
        winnerColor,
        isCheckmate: false,
      });
    }
  };

  // --- Local APK-only cheat handlers (strictly blocked online & from ELO sync) ---
  const markCheatUsed = (message: string) => {
    cheatUsedRef.current = true;
    setCheatUsedInMatch(true);
    setCheatNotice(message);
  };

  const handleCheatAutoMove = () => {
    if (!cheatsAllowed || gameOverInfo) return;
    const c = chessRef.current;
    if (c.isGameOver()) return;
    const best = selectBotMove(c.fen(), 3, 0);
    if (!best) {
      setCheatNotice('Нет доступных ходов.');
      return;
    }
    const move = c.move(best);
    if (!move) return;
    markCheatUsed(`Автоход: ${move.san}`);
    setFen(c.fen());
    setMoveList((prev) => [...prev, move.san]);
    setLastMove({ from: move.from, to: move.to });
    setCoachHint(null);
    if (c.inCheck()) playChessSound('check', soundEnabled);
    else if (move.captured) playChessSound('capture', soundEnabled);
    else playChessSound('move', soundEnabled);
    checkEndOfGame();
  };

  const handleCheatAddTime = () => {
    if (!cheatsAllowed || gameOverInfo) return;
    const targetColor = playMode === 'local' ? chessRef.current.turn() : playerColor;
    if (targetColor === 'w') {
      setWhiteTime((prev) => (prev === null ? 300 : prev + 300));
    } else {
      setBlackTime((prev) => (prev === null ? 300 : prev + 300));
    }
    markCheatUsed('Добавлено +5 минут.');
  };

  const handleCheatRemoveEnemyPiece = () => {
    if (!cheatsAllowed || gameOverInfo) return;
    const targetColor = playMode === 'local' ? chessRef.current.turn() : playerColor;
    const res = removeStrongestEnemyPiece(chessRef.current.fen(), targetColor);
    if (!res) {
      setCheatNotice('Не удалось убрать фигуру без нарушения позиции.');
      return;
    }
    chessRef.current.load(res.fen);
    setFen(res.fen);
    setLastMove(null);
    setCoachHint(null);
    setMoveList((prev) => [...prev, `[чит: -${res.square}]`]);
    playChessSound('capture', soundEnabled);
    markCheatUsed(`Убрана фигура соперника с ${res.square}.`);
    checkEndOfGame();
  };

  const handleCheatPromotePawn = () => {
    if (!cheatsAllowed || gameOverInfo) return;
    const targetColor = playMode === 'local' ? chessRef.current.turn() : playerColor;
    const res = promotePlayerPawnToQueen(chessRef.current.fen(), targetColor);
    if (!res) {
      setCheatNotice('Нет пешки для превращения в ферзя.');
      return;
    }
    chessRef.current.load(res.fen);
    setFen(res.fen);
    setLastMove(null);
    setCoachHint(null);
    setMoveList((prev) => [...prev, `[чит: Q@${res.square}]`]);
    playChessSound('move', soundEnabled);
    markCheatUsed(`Пешка на ${res.square} превращена в ферзя.`);
    checkEndOfGame();
  };

  const handleCheatSpawnQueen = () => {
    if (!cheatsAllowed || gameOverInfo) return;
    const targetColor = playMode === 'local' ? chessRef.current.turn() : playerColor;
    const res = spawnExtraQueen(chessRef.current.fen(), targetColor);
    if (!res) {
      setCheatNotice('На доске нет подходящей свободной клетки.');
      return;
    }
    chessRef.current.load(res.fen);
    setFen(res.fen);
    setLastMove(null);
    setCoachHint(null);
    setMoveList((prev) => [...prev, `[чит: +Q@${res.square}]`]);
    playChessSound('move', soundEnabled);
    markCheatUsed(`Добавлен ферзь на ${res.square}.`);
    checkEndOfGame();
  };

  const handleCheatForceUndo = () => {
    if (!cheatsAllowed || gameOverInfo) return;
    const undone = chessRef.current.undo();
    if (!undone) {
      setCheatNotice('Нет ходов для отката (после правки фигур история сбрасывается).');
      return;
    }
    setFen(chessRef.current.fen());
    setMoveList(chessRef.current.history());
    setLastMove(null);
    setCoachHint(null);
    markCheatUsed(`Отменён ход ${undone.san}.`);
  };

  const handleCheatInstantOutcome = (kind: 'win' | 'loss' | 'draw') => {
    if (!cheatsAllowed || gameOverInfo) return;
    markCheatUsed('Локальный результат песочницы.');
    if (kind === 'draw') {
      finalizeGame('draw', 'Ничья', 'Локальная песочница (без ELO)', {
        scoreLabel: '½ — ½',
        winnerColor: null,
        isCheckmate: false,
      });
      return;
    }
    const enemyColor: Color = playerColor === 'w' ? 'b' : 'w';
    const winnerColor: Color = kind === 'win' ? playerColor : enemyColor;
    finalizeGame(
      kind,
      kind === 'win' ? 'Победа!' : 'Поражение',
      'Локальная песочница (без ELO)',
      {
        scoreLabel: winnerColor === 'w' ? '1 — 0' : '0 — 1',
        winnerColor,
        isCheckmate: true,
      }
    );
  };

  // Determine active display state (Online vs Local/Bot)
  const isOnlineActive = playMode === 'online';
  const onlineGs = online.gameState;

  const activeFen = isOnlineActive ? (onlineGs?.fen || new Chess().fen()) : fen;
  const activeHistory = isOnlineActive ? (onlineGs?.history || []) : moveList;
  const activeLastMove = isOnlineActive ? (onlineGs?.lastMove || null) : lastMove;
  const activeOrientation: Color = isOnlineActive ? onlineOrientation : orientation;

  const activeTurn = useMemo(() => {
    try {
      return new Chess(activeFen).turn();
    } catch {
      return 'w' as Color;
    }
  }, [activeFen]);

  // Compute online clocks with smooth client-side interpolation between server syncs
  const onlineClocks = useMemo(() => {
    if (!onlineGs) return { w: null as number | null, b: null as number | null };
    const elapsedSec =
      onlineGs.status === 'playing' && onlineGs.history.length > 0
        ? Math.max(0, (onlineTickNow - onlineSyncAtRef.current) / 1000)
        : 0;
    const wSec =
      onlineGs.whiteTimeMs === null
        ? null
        : Math.max(0, onlineGs.whiteTimeMs / 1000 - (onlineGs.turn === 'w' ? elapsedSec : 0));
    const bSec =
      onlineGs.blackTimeMs === null
        ? null
        : Math.max(0, onlineGs.blackTimeMs / 1000 - (onlineGs.turn === 'b' ? elapsedSec : 0));
    return { w: wSec, b: bSec };
  }, [onlineGs, onlineTickNow]);

  // Group moves in pairs for algebraic notation table
  const movePairs = useMemo(() => {
    const pairs: { num: number; w: string; b?: string }[] = [];
    for (let i = 0; i < activeHistory.length; i += 2) {
      pairs.push({
        num: i / 2 + 1,
        w: activeHistory[i],
        b: activeHistory[i + 1],
      });
    }
    return pairs;
  }, [activeHistory]);

  const topIsWhite = activeOrientation === 'b';
  const topClock = isOnlineActive
    ? topIsWhite
      ? onlineClocks.w
      : onlineClocks.b
    : topIsWhite
      ? whiteTime
      : blackTime;
  const bottomClock = isOnlineActive
    ? topIsWhite
      ? onlineClocks.b
      : onlineClocks.w
    : topIsWhite
      ? blackTime
      : whiteTime;

  const activeEnded = isOnlineActive ? onlineGs?.status === 'finished' : Boolean(gameOverInfo);
  const isTopActive = !activeEnded && ((topIsWhite && activeTurn === 'w') || (!topIsWhite && activeTurn === 'b'));
  const isBottomActive = !activeEnded && !isTopActive;

  const onlineTopPlayer = isOnlineActive && onlineGs ? (topIsWhite ? onlineGs.white : onlineGs.black) : null;
  const onlineBottomPlayer = isOnlineActive && onlineGs ? (topIsWhite ? onlineGs.black : onlineGs.white) : null;

  const boardInteractive = isOnlineActive
    ? Boolean(onlineGs && onlineGs.status === 'playing' && onlineGs.turn === onlineGs.yourColor)
    : !gameOverInfo && !isBotThinking;

  const allowedColor: Color | 'both' = isOnlineActive
    ? onlineGs?.yourColor || 'w'
    : playMode === 'local'
      ? 'both'
      : playerColor;

  return (
    <div className="space-y-6">
      {/* Compact Hero / Mode Selector Bar */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-800 bg-[#161F29]">
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-4 relative min-h-[150px] lg:min-h-[190px]">
            <img
              src="/src/assets/images/chess_club_hero_1797607019475.jpg"
              alt="Шахматный стол клуба"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t lg:bg-gradient-to-r from-[#0E141B]/95 via-[#0E141B]/55 to-transparent" />
            <div className="absolute bottom-4 left-5 right-5">
              <p className="text-xs font-medium text-[#D4A853]">Шахматная арена</p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight text-balance">
                Классика и быстрые партии
              </h1>
            </div>
          </div>

          <div className="lg:col-span-8 p-4 sm:p-5 flex flex-col justify-between gap-4">
            {/* Mode Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#0E141B] border border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setPlayMode('bot');
                    setSelectedOpponentId(BOTS.find((b) => b.id === 'bot_astra')?.id || BOTS[0].id);
                  }}
                  className={`min-h-[40px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                    playMode === 'bot' ? 'bg-[#D4A853] text-[#0E141B]' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Bot className="w-4 h-4" />
                  <span>Боты</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPlayMode('teacher');
                    setSelectedOpponentId(TEACHERS[0].id);
                  }}
                  className={`min-h-[40px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                    playMode === 'teacher' ? 'bg-[#D4A853] text-[#0E141B]' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>С учителем</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPlayMode('online')}
                  className={`min-h-[40px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                    playMode === 'online' ? 'bg-[#D4A853] text-[#0E141B]' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Globe className="w-4 h-4" />
                  <span>По сети</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPlayMode('local');
                    startNewGame(undefined, 'local');
                  }}
                  className={`min-h-[40px] flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                    playMode === 'local' ? 'bg-[#D4A853] text-[#0E141B]' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Users className="w-4 h-4" />
                  <span>На одном экране</span>
                </button>
              </div>

              {playMode !== 'online' && (
                <button
                  type="button"
                  onClick={() => startNewGame()}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] text-white text-xs sm:text-sm font-semibold flex items-center gap-2 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Swords className="w-4 h-4" />
                  <span>Начать партию</span>
                </button>
              )}
            </div>

            {/* Online Lobby / Waiting Controls OR Offline Opponent Selector */}
            {playMode === 'online' ? (
              <OnlineLobbyControls
                connectionState={online.connectionState}
                openRooms={online.openRooms}
                queueStats={online.queueStats}
                isSearchingMatch={online.isSearchingMatch}
                searchTimeControl={online.searchTimeControl}
                gameState={online.gameState}
                pingMs={online.pingMs}
                error={online.error}
                colorChoice={colorChoice}
                timeControl={timeControl}
                onChangeColor={setColorChoice}
                onChangeTimeControl={setTimeControl}
                onFindMatch={online.findMatch}
                onCancelMatch={online.cancelMatch}
                onCreateRoom={online.createRoom}
                onJoinRoom={online.joinRoom}
                onLeaveRoom={online.leaveRoom}
                onRefreshLobby={online.refreshLobby}
                onClearError={online.clearError}
              />
            ) : (
              <>
                {playMode !== 'local' && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2 animate-panel-in">
                    {(playMode === 'bot' ? BOTS : TEACHERS).map((opp) => {
                      const active = opp.id === selectedOpponentId;
                      return (
                        <button
                          key={opp.id}
                          type="button"
                          onClick={() => startNewGame(opp.id)}
                          className={`min-h-[54px] p-2 rounded-xl border text-left transition-all duration-150 flex items-center gap-2 cursor-pointer ${
                            active
                              ? 'bg-[#1D2836] border-[#D4A853] shadow-sm'
                              : 'bg-[#0E141B]/70 border-slate-800 hover:border-slate-600'
                          }`}
                        >
                          {opp.imageUrl ? (
                            <img
                              src={opp.imageUrl}
                              alt={opp.name}
                              referrerPolicy="no-referrer"
                              className="w-8 h-8 rounded-lg object-cover shrink-0 border border-slate-700"
                            />
                          ) : (
                            <div
                              style={{ backgroundColor: `${opp.accentHex}22`, color: opp.accentHex }}
                              className="w-8 h-8 rounded-lg flex items-center justify-center font-display text-base font-bold shrink-0 border border-slate-700"
                            >
                              {opp.name[0]}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">{opp.name}</p>
                            <p className="text-[11px] font-mono-tabular text-slate-400">{opp.elo} ELO</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Quick Setup Row: Color, Time Controls, Variants, Appearance */}
                <div className="space-y-2 text-xs text-slate-300">
                  <div className="flex flex-wrap items-center gap-2">
                    {playMode !== 'local' && (
                      <div className="flex items-center gap-1 bg-[#0E141B] rounded-lg p-1 border border-slate-800">
                        {(['w', 'random', 'b'] as const).map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setColorChoice(c)}
                            className={`min-h-[32px] px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                              colorChoice === c ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
                            }`}
                          >
                            {c === 'w' ? 'Белые' : c === 'b' ? 'Чёрные' : 'Случайно'}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-3 sm:inline-flex items-center gap-1 bg-[#0E141B] rounded-lg p-1 border border-slate-800 w-full sm:w-auto">
                      {GAME_VARIANTS.map((v) => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => startNewGame(undefined, undefined, v.id)}
                          title={v.description}
                          className={`min-h-[32px] px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer text-center ${
                            gameVariant === v.id ? 'bg-[#D4A853] text-[#0E141B] font-semibold' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {v.shortLabel}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setCustomizationOpen((o) => !o)}
                      aria-expanded={customizationOpen}
                      className={`min-h-[36px] px-3 py-1 rounded-lg border font-medium flex items-center gap-1.5 transition cursor-pointer ${
                        customizationOpen
                          ? 'bg-[#D4A853]/15 border-[#D4A853] text-[#D4A853]'
                          : 'bg-[#0E141B] border-slate-800 text-slate-200 hover:border-slate-600'
                      }`}
                    >
                      <Palette className="w-3.5 h-3.5" />
                      <span>Оформление</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1 bg-[#0E141B] rounded-lg p-1 border border-slate-800 w-fit max-w-full">
                    {TIME_CONTROLS.map((tc) => (
                      <button
                        key={tc.id}
                        type="button"
                        onClick={() => setTimeControl(tc.id)}
                        className={`min-h-[32px] px-2.5 py-1 rounded-md font-medium font-mono-tabular transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          timeControl === tc.id ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {tc.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Expandable Board & Piece Customization Panel */}
      <CustomizationPanel
        open={customizationOpen}
        boardTheme={boardTheme}
        pieceStyle={pieceStyle}
        onChangeBoardTheme={onChangeBoardTheme}
        onChangePieceStyle={onChangePieceStyle}
        onClose={() => setCustomizationOpen(false)}
      />

      {/* Active Three-Check Variant Banner */}
      {!isOnlineActive && gameVariant === 'three_check' && (
        <div className="max-w-[540px] mx-auto px-4 py-2 rounded-xl bg-[#161F29] border border-[#D4A853]/40 flex items-center justify-between text-xs text-slate-200">
          <span className="font-semibold text-[#D4A853]">Режим «Три шаха»</span>
          <span className="font-mono-tabular">
            Белые: <strong>{checksGiven.w}/3</strong> · Чёрные: <strong>{checksGiven.b}/3</strong>
          </span>
        </div>
      )}

      {/* Main Arena Split: Board Left, Controls + Notation Right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-2.5">
          {/* Top Player Strip */}
          <div className="max-w-[540px] mx-auto flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-[#161F29] border border-slate-800">
            <div className="flex items-center gap-3 min-w-0">
              {isOnlineActive ? (
                <div className="w-9 h-9 rounded-lg bg-slate-800 border border-slate-700 flex items-center justify-center font-display text-lg font-bold text-slate-200 shrink-0">
                  {onlineTopPlayer ? onlineTopPlayer.name[0]?.toUpperCase() : '?'}
                </div>
              ) : playMode === 'local' ? (
                <div className="w-9 h-9 rounded-lg bg-slate-800 flex items-center justify-center text-sm font-bold text-slate-200">
                  {topIsWhite ? 'Б' : 'Ч'}
                </div>
              ) : currentOpponent.imageUrl ? (
                <img
                  src={currentOpponent.imageUrl}
                  alt={currentOpponent.name}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-lg object-cover border border-slate-700"
                />
              ) : (
                <div
                  style={{ backgroundColor: `${currentOpponent.accentHex}22`, color: currentOpponent.accentHex }}
                  className="w-9 h-9 rounded-lg flex items-center justify-center font-display text-lg font-bold border border-slate-700"
                >
                  {currentOpponent.name[0]}
                </div>
              )}
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate flex items-center gap-2">
                  <span>
                    {isOnlineActive
                      ? onlineTopPlayer?.name || 'Ожидание соперника...'
                      : playMode === 'local'
                        ? topIsWhite
                          ? 'Игрок 1 (Белые)'
                          : 'Игрок 2 (Чёрные)'
                        : currentOpponent.name}
                  </span>
                  {isOnlineActive && onlineTopPlayer && (
                    <span
                      title={onlineTopPlayer.connected ? 'В сети' : 'Переподключается'}
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        onlineTopPlayer.connected ? 'bg-emerald-400' : 'bg-amber-400'
                      }`}
                    />
                  )}
                </p>
                <p className="text-xs text-slate-400 truncate">
                  {isOnlineActive
                    ? onlineTopPlayer
                      ? `${onlineTopPlayer.elo} ELO · ${onlineTopPlayer.connected ? 'В сети' : 'Переподключение...'}`
                      : 'Поделитесь кодом комнаты'
                    : playMode === 'local'
                      ? 'Локальная партия'
                      : isBotThinking
                        ? 'Обдумывает ход...'
                        : `${currentOpponent.title} · ${currentOpponent.elo} ELO`}
                </p>
              </div>
            </div>

            <div
              className={`px-3 py-1.5 rounded-lg font-mono-tabular text-base font-semibold border transition-colors duration-200 ${
                isTopActive
                  ? 'bg-[#D4A853]/15 border-[#D4A853]/50 text-[#D4A853]'
                  : 'bg-[#0E141B] border-slate-800 text-slate-400'
              }`}
            >
              {formatClock(topClock)}
            </div>
          </div>

          {/* Interactive Board */}
          <div className="relative">
            <ChessBoardView
              fen={activeFen}
              orientation={activeOrientation}
              theme={boardTheme}
              pieceStyle={pieceStyle}
              interactive={boardInteractive}
              allowedColor={allowedColor}
              lastMove={activeLastMove}
              moveAnnotation={isOnlineActive ? onlineMoveAnnotation : moveAnnotation}
              outcome={
                isOnlineActive
                  ? onlineGs?.status === 'finished' && onlineGs.result
                    ? onlineGs.result.winner === 'draw'
                      ? 'draw'
                      : onlineGs.result.winner === onlineGs.yourColor
                        ? 'win'
                        : 'loss'
                    : null
                  : gameOverInfo?.kind || null
              }
              winnerColor={
                isOnlineActive
                  ? onlineGs?.status === 'finished' && onlineGs.result && onlineGs.result.winner !== 'draw'
                    ? onlineGs.result.winner
                    : null
                  : gameOverInfo?.winnerColor ?? null
              }
              isCheckmate={
                isOnlineActive
                  ? Boolean(onlineGs?.result?.reason && /мат/i.test(onlineGs.result.reason))
                  : Boolean(gameOverInfo?.isCheckmate)
              }
              highlightSquares={playMode !== 'online' && coachHint ? { from: coachHint.from, to: coachHint.to } : null}
              onMove={handlePlayerMove}
            />

            {/* End-of-game Overlay (AI / Local) */}
            {!isOnlineActive && gameOverInfo && !outcomeCardHidden && (
              <GameOutcomeOverlay
                kind={gameOverInfo.kind}
                title={gameOverInfo.title}
                subtitle={gameOverInfo.subtitle}
                scoreLabel={gameOverInfo.scoreLabel}
                eloDelta={gameOverInfo.eloDelta}
                currentRating={playMode === 'local' ? null : playerElo}
                leftPlayer={
                  playMode === 'local'
                    ? {
                        name: 'Белые',
                        won: gameOverInfo.winnerColor === 'w',
                        draw: gameOverInfo.kind === 'draw',
                      }
                    : {
                        name: playerName,
                        elo: playerElo,
                        won: gameOverInfo.kind === 'win',
                        draw: gameOverInfo.kind === 'draw',
                      }
                }
                rightPlayer={
                  playMode === 'local'
                    ? {
                        name: 'Чёрные',
                        won: gameOverInfo.winnerColor === 'b',
                        draw: gameOverInfo.kind === 'draw',
                      }
                    : {
                        name: currentOpponent.name,
                        elo: currentOpponent.elo,
                        imageUrl: currentOpponent.imageUrl,
                        won: gameOverInfo.kind === 'loss',
                        draw: gameOverInfo.kind === 'draw',
                      }
                }
                lossSymbol={gameOverInfo.isCheckmate ? 'checkmate' : 'resign'}
                primaryLabel="Сыграть снова"
                onPrimaryAction={() => startNewGame()}
                onInspectBoard={() => setOutcomeCardHidden(true)}
              />
            )}

            {/* End-of-game Overlay (Online Multiplayer) */}
            {isOnlineActive && onlineGs && onlineGs.status === 'finished' && onlineGs.result && !outcomeCardHidden && (
              <GameOutcomeOverlay
                kind={
                  onlineGs.result.winner === 'draw'
                    ? 'draw'
                    : onlineGs.result.winner === onlineGs.yourColor
                      ? 'win'
                      : 'loss'
                }
                title={
                  onlineGs.result.winner === 'draw'
                    ? 'Ничья'
                    : onlineGs.result.winner === onlineGs.yourColor
                      ? 'Победа!'
                      : 'Поражение'
                }
                subtitle={onlineGs.result.reason}
                scoreLabel={
                  onlineGs.result.winner === 'draw'
                    ? '½ — ½'
                    : onlineGs.result.winner === 'w'
                      ? '1 — 0'
                      : '0 — 1'
                }
                eloDelta={onlineEloDelta}
                currentRating={playerElo}
                leftPlayer={{
                  name: (onlineGs.yourColor === 'w' ? onlineGs.white?.name : onlineGs.black?.name) || playerName,
                  elo: (onlineGs.yourColor === 'w' ? onlineGs.white?.elo : onlineGs.black?.elo) ?? playerElo,
                  won: onlineGs.result.winner === onlineGs.yourColor,
                  draw: onlineGs.result.winner === 'draw',
                }}
                rightPlayer={{
                  name: (onlineGs.yourColor === 'w' ? onlineGs.black?.name : onlineGs.white?.name) || 'Соперник',
                  elo: (onlineGs.yourColor === 'w' ? onlineGs.black?.elo : onlineGs.white?.elo) ?? 1100,
                  won:
                    onlineGs.result.winner !== 'draw' && onlineGs.result.winner !== onlineGs.yourColor,
                  draw: onlineGs.result.winner === 'draw',
                }}
                lossSymbol={
                  onlineGs.result.reason && /мат/i.test(onlineGs.result.reason)
                    ? 'checkmate'
                    : 'resign'
                }
                primaryLabel={
                  onlineGs.white && onlineGs.black
                    ? onlineGs.rematchOfferedBy === onlineGs.yourColor
                      ? 'Ожидание ответа соперника...'
                      : onlineGs.rematchOfferedBy
                        ? 'Принять реванш'
                        : 'Предложить реванш'
                    : 'Вернуться в лобби'
                }
                primaryDisabled={
                  Boolean(onlineGs.white && onlineGs.black && onlineGs.rematchOfferedBy === onlineGs.yourColor)
                }
                onPrimaryAction={
                  onlineGs.white && onlineGs.black ? online.requestRematch : online.leaveRoom
                }
                secondaryLabel={onlineGs.white && onlineGs.black ? 'В лобби' : undefined}
                onSecondaryAction={onlineGs.white && onlineGs.black ? online.leaveRoom : undefined}
                onInspectBoard={() => setOutcomeCardHidden(true)}
              />
            )}

            {/* Compact Restore Results Bar when inspecting the final board */}
            {activeEnded && outcomeCardHidden && (
              <div className="max-w-[540px] mx-auto mt-2.5 flex items-center justify-center gap-2 animate-subpanel-in">
                <button
                  type="button"
                  onClick={() => setOutcomeCardHidden(false)}
                  className="min-h-[40px] px-4 rounded-xl bg-[#212428] border border-slate-600 hover:border-[#81B64C] text-xs font-semibold text-white ui-press cursor-pointer"
                >
                  Показать итоги партии
                </button>
                {!isOnlineActive && (
                  <button
                    type="button"
                    onClick={() => startNewGame()}
                    className="min-h-[40px] px-4 rounded-xl bg-[#81B64C] hover:bg-[#91C45B] text-xs font-semibold text-white ui-press cursor-pointer"
                  >
                    Сыграть снова
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Bottom Player Strip */}
          <div className="max-w-[540px] mx-auto flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-[#161F29] border border-slate-800">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-[#D4A853]/20 border border-[#D4A853]/40 flex items-center justify-center font-display text-lg font-bold text-[#D4A853]">
                {(isOnlineActive && onlineBottomPlayer ? onlineBottomPlayer.name : playerName)[0]?.toUpperCase() || 'И'}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white truncate">
                  {isOnlineActive
                    ? onlineBottomPlayer?.name || playerName
                    : playMode === 'local'
                      ? !topIsWhite
                        ? 'Игрок 1 (Белые)'
                        : 'Игрок 2 (Чёрные)'
                      : playerName}
                </p>
                <p className="text-xs text-slate-400 font-mono-tabular">
                  {isOnlineActive
                    ? `${onlineBottomPlayer?.elo ?? playerElo} ELO`
                    : playMode === 'local'
                      ? 'Ваш ход'
                      : `${playerElo} ELO`}
                </p>
              </div>
            </div>

            <div
              className={`px-3 py-1.5 rounded-lg font-mono-tabular text-base font-semibold border transition-colors duration-200 ${
                isBottomActive
                  ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-400'
                  : 'bg-[#0E141B] border-slate-800 text-slate-400'
              }`}
            >
              {formatClock(bottomClock)}
            </div>
          </div>
        </div>

        {/* Right Side: Controls, Chat/Coach Feedback, Move History */}
        <aside className="lg:col-span-5 space-y-4">
          {isOnlineActive && onlineGs ? (
            <OnlineMatchSidebar
              gameState={onlineGs}
              pingMs={online.pingMs}
              soundEnabled={soundEnabled}
              onToggleSound={onToggleSound}
              onFlipBoard={() => setOnlineOrientation((o) => (o === 'w' ? 'b' : 'w'))}
              onOfferDraw={online.offerDraw}
              onRespondDraw={online.respondDraw}
              onResign={handleResign}
              onLeaveRoom={online.leaveRoom}
              onSendChat={online.sendChat}
            />
          ) : (
            <div className="bg-[#161F29] border border-slate-800 rounded-2xl p-4 space-y-4">
              {isOnlineActive ? (
                <div className="space-y-3 text-xs text-slate-300 leading-relaxed">
                  <p className="font-semibold text-white text-sm">Сетевая игра с живым соперником</p>
                  <p>
                    Нажмите «Найти соперника» для автоматического подбора по рейтингу, создайте свой стол по ссылке или выберите открытый стол выше.
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setCustomizationOpen((o) => !o)}
                      className="min-h-[36px] px-3 py-1 rounded-lg font-medium border bg-[#0E141B] border-slate-700 hover:border-[#D4A853] text-slate-200 flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Palette className="w-3.5 h-3.5 text-[#D4A853]" />
                      <span>Оформление: {getBoardThemeDef(boardTheme).label}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <button
                      type="button"
                      onClick={handleRequestHint}
                      disabled={Boolean(gameOverInfo) || isBotThinking}
                      className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-300 hover:bg-sky-500/25 disabled:opacity-40 text-xs font-semibold transition-all duration-150 active:scale-[0.98] cursor-pointer"
                    >
                      <Lightbulb className="w-4 h-4" />
                      <span>Подсказка</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleUndo}
                      disabled={Boolean(gameOverInfo) || isBotThinking || moveList.length === 0}
                      className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl bg-[#0E141B] border border-slate-700 text-slate-200 hover:border-slate-500 disabled:opacity-40 text-xs font-semibold transition-all duration-150 active:scale-[0.98] cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Назад</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                      className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl bg-[#0E141B] border border-slate-700 text-slate-200 hover:border-slate-500 text-xs font-semibold transition-all duration-150 active:scale-[0.98] cursor-pointer"
                    >
                      <RotateCw className="w-4 h-4" />
                      <span>Доска</span>
                    </button>

                    <button
                      type="button"
                      onClick={onToggleSound}
                      className="min-h-[44px] flex items-center justify-center gap-1.5 rounded-xl bg-[#0E141B] border border-slate-700 text-slate-200 hover:border-slate-500 text-xs font-semibold transition-all duration-150 active:scale-[0.98] cursor-pointer"
                    >
                      {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                      <span>Звук</span>
                    </button>
                  </div>

                  {moveAnnotation && (() => {
                    const meta = MOVE_CLASSIFICATION_META[moveAnnotation.classification];
                    return (
                      <div
                        key={moveAnnotation.moveKey}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0E141B] border border-slate-800 animate-subpanel-in"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            style={{ backgroundColor: meta.colorHex }}
                            className={`w-6 h-6 rounded-full flex items-center justify-center font-mono-tabular font-extrabold text-[10px] shrink-0 shadow-xs ${
                              meta.kind === 'inaccuracy' ? 'text-[#1C2024]' : 'text-white'
                            }`}
                          >
                            {meta.kind === 'book' ? (
                              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
                                <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
                              </svg>
                            ) : (
                              meta.symbol
                            )}
                          </span>
                          <span className="text-xs font-semibold text-white truncate">
                            {meta.label}
                          </span>
                        </div>
                        <span className="font-mono-tabular text-xs font-semibold text-[#D4A853] shrink-0">
                          {moveAnnotation.san}
                        </span>
                      </div>
                    );
                  })()}

                  {coachHint && (
                    <div className="p-3.5 rounded-xl bg-sky-950/50 border border-sky-700/50 text-sm space-y-1 animate-panel-in">
                      <p className="font-semibold text-sky-300">
                        Совет тренера: <span className="font-mono-tabular">{coachHint.san}</span>
                      </p>
                      <p className="text-xs text-slate-200 leading-relaxed">{coachHint.reason}</p>
                    </div>
                  )}

                  {playMode !== 'local' && (
                    <div className="text-xs text-slate-400 leading-relaxed border-t border-slate-800 pt-3">
                      <span className="font-semibold text-slate-200">{currentOpponent.name}: </span>
                      {playMode === 'teacher'
                        ? (currentOpponent as TeacherProfile).bio
                        : (currentOpponent as BotProfile).description}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* APK-only Local Cheats Panel */}
          {cheatsAllowed && cheatsOpen && (
            <LocalCheatsPanel
              cheatState={cheatState}
              cheatUsedInMatch={cheatUsedInMatch}
              isGameOver={Boolean(gameOverInfo)}
              isLocalTwoPlayer={playMode === 'local'}
              lastNotice={cheatNotice}
              onToggleFreezeBot={() => {
                markCheatUsed(cheatState.freezeBot ? 'Бот снова ходит.' : 'Бот поставлен на паузу.');
                setCheatState((s) => ({ ...s, freezeBot: !s.freezeBot }));
              }}
              onToggleWeakBot={() => {
                markCheatUsed(cheatState.weakBot ? 'Обычная сила бота.' : 'Бот играет слабо и ошибается.');
                setCheatState((s) => ({ ...s, weakBot: !s.weakBot }));
              }}
              onToggleFreezeClock={() => {
                markCheatUsed(cheatState.freezePlayerClock ? 'Таймер снова идёт.' : 'Ваш таймер заморожен.');
                setCheatState((s) => ({ ...s, freezePlayerClock: !s.freezePlayerClock }));
              }}
              onAutoBestMove={handleCheatAutoMove}
              onAddPlayerTime={handleCheatAddTime}
              onRemoveEnemyPiece={handleCheatRemoveEnemyPiece}
              onPromotePawn={handleCheatPromotePawn}
              onSpawnQueen={handleCheatSpawnQueen}
              onForceUndo={handleCheatForceUndo}
              onInstantOutcome={handleCheatInstantOutcome}
              onClose={() => setCheatsOpen(false)}
            />
          )}

          {/* Algebraic Move Notation */}
          <div className="bg-[#161F29] border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-white">Запись партии</h2>
              <div className="flex items-center gap-2">
                {cheatsAllowed && (
                  <button
                    type="button"
                    onClick={() => setCheatsOpen((o) => !o)}
                    aria-pressed={cheatsOpen}
                    className={`min-h-[36px] px-3 py-1 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                      cheatsOpen
                        ? 'bg-[#D4A853]/20 border-[#D4A853] text-[#F5D061]'
                        : 'bg-[#0E141B] border-amber-500/35 text-amber-300 hover:bg-amber-500/10'
                    }`}
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>Читы</span>
                  </button>
                )}
                {!isOnlineActive && moveList.length > 0 && !gameOverInfo && (
                  <button
                    type="button"
                    onClick={handleResign}
                    className="min-h-[36px] px-3 py-1 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 hover:bg-rose-500/20 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    <span>Сдаться</span>
                  </button>
                )}
              </div>
            </div>

            <div className="h-[220px] overflow-y-auto club-scroll rounded-xl bg-[#0E141B] border border-slate-800/80 p-3">
              {movePairs.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-12">
                  {isOnlineActive
                    ? onlineGs?.status === 'playing'
                      ? 'Партия началась — сделайте первый ход.'
                      : online.isSearchingMatch
                        ? 'Идёт подбор соперника для партии...'
                        : 'Найдите соперника или выберите сетевой стол, чтобы начать партию.'
                    : 'Сделайте первый ход на доске, чтобы начать партию.'}
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-1 text-xs font-mono-tabular">
                  {movePairs.map((pair) => (
                    <div
                      key={pair.num}
                      className="grid grid-cols-12 items-center py-1 px-2 rounded hover:bg-slate-800/40 transition-colors"
                    >
                      <span className="col-span-2 text-slate-500">{pair.num}.</span>
                      <span className="col-span-5 text-slate-100 font-medium">{pair.w}</span>
                      <span className="col-span-5 text-slate-300">{pair.b || ''}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
};
