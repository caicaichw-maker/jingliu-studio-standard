import React from 'react'

export function useProTextReveal(text: string, animated: boolean, identity: string): string {
  const [shown, setShown] = React.useState({ identity, text: '' })
  const latest = React.useRef(text)
  latest.current = text
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
  React.useEffect(() => {
    if (!animated || reduced) return
    const timer = setInterval(() => setShown(previous => {
      const target = latest.current
      const current = previous.identity === identity && target.startsWith(previous.text) ? previous.text : ''
      if (current === target) return previous
      const pending = Array.from(target.slice(current.length))
      return { identity, text: current + pending.slice(0, Math.max(1, Math.ceil(pending.length / 12))).join('') }
    }), 16)
    return () => clearInterval(timer)
  }, [animated, identity, reduced])
  return animated && !reduced ? shown.identity === identity && text.startsWith(shown.text) ? shown.text : '' : text
}
