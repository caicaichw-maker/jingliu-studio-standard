export type ProductionColumn = 'source' | 'character' | 'scene' | 'prop' | 'video'
export type ProductionLayoutItem = { id: string; column: ProductionColumn; width: number; height: number }
export type ProductionPoint = { x: number; y: number }

/** Match the canvas media target area, preserving the selected aspect before generation. */
export function productionMediaSize(aspect: string): { width: number; height: number } {
  const parts = aspect.split(':')
  const width = Number(parts[0]), height = Number(parts[1])
  if (parts.length !== 2 || !Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) throw new Error(`无效画幅“${aspect}”，请使用16:9、9:16等宽高比例。`)
  const ratio = width / height
  let w = Math.sqrt(622 * 350 * ratio), h = w / ratio
  if (w > 960) { w = 960; h = w / ratio }
  if (h > 720) { h = 720; w = h * ratio }
  if (w < 300) { w = 300; h = w / ratio }
  if (h < 169) { h = 169; w = h * ratio }
  // Ratios outside canvas limits cannot be represented without distortion.
  if (w > 960 || h > 720) throw new Error(`画幅“${aspect}”超出画布节点支持的尺寸范围。`)
  return { width: Math.round(w), height: Math.round(h) }
}

/** Ordered vertical lanes. Each lane measures its own real node widths and heights. */
export function productionColumnPositions(items: readonly ProductionLayoutItem[], anchor: ProductionPoint = { x: 0, y: 0 }): Map<string, ProductionPoint> {
  const positions = new Map<string, ProductionPoint>()
  const columns: ProductionColumn[] = items.some(item => item.column === 'source')
    ? ['source', 'character', 'scene', 'prop', 'video'] : ['character', 'scene', 'prop', 'video']
  let x = anchor.x
  for (const column of columns) {
    const members = items.filter(item => item.column === column)
    let y = anchor.y
    for (const item of members) {
      if (!Number.isFinite(item.width) || !Number.isFinite(item.height) || item.width <= 0 || item.height <= 0) throw new Error(`节点${item.id}的布局尺寸无效`)
      positions.set(item.id, { x, y })
      y += item.height + 110
    }
    x += Math.max(350, ...members.map(item => item.width)) + (column === 'prop' ? 240 : 160)
  }
  return positions
}
