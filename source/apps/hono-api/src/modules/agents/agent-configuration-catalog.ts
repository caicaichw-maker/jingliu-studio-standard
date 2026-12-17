import { isSkillPickerVisible } from '../../../../../packages/schemas/skill-picker-policy';
import { MSX_COMMERCE_SKILL_ID, MSX_COMMERCE_SKILL_KEY, MSX_COMMERCE_SKILL_NAME, MSX_SKILL_ID, MSX_SKILL_KEY, MSX_SKILL_NAME } from '../../../../../packages/schemas/msx-storyboard';

// Stable publication identities of retired bundled demos; never inferred from titles.
export const retiredWorkflowSourceIds = new Set([
  '00000000-0000-4000-8000-000000000102',
  '00000000-0000-4000-8000-000000000112',
  '00000000-0000-4000-8000-000000000142',
]);
export const retiredWorkflowProjectIds = new Set([
  '00000000-0000-4000-8000-000000000101',
  '00000000-0000-4000-8000-000000000111',
  '00000000-0000-4000-8000-000000000141',
]);
const currentProjectCapabilities = new Set(['project_discovery', 'project_persistence', 'material_read', 'material_persistence', 'canvas_core', 'canvas_extended', 'media_analysis']);
export const projectCapabilityPresentation: Record<string, { name: string; description: string }> = {
  project_discovery: { name: '项目与制作集', description: '读取当前项目、制作集与已保存的创作资料。' },
  project_persistence: { name: '项目设定', description: '保存项目共享设定与制作集信息。' },
  material_read: { name: '资产与风格参考', description: '读取人物、场景、道具、资产版本和风格参考。' },
  material_persistence: { name: '资产管理', description: '整理项目资产，保存资产版本和视觉设定。' },
  canvas_core: { name: '画布编辑', description: '读取或编辑文本节点，调整画布节点与连线。' },
  canvas_extended: { name: '分镜与资产编排', description: '引用已有资产、标记镜头并核对生成结果。' },
  media_analysis: { name: '图片与视频理解', description: '按明确要求调用理解模型读取参考图片或视频，会产生模型用量。' },
};
export const isProjectCapabilityVisible = (key: string): boolean => currentProjectCapabilities.has(key);
export { isSkillPickerVisible };

export const currentCreativeSkills = [
  { key: 'mingstudio-plus-screenplay', id: 'builtin_mingstudio_plus_screenplay', name: 'plus.小说转剧本', description: '把小说改编为可修改的剧本，强化原文因果、内心声与动作衔接。', sortOrder: -160 },
  { key: MSX_SKILL_KEY, id: MSX_SKILL_ID, name: MSX_SKILL_NAME, description: '先确认画风、画幅和分段条件，再规划资产与分镜。可先看时间总览，或直接输出制作 JSON。', sortOrder: -120 },
  { key: MSX_COMMERCE_SKILL_KEY, id: MSX_COMMERCE_SKILL_ID, name: MSX_COMMERCE_SKILL_NAME, description: '沿用 MSX 开拍设置与制作流程，逐句给对白和必要反应排时间。', sortOrder: -110 },
  { key: 'mingstudio-replica-breakdown', id: 'builtin_mingstudio_replica_breakdown', name: '复刻.原片拆解', description: '第一部分：读取明确附上的真实原片、音轨与替换资料，一次输出可修改拆解。确认后复制到独立复刻分镜对话。', sortOrder: -100 },
  { key: 'mingstudio-replica-creation', id: 'builtin_mingstudio_replica_creation', name: '复刻.拆解转资产与分镜', description: '第二部分：按原片时间和节奏替换文案，生成制作JSON v2；每段最多15秒，余量按实际秒数，导入后手动生成。', sortOrder: -90 },
] as const;
export type CreativeSkillSummary = { id: string; key: string; name: string; description: string | null; logo_url: string | null; category: string };
export function currentSkillSummaries(rows: CreativeSkillSummary[]): CreativeSkillSummary[] {
  const custom = rows.filter(row => isSkillPickerVisible(row.key) && !currentCreativeSkills.some(entry => entry.key === row.key));
  const builtins = currentCreativeSkills.map(({ key, id, name, description }) => ({
    key,
    id: rows.find(row => row.key === key)?.id ?? id,
    name,
    description,
    category: '制作技能',
    logo_url: null,
  }));
  return [...custom, ...builtins];
}
