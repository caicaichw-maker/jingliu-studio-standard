import { DOUBAO_VIDEO_MODEL, DOUBAO_CANVAS_VIDEO_MODEL, DOUBAO_VIDEO_MODEL_NAME, DOUBAO_RATIOS, DOUBAO_DURATIONS } from '../../../../../packages/schemas/doubao-desktop-channel'
export { DOUBAO_VIDEO_MODEL, DOUBAO_CANVAS_VIDEO_MODEL, DOUBAO_VIDEO_MODEL_NAME, DOUBAO_RATIOS, DOUBAO_DURATIONS }
export const isDoubaoDesktopModel=(value:unknown):boolean=>value===DOUBAO_VIDEO_MODEL||value===DOUBAO_CANVAS_VIDEO_MODEL
import type { ModelOption } from '../../config/models'

// A local desktop channel, deliberately distinct from a user's paid API model.
export const DOUBAO_GENERATE_NODE_EVENT = 'mingstudio:doubao-generate-node'
export const DOUBAO_CANCEL_NODE_EVENT = 'mingstudio:doubao-cancel-node'

export const doubaoVideoModelOption: ModelOption = {
  value: DOUBAO_VIDEO_MODEL,
  modelKey: DOUBAO_VIDEO_MODEL,
  label: '豆包 · Seedance 2.0 Fast',
  vendor: 'doubao-desktop',
  meta: {
    videoOptions: {
      defaultDurationSeconds: 15, defaultSize: '16:9',
      durationOptions: DOUBAO_DURATIONS,
      defaultResolution: 'auto',
      resolutionOptions: [{ value: 'auto', label: '跟随平台' }, { value: '720p', label: '720P（高清提示）' }],
      sizeOptions: DOUBAO_RATIOS.map(value => ({ value, label: value, aspectRatio: value })),
      controls: [
        { key: 'duration', label: '时长', binding: 'durationSeconds', optionSource: 'durationOptions' },
        { key: 'ratio', label: '画幅', binding: 'size', optionSource: 'sizeOptions' },
        { key: 'resolution', label: '分辨率', binding: 'resolution', optionSource: 'resolutionOptions' },
      ],
      maxReferenceImages: 10, supportsReferenceImages: true,
      supportsReferenceVideos: false, supportsReferenceAudios: false,
    },
  },
}

export const doubaoCanvasVideoModelOption:ModelOption={...doubaoVideoModelOption,value:DOUBAO_CANVAS_VIDEO_MODEL,modelKey:DOUBAO_CANVAS_VIDEO_MODEL,label:'豆包 · Seedance 2.0 Fast',vendor:'doubao-canvas-desktop'}
export function withDoubaoVideoModel(options: readonly ModelOption[]): ModelOption[] {
  return [...options.filter(option => !isDoubaoDesktopModel(option.value)), doubaoCanvasVideoModelOption]
}

export function requestDoubaoVideoGeneration(nodeId: string): void {
  window.dispatchEvent(new CustomEvent<string>(DOUBAO_GENERATE_NODE_EVENT, { detail: nodeId }))
}

export function requestDoubaoVideoCancellation(nodeId: string): void {
  window.dispatchEvent(new CustomEvent<string>(DOUBAO_CANCEL_NODE_EVENT, { detail: nodeId }))
}
