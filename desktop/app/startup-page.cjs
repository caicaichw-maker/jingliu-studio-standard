'use strict';

module.exports = 'data:text/html;charset=utf-8,' + encodeURIComponent(`<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>镜流 Studio</title>
<style>
  :root {
    --bg: #0f0f13;
    --surface: rgba(24, 24, 31, 0.78);
    --hair: rgba(255, 255, 255, 0.08);
    --accent: #f03cbf;
    --accent-soft: #ff8ae0;
    --lime: #c4f448;
    --ink: #f5f5f8;
    --ink-2: #a5a5b5;
    --ink-3: #6c6c7c;
  }
  * { box-sizing: border-box; }
  html, body {
    height: 100%;
    margin: 0;
    background: var(--bg);
    color: var(--ink);
    font-family: "Microsoft YaHei UI", "PingFang SC", system-ui, -apple-system, sans-serif;
    overflow: hidden;
    user-select: none;
  }
  body {
    position: relative;
    display: grid;
    place-items: center;
  }
  .aurora {
    position: fixed;
    inset: 0;
    pointer-events: none;
    overflow: hidden;
  }
  .aurora::before,
  .aurora::after {
    content: "";
    position: absolute;
    border-radius: 50%;
    filter: blur(92px);
    opacity: 0.42;
  }
  .aurora::before {
    width: 460px;
    height: 460px;
    left: calc(50% - 310px);
    top: calc(50% - 260px);
    background: radial-gradient(circle, rgba(240, 60, 191, 0.36) 0%, rgba(168, 85, 247, 0.14) 52%, transparent 72%);
    animation: driftA 7s ease-in-out infinite alternate;
  }
  .aurora::after {
    width: 420px;
    height: 420px;
    right: calc(50% - 300px);
    bottom: calc(50% - 250px);
    background: radial-gradient(circle, rgba(196, 244, 72, 0.16) 0%, rgba(56, 189, 248, 0.12) 48%, transparent 72%);
    animation: driftB 8.5s ease-in-out infinite alternate;
  }
  .dots {
    position: fixed;
    inset: 0;
    pointer-events: none;
    background-image: radial-gradient(rgba(255, 255, 255, 0.06) 1px, transparent 1px);
    background-size: 20px 20px;
    mask-image: radial-gradient(circle at 50% 50%, #000 18%, transparent 74%);
  }
  @keyframes driftA {
    0% { transform: translate(0, 0) scale(1); }
    100% { transform: translate(32px, 24px) scale(1.1); }
  }
  @keyframes driftB {
    0% { transform: translate(0, 0) scale(1.06); }
    100% { transform: translate(-28px, -20px) scale(0.94); }
  }
  main {
    position: relative;
    z-index: 2;
    width: min(440px, calc(100vw - 48px));
    padding: 36px 34px 30px;
    border-radius: 22px;
    background: var(--surface);
    border: 1px solid var(--hair);
    box-shadow: 0 28px 80px rgba(0, 0, 0, 0.56), inset 0 1px 0 rgba(255, 255, 255, 0.06);
    backdrop-filter: blur(18px);
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
  }
  .brand-mark {
    position: relative;
    width: 64px;
    height: 64px;
    border-radius: 18px;
    margin-bottom: 18px;
    box-shadow: 0 12px 32px rgba(240, 60, 191, 0.36);
  }
  .brand-mark::after {
    content: "";
    position: absolute;
    inset: -5px;
    border-radius: 22px;
    border: 1px solid rgba(240, 60, 191, 0.34);
    animation: pulseRing 2.6s ease-out infinite;
  }
  @keyframes pulseRing {
    0% { transform: scale(0.96); opacity: 0.72; }
    100% { transform: scale(1.16); opacity: 0; }
  }
  .brand-row {
    display: inline-flex;
    align-items: baseline;
    gap: 8px;
    margin-bottom: 6px;
  }
  h1 {
    margin: 0;
    font-size: 27px;
    font-weight: 700;
    letter-spacing: -0.02em;
    background: linear-gradient(135deg, #ffffff 35%, #ffd2f2 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
  }
  .studio-tag {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.06em;
    padding: 2px 8px;
    border-radius: 999px;
    background: rgba(196, 244, 72, 0.14);
    color: var(--lime);
    border: 1px solid rgba(196, 244, 72, 0.28);
    transform: translateY(-2px);
  }
  .subtitle {
    margin: 0 0 26px;
    font-size: 12.5px;
    color: var(--ink-3);
    letter-spacing: 0.04em;
  }
  .progress-track {
    width: 100%;
    height: 4px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.09);
    overflow: hidden;
    margin-bottom: 16px;
  }
  .progress-bar {
    position: relative;
    width: 14%;
    height: 100%;
    border-radius: 999px;
    background: linear-gradient(90deg, #b81d8f, var(--accent), var(--accent-soft));
    box-shadow: 0 0 12px rgba(240, 60, 191, 0.6);
    transition: width 0.45s cubic-bezier(0.22, 1, 0.36, 1);
  }
  .status-row {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    font-size: 12.5px;
  }
  .status-text {
    margin: 0;
    color: var(--ink-2);
    text-align: left;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .elapsed {
    flex: none;
    font-family: ui-monospace, Consolas, monospace;
    font-size: 11.5px;
    color: var(--ink-3);
    font-variant-numeric: tabular-nums;
  }
  .hint {
    min-height: 18px;
    margin: 14px 0 0;
    font-size: 11.5px;
    color: var(--ink-3);
    line-height: 1.5;
  }
</style>
</head>
<body>
  <div class="aurora" aria-hidden="true"></div>
  <div class="dots" aria-hidden="true"></div>
  <main>
    <div class="brand-mark" aria-hidden="true">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="64" height="64">
        <defs>
          <linearGradient id="jBg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#ff53ce"/>
            <stop offset="100%" stop-color="#d41ea4"/>
          </linearGradient>
        </defs>
        <rect width="128" height="128" rx="30" fill="url(#jBg)"/>
        <path fill="#FFFFFF" d="M64 24h36a5 5 0 0 1 5 5v11a5 5 0 0 1-5 5h-8v37a12 12 0 0 1-3 8l-14 15a14 14 0 0 1-10 4H47a15 15 0 0 1-10-4L24 92a14 14 0 0 1-4-10V69a4 4 0 0 1 4-4h14a4 4 0 0 1 4 4v9l10 10h16l9-10V45H53a3 3 0 0 1-2-5l9-13a5 5 0 0 1 4-3Z"/>
      </svg>
    </div>
    <div class="brand-row">
      <h1>镜流 Studio</h1>
      <span class="studio-tag">一体化工作台</span>
    </div>
    <p class="subtitle">AI 短剧 · 分镜制片 · 多账号出片引擎</p>
    <div class="progress-track" aria-hidden="true"><div class="progress-bar" id="bar"></div></div>
    <div class="status-row">
      <p class="status-text" role="status">正在启动本机工作台引擎…</p>
      <span class="elapsed" id="elapsed">0s</span>
    </div>
    <p class="hint" id="hint"></p>
  </main>
  <script>
    const started = Date.now();
    const stagePct = {
      'local-files': 14,
      'database-cache': 28,
      'database-cache-ready': 44,
      'api-loading': 62,
      'api-ready': 84,
      'workers-starting': 88,
      'gateway-starting': 93,
      'workspace-loading': 100,
    };
    let currentPct = 12;
    const barEl = document.getElementById('bar');
    const statusEl = document.querySelector('[role="status"]');
    const elapsedEl = document.getElementById('elapsed');
    const hintEl = document.getElementById('hint');
    window.__jlsSetStage = function (stage, message) {
      if (message) statusEl.textContent = message;
      const target = stagePct[stage];
      if (typeof target === 'number' && target > currentPct) {
        currentPct = target;
        barEl.style.width = currentPct + '%';
      }
    };
    setInterval(() => {
      const seconds = Math.floor((Date.now() - started) / 1000);
      elapsedEl.textContent = seconds + 's';
      if (currentPct >= 58 && currentPct < 82) {
        currentPct = Math.min(82, currentPct + 1.2);
        barEl.style.width = currentPct + '%';
      }
      hintEl.textContent = seconds >= 10
        ? '首次冷启动正在加载本机引擎，请稍候，无需重复打开软件。'
        : '';
    }, 1000);
  </script>
</body>
</html>`);
