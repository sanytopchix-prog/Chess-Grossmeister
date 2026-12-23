import type { SupportTicketCategory, SupportTicketStatus } from '../types/chess.ts';

export const SUPPORT_CATEGORIES: SupportTicketCategory[] = [
  'bug',
  'account',
  'feature',
  'other',
];

export const SUPPORT_STATUSES: SupportTicketStatus[] = [
  'open',
  'answered',
  'closed',
];

export interface SupportTicketDraft {
  category: SupportTicketCategory;
  subject: string;
  message: string;
}

export interface SupportReplyDraft {
  status: SupportTicketStatus;
  adminReply: string;
}

export function formatSupportCategoryLabel(category: SupportTicketCategory): string {
  switch (category) {
    case 'bug':
      return 'Ошибка / сбой';
    case 'account':
      return 'Аккаунт и рейтинг';
    case 'feature':
      return 'Предложение';
    case 'other':
    default:
      return 'Другой вопрос';
  }
}

export function formatSupportStatusLabel(status: SupportTicketStatus): string {
  switch (status) {
    case 'answered':
      return 'Есть ответ';
    case 'closed':
      return 'Закрыто';
    case 'open':
    default:
      return 'Открыто';
  }
}

export function validateSupportTicketDraft(draft: SupportTicketDraft): {
  ok: boolean;
  error?: string;
  sanitized?: SupportTicketDraft;
} {
  const category: SupportTicketCategory = SUPPORT_CATEGORIES.includes(draft.category)
    ? draft.category
    : 'other';

  const subject = draft.subject.trim().replace(/\s+/g, ' ');
  if (subject.length < 3 || subject.length > 80) {
    return { ok: false, error: 'Тема обращения должна содержать от 3 до 80 символов.' };
  }

  const message = draft.message.trim();
  if (message.length < 5 || message.length > 1000) {
    return { ok: false, error: 'Описание должно содержать от 5 до 1000 символов.' };
  }

  return {
    ok: true,
    sanitized: { category, subject, message },
  };
}

export function validateSupportReply(draft: SupportReplyDraft): {
  ok: boolean;
  error?: string;
  sanitized?: SupportReplyDraft;
} {
  const status: SupportTicketStatus = SUPPORT_STATUSES.includes(draft.status)
    ? draft.status
    : 'answered';

  const adminReply = draft.adminReply.trim();
  if (adminReply.length > 1000) {
    return { ok: false, error: 'Ответ не должен превышать 1000 символов.' };
  }

  if (status === 'answered' && adminReply.length < 2) {
    return { ok: false, error: 'Введите текст ответа для пользователя.' };
  }

  return {
    ok: true,
    sanitized: { status, adminReply },
  };
}
