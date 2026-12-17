import type { UserGenerationPrefsDto } from '../../../api/server'
import { resolveCompleteVideoGenerationPrefs } from '../../../config/generationPrefsSelection'
import { parseVideoModelCatalogConfig, constrainVideoModelCatalogConfigByPricing } from '../../../config/modelCatalogMeta'
import { findModelOptionByIdentifier, getModelOptionRequestAlias } from '../../../config/useModelOptions'

/** A platform-managed resolution is not a missing user choice (e.g. Doubao canvas). */
export function resolveProjectVideoDefaults(input: Parameters<typeof resolveCompleteVideoGenerationPrefs>[0]): UserGenerationPrefsDto | null {
  const option = findModelOptionByIdentifier(input.options,input.videoModel)
  if (!option) return null
  const config = constrainVideoModelCatalogConfigByPricing(parseVideoModelCatalogConfig(option.meta),option.pricing)
  if (!config) return null
  if (config.resolutionOptions.length) return resolveCompleteVideoGenerationPrefs({...input,videoDuration:undefined})
  const aspect = config.sizeOptions.find(item => [input.videoSize,input.videoAspect].includes(item.value) || !!item.aspectRatio && [input.videoSize,input.videoAspect].includes(item.aspectRatio))
  const model = getModelOptionRequestAlias(input.options,option.value)
  return model && aspect ? {videoModel:model,videoAspect:aspect.value} : null
}

export type ProjectGenerationDefault = { sourceNodeId: string; patch: Record<string, unknown> }
export type ProjectGenerationDefaults = Partial<Record<'image'|'video', ProjectGenerationDefault>>
export const projectDefaultsKey = (owner: string, project: string) => `mingstudio:project-generation:${encodeURIComponent(owner)}:${encodeURIComponent(project)}`
export function generationDefaultPatch(kind: 'image'|'video', prefs: UserGenerationPrefsDto): Record<string, unknown> {
  const pairs = kind === 'image'
    ? [['imageModel', prefs.imageModel], ['modelAlias', prefs.imageModel], ['imageSize', prefs.imageSize], ['imageResolution', prefs.imageResolution], ['imageQuality', prefs.imageQuality], ['aspect', prefs.imageAspect]]
    : [['videoModel', prefs.videoModel], ['modelAlias', prefs.videoModel], ['videoResolution', prefs.videoResolution], ['videoSize', prefs.videoAspect], ['aspect', prefs.videoAspect]]
  return Object.fromEntries(pairs.filter((entry): entry is [string, string] => typeof entry[1] === 'string' && !!entry[1]))
}
export function canInheritProjectDefaults(data: Record<string, unknown>): boolean {
  return data.productionSettingsDeferred === true && data.productionSettingsManual !== true && data.readOnly !== true
    && !['running','queued','success'].includes(String(data.status))
    && ![data.taskId,data.imageTaskId,data.videoTaskId,data.imageUrl,data.videoUrl].some(Boolean)
    && ![data.imageResults,data.videoResults].some(value => Array.isArray(value) && value.length > 0)
}
export function projectDefaultNodePatch(data: Record<string, unknown>, defaults: ProjectGenerationDefaults): Record<string,unknown> | null {
  if (!canInheritProjectDefaults(data)) return null
  const kind = data.kind === 'video' ? 'video' : data.kind === 'image' || data.kind === 'imageEdit' ? 'image' : null
  const entry = kind ? defaults[kind] : null
  if (!entry) return null
  const signature = JSON.stringify(entry.patch)
  if (data.generationPreferenceSignature === signature) return null
  return { ...(kind === 'video' && !('videoResolution' in entry.patch) ? {videoResolution:undefined} : {}), ...entry.patch, generationPreferenceSignature: signature, imageModelSelectionSource:'project', modelKey:undefined, specKey:'', billingSpecKey:'', videoSpecKey:'' }
}
