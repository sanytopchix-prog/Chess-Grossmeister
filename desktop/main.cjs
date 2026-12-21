'use strict';

const { app, BrowserWindow, Menu, dialog, net, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const ONLINE_CLUB_URL =
  process.env.CHESS_CLUB_URL ||
  'https://remix-studio-6836.ai.studio';

let mainWindow = null;

function isSafeExternalUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function getOfflineHtmlPath() {
  return path.join(__dirname, '..', 'dist', 'grossmeister-offline.html');
}

function loadOfflineMode(win) {
  const offlinePath = getOfflineHtmlPath();
  if (fs.existsSync(offlinePath)) {
    win.loadFile(offlinePath);
    return true;
  }
  return false;
}

async function isUrlReachable(targetUrl) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await net.fetch(targetUrl, {
      method: 'GET',
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function loadOnlineMode(win) {
  const ok = await isUrlReachable(ONLINE_CLUB_URL);
  if (!ok) {
    dialog.showMessageBox(win, {
      type: 'info',
      title: 'Онлайн-клуб недоступен',
      message: 'Онлайн-адрес клуба сейчас не отвечает или приложение ещё не опубликовано.',
      detail:
        'Запущена встроенная версия игры: доступны боты, учителя, задачи и игра вдвоём на одном экране.\n\nЧтобы подключить онлайн-клуб (игру по сети, новости, турниры и вход Google), сначала опубликуйте приложение и укажите постоянный адрес.',
      buttons: ['Понятно'],
    });
    loadOfflineMode(win);
    return;
  }
  win.loadURL(ONLINE_CLUB_URL);
}

function buildMenu(win) {
  const template = [
    {
      label: 'Игра',
      submenu: [
        {
          label: 'Встроенная версия (работает всегда)',
          click: () => loadOfflineMode(win),
        },
        {
          label: 'Онлайн-клуб (турниры, новости, сеть)',
          click: () => {
            loadOnlineMode(win).catch(() => loadOfflineMode(win));
          },
        },
        { type: 'separator' },
        {
          label: 'Перезагрузить',
          accelerator: 'CmdOrCtrl+R',
          click: () => win.reload(),
        },
        { type: 'separator' },
        {
          label: 'Выход',
          accelerator: 'Alt+F4',
          click: () => app.quit(),
        },
      ],
    },
    {
      label: 'Вид',
      submenu: [
        {
          label: 'На весь экран',
          accelerator: 'F11',
          click: () => win.setFullScreen(!win.isFullScreen()),
        },
        { role: 'resetZoom', label: 'Сбросить масштаб' },
        { role: 'zoomIn', label: 'Увеличить' },
        { role: 'zoomOut', label: 'Уменьшить' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function isAuthPopupUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    return (
      parsed.hostname === 'accounts.google.com' ||
      parsed.hostname.endsWith('.firebaseapp.com') ||
      parsed.hostname.endsWith('.google.com')
    );
  } catch {
    return false;
  }
}

function createWindow() {
  const iconPath = path.join(__dirname, '..', 'public', 'pwa-512x512.png');
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: '#0E141B',
    title: 'Гроссмейстер — Шахматный клуб',
    icon: fs.existsSync(iconPath) ? iconPath : undefined,
    autoHideMenuBar: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAuthPopupUrl(url)) {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 680,
          backgroundColor: '#0E141B',
          autoHideMenuBar: true,
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
          },
        },
      };
    }
    if (isSafeExternalUrl(url)) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (url.startsWith('file://')) return;
    try {
      const target = new URL(url);
      const club = new URL(ONLINE_CLUB_URL);
      if (target.origin === club.origin) return;
      if (
        target.hostname.endsWith('.firebaseapp.com') ||
        target.hostname === 'accounts.google.com'
      ) {
        return;
      }
    } catch {
      // fall through to external open
    }
    event.preventDefault();
    if (isSafeExternalUrl(url)) {
      shell.openExternal(url);
    }
  });

  win.webContents.on('did-fail-load', (_event, errorCode) => {
    if (errorCode !== -3) {
      loadOfflineMode(win);
    }
  });

  buildMenu(win);

  if (process.env.CHESS_START_OFFLINE === '1') {
    loadOfflineMode(win);
  } else {
    loadOnlineMode(win).catch(() => loadOfflineMode(win));
  }

  mainWindow = win;
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
