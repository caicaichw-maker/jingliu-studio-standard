'use strict';
const fs=require('node:fs'),path=require('node:path');
const { trustedDesktopFrame } = require('./trusted-desktop-frame.cjs');
const { createJianyingLauncher } = require('./jianying-launcher.cjs');
const LOCAL_ASSET_PREFIX = '/assets/local/';

function readAllowedMediaRoots({ mediaSettingsPath, defaultMediaRoot, fallbackMediaRoot }) {
 const roots = [];
 if (mediaSettingsPath && fs.existsSync(mediaSettingsPath)) {
  try {
   const parsed = JSON.parse(fs.readFileSync(mediaSettingsPath, 'utf8'));
   if (typeof parsed?.mediaDirectory === 'string' && path.isAbsolute(parsed.mediaDirectory)) roots.push(parsed.mediaDirectory);
   if (Array.isArray(parsed?.readDirectories)) {
    for (const dir of parsed.readDirectories) {
     if (typeof dir === 'string' && path.isAbsolute(dir)) roots.push(dir);
    }
   }
  } catch { /* ignore malformed settings */ }
 }
 if (defaultMediaRoot && path.isAbsolute(defaultMediaRoot)) roots.push(defaultMediaRoot);
 if (fallbackMediaRoot && path.isAbsolute(fallbackMediaRoot)) roots.push(fallbackMediaRoot);
 return [...new Set(roots)];
}

function extractLocalAssetRelativeKey(rawUrl) {
 if (typeof rawUrl !== 'string' || !rawUrl.trim()) return '';
 let pathname = rawUrl.trim();
 if (/^https?:\/\//i.test(pathname)) {
  try {
   const parsed = new URL(pathname);
   if (!['localhost', '127.0.0.1'].includes(parsed.hostname)) return '';
   pathname = parsed.pathname;
  } catch {
   return '';
  }
 }
 if (!pathname.startsWith(LOCAL_ASSET_PREFIX)) return '';
 let rel = '';
 try {
  rel = decodeURIComponent(pathname.slice(LOCAL_ASSET_PREFIX.length));
 } catch {
  return '';
 }
 const normalized = rel.replace(/\\/g, '/').replace(/^\/+/, '');
 if (!normalized || normalized.includes('\0')) return '';
 const segments = normalized.split('/');
 if (segments.some(seg => !seg || seg === '.' || seg === '..' || seg.includes(':'))) return '';
 return segments.join(path.sep);
}

function resolveLocalAssetPath(rawUrl, options) {
 const rel = extractLocalAssetRelativeKey(rawUrl);
 if (!rel) return null;
 const roots = readAllowedMediaRoots(options);
 for (const root of roots) {
  let realRoot = root;
  try {
   realRoot = fs.realpathSync(root);
  } catch {
   continue;
  }
  const candidate = path.resolve(realRoot, rel);
  const relativeCheck = path.relative(realRoot, candidate);
  if (!relativeCheck || relativeCheck.startsWith('..') || path.isAbsolute(relativeCheck)) continue;
  try {
   if (fs.statSync(candidate).isFile()) return candidate;
  } catch { /* try next root */ }
 }
 return null;
}

function registerMediaDirectories({ipcMain,dialog,shell,getWindow,getOrigin,quicklookFfmpeg,jianyingSettingsPath,mediaSettingsPath,defaultMediaRoot,fallbackMediaRoot}){
 const launcher = createJianyingLauncher({dialog,settingsPath:jianyingSettingsPath});
 function authorize(event){const win=getWindow();if(!trustedDesktopFrame(event,win,getOrigin()))throw Error('仅允许当前miimTV窗口操作目录');return win;}
 if(quicklookFfmpeg){
  const sheet=require('./quicklook-sheets.cjs').createQuicklookSheets(quicklookFfmpeg);
  ipcMain.handle('desktop:quicklook-sheet',async(event,assetUrl,duration)=>{
   authorize(event);
   const file=resolveLocalAssetPath(assetUrl,{mediaSettingsPath,defaultMediaRoot,fallbackMediaRoot});
   if(!file||path.extname(file).toLowerCase()!=='.mp4')return null;
   return sheet(file,duration);
  });
 }
 ipcMain.handle('desktop:choose-directory',async(event,input)=>{const win=authorize(event);if(!input||!['media','draft'].includes(input.kind)||typeof input.current!=='string')throw Error('目录选择参数无效');const result=await dialog.showOpenDialog(win,{title:input.kind==='media'?'选择图片与视频存放文件夹':'选择剪映草稿总目录',...(path.isAbsolute(input.current)?{defaultPath:input.current}:{}),properties:['openDirectory','createDirectory']});return result.canceled?'':result.filePaths[0];});
 ipcMain.handle('desktop:launch-jianying',async(event,choose=false)=>{
  const win=authorize(event);
  if(typeof choose!=='boolean')throw Error('剪映启动参数无效');
  return launcher.launch(win,choose);
 });
 ipcMain.handle('desktop:open-folder',async(event,directory)=>{authorize(event);if(typeof directory!=='string'||!path.isAbsolute(directory)||!fs.statSync(directory).isDirectory())throw Error('目录不存在');const error=await shell.openPath(directory);if(error)throw Error(error);});
 ipcMain.handle('desktop:reveal-file',async(event,filePath)=>{
  authorize(event);
  if(typeof filePath!=='string'||!path.isAbsolute(filePath)||!fs.existsSync(filePath))throw Error('文件不存在');
  shell.showItemInFolder(filePath);
  return { revealed: true, path: filePath };
 });
 ipcMain.handle('desktop:reveal-local-asset',async(event,assetUrl)=>{
  authorize(event);
  const resolved = resolveLocalAssetPath(assetUrl, { mediaSettingsPath, defaultMediaRoot, fallbackMediaRoot });
  if (!resolved) return { revealed: false, reason: 'not-found' };
  shell.showItemInFolder(resolved);
  return { revealed: true, path: resolved };
 });
}
module.exports={registerMediaDirectories,extractLocalAssetRelativeKey,resolveLocalAssetPath};
