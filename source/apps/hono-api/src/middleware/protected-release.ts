import { readFile } from 'node:fs/promises';
import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../types';

const SAFE_READ = [
  /^\/(?:health\/(?:ready|version)|auth\/(?:session|me)|account(?:\/profile)?)$/,
  /^\/(?:projects|chapters|flows|project-directory|drafts)(?:\/(?!public(?:\/|$))[^/]+)*$/,
  /^\/assets(?:\/?$|\/(?:local|storage)\/|\/books(?:\/|$)|\/character-library\/characters$)/,
  /^\/production\/(?:format|drafts(?:\/[^/]+)?)$/,
  /^\/(?:tasks|executions)(?:\/[^/]+)?$/,
];

export function protectedReleaseMode(filename: string): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    let online = false;
    try { online = JSON.parse(await readFile(filename, 'utf8')).mode === 'online'; }
    catch { /* Unknown state is read-only until the owner process records online authorization. */ }
    if (online) return next();
    const pathname = new URL(c.req.url).pathname;
    if ((c.req.method === 'GET' || c.req.method === 'HEAD') && SAFE_READ.some(route => route.test(pathname))) return next();
    return c.json({ error: '当前为只读模式，可查看和导出本机项目。联网验证授权后恢复编辑。', code: 'miimtv_readonly' }, 423);
  };
}
