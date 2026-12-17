import { STUDIO_BRAND } from '../../config/studioBrand'

export type DirectorPetAnimationState =
  | 'idle'
  | 'working'
  | 'peek'
  | 'playful'
  | 'idea'
  | 'gacha'
  | 'gaming'

export type DirectorPetSpriteSheet = {
  src: string
  frameCount: number
  columns: number
}

// The new transparent illustrations are single poses; launcher motion still owns dragging/bobbing.
const MING_CHARACTER_SHEET: DirectorPetSpriteSheet = { src: STUDIO_BRAND.companionSheetUrl, frameCount: 1, columns: 1 }

export const DIRECTOR_PET_SPRITE_SHEETS: Record<DirectorPetAnimationState, DirectorPetSpriteSheet> = {
  idle: MING_CHARACTER_SHEET,
  working: MING_CHARACTER_SHEET,
  peek: { src: STUDIO_BRAND.companionPeekSheetUrl, frameCount: 1, columns: 1 },
  playful: MING_CHARACTER_SHEET,
  idea: MING_CHARACTER_SHEET,
  gacha: MING_CHARACTER_SHEET,
  gaming: MING_CHARACTER_SHEET,
}

const DIRECTOR_PET_SEQUENCES: Record<DirectorPetAnimationState, readonly number[]> = {
  idle: [0], working: [0], peek: [0], playful: [0], idea: [0], gacha: [0], gaming: [0],
}

export const DIRECTOR_PET_FRAME_INTERVAL_MS: Record<DirectorPetAnimationState, number> = {
  idle: 120,
  working: 180,
  peek: 120,
  playful: 160,
  idea: 150,
  gacha: 110,
  gaming: 120,
}

export function hasDirectorPetFrameAnimation(state: DirectorPetAnimationState): boolean {
  return DIRECTOR_PET_SEQUENCES[state].length > 1
}

export function resolveDirectorPetFrameIndex(
  state: DirectorPetAnimationState,
  step: number,
  paused: boolean,
): number {
  const sequence = DIRECTOR_PET_SEQUENCES[state]
  if (paused) return sequence[0]
  const normalizedStep = Number.isFinite(step) ? Math.max(0, Math.floor(step)) : 0
  return sequence[normalizedStep % sequence.length]
}

export function resolveDirectorPetFrameOffset(
  sheet: DirectorPetSpriteSheet,
  frameIndex: number,
): { xPercent: number; yPercent: number; widthPercent: number; heightPercent: number } {
  const rows = Math.ceil(sheet.frameCount / sheet.columns)
  const boundedFrameIndex = Math.max(0, Math.min(Math.floor(frameIndex), sheet.frameCount - 1))
  const column = boundedFrameIndex % sheet.columns
  const row = Math.floor(boundedFrameIndex / sheet.columns)
  return {
    xPercent: column === 0 ? 0 : column * (-100 / sheet.columns),
    yPercent: row === 0 ? 0 : row * (-100 / rows),
    widthPercent: sheet.columns * 100,
    heightPercent: rows * 100,
  }
}
