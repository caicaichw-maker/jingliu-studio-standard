import {
  MSX_COMMERCE_SKILL_KEY,
  MSX_SKILL_KEY,
  msxAspects,
  type MsxSettings,
} from '../../../../../packages/schemas/msx-storyboard'
import type { WorkbenchSkillCatalogItem } from '../studioSkillApi'

/** 两段式极速原子技能（内部流水线组件，不混入普通剧本下拉列表） */
export const ATOMIC_ASSETS_SKILL_KEY = 'mingstudio-screenplay-assets'
export const ATOMIC_SHOTS_DRAMA_SKILL_KEY = 'mingstudio-screenplay-shots-drama'
export const ATOMIC_SHOTS_COMMERCE_SKILL_KEY = 'mingstudio-screenplay-shots-commerce'
export const DEFAULT_SCREENPLAY_SKILL_KEY = 'mingstudio-plus-screenplay'

const INTERNAL_ATOMIC_SKILL_KEYS = new Set<string>([
  ATOMIC_ASSETS_SKILL_KEY,
  ATOMIC_SHOTS_DRAMA_SKILL_KEY,
  ATOMIC_SHOTS_COMMERCE_SKILL_KEY,
])

export function isInternalAtomicSkillKey(key: string): boolean {
  return INTERNAL_ATOMIC_SKILL_KEYS.has(key)
}

export type StoryboardPipelineDefinition = {
  /** 全局唯一流水线 ID */
  id: string
  /** 显示名称（同时驱动底部页签、右侧栏按钮、快捷菜单，零硬编码重复） */
  name: string
  /** 短标签 */
  shortName: string
  /** 徽章文案 */
  badge: string
  /** 徽章视觉语气 */
  badgeTone: 'lime' | 'accent' | 'cyan'
  /** 说明文案 */
  description: string
  /** 是否支持两段极速原子拆解（阶段A资产 → 阶段B分镜） */
  supportsAtomicPipeline: boolean
  /** 阶段 B 分镜原子技能 key（两段模式用） */
  atomicShotsSkillKey?: string
  /** 传统单次直出技能 key（兼容旧版或技能工坊自定义技能） */
  singleShotSkillKey: string
  /** 是否为技能工坊自定义扩展技能 */
  isCustom?: boolean
}

export const VISUAL_MEDIUMS: Array<{
  value: MsxSettings['medium']
  label: string
  shortLabel: string
  prompt: string
}> = [
  {
    value: 'live-action',
    label: '写实（真人电影质感）',
    shortLabel: '写实真人',
    prompt: '真人电影质感，自然光源、真实皮肤与织物，有依据的景深及动作惯性。',
  },
  {
    value: 'cg',
    label: 'CG（三维动画）',
    shortLabel: 'CG 三维',
    prompt: '三维动画，清楚的体积与材质、自然的全局照明、可读的空间纵深和有重量的运动。',
  },
  {
    value: '2d',
    label: '二维动画',
    shortLabel: '二维动画',
    prompt: '二维动画，轮廓、色块、光影形状与逐帧运动清楚，场景与人物绘制统一。',
  },
  {
    value: 'cel',
    label: '三渲二',
    shortLabel: '三渲二',
    prompt: '三维构型与透视，配合二维线条、分层色块和统一的卡通光影。',
  },
]

export const ASPECT_DESCRIPTIONS: Record<(typeof msxAspects)[number], string> = {
  '9:16': '竖屏短剧 / 抖音',
  '16:9': '横屏电影 / B站',
  '1:1': '方形 / 社媒',
  '4:3': '复古 / 经典画幅',
  '3:4': '竖版海报 / 小红书',
  '3:2': '相机标准横幅',
  '2:3': '竖版摄影',
}

/**
 * 统一分镜流水线注册表（单一真相源）：
 * 顶部模式、剧本底部快捷入口、右侧主按钮全部从这里自动生成，彻底杜绝“加了这边忘那边”。
 */
export function buildStoryboardPipelines(
  catalog: readonly WorkbenchSkillCatalogItem[],
): StoryboardPipelineDefinition[] {
  const builtins: StoryboardPipelineDefinition[] = [
    {
      id: 'drama',
      name: '漫剧分镜 · 开源基础版',
      shortName: '漫剧基础版',
      badge: '开源免费',
      badgeTone: 'lime',
      description: '粘贴剧本，一键拆出角色/场景/道具资产与标准分镜 JSON v2 直接导入',
      supportsAtomicPipeline: false,
      singleShotSkillKey: MSX_SKILL_KEY,
    },
    {
      id: 'commerce',
      name: '带货分镜 · 开源基础版',
      shortName: '带货基础版',
      badge: '开源免费',
      badgeTone: 'accent',
      description: '粘贴带货口播或卖点，一键拆出开场/痛点/产品展示分镜 JSON v2 导入',
      supportsAtomicPipeline: false,
      singleShotSkillKey: MSX_COMMERCE_SKILL_KEY,
    },
  ]

  const customs: StoryboardPipelineDefinition[] = catalog
    .filter((item) => item.shellType === 'msx-storyboard' && !item.builtin)
    .map((item) => ({
      id: `custom:${item.key}`,
      name: item.name,
      shortName: item.name,
      badge: item.badge || '自定义',
      badgeTone: 'cyan' as const,
      description: item.description || '技能工坊自定义分镜技能',
      supportsAtomicPipeline: false,
      singleShotSkillKey: item.key,
      isCustom: true,
    }))

  return [...builtins, ...customs]
}

/** 过滤出真正供用户选择的「小说转剧本」技能（排除内部两段式原子技能） */
export function filterUserScreenplaySkills(
  catalog: readonly WorkbenchSkillCatalogItem[],
): WorkbenchSkillCatalogItem[] {
  const list = catalog.filter(
    (item) => item.shellType === 'screenplay' && !isInternalAtomicSkillKey(item.key),
  )
  if (list.length > 0) return list
  return [
    {
      id: 'builtin_mingstudio_plus_screenplay',
      key: DEFAULT_SCREENPLAY_SKILL_KEY,
      name: '小说转剧本 · 开源基础版',
      description: '粘贴小说正文，整理为结构清晰、可直接拆镜的标准中文剧本',
      badge: '开源免费',
      shellType: 'screenplay',
      builtin: true,
      source: 'builtin',
      updatedAt: null,
    },
  ]
}
