import { readCanvasViewport, writeCanvasViewport, type CanvasViewportSnapshot } from './canvasViewportStorage'

/** Holds only three viewport numbers; never reads or serializes graph nodes. */
export function createCanvasViewportMemory(
  read = readCanvasViewport,
  write = writeCanvasViewport,
) {
  let key: string | null = null
  let epoch = 0
  let ready = false
  let dirty = false
  let position: CanvasViewportSnapshot | null = null
  const flush = () => {
    if (!key || !ready || !dirty || !position) return
    write(key, position)
    dirty = false
  }
  return {
    open(nextKey: string | null) {
      flush()
      key = nextKey
      epoch += 1
      ready = false
      dirty = false
      position = null
    },
    get epoch() { return epoch },
    stored: () => read(key),
    activate(viewport: CanvasViewportSnapshot) {
      if (!key) return
      position = { ...viewport }
      ready = true
    },
    remember(viewport: CanvasViewportSnapshot) {
      if (!key || !ready) return
      position = { ...viewport }
      dirty = true
    },
    flush,
  }
}
