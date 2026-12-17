import { useEffect, useLayoutEffect, useMemo } from 'react'
import { createCanvasViewportMemory } from '../canvasViewportMemory'

export function useCanvasViewportMemory(key: string | null) {
  const memory = useMemo(() => createCanvasViewportMemory(), [])
  useLayoutEffect(() => {
    memory.open(key)
    return () => memory.flush()
  }, [key, memory])
  useEffect(() => {
    const flush = () => memory.flush()
    const onVisibility = () => { if (document.visibilityState === 'hidden') flush() }
    window.addEventListener('pagehide', flush)
    window.addEventListener('beforeunload', flush)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      flush()
      window.removeEventListener('pagehide', flush)
      window.removeEventListener('beforeunload', flush)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [memory])
  return memory
}
