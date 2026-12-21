import React, { useState } from 'react';
import { Award, Eye, History, LogIn, LogOut, Save, Trophy, UserCheck, UserPlus } from 'lucide-react';
import { getRankTitle } from '../services/ratingService';
import type { FriendshipRecord, LeaderboardEntry, MatchRecord, UserProgress } from '../types/chess';
import { getFriendshipWithPlayer } from '../utils/clubData';

interface Props {
  isAuthenticated: boolean;
  authLoading: boolean;
  currentUid: string | null;
  progress: UserProgress;
  leaderboard: LeaderboardEntry[];
  leaderboardLoading: boolean;
  leaderboardError: string | null;
  matchHistory: MatchRecord[];
  friendships: FriendshipRecord[];
  onSignIn: () => void;
  onSignOut: () => void;
  onSaveDisplayName: (newName: string) => Promise<void>;
  onSendFriendRequest: (entry: LeaderboardEntry) => Promise<void>;
  onAcceptFriendRequest: (friendshipId: string) => Promise<void>;
  onOpenMatchReplay: (match: MatchRecord) => void;
}

export const LeaderboardView: React.FC<Props> = ({
  isAuthenticated,
  authLoading,
  currentUid,
  progress,
  leaderboard,
  leaderboardLoading,
  leaderboardError,
  matchHistory,
  friendships,
  onSignIn,
  onSignOut,
  onSaveDisplayName,
  onSendFriendRequest,
  onAcceptFriendRequest,
  onOpenMatchReplay,
}) => {
  const [nameInput, setNameInput] = useState(progress.displayName);
  const [savingName, setSavingName] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingName(true);
    setSaveNotice(null);
    try {
      await onSaveDisplayName(nameInput);
      setSaveNotice('Имя игрока обновлено в клубе.');
    } catch {
      setSaveNotice('Не удалось обновить имя.');
    } finally {
      setSavingName(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#D4A853]">Таблица клуба</p>
          <h1 className="font-display text-3xl font-bold text-white text-balance">
            Общий рейтинг клуба и профиль
          </h1>
        </div>

        {!isAuthenticated ? (
          <button
            type="button"
            disabled={authLoading}
            onClick={onSignIn}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#D4A853] text-[#0E141B] text-sm font-semibold flex items-center gap-2 hover:brightness-110 transition cursor-pointer shrink-0"
          >
            <LogIn className="w-4 h-4" />
            <span>Войти через Google в рейтинг</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onSignOut}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#161F29] border border-slate-700 text-slate-300 hover:text-white text-xs font-semibold flex items-center gap-2 transition cursor-pointer shrink-0"
          >
            <LogOut className="w-4 h-4" />
            <span>Выйти из аккаунта</span>
          </button>
        )}
      </div>

      {/* Player Stats Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-[#161F29] border border-slate-800 rounded-2xl p-4">
          <p className="text-xs text-slate-400">Ваш рейтинг ELO</p>
          <p className="font-mono-tabular text-2xl font-bold text-[#D4A853] mt-1">{progress.elo}</p>
          <p className="text-xs text-slate-300 mt-1">{getRankTitle(progress.elo)}</p>
        </div>

        <div className="bg-[#161F29] border border-slate-800 rounded-2xl p-4">
          <p className="text-xs text-slate-400">Рейтинг задач</p>
          <p className="font-mono-tabular text-2xl font-bold text-white mt-1">{progress.puzzleRating}</p>
          <p className="text-xs text-slate-400 mt-1">
            Решено: <span className="font-mono-tabular text-slate-200">{progress.solvedPuzzleIds.length}</span>
          </p>
        </div>

        <div className="bg-[#161F29] border border-slate-800 rounded-2xl p-4">
          <p className="text-xs text-slate-400">Статистика партий</p>
          <p className="font-mono-tabular text-2xl font-bold text-white mt-1">
            {progress.wins} / {progress.draws} / {progress.losses}
          </p>
          <p className="text-xs text-slate-400 mt-1">Победы · Ничьи · Поражения</p>
        </div>

        <div className="bg-[#161F29] border border-slate-800 rounded-2xl p-4">
          <p className="text-xs text-slate-400">Испытания периода</p>
          <p className="font-mono-tabular text-2xl font-bold text-emerald-400 mt-1">
            {progress.weeklySolvedIds.length} / {progress.monthlySolvedIds.length}
          </p>
          <p className="text-xs text-slate-400 mt-1">Неделя · Месяц</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Live Server Leaderboard Table */}
        <section className="lg:col-span-8 bg-[#161F29] border border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Trophy className="w-5 h-5 text-[#D4A853]" />
              <h2 className="font-display text-xl font-bold text-white">Топ игроков клуба</h2>
            </div>
            <span className="text-xs text-slate-400 font-mono-tabular">
              Участников: {leaderboard.filter((e) => e.isPublic !== false).length}
            </span>
          </div>

          {leaderboardLoading ? (
            <div className="p-8 text-center text-sm text-slate-400">Загрузка рейтинга клуба...</div>
          ) : leaderboardError ? (
            <div className="p-6 text-center text-sm text-rose-300">
              Не удалось загрузить таблицу: {leaderboardError}
            </div>
          ) : leaderboard.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <Award className="w-10 h-10 text-slate-600 mx-auto" />
              <p className="text-sm text-slate-300">
                Таблица рейтинга пока пуста. Войдите через Google и сыграйте первую партию, чтобы занять 1-е место!
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-800 text-xs text-slate-400">
                    <th className="py-3 px-4 font-medium">Место</th>
                    <th className="py-3 px-4 font-medium">Игрок</th>
                    <th className="py-3 px-4 font-medium">ELO</th>
                    <th className="py-3 px-4 font-medium hidden sm:table-cell">Задачи</th>
                    <th className="py-3 px-4 font-medium hidden md:table-cell">Нед / Мес</th>
                    <th className="py-3 px-4 font-medium text-right">В / Н / П</th>
                    {isAuthenticated && <th className="py-3 px-4 font-medium text-right">Друзья</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70 text-sm">
                  {leaderboard.filter((e) => e.isPublic !== false).map((entry, idx) => {
                    const isSelf = currentUid !== null && entry.uid === currentUid;
                    const rel = getFriendshipWithPlayer(friendships, currentUid, entry.uid);
                    return (
                      <tr
                        key={entry.uid}
                        className={isSelf ? 'bg-[#D4A853]/10' : 'hover:bg-slate-800/30'}
                      >
                        <td className="py-3.5 px-4 font-mono-tabular font-bold text-slate-300">
                          <span className={idx < 3 ? 'text-[#D4A853]' : ''}>#{idx + 1}</span>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-white">
                            {entry.displayName} {isSelf ? '(Вы)' : ''}
                          </p>
                          <p className="text-xs text-slate-400">{entry.rankTitle}</p>
                        </td>
                        <td className="py-3.5 px-4 font-mono-tabular font-bold text-[#D4A853]">
                          {entry.elo}
                        </td>
                        <td className="py-3.5 px-4 font-mono-tabular text-slate-300 hidden sm:table-cell">
                          {entry.puzzleRating} · {entry.puzzlesSolved}
                        </td>
                        <td className="py-3.5 px-4 font-mono-tabular text-slate-300 hidden md:table-cell">
                          {entry.weeklySolved} / {entry.monthlySolved}
                        </td>
                        <td className="py-3.5 px-4 font-mono-tabular text-slate-300 text-right">
                          {entry.wins}/{entry.draws}/{entry.losses}
                        </td>
                        {isAuthenticated && (
                          <td className="py-3.5 px-4 text-right">
                            {isSelf ? (
                              <span className="text-xs text-slate-500">—</span>
                            ) : rel?.relation === 'friends' ? (
                              <span className="inline-flex items-center gap-1 text-xs text-emerald-400 font-medium">
                                <UserCheck className="w-3.5 h-3.5" />
                                Друг
                              </span>
                            ) : rel?.relation === 'outgoing' ? (
                              <span className="text-xs text-slate-400">Заявка</span>
                            ) : rel?.relation === 'incoming' ? (
                              <button
                                type="button"
                                onClick={() => onAcceptFriendRequest(rel.record.friendshipId)}
                                className="min-h-[32px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                              >
                                Принять
                              </button>
                            ) : (
                              <button
                                type="button"
                                aria-label={`Добавить ${entry.displayName} в друзья`}
                                onClick={() => onSendFriendRequest(entry)}
                                className="min-h-[32px] px-2.5 rounded-lg bg-[#0E141B] border border-slate-700 hover:border-[#D4A853] text-slate-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <UserPlus className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Добавить</span>
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Side Column: Nickname Settings & Recent Cloud Matches */}
        <aside className="lg:col-span-4 space-y-4">
          <form
            onSubmit={handleSaveName}
            className="bg-[#161F29] border border-slate-800 rounded-2xl p-5 space-y-3"
          >
            <h2 className="font-display text-xl font-bold text-white">Профиль в клубе</h2>
            <p className="text-xs text-slate-400">
              {isAuthenticated
                ? 'Ваше имя отображается в публичном рейтинге клуба.'
                : 'Локальный профиль. Войдите через Google для публикации в рейтинг клуба.'}
            </p>
            <div className="space-y-2">
              <label htmlFor="club-nickname" className="block text-xs font-medium text-slate-300">
                Имя игрока (2–40 символов)
              </label>
              <input
                id="club-nickname"
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                minLength={2}
                maxLength={40}
                className="w-full min-h-[44px] rounded-xl bg-[#0E141B] border border-slate-700 px-3.5 text-sm text-white focus:outline-none focus:border-[#D4A853]"
              />
            </div>
            <button
              type="submit"
              disabled={savingName}
              className="w-full min-h-[44px] rounded-xl bg-[#1F2B38] hover:bg-[#273646] border border-slate-700 text-white text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{savingName ? 'Сохранение...' : 'Сохранить имя'}</span>
            </button>
            {saveNotice && <p className="text-xs text-emerald-400">{saveNotice}</p>}
          </form>

          <div className="bg-[#161F29] border border-slate-800 rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-[#D4A853]" />
              <h2 className="font-display text-xl font-bold text-white">История партий</h2>
            </div>

            {!isAuthenticated ? (
              <p className="text-xs text-slate-400 leading-relaxed">
                Войдите через Google, чтобы ваши партии против ботов, учителей и по сети сохранялись в облачном архиве с разбором ходов.
              </p>
            ) : matchHistory.length === 0 ? (
              <p className="text-xs text-slate-400">Завершённых рейтинговых партий пока нет.</p>
            ) : (
              <div className="space-y-2 max-h-[300px] overflow-y-auto club-scroll">
                {matchHistory.map((m) => (
                  <div
                    key={m.matchId}
                    className="p-3 rounded-xl bg-[#0E141B] border border-slate-800 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-white truncate">
                        {m.opponentName} ({m.opponentElo})
                      </p>
                      <p className="text-slate-400">
                        {m.mode === 'online' ? 'По сети · ' : ''}
                        {m.result === 'win' ? 'Победа' : m.result === 'loss' ? 'Поражение' : 'Ничья'} ·{' '}
                        <span className="font-mono-tabular">{m.movesCount} полуходов</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`font-mono-tabular font-bold ${
                          m.eloDelta >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {m.eloDelta >= 0 ? `+${m.eloDelta}` : m.eloDelta}
                      </span>
                      <button
                        type="button"
                        aria-label={`Разбор партии против ${m.opponentName}`}
                        onClick={() => onOpenMatchReplay(m)}
                        className="min-h-[30px] px-2 rounded-lg bg-[#161F29] border border-slate-700 hover:border-[#D4A853] text-slate-200 flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
