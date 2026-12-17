import type { ModelOption } from '../../../config/models'
import { parseImageModelCatalogConfig } from '../../../config/modelCatalogMeta'
import { resolveExecutableImageModelFromOptions, findModelOptionByIdentifier } from '../../../config/useModelOptions'

export type ImagePresetSettings = { aspect?: string; imageSize?: string; resolution?: string; quality?: string }
export type ImagePresetModel = { option: ModelOption; requestModelKey: string; nodeData: Record<string, unknown>; extras: Record<string, unknown> }
const text = (value: unknown): string => typeof value === 'string' ? value.trim() : ''
const record = (value: unknown): Record<string, unknown> => value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
const pixelRatio = (value: string): number | null => {
  const match = /^(\d+)x(\d+)$/u.exec(value)
  return match && Number(match[2]) > 0 ? Number(match[1]) / Number(match[2]) : null
}

/** Bind the user's chosen connection; never select a provider by a bare preset model name. */
export function resolveImagePresetModel(options: readonly ModelOption[], value: string, settings: ImagePresetSettings = {}, requirements: { mask?: boolean; panorama?: boolean } = {}): ImagePresetModel {
  const resolved = resolveExecutableImageModelFromOptions(options, { kind: 'image', value })
  const option = findModelOptionByIdentifier(options, resolved.value)
  if (!option) throw new Error('当前图片模型已不在目录中，请重新选择')
  const config = parseImageModelCatalogConfig(option.meta)
  const capabilities = record(record(option.meta).imageActionCapabilities)
  const label = option.label || resolved.value
  if (capabilities.supportsReferenceImages === false || config?.supportsReferenceImages === false || config?.supportsImageToImage === false
    || !(capabilities.supportsReferenceImages === true || config?.supportsReferenceImages === true || config?.supportsImageToImage === true)) {
    throw new Error(`模型“${label}”未声明参考图编辑能力，请选择支持参考图的图片连接`)
  }
  if (requirements.mask && capabilities.supportsMaskEdits !== true) {
    throw new Error(`模型“${label}”未声明蒙版编辑能力，无法执行人物选区调节；请在源节点选择支持蒙版的连接`)
  }
  let aspect = text(settings.aspect) || config?.defaultAspectRatio || ''
  let imageSize = text(settings.imageSize) || config?.defaultImageSize || ''
  const quality = text(settings.quality) || config?.defaultQuality || ''
  const resolution = text(settings.resolution)
  if (requirements.panorama) {
    const supportsRatio = config?.aspectRatioOptions.some(item => item.value === '2:1') === true
    const sizes = config?.imageSizeOptions.filter(item => pixelRatio(item.value) === 2) ?? []
    if (!supportsRatio && sizes.length === 0) {
      throw new Error(`模型“${label}”未声明2:1全景画幅或2:1像素尺寸，本次未提交；请选择或配置明确支持2:1的图片连接`)
    }
    aspect = '2:1'
    if (pixelRatio(imageSize) !== 2) imageSize = sizes.find(item => item.value === config?.defaultImageSize)?.value || (sizes.length === 1 ? sizes[0].value : '')
    if (!supportsRatio && !imageSize) throw new Error('此连接有多个2:1尺寸，请先在源节点明确选择所需尺寸')
  }
  const validate = (selected: string, allowed: readonly { value: string }[], label: string) => {
    if (selected && allowed.length > 0 && !allowed.some(item => item.value === selected)) throw new Error(`当前${label}“${selected}”不在模型“${option.label}”的规格中，请先调整源节点参数`)
  }
  if (!requirements.panorama) validate(aspect, config?.aspectRatioOptions ?? [], '画幅')
  validate(imageSize, config?.imageSizeOptions ?? [], '尺寸')
  validate(resolution, config?.resolutionOptions ?? [], '分辨率')
  validate(quality, config?.qualityOptions ?? [], '质量')
  if (resolution && !config?.resolutionOptions.length) throw new Error(`模型“${label}”未声明分辨率档位，请先清除源节点的分辨率设置`)
  if (quality && !config?.qualityOptions.length) throw new Error(`模型“${label}”未声明质量档位，请先清除源节点的质量设置`)
  const extras = { modelKey: resolved.requestModelKey, ...(aspect ? { aspectRatio: aspect } : {}), ...(imageSize ? { imageSize } : {}), ...(resolution ? { resolution } : {}), ...(quality ? { quality } : {}) }
  return { option, requestModelKey: resolved.requestModelKey, extras,
    nodeData: { kind: 'image', imageModel: resolved.value, imageModelVendor: resolved.vendor, imageModelSelectionSource: 'manual',
      ...(aspect ? { aspect } : {}), ...(imageSize ? { imageSize } : {}), ...(resolution ? { imageResolution: resolution } : {}), ...(quality ? { imageQuality: quality } : {}) } }
}
