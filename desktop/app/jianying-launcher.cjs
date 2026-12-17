'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { execFile, spawn } = require('node:child_process');
const { promisify } = require('node:util');

const execute = promisify(execFile);
const executableName = 'JianyingPro.exe';
// Windows verifies the installed file's publisher and signature before each launch.
const signatureScript = [
  'Import-Module "$PSHOME/Modules/Microsoft.PowerShell.Security" -ErrorAction Stop',
  '$sig = Get-AuthenticodeSignature -LiteralPath $env:MING_JIANYING_EXE',
  "if ($sig.Status -eq 'Valid' -and $sig.SignerCertificate.Subject -match '(?:^|,\\s*)SERIALNUMBER=9144030008867405X2(?:,|$)') { exit 0 }",
  'exit 1',
].join('; ');

async function verifyExecutable(file) {
  if (typeof file !== 'string' || !path.isAbsolute(file) || path.basename(file).toLowerCase() !== executableName.toLowerCase()) return null;
  try {
    const real = await fs.realpath(file);
    if (path.basename(real).toLowerCase() !== executableName.toLowerCase() || !(await fs.stat(real)).isFile()) return null;
    const powershell = path.join(process.env.SystemRoot || 'C:/Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe');
    await execute(powershell, ['-NoProfile', '-NonInteractive', '-Command', signatureScript], {
      env: { ...process.env, PSModulePath: path.join(path.dirname(powershell), 'Modules'), MING_JIANYING_EXE: real }, windowsHide: true, timeout: 12000,
    });
    return real;
  } catch { return null; }
}

function createJianyingLauncher({ dialog, settingsPath }) {
  async function discover() {
    let saved = '';
    try { saved = JSON.parse(await fs.readFile(settingsPath, 'utf8')).executable; }
    catch (error) { if (error.code !== 'ENOENT') console.warn('[jianying] 无法读取安装位置设置'); }
    const defaultInstall = process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, 'JianyingPro', 'Apps', executableName);
    for (const file of new Set([saved, defaultInstall])) {
      const verified = await verifyExecutable(file);
      if (verified) return verified;
    }
    return null;
  }

  async function launch(win, choose) {
    if (process.platform !== 'win32') return { status: 'failed', message: '当前系统无法使用此桌面启动入口。' };
    let executable;
    if (choose) {
      const result = await dialog.showOpenDialog(win, {
        title: '选择已安装的剪映专业版程序',
        properties: ['openFile'],
        filters: [{ name: '剪映专业版程序', extensions: ['exe'] }],
      });
      if (result.canceled) return { status: 'canceled' };
      executable = await verifyExecutable(result.filePaths[0]);
      if (!executable) return { status: 'failed', message: '未通过剪映专业版签名校验，请选择正式安装的 JianyingPro.exe。' };
      try {
        await fs.mkdir(path.dirname(settingsPath), { recursive: true });
        await fs.writeFile(settingsPath, JSON.stringify({ executable }), 'utf8');
      } catch { return { status: 'failed', message: '无法保存剪映的安装位置，请检查本机目录权限后重试。' }; }
    } else {
      executable = await discover();
      if (!executable) return { status: 'missing', message: '找不到已验证的剪映专业版，请选择已安装的程序。' };
    }
    return new Promise(resolve => {
      try {
        const child = spawn(executable, [], { cwd: path.dirname(executable), detached: true, stdio: 'ignore', shell: false });
        child.once('spawn', () => { child.unref(); resolve({ status: 'started' }); });
        child.once('error', () => resolve({ status: 'failed', message: '剪映启动失败，请确认软件可正常打开后重试。' }));
      } catch { resolve({ status: 'failed', message: '剪映启动失败，请确认软件可正常打开后重试。' }); }
    });
  }
  return { launch };
}

module.exports = { createJianyingLauncher };
