import React from 'react'
import { createPortal } from 'react-dom'
import { IconCheck, IconChevronDown } from '@tabler/icons-react'

export type StudioSelectOption<T extends string = string> = {
  value: T
  label: string
  detail?: string
  triggerLabel?: string
}

type StudioSelectProps<T extends string> = {
  label: string
  value: T
  options: readonly StudioSelectOption<T>[]
  onChange: (value: T) => void
  disabled?: boolean
  placement?: 'above' | 'below' | 'auto'
  align?: 'start' | 'end'
  minMenuWidth?: number
  triggerClassName?: string
  triggerTitle?: string
  dataOverridden?: boolean
}

type MenuCoords = {
  left: number
  width: number
  maxHeight: number
  top?: number
  bottom?: number
}

/**
 * 与步骤④「成片」WorkbenchSelect 风格完全统一的自定义圆角下拉菜单：
 * - Portal 渲染至 body，彻底规避卡片 overflow:hidden 裁切
 * - 支持 placement='above'（底部灵动岛向上弹出）与 'auto'（贴底自动翻转）
 * - 完整键盘上下选择、Enter 确认、Esc 关闭、外部点击/滚动自动收起
 */
export function StudioSelect<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled = false,
  placement = 'auto',
  align = 'start',
  minMenuWidth = 220,
  triggerClassName,
  triggerTitle,
  dataOverridden,
}: StudioSelectProps<T>): JSX.Element {
  const listId = React.useId()
  const triggerRef = React.useRef<HTMLButtonElement | null>(null)
  const listRef = React.useRef<HTMLDivElement | null>(null)
  const [open, setOpen] = React.useState(false)
  const [activeIndex, setActiveIndex] = React.useState(0)
  const [coords, setCoords] = React.useState<MenuCoords | null>(null)

  const shown = open && !disabled
  const selectedIndex = options.findIndex((opt) => opt.value === value)
  const safeActiveIndex = options.length > 0 ? Math.min(Math.max(0, activeIndex), options.length - 1) : -1
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : options[0]
  const displayTriggerText = selectedOption?.triggerLabel ?? selectedOption?.label ?? ''

  const computeCoords = React.useCallback((): MenuCoords | null => {
    const el = triggerRef.current
    if (!el || typeof window === 'undefined') return null
    const rect = el.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight
    const estHeight = Math.min(340, Math.max(48, options.length * 36 + 14))
    const spaceAbove = rect.top - 12
    const spaceBelow = vh - rect.bottom - 12

    const openAbove =
      placement === 'above'
        ? true
        : placement === 'below'
          ? false
          : spaceBelow < estHeight && spaceAbove > spaceBelow

    const width = Math.min(vw - 16, Math.max(rect.width, minMenuWidth))
    const rawLeft = align === 'end' ? rect.right - width : rect.left
    const left = Math.max(8, Math.min(vw - width - 8, rawLeft))

    if (openAbove) {
      return {
        left,
        width,
        bottom: vh - rect.top + 8,
        maxHeight: Math.max(120, Math.min(360, spaceAbove)),
      }
    }
    return {
      left,
      width,
      top: rect.bottom + 7,
      maxHeight: Math.max(120, Math.min(360, spaceBelow)),
    }
  }, [align, minMenuWidth, options.length, placement])

  const openList = React.useCallback(() => {
    if (disabled || options.length === 0) return
    setActiveIndex(Math.max(0, selectedIndex))
    setCoords(computeCoords())
    setOpen(true)
  }, [computeCoords, disabled, options.length, selectedIndex])

  const closeList = React.useCallback((restoreFocus = false) => {
    setOpen(false)
    if (restoreFocus) {
      window.requestAnimationFrame(() => triggerRef.current?.focus())
    }
  }, [])

  const choose = React.useCallback(
    (option: StudioSelectOption<T>) => {
      onChange(option.value)
      closeList(true)
    },
    [closeList, onChange],
  )

  React.useLayoutEffect(() => {
    if (!shown) return
    setCoords(computeCoords())
    listRef.current?.focus({ preventScroll: true })
  }, [shown, computeCoords])

  React.useLayoutEffect(() => {
    if (!shown) return
    const menu = listRef.current
    const optEl = safeActiveIndex >= 0 ? (menu?.children[safeActiveIndex] as HTMLElement | undefined) : undefined
    if (!menu || !optEl) return
    if (optEl.offsetTop < menu.scrollTop) {
      menu.scrollTop = optEl.offsetTop
    } else if (optEl.offsetTop + optEl.offsetHeight > menu.scrollTop + menu.clientHeight) {
      menu.scrollTop = optEl.offsetTop + optEl.offsetHeight - menu.clientHeight
    }
  }, [shown, safeActiveIndex])

  React.useEffect(() => {
    if (!shown) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null
      if (!target) return
      if (triggerRef.current?.contains(target) || listRef.current?.contains(target)) return
      setOpen(false)
    }
    const onScroll = (event: Event) => {
      const target = event.target as Node | null
      if (target && listRef.current?.contains(target)) return
      setOpen(false)
    }
    const onResize = () => setOpen(false)

    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onResize)
    }
  }, [shown])

  React.useEffect(() => {
    if (disabled) setOpen(false)
  }, [disabled])

  const handleListKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const { key } = event
    if (key === 'Escape') {
      closeList(true)
    } else if (key === 'ArrowUp') {
      setActiveIndex(Math.max(0, safeActiveIndex - 1))
    } else if (key === 'ArrowDown') {
      setActiveIndex(Math.min(options.length - 1, safeActiveIndex + 1))
    } else if (key === 'Home') {
      setActiveIndex(0)
    } else if (key === 'End') {
      setActiveIndex(options.length - 1)
    } else if (key === 'Enter' || key === ' ') {
      const opt = options[safeActiveIndex]
      if (opt) choose(opt)
    } else if (key === 'Tab') {
      closeList(false)
      return
    } else {
      return
    }
    event.preventDefault()
    event.stopPropagation()
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`jls-select-trigger${triggerClassName ? ` ${triggerClassName}` : ''}`}
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={shown}
        aria-controls={shown ? listId : undefined}
        data-overridden={dataOverridden ? 'true' : undefined}
        title={triggerTitle ?? displayTriggerText}
        disabled={disabled}
        onClick={() => (shown ? closeList(false) : openList())}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            openList()
          }
        }}
      >
        <span className="jls-select-trigger-text">{displayTriggerText}</span>
        <IconChevronDown className="jls-select-chevron" size={13} aria-hidden="true" />
      </button>

      {shown &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            id={listId}
            ref={listRef}
            className="jls-select-list jls-scroll"
            role="listbox"
            aria-label={label}
            tabIndex={-1}
            aria-activedescendant={safeActiveIndex >= 0 ? `${listId}-${safeActiveIndex}` : undefined}
            onKeyDown={handleListKeyDown}
            style={{
              position: 'fixed',
              left: coords.left,
              width: coords.width,
              maxHeight: coords.maxHeight,
              ...(coords.top !== undefined ? { top: coords.top } : {}),
              ...(coords.bottom !== undefined ? { bottom: coords.bottom } : {}),
            }}
          >
            {options.map((option, index) => {
              const isSelected = option.value === value
              const isActive = index === safeActiveIndex
              return (
                <div
                  key={option.value}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={isSelected}
                  className="jls-select-option"
                  data-active={isActive ? 'true' : undefined}
                  onMouseMove={() => {
                    if (activeIndex !== index) setActiveIndex(index)
                  }}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(option)}
                >
                  <span title={option.triggerLabel ?? option.label}>{option.label}</span>
                  {option.detail && <small title={option.detail}>{option.detail}</small>}
                  {isSelected && <IconCheck size={15} aria-hidden="true" />}
                </div>
              )
            })}
          </div>,
          document.body,
        )}
    </>
  )
}
