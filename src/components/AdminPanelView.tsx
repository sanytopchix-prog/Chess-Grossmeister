import React, { useMemo, useState } from 'react';
import {
  Ban,
  Check,
  Edit3,
  Eye,
  EyeOff,
  History,
  LayoutDashboard,
  LifeBuoy,
  Megaphone,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Send,
  Shield,
  ShieldCheck,
  ShieldOff,
  Trash2,
  Trophy,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import type {
  AdminLogRecord,
  AdminRoleRecord,
  AnnouncementCategory,
  AnnouncementRecord,
  BannedUserRecord,
  LeaderboardEntry,
  SupportTicketRecord,
  SupportTicketStatus,
  TournamentParticipantRecord,
  TournamentRecord,
  TournamentStatus,
} from '../types/chess';
import {
  ANNOUNCEMENT_CATEGORIES,
  formatAdminActionLabel,
  formatAnnouncementCategoryLabel,
  type AdminPlayerEditDraft,
  type AnnouncementDraft,
} from '../utils/adminValidation';
import {
  formatTimeControlLabel,
  formatTournamentFormatLabel,
  formatTournamentStatusLabel,
} from '../utils/clubData';
import {
  formatSupportCategoryLabel,
  formatSupportStatusLabel,
  type SupportReplyDraft,
} from '../utils/supportValidation';

type AdminSection = 'overview' | 'players' | 'tournaments' | 'announcements' | 'support' | 'logs';

interface Props {
  currentUid: string;
  isRootOwner: boolean;
  loading: boolean;
  leaderboard: LeaderboardEntry[];
  tournaments: TournamentRecord[];
  participantsByTournament: Record<string, TournamentParticipantRecord[]>;
  admins: AdminRoleRecord[];
  bannedUsers: BannedUserRecord[];
  announcements: AnnouncementRecord[];
  supportTickets: SupportTicketRecord[];
  logs: AdminLogRecord[];
  onRefresh: () => void;
  onUpdatePlayer: (targetUid: string, draft: AdminPlayerEditDraft) => Promise<void>;
  onBanUser: (targetUid: string, targetName: string, reason: string) => Promise<void>;
  onUnbanUser: (targetUid: string, targetName: string) => Promise<void>;
  onGrantAdmin: (targetUid: string, targetName: string) => Promise<void>;
  onRevokeAdmin: (targetUid: string, targetName: string) => Promise<void>;
  onLoadParticipants: (tournamentId: string) => Promise<void>;
  onSetTournamentStatus: (tournamentId: string, title: string, status: TournamentStatus) => Promise<void>;
  onDeleteTournament: (tournamentId: string, title: string) => Promise<void>;
  onRemoveParticipant: (tournamentId: string, participantUid: string, participantName: string) => Promise<void>;
  onCreateAnnouncement: (draft: AnnouncementDraft) => Promise<void>;
  onUpdateAnnouncement: (announcementId: string, draft: AnnouncementDraft) => Promise<void>;
  onPublishStarterNews: () => Promise<void>;
  onToggleAnnouncementPin: (announcementId: string, pinned: boolean) => Promise<void>;
  onDeleteAnnouncement: (announcementId: string, title: string) => Promise<void>;
  onReplySupportTicket: (ticketId: string, subject: string, draft: SupportReplyDraft) => Promise<void>;
}

function formatDateTime(ms: number): string {
  try {
    return new Date(ms).toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const AdminPanelView: React.FC<Props> = ({
  currentUid,
  isRootOwner,
  loading,
  leaderboard,
  tournaments,
  participantsByTournament,
  admins,
  bannedUsers,
  announcements,
  supportTickets,
  logs,
  onRefresh,
  onUpdatePlayer,
  onBanUser,
  onUnbanUser,
  onGrantAdmin,
  onRevokeAdmin,
  onLoadParticipants,
  onSetTournamentStatus,
  onDeleteTournament,
  onRemoveParticipant,
  onCreateAnnouncement,
  onUpdateAnnouncement,
  onPublishStarterNews,
  onToggleAnnouncementPin,
  onDeleteAnnouncement,
  onReplySupportTicket,
}) => {
  const [section, setSection] = useState<AdminSection>('overview');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Players state
  const [playerQuery, setPlayerQuery] = useState('');
  const [editingPlayer, setEditingPlayer] = useState<LeaderboardEntry | null>(null);
  const [editDraft, setEditDraft] = useState<AdminPlayerEditDraft>({
    displayName: '',
    elo: 1100,
    puzzleRating: 1100,
    isPublic: true,
  });
  const [banTarget, setBanTarget] = useState<LeaderboardEntry | null>(null);
  const [banReason, setBanReason] = useState('');

  // Tournaments state
  const [expandedTournamentId, setExpandedTournamentId] = useState<string | null>(null);
  const [confirmDeleteTournamentId, setConfirmDeleteTournamentId] = useState<string | null>(null);

  // News state
  const [editingAnnId, setEditingAnnId] = useState<string | null>(null);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annCategory, setAnnCategory] = useState<AnnouncementCategory>('club');
  const [annPinned, setAnnPinned] = useState(true);
  const [confirmDeleteAnnId, setConfirmDeleteAnnId] = useState<string | null>(null);

  // Support inbox state
  const [supportFilter, setSupportFilter] = useState<'all' | SupportTicketStatus>('all');
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replyStatus, setReplyStatus] = useState<SupportTicketStatus>('answered');

  const bannedMap = useMemo(() => new Map(bannedUsers.map((b) => [b.uid, b])), [bannedUsers]);
  const adminUidSet = useMemo(() => new Set(admins.map((a) => a.uid)), [admins]);

  const filteredPlayers = useMemo(() => {
    const q = playerQuery.trim().toLowerCase();
    if (!q) return leaderboard;
    return leaderboard.filter(
      (p) => p.displayName.toLowerCase().includes(q) || p.uid.toLowerCase().includes(q)
    );
  }, [leaderboard, playerQuery]);

  const openTournamentsCount = useMemo(
    () => tournaments.filter((t) => t.status === 'open').length,
    [tournaments]
  );

  const openTicketsCount = useMemo(
    () => supportTickets.filter((t) => t.status === 'open').length,
    [supportTickets]
  );

  const filteredTickets = useMemo(() => {
    if (supportFilter === 'all') return supportTickets;
    return supportTickets.filter((t) => t.status === supportFilter);
  }, [supportFilter, supportTickets]);

  const runAction = async (fn: () => Promise<void>, successText: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      await fn();
      setFeedback({ kind: 'ok', text: successText });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Не удалось выполнить действие.',
      });
    } finally {
      setBusy(false);
    }
  };

  const openEditModal = (entry: LeaderboardEntry) => {
    setEditingPlayer(entry);
    setEditDraft({
      displayName: entry.displayName,
      elo: entry.elo,
      puzzleRating: entry.puzzleRating,
      isPublic: entry.isPublic !== false,
    });
  };

  const handleSavePlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlayer) return;
    await runAction(async () => {
      await onUpdatePlayer(editingPlayer.uid, editDraft);
      setEditingPlayer(null);
    }, 'Профиль игрока обновлён.');
  };

  const handleConfirmBan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!banTarget) return;
    await runAction(async () => {
      await onBanUser(banTarget.uid, banTarget.displayName, banReason);
      setBanTarget(null);
      setBanReason('');
    }, `Игрок «${banTarget.displayName}» заблокирован.`);
  };

  const resetNewsForm = () => {
    setEditingAnnId(null);
    setAnnTitle('');
    setAnnBody('');
    setAnnCategory('club');
    setAnnPinned(true);
  };

  const handleStartEditAnnouncement = (item: AnnouncementRecord) => {
    setEditingAnnId(item.announcementId);
    setAnnTitle(item.title);
    setAnnBody(item.body);
    setAnnCategory(item.category);
    setAnnPinned(item.pinned);
    setFeedback(null);
  };

  const handleSubmitAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    const draft: AnnouncementDraft = {
      title: annTitle,
      body: annBody,
      category: annCategory,
      pinned: annPinned,
    };
    if (editingAnnId) {
      await runAction(async () => {
        await onUpdateAnnouncement(editingAnnId, draft);
        resetNewsForm();
      }, 'Новость обновлена.');
    } else {
      await runAction(async () => {
        await onCreateAnnouncement(draft);
        resetNewsForm();
      }, 'Новость опубликована в клубе.');
    }
  };

  const toggleExpandTournament = async (tournamentId: string) => {
    if (expandedTournamentId === tournamentId) {
      setExpandedTournamentId(null);
      return;
    }
    setExpandedTournamentId(tournamentId);
    await onLoadParticipants(tournamentId);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#D4A853] mb-1">
            {isRootOwner ? 'Владелец клуба' : 'Администратор клуба'}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white leading-tight flex items-center gap-2.5">
            <Shield className="w-7 h-7 text-[#D4A853] shrink-0" />
            <span>Панель управления клубом</span>
          </h1>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={onRefresh}
          className="min-h-[40px] self-start lg:self-auto px-4 py-2 rounded-xl bg-[#161F29] border border-slate-700 hover:border-[#D4A853] text-xs font-semibold text-slate-200 flex items-center gap-2 transition cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          <span>Обновить данные</span>
        </button>
      </div>

      {/* Sub-navigation */}
      <div className="flex items-center gap-1 overflow-x-auto bg-[#121A23] border border-slate-800 p-1 rounded-xl">
        {(
          [
            { id: 'overview', label: 'Обзор', icon: LayoutDashboard },
            { id: 'players', label: 'Игроки', icon: Users },
            { id: 'tournaments', label: 'Турниры', icon: Trophy },
            { id: 'announcements', label: 'Новости', icon: Megaphone },
            { id: 'support', label: 'Поддержка', icon: LifeBuoy },
            { id: 'logs', label: 'Журнал', icon: History },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSection(tab.id);
                setFeedback(null);
              }}
              className={`min-h-[40px] flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 cursor-pointer ${
                active ? 'bg-[#D4A853] text-[#0E141B]' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
              {tab.id === 'support' && openTicketsCount > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono-tabular leading-none ${
                    active ? 'bg-[#0E141B] text-[#D4A853]' : 'bg-[#D4A853] text-[#0E141B]'
                  }`}
                >
                  {openTicketsCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {feedback && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-3 ${
            feedback.kind === 'ok'
              ? 'bg-emerald-950/50 border-emerald-700/50 text-emerald-200'
              : 'bg-rose-950/50 border-rose-700/50 text-rose-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="underline cursor-pointer shrink-0"
          >
            Скрыть
          </button>
        </div>
      )}

      {/* === OVERVIEW === */}
      {section === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-[#121A23] border border-slate-800 rounded-2xl p-4 sm:p-5">
              <p className="text-xs text-slate-400">Игроков в рейтинге</p>
              <p className="mt-1 font-mono-tabular text-3xl font-semibold text-white">
                {leaderboard.length}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Админов: {admins.length + 1}
              </p>
            </div>
            <div className="bg-[#121A23] border border-slate-800 rounded-2xl p-4 sm:p-5">
              <p className="text-xs text-slate-400">Турниров всего</p>
              <p className="mt-1 font-mono-tabular text-3xl font-semibold text-[#D4A853]">
                {tournaments.length}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Открыта запись: {openTournamentsCount}
              </p>
            </div>
            <div className="bg-[#121A23] border border-slate-800 rounded-2xl p-4 sm:p-5">
              <p className="text-xs text-slate-400">Новостей</p>
              <p className="mt-1 font-mono-tabular text-3xl font-semibold text-emerald-400">
                {announcements.length}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Закреплено: {announcements.filter((a) => a.pinned).length}
              </p>
            </div>
            <div className="bg-[#121A23] border border-slate-800 rounded-2xl p-4 sm:p-5">
              <p className="text-xs text-slate-400">Открытых обращений</p>
              <p className="mt-1 font-mono-tabular text-3xl font-semibold text-rose-400">
                {openTicketsCount}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Всего: {supportTickets.length} · Банов: {bannedUsers.length}
              </p>
            </div>
          </div>

          <div className="bg-[#121A23] border border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
                <History className="w-4 h-4 text-[#D4A853]" />
                <span>Последние действия</span>
              </h2>
              <button
                type="button"
                onClick={() => setSection('logs')}
                className="text-xs text-[#D4A853] hover:underline cursor-pointer"
              >
                Весь журнал
              </button>
            </div>
            {logs.length === 0 ? (
              <p className="p-5 text-sm text-slate-400">
                Журнал пока пуст. Все изменения игроков, турниров и новостей будут фиксироваться здесь.
              </p>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {logs.slice(0, 6).map((log) => (
                  <div key={log.logId} className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="text-sm text-white font-medium">
                        {formatAdminActionLabel(log.action)}
                      </p>
                      <p className="text-xs text-slate-400 mt-0.5">{log.details}</p>
                    </div>
                    <div className="text-xs text-slate-500 shrink-0 sm:text-right">
                      <p>{log.actorName}</p>
                      <p className="font-mono-tabular">{formatDateTime(log.createdAtMs)}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* === PLAYERS === */}
      {section === 'players' && (
        <div className="space-y-4">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={playerQuery}
              onChange={(e) => setPlayerQuery(e.target.value)}
              placeholder="Поиск по имени или ID игрока…"
              className="w-full min-h-[42px] pl-10 pr-4 py-2 rounded-xl bg-[#121A23] border border-slate-700 focus:border-[#D4A853] focus:outline-none text-sm text-white placeholder:text-slate-500"
            />
          </div>

          <div className="bg-[#121A23] border border-slate-800 rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-xs text-slate-400">
                    <th className="py-3 px-4 font-medium">Игрок</th>
                    <th className="py-3 px-4 font-medium">ELO / Задачи</th>
                    <th className="py-3 px-4 font-medium hidden sm:table-cell">Статус</th>
                    <th className="py-3 px-4 font-medium text-right">Действия</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {filteredPlayers.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 px-4 text-center text-sm text-slate-400">
                        Игроки не найдены.
                      </td>
                    </tr>
                  ) : (
                    filteredPlayers.map((entry) => {
                      const ban = bannedMap.get(entry.uid);
                      const isDelegatedAdmin = adminUidSet.has(entry.uid);
                      const isSelf = entry.uid === currentUid;
                      return (
                        <tr key={entry.uid} className="hover:bg-[#161F29]/50">
                          <td className="py-3 px-4">
                            <p className="text-sm font-semibold text-white flex items-center gap-1.5 flex-wrap">
                              <span>{entry.displayName}</span>
                              {isSelf && (
                                <span className="text-[11px] font-normal text-[#D4A853]">(вы)</span>
                              )}
                              {isDelegatedAdmin && (
                                <span className="text-[11px] font-medium text-emerald-400 flex items-center gap-0.5">
                                  <ShieldCheck className="w-3.5 h-3.5" /> админ
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-slate-500 font-mono-tabular truncate max-w-[200px]">
                              {entry.rankTitle} · {entry.uid}
                            </p>
                          </td>
                          <td className="py-3 px-4 font-mono-tabular text-sm">
                            <span className="text-[#D4A853] font-semibold">{entry.elo}</span>
                            <span className="text-slate-500"> / {entry.puzzleRating}</span>
                          </td>
                          <td className="py-3 px-4 hidden sm:table-cell text-xs">
                            {ban ? (
                              <span className="text-rose-400 font-medium">
                                Заблокирован: {ban.reason}
                              </span>
                            ) : entry.isPublic === false ? (
                              <span className="text-amber-300">Скрыт из рейтинга</span>
                            ) : (
                              <span className="text-emerald-400">Активен</span>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center justify-end gap-1.5 flex-wrap">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => openEditModal(entry)}
                                className="min-h-[34px] px-2.5 rounded-lg bg-[#161F29] border border-slate-700 hover:border-[#D4A853] text-xs text-slate-200 flex items-center gap-1 cursor-pointer"
                                title="Редактировать"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span className="hidden md:inline">Изменить</span>
                              </button>

                              {!isSelf && !isDelegatedAdmin && (
                                ban ? (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      runAction(
                                        () => onUnbanUser(entry.uid, entry.displayName),
                                        `Блокировка снята: ${entry.displayName}.`
                                      )
                                    }
                                    className="min-h-[34px] px-2.5 rounded-lg bg-emerald-950/60 border border-emerald-700/60 hover:border-emerald-400 text-xs text-emerald-200 flex items-center gap-1 cursor-pointer"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span className="hidden md:inline">Разблокировать</span>
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => {
                                      setBanTarget(entry);
                                      setBanReason('');
                                    }}
                                    className="min-h-[34px] px-2.5 rounded-lg bg-rose-950/50 border border-rose-800/60 hover:border-rose-400 text-xs text-rose-200 flex items-center gap-1 cursor-pointer"
                                  >
                                    <Ban className="w-3.5 h-3.5" />
                                    <span className="hidden md:inline">Бан</span>
                                  </button>
                                )
                              )}

                              {isRootOwner && !isSelf && (
                                isDelegatedAdmin ? (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() =>
                                      runAction(
                                        () => onRevokeAdmin(entry.uid, entry.displayName),
                                        `Права администратора сняты: ${entry.displayName}.`
                                      )
                                    }
                                    className="min-h-[34px] px-2.5 rounded-lg bg-[#161F29] border border-amber-700/60 hover:border-amber-400 text-xs text-amber-200 flex items-center gap-1 cursor-pointer"
                                    title="Снять права администратора"
                                  >
                                    <ShieldOff className="w-3.5 h-3.5" />
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled={busy || Boolean(ban)}
                                    onClick={() =>
                                      runAction(
                                        () => onGrantAdmin(entry.uid, entry.displayName),
                                        `Выданы права администратора: ${entry.displayName}.`
                                      )
                                    }
                                    className="min-h-[34px] px-2.5 rounded-lg bg-[#161F29] border border-slate-700 hover:border-emerald-400 text-xs text-slate-200 flex items-center gap-1 cursor-pointer disabled:opacity-40"
                                    title="Назначить администратором"
                                  >
                                    <ShieldCheck className="w-3.5 h-3.5" />
                                  </button>
                                )
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {editingPlayer && (
            <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
              <form
                onSubmit={handleSavePlayer}
                className="w-full max-w-md bg-[#121A23] border border-slate-700 rounded-2xl p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-2xl font-bold text-white">
                    Редактировать игрока
                  </h3>
                  <button
                    type="button"
                    onClick={() => setEditingPlayer(null)}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">Имя в рейтинге (2–40)</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={40}
                    value={editDraft.displayName}
                    onChange={(e) => setEditDraft((d) => ({ ...d, displayName: e.target.value }))}
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0E141B] border border-slate-700 focus:border-[#D4A853] focus:outline-none text-sm text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">ELO (400–3500)</label>
                    <input
                      type="number"
                      min={400}
                      max={3500}
                      value={editDraft.elo}
                      onChange={(e) => setEditDraft((d) => ({ ...d, elo: Number(e.target.value) }))}
                      className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0E141B] border border-slate-700 focus:border-[#D4A853] focus:outline-none text-sm font-mono-tabular text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Задачи (400–3500)</label>
                    <input
                      type="number"
                      min={400}
                      max={3500}
                      value={editDraft.puzzleRating}
                      onChange={(e) =>
                        setEditDraft((d) => ({ ...d, puzzleRating: Number(e.target.value) }))
                      }
                      className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0E141B] border border-slate-700 focus:border-[#D4A853] focus:outline-none text-sm font-mono-tabular text-white"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setEditDraft((d) => ({ ...d, isPublic: !d.isPublic }))}
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0E141B] border border-slate-700 text-xs font-semibold flex items-center justify-between text-slate-200 cursor-pointer"
                >
                  <span>Показывать в общем рейтинге</span>
                  {editDraft.isPublic ? (
                    <span className="flex items-center gap-1 text-emerald-400">
                      <Eye className="w-4 h-4" /> Да
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-amber-300">
                      <EyeOff className="w-4 h-4" /> Скрыт
                    </span>
                  )}
                </button>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingPlayer(null)}
                    className="min-h-[40px] px-4 rounded-xl bg-[#161F29] border border-slate-700 text-xs font-semibold text-slate-300 cursor-pointer"
                  >
                    Отмена
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[40px] px-5 rounded-xl bg-[#D4A853] text-[#0E141B] text-xs font-semibold hover:brightness-110 cursor-pointer"
                  >
                    Сохранить
                  </button>
                </div>
              </form>
            </div>
          )}

          {banTarget && (
            <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
              <form
                onSubmit={handleConfirmBan}
                className="w-full max-w-md bg-[#121A23] border border-rose-900/70 rounded-2xl p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-2xl font-bold text-white">
                    Блокировка игрока
                  </h3>
                  <button
                    type="button"
                    onClick={() => setBanTarget(null)}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <p className="text-xs text-slate-300">
                  Игрок <strong className="text-white">{banTarget.displayName}</strong> не сможет создавать турниры, отправлять заявки в друзья и обновлять рейтинг до снятия блокировки.
                </p>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Причина (3–200 символов)</label>
                  <textarea
                    required
                    minLength={3}
                    maxLength={200}
                    rows={3}
                    value={banReason}
                    onChange={(e) => setBanReason(e.target.value)}
                    placeholder="Например: нарушение правил поведения в чате"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#0E141B] border border-slate-700 focus:border-rose-400 focus:outline-none text-sm text-white placeholder:text-slate-500"
                  />
                </div>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setBanTarget(null)}
                    className="min-h-[40px] px-4 rounded-xl bg-[#161F29] border border-slate-700 text-xs font-semibold text-slate-300 cursor-pointer"
                  >
                    Отмена
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="min-h-[40px] px-5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    Заблокировать
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* === TOURNAMENTS === */}
      {section === 'tournaments' && (
        <div className="space-y-3">
          {tournaments.length === 0 ? (
            <div className="bg-[#121A23] border border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-400">
              Турниры пока не созданы.
            </div>
          ) : (
            tournaments.map((t) => {
              const expanded = expandedTournamentId === t.tournamentId;
              const participants = participantsByTournament[t.tournamentId] || [];
              return (
                <div
                  key={t.tournamentId}
                  className="bg-[#121A23] border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3"
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base font-semibold text-white">{t.title}</h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {formatTournamentFormatLabel(t.format)} · {formatTimeControlLabel(t.timeControl)} · {t.startDate} · Организатор: {t.creatorName}
                      </p>
                      <p className="text-xs text-[#D4A853] mt-1">
                        Статус: {formatTournamentStatusLabel(t.status)}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      <select
                        value={t.status}
                        disabled={busy}
                        onChange={(e) =>
                          runAction(
                            () =>
                              onSetTournamentStatus(
                                t.tournamentId,
                                t.title,
                                e.target.value as TournamentStatus
                              ),
                            `Статус турнира «${t.title}» обновлён.`
                          )
                        }
                        className="min-h-[38px] px-3 rounded-lg bg-[#0E141B] border border-slate-700 text-xs text-slate-200 focus:border-[#D4A853] focus:outline-none cursor-pointer"
                      >
                        <option value="open">Открыта регистрация</option>
                        <option value="active">Идёт сейчас</option>
                        <option value="finished">Завершён</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => toggleExpandTournament(t.tournamentId)}
                        className="min-h-[38px] px-3 rounded-lg bg-[#161F29] border border-slate-700 hover:border-slate-500 text-xs text-slate-200 cursor-pointer"
                      >
                        {expanded ? 'Скрыть участников' : 'Участники'}
                      </button>

                      {confirmDeleteTournamentId === t.tournamentId ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runAction(async () => {
                                await onDeleteTournament(t.tournamentId, t.title);
                                setConfirmDeleteTournamentId(null);
                              }, `Турнир «${t.title}» удалён.`)
                            }
                            className="min-h-[38px] px-3 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            Подтвердить
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteTournamentId(null)}
                            className="min-h-[38px] px-2.5 rounded-lg bg-[#161F29] border border-slate-700 text-xs text-slate-300 cursor-pointer"
                          >
                            Отмена
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteTournamentId(t.tournamentId)}
                          className="min-h-[38px] px-2.5 rounded-lg bg-rose-950/50 border border-rose-800/60 hover:border-rose-400 text-rose-200 cursor-pointer"
                          title="Удалить турнир"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>

                  {expanded && (
                    <div className="border-t border-slate-800 pt-3">
                      {participants.length === 0 ? (
                        <p className="text-xs text-slate-400">В турнире пока нет участников.</p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {participants.map((p) => (
                            <div
                              key={p.uid}
                              className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#0E141B] border border-slate-800"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-white truncate">
                                  {p.displayName}
                                </p>
                                <p className="text-[11px] font-mono-tabular text-[#D4A853]">
                                  {p.elo} ELO
                                </p>
                              </div>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  runAction(
                                    () =>
                                      onRemoveParticipant(t.tournamentId, p.uid, p.displayName),
                                    `Игрок «${p.displayName}» исключён из турнира.`
                                  )
                                }
                                className="min-h-[32px] px-2 rounded-lg text-rose-300 hover:bg-rose-950/60 cursor-pointer"
                                title="Исключить"
                              >
                                <UserMinus className="w-4 h-4" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* === NEWS === */}
      {section === 'announcements' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
          <form
            onSubmit={handleSubmitAnnouncement}
            className="lg:col-span-2 bg-[#121A23] border border-slate-800 rounded-2xl p-5 space-y-4 h-fit"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-2xl font-bold text-white">
                {editingAnnId ? 'Редактировать новость' : 'Новая публикация'}
              </h2>
              {editingAnnId && (
                <button
                  type="button"
                  onClick={resetNewsForm}
                  className="text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Отмена
                </button>
              )}
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Рубрика</label>
              <select
                value={annCategory}
                onChange={(e) => setAnnCategory(e.target.value as AnnouncementCategory)}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0E141B] border border-slate-700 focus:border-[#D4A853] focus:outline-none text-sm text-white cursor-pointer"
              >
                {ANNOUNCEMENT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {formatAnnouncementCategoryLabel(cat)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Заголовок (3–80 символов)</label>
              <input
                type="text"
                required
                minLength={3}
                maxLength={80}
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="Например: Открытый блиц в субботу"
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0E141B] border border-slate-700 focus:border-[#D4A853] focus:outline-none text-sm text-white placeholder:text-slate-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Текст (5–500 символов)</label>
              <textarea
                required
                minLength={5}
                maxLength={500}
                rows={5}
                value={annBody}
                onChange={(e) => setAnnBody(e.target.value)}
                placeholder="Коротко расскажите о событии, обновлении или совете для игроков…"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#0E141B] border border-slate-700 focus:border-[#D4A853] focus:outline-none text-sm text-white placeholder:text-slate-500"
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={annPinned}
                onChange={(e) => setAnnPinned(e.target.checked)}
                className="accent-[#D4A853]"
              />
              <span>Закрепить вверху раздела «Клуб»</span>
            </label>
            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={busy}
                className="flex-1 min-h-[42px] rounded-xl bg-[#D4A853] text-[#0E141B] text-xs font-semibold hover:brightness-110 transition cursor-pointer disabled:opacity-50"
              >
                {editingAnnId ? 'Сохранить изменения' : 'Опубликовать'}
              </button>
              {editingAnnId && (
                <button
                  type="button"
                  onClick={resetNewsForm}
                  className="min-h-[42px] px-4 rounded-xl bg-[#161F29] border border-slate-700 text-xs font-semibold text-slate-300 cursor-pointer"
                >
                  Отмена
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-3 space-y-3">
            {announcements.length === 0 ? (
              <div className="bg-[#121A23] border border-slate-800 rounded-2xl p-8 text-center space-y-4">
                <p className="text-sm text-slate-400">
                  Новостей пока нет. Напишите первую публикацию слева или добавьте стартовую подборку из 3 заметок.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runAction(onPublishStarterNews, 'Стартовые новости клуба опубликованы.')
                  }
                  className="min-h-[42px] px-5 rounded-xl bg-[#161F29] border border-[#D4A853]/60 hover:border-[#D4A853] text-xs font-semibold text-[#D4A853] inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" />
                  <span>Опубликовать стартовые новости</span>
                </button>
              </div>
            ) : (
              announcements.map((a) => {
                const isEditing = editingAnnId === a.announcementId;
                return (
                  <div
                    key={a.announcementId}
                    className={`bg-[#121A23] border rounded-2xl p-5 space-y-2 ${
                      isEditing ? 'border-[#D4A853]' : 'border-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-[#D4A853] mb-0.5">
                          {formatAnnouncementCategoryLabel(a.category)}
                        </p>
                        <h3 className="text-base font-semibold text-white flex items-center gap-1.5">
                          {a.pinned && <Pin className="w-4 h-4 text-[#D4A853] shrink-0" />}
                          <span>{a.title}</span>
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {a.authorName} · {formatDateTime(a.createdAtMs)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleStartEditAnnouncement(a)}
                          className="min-h-[34px] px-2.5 rounded-lg bg-[#161F29] border border-slate-700 hover:border-[#D4A853] text-slate-200 cursor-pointer"
                          title="Редактировать"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            runAction(
                              () => onToggleAnnouncementPin(a.announcementId, !a.pinned),
                              a.pinned ? 'Новость откреплена.' : 'Новость закреплена.'
                            )
                          }
                          className={`min-h-[34px] px-2.5 rounded-lg border text-xs cursor-pointer ${
                            a.pinned
                              ? 'bg-[#D4A853]/15 border-[#D4A853]/60 text-[#D4A853]'
                              : 'bg-[#161F29] border-slate-700 text-slate-300'
                          }`}
                          title="Закрепить / открепить"
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>

                        {confirmDeleteAnnId === a.announcementId ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                runAction(async () => {
                                  await onDeleteAnnouncement(a.announcementId, a.title);
                                  if (editingAnnId === a.announcementId) resetNewsForm();
                                  setConfirmDeleteAnnId(null);
                                }, 'Новость удалена.')
                              }
                              className="min-h-[34px] px-2.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                            >
                              Да
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteAnnId(null)}
                              className="min-h-[34px] px-2 rounded-lg bg-[#161F29] border border-slate-700 text-xs text-slate-300 cursor-pointer"
                            >
                              Нет
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteAnnId(a.announcementId)}
                            className="min-h-[34px] px-2.5 rounded-lg bg-rose-950/50 border border-rose-800/60 hover:border-rose-400 text-rose-200 cursor-pointer"
                            title="Удалить"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="text-sm text-slate-300 whitespace-pre-line">{a.body}</p>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* === SUPPORT INBOX === */}
      {section === 'support' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'all', label: `Все (${supportTickets.length})` },
                { id: 'open', label: `Открыто (${openTicketsCount})` },
                {
                  id: 'answered',
                  label: `Есть ответ (${supportTickets.filter((t) => t.status === 'answered').length})`,
                },
                {
                  id: 'closed',
                  label: `Закрыто (${supportTickets.filter((t) => t.status === 'closed').length})`,
                },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setSupportFilter(f.id)}
                className={`min-h-[36px] px-3 rounded-lg border text-xs font-semibold cursor-pointer ui-press ${
                  supportFilter === f.id
                    ? 'bg-[#D4A853]/15 border-[#D4A853] text-[#D4A853]'
                    : 'bg-[#121A23] border-slate-800 text-slate-300 hover:border-slate-600'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredTickets.length === 0 ? (
            <div className="bg-[#121A23] border border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-400">
              Обращений в этой категории пока нет.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredTickets.map((ticket) => {
                const expanded = activeTicketId === ticket.ticketId;
                const badgeClass =
                  ticket.status === 'answered'
                    ? 'text-emerald-300 bg-emerald-950/50 border-emerald-700/60'
                    : ticket.status === 'closed'
                      ? 'text-slate-400 bg-slate-900 border-slate-700'
                      : 'text-[#D4A853] bg-[#D4A853]/10 border-[#D4A853]/40';

                return (
                  <div
                    key={ticket.ticketId}
                    className={`bg-[#121A23] border rounded-2xl p-5 space-y-3 ${
                      expanded ? 'border-[#D4A853]/70' : 'border-slate-800'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-slate-400">
                          {formatSupportCategoryLabel(ticket.category)} · {ticket.displayName}
                          {ticket.email ? ` (${ticket.email})` : ''} · {formatDateTime(ticket.createdAtMs)}
                        </p>
                        <h3 className="text-base font-semibold text-white mt-0.5 break-words">
                          {ticket.subject}
                        </h3>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold ${badgeClass}`}>
                          {formatSupportStatusLabel(ticket.status)}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (expanded) {
                              setActiveTicketId(null);
                            } else {
                              setActiveTicketId(ticket.ticketId);
                              setReplyText(ticket.adminReply || '');
                              setReplyStatus(ticket.status === 'closed' ? 'closed' : 'answered');
                            }
                          }}
                          className="min-h-[34px] px-3 rounded-lg bg-[#161F29] border border-slate-700 hover:border-[#D4A853] text-xs font-semibold text-slate-200 cursor-pointer"
                        >
                          {expanded ? 'Свернуть' : ticket.adminReply ? 'Изменить ответ' : 'Ответить'}
                        </button>
                      </div>
                    </div>

                    <p className="text-sm text-slate-300 whitespace-pre-line break-words">
                      {ticket.message}
                    </p>

                    {ticket.adminReply && !expanded && (
                      <div className="p-3 rounded-xl bg-emerald-950/30 border border-emerald-800/40 text-xs text-slate-200">
                        <p className="font-semibold text-emerald-300 mb-1">
                          Ответ ({ticket.adminReplierName || 'Администрация'}):
                        </p>
                        <p className="whitespace-pre-line break-words">{ticket.adminReply}</p>
                      </div>
                    )}

                    {expanded && (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          await runAction(async () => {
                            await onReplySupportTicket(ticket.ticketId, ticket.subject, {
                              status: replyStatus,
                              adminReply: replyText,
                            });
                            setActiveTicketId(null);
                          }, 'Ответ по обращению сохранён.');
                        }}
                        className="pt-3 border-t border-slate-800 space-y-3"
                      >
                        <div className="flex flex-wrap items-center gap-3">
                          <label className="text-xs text-slate-400">Статус:</label>
                          <select
                            value={replyStatus}
                            onChange={(e) => setReplyStatus(e.target.value as SupportTicketStatus)}
                            className="min-h-[36px] px-3 rounded-lg bg-[#0E141B] border border-slate-700 text-xs text-white focus:border-[#D4A853] focus:outline-none cursor-pointer"
                          >
                            <option value="open">Открыто</option>
                            <option value="answered">Есть ответ</option>
                            <option value="closed">Закрыто</option>
                          </select>
                        </div>

                        <textarea
                          rows={3}
                          maxLength={1000}
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder="Напишите ответ пользователю…"
                          className="w-full px-3.5 py-2.5 rounded-xl bg-[#0E141B] border border-slate-700 focus:border-[#D4A853] focus:outline-none text-sm text-white placeholder:text-slate-500"
                        />

                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveTicketId(null)}
                            className="min-h-[38px] px-4 rounded-xl bg-[#161F29] border border-slate-700 text-xs font-semibold text-slate-300 cursor-pointer"
                          >
                            Отмена
                          </button>
                          <button
                            type="submit"
                            disabled={busy}
                            className="min-h-[38px] px-4 rounded-xl bg-[#D4A853] text-[#0E141B] text-xs font-semibold flex items-center gap-1.5 hover:brightness-110 cursor-pointer disabled:opacity-60"
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>Сохранить ответ</span>
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* === AUDIT LOGS === */}
      {section === 'logs' && (
        <div className="bg-[#121A23] border border-slate-800 rounded-2xl overflow-hidden">
          {logs.length === 0 ? (
            <p className="p-8 text-center text-sm text-slate-400">Записей в журнале пока нет.</p>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {logs.map((log) => (
                <div
                  key={log.logId}
                  className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-sm font-medium text-white">
                      {formatAdminActionLabel(log.action)}
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">{log.details}</p>
                  </div>
                  <div className="text-xs text-slate-500 shrink-0 sm:text-right">
                    <p>{log.actorName}</p>
                    <p className="font-mono-tabular">{formatDateTime(log.createdAtMs)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
