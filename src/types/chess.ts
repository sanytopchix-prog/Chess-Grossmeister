export type AppTab = 'play' | 'teachers' | 'puzzles' | 'club' | 'leaderboard' | 'support' | 'admin';

export type BoardTheme = 'walnut' | 'emerald' | 'slate';

export type ExtendedBoardTheme =
  | 'walnut'
  | 'emerald'
  | 'slate'
  | 'wood_classic'
  | 'ocean'
  | 'graphite'
  | 'royal';

export type PieceStyle = 'classic' | 'neo' | 'outline' | 'royal';

export type GameVariant =
  | 'classic'
  | 'chess960'
  | 'three_check'
  | 'handicap_q'
  | 'handicap_r'
  | 'handicap_n';

export type TimeControlId =
  | 'bullet_1'
  | 'bullet_2_1'
  | 'blitz_3'
  | 'blitz_3_2'
  | 'blitz_5'
  | 'rapid_10'
  | 'rapid_15_10'
  | 'classical_30'
  | 'unlimited';

export interface BotProfile {
  id: string;
  name: string;
  title: string;
  elo: number;
  style: string;
  description: string;
  depth: number;
  mistakeChance: number;
  imageUrl?: string;
  accentHex: string;
  kind: 'bot';
}

export interface TeacherProfile {
  id: string;
  name: string;
  title: string;
  elo: number;
  specialty: string;
  bio: string;
  depth: number;
  mistakeChance: number;
  imageUrl?: string;
  accentHex: string;
  kind: 'teacher';
}

export interface LessonStep {
  prompt: string;
  expectedMoveUci: string; // e.g., "e2e4" or "e7e8q"
  replyMoveUci?: string; // automatic opponent move after player plays expected move
  successNote: string;
}

export interface ChessLesson {
  id: string;
  teacherId: string;
  title: string;
  category: 'Дебют' | 'Тактика' | 'Эндшпиль';
  difficulty: 'Начальный' | 'Средний' | 'Продвинутый';
  xpReward: number;
  initialFen: string;
  intro: string;
  steps: LessonStep[];
}

export type PuzzleBucket = 'daily' | 'standard' | 'weekly' | 'monthly';

export interface ChessPuzzle {
  id: string;
  bucket: PuzzleBucket;
  title: string;
  theme: string;
  rating: number;
  fen: string;
  solutionUci: string[]; // Alternating player move, opponent reply, player move...
  hint: string;
  explanation: string;
}

export interface CoachHint {
  from: string;
  to: string;
  san: string;
  reason: string;
}

export interface LeaderboardEntry {
  uid: string;
  displayName: string;
  rankTitle: string;
  elo: number;
  puzzleRating: number;
  wins: number;
  losses: number;
  draws: number;
  puzzlesSolved: number;
  weeklySolved: number;
  monthlySolved: number;
  isPublic: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProgress {
  uid: string;
  displayName: string;
  email: string;
  elo: number;
  puzzleRating: number;
  wins: number;
  losses: number;
  draws: number;
  solvedPuzzleIds: string[];
  completedLessonIds: string[];
  weeklyPeriodKey: string;
  weeklySolvedIds: string[];
  monthlyPeriodKey: string;
  monthlySolvedIds: string[];
  boardTheme: BoardTheme;
  soundEnabled: boolean;
}

export interface MatchRecord {
  matchId: string;
  uid: string;
  opponentId: string;
  opponentName: string;
  opponentElo: number;
  mode: 'bot' | 'teacher' | 'online';
  result: 'win' | 'loss' | 'draw';
  playerColor: 'w' | 'b';
  movesCount: number;
  eloDelta: number;
  pgn: string;
  createdAtMs: number;
}

export interface OnlinePlayerInfo {
  name: string;
  elo: number;
  uid: string | null;
  connected: boolean;
}

export interface OnlineChatMessage {
  id: string;
  senderName: string;
  senderColor: 'w' | 'b';
  text: string;
  timestampMs: number;
}

export interface OnlineRoomSummary {
  roomId: string;
  hostName: string;
  hostElo: number;
  hostColor: 'w' | 'b';
  timeControl: TimeControlId;
  createdAtMs: number;
}

export interface OnlineGameState {
  roomId: string;
  gameNumber: number;
  status: 'waiting' | 'playing' | 'finished';
  isPublic: boolean;
  timeControl: TimeControlId;
  yourColor: 'w' | 'b';
  fen: string;
  pgn: string;
  history: string[];
  lastMove: { from: string; to: string } | null;
  turn: 'w' | 'b';
  white: OnlinePlayerInfo | null;
  black: OnlinePlayerInfo | null;
  whiteTimeMs: number | null;
  blackTimeMs: number | null;
  incrementSeconds?: number;
  serverNowMs: number;
  turnStartedAtMs: number | null;
  drawOfferedBy: 'w' | 'b' | null;
  rematchOfferedBy: 'w' | 'b' | null;
  result: {
    winner: 'w' | 'b' | 'draw';
    reason: string;
  } | null;
  chat: OnlineChatMessage[];
}

export interface MatchmakingQueueStats {
  blitz_5: number;
  rapid_10: number;
  unlimited: number;
  total: number;
  byControl?: Partial<Record<TimeControlId, number>>;
}

export type FriendshipStatus = 'pending' | 'accepted';

export interface FriendshipRecord {
  friendshipId: string;
  users: [string, string];
  requesterUid: string;
  recipientUid: string;
  requesterName: string;
  recipientName: string;
  status: FriendshipStatus;
  createdAtMs: number;
  updatedAtMs: number;
}

export type TournamentFormat = 'arena' | 'swiss' | 'round_robin';
export type TournamentStatus = 'open' | 'active' | 'finished';

export interface TournamentRecord {
  tournamentId: string;
  title: string;
  description: string;
  creatorUid: string;
  creatorName: string;
  timeControl: TimeControlId;
  format: TournamentFormat;
  maxPlayers: number;
  startDate: string;
  status: TournamentStatus;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface TournamentParticipantRecord {
  uid: string;
  displayName: string;
  elo: number;
  joinedAtMs: number;
}

export interface SavedGameRecord {
  gameId: string;
  uid: string;
  title: string;
  whiteName: string;
  blackName: string;
  result: 'win' | 'loss' | 'draw';
  pgn: string;
  notes: string;
  sourceMatchId: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface AdminRoleRecord {
  uid: string;
  displayName: string;
  grantedByUid: string;
  createdAtMs: number;
}

export interface BannedUserRecord {
  uid: string;
  displayName: string;
  reason: string;
  bannedByUid: string;
  bannedByName: string;
  createdAtMs: number;
}

export type AnnouncementCategory = 'club' | 'tournament' | 'update' | 'guide';

export interface AnnouncementRecord {
  announcementId: string;
  title: string;
  body: string;
  category: AnnouncementCategory;
  pinned: boolean;
  authorUid: string;
  authorName: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export type AdminLogAction =
  | 'update_player'
  | 'toggle_visibility'
  | 'ban_user'
  | 'unban_user'
  | 'update_tournament'
  | 'delete_tournament'
  | 'remove_participant'
  | 'create_announcement'
  | 'update_announcement'
  | 'delete_announcement'
  | 'grant_admin'
  | 'revoke_admin'
  | 'reply_support_ticket'
  | 'update_support_ticket';

export interface AdminLogRecord {
  logId: string;
  actorUid: string;
  actorName: string;
  action: AdminLogAction;
  targetId: string;
  details: string;
  createdAtMs: number;
}

export type SupportTicketCategory = 'bug' | 'account' | 'feature' | 'other';
export type SupportTicketStatus = 'open' | 'answered' | 'closed';

export interface SupportTicketRecord {
  ticketId: string;
  uid: string;
  displayName: string;
  email: string;
  category: SupportTicketCategory;
  subject: string;
  message: string;
  status: SupportTicketStatus;
  adminReply: string;
  adminReplierName: string;
  createdAtMs: number;
  updatedAtMs: number;
}
