import type { PrismaClient, AppContext } from '../../types';
import { AppError } from '../../middleware/error';
import { issueAuthPayload } from './auth.service';
import { attachAuthCookies } from './auth.cookies';
import { LOCAL_OWNER_ID } from './local-identity';
export { LOCAL_OWNER_ID } from './local-identity';

/** Bootstraps only this edition's empty database. Never adopts another app's users. */
export async function ensureLocalOwner(db: PrismaClient): Promise<string> {
  const foreignUsers = await db.users.count({ where: { id: { not: LOCAL_OWNER_ID } } });
  if (foreignUsers) throw new Error('miimTV 必须使用独立空数据库，拒绝接管其他工作台的账号数据');
  const existing = await db.users.findUnique({ where: { id: LOCAL_OWNER_ID } });
  if (existing) {
    if (existing.deleted_at || existing.disabled) throw new Error('本机工作区身份不可用');
    return existing.id;
  }
  const now = new Date().toISOString();
  await db.$transaction(async tx => {
    await tx.users.create({ data: { id: LOCAL_OWNER_ID, login: 'ming-local', name: '本机工作区', role: 'admin', guest: 0, disabled: 0, created_at: now, updated_at: now } });
    await tx.teams.create({ data: { id: `personal_${LOCAL_OWNER_ID}`, name: '本机工作区', credits: 0, credits_frozen: 0, max_members: 1, created_at: now, updated_at: now } });
  });
  return LOCAL_OWNER_ID;
}

/** Local automatic session creation is available only on the loopback browser origin. */
export async function openLocalWorkspace(c: AppContext): Promise<Response> {
  const hostname = new URL(c.req.url).hostname;
  if (!['localhost', '127.0.0.1', '[::1]'].includes(hostname)) {
    throw new AppError('本机工作区只允许从本机地址进入', { status: 403, code: 'local_workspace_only' });
  }
  const owner = await c.env.DB.users.findUnique({ where: { id: LOCAL_OWNER_ID } });
  if (!owner || owner.disabled || owner.deleted_at) throw new AppError('本机工作区尚未初始化', { status: 503, code: 'local_owner_not_ready' });
  const session = await issueAuthPayload(c, { userId: LOCAL_OWNER_ID, login: owner.login, name: owner.name ?? '本机工作区', avatarUrl: null, email: null, phone: null, guest: false });
  attachAuthCookies(c, { accessToken: session.token, refreshToken: session.refreshToken, accessTokenExpiresInSeconds: session.accessTokenExpiresInSeconds, refreshTokenExpiresInSeconds: session.refreshTokenExpiresInSeconds });
  return c.json({ authenticated: true, user: session.user });
}
