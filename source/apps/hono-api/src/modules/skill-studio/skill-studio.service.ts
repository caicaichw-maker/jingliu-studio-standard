import { copyFile, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AppError } from '../../middleware/error';
import {
  MSX_COMMERCE_SKILL_KEY,
  MSX_DYNAMIC_KEY_RE,
  MSX_SKILL_KEY,
  SCREENPLAY_DYNAMIC_KEY_RE,
  msxSkillIdFromKey,
} from '../../../../../packages/schemas/msx-storyboard';

export type StudioSkillShellType = 'msx-storyboard' | 'screenplay';

export type WorkbenchSkillCatalogItem = {
  id: string;
  key: string;
  name: string;
  description: string;
  badge: string;
  shellType: StudioSkillShellType;
  builtin: boolean;
  source: 'local' | 'cloud' | 'builtin';
  updatedAt: string | null;
};

export type EditableSkillSummary = WorkbenchSkillCatalogItem & {
  totalPromptChars: number;
  maxPromptChars: number;
  fileKeys: string[];
};

export type EditableSkillDetail = EditableSkillSummary & {
  files: Record<string, string>;
  lockedProtocol: {
    shellLabel: string;
    fixedSummary: string;
    compactAuthorJson: string;
    chatExecutionJson: string;
    schemaLocked: boolean;
  };
};

type StudioSkillMetaFile = {
  name?: string;
  description?: string;
  badge?: string;
  shellType?: StudioSkillShellType;
  updatedAt?: string;
};

const MAX_PROMPT_BUDGET_CHARS = 64_000;
const BUILTIN_SCREENPLAY_KEY = 'mingstudio-plus-screenplay';
const BUILTIN_KEYS = new Set([BUILTIN_SCREENPLAY_KEY, MSX_SKILL_KEY, MSX_COMMERCE_SKILL_KEY]);

const ALLOWED_FILES_BY_SHELL: Record<StudioSkillShellType, readonly string[]> = {
  'msx-storyboard': [
    'SKILL.md',
    'references/direct-response.md',
    'references/assets.md',
    'references/storyboard.md',
  ],
  screenplay: [
    'SKILL.md',
    'references/direct-response.md',
    'references/screenplay.md',
  ],
};

const BUILTIN_DEFAULTS: Record<string, { name: string; description: string; badge: string; shellType: StudioSkillShellType }> = {
  [BUILTIN_SCREENPLAY_KEY]: {
    name: '小说转剧本 · 开源基础版',
    description: '粘贴小说正文，整理为结构清晰的场次、动作与人物对白剧本，可直接衔接下一步拆镜。',
    badge: '开源免费',
    shellType: 'screenplay',
  },
  [MSX_SKILL_KEY]: {
    name: '漫剧分镜 · 开源基础版',
    description: '粘贴剧本，一键拆出角色/场景/道具资产与标准分镜 JSON v2 直接导入。',
    badge: '开源免费',
    shellType: 'msx-storyboard',
  },
  [MSX_COMMERCE_SKILL_KEY]: {
    name: '带货分镜 · 开源基础版',
    description: '粘贴带货口播或卖点，一键拆出开场/痛点/产品展示分镜 JSON v2 导入。',
    badge: '开源免费',
    shellType: 'msx-storyboard',
  },
};

export function isProtectedReleaseRuntime(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.MING_PROTECTED_MODE_FILE && env.MING_PROTECTED_MODE_FILE.trim());
}

export function resolveLocalSkillDirectory(env: NodeJS.ProcessEnv = process.env): string | null {
  const explicit = env.MING_SKILL_STUDIO_DIR?.trim();
  if (explicit) return existsSync(explicit) ? path.resolve(explicit) : null;
  let moduleDir = '';
  try {
    if (typeof __dirname === 'string' && __dirname) {
      moduleDir = __dirname;
    } else if (typeof import.meta !== 'undefined' && typeof import.meta.url === 'string' && import.meta.url) {
      moduleDir = path.dirname(fileURLToPath(import.meta.url));
    }
  } catch {
    moduleDir = '';
  }
  const candidates = [
    ...(moduleDir ? [
      path.resolve(moduleDir, '../../../../agents-cli/skills'),
      path.resolve(moduleDir, '../../agents-cli/skills'),
    ] : []),
    path.resolve(process.cwd(), '../agents-cli/skills'),
    path.resolve(process.cwd(), 'source/apps/agents-cli/skills'),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

export function isSkillStudioEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  if (isProtectedReleaseRuntime(env)) return false;
  if (env.MING_SKILL_STUDIO_ENABLED === '0') return false;
  return resolveLocalSkillDirectory(env) !== null;
}

const INTERNAL_PRO_STAGE_KEYS = new Set([
  'mingstudio-novel-to-screenplay',
  'mingstudio-screenplay-to-assets',
  'mingstudio-screenplay-to-storyboard',
]);

export function inferShellTypeForKey(skillKey: string): StudioSkillShellType | null {
  if (INTERNAL_PRO_STAGE_KEYS.has(skillKey)) return null;
  if (skillKey === MSX_SKILL_KEY || skillKey === MSX_COMMERCE_SKILL_KEY || MSX_DYNAMIC_KEY_RE.test(skillKey)) {
    return 'msx-storyboard';
  }
  if (skillKey === BUILTIN_SCREENPLAY_KEY || SCREENPLAY_DYNAMIC_KEY_RE.test(skillKey)) {
    return 'screenplay';
  }
  return null;
}

async function readSkillMeta(skillDir: string): Promise<StudioSkillMetaFile | null> {
  try {
    const raw = await readFile(path.join(skillDir, 'studio-skill.json'), 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as StudioSkillMetaFile) : null;
  } catch {
    return null;
  }
}

async function readTextIfExists(filePath: string): Promise<string> {
  try {
    return await readFile(filePath, 'utf8');
  } catch {
    return '';
  }
}

function buildLockedConfigs(shellType: StudioSkillShellType, skillKey: string, presentFiles: string[]) {
  const resources = presentFiles
    .filter((rel) => rel.startsWith('references/') && rel !== 'references/direct-response.md')
    .map((rel) => ({ skillKey, path: rel }));

  const compactAuthor = shellType === 'msx-storyboard'
    ? {
        version: 1,
        prompt: 'references/direct-response.md',
        resources,
        outputMode: 'raw',
        responseFormat: 'json',
        validateOutput: true,
        maxCalls: 1,
        maxOutputTokens: 32768,
      }
    : {
        version: 1,
        prompt: 'references/direct-response.md',
        resources,
        outputMode: 'raw',
        responseFormat: 'text',
        maxCalls: 1,
        maxOutputTokens: 16384,
      };

  const chatExecution = shellType === 'msx-storyboard'
    ? {
        mode: 'single-call-text',
        maxCalls: 1,
        contextReads: [{ name: 'tapcanvas_production_context_get', args: {} }],
        outputSchema: 'references/schema.json',
      }
    : {
        mode: 'single-call-text',
        maxCalls: 1,
      };

  return { compactAuthor, chatExecution };
}

let cloudCatalogCache: { expiresAt: number; items: WorkbenchSkillCatalogItem[] } | null = null;

async function fetchCloudSkillCatalog(env: NodeJS.ProcessEnv = process.env, fetchImpl: typeof fetch = fetch): Promise<WorkbenchSkillCatalogItem[] | null> {
  const baseUrl = env.MING_PRIVATE_SKILL_URL?.trim();
  if (!baseUrl) return null;
  const now = Date.now();
  if (cloudCatalogCache && cloudCatalogCache.expiresAt > now) return cloudCatalogCache.items;

  try {
    const protectedRuntime = env.MING_PROTECTED_RUNTIME?.trim();
    const url = new URL(protectedRuntime ? '/v2/skills/catalog' : '/v1/skills/catalog', baseUrl);
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && url.hostname === '127.0.0.1')) return null;
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (protectedRuntime) {
      const root = env.MING_PROTECTED_ROOT;
      const resources = env.MING_PROTECTED_RESOURCES;
      if (!root || !resources || url.protocol !== 'https:') return null;
      const runtime = createRequire(path.join(process.cwd(), 'package.json'))(protectedRuntime) as {
        loadClient(layout: { root: string; data: string; resources: string }): {
          client: { headersFor(url: URL, method: string): Promise<Record<string, string>> };
        };
      };
      const { client } = runtime.loadClient({ root, data: path.join(root, 'data'), resources });
      Object.assign(headers, await client.headersFor(url, 'GET'));
    } else if (env.MING_PRIVATE_SKILL_LICENSE_FILE?.trim()) {
      const buf = await readFile(env.MING_PRIVATE_SKILL_LICENSE_FILE.trim());
      headers['X-Ming-License'] = buf.toString('base64url');
    } else if (env.MING_PRIVATE_SKILL_TOKEN?.trim()) {
      headers.Authorization = `Bearer ${env.MING_PRIVATE_SKILL_TOKEN.trim()}`;
    } else {
      return null;
    }

    const res = await fetchImpl(url.href, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { skills?: Array<Record<string, unknown>> };
    if (!Array.isArray(data.skills)) return null;
    const items: WorkbenchSkillCatalogItem[] = [];
    for (const raw of data.skills) {
      const key = typeof raw.id === 'string' ? raw.id.trim() : '';
      const shellType = inferShellTypeForKey(key);
      if (!key || !shellType) continue;
      const fallback = BUILTIN_DEFAULTS[key];
      items.push({
        id: msxSkillIdFromKey(key),
        key,
        name: typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim() : (fallback?.name ?? key),
        description: typeof raw.description === 'string' ? raw.description.trim() : (fallback?.description ?? ''),
        badge: typeof raw.badge === 'string' && raw.badge.trim() ? raw.badge.trim() : (fallback?.badge ?? '云端'),
        shellType,
        builtin: BUILTIN_KEYS.has(key),
        source: 'cloud',
        updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
      });
    }
    cloudCatalogCache = { expiresAt: now + 30_000, items };
    return items;
  } catch {
    return null;
  }
}

export async function listWorkbenchSkillCatalog(
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<WorkbenchSkillCatalogItem[]> {
  // 1. 优先尝试云端目录（交付版 / 配有云端私有技能服务时自动热发现新发布的云端技能）
  if (isProtectedReleaseRuntime(env) || env.MING_PRIVATE_SKILL_URL?.trim()) {
    const cloud = await fetchCloudSkillCatalog(env, fetchImpl);
    if (cloud && cloud.length > 0) return cloud;
  }

  // 2. 开发版：扫描本地 skills 目录，立即看到工坊新建/编辑的技能
  const localDir = resolveLocalSkillDirectory(env);
  if (localDir && !isProtectedReleaseRuntime(env)) {
    const editable = await listEditableLocalSkills(env);
    return editable.map(({ id, key, name, description, badge, shellType, builtin, source, updatedAt }) => ({
      id,
      key,
      name,
      description,
      badge,
      shellType,
      builtin,
      source,
      updatedAt,
    }));
  }

  // 3. 兜底内置三套核心技能（绝不含指令正文）
  return [BUILTIN_SCREENPLAY_KEY, MSX_SKILL_KEY, MSX_COMMERCE_SKILL_KEY].map((key) => {
    const meta = BUILTIN_DEFAULTS[key];
    return {
      id: msxSkillIdFromKey(key),
      key,
      name: meta.name,
      description: meta.description,
      badge: meta.badge,
      shellType: meta.shellType,
      builtin: true,
      source: 'builtin',
      updatedAt: null,
    };
  });
}

function requireLocalSkillDir(env: NodeJS.ProcessEnv = process.env): string {
  if (!isSkillStudioEnabled(env)) {
    throw new AppError('当前环境为交付版或未启用开发态技能工坊', {
      status: 403,
      code: 'skill_studio_disabled',
    });
  }
  const dir = resolveLocalSkillDirectory(env);
  if (!dir) {
    throw new AppError('未找到本地技能目录 source/apps/agents-cli/skills', {
      status: 503,
      code: 'skill_directory_missing',
    });
  }
  return dir;
}

export async function listEditableLocalSkills(env: NodeJS.ProcessEnv = process.env): Promise<EditableSkillSummary[]> {
  const dir = requireLocalSkillDir(env);
  const entries = await readdir(dir, { withFileTypes: true });
  const candidateKeys = new Set<string>([BUILTIN_SCREENPLAY_KEY, MSX_SKILL_KEY, MSX_COMMERCE_SKILL_KEY]);
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (inferShellTypeForKey(entry.name)) candidateKeys.add(entry.name);
  }

  const orderedKeys = [...candidateKeys].sort((a, b) => {
    const order = [BUILTIN_SCREENPLAY_KEY, MSX_SKILL_KEY, MSX_COMMERCE_SKILL_KEY];
    const ia = order.indexOf(a);
    const ib = order.indexOf(b);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0) return -1;
    if (ib >= 0) return 1;
    return a.localeCompare(b);
  });

  const results: EditableSkillSummary[] = [];
  for (const key of orderedKeys) {
    const skillDir = path.join(dir, key);
    const shellType = inferShellTypeForKey(key);
    if (!shellType) continue;
    try {
      const info = await stat(skillDir);
      if (!info.isDirectory()) continue;
    } catch {
      continue;
    }
    const meta = await readSkillMeta(skillDir);
    const fallback = BUILTIN_DEFAULTS[key];
    const allowed = ALLOWED_FILES_BY_SHELL[shellType];
    let totalPromptChars = 0;
    for (const rel of allowed) {
      if (rel === 'SKILL.md') continue;
      const text = await readTextIfExists(path.join(skillDir, rel));
      totalPromptChars += text.length;
    }
    results.push({
      id: msxSkillIdFromKey(key),
      key,
      name: meta?.name?.trim() || fallback?.name || key,
      description: meta?.description?.trim() ?? fallback?.description ?? '',
      badge: meta?.badge?.trim() || fallback?.badge || (shellType === 'msx-storyboard' ? '自定义分镜' : '自定义剧本'),
      shellType,
      builtin: BUILTIN_KEYS.has(key),
      source: 'local',
      updatedAt: meta?.updatedAt ?? null,
      totalPromptChars,
      maxPromptChars: MAX_PROMPT_BUDGET_CHARS,
      fileKeys: [...allowed],
    });
  }
  return results;
}

export async function getEditableLocalSkill(skillKey: string, env: NodeJS.ProcessEnv = process.env): Promise<EditableSkillDetail> {
  const dir = requireLocalSkillDir(env);
  const shellType = inferShellTypeForKey(skillKey);
  if (!shellType) {
    throw new AppError('不支持编辑此技能标识', { status: 400, code: 'skill_key_invalid' });
  }
  const skillDir = path.join(dir, skillKey);
  try {
    const info = await stat(skillDir);
    if (!info.isDirectory()) throw new Error('not dir');
  } catch {
    throw new AppError(`未找到技能目录：${skillKey}`, { status: 404, code: 'skill_not_found' });
  }

  const allowed = ALLOWED_FILES_BY_SHELL[shellType];
  const files: Record<string, string> = {};
  let totalPromptChars = 0;
  for (const rel of allowed) {
    const text = await readTextIfExists(path.join(skillDir, rel));
    files[rel] = text;
    if (rel !== 'SKILL.md') totalPromptChars += text.length;
  }

  const meta = await readSkillMeta(skillDir);
  const fallback = BUILTIN_DEFAULTS[skillKey];
  const compactAuthorJson = await readTextIfExists(path.join(skillDir, 'compact-author.json'));
  const chatExecutionJson = await readTextIfExists(path.join(skillDir, 'chat-execution.json'));

  return {
    id: msxSkillIdFromKey(skillKey),
    key: skillKey,
    name: meta?.name?.trim() || fallback?.name || skillKey,
    description: meta?.description?.trim() ?? fallback?.description ?? '',
    badge: meta?.badge?.trim() || fallback?.badge || (shellType === 'msx-storyboard' ? '自定义分镜' : '自定义剧本'),
    shellType,
    builtin: BUILTIN_KEYS.has(skillKey),
    source: 'local',
    updatedAt: meta?.updatedAt ?? null,
    totalPromptChars,
    maxPromptChars: MAX_PROMPT_BUDGET_CHARS,
    fileKeys: [...allowed],
    files,
    lockedProtocol: {
      shellLabel: shellType === 'msx-storyboard'
        ? 'MSX 剧本转分镜固定协议壳（9 项开拍参数 + 4 列预览表 + 制作 JSON v2）'
        : '小说转剧本固定协议壳（单次纯文本流式输出）',
      fixedSummary: shellType === 'msx-storyboard'
        ? 'compact-author.json、chat-execution.json 与 references/schema.json 由软件自动锁定，保证无论怎么改创作指令都不会破坏 JSON 导入协议。'
        : 'compact-author.json 与 chat-execution.json 由软件自动锁定，输出标准可编辑剧本文本。',
      compactAuthorJson,
      chatExecutionJson,
      schemaLocked: shellType === 'msx-storyboard',
    },
  };
}

export async function createLocalSkill(
  input: {
    slug: string;
    name: string;
    description?: string;
    badge?: string;
    shellType: StudioSkillShellType;
    cloneFromKey?: string;
  },
  env: NodeJS.ProcessEnv = process.env,
): Promise<EditableSkillDetail> {
  const dir = requireLocalSkillDir(env);
  const slug = input.slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
  if (!/^[a-z0-9][a-z0-9-]{1,36}$/.test(slug)) {
    throw new AppError('技能英文代号（slug）需为 2~37 位小写字母、数字或连字符', {
      status: 400,
      code: 'skill_slug_invalid',
    });
  }
  const skillKey = input.shellType === 'msx-storyboard' ? `mingstudio-msx-${slug}` : `mingstudio-screenplay-${slug}`;
  if (BUILTIN_KEYS.has(skillKey)) {
    throw new AppError('该技能代号与内置核心技能重名，请更换代号', { status: 409, code: 'skill_already_exists' });
  }
  const targetDir = path.join(dir, skillKey);
  if (existsSync(targetDir)) {
    throw new AppError(`技能 ${skillKey} 已存在`, { status: 409, code: 'skill_already_exists' });
  }

  const defaultCloneKey = input.shellType === 'msx-storyboard' ? MSX_SKILL_KEY : BUILTIN_SCREENPLAY_KEY;
  const sourceKey = input.cloneFromKey && inferShellTypeForKey(input.cloneFromKey) === input.shellType
    ? input.cloneFromKey
    : defaultCloneKey;
  const sourceDir = path.join(dir, sourceKey);
  if (!existsSync(sourceDir)) {
    throw new AppError(`模板技能目录不存在：${sourceKey}`, { status: 404, code: 'clone_source_not_found' });
  }

  const allowed = ALLOWED_FILES_BY_SHELL[input.shellType];
  await mkdir(path.join(targetDir, 'references'), { recursive: true });
  const presentFiles: string[] = [];

  for (const rel of allowed) {
    const content = await readTextIfExists(path.join(sourceDir, rel));
    if (!content && rel !== 'SKILL.md' && rel !== 'references/direct-response.md') continue;
    const finalContent = rel === 'SKILL.md' && !content
      ? `# ${input.name.trim()}\n\n${input.description?.trim() || ''}\n`
      : content;
    await writeFile(path.join(targetDir, rel), finalContent, 'utf8');
    presentFiles.push(rel);
  }

  const { compactAuthor, chatExecution } = buildLockedConfigs(input.shellType, skillKey, presentFiles);
  await writeFile(path.join(targetDir, 'compact-author.json'), JSON.stringify(compactAuthor, null, 2), 'utf8');
  await writeFile(path.join(targetDir, 'chat-execution.json'), JSON.stringify(chatExecution, null, 2), 'utf8');

  if (input.shellType === 'msx-storyboard') {
    const canonicalSchema = path.join(dir, MSX_SKILL_KEY, 'references', 'schema.json');
    await copyFile(canonicalSchema, path.join(targetDir, 'references', 'schema.json'));
  }

  const meta: StudioSkillMetaFile = {
    name: input.name.trim().slice(0, 80),
    description: (input.description ?? '').trim().slice(0, 240),
    badge: (input.badge?.trim() || (input.shellType === 'msx-storyboard' ? '自定义' : '剧本')).slice(0, 20),
    shellType: input.shellType,
    updatedAt: new Date().toISOString(),
  };
  await writeFile(path.join(targetDir, 'studio-skill.json'), JSON.stringify(meta, null, 2), 'utf8');

  return getEditableLocalSkill(skillKey, env);
}

export async function updateLocalSkill(
  skillKey: string,
  input: {
    name?: string;
    description?: string;
    badge?: string;
    files: Record<string, string>;
  },
  env: NodeJS.ProcessEnv = process.env,
): Promise<EditableSkillDetail> {
  const dir = requireLocalSkillDir(env);
  const shellType = inferShellTypeForKey(skillKey);
  if (!shellType) {
    throw new AppError('不支持修改此技能标识', { status: 400, code: 'skill_key_invalid' });
  }
  const targetDir = path.join(dir, skillKey);
  if (!existsSync(targetDir)) {
    throw new AppError(`未找到技能目录：${skillKey}`, { status: 404, code: 'skill_not_found' });
  }

  const allowed = ALLOWED_FILES_BY_SHELL[shellType];
  for (const fileKey of Object.keys(input.files)) {
    if (!allowed.includes(fileKey)) {
      throw new AppError(`不允许修改受保护文件：${fileKey}`, { status: 400, code: 'disallowed_skill_file' });
    }
  }

  const primary = input.files['references/direct-response.md'];
  if (typeof primary !== 'string' || !primary.trim()) {
    throw new AppError('核心指令文件 references/direct-response.md 不能为空', {
      status: 400,
      code: 'primary_prompt_empty',
    });
  }

  let totalPromptChars = 0;
  const presentFiles: string[] = [];
  for (const rel of allowed) {
    const content = input.files[rel];
    if (typeof content !== 'string') continue;
    if (rel !== 'SKILL.md') totalPromptChars += content.length;
    if (rel === 'SKILL.md' || rel === 'references/direct-response.md' || content.trim()) {
      presentFiles.push(rel);
    }
  }
  if (totalPromptChars > MAX_PROMPT_BUDGET_CHARS) {
    throw new AppError(`指令总字数（${totalPromptChars}）超出单次推理上限 ${MAX_PROMPT_BUDGET_CHARS} 字符，请精简后再保存`, {
      status: 400,
      code: 'skill_prompt_budget_exceeded',
    });
  }

  await mkdir(path.join(targetDir, 'references'), { recursive: true });
  for (const rel of allowed) {
    const content = input.files[rel];
    if (typeof content !== 'string') continue;
    const fullPath = path.join(targetDir, rel);
    if (rel !== 'SKILL.md' && rel !== 'references/direct-response.md' && !content.trim()) {
      await rm(fullPath, { force: true }).catch(() => {});
      continue;
    }
    await writeFile(fullPath, content, 'utf8');
  }

  // 同步锁定协议壳配置（防止资源增删后 compact-author.json 失步，同时绝不改动 schema.json）
  const { compactAuthor, chatExecution } = buildLockedConfigs(shellType, skillKey, presentFiles);
  await writeFile(path.join(targetDir, 'compact-author.json'), JSON.stringify(compactAuthor, null, 2), 'utf8');
  await writeFile(path.join(targetDir, 'chat-execution.json'), JSON.stringify(chatExecution, null, 2), 'utf8');
  if (shellType === 'msx-storyboard' && !existsSync(path.join(targetDir, 'references', 'schema.json'))) {
    const canonicalSchema = path.join(dir, MSX_SKILL_KEY, 'references', 'schema.json');
    await copyFile(canonicalSchema, path.join(targetDir, 'references', 'schema.json'));
  }

  const prevMeta = await readSkillMeta(targetDir);
  const fallback = BUILTIN_DEFAULTS[skillKey];
  const nextMeta: StudioSkillMetaFile = {
    name: input.name?.trim() || prevMeta?.name || fallback?.name || skillKey,
    description: input.description !== undefined ? input.description.trim().slice(0, 240) : (prevMeta?.description ?? fallback?.description ?? ''),
    badge: input.badge?.trim() || prevMeta?.badge || fallback?.badge || (shellType === 'msx-storyboard' ? '分镜' : '剧本'),
    shellType,
    updatedAt: new Date().toISOString(),
  };
  await writeFile(path.join(targetDir, 'studio-skill.json'), JSON.stringify(nextMeta, null, 2), 'utf8');

  return getEditableLocalSkill(skillKey, env);
}

export async function deleteLocalSkill(skillKey: string, env: NodeJS.ProcessEnv = process.env): Promise<void> {
  const dir = requireLocalSkillDir(env);
  if (BUILTIN_KEYS.has(skillKey) || !inferShellTypeForKey(skillKey)) {
    throw new AppError('内置核心技能不可删除，仅支持删除自定义克隆技能', {
      status: 400,
      code: 'cannot_delete_builtin_skill',
    });
  }
  const targetDir = path.join(dir, skillKey);
  if (!existsSync(targetDir)) {
    throw new AppError(`未找到技能：${skillKey}`, { status: 404, code: 'skill_not_found' });
  }
  await rm(targetDir, { recursive: true, force: true });
}

export async function publishLocalSkillToCloud(
  skillKey: string,
  options: { serverUrl?: string; adminToken?: string },
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<{
  ok: true;
  id: string;
  name: string;
  shellType: StudioSkillShellType;
  skillHash: string;
  promptChars: number;
  updatedAt: string;
}> {
  const detail = await getEditableLocalSkill(skillKey, env);
  const rawServerUrl = (options.serverUrl?.trim() || env.MING_SKILL_PUBLISH_URL?.trim() || env.MING_PRIVATE_SKILL_URL?.trim() || '');
  const adminToken = (options.adminToken?.trim() || env.MING_SKILL_PUBLISH_TOKEN?.trim() || env.MING_PRIVATE_SKILL_TOKEN?.trim() || '');
  if (!rawServerUrl || !adminToken) {
    throw new AppError('请填写香港云端技能服务地址与管理员发布 Token（或配置 MING_SKILL_PUBLISH_URL / MING_SKILL_PUBLISH_TOKEN）', {
      status: 400,
      code: 'cloud_publish_config_missing',
    });
  }
  let targetUrl: URL;
  try {
    targetUrl = new URL(`/v1/admin/skills/${encodeURIComponent(skillKey)}`, rawServerUrl);
  } catch {
    throw new AppError('云端技能服务地址格式无效', { status: 400, code: 'cloud_publish_url_invalid' });
  }
  if (targetUrl.protocol !== 'https:' && !(targetUrl.protocol === 'http:' && targetUrl.hostname === '127.0.0.1')) {
    throw new AppError('云端发布地址必须使用 HTTPS 或本机 127.0.0.1 SSH 隧道', {
      status: 400,
      code: 'cloud_publish_url_insecure',
    });
  }

  let response: Response;
  try {
    response = await fetchImpl(targetUrl.href, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: detail.name,
        description: detail.description,
        badge: detail.badge,
        shellType: detail.shellType,
        files: detail.files,
      }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (cause: unknown) {
    throw new AppError(`无法连接云端技能服务：${cause instanceof Error ? cause.message : '网络错误'}`, {
      status: 502,
      code: 'cloud_publish_network_failed',
    });
  }

  const parsed = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  if (!response.ok) {
    const code = typeof parsed.error === 'string' ? parsed.error : 'cloud_publish_rejected';
    const message = typeof parsed.message === 'string'
      ? parsed.message
      : response.status === 401 || response.status === 403
        ? '管理员发布 Token 无效或无发布权限'
        : `云端服务拒绝发布（HTTP ${response.status}：${code}）`;
    throw new AppError(message, { status: response.status, code });
  }

  cloudCatalogCache = null;
  return {
    ok: true,
    id: String(parsed.id || skillKey),
    name: String(parsed.name || detail.name),
    shellType: detail.shellType,
    skillHash: String(parsed.skillHash || ''),
    promptChars: Number(parsed.promptChars || detail.totalPromptChars),
    updatedAt: String(parsed.updatedAt || new Date().toISOString()),
  };
}
