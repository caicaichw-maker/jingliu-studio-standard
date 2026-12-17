import { createContext, useContext, useLayoutEffect, type RefObject } from 'react'

export type NativeInsets = { left: number; browser: boolean }
export const clearInsets: NativeInsets = {left: 0, browser: false}
export const NativeInsetsContext = createContext<((value: NativeInsets) => void) | null>(null)

// Floating controls share the same CSS-pixel boundary as the Electron placement.
// Keep it reserved while menus temporarily park the native surface.
export function useNativeInsets(ref: RefObject<HTMLElement | null>, active: boolean, width: number | undefined, browser: boolean) {
  const publish = useContext(NativeInsetsContext)
  useLayoutEffect(() => {
    const node = ref.current
    if (!publish || !node || !active || !width) return
    let last = -1
    const update = () => {
      const left = Math.ceil(node.getBoundingClientRect().left + width)
      if (left === last) return
      last = left
      publish({left,browser})
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(node)
    const view = node.ownerDocument.defaultView
    view?.addEventListener('resize', update)
    return () => {
      observer.disconnect()
      view?.removeEventListener('resize', update)
      publish(clearInsets)
    }
  }, [active, browser, publish, ref, width])
}

type Rect = Pick<DOMRect, 'left'|'right'|'top'|'bottom'>
export function overlaps(a: Rect, b: Rect) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
}

const overlays = [
  'dialog[open]', '[role="dialog"]', '[role="menu"]', '[role="listbox"]:not(.dw-select-list)',
  '.jl-picker-field [role="listbox"]', '.mantine-Popover-dropdown', '[role="tooltip"]',
  '[data-native-overlay]', '[popover][data-open]',
].join(',')

// A modal backdrop covers the whole window. Non-modal popups only need the
// native views parked when they actually cross the rail or the open web page.
export function surfaceBlocked(doc: Document, area: Rect, railWidth: number | undefined, browser: boolean) {
  const region = browser || !railWidth ? area : {left:area.left, top:area.top, bottom:area.bottom, right:area.left+railWidth}
  return Array.from(doc.querySelectorAll(overlays)).some(el => {
    const box = el.getBoundingClientRect()
    if (!box.width || !box.height) return false
    if (el.matches('dialog[open], [aria-modal="true"], .mantine-Modal-content')) return true
    return overlaps(region,box)
  })
}
