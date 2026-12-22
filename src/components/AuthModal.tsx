import React, { useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  updateProfile,
} from 'firebase/auth';
import { Mail, Lock, User, X } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import {
  formatFirebaseAuthError,
  isMobileUserAgent,
  validateEmailAuthForm,
  type AuthMode,
} from '../utils/authErrors';
import { isNativeWebViewShell } from '../utils/onlineEndpoint';

interface Props {
  open: boolean;
  onClose: () => void;
  onRegisteredName?: (displayName: string) => void;
}

export const AuthModal: React.FC<Props> = ({ open, onClose, onRegisteredName }) => {
  const [mode, setMode] = useState<AuthMode>('register');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const isNativeApk =
    typeof window !== 'undefined' && isNativeWebViewShell(window.location);
  const isMobile =
    typeof navigator !== 'undefined' && isMobileUserAgent(navigator.userAgent);

  useEffect(() => {
    if (!open) {
      setError(null);
      setNotice(null);
    }
  }, [open]);

  if (!open) return null;

  const extractCode = (err: unknown): string =>
    err && typeof err === 'object' && 'code' in err ? String(err.code) : '';

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const checked = validateEmailAuthForm({ mode, email, password, displayName });
    if (!checked.ok) {
      setError(checked.error || 'Проверьте заполнение полей.');
      return;
    }

    setBusy(true);
    try {
      const cleanEmail = email.trim();
      if (mode === 'register') {
        const cleanName = displayName.trim().replace(/\s+/g, ' ').slice(0, 40);
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        await updateProfile(cred.user, { displayName: cleanName });
        onRegisteredName?.(cleanName);
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // User can resend verification from the club banner
        }
        onClose();
      } else {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
        onClose();
      }
    } catch (err) {
      setError(formatFirebaseAuthError(extractCode(err)));
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async () => {
    setError(null);
    setNotice(null);
    const cleanEmail = email.trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Сначала введите свой адрес электронной почты выше.');
      return;
    }
    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setNotice(`Письмо для сброса пароля отправлено на ${cleanEmail}.`);
    } catch (err) {
      setError(formatFirebaseAuthError(extractCode(err)));
    } finally {
      setBusy(false);
    }
  };

  const handleGooglePopup = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
      onClose();
    } catch (err) {
      const code = extractCode(err);
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      if (
        (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') &&
        isMobile &&
        !isNativeApk
      ) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirErr) {
          setError(formatFirebaseAuthError(extractCode(redirErr)));
          return;
        }
      }
      setError(formatFirebaseAuthError(code));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleRedirect = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err) {
      setError(formatFirebaseAuthError(extractCode(err)));
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Вход и регистрация в клубе"
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 animate-outcome-scrim"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="w-full max-w-md bg-[#161F29] border border-slate-700 rounded-2xl p-6 shadow-2xl space-y-5 animate-modal-in">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-medium text-[#D4A853]">Шахматный клуб</p>
            <h2 className="font-display text-2xl font-bold text-white">
              {mode === 'register' ? 'Регистрация игрока' : 'Вход в аккаунт'}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Закрыть окно входа"
            onClick={onClose}
            className="min-h-[38px] min-w-[38px] rounded-lg bg-[#0E141B] border border-slate-700 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#0E141B] border border-slate-800">
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
              setNotice(null);
            }}
            className={`min-h-[40px] rounded-lg text-xs font-semibold ui-press cursor-pointer ${
              mode === 'register' ? 'bg-[#D4A853] text-[#0E141B]' : 'text-slate-300 hover:text-white'
            }`}
          >
            Регистрация
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
              setNotice(null);
            }}
            className={`min-h-[40px] rounded-lg text-xs font-semibold ui-press cursor-pointer ${
              mode === 'login' ? 'bg-[#D4A853] text-[#0E141B]' : 'text-slate-300 hover:text-white'
            }`}
          >
            Вход
          </button>
        </div>

        {/* Email / Password Form (works natively on iOS, Android, APK, Desktop) */}
        <form onSubmit={handleEmailSubmit} className="space-y-3">
          {mode === 'register' && (
            <div className="space-y-1">
              <label htmlFor="auth-name" className="block text-xs font-medium text-slate-300">
                Имя в клубе
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  required
                  minLength={2}
                  maxLength={40}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Например: Александр"
                  className="w-full min-h-[44px] rounded-xl bg-[#0E141B] border border-slate-700 pl-9 pr-3 text-sm text-white focus:outline-none focus:border-[#D4A853]"
                />
              </div>
            </div>
          )}

          <div className="space-y-1">
            <label htmlFor="auth-email" className="block text-xs font-medium text-slate-300">
              Email
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                inputMode="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full min-h-[44px] rounded-xl bg-[#0E141B] border border-slate-700 pl-9 pr-3 text-sm text-white focus:outline-none focus:border-[#D4A853]"
              />
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="auth-password" className="block text-xs font-medium text-slate-300">
              Пароль
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="auth-password"
                type="password"
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Минимум 6 символов"
                className="w-full min-h-[44px] rounded-xl bg-[#0E141B] border border-slate-700 pl-9 pr-3 text-sm text-white focus:outline-none focus:border-[#D4A853]"
              />
            </div>
          </div>

          {error && (
            <p className="text-xs text-rose-200 bg-rose-950/60 border border-rose-800/60 rounded-xl px-3 py-2 break-words">
              {error}
            </p>
          )}
          {notice && (
            <p className="text-xs text-emerald-200 bg-emerald-950/60 border border-emerald-800/60 rounded-xl px-3 py-2">
              {notice}
            </p>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[46px] rounded-xl bg-[#81B64C] hover:bg-[#8FC25A] disabled:opacity-55 text-white text-sm font-semibold ui-press cursor-pointer"
          >
            {busy
              ? 'Подождите...'
              : mode === 'register'
                ? 'Создать аккаунт'
                : 'Войти'}
          </button>

          {mode === 'login' && (
            <button
              type="button"
              disabled={busy}
              onClick={handlePasswordReset}
              className="w-full text-center text-xs text-slate-400 hover:text-[#D4A853] transition cursor-pointer pt-0.5"
            >
              Забыли пароль?
            </button>
          )}
        </form>

        {/* Google Sign-In Section */}
        {!isNativeApk && (
          <div className="space-y-2.5 pt-1 border-t border-slate-800">
            <p className="text-[11px] text-slate-400 text-center">или продолжить через Google</p>
            <button
              type="button"
              disabled={busy}
              onClick={handleGooglePopup}
              className="w-full min-h-[44px] rounded-xl bg-[#0E141B] border border-slate-700 hover:border-[#D4A853] disabled:opacity-55 text-white text-sm font-semibold ui-press cursor-pointer flex items-center justify-center gap-2.5"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              <span>Войти через Google</span>
            </button>

            {isMobile && (
              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleRedirect}
                className="w-full text-center text-xs text-slate-400 hover:text-white underline cursor-pointer"
              >
                Не открывается окно? Войти через переадресацию
              </button>
            )}
          </div>
        )}

        {isNativeApk && (
          <p className="text-[11px] text-slate-400 text-center border-t border-slate-800 pt-3">
            В приложении Android используйте регистрацию по Email и паролю — она работает прямо внутри приложения без сторонних вкладок.
          </p>
        )}
      </div>
    </div>
  );
};
