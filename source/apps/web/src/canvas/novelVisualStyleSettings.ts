import { NovelVisualStyleSchema } from '../../../../packages/schemas/novel-authoring'
import type { ProjectImageSettings } from './projectImageSettingsStore'

/** A production node keeps its explicit style snapshot without changing other nodes. */
export function mergeNovelVisualStyleIntoProjectImageSettings(value: unknown, settings: ProjectImageSettings, promptContainsStyle = false): ProjectImageSettings {
  if (promptContainsStyle) return { ...settings, lockedStyle: null, styleImages: [] }
  if (value === undefined) return settings
  const selected = NovelVisualStyleSchema.parse(value)
  return { ...settings, lockedStyle: selected, styleImages: selected.referenceImageUrl ? [selected.referenceImageUrl] : [] }
}
