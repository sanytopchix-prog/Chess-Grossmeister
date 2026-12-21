'use strict';

const { contextBridge } = require('electron');

contextBridge.exposeInMainWorld('grossmeisterDesktop', {
  platform: process.platform,
  isDesktopApp: true,
});
