import React from 'react'

export type StepperAnchorPositionInput = {
  topbarWidth: number
  /** 左侧品牌区右边缘相对于顶栏左边缘的横坐标 */
  leftBound: number
  /** 右侧工具区左边缘相对于顶栏左边缘的横坐标 */
  rightBound: number
  /** 下方锚点内容栏中线相对于顶栏左边缘的横坐标 */
  anchorCenterX: number
  /** 步骤条标准态自然宽度 */
  naturalWidth: number
  /** 步骤条紧凑态（仅编号+计数）自然宽度 */
  compactWidth: number
  /** 与左右工具区的最小防碰撞安全间距 */
  gap?: number
}

export type StepperAnchorPositionResult = {
  /** 写入 CSS 变量 --jls-anchor-x 的水平像素坐标 */
  x: number
  /** 可用宽度不足以放下标准步骤条时自动降级为紧凑态 */
  compact: boolean
  /** 是否触发了左右防碰撞回缩 */
  clamped: boolean
}

/**
 * 纯函数计算顶栏步骤条的锚点水平中心：
 * 1. 默认严格对齐下方内容栏中线 anchorCenterX；
 * 2. 若左右安全间距内放不下标准宽度，自动降级为 compact 紧凑模式；
 * 3. 若会压到左侧品牌区或右侧工具区，自动在安全区间内向内回缩。
 */
export function computeStepperAnchorPosition(
  input: StepperAnchorPositionInput,
): StepperAnchorPositionResult {
  const gap = input.gap ?? 14
  const safeLeft = Math.max(0, input.leftBound) + gap
  const safeRight = Math.min(input.topbarWidth, input.rightBound) - gap
  const maxAvail = Math.max(0, safeRight - safeLeft)

  const compact = input.naturalWidth > maxAvail
  const usedWidth = compact ? input.compactWidth : input.naturalWidth
  const halfWidth = usedWidth / 2

  const minX = safeLeft + halfWidth
  const maxX = safeRight - halfWidth

  if (minX > maxX) {
    return {
      x: Math.round((safeLeft + safeRight) / 2),
      compact,
      clamped: true,
    }
  }

  let x = input.anchorCenterX
  let clamped = false
  if (x < minX) {
    x = minX
    clamped = true
  } else if (x > maxX) {
    x = maxX
    clamped = true
  }

  return {
    x: Math.round(x),
    compact,
    clamped,
  }
}

type UseTopbarStepperAnchorOptions = {
  rootRef: React.RefObject<HTMLElement | null>
  topbarRef: React.RefObject<HTMLElement | null>
  brandRef: React.RefObject<HTMLElement | null>
  toolsRef: React.RefObject<HTMLElement | null>
  stepperSlotRef: React.RefObject<HTMLElement | null>
  /** 仅用于触发重新绑定锚点（如切换步骤 1~4 或外观/侧栏显隐变化） */
  rebindKey: string
}

/**
 * 使用 ResizeObserver 实时量取当前步骤主内容栏中线，写入 --jls-anchor-x，
 * 并自动处理与左右品牌/工具区的防碰撞回缩及窄屏紧凑降级。
 */
export function useTopbarStepperAnchor({
  rootRef,
  topbarRef,
  brandRef,
  toolsRef,
  stepperSlotRef,
  rebindKey,
}: UseTopbarStepperAnchorOptions): { compact: boolean; positioned: boolean } {
  const [compact, setCompact] = React.useState(false)
  const [positioned, setPositioned] = React.useState(false)
  const naturalWidthRef = React.useRef<number>(420)
  const compactWidthRef = React.useRef<number>(270)
  const compactRef = React.useRef(false)

  React.useEffect(() => {
    if (typeof window === 'undefined' || typeof ResizeObserver === 'undefined') return
    let rafId: number | null = null
    let observedAnchor: Element | null = null

    const findAnchor = (): Element | null => {
      const root = rootRef.current
      if (!root) return null
      return root.querySelector('[data-jls-nav-anchor="1"]') ?? root.querySelector('.jls-main')
    }

    const measure = () => {
      rafId = null
      const topbar = topbarRef.current
      const brand = brandRef.current
      const tools = toolsRef.current
      const slot = stepperSlotRef.current
      if (!topbar || !brand || !tools || !slot) return

      const topbarRect = topbar.getBoundingClientRect()
      if (topbarRect.width <= 0) return

      const brandRect = brand.getBoundingClientRect()
      const toolsRect = tools.getBoundingClientRect()
      const anchor = findAnchor()
      const anchorRect = anchor ? anchor.getBoundingClientRect() : topbarRect

      // 读取步骤条真实宽度（按当前态更新对应缓存）
      const trackEl = slot.querySelector('.jls-stepper-track') as HTMLElement | null
      const currentW = trackEl ? trackEl.getBoundingClientRect().width : slot.getBoundingClientRect().width
      if (currentW > 40) {
        if (compactRef.current) {
          compactWidthRef.current = currentW
        } else {
          naturalWidthRef.current = currentW
        }
      }

      const anchorCenterX =
        anchorRect.width > 0
          ? (anchorRect.left + anchorRect.right) / 2 - topbarRect.left
          : topbarRect.width / 2

      const result = computeStepperAnchorPosition({
        topbarWidth: topbarRect.width,
        leftBound: brandRect.right - topbarRect.left,
        rightBound: toolsRect.left - topbarRect.left,
        anchorCenterX,
        naturalWidth: naturalWidthRef.current,
        compactWidth: compactWidthRef.current,
      })

      const activeW = result.compact ? compactWidthRef.current : naturalWidthRef.current
      slot.style.setProperty('--jls-anchor-x', `${result.x}px`)
      slot.style.setProperty('--jls-anchor-left', `${Math.round(result.x - activeW / 2)}px`)
      if (!positioned) setPositioned(true)
      if (result.compact !== compactRef.current) {
        compactRef.current = result.compact
        setCompact(result.compact)
      }
    }

    const scheduleMeasure = () => {
      if (rafId !== null) return
      rafId = window.requestAnimationFrame(measure)
    }

    const ro = new ResizeObserver(scheduleMeasure)
    let observedRail: Element | null = null
    let observedMain: Element | null = null

    const rebindAnchor = () => {
      const root = rootRef.current
      const nextAnchor = findAnchor()
      if (nextAnchor !== observedAnchor) {
        if (observedAnchor) ro.unobserve(observedAnchor)
        observedAnchor = nextAnchor
        if (observedAnchor) ro.observe(observedAnchor)
      }
      // 关键：当左侧栏收起/展开时，居中窄列（如步骤①）自身宽度可能未变，仅 left 横坐标平移；
      // 必须同时监听 .jls-rail 与 .jls-main 尺寸变化，才能在折叠/展开瞬间实时重新量取锚点中线！
      const nextRail = root?.querySelector('.jls-rail') ?? null
      if (nextRail !== observedRail) {
        if (observedRail) ro.unobserve(observedRail)
        observedRail = nextRail
        if (observedRail) ro.observe(observedRail)
      }
      const nextMain = root?.querySelector('.jls-main') ?? null
      if (nextMain !== observedMain) {
        if (observedMain) ro.unobserve(observedMain)
        observedMain = nextMain
        if (observedMain) ro.observe(observedMain)
      }
      scheduleMeasure()
    }

    if (topbarRef.current) ro.observe(topbarRef.current)
    if (brandRef.current) ro.observe(brandRef.current)
    if (toolsRef.current) ro.observe(toolsRef.current)
    rebindAnchor()

    // 侧栏折叠/展开带 CSS width 过渡，在过渡结束与兜底延时后再量一次，确保终态 0px 误差
    const onTransitionEnd = (ev: TransitionEvent) => {
      if (ev.propertyName === 'width' || ev.propertyName === 'flex-basis' || ev.propertyName === 'max-width') {
        scheduleMeasure()
      }
    }
    const rootEl = rootRef.current
    rootEl?.addEventListener('transitionend', onTransitionEnd)
    const settleTimer = window.setTimeout(scheduleMeasure, 240)

    // 监听异步挂载的内容锚点（例如第④步懒加载的 DoubaoWorkbench）或侧栏属性切换
    const mo =
      typeof MutationObserver !== 'undefined' && rootEl
        ? new MutationObserver(rebindAnchor)
        : null
    if (mo && rootEl) {
      mo.observe(rootEl, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-jls-nav-anchor', 'data-collapsed'],
      })
    }

    window.addEventListener('resize', scheduleMeasure)
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId)
      window.clearTimeout(settleTimer)
      rootEl?.removeEventListener('transitionend', onTransitionEnd)
      ro.disconnect()
      mo?.disconnect()
      window.removeEventListener('resize', scheduleMeasure)
    }
  }, [rootRef, topbarRef, brandRef, toolsRef, stepperSlotRef, rebindKey])

  return { compact, positioned }
}
