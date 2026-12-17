import { z } from 'zod/v4'
import { parseCreationDocument } from './creation-document'
import { ProductionStyleSchema, readProductionJSON } from './production-document'
import type { CreativeGuideScope } from './creative-guide'

export const MSX_SKILL_KEY = 'mingstudio-msx-creation'
export const MSX_SKILL_ID = 'builtin_mingstudio_msx_creation'
export const MSX_SKILL_NAME = '剧本转分镜 漫剧版'
export const MSX_COMMERCE_SKILL_KEY = 'mingstudio-msx-commerce'
export const MSX_COMMERCE_SKILL_ID = 'builtin_mingstudio_msx_commerce'
export const MSX_COMMERCE_SKILL_NAME = '剧本转分镜 带货版'
export const MSX_SKILL_IDS: readonly string[] = [MSX_SKILL_ID, MSX_COMMERCE_SKILL_ID]
export const MSX_DYNAMIC_KEY_RE = /^mingstudio-msx-[a-z0-9][a-z0-9-]{1,48}$/
export const SCREENPLAY_DYNAMIC_KEY_RE = /^mingstudio-screenplay-[a-z0-9][a-z0-9-]{1,48}$/

export const isMsxSkillKey = (key: string | null | undefined) =>
  typeof key === 'string' && (key === MSX_SKILL_KEY || key === MSX_COMMERCE_SKILL_KEY || MSX_DYNAMIC_KEY_RE.test(key))

export const msxSkillIdFromKey = (key: string) => `builtin_${key.replace(/-/g, '_')}`

export const isMsxSkill = (skill?: { id: string; key?: string; source: string } | null): skill is { id: string; key?: string; source: 'system' } =>
  skill?.source === 'system'
  && (MSX_SKILL_IDS.includes(skill.id) || (typeof skill.key === 'string' && isMsxSkillKey(skill.key)) || /^builtin_mingstudio_msx_[a-z0-9_]+$/.test(skill.id))
export const msxAspects = ['16:9', '9:16', '1:1', '4:3', '3:4', '3:2', '2:3'] as const

export function formatMsxAssetImagePrompt(prompt: string, aspect: typeof msxAspects[number]): string {
  const ratioLine = /^[ \t]*图片比例[：:][ \t]*\d+[ \t]*[：:][ \t]*\d+[ \t]*(?:\r?\n|$)/gm
  return `图片比例：${aspect}\n${prompt.replace(ratioLine, '').trimStart()}`
}

const seconds = z.number().positive().max(18000)
const boundedText = (limit: number) => z.string().trim().min(1).max(limit)
const scopeSchema = z.object({
  projectId: boundedText(160), flowId: boundedText(160), chapterId: boundedText(160).optional(),
}).strict()

const timingSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('natural') }).strict(),
  z.object({ mode: z.literal('fixed'), seconds }).strict(),
  z.object({ mode: z.literal('range'), min: seconds, max: seconds }).strict(),
]).refine(value => value.mode !== 'range' || value.min <= value.max, '总时长范围起点须小于或等于终点')

export const msxSettingsSchema = z.object({
  language: boundedText(80),
  timing: timingSchema,
  pace: z.enum(['compact', 'standard', 'relaxed']),
  medium: z.enum(['live-action', 'cg', '2d', 'cel']),
  style: ProductionStyleSchema.refine(style => Boolean(style.stylePrompt.trim()), '请提供本次画风'),
  aspect: z.enum(msxAspects),
  segmentLimit: z.number().int().min(1).max(120).nullable(),
  promptFormat: z.enum(['general', 'seedance-2.0', 'seedance-2.5']),
}).strict()

export type MsxSettings = z.infer<typeof msxSettingsSchema>

export const msxPreviewSchema = z.object({
  format: z.literal('mingstudio-msx-preview'),
  version: z.literal(1),
  title: boundedText(200),
  rows: z.array(z.object({
    segment: z.number().int().min(1).max(150),
    shot: z.number().int().min(1).max(1000),
    startMs: z.number().int().min(0).max(18000000),
    endMs: z.number().int().min(1).max(18000000),
    focus: boundedText(8000),
  }).strict()).min(1).max(1000),
}).strict()
export type MsxPreview = z.infer<typeof msxPreviewSchema>

const requestBase = z.object({
  format: z.literal('mingstudio-msx-request'),
  scope: scopeSchema,
  settings: msxSettingsSchema,
  scriptText: boundedText(100000),
})
const requestSchema = z.discriminatedUnion('step', [
  requestBase.extend({ step: z.literal('preview') }).strict(),
  requestBase.extend({ step: z.literal('creation'), approvedPreview: msxPreviewSchema.optional(), previewTurnId: boundedText(160).optional() }).strict(),
])
export type MsxRequest = z.infer<typeof requestSchema>

export function sameMsxScope(left: CreativeGuideScope, right: CreativeGuideScope | null): boolean {
  return Boolean(right && left.projectId === right.projectId && left.flowId === right.flowId && left.chapterId === right.chapterId)
}

function checkTotal(total: number, settings: MsxSettings): void {
  if (settings.timing.mode === 'fixed' && Math.abs(total - settings.timing.seconds) > 0.001) {
    throw new Error(`全片时长为 ${total} 秒，与确认的 ${settings.timing.seconds} 秒不符`)
  }
  if (settings.timing.mode === 'range' && (total < settings.timing.min - 0.001 || total > settings.timing.max + 0.001)) {
    throw new Error(`全片时长为 ${total} 秒，超出确认范围`)
  }
}

export function checkMsxSegmentLengths(lengths: readonly number[], settings: MsxSettings): void {
  const limit = settings.segmentLimit ?? 120
  if (settings.segmentLimit === null && lengths.length !== 1) throw new Error('本次确认不分段，结果必须只有一个生成段')
  for (const [index, length] of lengths.entries()) {
    if (length <= 0) throw new Error(`第 ${index + 1} 段时长须大于 0 秒`)
    if (length > limit) throw new Error(`第 ${index + 1} 段超过 ${limit} 秒上限`)
    if (settings.promptFormat === 'seedance-2.5' && !Number.isInteger(length)) throw new Error(`第 ${index + 1} 段须采用整数秒`)
  }
  checkTotal(Math.round(lengths.reduce((sum, value) => sum + value, 0) * 1000) / 1000, settings)
}

export function msxPreviewSegmentLengths(preview: MsxPreview): number[] {
  let segment = 0, shot = 0, endMs = 0, startMs = 0
  const lengths: number[] = []
  for (const row of preview.rows) {
    if (row.startMs !== endMs || row.endMs <= row.startMs) throw new Error('分镜预览时间不连续或镜长无效')
    if (row.segment === segment + 1) {
      if (segment) lengths.push((endMs - startMs) / 1000)
      segment = row.segment
      startMs = row.startMs
      shot = 0
    }
    if (row.segment !== segment || row.shot !== shot + 1) throw new Error('分镜预览段号或镜号不连续')
    endMs = row.endMs
    shot = row.shot
  }
  lengths.push((endMs - startMs) / 1000)
  return lengths
}

export function parseMsxRequest(raw: string): MsxRequest {
  const value = requestSchema.safeParse(JSON.parse(raw))
  if (!value.success) throw new Error(value.error.issues[0]?.message || 'MSX 开拍参数无效')
  if (value.data.step === 'creation') {
    const { approvedPreview, previewTurnId, settings } = value.data
    if (Boolean(approvedPreview) !== Boolean(previewTurnId)) throw new Error('需要同时提供已确认预览和它的回合编号')
    if (approvedPreview) checkMsxSegmentLengths(msxPreviewSegmentLengths(approvedPreview), settings)
  }
  return value.data
}

export function parseMsxPreview(raw: string, settings: MsxSettings): MsxPreview {
  const preview = msxPreviewSchema.parse(readProductionJSON(raw).value)
  checkMsxSegmentLengths(msxPreviewSegmentLengths(preview), settings)
  return preview
}

export function parseMsxCreation(raw: string, request: Extract<MsxRequest, { step: 'creation' }>) {
  const document = parseCreationDocument(raw)
  if (document.origin !== 'script' || document.scriptText !== request.scriptText) {
    throw new Error('制作 JSON 的来源或原剧本与本次确认稿不一致')
  }
  const lengths = document.shots.map(shot => shot.duration)
  checkMsxSegmentLengths(lengths, request.settings)
  if (request.approvedPreview) {
    const approved = msxPreviewSegmentLengths(request.approvedPreview)
    if (approved.length !== lengths.length || approved.some((length, i) => Math.abs(length - lengths[i]) > 0.00001)) {
      throw new Error('生成段时长与已确认的分镜预览不一致')
    }
  }
  return document
}
