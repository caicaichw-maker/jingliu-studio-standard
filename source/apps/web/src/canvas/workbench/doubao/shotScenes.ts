/** Imported production titles can include a scene range and an optional segment. */
export function splitShotTitle(label: string) {
  const match = /^(第\s*[\d一二三四五六七八九十百零〇两]+(?:\s*[-–—至到]\s*第?[\d一二三四五六七八九十百零〇两]+)?\s*场)([^：:]{0,8})[：:]\s*(.+)$/u.exec(label)
  return { scene: match?.[1] ?? '', segment: match?.[2].trim() ?? '', title: match?.[3] ?? label }
}

export function groupShotScenes<T extends { item: { id: string; label: string } }>(rows: readonly T[]) {
  const groups: { id: string; scene: string; rows: T[]; start: number; end: number }[] = []
  for (const row of rows) {
    const { scene } = splitShotTitle(row.item.label)
    const numbers = /^第\s*(\d+)(?:\s*[-–—至到]\s*第?(\d+))?\s*场$/.exec(scene)
    const start = Number(numbers?.[1])
    const end = Number(numbers?.[2] ?? numbers?.[1])
    const previous = groups[groups.length - 1]
    // A shot explicitly crossing scenes joins the adjoining runs, without reordering shots.
    if (previous && (previous.scene === scene || start === previous.end && end >= start)) {
      previous.rows.push(row)
      if (end > previous.end) {
        previous.end = end
        previous.scene = `第${previous.start}–${end}场`
      }
    } else groups.push({ id: row.item.id, scene, rows: [row], start, end })
  }
  return groups
}
