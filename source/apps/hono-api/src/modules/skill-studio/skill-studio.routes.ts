import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../../types';
import { authMiddleware } from '../../middleware/auth';
import {
  createLocalSkill,
  deleteLocalSkill,
  getEditableLocalSkill,
  isProtectedReleaseRuntime,
  isSkillStudioEnabled,
  listEditableLocalSkills,
  listWorkbenchSkillCatalog,
  publishLocalSkillToCloud,
  updateLocalSkill,
} from './skill-studio.service';

const createSkillSchema = z.object({
  slug: z.string().trim().min(2).max(37),
  name: z.string().trim().min(1).max(80),
  description: z.string().max(240).optional(),
  badge: z.string().max(20).optional(),
  shellType: z.enum(['msx-storyboard', 'screenplay']),
  cloneFromKey: z.string().trim().max(80).optional(),
}).strict();

const updateSkillSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().max(240).optional(),
  badge: z.string().max(20).optional(),
  files: z.record(z.string(), z.string()),
}).strict();

const publishSkillSchema = z.object({
  serverUrl: z.string().trim().max(300).optional(),
  adminToken: z.string().trim().max(512).optional(),
}).strict();

/** 工作台只读技能目录（开发版与交付版通用，仅返回安全公开元数据，绝不包含指令正文）。 */
export const workbenchSkillsRouter = new Hono<AppEnv>();
workbenchSkillsRouter.use('*', authMiddleware);
workbenchSkillsRouter.get('/catalog', async (c) => {
  const skills = await listWorkbenchSkillCatalog();
  return c.json({ skills });
});

/** 开发版专属云端技能工坊接口（交付保护模式下全量禁用并返回 403）。 */
export const skillStudioRouter = new Hono<AppEnv>();
skillStudioRouter.use('*', authMiddleware);

skillStudioRouter.get('/status', (c) => {
  const enabled = isSkillStudioEnabled();
  return c.json({
    enabled,
    protectedMode: isProtectedReleaseRuntime(),
    defaultPublishUrl: enabled
      ? (process.env.MING_SKILL_PUBLISH_URL?.trim() || process.env.MING_PRIVATE_SKILL_URL?.trim() || '')
      : '',
    hasEnvPublishToken: enabled
      ? Boolean(process.env.MING_SKILL_PUBLISH_TOKEN?.trim() || process.env.MING_PRIVATE_SKILL_TOKEN?.trim())
      : false,
  });
});

skillStudioRouter.use('/skills/*', async (c, next) => {
  if (!isSkillStudioEnabled()) {
    return c.json({ error: 'skill_studio_disabled', message: '交付版已关闭技能工坊入口' }, 403);
  }
  await next();
});
skillStudioRouter.use('/skills', async (c, next) => {
  if (!isSkillStudioEnabled()) {
    return c.json({ error: 'skill_studio_disabled', message: '交付版已关闭技能工坊入口' }, 403);
  }
  await next();
});

skillStudioRouter.get('/skills', async (c) => {
  const skills = await listEditableLocalSkills();
  return c.json({ skills });
});

skillStudioRouter.get('/skills/:skillKey', async (c) => {
  const detail = await getEditableLocalSkill(c.req.param('skillKey'));
  return c.json(detail);
});

skillStudioRouter.post('/skills', async (c) => {
  const parsed = createSkillSchema.safeParse(await c.req.json());
  if (!parsed.success) {
    return c.json({ error: 'skill_create_invalid', issues: parsed.error.issues }, 400);
  }
  const created = await createLocalSkill(parsed.data);
  return c.json(created, 201);
});

skillStudioRouter.put('/skills/:skillKey', async (c) => {
  const parsed = updateSkillSchema.safeParse(await c.req.json());
  if (!parsed.success) {
    return c.json({ error: 'skill_update_invalid', issues: parsed.error.issues }, 400);
  }
  const updated = await updateLocalSkill(c.req.param('skillKey'), parsed.data);
  return c.json(updated);
});

skillStudioRouter.delete('/skills/:skillKey', async (c) => {
  await deleteLocalSkill(c.req.param('skillKey'));
  return c.body(null, 204);
});

skillStudioRouter.post('/skills/:skillKey/publish', async (c) => {
  const raw = await c.req.json().catch(() => ({}));
  const parsed = publishSkillSchema.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: 'skill_publish_invalid', issues: parsed.error.issues }, 400);
  }
  const receipt = await publishLocalSkillToCloud(c.req.param('skillKey'), parsed.data);
  return c.json(receipt);
});
