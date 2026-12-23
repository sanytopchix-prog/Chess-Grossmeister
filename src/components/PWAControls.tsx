import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FileDown,
  RefreshCw,
  Smartphone,
  Sparkles,
  WifiOff,
  X,
} from 'lucide-react';
import { useAppUpdate } from '../hooks/useAppUpdate';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWA';
import { APP_RELEASE_NOTES } from '../utils/appVersion';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, isInIframe, isLocalFile, install } = usePWAInstall();
  const [modalOpen, setModalOpen] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen]);

  if (isInstalled || isLocalFile) return null;

  const appUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleCopyUrl = async () => {
    if (!appUrl) return;
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      setCopiedUrl(false);
    }
  };

  const handleInstallApp = async () => {
    const accepted = await install();
    if (accepted) {
      setModalOpen(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setModalOpen(true)}
        className="min-h-[40px] flex items-center gap-2 rounded-lg bg-[#161F29] border border-[#D4A853]/50 hover:border-[#D4A853] px-3.5 py-1.5 text-xs font-semibold text-[#D4A853] hover:bg-[#D4A853]/10 transition whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Скачать игру</span>
      </button>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="download-game-title"
            className="w-full max-w-md rounded-2xl bg-[#161F29] border border-slate-700 p-5 sm:p-6 shadow-2xl space-y-4 animate-modal-in"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="download-game-title" className="font-display text-2xl font-bold text-white">
                  Скачать «Гроссмейстер»
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Для ПК, ноутбуков и Android — играйте офлайн или установите как приложение
                </p>
              </div>
              <button
                type="button"
                aria-label="Закрыть окно"
                onClick={() => setModalOpen(false)}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg bg-[#0E141B] border border-slate-700 text-slate-300 hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Option 1: Direct single-file download */}
            <div className="rounded-xl bg-[#0E141B] border border-slate-800 p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <FileDown className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Автономный файл игры (.html)</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Скачивается одним файлом прямо в папку «Загрузки». Открывается двойным кликом на Windows, macOS, Linux и Android без интернета — доступны боты, учителя, задачи и режим на одном экране.
              </p>
              <a
                href="/api/download/offline"
                download="Grossmeister-Chess.html"
                className="w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 active:scale-[0.99] text-white text-sm font-semibold transition whitespace-nowrap"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>Скачать игру (.html)</span>
              </a>
            </div>

            {/* Option 2: Install as PWA app */}
            <div className="rounded-xl bg-[#0E141B] border border-slate-800 p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Smartphone className="w-4 h-4 text-[#D4A853] shrink-0" />
                <span>Установить как приложение (ярлык)</span>
              </div>

              {isInstallable ? (
                <>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Добавит значок «Гроссмейстер» на рабочий стол или экран телефона с запуском в отдельном окне.
                  </p>
                  <button
                    type="button"
                    onClick={handleInstallApp}
                    className="w-full min-h-[42px] flex items-center justify-center gap-2 rounded-xl bg-[#D4A853] hover:brightness-110 active:scale-[0.99] text-[#0E141B] text-sm font-semibold transition cursor-pointer"
                  >
                    <Download className="w-4 h-4 shrink-0" />
                    <span>Установить приложение</span>
                  </button>
                </>
              ) : isIOS ? (
                <p className="text-xs text-slate-300 leading-relaxed">
                  В Safari нажмите <strong className="text-white">Поделиться</strong> в нижней панели браузера и выберите <strong className="text-white">На экран «Домой»</strong>.
                </p>
              ) : isInIframe ? (
                <div className="space-y-2.5">
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Чтобы браузер разрешил установку ярлыка приложения, откройте клуб в отдельной вкладке и нажмите значок установки в адресной строке (или меню ⋮ → «Установить приложение»).
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={appUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 min-h-[40px] px-3 rounded-lg bg-[#D4A853] text-[#0E141B] hover:brightness-110 text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      <span>Открыть в новой вкладке</span>
                    </a>
                    <button
                      type="button"
                      onClick={handleCopyUrl}
                      className="min-h-[40px] px-3 rounded-lg bg-[#161F29] border border-slate-700 hover:border-slate-500 text-slate-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedUrl ? 'Скопировано' : 'Ссылка'}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Нажмите значок установки в правой части адресной строки Chrome / Edge, или откройте меню браузера (<strong className="text-white">⋮</strong>) и выберите <strong className="text-white">«Установить приложение»</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className="min-h-[38px] px-3 rounded-lg bg-[#161F29] border border-slate-700 hover:border-slate-500 text-slate-200 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedUrl ? 'Ссылка скопирована' : 'Скопировать ссылку на клуб'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const isLocalFile = typeof window !== 'undefined' && window.location.protocol === 'file:';
  if (isOnline || isLocalFile) return null;

  return (
    <div className="fixed bottom-20 md:bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600/95 px-3 py-2 text-xs font-semibold text-white shadow-lg">
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>Автономный режим — игра и задачи доступны офлайн</span>
    </div>
  );
};

export const VersionUpdateBanner: React.FC = () => {
  const {
    currentVersion,
    updateAvailable,
    remoteManifest,
    whatsNewVisible,
    isUpdating,
    applyUpdate,
    dismissUpdate,
    dismissWhatsNew,
  } = useAppUpdate();

  if (updateAvailable) {
    const targetVersion = remoteManifest?.version;
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-20 md:bottom-4 right-4 left-4 sm:left-auto sm:w-[370px] z-50 rounded-2xl bg-[#161F29]/95 backdrop-blur-md border border-[#D4A853]/70 shadow-[0_14px_40px_rgba(0,0,0,0.5)] p-4 text-slate-100 animate-panel-in"
      >
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#D4A853]/15 border border-[#D4A853]/40 flex items-center justify-center shrink-0">
            <RefreshCw className={`w-4 h-4 text-[#D4A853] ${isUpdating ? 'animate-spin' : ''}`} />
          </div>
          <div className="min-w-0 flex-1 space-y-1">
            <p className="text-sm font-bold text-white leading-snug">
              {targetVersion ? `Доступна версия ${targetVersion}` : 'Доступно обновление клуба'}
            </p>
            <p className="text-xs text-slate-300 leading-relaxed">
              {remoteManifest?.title || 'Обновите приложение, чтобы получить новые улучшения и анимации.'}
            </p>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                disabled={isUpdating}
                onClick={applyUpdate}
                className="min-h-[36px] px-3.5 rounded-lg bg-[#D4A853] hover:brightness-110 text-[#0E141B] text-xs font-bold flex items-center gap-1.5 ui-press cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isUpdating ? 'animate-spin' : ''}`} />
                <span>{isUpdating ? 'Обновление...' : 'Обновить'}</span>
              </button>
              <button
                type="button"
                disabled={isUpdating}
                onClick={dismissUpdate}
                className="min-h-[36px] px-3 rounded-lg bg-[#0E141B] border border-slate-700 hover:border-slate-500 text-slate-300 text-xs font-semibold ui-press cursor-pointer disabled:opacity-60"
              >
                Позже
              </button>
            </div>
          </div>
          <button
            type="button"
            aria-label="Закрыть уведомление об обновлении"
            onClick={dismissUpdate}
            className="min-h-[30px] min-w-[30px] rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800/70 transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  if (whatsNewVisible) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="fixed bottom-20 md:bottom-4 right-4 left-4 sm:left-auto sm:w-[380px] z-50 rounded-2xl bg-[#161F29]/95 backdrop-blur-md border border-[#26C2A3]/55 shadow-[0_14px_40px_rgba(0,0,0,0.5)] p-4 text-slate-100 animate-panel-in"
      >
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#26C2A3]/15 border border-[#26C2A3]/40 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-[#26C2A3]" />
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center gap-2">
              <p className="text-sm font-bold text-white leading-snug">
                Что нового · v{currentVersion}
              </p>
            </div>
            <p className="text-xs font-semibold text-[#D4A853]">{APP_RELEASE_NOTES.title}</p>
            <ul className="space-y-1 text-xs text-slate-300 leading-relaxed list-disc pl-4">
              {APP_RELEASE_NOTES.highlights.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <div className="pt-1.5">
              <button
                type="button"
                onClick={dismissWhatsNew}
                className="min-h-[34px] px-3.5 rounded-lg bg-[#26C2A3] hover:brightness-110 text-[#0E141B] text-xs font-bold ui-press cursor-pointer"
              >
                Отлично
              </button>
            </div>
          </div>
          <button
            type="button"
            aria-label="Закрыть список изменений"
            onClick={dismissWhatsNew}
            className="min-h-[30px] min-w-[30px] rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800/70 transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return null;
};
