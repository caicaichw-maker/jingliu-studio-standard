import React from 'react'
import { z } from 'zod'
import { NovelTargetSchema, NovelVisualStyleSchema, type NovelTarget, type NovelVisualStyle } from '../../../../../packages/schemas/novel-authoring'
import { NovelTargetFields } from './NovelTargetFields'
import { NovelVisualStylePicker } from './NovelVisualStylePicker'

export const AutomaticNovelConfigurationSchema = z.object({ target: NovelTargetSchema, visualStyle: NovelVisualStyleSchema }).strict()
/** Surface the actual invalid field instead of claiming all selections are missing. */
export function parseAutomaticNovelConfiguration(input: unknown): z.infer<typeof AutomaticNovelConfigurationSchema> {
  const result = AutomaticNovelConfigurationSchema.safeParse(input)
  if (result.success) return result.data
  const issue = result.error.issues[0]
  if (issue.code === 'custom') throw new Error(issue.message)
  const labels: Record<string,string> = { target:'视频参数', 'target.model':'视频模型', 'target.label':'视频模型名称', 'target.aspect':'视频比例', 'target.maxDuration':'单段时长', 'target.resolution':'视频分辨率', visualStyle:'制作画风', 'visualStyle.styleId':'制作画风', 'visualStyle.styleName':'制作画风名称', 'visualStyle.stylePrompt':'风格说明', 'visualStyle.referenceImageUrl':'风格参考图地址' }
  const label = labels[issue.path.join('.')] ?? '制作配置'
  if (issue.code === 'unrecognized_keys') throw new Error(`${label}包含不支持的字段：${issue.keys.join('、')}。请重新选择。`)
  if (issue.code === 'too_big') throw new Error(`${label}超过允许上限（${issue.maximum}），请缩短后再发送。`)
  if (issue.code === 'invalid_type' || issue.code === 'too_small') throw new Error(`请先选择或填写有效的${label}。`)
  throw new Error(`${label}格式不正确，请重新选择或修改。`)
}
export type AutomaticNovelConfigurationDraft = { target: NovelTarget | null; visualStyle: NovelVisualStyle | null }
export function AutomaticNovelConfigurationFields({ value, disabled, onChange }: { value: AutomaticNovelConfigurationDraft; disabled: boolean; onChange: (value: AutomaticNovelConfigurationDraft) => void }): JSX.Element {
  return <div className="ming-guide-auto-configuration">
    <NovelTargetFields value={value.target} onChange={target => onChange({ ...value, target })}/>
    <NovelVisualStylePicker value={value.visualStyle} onChange={visualStyle => onChange({ ...value, visualStyle })} disabled={disabled}/>
  </div>
}
