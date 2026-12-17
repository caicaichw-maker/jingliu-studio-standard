'use strict';

// 用随包 Electron 的 Node 运行时重建 MingStudio 前端。
// 必须用脚本而不是 PowerShell 设置环境变量：Windows 无法给进程传“空字符串”环境变量，
// 而 vite.config.ts 要求 VITE_GITHUB_CLIENT_ID / VITE_GITHUB_REDIRECT_URI 必须“存在但为空”。

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const desktopRoot = path.resolve(__dirname, '..');
const repo = path.resolve(desktopRoot, '..', 'source');
const vite = path.join(repo, 'apps/web/node_modules/vite/bin/vite.js');
const webDir = path.join(repo, 'apps/web');

function buildWeb(outputDirectory, { studioOnly = false } = {}) {
  const workspace = path.dirname(desktopRoot);
  const output = path.resolve(outputDirectory);
  const parent = fs.realpathSync(path.dirname(output));
  if (!output.startsWith(workspace + path.sep) ||
    (parent !== workspace && !parent.startsWith(workspace + path.sep)) || fs.existsSync(output)) {
    throw new Error('前端须构建到新版工作区内独立的新目录：' + output);
  }
  const result = spawnSync(process.execPath, [vite, 'build', '--mode', 'production', '--outDir', output], {
    cwd: webDir,
    env: {
      ...process.env,
      ...(studioOnly ? { VITE_DELIVERY_MODE: '1', MIIM_BUILD_SPLIT: '0' } : {}),
      VITE_API_BASE: '/api',
      VITE_OBJECT_STORAGE_PROVIDER: 'tos',
      VITE_TOS_PUBLIC_BASE_URL: 'https://tanvas-ai.tos-cn-guangzhou.volces.com',
      VITE_R2_PUBLIC_BASE_URL: 'https://assets.tapcanvas.uk',
      VITE_GITHUB_CLIENT_ID: '',
      VITE_GITHUB_REDIRECT_URI: '',
    },
    stdio: 'inherit',
    windowsHide: true,
  });
  if (result.error || result.status !== 0) throw result.error || new Error('前端构建失败，退出码 ' + result.status);
  const required = studioOnly ? ['index.html'] : ['index.html', 'director-desk/index.html', 'director/ATTRIBUTION.md'];
  for (const file of required) {
    if (!fs.existsSync(path.join(output, file))) throw new Error('前端构建缺少 ' + file);
  }
}

function syncWeb(output, destination) {
  const target = fs.realpathSync(destination);
  if (!target.startsWith(path.dirname(desktopRoot) + path.sep)) throw new Error('前端部署目标超出新版目录');
  const files = fs.readdirSync(output, { withFileTypes: true, recursive: true });
  for (const item of files) {
    if (item.isSymbolicLink()) throw new Error('构建输出中发现链接：' + item.name);
    if (!item.isFile()) continue;
    const from = path.join(item.parentPath, item.name);
    const relative = path.relative(output, from);
    if (relative === 'index.html') continue;
    const to = path.join(target, relative);
    let directory = target;
    for (const name of relative.split(path.sep).slice(0, -1)) {
      directory = path.join(directory, name);
      if (!fs.existsSync(directory)) fs.mkdirSync(directory);
      if (fs.realpathSync(directory) !== directory) throw new Error('前端资源目录越界：' + to);
    }
    if (fs.existsSync(to) && fs.readFileSync(to).equals(fs.readFileSync(from))) continue;
    const temporary = to + '.mingstudio-new';
    fs.copyFileSync(from, temporary, fs.constants.COPYFILE_EXCL);
    fs.renameSync(temporary, to);
  }
  // Existing windows can keep using their previously loaded assets until they refresh.
  const index = path.join(target, 'index.html');
  const temporary = index + '.mingstudio-new';
  fs.copyFileSync(path.join(output, 'index.html'), temporary, fs.constants.COPYFILE_EXCL);
  fs.renameSync(temporary, index);
}

if (require.main === module) {
  const [option, target] = process.argv.slice(2);
  if (option === '--out-dir' && target) {
    buildWeb(target);
  } else if (!option) {
    const staging = fs.mkdtempSync(path.join(desktopRoot, '.web-build-'));
    const output = path.join(staging, 'dist');
    buildWeb(output);
    for (const destination of [path.join(webDir, 'dist'), path.join(desktopRoot, 'stack/apps/web/dist')]) {
      fs.mkdirSync(destination, { recursive: true });
      syncWeb(output, destination);
    }
    const resolvedStaging = fs.realpathSync(staging);
    if (path.dirname(resolvedStaging) !== desktopRoot || !path.basename(resolvedStaging).startsWith('.web-build-')) {
      throw new Error('前端构建暂存路径越界');
    }
    fs.rmSync(resolvedStaging, { recursive: true });
    console.log('[build-web] 已同步到新版客户端，刷新窗口即可加载');
  } else {
    throw new Error('用法：node desktop/scripts/build-web.cjs [--out-dir 新目录]');
  }
}

module.exports = { buildWeb, syncWeb };
