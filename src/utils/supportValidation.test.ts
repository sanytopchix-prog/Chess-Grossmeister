import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateSupportReply,
  validateSupportTicketDraft,
  formatSupportCategoryLabel,
  formatSupportStatusLabel,
} from './supportValidation.ts';

test('validateSupportTicketDraft accepts valid input and normalizes whitespace', () => {
  const res = validateSupportTicketDraft({
    category: 'bug',
    subject: '  Проблема   с часами  ',
    message: '  Время остановилось после хода.  ',
  });
  assert.equal(res.ok, true);
  assert.equal(res.sanitized?.subject, 'Проблема с часами');
  assert.equal(res.sanitized?.message, 'Время остановилось после хода.');
});

test('validateSupportTicketDraft rejects out-of-bounds subject or message', () => {
  assert.equal(
    validateSupportTicketDraft({ category: 'other', subject: 'Hi', message: 'Valid message text' }).ok,
    false
  );
  assert.equal(
    validateSupportTicketDraft({ category: 'other', subject: 'Valid', message: 'No' }).ok,
    false
  );
  assert.equal(
    validateSupportTicketDraft({
      category: 'feature',
      subject: 'Valid subject',
      message: 'x'.repeat(1001),
    }).ok,
    false
  );
});

test('validateSupportReply enforces reply text when status is answered', () => {
  assert.equal(validateSupportReply({ status: 'answered', adminReply: '' }).ok, false);
  assert.equal(validateSupportReply({ status: 'answered', adminReply: 'Исправлено!' }).ok, true);
  assert.equal(validateSupportReply({ status: 'closed', adminReply: '' }).ok, true);
  assert.equal(validateSupportReply({ status: 'closed', adminReply: 'y'.repeat(1001) }).ok, false);
  assert.equal(formatSupportCategoryLabel('bug'), 'Ошибка / сбой');
  assert.equal(formatSupportStatusLabel('answered'), 'Есть ответ');
});
