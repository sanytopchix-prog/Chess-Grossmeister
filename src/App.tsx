import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  sendEmailVerification,
  signOut,
  User,
} from 'firebase/auth';
import { GraduationCap, LifeBuoy, Puzzle, Shield, Swords, Trophy, Users } from 'lucide-react';
import { AdminPanelView } from './components/AdminPanelView';
import { AuthModal } from './components/AuthModal';
import { ClubHubView } from './components/ClubHubView';
import { LeaderboardView } from './components/LeaderboardView';
import { MatchReplayModal, type ReplaySource } from './components/MatchReplayModal';
import { PlayArenaView } from './components/PlayArenaView';
import { OfflineIndicator, VersionUpdateBanner } from './components/PWAControls';
import { PuzzlesHubView } from './components/PuzzlesHubView';
import { SupportView } from './components/SupportView';
import { TeachersAcademyView } from './components/TeachersAcademyView';
import { auth } from './firebase';
import {
  adminBanUser,
  adminCreateAnnouncement,
  adminDeleteAnnouncement,
  adminDeleteTournament,
  adminPublishStarterNews,
  adminRemoveParticipant,
  adminSetTournamentStatus,
  adminToggleAnnouncementPin,
  adminUnbanUser,
  adminUpdateAnnouncement,
  adminUpdateLeaderboardPlayer,
  checkUserAdminStatus,
  checkUserBanStatus,
  fetchAdminLogs,
  fetchAdminRoles,
  fetchAnnouncements,
  fetchBannedUsers,
  rootGrantAdmin,
  rootRevokeAdmin,
} from './services/adminService';
import {
  acceptFriendRequest,
  createTournament,
  deleteSavedGame,
  fetchSavedGames,
  fetchTournamentParticipants,
  fetchTournaments,
  joinTournament,
  leaveTournament,
  removeFriendship,
  saveGameFromMatch,
  sendFriendRequest,
  subscribeUserFriendships,
  transitionTournamentStatus,
  updateSavedGameNotes,
} from './services/clubService';
import {
  calculateEloDelta,
  clampRating,
  ensureUserCloudProfile,
  fetchUserMatches,
  loadLocalProgress,
  normalizePeriods,
  recordMatchInCloud,
  sanitizeDisplayName,
  saveLocalProgress,
  subscribeLeaderboard,
  syncProgressToCloud,
  updatePreferencesInCloud,
} from './services/ratingService';
import {
  adminFetchAllSupportTickets,
  adminReplySupportTicket,
  createSupportTicket,
  fetchUserSupportTickets,
} from './services/supportService';
import type {
  AdminLogRecord,
  AdminRoleRecord,
  AnnouncementRecord,
  AppTab,
  BannedUserRecord,
  ChessPuzzle,
  ExtendedBoardTheme,
  FriendshipRecord,
  LeaderboardEntry,
  MatchRecord,
  PieceStyle,
  SavedGameRecord,
  SupportTicketRecord,
  TournamentParticipantRecord,
  TournamentRecord,
  TournamentStatus,
  UserProgress,
} from './types/chess';
import type { AdminPlayerEditDraft, AnnouncementDraft } from './utils/adminValidation';
import type { TournamentDraft } from './utils/clubData';
import { formatFirebaseAuthError } from './utils/authErrors';
import {
  loadCustomizationPreferences,
  saveCustomizationPreferences,
  toCloudBoardTheme,
} from './utils/customization';
import type { SupportReplyDraft, SupportTicketDraft } from './utils/supportValidation';

const BASE_NAV_ITEMS: { id: AppTab; label: string; icon: typeof Swords }[] = [
  { id: 'play', label: 'Играть', icon: Swords },
  { id: 'teachers', label: 'Учителя', icon: GraduationCap },
  { id: 'puzzles', label: 'Задачи', icon: Puzzle },
  { id: 'club', label: 'Клуб', icon: Users },
  { id: 'leaderboard', label: 'Рейтинг', icon: Trophy },
];

const SUPPORT_NAV_ITEM: { id: AppTab; label: string; icon: typeof Swords } = {
  id: 'support',
  label: 'Поддержка',
  icon: LifeBuoy,
};

const ADMIN_NAV_ITEM: { id: AppTab; label: string; icon: typeof Swords } = {
  id: 'admin',
  label: 'Админ',
  icon: Shield,
};

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('play');
  const [sparringOpponentId, setSparringOpponentId] = useState<string | null>(null);
  const [initialRoomCode] = useState<string | null>(() => {
    try {
      const code = new URLSearchParams(window.location.search).get('room');
      return code ? code.trim().toUpperCase().slice(0, 8) : null;
    } catch {
      return null;
    }
  });

  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyNotice, setVerifyNotice] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [progress, setProgress] = useState<UserProgress>(() => loadLocalProgress());
  const [extendedBoardTheme, setExtendedBoardTheme] = useState<ExtendedBoardTheme>(
    () => loadCustomizationPreferences(loadLocalProgress().boardTheme).boardTheme
  );
  const [pieceStyle, setPieceStyle] = useState<PieceStyle>(
    () => loadCustomizationPreferences(loadLocalProgress().boardTheme).pieceStyle
  );
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardLoading, setLeaderboardLoading] = useState(true);
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);
  const [matchHistory, setMatchHistory] = useState<MatchRecord[]>([]);

  const [friendships, setFriendships] = useState<FriendshipRecord[]>([]);
  const [tournaments, setTournaments] = useState<TournamentRecord[]>([]);
  const [tournamentsLoading, setTournamentsLoading] = useState(false);
  const [participantsByTournament, setParticipantsByTournament] = useState<
    Record<string, TournamentParticipantRecord[]>
  >({});
  const [savedGames, setSavedGames] = useState<SavedGameRecord[]>([]);
  const [savedGamesLoading, setSavedGamesLoading] = useState(false);
  const [replaySource, setReplaySource] = useState<ReplaySource | null>(null);

  const [userTickets, setUserTickets] = useState<SupportTicketRecord[]>([]);
  const [userTicketsLoading, setUserTicketsLoading] = useState(false);
  const [adminTickets, setAdminTickets] = useState<SupportTicketRecord[]>([]);

  const [isAdmin, setIsAdmin] = useState(false);
  const [isRootOwner, setIsRootOwner] = useState(false);
  const [banRecord, setBanRecord] = useState<BannedUserRecord | null>(null);
  const [announcements, setAnnouncements] = useState<AnnouncementRecord[]>([]);
  const [announcementsLoading, setAnnouncementsLoading] = useState(false);
  const [adminRoles, setAdminRoles] = useState<AdminRoleRecord[]>([]);
  const [bannedUsers, setBannedUsers] = useState<BannedUserRecord[]>([]);
  const [adminLogs, setAdminLogs] = useState<AdminLogRecord[]>([]);
  const [adminLoading, setAdminLoading] = useState(false);

  const isFileMode = typeof window !== 'undefined' && window.location.protocol === 'file:';

  const desktopNavItems = useMemo(
    () =>
      isAdmin
        ? [...BASE_NAV_ITEMS, SUPPORT_NAV_ITEM, ADMIN_NAV_ITEM]
        : [...BASE_NAV_ITEMS, SUPPORT_NAV_ITEM],
    [isAdmin]
  );

  const mobileNavItems = useMemo(
    () => (isAdmin ? [...BASE_NAV_ITEMS, ADMIN_NAV_ITEM] : BASE_NAV_ITEMS),
    [isAdmin]
  );

  const alreadySavedMatchIds = useMemo(
    () => new Set(savedGames.map((g) => g.sourceMatchId).filter(Boolean)),
    [savedGames]
  );

  const loadTournamentsList = useCallback(async () => {
    if (isFileMode) return;
    setTournamentsLoading(true);
    try {
      const list = await fetchTournaments();
      setTournaments(list);
    } catch (err) {
      console.error('Tournaments fetch failed:', err);
    } finally {
      setTournamentsLoading(false);
    }
  }, [isFileMode]);

  const loadAnnouncements = useCallback(async () => {
    if (isFileMode) return;
    setAnnouncementsLoading(true);
    try {
      const list = await fetchAnnouncements(20);
      setAnnouncements(list);
    } catch (err) {
      console.error('Announcements fetch failed:', err);
    } finally {
      setAnnouncementsLoading(false);
    }
  }, [isFileMode]);

  const loadUserSupportTickets = useCallback(async () => {
    if (isFileMode || !user?.uid) return;
    setUserTicketsLoading(true);
    try {
      const rows = await fetchUserSupportTickets(user.uid);
      setUserTickets(rows);
    } catch (err) {
      console.error('Support tickets fetch failed:', err);
    } finally {
      setUserTicketsLoading(false);
    }
  }, [isFileMode, user?.uid]);

  const loadAdminDashboard = useCallback(async () => {
    if (isFileMode || !isAdmin) return;
    setAdminLoading(true);
    try {
      const [roles, bans, anns, logs, tourns, tickets] = await Promise.all([
        fetchAdminRoles(),
        fetchBannedUsers(),
        fetchAnnouncements(20),
        fetchAdminLogs(),
        fetchTournaments(),
        adminFetchAllSupportTickets(),
      ]);
      setAdminRoles(roles);
      setBannedUsers(bans);
      setAnnouncements(anns);
      setAdminLogs(logs);
      setTournaments(tourns);
      setAdminTickets(tickets);
    } catch (err) {
      console.error('Admin dashboard fetch failed:', err);
    } finally {
      setAdminLoading(false);
    }
  }, [isAdmin, isFileMode]);

  const syncAuthenticatedUser = useCallback(async (firebaseUser: User) => {
    if (!firebaseUser.emailVerified) {
      setIsAdmin(false);
      setIsRootOwner(false);
      setBanRecord(null);
      return;
    }
    try {
      const [role, ban] = await Promise.all([
        checkUserAdminStatus({
          uid: firebaseUser.uid,
          email: firebaseUser.email,
          emailVerified: firebaseUser.emailVerified,
        }),
        checkUserBanStatus(firebaseUser.uid),
      ]);
      setIsAdmin(role.isAdmin);
      setIsRootOwner(role.isRootOwner);
      setBanRecord(ban);

      const synced = await ensureUserCloudProfile(firebaseUser, loadLocalProgress());
      setProgress(synced);
      const [matches, saved] = await Promise.all([
        fetchUserMatches(firebaseUser.uid),
        fetchSavedGames(firebaseUser.uid),
      ]);
      setMatchHistory(matches);
      setSavedGames(saved);
    } catch (err) {
      console.error('Cloud sync failed:', err);
    }
  }, []);

  // Auth listener + mobile Google redirect completion
  useEffect(() => {
    if (isFileMode) {
      setAuthReady(true);
      return;
    }
    getRedirectResult(auth).catch((err) => {
      const code =
        err && typeof err === 'object' && 'code' in err ? String(err.code) : '';
      if (code && code !== 'auth/popup-closed-by-user') {
        setAuthError(formatFirebaseAuthError(code));
      }
    });
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      setVerifyNotice(null);
      if (firebaseUser) {
        await syncAuthenticatedUser(firebaseUser);
      } else {
        setIsAdmin(false);
        setIsRootOwner(false);
        setBanRecord(null);
        setAdminRoles([]);
        setBannedUsers([]);
        setAdminLogs([]);
        setAdminTickets([]);
        setUserTickets([]);
        setMatchHistory([]);
        setFriendships([]);
        setSavedGames([]);
        setActiveTab((prev) => (prev === 'admin' ? 'play' : prev));
      }
    });
    return unsub;
  }, [isFileMode, syncAuthenticatedUser]);

  // Live club leaderboard listener
  useEffect(() => {
    if (isFileMode) {
      setLeaderboardLoading(false);
      return;
    }
    setLeaderboardLoading(true);
    const unsub = subscribeLeaderboard(
      (entries) => {
        setLeaderboard(entries);
        setLeaderboardLoading(false);
        setLeaderboardError(null);
      },
      (err) => {
        setLeaderboardLoading(false);
        setLeaderboardError(err.message);
      }
    );
    return unsub;
  }, [isFileMode]);

  // Live friendships listener for signed-in verified user
  useEffect(() => {
    if (isFileMode || !user?.uid || !user.emailVerified) {
      setFriendships([]);
      return;
    }
    const unsub = subscribeUserFriendships(
      user.uid,
      (items) => setFriendships(items),
      (err) => console.error('Friendships subscription error:', err)
    );
    return unsub;
  }, [isFileMode, user?.uid, user?.emailVerified]);

  // Load tournaments & announcements when entering Club tab
  useEffect(() => {
    if (activeTab === 'club' && !isFileMode) {
      loadTournamentsList();
      loadAnnouncements();
      if (user?.uid) {
        setSavedGamesLoading(true);
        fetchSavedGames(user.uid)
          .then(setSavedGames)
          .catch((err) => console.error('Saved games load error:', err))
          .finally(() => setSavedGamesLoading(false));
      }
    }
  }, [activeTab, isFileMode, loadAnnouncements, loadTournamentsList, user?.uid]);

  // Load user support tickets when entering Support tab
  useEffect(() => {
    if (activeTab === 'support' && user?.uid && !isFileMode) {
      loadUserSupportTickets();
    }
  }, [activeTab, isFileMode, loadUserSupportTickets, user?.uid]);

  // Load admin console data when opening Admin tab
  useEffect(() => {
    if (activeTab === 'admin' && isAdmin && !isFileMode) {
      loadAdminDashboard();
    }
  }, [activeTab, isAdmin, isFileMode, loadAdminDashboard]);

  const persistProgress = useCallback(
    (next: UserProgress) => {
      const normalized = normalizePeriods(next);
      setProgress(normalized);
      saveLocalProgress(normalized);
      if (user?.emailVerified) {
        syncProgressToCloud(user.uid, normalized).catch((err) => {
          console.error('Progress cloud sync error:', err);
        });
      }
    },
    [user]
  );

  const handleSignIn = () => {
    if (typeof window !== 'undefined' && window.location.protocol === 'file:') {
      setAuthError('Вход и регистрация доступны только при открытии онлайн-версии.');
      return;
    }
    setAuthError(null);
    setAuthModalOpen(true);
  };

  const handleCheckEmailVerification = async () => {
    if (!auth.currentUser) return;
    setVerifyBusy(true);
    setVerifyNotice(null);
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      const refreshed = auth.currentUser;
      setUser(refreshed);
      if (refreshed.emailVerified) {
        await syncAuthenticatedUser(refreshed);
        setVerifyNotice('Почта подтверждена! Все функции клуба разблокированы.');
      } else {
        setVerifyNotice('Подтверждение пока не получено. Проверьте письмо (и папку «Спам»).');
      }
    } catch {
      setVerifyNotice('Не удалось проверить статус подтверждения. Попробуйте ещё раз.');
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    setVerifyBusy(true);
    setVerifyNotice(null);
    try {
      await sendEmailVerification(auth.currentUser);
      setVerifyNotice(`Новое письмо отправлено на ${auth.currentUser.email || 'вашу почту'}.`);
    } catch (err) {
      const code = err && typeof err === 'object' && 'code' in err ? String(err.code) : '';
      setVerifyNotice(formatFirebaseAuthError(code, 'Не удалось отправить письмо. Попробуйте позже.'));
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleRegisteredName = useCallback((newName: string) => {
    const safeName = sanitizeDisplayName(newName);
    setProgress((prev) => {
      const next = { ...prev, displayName: safeName };
      saveLocalProgress(next);
      return next;
    });
  }, []);

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleMatchFinished = useCallback(
    (params: {
      opponentId: string;
      opponentName: string;
      opponentElo: number;
      mode: 'bot' | 'teacher' | 'online';
      result: 'win' | 'loss' | 'draw';
      playerColor: 'w' | 'b';
      movesCount: number;
      pgn: string;
    }): number => {
      const score = params.result === 'win' ? 1 : params.result === 'draw' ? 0.5 : 0;
      const delta = calculateEloDelta(progress.elo, params.opponentElo, score);
      const nextElo = clampRating(progress.elo + delta);

      const next: UserProgress = {
        ...progress,
        elo: nextElo,
        wins: progress.wins + (params.result === 'win' ? 1 : 0),
        losses: progress.losses + (params.result === 'loss' ? 1 : 0),
        draws: progress.draws + (params.result === 'draw' ? 1 : 0),
      };

      persistProgress(next);

      if (user) {
        recordMatchInCloud(user.uid, {
          opponentId: params.opponentId,
          opponentName: params.opponentName,
          opponentElo: params.opponentElo,
          mode: params.mode,
          result: params.result,
          playerColor: params.playerColor,
          movesCount: params.movesCount,
          eloDelta: delta,
          pgn: params.pgn,
        })
          .then(() => fetchUserMatches(user.uid).then(setMatchHistory))
          .catch((err) => console.error('Match save error:', err));
      }

      return delta;
    },
    [persistProgress, progress, user]
  );

  const handleSolvePuzzle = useCallback(
    (puzzle: ChessPuzzle) => {
      const normalized = normalizePeriods(progress);
      const alreadySolved =
        puzzle.bucket === 'weekly'
          ? normalized.weeklySolvedIds.includes(puzzle.id)
          : puzzle.bucket === 'monthly'
            ? normalized.monthlySolvedIds.includes(puzzle.id)
            : normalized.solvedPuzzleIds.includes(puzzle.id);

      const solvedPuzzleIds = normalized.solvedPuzzleIds.includes(puzzle.id)
        ? normalized.solvedPuzzleIds
        : [puzzle.id, ...normalized.solvedPuzzleIds].slice(0, 200);

      const weeklySolvedIds =
        puzzle.bucket === 'weekly' && !normalized.weeklySolvedIds.includes(puzzle.id)
          ? [puzzle.id, ...normalized.weeklySolvedIds].slice(0, 50)
          : normalized.weeklySolvedIds;

      const monthlySolvedIds =
        puzzle.bucket === 'monthly' && !normalized.monthlySolvedIds.includes(puzzle.id)
          ? [puzzle.id, ...normalized.monthlySolvedIds].slice(0, 50)
          : normalized.monthlySolvedIds;

      const bonus =
        puzzle.bucket === 'monthly'
          ? 25
          : puzzle.bucket === 'weekly'
            ? 18
            : puzzle.bucket === 'daily'
              ? 15
              : 12;
      const nextPuzzleRating = alreadySolved
        ? normalized.puzzleRating
        : clampRating(normalized.puzzleRating + bonus);

      persistProgress({
        ...normalized,
        puzzleRating: nextPuzzleRating,
        solvedPuzzleIds,
        weeklySolvedIds,
        monthlySolvedIds,
      });
    },
    [persistProgress, progress]
  );

  const handleCompleteLesson = useCallback(
    (lessonId: string, xpReward: number) => {
      if (progress.completedLessonIds.includes(lessonId)) return;
      const completedLessonIds = [lessonId, ...progress.completedLessonIds].slice(0, 100);
      const nextElo = clampRating(progress.elo + Math.round(xpReward * 0.25));
      persistProgress({
        ...progress,
        elo: nextElo,
        completedLessonIds,
      });
    },
    [persistProgress, progress]
  );

  const handleChangeBoardTheme = (theme: ExtendedBoardTheme) => {
    setExtendedBoardTheme(theme);
    saveCustomizationPreferences({ boardTheme: theme });
    const cloudTheme = toCloudBoardTheme(theme);
    const next = { ...progress, boardTheme: cloudTheme };
    setProgress(next);
    saveLocalProgress(next);
    if (user?.emailVerified) {
      updatePreferencesInCloud(user.uid, next.displayName, cloudTheme, next.soundEnabled).catch(() => {});
    }
  };

  const handleChangePieceStyle = (style: PieceStyle) => {
    setPieceStyle(style);
    saveCustomizationPreferences({ pieceStyle: style });
  };

  const handleToggleSound = () => {
    const nextSound = !progress.soundEnabled;
    const next = { ...progress, soundEnabled: nextSound };
    setProgress(next);
    saveLocalProgress(next);
    if (user) {
      updatePreferencesInCloud(user.uid, next.displayName, next.boardTheme, nextSound).catch(() => {});
    }
  };

  const handleSaveDisplayName = async (newName: string) => {
    const safeName = sanitizeDisplayName(newName);
    const next = { ...progress, displayName: safeName };
    setProgress(next);
    saveLocalProgress(next);
    if (user) {
      await updatePreferencesInCloud(user.uid, safeName, next.boardTheme, next.soundEnabled);
    }
  };

  const handleStartSparring = (teacherId: string) => {
    setSparringOpponentId(teacherId);
    setActiveTab('play');
  };

  const handleLoadParticipants = useCallback(async (tournamentId: string) => {
    const list = await fetchTournamentParticipants(tournamentId);
    setParticipantsByTournament((prev) => ({ ...prev, [tournamentId]: list }));
  }, []);

  const handleCreateTournament = useCallback(
    async (draft: TournamentDraft) => {
      if (!user) return;
      await createTournament({
        creatorUid: user.uid,
        creatorName: progress.displayName,
        draft,
      });
      await loadTournamentsList();
    },
    [loadTournamentsList, progress.displayName, user]
  );

  const handleJoinTournament = useCallback(
    async (tournamentId: string) => {
      if (!user) return;
      await joinTournament({
        tournamentId,
        uid: user.uid,
        displayName: progress.displayName,
        elo: progress.elo,
      });
      await handleLoadParticipants(tournamentId);
    },
    [handleLoadParticipants, progress.displayName, progress.elo, user]
  );

  const handleLeaveTournament = useCallback(
    async (tournamentId: string) => {
      if (!user) return;
      await leaveTournament(tournamentId, user.uid);
      await handleLoadParticipants(tournamentId);
    },
    [handleLoadParticipants, user]
  );

  const handleTransitionTournament = useCallback(
    async (tournamentId: string, nextStatus: 'active' | 'finished') => {
      await transitionTournamentStatus(tournamentId, nextStatus);
      await loadTournamentsList();
    },
    [loadTournamentsList]
  );

  const handleSendFriendRequest = useCallback(
    async (entry: LeaderboardEntry) => {
      if (!user) return;
      await sendFriendRequest({
        requesterUid: user.uid,
        requesterName: progress.displayName,
        recipientUid: entry.uid,
        recipientName: entry.displayName,
      });
    },
    [progress.displayName, user]
  );

  const handleAcceptFriendRequest = useCallback(async (friendshipId: string) => {
    await acceptFriendRequest(friendshipId);
  }, []);

  const handleRemoveFriendship = useCallback(async (friendshipId: string) => {
    await removeFriendship(friendshipId);
  }, []);

  const handleOpenMatchReplay = useCallback(
    (match: MatchRecord) => {
      const whiteName = match.playerColor === 'w' ? progress.displayName : match.opponentName;
      const blackName = match.playerColor === 'b' ? progress.displayName : match.opponentName;
      setReplaySource({ kind: 'match', match, whiteName, blackName });
    },
    [progress.displayName]
  );

  const handleSaveMatchToArchive = useCallback(
    async (match: MatchRecord, title: string, notes: string) => {
      if (!user) return;
      const created = await saveGameFromMatch({
        uid: user.uid,
        playerName: progress.displayName,
        match,
        title,
        notes,
      });
      setSavedGames((prev) => [created, ...prev]);
    },
    [progress.displayName, user]
  );

  const handleUpdateSavedNotes = useCallback(
    async (gameId: string, title: string, notes: string) => {
      await updateSavedGameNotes(gameId, title, notes);
      setSavedGames((prev) =>
        prev.map((g) =>
          g.gameId === gameId
            ? { ...g, title: title.trim(), notes: notes.trim(), updatedAtMs: Date.now() }
            : g
        )
      );
    },
    []
  );

  const handleDeleteSavedGame = useCallback(async (gameId: string) => {
    await deleteSavedGame(gameId);
    setSavedGames((prev) => prev.filter((g) => g.gameId !== gameId));
  }, []);

  const handleAdminUpdatePlayer = useCallback(
    async (targetUid: string, draft: AdminPlayerEditDraft) => {
      if (!user) return;
      await adminUpdateLeaderboardPlayer({
        actorUid: user.uid,
        actorName: progress.displayName,
        targetUid,
        draft,
      });
      await loadAdminDashboard();
    },
    [loadAdminDashboard, progress.displayName, user]
  );

  const handleAdminBanUser = useCallback(
    async (targetUid: string, targetName: string, reason: string) => {
      if (!user) return;
      await adminBanUser({
        actorUid: user.uid,
        actorName: progress.displayName,
        targetUid,
        targetName,
        reason,
      });
      await loadAdminDashboard();
    },
    [loadAdminDashboard, progress.displayName, user]
  );

  const handleAdminUnbanUser = useCallback(
    async (targetUid: string, targetName: string) => {
      if (!user) return;
      await adminUnbanUser({
        actorUid: user.uid,
        actorName: progress.displayName,
        targetUid,
        targetName,
      });
      await loadAdminDashboard();
    },
    [loadAdminDashboard, progress.displayName, user]
  );

  const handleRootGrantAdmin = useCallback(
    async (targetUid: string, targetName: string) => {
      if (!user) return;
      await rootGrantAdmin({
        actorUid: user.uid,
        actorName: progress.displayName,
        targetUid,
        targetName,
      });
      await loadAdminDashboard();
    },
    [loadAdminDashboard, progress.displayName, user]
  );

  const handleRootRevokeAdmin = useCallback(
    async (targetUid: string, targetName: string) => {
      if (!user) return;
      await rootRevokeAdmin({
        actorUid: user.uid,
        actorName: progress.displayName,
        targetUid,
        targetName,
      });
      await loadAdminDashboard();
    },
    [loadAdminDashboard, progress.displayName, user]
  );

  const handleAdminSetTournamentStatus = useCallback(
    async (tournamentId: string, title: string, status: TournamentStatus) => {
      if (!user) return;
      await adminSetTournamentStatus({
        actorUid: user.uid,
        actorName: progress.displayName,
        tournamentId,
        title,
        status,
      });
      await loadAdminDashboard();
    },
    [loadAdminDashboard, progress.displayName, user]
  );

  const handleAdminDeleteTournament = useCallback(
    async (tournamentId: string, title: string) => {
      if (!user) return;
      await adminDeleteTournament({
        actorUid: user.uid,
        actorName: progress.displayName,
        tournamentId,
        title,
      });
      await loadAdminDashboard();
    },
    [loadAdminDashboard, progress.displayName, user]
  );

  const handleAdminRemoveParticipant = useCallback(
    async (tournamentId: string, participantUid: string, participantName: string) => {
      if (!user) return;
      await adminRemoveParticipant({
        actorUid: user.uid,
        actorName: progress.displayName,
        tournamentId,
        participantUid,
        participantName,
      });
      await Promise.all([handleLoadParticipants(tournamentId), loadAdminDashboard()]);
    },
    [handleLoadParticipants, loadAdminDashboard, progress.displayName, user]
  );

  const handleAdminCreateAnnouncement = useCallback(
    async (draft: AnnouncementDraft) => {
      if (!user) return;
      await adminCreateAnnouncement({
        actorUid: user.uid,
        actorName: progress.displayName,
        draft,
      });
      await loadAdminDashboard();
    },
    [loadAdminDashboard, progress.displayName, user]
  );

  const handleAdminUpdateAnnouncement = useCallback(
    async (announcementId: string, draft: AnnouncementDraft) => {
      if (!user) return;
      await adminUpdateAnnouncement({
        actorUid: user.uid,
        actorName: progress.displayName,
        announcementId,
        draft,
      });
      await loadAdminDashboard();
    },
    [loadAdminDashboard, progress.displayName, user]
  );

  const handleAdminPublishStarterNews = useCallback(async () => {
    if (!user) return;
    await adminPublishStarterNews({
      actorUid: user.uid,
      actorName: progress.displayName,
    });
    await loadAdminDashboard();
  }, [loadAdminDashboard, progress.displayName, user]);

  const handleAdminToggleAnnouncementPin = useCallback(
    async (announcementId: string, pinned: boolean) => {
      await adminToggleAnnouncementPin({ announcementId, pinned });
      await loadAdminDashboard();
    },
    [loadAdminDashboard]
  );

  const handleAdminDeleteAnnouncement = useCallback(
    async (announcementId: string, title: string) => {
      if (!user) return;
      await adminDeleteAnnouncement({
        actorUid: user.uid,
        actorName: progress.displayName,
        announcementId,
        title,
      });
      await loadAdminDashboard();
    },
    [loadAdminDashboard, progress.displayName, user]
  );

  const handleSubmitSupportTicket = useCallback(
    async (draft: SupportTicketDraft) => {
      if (!user) return;
      const created = await createSupportTicket({
        uid: user.uid,
        displayName: progress.displayName,
        email: user.email || '',
        draft,
      });
      setUserTickets((prev) => [created, ...prev]);
    },
    [progress.displayName, user]
  );

  const handleAdminReplySupportTicket = useCallback(
    async (ticketId: string, subject: string, draft: SupportReplyDraft) => {
      if (!user) return;
      await adminReplySupportTicket({
        actorUid: user.uid,
        actorName: progress.displayName,
        ticketId,
        subject,
        draft,
      });
      await loadAdminDashboard();
    },
    [loadAdminDashboard, progress.displayName, user]
  );

  return (
    <div className="min-h-screen bg-[#0E141B] text-[#F1F5F9] flex flex-col">
      {/* Three-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-[#0E141B]/90 backdrop-blur-md border-b border-slate-800/90">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('play')}
            className="font-display text-2xl font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer text-left"
          >
            Гроссмейстер
          </button>

          {/* Zone 2: concise single-line text nav links (Desktop) */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            {desktopNavItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 ui-press whitespace-nowrap shrink-0 border-b-2 cursor-pointer ${
                    active
                      ? 'text-[#D4A853] border-[#D4A853]'
                      : 'text-slate-300 border-transparent hover:text-white hover:border-slate-600'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Support icon on mobile + primary action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('support')}
              aria-label="Служба поддержки"
              title="Служба поддержки"
              className={`md:hidden min-h-[40px] min-w-[40px] rounded-lg border flex items-center justify-center ui-press cursor-pointer ${
                activeTab === 'support'
                  ? 'bg-[#D4A853]/15 border-[#D4A853] text-[#D4A853]'
                  : 'bg-[#161F29] border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              <LifeBuoy className="w-4 h-4" />
            </button>

            {user ? (
              <button
                type="button"
                onClick={() => setActiveTab('leaderboard')}
                className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-[#161F29] border border-slate-700 hover:border-[#D4A853] text-xs font-semibold text-white ui-press whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="font-mono-tabular text-[#D4A853]">{progress.elo}</span> · {progress.displayName}
              </button>
            ) : (
              <button
                type="button"
                disabled={!authReady || authLoading}
                onClick={handleSignIn}
                className="min-h-[40px] px-4 py-1.5 rounded-lg bg-[#D4A853] text-[#0E141B] hover:brightness-110 text-xs font-semibold ui-press whitespace-nowrap shrink-0 cursor-pointer"
              >
                Войти в клуб
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-10 space-y-4">
        {banRecord && (
          <div className="px-4 py-3 rounded-xl bg-rose-950/60 border border-rose-800/70 text-xs text-rose-200">
            Ваш доступ к турнирам, заявкам в друзья и обновлению рейтинга ограничен администратором. Причина: <strong>{banRecord.reason}</strong>
          </div>
        )}

        {user && !user.emailVerified && (
          <div className="px-4 py-3 rounded-xl bg-amber-950/50 border border-amber-600/50 text-xs text-amber-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-subpanel-in">
            <div className="space-y-0.5 min-w-0">
              <p className="font-semibold">Подтвердите вашу почту ({user.email})</p>
              <p className="text-amber-200/85">
                Мы отправили ссылку для активации. После перехода нажмите «Я подтвердил», чтобы участвовать в турнирах, друзьях и сохранении рейтинга.
              </p>
              {verifyNotice && <p className="text-white pt-0.5">{verifyNotice}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={verifyBusy}
                onClick={handleCheckEmailVerification}
                className="min-h-[38px] px-3.5 rounded-lg bg-[#D4A853] text-[#0E141B] font-semibold cursor-pointer disabled:opacity-60"
              >
                Я подтвердил
              </button>
              <button
                type="button"
                disabled={verifyBusy}
                onClick={handleResendVerification}
                className="min-h-[38px] px-3 rounded-lg bg-[#0E141B] border border-amber-600/40 text-amber-100 font-semibold cursor-pointer disabled:opacity-60"
              >
                Отправить снова
              </button>
            </div>
          </div>
        )}

        {authError && (
          <p className="text-xs text-rose-300">{authError}</p>
        )}

        <div key={activeTab} className="animate-panel-in">
          {activeTab === 'play' && (
            <PlayArenaView
              playerName={progress.displayName}
              playerElo={progress.elo}
              uid={user?.uid || null}
              boardTheme={extendedBoardTheme}
              pieceStyle={pieceStyle}
              soundEnabled={progress.soundEnabled}
              initialOpponentId={sparringOpponentId}
              initialRoomCode={initialRoomCode}
              onChangeBoardTheme={handleChangeBoardTheme}
              onChangePieceStyle={handleChangePieceStyle}
              onToggleSound={handleToggleSound}
              onMatchFinished={handleMatchFinished}
            />
          )}

          {activeTab === 'teachers' && (
            <TeachersAcademyView
              boardTheme={extendedBoardTheme}
              pieceStyle={pieceStyle}
              soundEnabled={progress.soundEnabled}
              completedLessonIds={progress.completedLessonIds}
              onCompleteLesson={handleCompleteLesson}
              onStartSparring={handleStartSparring}
            />
          )}

          {activeTab === 'puzzles' && (
            <PuzzlesHubView
              boardTheme={extendedBoardTheme}
              pieceStyle={pieceStyle}
              soundEnabled={progress.soundEnabled}
              puzzleRating={progress.puzzleRating}
              solvedPuzzleIds={progress.solvedPuzzleIds}
              weeklySolvedIds={progress.weeklySolvedIds}
              monthlySolvedIds={progress.monthlySolvedIds}
              onSolvePuzzle={handleSolvePuzzle}
            />
          )}

          {activeTab === 'club' && (
            <ClubHubView
              isAuthenticated={Boolean(user)}
              authLoading={authLoading}
              currentUid={user?.uid || null}
              playerName={progress.displayName}
              playerElo={progress.elo}
              leaderboard={leaderboard}
              friendships={friendships}
              tournaments={tournaments}
              tournamentsLoading={tournamentsLoading}
              savedGames={savedGames}
              savedGamesLoading={savedGamesLoading}
              participantsByTournament={participantsByTournament}
              announcements={announcements}
              announcementsLoading={announcementsLoading}
              onSignIn={handleSignIn}
              onRefreshTournaments={() => {
                loadTournamentsList();
                loadAnnouncements();
              }}
              onCreateTournament={handleCreateTournament}
              onLoadParticipants={handleLoadParticipants}
              onJoinTournament={handleJoinTournament}
              onLeaveTournament={handleLeaveTournament}
              onTransitionTournament={handleTransitionTournament}
              onSendFriendRequest={handleSendFriendRequest}
              onAcceptFriendRequest={handleAcceptFriendRequest}
              onRemoveFriendship={handleRemoveFriendship}
              onOpenSavedGame={(game) => setReplaySource({ kind: 'saved', game })}
              onDeleteSavedGame={handleDeleteSavedGame}
            />
          )}

          {activeTab === 'leaderboard' && (
            <LeaderboardView
              isAuthenticated={Boolean(user)}
              authLoading={authLoading}
              currentUid={user?.uid || null}
              progress={progress}
              leaderboard={leaderboard}
              leaderboardLoading={leaderboardLoading}
              leaderboardError={leaderboardError}
              matchHistory={matchHistory}
              friendships={friendships}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
              onSaveDisplayName={handleSaveDisplayName}
              onSendFriendRequest={handleSendFriendRequest}
              onAcceptFriendRequest={handleAcceptFriendRequest}
              onOpenMatchReplay={handleOpenMatchReplay}
            />
          )}

          {activeTab === 'support' && (
            <SupportView
              isAuthenticated={Boolean(user)}
              emailVerified={Boolean(user?.emailVerified)}
              isFileMode={isFileMode}
              bannedReason={banRecord?.reason || null}
              playerName={progress.displayName}
              tickets={userTickets}
              loading={userTicketsLoading}
              onSignIn={handleSignIn}
              onRefresh={loadUserSupportTickets}
              onSubmitTicket={handleSubmitSupportTicket}
            />
          )}

          {activeTab === 'admin' && user && isAdmin && (
            <AdminPanelView
              currentUid={user.uid}
              isRootOwner={isRootOwner}
              loading={adminLoading}
              leaderboard={leaderboard}
              tournaments={tournaments}
              participantsByTournament={participantsByTournament}
              admins={adminRoles}
              bannedUsers={bannedUsers}
              announcements={announcements}
              supportTickets={adminTickets}
              logs={adminLogs}
              onRefresh={loadAdminDashboard}
              onUpdatePlayer={handleAdminUpdatePlayer}
              onBanUser={handleAdminBanUser}
              onUnbanUser={handleAdminUnbanUser}
              onGrantAdmin={handleRootGrantAdmin}
              onRevokeAdmin={handleRootRevokeAdmin}
              onLoadParticipants={handleLoadParticipants}
              onSetTournamentStatus={handleAdminSetTournamentStatus}
              onDeleteTournament={handleAdminDeleteTournament}
              onRemoveParticipant={handleAdminRemoveParticipant}
              onCreateAnnouncement={handleAdminCreateAnnouncement}
              onUpdateAnnouncement={handleAdminUpdateAnnouncement}
              onPublishStarterNews={handleAdminPublishStarterNews}
              onToggleAnnouncementPin={handleAdminToggleAnnouncementPin}
              onDeleteAnnouncement={handleAdminDeleteAnnouncement}
              onReplySupportTicket={handleAdminReplySupportTicket}
            />
          )}
        </div>
      </main>

      {/* Mobile Android Bottom Thumb Navigation */}
      <nav
        aria-label="Основная навигация"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0E141B]/95 backdrop-blur-md border-t border-slate-800 pb-safe"
      >
        <div className={`grid ${isAdmin ? 'grid-cols-6' : 'grid-cols-5'} h-16 items-center`}>
          {mobileNavItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative min-h-[44px] h-full flex flex-col items-center justify-center gap-1 ui-press cursor-pointer ${
                  active ? 'text-[#D4A853]' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`w-6 h-0.5 rounded-full bg-[#D4A853] absolute top-1 transition-all duration-200 ${
                    active ? 'opacity-100 scale-x-100' : 'opacity-0 scale-x-0'
                  }`}
                />
                <Icon className="w-5 h-5" />
                <span className="text-[11px] font-medium leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <MatchReplayModal
        source={replaySource}
        boardTheme={extendedBoardTheme}
        pieceStyle={pieceStyle}
        isAuthenticated={Boolean(user)}
        alreadySavedMatchIds={alreadySavedMatchIds}
        onClose={() => setReplaySource(null)}
        onSaveMatchToArchive={handleSaveMatchToArchive}
        onUpdateSavedNotes={handleUpdateSavedNotes}
        onDeleteSavedGame={handleDeleteSavedGame}
      />

      <AuthModal
        open={authModalOpen}
        onClose={() => {
          setAuthModalOpen(false);
          setAuthLoading(false);
        }}
        onRegisteredName={handleRegisteredName}
      />

      <OfflineIndicator />
      <VersionUpdateBanner />
    </div>
  );
}
