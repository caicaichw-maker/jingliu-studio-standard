export type GenerationSound = 'success' | 'error'

const clips: Record<GenerationSound, string> = {
  success: new URL('./sounds/wood-success.wav', import.meta.url).href,
  error: new URL('./sounds/wood-error.wav', import.meta.url).href,
}

let playing: GenerationSound | null = null
let pending: GenerationSound | null = null

/** Keep simultaneous results audible without building a backlog of batch sounds. */
export function playGenerationSound(kind: GenerationSound): void {
  if (typeof Audio === 'undefined') return
  if (playing) {
    if (playing !== kind) pending = kind
    return
  }
  const audio = new Audio(clips[kind])
  playing = kind
  const finish = () => {
    audio.onended = null
    audio.onerror = null
    playing = null
    const next = pending
    pending = null
    if (next) playGenerationSound(next)
  }
  audio.onended = finish
  audio.onerror = finish
  // The desktop may be muted or the browser may require a user gesture.
  void Promise.resolve(audio.play()).catch(() => { if (audio.onended) finish() })
}
