'use strict';

/**
 * miimTV 桌面入口：先显示启动窗口，再准备核心服务和画布。
 * 豆包宿主与小M在画布载入后并行预热；单实例与关闭流程统一管理服务。
 */

const electron=require('electron');const { app, BrowserWindow, dialog, ipcMain, shell, nativeImage, Menu } = electron;
const fs = require('node:fs');
const path = require('node:path');
const { createGateway } = require('./gateway.cjs');
const { registerMediaDirectories } = require('./media-directories.cjs');

console.log('[desktop] boot', process.argv.slice(1).join(' '));

process.on('uncaughtException', (error) => {
  console.error('[desktop] uncaught', error);
});
process.on('unhandledRejection', (error) => {
  console.error('[desktop] unhandledRejection', error);
});

function readArg(name, fallback = '') {
  const index = process.argv.indexOf(`--${name}`);
  if (index < 0) return fallback;
  const value = process.argv[index + 1];
  return value && !value.startsWith('--') ? value : fallback;
}
const hasFlag = (name) => process.argv.includes(`--${name}`);
const configFile = path.join(__dirname, 'config.json');
const config = (() => {
  try {
    return JSON.parse(fs.readFileSync(configFile, 'utf8'));
  } catch {
    return {};
  }
})();
const workbenchEntry = hasFlag('workbench') || process.env.MING_ENTRY_MODE === 'workbench' || config.entryMode === 'workbench';
if (workbenchEntry && !app.isReady()) app.commandLine.appendSwitch('force-prefers-no-reduced-motion');
const desktopWindowTitle = workbenchEntry ? '镜流 Studio' : 'miimTV';
const desktopAppId = workbenchEntry ? 'MingStudio.Next.JingliuStudio' : 'MingStudio.Next.Desktop';
const externalAccountOwner = !app.isPackaged && !workbenchEntry && require('../split/settings.cjs').developmentAccounts;
const splitPreview = !app.isPackaged && (hasFlag('jingliu-split')||externalAccountOwner);

// userData 必须在 ready 之前设置，避免 Chromium 写到默认位置
app.setName(global.__MING_RELEASE_LAYOUT__?.studioOnly ? desktopWindowTitle : 'miimTV');
const userDataArg = readArg('user-data', path.join(__dirname, '..', 'data', 'shell-profile'));
if (typeof userDataArg === 'string' && userDataArg) {
  app.setPath('userData', path.resolve(userDataArg));
}

const port = Number(readArg('port', process.env.MING_DESKTOP_PORT || config.port || 5285));
const apiOrigin = String(readArg('api', process.env.MING_API_ORIGIN || config.apiOrigin || 'http://127.0.0.1:8898'));
const webRoot = app.isPackaged
  ? path.join(process.resourcesPath, 'stack', 'apps', 'web', 'dist')
  : path.resolve(String(readArg('web-root', externalAccountOwner?require('../split/settings.cjs').webRoot:process.env.MING_WEB_ROOT || config.webRoot || '')));
const dataRoot = path.resolve(String(readArg('data-root', process.env.MING_DATA_ROOT || config.dataRoot || webRoot)));
// Keep the browser encryption context; the application UI retains its own exact
// existing profile through an explicit Session rather than copying either one.
app.setPath('userData',externalAccountOwner?path.join(dataRoot,'data/split-canvas-shell'):path.join(dataRoot,'data/mingbrowser/engine/desktop'));
let embeddedDoubao=null;
const smoke = hasFlag('smoke-test');
const capturePath = readArg('capture');
const reportPath = readArg('report') || path.join(app.getPath('userData'), 'smoke.json');

const log = (...args) => console.log('[desktop]', ...args);
let gateway = null;
let win = null;
let quitting = false;
const studioRelease = global.__MING_RELEASE_LAYOUT__?.studioOnly === true;
if (!studioRelease && !app.isPackaged && workbenchEntry) {
  }
const editorEnabled = false;
let studioEditor, checkingEditorExit = false;
let updates = null;
const primaryInstance = app.requestSingleInstanceLock();
if (!primaryInstance) app.quit();
let coreStartup = Promise.resolve();
let auxiliaryStartup = Promise.resolve();
const auxiliaryAbort = new AbortController();
const launchStarted = Date.now();
function startupLog(stage) {
  const entry = { at: new Date().toISOString(), stage, elapsedMs: Date.now() - launchStarted };
  try {
    const directory = path.join(__dirname, '..', 'data', 'logs');
    fs.mkdirSync(directory, { recursive: true });
    fs.appendFileSync(path.join(directory, 'desktop-startup.jsonl'), JSON.stringify(entry) + '\n');
  } catch (error) { console.error('[desktop] 启动耗时记录失败：' + error.message); }
  log(stage + ' ' + entry.elapsedMs + 'ms');
}
function startupProgress({ stage, message }) {
  startupLog(stage);
  if (!win || win.isDestroyed() || !win.webContents.getURL().startsWith('data:text/html')) return;
  void win.webContents.executeJavaScript(
    `if (typeof window.__jlsSetStage === 'function') { window.__jlsSetStage(${JSON.stringify(stage)}, ${JSON.stringify(message)}); } else { const el = document.querySelector('[role="status"]'); if (el) el.textContent = ${JSON.stringify(message)}; }`,
  ).catch(error => log('启动提示更新失败：' + error.message));
}
registerMediaDirectories({
  ipcMain,
  dialog,
  shell,
  getWindow: () => win,
  getOrigin: () => gateway?.url,
  quicklookFfmpeg: app.isPackaged ? path.join(process.resourcesPath,'tools','ffmpeg.exe') : path.join(dataRoot,'runtime','tools','ffmpeg.exe'),
  jianyingSettingsPath: path.join(dataRoot, 'data', 'jianying-install.json'),
  mediaSettingsPath: path.join(dataRoot, 'data', 'media-settings.json'),
  defaultMediaRoot: app.isPackaged
    ? path.join(process.resourcesPath, 'stack', 'assets', 'public')
    : path.join(dataRoot, 'stack', 'assets', 'public'),
  fallbackMediaRoot: path.join(dataRoot, 'assets', 'public'),
});

if (process.platform === 'win32') app.setAppUserModelId(desktopAppId);
if (hasFlag('disable-gpu')) app.disableHardwareAcceleration();

async function waitForApi(origin, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  let lastError = '';
  while (Date.now() < deadline) {
    try {
      const response = await fetch(new URL('/health/version', origin), { signal: AbortSignal.timeout(2000) });
      if (response.ok) return true;
      lastError = `HTTP ${response.status}`;
    } catch (error) {
      lastError = error.message;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  log(`API 未就绪：${lastError}`);
  return false;
}

function loadBounds() {
  const file = path.join(app.getPath('userData'), 'window.json');
  try {
    const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (saved && Number.isFinite(saved.width) && Number.isFinite(saved.height)) return saved;
  } catch {
    /* 首次启动 */
  }
  const area=electron.screen.getPrimaryDisplay().workAreaSize;
  if (workbenchEntry) {
    return {
      width: Math.min(area.width, 1320, Math.max(1024, Math.round(area.width * .9))),
      height: Math.min(area.height, 820, Math.max(680, Math.round(area.height * .9))),
    };
  }
  return { width: Math.min(area.width,Math.max(1024,Math.round(area.width*.9))), height: Math.min(area.height,Math.max(680,Math.round(area.height*.9))) };
}

function saveBounds() {
  if (!win || win.isDestroyed()) return;
  const file = path.join(app.getPath('userData'), 'window.json');
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify({ ...win.getNormalBounds(), maximized: win.isMaximized() }, null, 2));
  } catch {
    /* best effort */
  }
}

function iconPath() {
  const candidates = [
    ...(workbenchEntry ? [path.join(__dirname, 'icons', 'jingliu-studio.ico')] : []),
    path.join(__dirname, 'icons', 'ming-window.ico'),
    path.join(webRoot, 'logo.png'),
    path.join(webRoot, 'apple-touch-icon.png'),
    path.join(__dirname, 'icon.png'),
  ];
  return candidates.find((file) => fs.existsSync(file)) || '';
}

function writeReport(payload) {
  try {
    fs.mkdirSync(path.dirname(reportPath), { recursive: true });
    fs.writeFileSync(reportPath, JSON.stringify(payload, null, 2));
  } catch (error) {
    log('写入报告失败：' + error.message);
  }
}

async function fail(title, detail) {
  log(`${title}：${detail}`);
  if (smoke) {
    writeReport({ at: new Date().toISOString(), ok: false, error: title, detail, port, apiOrigin, webRoot, dataRoot });
    if (gateway) await gateway.close().catch(() => {});
    app.exit(1);
    return;
  }
  dialog.showErrorBox(title, detail);
  if (gateway) await gateway.close().catch(() => {});
  app.exit(1);
}

async function runSmokeTest() {
  const report = {
    at: new Date().toISOString(),
    electron: process.versions.electron,
    node: process.versions.node,
    port,
    apiOrigin,
    webRoot,
    dataRoot,
    ok: false,
  };
  try {
    // 等首页真正渲染出内容（最多 20s），而不是只等固定时长
    const deadline = Date.now() + 20000;
    let page = null;
    while (Date.now() < deadline) {
      page = await win.webContents.executeJavaScript(`(async () => {
        let api = 'unreachable';
        try {
          const response = await fetch('/api/health/version');
          api = response.ok ? 'ok' : 'http-' + response.status;
        } catch (error) {
          api = 'error:' + error.message;
        }
        return {
          title: document.title,
          textLength: document.body.innerText.length,
          rootChildren: (document.getElementById('root') || {}).childElementCount || 0,
          canvas: !!document.querySelector('.react-flow'),
          api,
        };
      })()`);
      if (page.rootChildren > 0 && page.textLength > 250) break;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    // 再给列表/缩略图一点加载时间，保证截图和验收看到真实数据
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const detail = await win.webContents.executeJavaScript(`({
      title: document.title,
      textLength: document.body.innerText.length,
      rootChildren: (document.getElementById('root') || {}).childElementCount || 0,
      canvas: !!document.querySelector('.react-flow'),
      cards: document.querySelectorAll('[class*="card"], [class*="Card"]').length,
    })`);
    report.page = { ...page, ...detail };
    report.window = win.getBounds();
    if (typeof capturePath === 'string' && capturePath) {
      const image = await win.webContents.capturePage();
      fs.mkdirSync(path.dirname(path.resolve(capturePath)), { recursive: true });
      await fs.promises.writeFile(path.resolve(capturePath), image.toPNG());
      report.capture = path.resolve(capturePath);
    }
    report.ok = report.page.api === 'ok' && report.page.rootChildren > 0 && report.page.textLength > 50;
  } catch (error) {
    report.error = error.message;
  }
  writeReport(report);
  log('smoke: ' + JSON.stringify(report));
  quitting = true;
  if (gateway) await gateway.close().catch(() => {});
  app.exit(report.ok ? 0 : 1);
}

function openReplicaWindow() {
  if (!win || win.isDestroyed()) return;
  if (global.__MING_RELEASE_PROTECTION__?.online() === false) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
  win.webContents.send('desktop:open-replica');
}

function installMenu() {
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    {
      label: '文件',
      submenu: [
        ...(!workbenchEntry ? [{ label: '在画布复刻视频', accelerator: 'CmdOrCtrl+Shift+R', click: () => openReplicaWindow() }] : []),
                { type: 'separator' },
        { role: 'quit', label: '退出' },
      ],
    },
    {
      label: '视图',
      submenu: [
        { role: 'reload', label: '刷新' },
        { role: 'toggleDevTools', label: '开发者工具' },
      ],
    },
    { label: '帮助', submenu: [
      { label: '检查开源新版本…', click: () => void shell.openExternal('https://github.com/caicaichw-maker/jingliu-studio-standard/releases') },
      { label: '第三方许可与源码说明', click: () => {
        void shell.openPath(path.join(process.resourcesPath, 'third-party')).then(error => {
          if (error) dialog.showErrorBox('许可说明未能打开', error);
        });
      } },
    ] },
  ]));
}

if (primaryInstance) app.whenReady().then(async () => {
  startupLog('electron-ready');
  if (!fs.existsSync(path.join(webRoot, 'index.html'))) {
    await fail('前端构建不存在', `找不到 ${path.join(webRoot, 'index.html')}\n\n请先在 source/apps/web 执行 pnpm run build 构建前端。`);
    return;
  }

  const bounds = loadBounds();
  const desktopIcon = iconPath() || undefined;
  const canvasSession=electron.session.fromPath(path.resolve(userDataArg));
  if(splitPreview)canvasSession.registerPreloadScript({type:'frame',filePath:path.join(__dirname,'../split/canvas-preload.cjs')});
  win = new BrowserWindow({
    width: bounds.width,
    height: bounds.height,
    x: bounds.x,
    y: bounds.y,
    minWidth: 1024,
    minHeight: 680,
    show: false,
    title: desktopWindowTitle,
    backgroundColor: workbenchEntry ? '#0d0d10' : '#0f0f13',
    autoHideMenuBar: true,
    icon: desktopIcon,
    ...(workbenchEntry ? {
      titleBarStyle: 'hidden',
      titleBarOverlay: { color: '#0d0d10', symbolColor: '#ededf2', height: 48 },
    } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      session:canvasSession,
      additionalArguments:externalAccountOwner?['--jingliu-account-owner']:[],
    },
  });

  if (false) {
    win.webContents.ipc.on('studio-editor:available',event => { event.returnValue = false; });
  }
  if (workbenchEntry && process.platform === 'win32') {
    const appArgument = app.isPackaged ? '' : ` "${app.getAppPath()}"`;
    win.setAppDetails({
      appId: desktopAppId,
      appIconPath: app.isPackaged ? process.execPath : desktopIcon,
      relaunchCommand: `"${process.execPath}"${appArgument} --workbench`,
      relaunchDisplayName: desktopWindowTitle,
    });
  }

  if (bounds.maximized) win.maximize();
  win.once('ready-to-show', () => {
    if (!smoke&&!hasFlag('ming-browser')) win.show();
  });
  win.on('page-title-updated', event => event.preventDefault());
  const protection = global.__MING_RELEASE_PROTECTION__;
  if (protection) {
    const publishAccess = () => {
      if (!win || win.isDestroyed()) return;
      const readOnly = !protection.online();
      win.setTitle(readOnly ? `${desktopWindowTitle} · 只读模式` : desktopWindowTitle);
      win.webContents.send('desktop:read-only', readOnly);
    };
    const unsubscribe = protection.subscribe(publishAccess);
    win.webContents.on('did-finish-load', publishAccess);
    win.once('closed', unsubscribe);
  }
  win.on('close', event => {saveBounds();if(!quitting){event.preventDefault();void shutdownDesktop();}});
  win.on('closed', () => {
    win = null;
    void shutdownDesktop();
  });
  const getDetachedWorkbench = require('./workbench-window.cjs').installWorkbenchWindow(
    win, () => gateway ? new URL(gateway.url).origin : null,
    url => { void shell.openExternal(url); }, () => embeddedDoubao?.surface, desktopIcon,
    bounds => electron.screen.getDisplayMatching(bounds),
  );
  win.webContents.on('did-fail-load', (_event, code, description) => {
    log(`页面加载失败 ${code} ${description}`);
  });
  win.webContents.on('render-process-gone', (_event, details) => {
    log('渲染进程退出：' + details.reason);
  });

  await win.loadURL(require('./startup-page.cjs'));
  startupLog('startup-window-visible');

  // 路线 B：客户端自己拉起 PostgreSQL / Redis / API，同时并行拉起本机前端网关节省启动等待
  const gatewayPromise = createGateway({
    webRoot,
    apiOrigin,
    archiveMediaRoot: path.join(dataRoot, 'data', 'replica', 'media'),
    port,
    host: '127.0.0.1',
    logger: log,
  });
  let coreResult = null;
  try {
    // Studio owns the web port through this gateway, separate from the stack's service ports.
    if (global.__MING_RELEASE_LAYOUT__?.studioOnly) gateway = await gatewayPromise;
    const stack = require('../scripts/stack.cjs');
    coreStartup = stack.startCore({ onProgress: startupProgress });
    coreResult = await coreStartup;
    if (quitting || !win || win.isDestroyed()) return;
    startupLog('core-services-ready');
    log(`本机服务就绪${coreResult && coreResult.apiPid ? `（API pid ${coreResult.apiPid}）` : ''}`);
    if(externalAccountOwner){
      const verify=event=>{if(!require('./trusted-desktop-frame.cjs').trustedDesktopFrame(event,win,gateway?.url))throw Error('请从当前画布操作');};
      const jingliu=require('../split/launch.cjs');
      ipcMain.handle('jl:ensure-background',async event=>{verify(event);await jingliu.ensureBackground();});
      ipcMain.handle('jl:open-last',async event=>{verify(event);await jingliu.ensureForeground();});
      ipcMain.handle('desktop:doubao-placement',event=>{verify(event);return {mode:'independent'};});
      ipcMain.handle('desktop:doubao-control',async(event,input)=>{
        verify(event);
        if(input?.command==='view-task'&&!input.target)await jingliu.ensureForeground();
        else await jingliu.ensureBackground();
        const service=require('../split/settings.cjs');
        const response=await fetch(service.origin+'/api/jingliu/desktop-control',{method:'POST',redirect:'error',
          headers:{Authorization:'Bearer '+stack.browser.inProcessEnvironment().MB_ENGINE_TOKEN,'Content-Type':'application/json'},
          body:JSON.stringify(input),signal:AbortSignal.timeout(30000)});
        const result=await response.json();
        if(!response.ok)throw Error(result.error||'镜流操作失败');
        return result;
      });
    }
  } catch (error) {
    gatewayPromise.then(g => g?.close().catch(() => {})).catch(() => {});
    await fail(
      '本机服务启动失败',
      `${error.message}\n\n日志目录：${path.join(__dirname, '..', 'data', 'logs')}\n如端口被 Docker 版占用，请先停止占用端口的服务。`,
    );
    return;
  }

  try {
    startupProgress({ stage: 'gateway-starting', message: workbenchEntry ? '正在连接镜流 Studio 工作台…' : '正在连接画布…' });
    gateway = await gatewayPromise;
  } catch (error) {
    await fail(
      `${desktopWindowTitle} 端口被占用`,
      `需要监听 127.0.0.1:${port}，但端口已被占用。\n\n` +
        `可能是 Docker 版 web 容器，或另一个客户端实例还在运行。\n\n${error.message}`,
    );
    return;
  }
  if (quitting || !win || win.isDestroyed()) {
    await gateway.close();
    gateway = null;
    return;
  }
  log(`网关已启动：${gateway.url} → ${apiOrigin}`);

  const apiReady = await waitForApi(apiOrigin, 30000);
  if (quitting || !win || win.isDestroyed()) return;
  if (!apiReady) {
    await fail(
      '后端服务未就绪',
      `连不上 ${apiOrigin}。\n\n请查看日志：${path.join(__dirname, '..', 'data', 'logs', 'api.log')}`,
    );
    return;
  }

  // 先替前端建立本机工作区会话，避免首次打开时“最近画布”空白
  // （/auth/session 在 loopback 上会自动签发本机用户 Cookie）
  try {
    const authUrl = new URL('/api/auth/session', gateway.url).toString();
    const response = await win.webContents.session.fetch(authUrl, {
      credentials: 'include',
      headers: { accept: 'application/json' },
    });
    log(`本机会话预热：HTTP ${response.status}`);
  } catch (error) {
    log('本机会话预热失败：' + error.message);
  }

  if (quitting || !win || win.isDestroyed()) return;
  startupProgress({ stage: 'workspace-loading', message: workbenchEntry ? '正在打开镜流 Studio 工作台…' : '正在打开画布…' });
  if(splitPreview){
    require('../split/canvas-handoff.cjs').install({ipcMain,window:win,origin:new URL(gateway.url).origin,apiOrigin,
      credentials:()=>require('../scripts/stack.cjs').browser.inProcessEnvironment().MB_CANVAS_TOKEN});
  }
  const entryUrl = workbenchEntry ? new URL('/workbench', gateway.url).toString() : gateway.url;
  await win.loadURL(entryUrl);
  if (!smoke && !hasFlag('ming-browser') && win && !win.isDestroyed()) {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
  }
  if(splitPreview)notifyEdit(process.argv);
  if (quitting || !win || win.isDestroyed()) return;
  if (hasFlag('devtools')) win.webContents.openDevTools({ mode: 'detach' });
  if (smoke) {
    await runSmokeTest();
    return;
  }
  log('窗口已打开');
  startupLog('workspace-loaded');
  auxiliaryStartup = require('../scripts/stack.cjs').startAuxiliary({ signal: auxiliaryAbort.signal,skipBrowser:true,externalBrowser:externalAccountOwner });
  auxiliaryStartup.then(() => startupLog('auxiliary-services-ready')).catch(error => {
    if (auxiliaryAbort.signal.aborted) return;
    startupLog('auxiliary-services-failed');
    console.error('[desktop] 辅助服务启动失败：' + error.message);
    dialog.showErrorBox('部分本机服务未启动', error.message + '\n' + (workbenchEntry ? '工作台' : '画布') + '已打开。请在服务恢复后再使用对应生成功能。');
  });
  installMenu();
  if(externalAccountOwner){
    if(hasFlag('ming-browser'))await require('../split/launch.cjs').openJingliu();
    if(hasFlag('replica'))openReplicaWindow();
    return;
  }

  if (hasFlag('replica')) openReplicaWindow();
}).catch(async error => {
  if (!quitting) await fail(`${desktopWindowTitle} 启动失败`, error.message);
});

ipcMain.handle('desktop:open-data', () => shell.openPath(dataRoot));
ipcMain.handle('desktop:open-replica', () => {
  openReplicaWindow();
  return { opened: true };
});
ipcMain.handle('desktop:info', () => ({
  platform: process.platform,
  electron: process.versions.electron,
  chrome: process.versions.chrome,
  port,
  apiOrigin,
  webRoot,
  dataRoot,
  license: global.__MING_RELEASE_LICENSE__?.usage === 'perpetual'
    ? { usage: 'perpetual', issuedAt: global.__MING_RELEASE_LICENSE__.issuedAt }
    : null,
}));
ipcMain.handle('studio:update-prompt', (event, action) => {
  if (!studioRelease || !require('./trusted-desktop-frame.cjs').trustedDesktopFrame(event, win, gateway?.url)) return null;
  if (action === 'show' && updates?.version()) updates.show();
  return updates?.version() || null;
});
ipcMain.handle('desktop:read-only', () => global.__MING_RELEASE_PROTECTION__?.online() === false);
ipcMain.handle('desktop:set-title-bar-overlay', (event, appearance) => {
  if (!workbenchEntry || !win || win.isDestroyed()) return false;
  if (!require('./trusted-desktop-frame.cjs').trustedDesktopFrame(event, win, gateway?.url)) return false;
  const light = appearance === 'light';
  const bg = light ? '#f4f4f7' : appearance === 'charcoal' ? '#141414' : '#0d0d10';
  const symbol = light ? '#111318' : '#ededf2';
  win.setBackgroundColor(bg);
  if (typeof win.setTitleBarOverlay === 'function') {
    win.setTitleBarOverlay({ color: bg, symbolColor: symbol, height: 48 });
  }
  return true;
});

function notifyEdit(args){
  if(!splitPreview||!win||win.isDestroyed())return;
  const request=require('../split/canvas-handoff.cjs').editRequest(args);
  if(request)win.webContents.send('jl:edit-request',request);
}
app.on('second-instance', (_event,args) => {
  if(externalAccountOwner&&args.includes('--ming-browser')){void require('../split/launch.cjs').ensureForeground();return;}
  if(args.includes('--ming-browser')){void(async()=>{await coreStartup;if(!embeddedDoubao)throw Error('主软件仍在启动，请稍后再试');await embeddedDoubao.runtime.restart();const{browser}=require('../scripts/stack.cjs');await browser.wait(60000);await browser.show();})().catch(error=>console.error('[desktop] 浏览器恢复失败：'+error.message));return;}
  if (win && !win.isDestroyed()) {
    if (win.isMinimized()) win.restore();
    win.show();
    if (process.platform === 'win32') { win.setAlwaysOnTop(true); win.setAlwaysOnTop(false); }
    win.moveTop?.();
    win.focus();
  }
  notifyEdit(args);
});

async function canRestartStudio() {
  if (!win || win.isDestroyed() || win.webContents.isLoadingMainFrame()) return false;
  try {
    return await win.webContents.executeJavaScript('window.canRestartStudio?.() === true') &&
      (!studioEditor || await studioEditor.canClose(true));
  } catch { return false; }
}

async function shutdownDesktop(beforeExit){
    if (quitting || checkingEditorExit) return false;
    const updating = studioRelease && typeof beforeExit === 'function';
    if (studioEditor || updating) {
      checkingEditorExit = true;
      try {
        if (updating ? !await canRestartStudio() : !await studioEditor.canClose()) return false;
        studioEditor?.dispose();
      } finally { checkingEditorExit = false; }
    }
    quitting = true;
    updates?.stop();
    saveBounds();
    auxiliaryAbort.abort();
    await Promise.allSettled([coreStartup, auxiliaryStartup]);
    if (gateway) await gateway.close().catch(() => {});
    let shutdownError = null;
    try{await embeddedDoubao?.shutdown();}catch(error){shutdownError = error;log('停止豆包工作台失败：'+error.message);}
    try {
      await require('../scripts/stack.cjs').stop({skipBrowser:externalAccountOwner||Boolean(embeddedDoubao)});
    } catch (error) {
      shutdownError = error;
      log('停止本机服务失败：' + error.message);
    }
    if (typeof beforeExit === 'function') {
      try {
        if (shutdownError) throw shutdownError;
        await beforeExit();
      } catch (error) {
        dialog.showErrorBox('更新安装未启动', error.message + `\n请重新打开 ${desktopWindowTitle} 后重试。`);
        app.exit(1);
        return;
      }
    }
    // All services and native workspaces are closed. A third-party guest's
    // beforeunload must not leave a headless primary instance holding the lock.
    app.exit(0);
}
if(primaryInstance){app.on('window-all-closed',()=>{void shutdownDesktop();});
app.on('before-quit',event=>{if(!quitting){event.preventDefault();void shutdownDesktop();}});}

