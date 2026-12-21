import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  Calendar,
  Check,
  Megaphone,
  Pin,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Trophy,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ClubNewsSection } from './ClubNewsSection';
import type {
  AnnouncementRecord,
  FriendshipRecord,
  LeaderboardEntry,
  SavedGameRecord,
  TimeControlId,
  TournamentFormat,
  TournamentParticipantRecord,
  TournamentRecord,
} from '../types/chess';
import {
  formatTimeControlLabel,
  formatTournamentFormatLabel,
  formatTournamentStatusLabel,
  getFriendshipWithPlayer,
  type TournamentDraft,
} from '../utils/clubData';

type ClubSection = 'news' | 'tournaments' | 'friends' | 'archive';

interface Props {
  isAuthenticated: boolean;
  authLoading: boolean;
  currentUid: string | null;
  playerName: string;
  playerElo: number;
  leaderboard: LeaderboardEntry[];
  friendships: FriendshipRecord[];
  tournaments: TournamentRecord[];
  tournamentsLoading: boolean;
  savedGames: SavedGameRecord[];
  savedGamesLoading: boolean;
  participantsByTournament: Record<string, TournamentParticipantRecord[]>;
  announcements?: AnnouncementRecord[];
  announcementsLoading?: boolean;
  onSignIn: () => void;
  onRefreshTournaments: () => void;
  onCreateTournament: (draft: TournamentDraft) => Promise<void>;
  onLoadParticipants: (tournamentId: string) => Promise<void>;
  onJoinTournament: (tournamentId: string) => Promise<void>;
  onLeaveTournament: (tournamentId: string) => Promise<void>;
  onTransitionTournament: (tournamentId: string, nextStatus: 'active' | 'finished') => Promise<void>;
  onSendFriendRequest: (entry: LeaderboardEntry) => Promise<void>;
  onAcceptFriendRequest: (friendshipId: string) => Promise<void>;
  onRemoveFriendship: (friendshipId: string) => Promise<void>;
  onOpenSavedGame: (game: SavedGameRecord) => void;
  onDeleteSavedGame: (gameId: string) => Promise<void>;
}

function getDefaultDate(): string {
  const d = new Date(Date.now() + 86400_000 * 3);
  return d.toISOString().slice(0, 10);
}

function formatClubError(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : '';
  if (!raw) return fallback;
  if (raw.startsWith('{') && raw.includes('"error"')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed.error && /permission/i.test(parsed.error)) {
        return 'Недостаточно прав для действия. Обновите страницу или проверьте, что профиль клуба синхронизирован.';
      }
      if (parsed.error) return parsed.error;
    } catch {
      // fall through
    }
  }
  return raw;
}

export const ClubHubView: React.FC<Props> = ({
  isAuthenticated,
  authLoading,
  currentUid,
  leaderboard,
  friendships,
  tournaments,
  tournamentsLoading,
  savedGames,
  savedGamesLoading,
  participantsByTournament,
  announcements = [],
  announcementsLoading = false,
  onSignIn,
  onRefreshTournaments,
  onCreateTournament,
  onLoadParticipants,
  onJoinTournament,
  onLeaveTournament,
  onTransitionTournament,
  onSendFriendRequest,
  onAcceptFriendRequest,
  onRemoveFriendship,
  onOpenSavedGame,
  onDeleteSavedGame,
}) => {
  const [section, setSection] = useState<ClubSection>('tournaments');
  const [selectedTournamentId, setSelectedTournamentId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [format, setFormat] = useState<TournamentFormat>('arena');
  const [timeControl, setTimeControl] = useState<TimeControlId>('rapid_10');
  const [maxPlayers, setMaxPlayers] = useState(16);
  const [startDate, setStartDate] = useState<string>(() => getDefaultDate());

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (selectedTournamentId) {
      onLoadParticipants(selectedTournamentId).catch(() => {});
    }
  }, [selectedTournamentId, onLoadParticipants]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('create_t');
    setFeedback(null);
    try {
      await onCreateTournament({
        title,
        description,
        format,
        timeControl,
        maxPlayers,
        startDate,
      });
      setTitle('');
      setDescription('');
      setShowCreateForm(false);
      setFeedback({ kind: 'ok', text: 'Турнир создан и опубликован в клубе.' });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: formatClubError(err, 'Не удалось создать турнир.'),
      });
    } finally {
      setBusyAction(null);
    }
  };

  const incomingRequests = friendships.filter(
    (f) => f.status === 'pending' && f.recipientUid === currentUid
  );
  const outgoingRequests = friendships.filter(
    (f) => f.status === 'pending' && f.requesterUid === currentUid
  );
  const acceptedFriends = friendships.filter((f) => f.status === 'accepted');

  const leaderboardMap = new Map(leaderboard.map((e) => [e.uid, e]));

  const selectedTournament =
    tournaments.find((t) => t.tournamentId === selectedTournamentId) || null;
  const selectedParticipants = selectedTournament
    ? participantsByTournament[selectedTournament.tournamentId] || []
    : [];
  const amJoinedSelected = Boolean(
    currentUid && selectedParticipants.some((p) => p.uid === currentUid)
  );
  const amCreatorSelected = Boolean(
    currentUid && selectedTournament && selectedTournament.creatorUid === currentUid
  );
  const pinnedAnnouncement = announcements.find((a) => a.pinned) || null;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#D4A853]">Сообщество клуба</p>
          <h1 className="font-display text-3xl font-bold text-white text-balance">
            Новости, турниры и друзья
          </h1>
        </div>

        <div className="grid grid-cols-4 sm:flex items-center gap-1 w-full sm:w-auto p-1 rounded-xl bg-[#161F29] border border-slate-800">
          {(
            [
              { id: 'news', label: 'Новости', icon: Megaphone },
              { id: 'tournaments', label: 'Турниры', icon: Trophy },
              {
                id: 'friends',
                label: incomingRequests.length > 0 ? `Друзья (${incomingRequests.length})` : 'Друзья',
                icon: Users,
              },
              { id: 'archive', label: 'Архив', icon: Bookmark },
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
                className={`min-h-[40px] flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 px-1.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold ui-press whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'bg-[#D4A853] text-[#0E141B]' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {section !== 'news' && pinnedAnnouncement && (
        <button
          type="button"
          onClick={() => {
            setSection('news');
            setFeedback(null);
          }}
          className="w-full text-left px-4 py-3 rounded-2xl border bg-[#D4A853]/10 border-[#D4A853]/40 hover:border-[#D4A853] transition flex items-center justify-between gap-3 cursor-pointer"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Pin className="w-4 h-4 text-[#D4A853] shrink-0" />
            <span className="text-sm font-semibold text-white truncate">
              {pinnedAnnouncement.title}
            </span>
          </div>
          <span className="text-xs font-semibold text-[#D4A853] whitespace-nowrap shrink-0">
            Все новости →
          </span>
        </button>
      )}

      {/* === NEWS === */}
      {section === 'news' && (
        <div key="news" className="animate-subpanel-in">
          <ClubNewsSection
            announcements={announcements}
            loading={announcementsLoading}
            onRefresh={onRefreshTournaments}
          />
        </div>
      )}

      {feedback && (
        <div
          className={`px-4 py-2.5 rounded-xl border text-xs flex items-center justify-between gap-3 animate-subpanel-in ${
            feedback.kind === 'ok'
              ? 'bg-emerald-950/50 border-emerald-700/50 text-emerald-200'
              : 'bg-rose-950/50 border-rose-700/50 text-rose-200'
          }`}
        >
          <span className="break-words min-w-0">{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="underline cursor-pointer shrink-0"
          >
            Скрыть
          </button>
        </div>
      )}

      {/* === TOURNAMENTS === */}
      {section === 'tournaments' && (
        <div key="tournaments" className="space-y-4 animate-subpanel-in">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-300">
              Открытых и прошедших турниров: <span className="font-mono-tabular text-white font-semibold">{tournaments.length}</span>
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onRefreshTournaments}
                className="min-h-[40px] px-3 rounded-xl bg-[#161F29] border border-slate-700 hover:border-slate-500 text-xs font-semibold text-slate-200 flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Обновить</span>
              </button>
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => setShowCreateForm((v) => !v)}
                  className="min-h-[40px] px-4 rounded-xl bg-[#D4A853] text-[#0E141B] hover:brightness-110 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {showCreateForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                  <span>{showCreateForm ? 'Скрыть форму' : 'Создать турнир'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={onSignIn}
                  className="min-h-[40px] px-4 rounded-xl bg-[#D4A853] text-[#0E141B] hover:brightness-110 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Войти для создания
                </button>
              )}
            </div>
          </div>

          {showCreateForm && isAuthenticated && (
            <form
              onSubmit={handleCreateSubmit}
              className="bg-[#161F29] border border-[#D4A853]/40 rounded-2xl p-5 space-y-4 animate-panel-in"
            >
              <h2 className="font-display text-xl font-bold text-white">Новый турнир клуба</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="t-title" className="block text-xs font-medium text-slate-300">
                    Название (3–60 символов)
                  </label>
                  <input
                    id="t-title"
                    type="text"
                    required
                    minLength={3}
                    maxLength={60}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Например: Вечерний блиц клуба"
                    className="w-full min-h-[42px] rounded-xl bg-[#0E141B] border border-slate-700 px-3 text-sm text-white focus:outline-none focus:border-[#D4A853]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="t-date" className="block text-xs font-medium text-slate-300">
                    Дата старта
                  </label>
                  <input
                    id="t-date"
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full min-h-[42px] rounded-xl bg-[#0E141B] border border-slate-700 px-3 text-sm text-white focus:outline-none focus:border-[#D4A853]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="t-desc" className="block text-xs font-medium text-slate-300">
                  Описание (необязательно)
                </label>
                <input
                  id="t-desc"
                  type="text"
                  maxLength={240}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Правила, регламент или пожелания участникам"
                  className="w-full min-h-[42px] rounded-xl bg-[#0E141B] border border-slate-700 px-3 text-sm text-white focus:outline-none focus:border-[#D4A853]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="t-format" className="block text-xs font-medium text-slate-300">
                    Формат
                  </label>
                  <select
                    id="t-format"
                    value={format}
                    onChange={(e) => setFormat(e.target.value as TournamentFormat)}
                    className="w-full min-h-[42px] rounded-xl bg-[#0E141B] border border-slate-700 px-3 text-sm text-white focus:outline-none focus:border-[#D4A853]"
                  >
                    <option value="arena">Арена</option>
                    <option value="swiss">Швейцарская система</option>
                    <option value="round_robin">Круговая система</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="t-tc" className="block text-xs font-medium text-slate-300">
                    Контроль времени
                  </label>
                  <select
                    id="t-tc"
                    value={timeControl}
                    onChange={(e) => setTimeControl(e.target.value as TimeControlId)}
                    className="w-full min-h-[42px] rounded-xl bg-[#0E141B] border border-slate-700 px-3 text-sm text-white focus:outline-none focus:border-[#D4A853]"
                  >
                    <option value="blitz_5">5 мин</option>
                    <option value="rapid_10">10 мин</option>
                    <option value="unlimited">Без часов</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="t-max" className="block text-xs font-medium text-slate-300">
                    Макс. участников (4–32)
                  </label>
                  <input
                    id="t-max"
                    type="number"
                    min={4}
                    max={32}
                    value={maxPlayers}
                    onChange={(e) => setMaxPlayers(Number(e.target.value))}
                    className="w-full min-h-[42px] rounded-xl bg-[#0E141B] border border-slate-700 px-3 text-sm font-mono-tabular text-white focus:outline-none focus:border-[#D4A853]"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busyAction === 'create_t'}
                  className="min-h-[42px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
                >
                  {busyAction === 'create_t' ? 'Создание...' : 'Опубликовать турнир'}
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-7 space-y-3">
              {tournamentsLoading ? (
                <div className="bg-[#161F29] border border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-400">
                  Загрузка турниров...
                </div>
              ) : tournaments.length === 0 ? (
                <div className="bg-[#161F29] border border-slate-800 rounded-2xl p-8 text-center space-y-2">
                  <Trophy className="w-9 h-9 text-slate-600 mx-auto" />
                  <p className="text-sm text-slate-300">
                    В клубе пока нет турниров. Создайте первый турнир и пригласите друзей!
                  </p>
                </div>
              ) : (
                tournaments.map((t) => {
                  const selected = t.tournamentId === selectedTournamentId;
                  return (
                    <button
                      key={t.tournamentId}
                      type="button"
                      onClick={() => setSelectedTournamentId(t.tournamentId)}
                      className={`w-full text-left p-4 rounded-2xl border transition cursor-pointer ${
                        selected
                          ? 'bg-[#1D2836] border-[#D4A853]'
                          : 'bg-[#161F29] border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-[#D4A853]">
                            {formatTournamentStatusLabel(t.status)} · {formatTournamentFormatLabel(t.format)}
                          </p>
                          <h3 className="font-display text-xl font-bold text-white mt-0.5 truncate">
                            {t.title}
                          </h3>
                        </div>
                        <span className="text-xs font-mono-tabular text-slate-300 flex items-center gap-1 shrink-0">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          {t.startDate}
                        </span>
                      </div>
                      {t.description && (
                        <p className="text-xs text-slate-300 mt-1.5 line-clamp-2">{t.description}</p>
                      )}
                      <p className="text-xs text-slate-400 mt-2 font-mono-tabular">
                        {formatTimeControlLabel(t.timeControl)} · до {t.maxPlayers} игроков · Организатор: {t.creatorName}
                      </p>
                    </button>
                  );
                })
              )}
            </div>

            <aside className="lg:col-span-5 bg-[#161F29] border border-slate-800 rounded-2xl p-5 space-y-4">
              {!selectedTournament ? (
                <p className="text-xs text-slate-400 py-8 text-center">
                  Выберите турнир слева, чтобы посмотреть список участников, записаться или управлять им.
                </p>
              ) : (
                <>
                  <div>
                    <p className="text-xs text-[#D4A853] font-medium">
                      {formatTournamentStatusLabel(selectedTournament.status)}
                    </p>
                    <h3 className="font-display text-2xl font-bold text-white">
                      {selectedTournament.title}
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Участников: <span className="font-mono-tabular text-slate-200">{selectedParticipants.length} / {selectedTournament.maxPlayers}</span>
                    </p>
                  </div>

                  {isAuthenticated && selectedTournament.status === 'open' && (
                    <div className="flex flex-wrap items-center gap-2">
                      {amJoinedSelected ? (
                        <button
                          type="button"
                          disabled={busyAction === 'leave_t'}
                          onClick={async () => {
                            setBusyAction('leave_t');
                            try {
                              await onLeaveTournament(selectedTournament.tournamentId);
                              setFeedback({ kind: 'ok', text: 'Вы отменили участие в турнире.' });
                            } catch (err) {
                              setFeedback({
                                kind: 'err',
                                text: formatClubError(err, 'Ошибка отмены участия.'),
                              });
                            } finally {
                              setBusyAction(null);
                            }
                          }}
                          className="min-h-[40px] px-4 rounded-xl bg-[#0E141B] border border-slate-700 hover:border-rose-500/60 text-xs font-semibold text-slate-200 cursor-pointer"
                        >
                          Покинуть турнир
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={
                            busyAction === 'join_t' ||
                            selectedParticipants.length >= selectedTournament.maxPlayers
                          }
                          onClick={async () => {
                            setBusyAction('join_t');
                            try {
                              await onJoinTournament(selectedTournament.tournamentId);
                              setFeedback({ kind: 'ok', text: 'Вы записаны в турнир!' });
                            } catch (err) {
                              setFeedback({
                                kind: 'err',
                                text: formatClubError(err, 'Не удалось записаться.'),
                              });
                            } finally {
                              setBusyAction(null);
                            }
                          }}
                          className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-xs font-semibold text-white cursor-pointer"
                        >
                          Записаться в турнир
                        </button>
                      )}
                    </div>
                  )}

                  {amCreatorSelected && selectedTournament.status !== 'finished' && (
                    <div className="pt-2 border-t border-slate-800 flex flex-wrap gap-2">
                      {selectedTournament.status === 'open' && (
                        <button
                          type="button"
                          disabled={busyAction === 'status_t'}
                          onClick={async () => {
                            setBusyAction('status_t');
                            try {
                              await onTransitionTournament(selectedTournament.tournamentId, 'active');
                              setFeedback({ kind: 'ok', text: 'Регистрация закрыта — турнир запущен!' });
                            } catch (err) {
                              setFeedback({
                                kind: 'err',
                                text: formatClubError(err, 'Ошибка обновления статуса.'),
                              });
                            } finally {
                              setBusyAction(null);
                            }
                          }}
                          className="min-h-[38px] px-3.5 rounded-lg bg-[#D4A853] text-[#0E141B] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Начать турнир</span>
                        </button>
                      )}
                      {selectedTournament.status === 'active' && (
                        <button
                          type="button"
                          disabled={busyAction === 'status_t'}
                          onClick={async () => {
                            setBusyAction('status_t');
                            try {
                              await onTransitionTournament(selectedTournament.tournamentId, 'finished');
                              setFeedback({ kind: 'ok', text: 'Турнир завершён.' });
                            } catch (err) {
                              setFeedback({
                                kind: 'err',
                                text: formatClubError(err, 'Ошибка завершения.'),
                              });
                            } finally {
                              setBusyAction(null);
                            }
                          }}
                          className="min-h-[38px] px-3.5 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          Завершить турнир
                        </button>
                      )}
                    </div>
                  )}

                  <div className="space-y-2 pt-2 border-t border-slate-800">
                    <p className="text-xs font-semibold text-slate-300">Список участников</p>
                    {selectedParticipants.length === 0 ? (
                      <p className="text-xs text-slate-500">Пока никто не зарегистрировался.</p>
                    ) : (
                      <div className="space-y-1.5 max-h-[240px] overflow-y-auto club-scroll">
                        {selectedParticipants.map((p, idx) => (
                          <div
                            key={p.uid}
                            className="px-3 py-2 rounded-lg bg-[#0E141B] border border-slate-800 flex items-center justify-between text-xs"
                          >
                            <span className="text-slate-200 truncate">
                              <span className="font-mono-tabular text-slate-500 mr-2">#{idx + 1}</span>
                              {p.displayName}
                            </span>
                            <span className="font-mono-tabular font-semibold text-[#D4A853] shrink-0">
                              {p.elo} ELO
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </aside>
          </div>
        </div>
      )}

      {/* === FRIENDS === */}
      {section === 'friends' && (
        <div key="friends" className="animate-subpanel-in">
          {!isAuthenticated ? (
            <div className="bg-[#161F29] border border-slate-800 rounded-2xl p-8 text-center space-y-3">
              <Users className="w-10 h-10 text-slate-600 mx-auto" />
              <p className="text-sm text-slate-300">
                Войдите через Google, чтобы добавлять соперников в друзья и отслеживать их рейтинг.
              </p>
              <button
                type="button"
                disabled={authLoading}
                onClick={onSignIn}
                className="min-h-[42px] px-5 rounded-xl bg-[#D4A853] text-[#0E141B] text-xs font-semibold cursor-pointer"
              >
                Войти в клуб
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-7 space-y-4">
                {incomingRequests.length > 0 && (
                  <section className="bg-[#161F29] border border-[#D4A853]/40 rounded-2xl p-5 space-y-3">
                    <h2 className="font-display text-xl font-bold text-white">
                      Входящие заявки ({incomingRequests.length})
                    </h2>
                    <div className="space-y-2">
                      {incomingRequests.map((req) => (
                        <div
                          key={req.friendshipId}
                          className="p-3 rounded-xl bg-[#0E141B] border border-slate-800 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-white truncate">{req.requesterName}</p>
                            <p className="text-slate-400">Хочет добавить вас в друзья</p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => onAcceptFriendRequest(req.friendshipId)}
                              className="min-h-[36px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>Принять</span>
                            </button>
                            <button
                              type="button"
                              aria-label="Отклонить заявку"
                              onClick={() => onRemoveFriendship(req.friendshipId)}
                              className="min-h-[36px] px-2.5 rounded-lg bg-slate-800 hover:bg-rose-900/60 text-slate-300 hover:text-rose-200 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                <section className="bg-[#161F29] border border-slate-800 rounded-2xl p-5 space-y-3">
                  <h2 className="font-display text-xl font-bold text-white">
                    Мои друзья ({acceptedFriends.length})
                  </h2>
                  {acceptedFriends.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      У вас пока нет друзей в клубе. Выберите игроков справа или в таблице рейтинга.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {acceptedFriends.map((f) => {
                        const peerUid = f.requesterUid === currentUid ? f.recipientUid : f.requesterUid;
                        const peerName = f.requesterUid === currentUid ? f.recipientName : f.requesterName;
                        const peerInfo = leaderboardMap.get(peerUid);
                        return (
                          <div
                            key={f.friendshipId}
                            className="p-3 rounded-xl bg-[#0E141B] border border-slate-800 flex items-center justify-between gap-3 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-semibold text-white truncate">
                                {peerInfo?.displayName || peerName}
                              </p>
                              <p className="text-slate-400 font-mono-tabular">
                                {peerInfo
                                  ? `${peerInfo.elo} ELO · ${peerInfo.rankTitle} · ${peerInfo.wins}/${peerInfo.draws}/${peerInfo.losses}`
                                  : 'Участник клуба'}
                              </p>
                            </div>
                            <button
                              type="button"
                              aria-label={`Удалить ${peerName} из друзей`}
                              onClick={() => onRemoveFriendship(f.friendshipId)}
                              className="min-h-[36px] px-2.5 rounded-lg bg-[#161F29] border border-slate-700 hover:border-rose-500/50 text-slate-400 hover:text-rose-200 cursor-pointer shrink-0"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {outgoingRequests.length > 0 && (
                    <div className="pt-3 border-t border-slate-800 space-y-2">
                      <p className="text-xs font-semibold text-slate-400">Отправленные заявки</p>
                      {outgoingRequests.map((req) => (
                        <div
                          key={req.friendshipId}
                          className="p-2.5 rounded-lg bg-[#0E141B] border border-slate-800 flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="text-slate-300 truncate">{req.recipientName}</span>
                          <button
                            type="button"
                            onClick={() => onRemoveFriendship(req.friendshipId)}
                            className="text-slate-400 hover:text-rose-300 cursor-pointer shrink-0"
                          >
                            Отменить
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              <aside className="lg:col-span-5 bg-[#161F29] border border-slate-800 rounded-2xl p-5 space-y-3">
                <h2 className="font-display text-xl font-bold text-white">Найти игроков клуба</h2>
                <div className="space-y-2 max-h-[340px] overflow-y-auto club-scroll">
                  {leaderboard
                    .filter((e) => e.uid !== currentUid)
                    .map((entry) => {
                      const rel = getFriendshipWithPlayer(friendships, currentUid, entry.uid);
                      return (
                        <div
                          key={entry.uid}
                          className="p-3 rounded-xl bg-[#0E141B] border border-slate-800 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-white truncate">{entry.displayName}</p>
                            <p className="text-slate-400 font-mono-tabular">
                              {entry.elo} ELO · {entry.rankTitle}
                            </p>
                          </div>
                          {rel?.relation === 'friends' ? (
                            <span className="text-emerald-400 flex items-center gap-1 font-medium shrink-0">
                              <UserCheck className="w-3.5 h-3.5" />
                              Друг
                            </span>
                          ) : rel?.relation === 'outgoing' ? (
                            <span className="text-slate-400 shrink-0">Заявка</span>
                          ) : rel?.relation === 'incoming' ? (
                            <button
                              type="button"
                              onClick={() => onAcceptFriendRequest(rel.record.friendshipId)}
                              className="min-h-[34px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold cursor-pointer shrink-0"
                            >
                              Принять
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => onSendFriendRequest(entry)}
                              className="min-h-[34px] px-2.5 rounded-lg bg-[#161F29] border border-slate-700 hover:border-[#D4A853] text-slate-200 flex items-center gap-1 font-semibold cursor-pointer shrink-0"
                            >
                              <UserPlus className="w-3.5 h-3.5" />
                              <span>Добавить</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  {leaderboard.filter((e) => e.uid !== currentUid).length === 0 && (
                    <p className="text-xs text-slate-400 py-4 text-center">
                      Другие участники клуба пока не появились в рейтинге.
                    </p>
                  )}
                </div>
              </aside>
            </div>
          )}
        </div>
      )}

      {/* === SAVED GAMES ARCHIVE === */}
      {section === 'archive' && (
        <div key="archive" className="animate-subpanel-in">
          {!isAuthenticated ? (
            <div className="bg-[#161F29] border border-slate-800 rounded-2xl p-8 text-center space-y-3">
              <Bookmark className="w-10 h-10 text-slate-600 mx-auto" />
              <p className="text-sm text-slate-300">
                Войдите через Google, чтобы сохранять любимые партии и писать заметки для разбора.
              </p>
              <button
                type="button"
                disabled={authLoading}
                onClick={onSignIn}
                className="min-h-[42px] px-5 rounded-xl bg-[#D4A853] text-[#0E141B] text-xs font-semibold cursor-pointer"
              >
                Войти в клуб
              </button>
            </div>
          ) : savedGamesLoading ? (
            <div className="bg-[#161F29] border border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-400">
              Загрузка архива...
            </div>
          ) : savedGames.length === 0 ? (
            <div className="bg-[#161F29] border border-slate-800 rounded-2xl p-8 text-center space-y-2">
              <Bookmark className="w-9 h-9 text-slate-600 mx-auto" />
              <p className="text-sm text-slate-300">
                В архиве пока нет сохранённых партий. Откройте любую партию в разделе «Рейтинг» → «История партий» и сохраните её с заметками.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {savedGames.map((g) => (
                <div
                  key={g.gameId}
                  className="bg-[#161F29] border border-slate-800 rounded-2xl p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-[#D4A853]">
                      {g.result === 'win' ? 'Победа' : g.result === 'loss' ? 'Поражение' : 'Ничья'}
                    </p>
                    <h3 className="font-display text-xl font-bold text-white truncate">{g.title}</h3>
                    <p className="text-xs text-slate-400 truncate">
                      {g.whiteName} — {g.blackName}
                    </p>
                    {g.notes && (
                      <p className="text-xs text-slate-300 line-clamp-2 pt-1">{g.notes}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 pt-2 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={() => onOpenSavedGame(g)}
                      className="flex-1 min-h-[38px] rounded-lg bg-[#D4A853] text-[#0E141B] text-xs font-semibold hover:brightness-110 cursor-pointer"
                    >
                      Открыть разбор
                    </button>
                    <button
                      type="button"
                      aria-label={`Удалить ${g.title}`}
                      onClick={() => onDeleteSavedGame(g.gameId)}
                      className="min-h-[38px] px-2.5 rounded-lg bg-[#0E141B] border border-slate-700 hover:border-rose-500/50 text-slate-400 hover:text-rose-200 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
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
