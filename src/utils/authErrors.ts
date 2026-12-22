export type AuthMode = 'login' | 'register';

export interface AuthValidationResult {
  ok: boolean;
  error?: string;
}

export function validateEmailAuthForm(params: {
  mode: AuthMode;
  email: string;
  password: string;
  displayName?: string;
}): AuthValidationResult {
  const email = params.email.trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: 'Введите корректный адрес электронной почты.' };
  }
  if (params.password.length < 6) {
    return { ok: false, error: 'Пароль должен содержать минимум 6 символов.' };
  }
  if (params.mode === 'register') {
    const cleanName = (params.displayName || '').trim().replace(/\s+/g, ' ');
    if (cleanName.length < 2 || cleanName.length > 40) {
      return { ok: false, error: 'Имя игрока должно быть от 2 до 40 символов.' };
    }
  }
  return { ok: true };
}

export function isMobileUserAgent(userAgent: string): boolean {
  return /Android|iPhone|iPad|iPod|Mobile|Opera Mini|IEMobile/i.test(userAgent);
}

export function formatFirebaseAuthError(code: string, fallback?: string): string {
  switch (code) {
    case 'auth/invalid-email':
      return 'Неверный формат адреса электронной почты.';
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'Неверный email или пароль. Проверьте данные и попробуйте снова.';
    case 'auth/email-already-in-use':
      return 'Аккаунт с такой почтой уже существует. Перейдите во вкладку «Вход».';
    case 'auth/weak-password':
      return 'Пароль слишком простой. Используйте минимум 6 символов.';
    case 'auth/too-many-requests':
      return 'Слишком много попыток. Подождите пару минут и повторите.';
    case 'auth/operation-not-allowed':
      return 'Вход по Email и паролю ещё не включён в настройках Firebase (Authentication → Sign-in method → Email/Password).';
    case 'auth/unauthorized-domain':
      return 'Этот домен не разрешён для входа. Добавьте его в Firebase Console → Authentication → Settings → Authorized domains.';
    case 'auth/popup-blocked':
      return 'Браузер заблокировал окно входа. Попробуйте «Войти через Google (редирект)» или вход по Email.';
    case 'auth/operation-not-supported-in-this-environment':
      return 'Всплывающее окно Google не поддерживается здесь. Воспользуйтесь регистрацией по Email и паролю ниже.';
    case 'auth/network-request-failed':
      return 'Нет соединения для авторизации. Проверьте интернет и повторите попытку.';
    default:
      return fallback || 'Не удалось выполнить вход. Попробуйте ещё раз или используйте Email и пароль.';
  }
}
