'use strict';

/**
 * 本地网关：一个进程同时承担 nginx 原来的两件事
 *   1) 托管 apps/web/dist 静态资源（SPA 回退、Range、缓存头）
 *   2) 把 /api、/public、/assets/local 反向代理到本机 API
 *
 * 与 apps/web/nginx.conf 对齐：
 *   /api/*         -> api/*            （去掉 /api 前缀）
 *   /public/*      -> api/public/*     （保留前缀）
 *   /assets/local/*-> api/assets/local/*（保留前缀）
 *   /canvas-presence/* -> api/...      （WebSocket，当前全局关闭，预留）
 */

const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.wasm': 'application/wasm',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.mov': 'video/quicktime',
};

const PROXY_RULES = [
  { prefix: '/api', strip: true, target: 'api' },
  { prefix: '/public', strip: false, target: 'api' },
  { prefix: '/assets/local', strip: false, target: 'api' },
  { prefix: '/canvas-presence', strip: false, target: 'api' },
];

function matchRule(pathname) {
  for (const rule of PROXY_RULES) {
    if (pathname === rule.prefix || pathname.startsWith(rule.prefix + '/')) return rule;
  }
  return null;
}

function targetPathFor(rule, pathname) {
  if (!rule.strip) return pathname;
  const rest = pathname.slice(rule.prefix.length);
  return rest || '/';
}

function sendJson(res, status, payload) {
  const body = Buffer.from(JSON.stringify(payload));
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': body.length,
    'cache-control': 'no-store',
  });
  res.end(body);
}

function proxyHeaders(req, rule, upstreamHost) {
  const headers = { ...req.headers };
  delete headers['connection'];
  delete headers['proxy-connection'];
  delete headers['keep-alive'];
  delete headers['upgrade'];
  headers['host'] = upstreamHost;
  headers['x-forwarded-host'] = req.headers.host || '';
  headers['x-forwarded-proto'] = 'http';
  headers['x-forwarded-prefix'] = rule.strip ? rule.prefix : '';
  const remote = req.socket && req.socket.remoteAddress ? req.socket.remoteAddress : '';
  if (remote) {
    headers['x-real-ip'] = remote;
    headers['x-forwarded-for'] = req.headers['x-forwarded-for']
      ? `${req.headers['x-forwarded-for']}, ${remote}`
      : remote;
  }
  return headers;
}

function createGateway({ webRoot, apiOrigin, archiveMediaRoot, port = 5275, host = '127.0.0.1', logger = () => {} }) {
  const root = path.resolve(webRoot);
  if (!fs.existsSync(path.join(root, 'index.html'))) {
    throw new Error(`前端构建不存在：${path.join(root, 'index.html')}`);
  }
  const upstream = new URL(apiOrigin);
  const client = upstream.protocol === 'https:' ? https : http;
  const upstreamHost = upstream.host;

  async function serveFile(req, res, filePath, stat) {
    const ext = path.extname(filePath).toLowerCase();
    const type = MIME[ext] || 'application/octet-stream';
    const isIndex = path.basename(filePath) === 'index.html';
    const isHashedAsset = /[\\/]assets[\\/]/.test(filePath) && !isIndex;
    res.setHeader('Content-Type', type);
    res.setHeader('Cache-Control', isIndex ? 'no-store, max-age=0' : isHashedAsset ? 'public, max-age=31536000, immutable' : 'no-cache');
    res.setHeader('Accept-Ranges', 'bytes');

    let start = 0;
    let end = stat.size - 1;
    let status = 200;
    const range = req.headers.range;
    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(String(range).trim());
      if (m && (m[1] || m[2])) {
        if (m[1]) {
          start = Number(m[1]);
          end = m[2] ? Number(m[2]) : stat.size - 1;
        } else {
          start = Math.max(0, stat.size - Number(m[2]));
        }
        if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= stat.size) {
          res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
          res.end();
          return;
        }
        end = Math.min(end, stat.size - 1);
        status = 206;
        res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
      }
    }
    res.setHeader('Content-Length', String(status === 206 ? end - start + 1 : stat.size));
    res.writeHead(status);
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = fs.createReadStream(filePath, status === 206 ? { start, end } : undefined);
    stream.on('error', () => {
      res.destroy();
    });
    stream.pipe(res);
  }

  async function serveStatic(req, res, pathname) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { allow: 'GET, HEAD' });
      res.end();
      return;
    }
    let decoded;
    try {
      decoded = decodeURIComponent(pathname);
    } catch {
      res.writeHead(400);
      res.end();
      return;
    }
    const filePath = path.resolve(root, '.' + decoded);
    const rel = path.relative(root, filePath);
    if (rel.startsWith('..') || path.isAbsolute(rel)) {
      res.writeHead(403);
      res.end();
      return;
    }
    let stat = null;
    try {
      stat = await fsp.stat(filePath);
    } catch {
      stat = null;
    }
    if (stat && stat.isFile()) {
      await serveFile(req, res, filePath, stat);
      return;
    }
    if (stat && stat.isDirectory()) {
      const indexFile = path.join(filePath, 'index.html');
      try {
        await serveFile(req, res, indexFile, await fsp.stat(indexFile));
        return;
      } catch {
        /* 继续走 SPA 回退 */
      }
    }
    const acceptsHtml = String(req.headers.accept || '').includes('text/html');
    const isNavigation = req.headers['sec-fetch-mode'] === 'navigate';
    const looksLikePage = req.method === 'GET' && path.extname(decoded) === '';
    if (acceptsHtml || isNavigation || looksLikePage) {
      const indexFile = path.join(root, 'index.html');
      await serveFile(req, res, indexFile, await fsp.stat(indexFile));
      return;
    }
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
  }

  function proxy(req, res, rule, pathname, search) {
    const target = upstream;
    const targetClient = client;
    const targetHost = upstreamHost;
    const options = {
      protocol: target.protocol,
      hostname: target.hostname,
      port: target.port || (target.protocol === 'https:' ? 443 : 80),
      method: req.method,
      path: targetPathFor(rule, pathname) + search,
      headers: proxyHeaders(req, rule, targetHost),
    };
    const upstreamReq = targetClient.request(options, (upstreamRes) => {
      // SSE / 长响应：原样透传，不做缓冲
      res.writeHead(upstreamRes.statusCode || 502, upstreamRes.headers);
      res.flushHeaders?.();
      upstreamRes.pipe(res);
      upstreamRes.on('error', () => res.destroy());
      upstreamRes.on('aborted', () => res.destroy());
    });
    upstreamReq.on('error', (error) => {
      logger(`proxy error ${pathname}: ${error.message}`);
      if (!res.headersSent) {
        sendJson(res, 502, { error: '本机服务不可用', detail: error.message });
      } else {
        res.destroy();
      }
    });
    req.on('error', () => upstreamReq.destroy());
    req.pipe(upstreamReq);
  }

  function proxyUpgrade(req, socket, head, rule, pathname, search) {
    const target = upstream;
    const targetHost = upstreamHost;
    const upstreamSocket = net.connect(
      Number(target.port || (target.protocol === 'https:' ? 443 : 80)),
      target.hostname,
      () => {
        const headers = proxyHeaders(req, rule, targetHost);
        headers['connection'] = 'Upgrade';
        headers['upgrade'] = req.headers.upgrade || 'websocket';
        const lines = [`${req.method} ${targetPathFor(rule, pathname) + search} HTTP/1.1`];
        for (const [key, value] of Object.entries(headers)) {
          if (value === undefined || value === null || value === '') continue;
          if (Array.isArray(value)) {
            for (const item of value) lines.push(`${key}: ${item}`);
          } else {
            lines.push(`${key}: ${value}`);
          }
        }
        upstreamSocket.write(lines.join('\r\n') + '\r\n\r\n');
        if (head && head.length) upstreamSocket.write(head);
        upstreamSocket.pipe(socket);
        socket.pipe(upstreamSocket);
      },
    );
    upstreamSocket.on('error', () => socket.destroy());
    socket.on('error', () => upstreamSocket.destroy());
  }

  const server = http.createServer((req, res) => {
    let url;
    try {
      url = new URL(req.url, 'http://127.0.0.1');
    } catch {
      res.writeHead(400);
      res.end();
      return;
    }
    if (url.pathname === '/replica-ui' || url.pathname.startsWith('/api/replica')) {
      sendJson(res, 410, { error: '视频复刻已移入当前画布，请从画布或流水线导入原片与资料。旧素材仍保留。' });
      return;
    }
    if (url.pathname.startsWith('/media/')) {
      void (async () => {
        if (!archiveMediaRoot || !['GET','HEAD'].includes(req.method)) { res.writeHead(404); res.end(); return; }
        const archiveRoot = path.resolve(archiveMediaRoot);
        const mediaFile = path.resolve(archiveRoot, decodeURIComponent(url.pathname.slice('/media/'.length)));
        const relative = path.relative(archiveRoot, mediaFile);
        if (relative.startsWith('..') || path.isAbsolute(relative)) { res.writeHead(403); res.end(); return; }
        const stat = await fsp.stat(mediaFile);
        if (!stat.isFile()) { res.writeHead(404); res.end(); return; }
        await serveFile(req, res, mediaFile, stat);
      })().catch(() => { if (!res.headersSent) { res.writeHead(404); res.end(); } else res.destroy(); });
      return;
    }
    const rule = matchRule(url.pathname);
    if (rule) {
      proxy(req, res, rule, url.pathname, url.search);
      return;
    }
    void serveStatic(req, res, url.pathname).catch((error) => {
      logger(`static error ${url.pathname}: ${error.message}`);
      if (!res.headersSent) {
        res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('Internal Error');
      } else {
        res.destroy();
      }
    });
  });

  server.on('upgrade', (req, socket, head) => {
    let url;
    try {
      url = new URL(req.url, 'http://127.0.0.1');
    } catch {
      socket.destroy();
      return;
    }
    const rule = matchRule(url.pathname);
    if (!rule) {
      socket.destroy();
      return;
    }
    proxyUpgrade(req, socket, head, rule, url.pathname, url.search);
  });

  // 长任务 SSE / 大文件上传：放宽 Node 默认超时
  server.requestTimeout = 0;
  server.headersTimeout = 60_000;
  server.timeout = 0;
  server.keepAliveTimeout = 72_000;

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      server.off('error', reject);
      const address = server.address();
      resolve({
        url: `http://${host}:${address.port}/`,
        port: address.port,
        close: () =>
          new Promise((done) => {
            server.closeAllConnections?.();
            server.close(() => done());
          }),
      });
    });
  });
}

module.exports = { createGateway, MIME, PROXY_RULES };
