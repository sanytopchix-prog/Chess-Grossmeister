export const APP_VERSION = '0.1.0';

export const APP_RELEASE_NOTES: { version: string; title: string; highlights: string[] } = {
  version: APP_VERSION,
  title: 'Анимации ходов и контроль версий',
  highlights: [
    'Добавлены анимации оценки ходов: бриллиантовый (!!), сильный (!), лучший (★), неточность (?!), ошибка (?) и зевок (??).',
    'Эффекты взятия, рокировки, превращения пешки и шаха со звуковым сопровождением.',
    'Автоматическое уведомление о выходе новой версии клуба с обновлением в одно нажатие.',
  ],
};

export interface RemoteVersionManifest {
  version: string;
  buildId: string;
  title?: string;
  highlights?: string[];
}

export const LAST_SEEN_VERSION_KEY = 'gm_last_seen_app_version_v1';

/**
 * Compares two semver strings like "2.5.0" and "2.4.9".
 * Returns >0 if a > b, <0 if a < b, 0 if equal.
 */
export function compareVersions(a: string, b: string): number {
  const parse = (v: string) =>
    String(v || '')
      .replace(/^v/i, '')
      .split('.')
      .map((part) => {
        const n = Number.parseInt(part, 10);
        return Number.isFinite(n) && n >= 0 ? n : 0;
      });
  const pa = parse(a);
  const pb = parse(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da !== db) return da - db;
  }
  return 0;
}

export function isUpdateAvailable(
  localVersion: string,
  localBuildId: string,
  remote: RemoteVersionManifest | null | undefined
): boolean {
  if (!remote || !remote.version) return false;
  if (compareVersions(remote.version, localVersion) > 0) return true;
  if (
    compareVersions(remote.version, localVersion) === 0 &&
    Boolean(remote.buildId) &&
    Boolean(localBuildId) &&
    remote.buildId !== localBuildId
  ) {
    return true;
  }
  return false;
}

export function shouldShowWhatsNew(
  currentVersion: string,
  lastSeenVersion: string | null | undefined
): boolean {
  if (!lastSeenVersion) return false;
  return compareVersions(currentVersion, lastSeenVersion) > 0;
}
