'use strict';

const { contextBridge, ipcRenderer } = require('electron');

if (process.isMainFrame && location.pathname === '/workbench' &&
    ipcRenderer.sendSync('studio-editor:available') === true) {
  contextBridge.exposeInMainWorld('jingliuScriptInbox', {
    open: (shotCount, diagnosis) => ipcRenderer.invoke('studio-script:open', shotCount, diagnosis),
    review: (id, action) => ipcRenderer.invoke('studio-script:review', id, action),
  })
  contextBridge.exposeInMainWorld('jingliuEditor', {
    show: (top, episode, theme) => ipcRenderer.invoke('studio-editor:place', top, episode, theme),
    hide: () => ipcRenderer.invoke('studio-editor:place', null),
    setTheme: theme => ipcRenderer.invoke('studio-editor:theme', theme),
    action: id => ipcRenderer.invoke('studio-editor:action', id),
    onShot: callback => {
      const listener = (_, target) => callback(target)
      ipcRenderer.on('studio-editor:shot', listener)
      return () => ipcRenderer.removeListener('studio-editor:shot', listener)
    },
    onBar: callback => {
      const listener = (_, state) => callback(state)
      ipcRenderer.on('studio-editor:bar', listener)
      return () => ipcRenderer.removeListener('studio-editor:bar', listener)
    },
    onFailure: callback => {
      const listener = () => callback()
      ipcRenderer.on('studio-editor:failed', listener)
      return () => ipcRenderer.removeListener('studio-editor:failed', listener)
    },
  })
}

contextBridge.exposeInMainWorld(
  'mingDesktop',
  Object.freeze({
    detachableWorkbench: true,
    onUpdateVersion: callback => {
      let live = true, received = false
      const listener = (_, version) => { received = true; callback(version) }
      ipcRenderer.on('studio:update-version', listener)
      ipcRenderer.invoke('studio:update-prompt', 'get').then(version => {
        if (live && !received) callback(version)
      }).catch(() => {})
      return () => { live = false; ipcRenderer.removeListener('studio:update-version', listener) }
    },
    showUpdate: () => ipcRenderer.invoke('studio:update-prompt', 'show'),
    focusDetachedWorkbench: () => ipcRenderer.send('desktop:focus-detached-workbench'),
    presentShotPlayback: size => ipcRenderer.send('desktop:present-shot-playback', size),
    platform: process.platform,
    info: () => ipcRenderer.invoke('desktop:info'),
    readOnly: () => ipcRenderer.invoke('desktop:read-only'),
    onReadOnly: callback => {
      const listener = (_event, value) => { if (typeof value === 'boolean') callback(value); };
      ipcRenderer.on('desktop:read-only', listener);
      return () => ipcRenderer.removeListener('desktop:read-only', listener);
    },
    openDataFolder: () => ipcRenderer.invoke('desktop:open-data'),
    openReplica: () => ipcRenderer.invoke('desktop:open-replica'),
    chooseDirectory: input => ipcRenderer.invoke('desktop:choose-directory', input),
    launchJianying: choose => ipcRenderer.invoke('desktop:launch-jianying', choose === true),
    openFolder: directory => ipcRenderer.invoke('desktop:open-folder', directory),
    revealFile: filePath => ipcRenderer.invoke('desktop:reveal-file', filePath),
    quicklookSheet: (assetUrl,duration) => ipcRenderer.invoke('desktop:quicklook-sheet',assetUrl,duration),
    revealLocalAsset: assetUrl => ipcRenderer.invoke('desktop:reveal-local-asset', assetUrl),
    accountRailAction: action=>ipcRenderer.invoke('desktop:account-rail',action),
    onAccountRail: callback=>{
      const listener=(_event,value)=>callback(value);
      ipcRenderer.on('desktop:account-rail-state',listener);
      return ()=>ipcRenderer.removeListener('desktop:account-rail-state',listener);
    },
    doubaoPlacement: input=>ipcRenderer.invoke('desktop:doubao-placement',input),
    doubaoControl: input=>ipcRenderer.invoke('desktop:doubao-control',input),
    setTitleBarOverlay: appearance => ipcRenderer.invoke('desktop:set-title-bar-overlay', appearance),
    onWorkbenchPresentation: callback=>{
      const listener=(_event,value)=>callback(value);
      ipcRenderer.on('desktop:workbench-presentation',listener);
      return()=>ipcRenderer.removeListener('desktop:workbench-presentation',listener);
    },
  }),
);

// 供前端以后判断是否运行在桌面壳里（当前业务代码不依赖）
contextBridge.exposeInMainWorld('__MING_DESKTOP__', true);

ipcRenderer.on('desktop:open-replica', () => {
  window.dispatchEvent(new Event('ming:open-video-replica'));
});

