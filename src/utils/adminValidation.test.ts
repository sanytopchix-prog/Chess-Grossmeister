import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatAdminActionLabel,
  formatAnnouncementCategoryLabel,
  STARTER_CLUB_NEWS,
  validateAdminPlayerEdit,
  validateAnnouncementDraft,
  validateBanReason,
} from './adminValidation.ts';

test('validateAnnouncementDraft enforces title, body bounds, and category fallback', () => {
  assert.equal(
    validateAnnouncementDraft({
      title: 'Hi',
      body: 'Достаточно длинный текст',
      category: 'club',
      pinned: false,
    }).ok,
    false
  );
  assert.equal(
    validateAnnouncementDraft({
      title: 'Турнир недели',
      body: 'Ок',
      category: 'tournament',
      pinned: true,
    }).ok,
    false
  );
  const ok = validateAnnouncementDraft({
    title: '  Большой   турнир  ',
    body: '  Старт в субботу в 19:00!  ',
    category: 'tournament',
    pinned: true,
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.sanitized?.title, 'Большой турнир');
  assert.equal(ok.sanitized?.body, 'Старт в субботу в 19:00!');
  assert.equal(ok.sanitized?.category, 'tournament');
  assert.equal(ok.sanitized?.pinned, true);
});

test('starter club news drafts all pass validation', () => {
  assert.equal(STARTER_CLUB_NEWS.length, 3);
  for (const draft of STARTER_CLUB_NEWS) {
    assert.equal(validateAnnouncementDraft(draft).ok, true);
  }
});

test('validateBanReason enforces length and collapses whitespace', () => {
  assert.equal(validateBanReason('no').ok, false);
  assert.equal(validateBanReason('x'.repeat(201)).ok, false);
  const ok = validateBanReason('  Нарушение   правил  клуба ');
  assert.equal(ok.ok, true);
  assert.equal(ok.sanitized, 'Нарушение правил клуба');
});

test('validateAdminPlayerEdit enforces name and rating ranges', () => {
  assert.equal(
    validateAdminPlayerEdit({ displayName: 'А', elo: 1200, puzzleRating: 1200, isPublic: true }).ok,
    false
  );
  assert.equal(
    validateAdminPlayerEdit({ displayName: 'Игрок', elo: 3900, puzzleRating: 1200, isPublic: true }).ok,
    false
  );
  assert.equal(
    validateAdminPlayerEdit({ displayName: 'Игрок', elo: 1200, puzzleRating: 200, isPublic: true }).ok,
    false
  );
  const ok = validateAdminPlayerEdit({
    displayName: '  Анна   Петрова ',
    elo: 1450.4,
    puzzleRating: 1520.2,
    isPublic: false,
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.sanitized?.displayName, 'Анна Петрова');
  assert.equal(ok.sanitized?.elo, 1450);
  assert.equal(ok.sanitized?.puzzleRating, 1520);
  assert.equal(ok.sanitized?.isPublic, false);
});

test('format labels return Russian descriptions', () => {
  assert.equal(formatAdminActionLabel('ban_user'), 'Блокировка игрока');
  assert.equal(formatAdminActionLabel('create_announcement'), 'Публикация новости');
  assert.equal(formatAdminActionLabel('update_announcement'), 'Редактирование новости');
  assert.equal(formatAdminActionLabel('grant_admin'), 'Выдача прав администратора');
  assert.equal(formatAnnouncementCategoryLabel('tournament'), 'Турниры');
  assert.equal(formatAnnouncementCategoryLabel('guide'), 'Советы');
  assert.equal(formatAnnouncementCategoryLabel('update'), 'Обновления');
  assert.equal(formatAnnouncementCategoryLabel('club'), 'Клуб');
});
