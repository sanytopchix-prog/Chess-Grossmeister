import React, { useState } from 'react';
import { Check, Copy, Globe, KeyRound, Plus, RefreshCw, Search, Swords, Users, X } from 'lucide-react';
import type {
  MatchmakingQueueStats,
  OnlineGameState,
  OnlineRoomSummary,
  TimeControlId,
} from '../types/chess';
import { formatTimeControlShort, ONLINE_TIME_CONTROLS } from '../utils/timeControls';

interface LobbyProps {
  connectionState: 'idle' | 'connecting' | 'connected' | 'reconnecting';
  openRooms: OnlineRoomSummary[];
  queueStats: MatchmakingQueueStats;
  isSearchingMatch: boolean;
  searchTimeControl: TimeControlId | null;
  gameState: OnlineGameState | null;
  pingMs?: number | null;
  error: string | null;
  colorChoice: 'w' | 'b' | 'random';
  timeControl: TimeControlId;
  onChangeColor: (c: 'w' | 'b' | 'random') => void;
  onChangeTimeControl: (tc: TimeControlId) => void;
  onFindMatch: (tc: TimeControlId) => void;
  onCancelMatch: () => void;
  onCreateRoom: (opts: { colorChoice: 'w' | 'b' | 'random'; timeControl: TimeControlId; isPublic: boolean }) => void;
  onJoinRoom: (roomId: string) => void;
  onLeaveRoom: () => void;
  onRefreshLobby: () => void;
  onClearError: () => void;
}

function formatTcLabel(tc: TimeControlId): string {
  return formatTimeControlShort(tc);
}

export const OnlineLobbyControls: React.FC<LobbyProps> = ({
  connectionState,
  openRooms,
  queueStats,
  isSearchingMatch,
  searchTimeControl,
  gameState,
  pingMs = null,
  error,
  colorChoice,
  timeControl,
  onChangeColor,
  onChangeTimeControl,
  onFindMatch,
  onCancelMatch,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onRefreshLobby,
  onClearError,
}) => {
  const [joinCode, setJoinCode] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [copied, setCopied] = useState(false);

  const handleCopyInvite = async () => {
    if (!gameState) return;
    const url = `${window.location.origin}/?room=${gameState.roomId}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  if (gameState && gameState.status === 'waiting') {
    return (
      <div className="bg-[#0E141B] border border-slate-800 rounded-xl p-4 space-y-3 animate-panel-in">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs text-[#D4A853] font-medium">Комната создана · Ожидание соперника</p>
            <p className="font-mono-tabular text-xl font-bold text-white tracking-wider mt-0.5">
              Код: {gameState.roomId}
            </p>
            <p className="text-xs text-slate-400 mt-0.5">
              {gameState.yourColor === 'w' ? 'Вы играете белыми' : 'Вы играете чёрными'} · {formatTcLabel(gameState.timeControl)} ·{' '}
              {gameState.isPublic ? 'Видна в общем лобби' : 'Приватная по ссылке'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopyInvite}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#D4A853] text-[#0E141B] hover:brightness-110 active:scale-[0.98] text-xs font-semibold flex items-center gap-1.5 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Ссылка скопирована' : 'Скопировать ссылку'}</span>
            </button>

            <button
              type="button"
              onClick={onLeaveRoom}
              className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#161F29] border border-slate-700 hover:border-rose-500/50 text-slate-300 hover:text-rose-200 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Отменить
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (gameState) {
    return null;
  }

  const isLocalFile = typeof window !== 'undefined' && window.location.protocol === 'file:';
  if (isLocalFile) {
    return (
      <div className="bg-[#0E141B] border border-slate-800 rounded-xl p-4 text-xs text-slate-300 leading-relaxed animate-panel-in">
        <p className="font-semibold text-white mb-1">Автономная версия игры</p>
        <p>
          Вы открыли скачанный файл на устройстве. Игра по сети доступна при открытии клуба в интернете, а здесь полностью работают боты, учителя, тактические задачи и партия вдвоём на одном экране.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3 animate-panel-in">
      {/* Automatic Matchmaking */}
      <div className="bg-[#0E141B] border border-slate-800 rounded-xl p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <Swords className="w-4 h-4 text-[#D4A853]" />
            <span>Подбор матча</span>
            {queueStats.total > 0 && (
              <span className="text-[11px] font-normal text-slate-400">
                · В поиске: {queueStats.total}
              </span>
            )}
          </div>
          <span className="flex items-center gap-1.5 text-[11px] text-slate-400 font-mono-tabular">
            <span
              className={`w-2 h-2 rounded-full ${
                connectionState === 'connected' ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'
              }`}
            />
            {connectionState === 'connected'
              ? pingMs !== null
                ? `В сети · ${pingMs} мс`
                : 'Подключено'
              : 'Подключение...'}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 bg-[#161F29] rounded-lg p-1 border border-slate-800 text-xs">
            {ONLINE_TIME_CONTROLS.map((tc) => {
              const count =
                queueStats.byControl?.[tc] ??
                (tc === 'blitz_5'
                  ? queueStats.blitz_5
                  : tc === 'rapid_10'
                    ? queueStats.rapid_10
                    : tc === 'unlimited'
                      ? queueStats.unlimited
                      : 0);
              const active = (isSearchingMatch ? searchTimeControl || timeControl : timeControl) === tc;
              return (
                <button
                  key={tc}
                  type="button"
                  disabled={isSearchingMatch}
                  onClick={() => onChangeTimeControl(tc)}
                  className={`min-h-[34px] px-2.5 py-1 rounded-md font-medium font-mono-tabular transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-default ${
                    active ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white disabled:opacity-50'
                  }`}
                >
                  {formatTcLabel(tc)}
                  {count > 0 ? ` (${count})` : ''}
                </button>
              );
            })}
          </div>

          {isSearchingMatch ? (
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex items-center gap-2 text-xs text-[#D4A853] font-medium">
                <span className="w-2 h-2 rounded-full bg-[#D4A853] animate-pulse shrink-0" />
                <span>Поиск соперника ({formatTcLabel(searchTimeControl || timeControl)})...</span>
              </span>
              <button
                type="button"
                onClick={onCancelMatch}
                className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#161F29] border border-slate-700 hover:border-rose-500/50 text-slate-200 hover:text-rose-200 text-xs font-semibold flex items-center gap-1.5 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>Отменить поиск</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={connectionState !== 'connected'}
              onClick={() => onFindMatch(timeControl)}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Search className="w-4 h-4" />
              <span>Найти соперника</span>
            </button>
          )}
        </div>
      </div>

      {/* Create & Join Controls */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        {/* Create Room */}
        <div className="md:col-span-7 bg-[#0E141B] border border-slate-800 rounded-xl p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <Globe className="w-4 h-4 text-[#D4A853]" />
              <span>Создать сетевой стол</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="flex items-center gap-1 bg-[#161F29] rounded-lg p-1 border border-slate-800">
              {(['w', 'random', 'b'] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onChangeColor(c)}
                  className={`min-h-[32px] px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    colorChoice === c ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {c === 'w' ? 'Белые' : c === 'b' ? 'Чёрные' : 'Случайно'}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1 bg-[#161F29] rounded-lg p-1 border border-slate-800">
              {ONLINE_TIME_CONTROLS.map((tc) => (
                <button
                  key={tc}
                  type="button"
                  onClick={() => onChangeTimeControl(tc)}
                  className={`min-h-[32px] px-2 py-1 rounded-md font-medium font-mono-tabular transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    timeControl === tc ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {formatTcLabel(tc)}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 bg-[#161F29] rounded-lg p-1 border border-slate-800 text-xs">
              <button
                type="button"
                onClick={() => setIsPublic(true)}
                className={`min-h-[32px] px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isPublic ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Открытый стол
              </button>
              <button
                type="button"
                onClick={() => setIsPublic(false)}
                className={`min-h-[32px] px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  !isPublic ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                Только по коду
              </button>
            </div>

            <button
              type="button"
              disabled={connectionState !== 'connected'}
              onClick={() => onCreateRoom({ colorChoice, timeControl, isPublic })}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-[#D4A853] text-[#0E141B] hover:brightness-110 active:scale-[0.98] disabled:opacity-50 text-xs font-semibold flex items-center gap-1.5 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Создать комнату</span>
            </button>
          </div>
        </div>

        {/* Join by Code */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onJoinRoom(joinCode);
          }}
          className="md:col-span-5 bg-[#0E141B] border border-slate-800 rounded-xl p-3.5 flex flex-col justify-between gap-3"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <KeyRound className="w-4 h-4 text-[#D4A853]" />
            <span>Войти по коду комнаты</span>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => {
                setJoinCode(e.target.value.toUpperCase());
                if (error) onClearError();
              }}
              placeholder="Например: K7M2P9"
              maxLength={8}
              aria-label="Код комнаты"
              className="flex-1 min-w-0 min-h-[40px] rounded-lg bg-[#161F29] border border-slate-700 px-3 text-xs font-mono-tabular uppercase tracking-wider text-white placeholder:normal-case placeholder:tracking-normal placeholder:text-slate-500 focus:outline-none focus:border-[#D4A853]"
            />
            <button
              type="submit"
              disabled={connectionState !== 'connected' || joinCode.trim().length < 4}
              className="min-h-[40px] px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] disabled:opacity-45 text-white text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Войти
            </button>
          </div>

          <p className="text-[11px] text-slate-400">
            Или выберите любой открытый стол ниже, чтобы начать партию сразу.
          </p>
        </form>
      </div>

      {error && (
        <div className="px-3.5 py-2.5 rounded-xl bg-rose-950/60 border border-rose-700/50 text-xs text-rose-200 flex items-center justify-between gap-2">
          <span>{error}</span>
          <button
            type="button"
            onClick={onClearError}
            className="text-rose-300 hover:text-white underline cursor-pointer shrink-0"
          >
            Скрыть
          </button>
        </div>
      )}

      {/* Open Rooms Lobby */}
      <div className="bg-[#0E141B] border border-slate-800 rounded-xl p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-white">
            <Users className="w-4 h-4 text-[#D4A853]" />
            <span>Открытые столы ({openRooms.length})</span>
          </div>
          <button
            type="button"
            onClick={onRefreshLobby}
            className="text-xs text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Обновить</span>
          </button>
        </div>

        {openRooms.length === 0 ? (
          <p className="text-xs text-slate-400 py-2">
            Сейчас нет ожидающих игроков. Создайте свой стол и отправьте ссылку другу!
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {openRooms.map((room) => (
              <div
                key={room.roomId}
                className="p-3 rounded-lg bg-[#161F29] border border-slate-800 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">{room.hostName}</p>
                  <p className="text-[11px] text-slate-400 font-mono-tabular">
                    {room.hostElo} ELO · {formatTcLabel(room.timeControl)} ·{' '}
                    {room.hostColor === 'w' ? 'Вам чёрные' : 'Вам белые'}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={`Присоединиться к столу ${room.hostName}`}
                  onClick={() => onJoinRoom(room.roomId)}
                  className="min-h-[36px] px-3 rounded-lg bg-[#D4A853] text-[#0E141B] hover:brightness-110 active:scale-[0.98] text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Присоединиться
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
