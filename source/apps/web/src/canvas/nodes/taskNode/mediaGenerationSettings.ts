import type {
  GenerationSettingOption,
  GenerationSettingSection,
  GenerationSettingsPopoverProps,
} from './components/GenerationSettingsPopover'
import type { ImageAdvancedSetting } from './components/ImageAdvancedSettings'

export type MediaGenerationControlBinding =
  | 'durationSeconds'
  | 'resolution'
  | 'size'
  | 'orientation'
  | 'aspectRatio'
  | 'imageSize'
  | 'quality'
  | 'videoReferType'

export type MediaGenerationMappedControl = {
  key: string
  binding: MediaGenerationControlBinding
  title: string
  summary: string
  options: ReadonlyArray<GenerationSettingOption>
  onChange: (value: string) => void
}

type BuildMediaGenerationSettingsInput = {
  preference?: GenerationSettingsPopoverProps['preference']
  advanced?: ImageAdvancedSetting | null
  imageQuantityUnit?: '张' | '组'
  kind: 'image' | 'video'
  aspect: string
  videoSize: string
  orientation: string
  effectiveVideoResolution: string
  imageResolution: string
  imageSize: string
  imageQuality?: string
  videoReferType: string
  mappedControls: ReadonlyArray<MediaGenerationMappedControl>
  fallbackAspectOptions: ReadonlyArray<GenerationSettingOption>
  onFallbackAspectChange: (value: string) => void
  duration: {
    value: number
    options: ReadonlyArray<{ value: string; label: string }>
    onChange: (value: number) => void
  } | null
  audio?: {
    value: boolean
    onChange: (value: boolean) => void
  } | null
  summaryAspect: string
  summaryResolution: string
  summaryDuration: string
  quantity: number
  onQuantityChange: (value: number) => void
}

function resolveControlValue(
  control: MediaGenerationMappedControl,
  input: BuildMediaGenerationSettingsInput,
): string {
  if (control.binding === 'size') return input.videoSize || input.aspect
  if (control.binding === 'orientation') return input.orientation
  if (control.binding === 'resolution') {
    return input.kind === 'video' ? input.effectiveVideoResolution : input.imageResolution
  }
  if (control.binding === 'aspectRatio') return input.aspect
  if (control.binding === 'imageSize') return input.imageSize
  if (control.binding === 'quality') return input.imageQuality || ''
  if (control.binding === 'videoReferType') return input.videoReferType
  return ''
}

function buildSections(input: BuildMediaGenerationSettingsInput): GenerationSettingSection[] {
  const sections = input.mappedControls
    .filter((control) => control.binding !== 'durationSeconds')
    .map((control): GenerationSettingSection => ({
      key: control.key,
      label: control.binding === 'size' || control.binding === 'aspectRatio' ? '比例'
        : control.binding === 'resolution' ? '分辨率' : control.title,
      value: resolveControlValue(control, input),
      options: control.options,
      layout: control.binding === 'size' || control.binding === 'aspectRatio' ? 'aspect' : 'segmented',
      onChange: control.onChange,
    }))

  if (!sections.some((section) => section.layout === 'aspect') && input.fallbackAspectOptions.length > 0) {
    sections.unshift({
      key: `${input.kind}_aspect_fallback`,
      label: '比例',
      value: input.kind === 'video' ? input.videoSize || input.aspect : input.aspect,
      options: input.fallbackAspectOptions,
      layout: 'aspect',
      onChange: input.onFallbackAspectChange,
    })
  }

  return sections
}

function buildSummary(
  input: BuildMediaGenerationSettingsInput,
  sections: ReadonlyArray<GenerationSettingSection>,
): string {
  const parts = input.kind === 'video'
    ? [
        input.summaryAspect,
        input.mappedControls.some((control) => control.binding === 'resolution' && control.options.length > 0)
          && input.effectiveVideoResolution ? input.summaryResolution : '',
        input.summaryDuration,
      ]
    : [
        input.summaryAspect,
        ...sections
          .filter((section) => section.layout !== 'aspect')
          .map((section) => section.options.find((option) => option.value === section.value)?.label || section.value),
        `${input.quantity}${input.imageQuantityUnit ?? '张'}`,
      ]
  return Array.from(new Set(parts.map((part) => part.trim()).filter(Boolean))).join(' · ')
}

export function buildMediaGenerationSettings(
  input: BuildMediaGenerationSettingsInput,
): GenerationSettingsPopoverProps {
  const sections = buildSections(input)
  return {
    kind: input.kind,
    preference: input.kind === 'image' || input.preference?.label === '设为项目默认' ? input.preference : undefined,
    summary: buildSummary(input, sections),
    // Video catalogs may expose pixel-backed sizes (for example 1280x720)
    // while the node's aspect field is still carrying a previous ratio. Use
    // the selected size for the trigger icon so the preview always matches
    // the option shown in the popover.
    aspectValue: input.kind === 'video' ? input.videoSize || input.aspect : input.aspect,
    sections,
    resolutionNotice: input.kind === 'video' && !input.mappedControls.some((control) => control.binding === 'resolution' && control.options.length > 0)
      ? '由平台决定，当前通道不支持选择' : undefined,
    advanced: input.kind === 'image' ? input.advanced : null,
    duration: input.kind === 'video' ? input.duration : null,
    audio: input.kind === 'video' ? input.audio ?? null : null,
    quantity: input.kind === 'image' ? {
      value: input.quantity,
      options: Array.from(new Set([1, 2, 4, input.quantity])).sort((left, right) => left - right),
      unit: input.imageQuantityUnit ?? '张',
      onChange: input.onQuantityChange,
    } : null,
  }
}
