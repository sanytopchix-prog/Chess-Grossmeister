import { useCallback, useEffect, useRef, useState } from 'react';
import {
  APP_VERSION,
  LAST_SEEN_VERSION_KEY,
  type RemoteVersionManifest,
  isUpdateAvailable,
  shouldShowWhatsNew,
} from '../utils/appVersion';

const CHECK_INTERVAL_MS = 5 * 60 * 1000;

function readLocalBuildId(): string {
  try {
    return typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : 'dev';
  } catch {
    return 'dev';
  }
}

function readLocalVersion(): string {
  try {
    return typeof __APP_VERSION__ === 'string' && __APP_VERSION__ ? __APP_VERSION__ : APP_VERSION;
  } catch {
    return APP_VERSION;
  }
}

export interface AppUpdateState {
  currentVersion: string;
  updateAvailable: boolean;
  remoteManifest: RemoteVersionManifest | null;
  whatsNewVisible: boolean;
  isUpdating: boolean;
  applyUpdate: () => void;
  dismissUpdate: () => void;
  dismissWhatsNew: () => void;
}

export function useAppUpdate(): AppUpdateState {
  const currentVersion = readLocalVersion();
  const currentBuildId = readLocalBuildId();

  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [remoteManifest, setRemoteManifest] = useState<RemoteVersionManifest | null>(null);
  const [whatsNewVisible, setWhatsNewVisible] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);

  const dismissedVersionKeyRef = useRef<string | null>(null);
  const lastCheckAtRef = useRef<number>(0);
  const waitingWorkerRef = useRef<ServiceWorker | null>(null);
  const reloadingRef = useRef<boolean>(false);

  // Detect first open after upgrading to a newer version
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(LAST_SEEN_VERSION_KEY);
      if (!stored) {
        // Brand-new visitor: store silently without showing an upgrade toast
        window.localStorage.setItem(LAST_SEEN_VERSION_KEY, currentVersion);
        return;
      }
      if (shouldShowWhatsNew(currentVersion, stored)) {
        setWhatsNewVisible(true);
      }
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }, [currentVersion]);

  const checkRemoteVersion = useCallback(
    async (force = false) => {
      if (typeof window === 'undefined' || window.location.protocol === 'file:') return;
      const now = Date.now();
      if (!force && now - lastCheckAtRef.current < CHECK_INTERVAL_MS) return;
      lastCheckAtRef.current = now;

      // Also ask the Service Worker to check for updates if registered
      if ('serviceWorker' in navigator) {
        try {
          const reg = await navigator.serviceWorker.getRegistration();
          if (reg) {
            if (reg.waiting) {
              waitingWorkerRef.current = reg.waiting;
              setUpdateAvailable(true);
            }
            reg.update().catch(() => {});
          }
        } catch {
          // Ignore SW lookup failures
        }
      }

      // Check version.json directly with cache busting (skip on local Vite dev fallback if unavailable)
      try {
        const res = await fetch(`/version.json?t=${now}`, {
          cache: 'no-store',
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) return;
        const contentType = res.headers.get('content-type') || '';
        if (!contentType.includes('json')) return;
        const data = (await res.json()) as RemoteVersionManifest;
        if (!data || typeof data.version !== 'string') return;

        // Avoid noisy reload loops in development mode where buildId changes on dev reloads
        if (currentBuildId === 'dev' && data.buildId === 'dev' && data.version === currentVersion) {
          return;
        }

        if (isUpdateAvailable(currentVersion, currentBuildId, data)) {
          const key = `${data.version}_${data.buildId || ''}`;
          if (dismissedVersionKeyRef.current !== key) {
            setRemoteManifest(data);
            setUpdateAvailable(true);
          }
        }
      } catch {
        // Ignore network errors (offline users keep playing normally)
      }
    },
    [currentBuildId, currentVersion]
  );

  useEffect(() => {
    if (typeof window === 'undefined' || window.location.protocol === 'file:') return;

    let regRef: ServiceWorkerRegistration | null = null;

    const attachWorkerListener = (worker: ServiceWorker) => {
      worker.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) {
          waitingWorkerRef.current = worker;
          setUpdateAvailable(true);
        }
      });
    };

    const onUpdateFound = () => {
      const installing = regRef?.installing;
      if (installing) {
        attachWorkerListener(installing);
      }
    };

    const onControllerChange = () => {
      if (reloadingRef.current) return;
      if (isUpdating) {
        reloadingRef.current = true;
        window.location.reload();
      }
    };

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => {
          if (!reg) return;
          regRef = reg;
          if (reg.waiting && navigator.serviceWorker.controller) {
            waitingWorkerRef.current = reg.waiting;
            setUpdateAvailable(true);
          }
          if (reg.installing) {
            attachWorkerListener(reg.installing);
          }
          reg.addEventListener('updatefound', onUpdateFound);
        })
        .catch(() => {});
    }

    const startupTimer = window.setTimeout(() => {
      checkRemoteVersion(true);
    }, 2000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkRemoteVersion(false);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.clearTimeout(startupTimer);
      document.removeEventListener('visibilitychange', onVisibility);
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      }
      if (regRef) {
        regRef.removeEventListener('updatefound', onUpdateFound);
      }
    };
  }, [checkRemoteVersion, isUpdating]);

  const applyUpdate = useCallback(() => {
    setIsUpdating(true);
    const waiting = waitingWorkerRef.current;

    if (waiting) {
      try {
        waiting.postMessage({ type: 'SKIP_WAITING' });
      } catch {
        // Fallback reload below
      }
      // Guarantee reload even if controllerchange doesn't fire quickly
      window.setTimeout(() => {
        if (!reloadingRef.current) {
          reloadingRef.current = true;
          window.location.reload();
        }
      }, 650);
      return;
    }

    if (typeof window.caches !== 'undefined') {
      window.caches
        .keys()
        .then((keys) => Promise.all(keys.map((k) => window.caches.delete(k))))
        .catch(() => {})
        .finally(() => {
          reloadingRef.current = true;
          window.location.reload();
        });
      return;
    }

    reloadingRef.current = true;
    window.location.reload();
  }, []);

  const dismissUpdate = useCallback(() => {
    if (remoteManifest) {
      dismissedVersionKeyRef.current = `${remoteManifest.version}_${remoteManifest.buildId || ''}`;
    } else {
      dismissedVersionKeyRef.current = 'sw_waiting';
    }
    setUpdateAvailable(false);
  }, [remoteManifest]);

  const dismissWhatsNew = useCallback(() => {
    setWhatsNewVisible(false);
    try {
      window.localStorage.setItem(LAST_SEEN_VERSION_KEY, currentVersion);
    } catch {
      // Ignore storage errors
    }
  }, [currentVersion]);

  return {
    currentVersion,
    updateAvailable,
    remoteManifest,
    whatsNewVisible,
    isUpdating,
    applyUpdate,
    dismissUpdate,
    dismissWhatsNew,
  };
}
