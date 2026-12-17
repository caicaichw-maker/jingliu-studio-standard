import { useWorkbenchWindow } from '../detachedWorkbench'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

export function ReferencePreview({ name, url }: { name: string; url: string }) {
  const display = useWorkbenchWindow()
  const anchor = useRef<HTMLButtonElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>()
  const [position, setPosition] = useState<{ left: number; top: number; width: number; height: number } | null>(null)
  const [failed, setFailed] = useState(false)
  const close = () => { clearTimeout(timer.current); setPosition(null) }
  function open() {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      const rect = anchor.current?.getBoundingClientRect()
      if (!rect) return
      const width = Math.min(420, display.innerWidth - 24)
      const height = Math.min(380, display.innerHeight - 24)
      setFailed(false)
      setPosition({ width, height,
        left: Math.max(12, Math.min(display.innerWidth - width - 12, rect.left - width - 12)),
        top: Math.max(12, Math.min(display.innerHeight - height - 12, rect.top + rect.height / 2 - height / 2)),
      })
    }, 200)
  }
  function leave() { clearTimeout(timer.current); timer.current = setTimeout(close, 150) }
  useEffect(() => {
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') close() }
    display.addEventListener('scroll', close, true)
    display.addEventListener('resize', close)
    display.addEventListener('keydown', escape)
    return () => {
      clearTimeout(timer.current)
      display.removeEventListener('scroll', close, true)
      display.removeEventListener('resize', close)
      display.removeEventListener('keydown', escape)
    }
  }, [display])
  return <>
    <button ref={anchor} type="button" className="dw-reference-thumb" aria-label={`放大参考图：${name}`}
      onMouseEnter={open} onMouseLeave={leave} onFocus={open} onBlur={close} onClick={open}>
      <img src={url} alt={name} loading="lazy"/>
    </button>
    {position && createPortal(<div className="dw-reference-preview" style={position} role="tooltip"
      onMouseEnter={() => clearTimeout(timer.current)} onMouseLeave={leave}>
      {failed ? <span>参考图加载失败</span> : <img src={url} alt={name} onError={() => setFailed(true)}/>}
      <span>{name}</span>
    </div>, display.document.body)}
  </>
}
