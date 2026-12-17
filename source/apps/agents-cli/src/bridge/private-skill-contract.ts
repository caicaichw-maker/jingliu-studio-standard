import type { ContextRead } from './single-call-context.js';

const projectRead: ContextRead = { name: 'tapcanvas_production_context_get', args: {} };
const mediaRead: ContextRead = {
  name: 'tapcanvas_media_evidence_get',
  args: { audioTransport: 'speech-16k-mono' },
  input: 'assetInputs',
  media: true,
  timeoutMs: 150000,
};

export type PrivateSkillSpec = {
  format: 'text' | 'json';
  context: 'none' | 'project' | 'media';
  reads: ContextRead[];
  validateOutput?: false;
};

const studioStage: PrivateSkillSpec = { format: 'json', context: 'none', reads: [], validateOutput: false };

export const privateSkills = new Map<string, PrivateSkillSpec>([
  ['mingstudio-pro-screenplay', { format: 'text', context: 'none', reads: [] }],
  ['mingstudio-pro-creation', { format: 'json', context: 'project', reads: [projectRead] }],
  ['mingstudio-plus-screenplay', { format: 'text', context: 'none', reads: [] }],
  ['mingstudio-msx-creation', { format: 'json', context: 'project', reads: [projectRead] }],
  ['mingstudio-msx-commerce', { format: 'json', context: 'project', reads: [projectRead] }],
  ['mingstudio-replica-breakdown', { format: 'text', context: 'media', reads: [mediaRead] }],
  ['mingstudio-replica-creation', { format: 'json', context: 'project', reads: [projectRead] }],
  ['mingstudio-screenplay-assets', studioStage],
  ['mingstudio-screenplay-shots-drama', studioStage],
  ['mingstudio-screenplay-shots-commerce', studioStage],
]);

export const privateProStages = new Set([
  'mingstudio-novel-to-screenplay', 'mingstudio-screenplay-to-assets', 'mingstudio-screenplay-to-storyboard',
]);

export const DYNAMIC_MSX_SKILL_RE = /^mingstudio-msx-[a-z0-9][a-z0-9-]{1,48}$/;
export const DYNAMIC_SCREENPLAY_SKILL_RE = /^mingstudio-screenplay-[a-z0-9][a-z0-9-]{1,48}$/;

export function isDynamicPrivateSkillKey(skillKey: string): boolean {
  if (privateSkills.has(skillKey) || privateProStages.has(skillKey)) return false;
  return DYNAMIC_MSX_SKILL_RE.test(skillKey) || DYNAMIC_SCREENPLAY_SKILL_RE.test(skillKey);
}

/** 固定协议壳解析：支持内置核心技能，以及云端热发布的 mingstudio-msx-* / mingstudio-screenplay-* 技能。 */
export function resolvePrivateSkill(skillKey: string): PrivateSkillSpec | undefined {
  const builtin = privateSkills.get(skillKey);
  if (builtin) return builtin;
  if (privateProStages.has(skillKey)) return undefined;
  if (DYNAMIC_MSX_SKILL_RE.test(skillKey)) {
    return { format: 'json', context: 'project', reads: [projectRead] };
  }
  if (DYNAMIC_SCREENPLAY_SKILL_RE.test(skillKey)) {
    return { format: 'text', context: 'none', reads: [] };
  }
  return undefined;
}

export function isPrivateSkillKey(skillKey: string): boolean {
  return resolvePrivateSkill(skillKey) !== undefined;
}
