import type { AdminLogAction, AnnouncementCategory } from '../types/chess.ts';

export const BOOTSTRAP_ADMIN_EMAIL = 'sanytopchix@gmail.com';

export const ANNOUNCEMENT_CATEGORIES: AnnouncementCategory[] = [
  'club',
  'tournament',
  'update',
  'guide',
];

export interface AnnouncementDraft {
  title: string;
  body: string;
  category: AnnouncementCategory;
  pinned: boolean;
}

export interface AdminPlayerEditDraft {
  displayName: string;
  elo: number;
  puzzleRating: number;
  isPublic: boolean;
}

export function validateAnnouncementDraft(draft: AnnouncementDraft): {
  ok: boolean;
  error?: string;
  sanitized?: AnnouncementDraft;
} {
  const title = draft.title.trim().replace(/\s+/g, ' ');
  if (title.length < 3 || title.length > 80) {
    return { ok: false, error: 'Заголовок должен содержать от 3 до 80 символов.' };
  }

  const body = draft.body.trim();
  if (body.length < 5 || body.length > 500) {
    return { ok: false, error: 'Текст объявления должен содержать от 5 до 500 символов.' };
  }

  const category: AnnouncementCategory = ANNOUNCEMENT_CATEGORIES.includes(draft.category)
    ? draft.category
    : 'club';

  return {
    ok: true,
    sanitized: {
      title,
      body,
      category,
      pinned: Boolean(draft.pinned),
    },
  };
}

export function validateBanReason(reason: string): {
  ok: boolean;
  error?: string;
  sanitized?: string;
} {
  const clean = reason.trim().replace(/\s+/g, ' ');
  if (clean.length < 3 || clean.length > 200) {
    return { ok: false, error: 'Причина блокировки должна содержать от 3 до 200 символов.' };
  }
  return { ok: true, sanitized: clean };
}

export function validateAdminPlayerEdit(draft: AdminPlayerEditDraft): {
  ok: boolean;
  error?: string;
  sanitized?: AdminPlayerEditDraft;
} {
  const displayName = draft.displayName.trim().replace(/\s+/g, ' ');
  if (displayName.length < 2 || displayName.length > 40) {
    return { ok: false, error: 'Имя игрока должно содержать от 2 до 40 символов.' };
  }

  const elo = Math.round(Number(draft.elo));
  if (!Number.isFinite(elo) || elo < 400 || elo > 3500) {
    return { ok: false, error: 'Рейтинг ELO должен быть от 400 до 3500.' };
  }

  const puzzleRating = Math.round(Number(draft.puzzleRating));
  if (!Number.isFinite(puzzleRating) || puzzleRating < 400 || puzzleRating > 3500) {
    return { ok: false, error: 'Рейтинг задач должен быть от 400 до 3500.' };
  }

  return {
    ok: true,
    sanitized: {
      displayName,
      elo,
      puzzleRating,
      isPublic: Boolean(draft.isPublic),
    },
  };
}

export function formatAdminActionLabel(action: AdminLogAction): string {
  switch (action) {
    case 'update_player':
      return 'Изменение профиля игрока';
    case 'toggle_visibility':
      return 'Видимость в рейтинге';
    case 'ban_user':
      return 'Блокировка игрока';
    case 'unban_user':
      return 'Разблокировка игрока';
    case 'update_tournament':
      return 'Статус турнира';
    case 'delete_tournament':
      return 'Удаление турнира';
    case 'remove_participant':
      return 'Исключение из турнира';
    case 'create_announcement':
      return 'Публикация новости';
    case 'update_announcement':
      return 'Редактирование новости';
    case 'delete_announcement':
      return 'Удаление новости';
    case 'grant_admin':
      return 'Выдача прав администратора';
    case 'revoke_admin':
      return 'Снятие прав администратора';
    case 'reply_support_ticket':
      return 'Ответ в техподдержке';
    case 'update_support_ticket':
      return 'Статус обращения';
    default:
      return action;
  }
}

export function formatAnnouncementCategoryLabel(category: AnnouncementCategory): string {
  switch (category) {
    case 'tournament':
      return 'Турниры';
    case 'update':
      return 'Обновления';
    case 'guide':
      return 'Советы';
    case 'club':
    default:
      return 'Клуб';
  }
}

export const STARTER_CLUB_NEWS: AnnouncementDraft[] = [
  {
    title: 'Добро пожаловать в обновлённый шахматный клуб',
    body: 'В разделе «Клуб» теперь собраны новости, турниры, список друзей и ваш личный архив партий с разбором ходов.\n\nВойдите через Google, чтобы сохранять прогресс, участвовать в турнирах и следить за рейтингом.',
    category: 'club',
    pinned: true,
  },
  {
    title: 'Турниры клуба и система друзей',
    body: 'Создавайте открытые турниры по блицу, рапиду или без часов, записывайтесь на участие и добавляйте соперников в друзья прямо из таблицы рейтинга.',
    category: 'tournament',
    pinned: false,
  },
  {
    title: 'Как разбирать свои партии',
    body: 'Откройте любую завершённую партию в разделе «Рейтинг → История партий», пролистайте ходы шаг за шагом и сохраните её в «Архив партий» со своими заметками.',
    category: 'guide',
    pinned: false,
  },
];

