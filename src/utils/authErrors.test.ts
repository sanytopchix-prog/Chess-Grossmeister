import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatFirebaseAuthError,
  isMobileUserAgent,
  validateEmailAuthForm,
} from './authErrors';

test('validateEmailAuthForm validates register and login inputs', () => {
  assert.equal(
    validateEmailAuthForm({
      mode: 'register',
      email: 'player@example.com',
      password: 'secret',
      displayName: 'Александр',
    }).ok,
    true
  );

  assert.equal(
    validateEmailAuthForm({
      mode: 'register',
      email: 'bad-email',
      password: 'secret',
      displayName: 'Александр',
    }).ok,
    false
  );

  assert.equal(
    validateEmailAuthForm({
      mode: 'register',
      email: 'player@example.com',
      password: '123',
      displayName: 'Александр',
    }).ok,
    false
  );

  assert.equal(
    validateEmailAuthForm({
      mode: 'register',
      email: 'player@example.com',
      password: 'secret',
      displayName: 'A',
    }).ok,
    false
  );

  assert.equal(
    validateEmailAuthForm({
      mode: 'login',
      email: 'player@example.com',
      password: 'secret',
    }).ok,
    true
  );
});

test('isMobileUserAgent identifies phones and tablets without matching desktop browsers', () => {
  assert.equal(
    isMobileUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)'),
    true
  );
  assert.equal(
    isMobileUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Mobile'),
    true
  );
  assert.equal(
    isMobileUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/128.0.0.0'),
    false
  );
});

test('formatFirebaseAuthError maps common Firebase Auth codes to Russian explanations', () => {
  assert.match(formatFirebaseAuthError('auth/email-already-in-use'), /уже существует/i);
  assert.match(formatFirebaseAuthError('auth/operation-not-allowed'), /Email\/Password/i);
  assert.match(formatFirebaseAuthError('auth/popup-blocked'), /редирект/i);
  assert.match(formatFirebaseAuthError('auth/invalid-credential'), /Неверный email/i);
});
