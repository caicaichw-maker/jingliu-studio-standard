'use strict';
const { matchesDesktopOrigin, trustedDesktopFrame } = require('./trusted-desktop-frame.cjs');
const supportsWorkbenchGlass = false;
const glassWindows = new WeakSet();
const hasWorkbenchGlass = win => glassWindows.has(win);
function workbenchWindowOptions(area, icon) {
  const width = Math.min(1600, Math.floor(area.width * .9));
  const height = Math.min(900, Math.floor(area.height * .9));
  return {
    title:'镜流', icon, show:false, autoHideMenuBar:true,
    backgroundColor:'#111111', roundedCorners:true, hasShadow:true,
    x:area.x + Math.floor((area.width-width)/2), y:area.y + Math.floor((area.height-height)/2),
    width, height, minWidth:Math.min(1280,width), minHeight:Math.min(760,height),
    titleBarStyle:'hidden', titleBarOverlay:{height:46,color:'#111111',symbolColor:'#FFFFFF'}
  };
}

// Runs inside the blank window. The toolbar is portalled in before the lazy
// workbench and its styles, so dom-ready/ready-to-show alone are too early.
function waitForWorkbenchLayout(glass) {
  document.documentElement.toggleAttribute('data-workbench-glass', glass);
  return new Promise(resolve => {
    const start = performance.now();
    const check = () => {
      const panel = document.querySelector('.dw-workbench, .tc-workbench-loading[role="alert"]') ||
        (performance.now() - start > 1500 && document.querySelector('.tc-workbench-loading[role="status"]'));
      if (!panel || !document.querySelector('.tc-detached-toolbar') ||
          panel.getBoundingClientRect().height < 100 || getComputedStyle(panel).position !== 'absolute') return;
      const color = getComputedStyle(panel).backgroundColor;
      if (document.documentElement.dataset.mingWorkbench === 'dark' && color === 'rgb(255, 255, 255)') return;
      clearInterval(timer);
      resolve(document.documentElement.dataset.mingWorkbench === 'light' ? '#ffffff' : color);
    };
    const timer = setInterval(check, 32);
    check();
  });
}

async function presentWorkbench(win) {
  const contents = win.webContents;
  try {
    const glass = hasWorkbenchGlass(win);
    const background = await contents.executeJavaScript(`(${waitForWorkbenchLayout.toString()})(${glass})`);
    if (win.isDestroyed()) return;
    if (!glass) win.setBackgroundColor(background);
    // Request a compositor frame while the native window is still hidden.
    await contents.capturePage({x:0,y:0,width:32,height:32}, {stayHidden:true,stayAwake:true});
  } catch (error) {
    if (win.isDestroyed() || contents.isDestroyed()) return;
    console.warn('[workbench] 首帧预绘制失败', error.message);
  }
  if (!win.isDestroyed()) { win.show(); win.focus(); }
}

function shotPlaybackBounds(display, size, hostBounds) {
  const {workArea: area, scaleFactor} = display;
  const factor = Math.min(1 / scaleFactor, area.width / size.width, area.height / size.height);
  const width = Math.max(1, Math.floor(size.width * factor));
  const height = Math.max(1, Math.floor(size.height * factor));
  const hasHost = hostBounds &&
    [hostBounds.x, hostBounds.y, hostBounds.width, hostBounds.height].every(Number.isFinite) &&
    hostBounds.width > 0 && hostBounds.height > 0;
  const anchor = hasHost ? hostBounds : area;
  const rawX = anchor.x + Math.floor((anchor.width - width) / 2);
  const rawY = anchor.y + Math.floor((anchor.height - height) / 2);
  const x = Math.min(area.x + area.width - width, Math.max(area.x, rawX));
  const y = Math.min(area.y + area.height - height, Math.max(area.y, rawY));
  return {x, y, width, height};
}

// Only the local canvas may open this blank presentation window. Its controls
// continue to run in the owning renderer; the child needs no privileged IPC.
function installWorkbenchWindow(owner, getOrigin, external, getSurface, icon, getDisplay) {
  let child = null;
  let player = null;
  let playbackDisplay = null;
  const currentPlayer = () => player && !player.isDestroyed() ? player : null;
  const current = () => child && !child.isDestroyed() ? child : null;
  function focusCurrent() {
    const win = current();
    if (!win) return;
    if (win.isMinimized()) win.restore();
    if (win.isVisible()) win.focus();
  }
  owner.webContents.ipc?.on('desktop:focus-detached-workbench', event => {
    if (trustedDesktopFrame(event, owner, getOrigin())) focusCurrent();
  });
  const playbackHostBounds = () => (current() ?? owner).getBounds();
  owner.webContents.ipc?.on('desktop:present-shot-playback', (event, size) => {
    const win = currentPlayer();
    if (!win || !trustedDesktopFrame(event, owner, getOrigin()) ||
        ![size?.width, size?.height].every(value => Number.isSafeInteger(value) && value > 0)) return;
    const hostBounds = playbackHostBounds();
    playbackDisplay = getDisplay(hostBounds) ?? playbackDisplay;
    win.setBounds(shotPlaybackBounds(playbackDisplay, size, hostBounds));
    if (win.isMinimized()) win.restore();
    if (!win.isVisible()) win.show();
  });
  owner.webContents.setWindowOpenHandler(({url, frameName, referrer}) => {
    const origin = getOrigin();
    const ownerUrl = owner.webContents.getURL();
    const trustedPopup = origin && url === 'about:blank' &&
        matchesDesktopOrigin(ownerUrl, origin) && URL.canParse(referrer?.url) &&
        new URL(referrer.url).origin === new URL(ownerUrl).origin;
    if (trustedPopup && frameName === 'ming-jingliu-shot-player') {
      if (currentPlayer()) return {action:'deny'};
      const hostBounds = playbackHostBounds();
      playbackDisplay = getDisplay(hostBounds);
      return {action:'allow', overrideBrowserWindowOptions:{
        title:'分镜播放', icon, frame:false, thickFrame:false, show:false, autoHideMenuBar:true,
        resizable:false, maximizable:false, backgroundColor:'#000000',
        ...shotPlaybackBounds(playbackDisplay, {width:640, height:360}, hostBounds),
        webPreferences:{nodeIntegration:false, sandbox:true, contextIsolation:true},
      }};
    }
    if (trustedPopup && frameName === 'ming-jingliu') {
      if (current()) { focusCurrent(); return {action:'deny'}; }
      const area = getDisplay(owner.getBounds()).workArea;
      return {action:'allow', overrideBrowserWindowOptions:{
        ...workbenchWindowOptions(area, icon),
        webPreferences:{nodeIntegration:false, sandbox:true, contextIsolation:true, backgroundThrottling:false},
      }};
    }
    if (/^https:\/\//i.test(url)) external(url);
    return {action:'deny'};
  });
  owner.webContents.on('did-create-window', (win, details) => {
    if (details.frameName === 'ming-jingliu-shot-player') {
      player = win;
      win.webContents.setWindowOpenHandler(() => ({action:'deny'}));
      win.webContents.on('will-navigate', event => event.preventDefault());
      win.on('blur', () => {
        if (!win.isDestroyed() && win.isVisible()) win.close();
      });
      win.once('closed', () => { if (player === win) player = null; });
      return;
    }
    if (details.frameName !== 'ming-jingliu') return;
    child = win;
    if (supportsWorkbenchGlass) glassWindows.add(win);
    const throttled = owner.webContents.getBackgroundThrottling();
    owner.webContents.setBackgroundThrottling(false);
    void presentWorkbench(win);
    win.webContents.setWindowOpenHandler(() => ({action:'deny'}));
    win.webContents.on('will-navigate', event => event.preventDefault());
    win.on('close', () => getSurface()?.releaseOwner(win));
    win.once('closed', () => {
      // destroy() can bypass close. Detach the still-live account views from this owner.
      getSurface()?.releaseOwner(win);
      if (child === win) child = null;
      if (!owner.isDestroyed()) owner.webContents.setBackgroundThrottling(throttled);
    });
  });
  function dispose() {
    currentPlayer()?.destroy();
    if (!current()) return;
    getSurface()?.releaseOwner(child);
    child.destroy();
  }
  owner.webContents.on('render-process-gone', dispose);
  owner.once('closed', dispose);
  return current;
}
module.exports = {installWorkbenchWindow, workbenchWindowOptions, hasWorkbenchGlass, markWorkbenchGlass: win => glassWindows.add(win), shotPlaybackBounds};
