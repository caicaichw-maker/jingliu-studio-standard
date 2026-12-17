/** Shared identity and advertised desktop controls; not a generation API route. */
export const DOUBAO_VIDEO_MODEL = 'mingstudio:doubao-seedance-2.0-fast'
export const DOUBAO_CANVAS_VIDEO_MODEL = 'mingstudio:doubao-canvas-seedance-2.0-fast'
export const DOUBAO_VIDEO_MODEL_NAME = 'Seedance 2.0 Fast'
export const DOUBAO_RATIOS = ['16:9', '9:16', '1:1', '4:3', '3:4'] as const
export const DOUBAO_DURATIONS = Array.from({length:12},(_,index)=>index+4)
export const DOUBAO_DESKTOP_VIDEO_CHANNEL = {
  modelKey:DOUBAO_VIDEO_MODEL, label:'豆包 · Seedance 2.0 Fast', transport:'doubao-desktop',
  submission:'manual_canvas_node', apiModel:false, readiness:'checked_at_submission',
  aspectRatios:DOUBAO_RATIOS, durationSeconds:DOUBAO_DURATIONS, maxReferenceImages:10,
} as const
export type DesktopVideoChannelSummary = typeof DOUBAO_DESKTOP_VIDEO_CHANNEL
