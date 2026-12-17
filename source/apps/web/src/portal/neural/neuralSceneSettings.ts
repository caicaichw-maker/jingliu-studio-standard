import { create } from 'zustand'

type Playback = 'playing' | 'paused'
const playbackKey = 'mingstudio:home-scene-playback'

export const neuralSceneDefaults = { playback: 'playing', speed: .8, glow: .85, pitch: .15, yaw: 0 } as const

function readPlayback(): Playback {
  try {
    const saved = localStorage.getItem(playbackKey)
    if (saved === 'playing' || saved === 'paused') return saved
  } catch { /* The app can still use its default when storage is unavailable. */ }
  return neuralSceneDefaults.playback
}

function savePlayback(playback: Playback): void {
  try { localStorage.setItem(playbackKey, playback) } catch { /* The current window can still play. */ }
}

type SceneSettings = {
  playback: Playback; speed: number; glow: number; pitch: number; yaw: number; resetVersion: number
  togglePlayback: () => void
  setSpeed: (value: number) => void
  setGlow: (value: number) => void
  rotate: (x: number, y: number) => void
  reset: () => void
}

export const useNeuralSceneSettings = create<SceneSettings>(set => ({
  ...neuralSceneDefaults,
  playback: readPlayback(),
  resetVersion: 0,
  togglePlayback: () => set(state => {
    const playback = state.playback === 'playing' ? 'paused' : 'playing'
    savePlayback(playback)
    return { playback }
  }),
  setSpeed: speed => set({ speed: Math.min(2, Math.max(.2, speed)) }),
  setGlow: glow => set({ glow: Math.min(1, Math.max(0, glow)) }),
  rotate: (x, y) => set(state => ({
    yaw: (state.yaw + x * .007) % (Math.PI * 2),
    pitch: Math.max(-1.2, Math.min(1.2, state.pitch + y * .007)),
  })),
  reset: () => set(state => {
    savePlayback(neuralSceneDefaults.playback)
    return { ...neuralSceneDefaults, resetVersion: state.resetVersion + 1 }
  }),
}))
