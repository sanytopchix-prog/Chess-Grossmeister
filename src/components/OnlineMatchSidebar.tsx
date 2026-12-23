import React, { useEffect, useRef, useState } from 'react';
import { Flag, Handshake, LogOut, MessageSquare, RotateCw, Send, Volume2, VolumeX } from 'lucide-react';
import type { OnlineGameState } from '../types/chess';
import { formatTimeControlShort } from '../utils/timeControls';

interface Props {
  gameState: OnlineGameState;
  pingMs?: number | null;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onFlipBoard: () => void;
  onOfferDraw: () => void;
  onRespondDraw: (accept: boolean) => void;
  onResign: () => void;
  onLeaveRoom: () => void;
  onSendChat: (text: string) => void;
}

const QUICK_PHRASES = ['Удачи!', 'Хороший ход!', 'Спасибо за игру'];

export const OnlineMatchSidebar: React.FC<Props> = ({
  gameState,
  pingMs = null,
  soundEnabled,
  onToggleSound,
  onFlipBoard,
  onOfferDraw,
  onRespondDraw,
  onResign,
  onLeaveRoom,
  onSendChat,
}) => {
  const [chatText, setChatText] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [gameState.chat.length]);

  const isPlaying = gameState.status === 'playing';
  const opponentDrawOffer = isPlaying && gameState.drawOfferedBy && gameState.drawOfferedBy !== gameState.yourColor;
  const selfOfferedDraw = isPlaying && gameState.drawOfferedBy === gameState.yourColor;

  const handleSubmitChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    onSendChat(chatText);
    setChatText('');
  };

  return (
    <div className="space-y-4 animate-panel-in">
      {/* Match Controls Card */}
      <div className="bg-[#161F29] border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
          <span className="truncate">
            Стол <span className="font-mono-tabular font-semibold text-white">{gameState.roomId}</span>
            {' · '}{formatTimeControlShort(gameState.timeControl)}
            {pingMs !== null && (
              <span className="ml-1.5 font-mono-tabular text-emerald-400">{pingMs} мс</span>
            )}
          </span>
          <button
            type="button"
            onClick={onLeaveRoom}
            className="text-xs text-slate-400 hover:text-rose-300 flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Выйти</span>
          </button>
        </div>

        {/* Opponent Draw Offer Banner */}
        {opponentDrawOffer && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/40 flex flex-wrap items-center justify-between gap-2 animate-modal-in">
            <span className="text-xs font-semibold text-amber-200">Соперник предлагает ничью</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onRespondDraw(true)}
                className="min-h-[34px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition cursor-pointer"
              >
                Принять
              </button>
              <button
                type="button"
                onClick={() => onRespondDraw(false)}
                className="min-h-[34px] px-3 rounded-lg bg-[#0E141B] border border-slate-700 text-slate-300 hover:text-white text-xs font-semibold transition cursor-pointer"
              >
                Отклонить
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button
            type="button"
            onClick={onOfferDraw}
            disabled={!isPlaying || selfOfferedDraw || Boolean(opponentDrawOffer)}
            className="min-h-[42px] flex items-center justify-center gap-1.5 rounded-xl bg-[#0E141B] border border-slate-700 text-slate-200 hover:border-[#D4A853] disabled:opacity-40 text-xs font-semibold transition-all duration-150 active:scale-[0.98] whitespace-nowrap cursor-pointer"
          >
            <Handshake className="w-4 h-4" />
            <span>{selfOfferedDraw ? 'Предложено' : 'Ничья'}</span>
          </button>

          <button
            type="button"
            onClick={onResign}
            disabled={!isPlaying}
            className="min-h-[42px] flex items-center justify-center gap-1.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 hover:bg-rose-500/20 disabled:opacity-40 text-xs font-semibold transition-all duration-150 active:scale-[0.98] whitespace-nowrap cursor-pointer"
          >
            <Flag className="w-4 h-4" />
            <span>Сдаться</span>
          </button>

          <button
            type="button"
            onClick={onFlipBoard}
            className="min-h-[42px] flex items-center justify-center gap-1.5 rounded-xl bg-[#0E141B] border border-slate-700 text-slate-200 hover:border-slate-500 text-xs font-semibold transition-all duration-150 active:scale-[0.98] whitespace-nowrap cursor-pointer"
          >
            <RotateCw className="w-4 h-4" />
            <span>Доска</span>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            className="min-h-[42px] flex items-center justify-center gap-1.5 rounded-xl bg-[#0E141B] border border-slate-700 text-slate-200 hover:border-slate-500 text-xs font-semibold transition-all duration-150 active:scale-[0.98] whitespace-nowrap cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            <span>Звук</span>
          </button>
        </div>
      </div>

      {/* Live Match Chat */}
      <div className="bg-[#161F29] border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-[#D4A853]" />
            <h2 className="font-display text-lg font-bold text-white">Чат партии</h2>
          </div>
          <div className="flex items-center gap-1.5">
            {QUICK_PHRASES.map((phrase) => (
              <button
                key={phrase}
                type="button"
                onClick={() => onSendChat(phrase)}
                className="px-2 py-1 rounded-md bg-[#0E141B] border border-slate-800 hover:border-slate-600 text-[11px] text-slate-300 hover:text-white transition-colors whitespace-nowrap cursor-pointer"
              >
                {phrase}
              </button>
            ))}
          </div>
        </div>

        <div className="h-[130px] overflow-y-auto club-scroll rounded-xl bg-[#0E141B] border border-slate-800/80 p-3 space-y-2">
          {gameState.chat.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-8">
              Сообщений пока нет. Поприветствуйте соперника!
            </p>
          ) : (
            gameState.chat.map((msg) => (
              <div key={msg.id} className="text-xs leading-relaxed">
                <span
                  className={`font-semibold ${
                    msg.senderColor === 'w' ? 'text-[#D4A853]' : 'text-sky-300'
                  }`}
                >
                  {msg.senderName}:{' '}
                </span>
                <span className="text-slate-200">{msg.text}</span>
              </div>
            ))
          )}
          <div ref={chatEndRef} />
        </div>

        <form onSubmit={handleSubmitChat} className="flex items-center gap-2">
          <input
            type="text"
            value={chatText}
            onChange={(e) => setChatText(e.target.value)}
            placeholder="Написать сообщение..."
            maxLength={160}
            aria-label="Сообщение в чат"
            className="flex-1 min-w-0 min-h-[40px] rounded-xl bg-[#0E141B] border border-slate-700 px-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-[#D4A853]"
          />
          <button
            type="submit"
            disabled={!chatText.trim()}
            aria-label="Отправить сообщение"
            className="min-h-[40px] px-3.5 rounded-xl bg-[#D4A853] text-[#0E141B] hover:brightness-110 active:scale-[0.98] disabled:opacity-45 text-xs font-semibold flex items-center gap-1 transition-all duration-150 cursor-pointer shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      </div>
    </div>
  );
};
