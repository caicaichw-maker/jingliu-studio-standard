import type { UserGenerationPrefsDto } from '../api/server'
import {
  constrainImageModelCatalogConfigByPricing,
  constrainVideoModelCatalogConfigByPricing,
  parseImageModelCatalogConfig,
  parseVideoModelCatalogConfig,
} from './modelCatalogMeta'
import type { ModelOption } from './models'
import {
  findModelOptionByIdentifier,
  getModelOptionRequestAlias,
} from './useModelOptions'
import { normalizeVideoResolution } from '../utils/videoBillingSpec'

export type CompleteImageGenerationPrefs = Required<
  Pick<UserGenerationPrefsDto, 'imageModel' | 'imageSize'>
> & Pick<UserGenerationPrefsDto, 'imageQuality' | 'imageAspect' | 'imageResolution' | 'imageCount'>

export type CompleteVideoGenerationPrefs = Required<
  Pick<UserGenerationPrefsDto, 'videoModel' | 'videoResolution' | 'videoAspect'>
> & Pick<UserGenerationPrefsDto, 'videoDuration' | 'videoCount' | 'videoGenerateAudio'>

function normalizeCompactValue(value: string | null | undefined): string {
  return typeof value === 'string' ? value.trim().replace(/\s+/g, '') : ''
}

function parseAspectOrientation(aspect: string): 'portrait' | 'landscape' | 'square' | null {
  const match = /^(\d+(?:\.\d+)?)\s*[:/]\s*(\d+(?:\.\d+)?)$/u.exec(aspect.trim())
  if (!match) return null
  const width = Number(match[1])
  const height = Number(match[2])
  if (!width || !height) return null
  if (height > width) return 'portrait'
  if (width > height) return 'landscape'
  return 'square'
}

/** 画幅只选了比例时，从模型支持的尺寸里挑同方向、比例最接近的一档。 */
export function pickImageSizeForAspect<T extends { value: string }>(
  options: readonly T[],
  aspect: string,
): T | null {
  const target = parseAspectOrientation(aspect)
  if (!target) return null
  const parts = aspect.split(/[:/]/u)
  const targetRatio = Number(parts[0]) / Number(parts[1])
  const scored = options
    .map((option) => {
      const match = /^(\d+)x(\d+)$/u.exec(option.value.trim())
      if (!match) return null
      const width = Number(match[1])
      const height = Number(match[2])
      const orientation = height > width ? 'portrait' : width > height ? 'landscape' : 'square'
      if (orientation !== target) return null
      return { option, distance: Math.abs(width / height - targetRatio) }
    })
    .filter((item): item is { option: T; distance: number } => item !== null)
    .sort((left, right) => left.distance - right.distance)
  return scored[0]?.option ?? null
}

export function resolveCompleteImageGenerationPrefs(input: Readonly<{
  options: readonly ModelOption[]
  imageModel: string
  imageSize: string
  imageQuality?: string
  imageAspect?: string
  imageCount?: number
  imageResolution?: string
}>): CompleteImageGenerationPrefs | null {
  const option = findModelOptionByIdentifier(input.options, input.imageModel)
  if (!option) return null
  const config = constrainImageModelCatalogConfigByPricing(
    parseImageModelCatalogConfig(option.meta),
    option.pricing,
  )
  if (!config) return null
  const supportedOptions = config.imageSizeOptions.length > 0
    ? config.imageSizeOptions
    : config.resolutionOptions
  const candidates = [input.imageSize, input.imageResolution]
    .map(normalizeCompactValue)
    .filter(Boolean)
  // 比例优先：节点上写着 3:4 / 16:9，但尺寸可能仍是目录默认的 1024x1024，
  // 按尺寸发就会全出方图。这里按比例挑同方向、比例最接近的尺寸。
  const aspectSize = input.imageAspect ? pickImageSizeForAspect(supportedOptions, input.imageAspect) : null
  const supported = aspectSize ?? supportedOptions.find((candidate) => candidates.includes(candidate.value))
  if (!supported) return null
  const imageModel = getModelOptionRequestAlias(input.options, option.value)
  if (!imageModel) return null
  const quality = config.qualityOptions.find((option) => option.value === input.imageQuality)
  if (config.qualityOptions.length > 0 && !quality) return null
  if (input.imageResolution && config.resolutionOptions.length > 0 && !config.resolutionOptions.some((o) => o.value === input.imageResolution)) return null
  if (input.imageAspect && config.aspectRatioOptions.length > 0 && !config.aspectRatioOptions.some((o) => o.value === input.imageAspect)) return null
  return {
    imageModel, imageSize: supported.value,
    ...(quality ? { imageQuality: quality.value } : {}),
    ...(input.imageAspect ? { imageAspect: input.imageAspect } : {}),
    ...(input.imageResolution ? { imageResolution: config.resolutionOptions.length ? input.imageResolution : supported.value } : {}),
    ...(input.imageCount ? { imageCount: input.imageCount } : {}),
  }
}

export function resolveCompleteVideoGenerationPrefs(input: Readonly<{
  options: readonly ModelOption[]
  videoModel: string
  videoResolution: string
  videoSize?: string
  videoAspect?: string
  videoDuration?: number
  videoCount?: number
  videoGenerateAudio?: boolean
}>): CompleteVideoGenerationPrefs | null {
  const option = findModelOptionByIdentifier(input.options, input.videoModel)
  if (!option) return null
  const config = constrainVideoModelCatalogConfigByPricing(
    parseVideoModelCatalogConfig(option.meta),
    option.pricing,
  )
  if (!config) return null
  const normalizedResolution = normalizeVideoResolution(input.videoResolution)
  const resolution = config.resolutionOptions.find(
    (candidate) => candidate.value === normalizedResolution,
  )
  const aspectCandidates = [input.videoSize, input.videoAspect]
    .map(normalizeCompactValue)
    .filter(Boolean)
  const aspect = config.sizeOptions.find((candidate) => {
    const declaredAspect = normalizeCompactValue(candidate.aspectRatio)
    return aspectCandidates.includes(candidate.value) || Boolean(
      declaredAspect && aspectCandidates.includes(declaredAspect),
    )
  })
  const videoModel = getModelOptionRequestAlias(input.options, option.value)
  if (!videoModel || !resolution || !aspect) return null
  if (input.videoDuration && config.durationOptions.length > 0 && !config.durationOptions.some((o) => Number(o.value) === input.videoDuration)) return null
  return {
    ...(input.videoDuration ? { videoDuration: input.videoDuration } : {}),
    ...(input.videoCount ? { videoCount: input.videoCount } : {}),
    ...(config.supportsNativeAudio && typeof input.videoGenerateAudio === 'boolean' ? { videoGenerateAudio: input.videoGenerateAudio } : {}),
    videoModel,
    videoResolution: resolution.value,
    videoAspect: aspect.value,
  }
}
