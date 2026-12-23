import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  LifeBuoy,
  LogIn,
  MessageSquareText,
  RefreshCw,
  Send,
} from 'lucide-react';
import type { SupportTicketCategory, SupportTicketRecord } from '../types/chess';
import {
  SUPPORT_CATEGORIES,
  formatSupportCategoryLabel,
  formatSupportStatusLabel,
  type SupportTicketDraft,
} from '../utils/supportValidation';

interface Props {
  isAuthenticated: boolean;
  emailVerified: boolean;
  isFileMode: boolean;
  bannedReason?: string | null;
  playerName: string;
  tickets: SupportTicketRecord[];
  loading: boolean;
  onSignIn: () => void;
  onRefresh: () => void;
  onSubmitTicket: (draft: SupportTicketDraft) => Promise<void>;
}

function formatDateTime(ms: number): string {
  try {
    return new Date(ms).toLocaleString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const SupportView: React.FC<Props> = ({
  isAuthenticated,
  emailVerified,
  isFileMode,
  bannedReason,
  playerName,
  tickets,
  loading,
  onSignIn,
  onRefresh,
  onSubmitTicket,
}) => {
  const [category, setCategory] = useState<SupportTicketCategory>('bug');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const canSubmit = isAuthenticated && emailVerified && !isFileMode && !bannedReason;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || submitting) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await onSubmitTicket({ category, subject, message });
      setSubject('');
      setMessage('');
      setCategory('bug');
      setFeedback({
        kind: 'ok',
        text: 'Обращение отправлено. Ответ команды клуба появится в списке справа.',
      });
    } catch (err) {
      setFeedback({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Не удалось отправить обращение.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#D4A853] mb-1">Помощь игрокам</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-white leading-tight flex items-center gap-2.5">
            <LifeBuoy className="w-7 h-7 text-[#D4A853] shrink-0" />
            <span>Служба поддержки</span>
          </h1>
          <p className="text-sm text-slate-400 mt-1.5 max-w-2xl">
            Сообщите об ошибке, проблеме с входом или рейтингом, либо поделитесь идеей по улучшению клуба.
          </p>
        </div>

        {isAuthenticated && !isFileMode && (
          <button
            type="button"
            disabled={loading}
            onClick={onRefresh}
            className="min-h-[40px] self-start sm:self-auto px-4 py-2 rounded-xl bg-[#161F29] border border-slate-700 hover:border-[#D4A853] text-xs font-semibold text-slate-200 flex items-center gap-2 ui-press cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Обновить обращения</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
        {/* Ticket Creation Form */}
        <div className="lg:col-span-2 bg-[#121A23] border border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4 h-fit">
          <h2 className="font-display text-2xl font-bold text-white">Новое обращение</h2>

          {isFileMode ? (
            <div className="p-4 rounded-xl bg-[#0E141B] border border-slate-800 text-sm text-slate-300 leading-relaxed">
              Служба поддержки доступна в онлайн-версии клуба. Откройте клуб в браузере, чтобы отправить заявку и получить ответ.
            </div>
          ) : !isAuthenticated ? (
            <div className="space-y-4">
              <p className="text-sm text-slate-300 leading-relaxed">
                Войдите в аккаунт клуба, чтобы создать обращение и отслеживать ответы администраторов.
              </p>
              <button
                type="button"
                onClick={onSignIn}
                className="w-full min-h-[44px] px-4 rounded-xl bg-[#D4A853] text-[#0E141B] font-semibold text-sm flex items-center justify-center gap-2 hover:brightness-110 ui-press cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Войти в клуб</span>
              </button>
            </div>
          ) : !emailVerified ? (
            <div className="p-4 rounded-xl bg-amber-950/40 border border-amber-700/50 text-xs text-amber-100 leading-relaxed">
              Чтобы отправить обращение, подтвердите вашу электронную почту в уведомлении вверху страницы.
            </div>
          ) : bannedReason ? (
            <div className="p-4 rounded-xl bg-rose-950/50 border border-rose-800/60 text-xs text-rose-200 leading-relaxed">
              Создание новых обращений временно ограничено: <strong>{bannedReason}</strong>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <p className="text-xs text-slate-400 mb-1">Отправитель</p>
                <p className="text-sm font-medium text-white">{playerName}</p>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1.5">Категория</label>
                <div className="grid grid-cols-2 gap-2">
                  {SUPPORT_CATEGORIES.map((cat) => {
                    const active = category === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold ui-press cursor-pointer text-left ${
                          active
                            ? 'bg-[#D4A853]/15 border-[#D4A853] text-[#D4A853]'
                            : 'bg-[#0E141B] border-slate-700/80 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {formatSupportCategoryLabel(cat)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label htmlFor="support-subject" className="block text-xs text-slate-400 mb-1">
                  Тема (3–80 символов)
                </label>
                <input
                  id="support-subject"
                  type="text"
                  required
                  minLength={3}
                  maxLength={80}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder="Например: вопрос по турниру или доске"
                  className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#0E141B] border border-slate-700 focus:border-[#D4A853] focus:outline-none text-sm text-white placeholder:text-slate-500"
                />
              </div>

              <div>
                <label htmlFor="support-message" className="block text-xs text-slate-400 mb-1">
                  Описание (5–1000 символов)
                </label>
                <textarea
                  id="support-message"
                  required
                  minLength={5}
                  maxLength={1000}
                  rows={5}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Подробно опишите ситуацию, чтобы мы быстрее помогли…"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#0E141B] border border-slate-700 focus:border-[#D4A853] focus:outline-none text-sm text-white placeholder:text-slate-500 resize-y"
                />
                <p className="text-[11px] text-slate-500 text-right mt-1 font-mono-tabular">
                  {message.length}/1000
                </p>
              </div>

              {feedback && (
                <div
                  className={`px-3.5 py-2.5 rounded-xl border text-xs ${
                    feedback.kind === 'ok'
                      ? 'bg-emerald-950/50 border-emerald-700/60 text-emerald-200'
                      : 'bg-rose-950/50 border-rose-800/60 text-rose-200'
                  }`}
                >
                  {feedback.text}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[44px] rounded-xl bg-[#D4A853] text-[#0E141B] text-sm font-semibold flex items-center justify-center gap-2 hover:brightness-110 ui-press cursor-pointer disabled:opacity-60"
              >
                <Send className="w-4 h-4" />
                <span>{submitting ? 'Отправляем…' : 'Отправить обращение'}</span>
              </button>
            </form>
          )}

          {/* Quick Tips */}
          <div className="pt-4 border-t border-slate-800 space-y-2 text-xs text-slate-400">
            <p className="font-semibold text-slate-200">Частые вопросы</p>
            <p>
              <strong className="text-slate-300">Медленный онлайн-отклик?</strong> Проверьте пинг рядом со статусом подключения и выберите стабильный Wi-Fi или 4G.
            </p>
            <p>
              <strong className="text-slate-300">Оформление доски и фигур:</strong> нажмите кнопку «Оформление» в разделе «Играть» — доступно 7 тем досок и 4 стиля фигур.
            </p>
          </div>
        </div>

        {/* User Ticket History */}
        <div className="lg:col-span-3 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-bold text-white">Мои обращения</h2>
            {isAuthenticated && (
              <span className="text-xs text-slate-400 font-mono-tabular">{tickets.length}</span>
            )}
          </div>

          {!isAuthenticated ? (
            <div className="bg-[#121A23] border border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-400">
              После входа здесь появится история ваших обращений и ответы поддержки.
            </div>
          ) : loading && tickets.length === 0 ? (
            <div className="bg-[#121A23] border border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-400">
              Загружаем обращения…
            </div>
          ) : tickets.length === 0 ? (
            <div className="bg-[#121A23] border border-slate-800 rounded-2xl p-8 text-center space-y-2">
              <MessageSquareText className="w-8 h-8 text-slate-600 mx-auto" />
              <p className="text-sm text-slate-300 font-medium">У вас пока нет обращений</p>
              <p className="text-xs text-slate-500">
                Если возникнет вопрос или найдётся ошибка — напишите нам через форму слева.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {tickets.map((t) => {
                const statusClass =
                  t.status === 'answered'
                    ? 'text-emerald-300 bg-emerald-950/50 border-emerald-700/60'
                    : t.status === 'closed'
                      ? 'text-slate-400 bg-slate-900 border-slate-700'
                      : 'text-[#D4A853] bg-[#D4A853]/10 border-[#D4A853]/40';

                return (
                  <article
                    key={t.ticketId}
                    className="bg-[#121A23] border border-slate-800 rounded-2xl p-5 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-semibold text-slate-400">
                          {formatSupportCategoryLabel(t.category)} · {formatDateTime(t.createdAtMs)}
                        </p>
                        <h3 className="text-base font-semibold text-white mt-0.5 break-words">
                          {t.subject}
                        </h3>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-[11px] font-semibold shrink-0 ${statusClass}`}
                      >
                        {t.status === 'answered' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <Clock className="w-3.5 h-3.5" />
                        )}
                        {formatSupportStatusLabel(t.status)}
                      </span>
                    </div>

                    <p className="text-sm text-slate-300 whitespace-pre-line break-words">
                      {t.message}
                    </p>

                    {t.adminReply ? (
                      <div className="p-3.5 rounded-xl bg-emerald-950/30 border border-emerald-800/50 space-y-1">
                        <p className="text-[11px] font-semibold text-emerald-300">
                          Ответ поддержки{t.adminReplierName ? ` · ${t.adminReplierName}` : ''}
                        </p>
                        <p className="text-sm text-slate-100 whitespace-pre-line break-words">
                          {t.adminReply}
                        </p>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">
                        Ожидает ответа администратора.
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
