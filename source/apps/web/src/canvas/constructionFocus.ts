type FocusNode = { id: string; parentId?: string }

/** Track additions within one construction run without unrelated old nodes. */
export function createConstructionFocus(initial: readonly FocusNode[]) {
  const baseline = new Set(initial.map(node => node.id))
  return (nodes: readonly FocusNode[]): string[] => {
    const byId = new Map(nodes.map(node => [node.id, node]))
    const ids = new Set<string>()
    for (const node of nodes) {
      if (baseline.has(node.id)) continue
      let current: FocusNode | undefined = node
      const visited = new Set<string>()
      while (current && !visited.has(current.id)) {
        visited.add(current.id); ids.add(current.id)
        current = current.parentId ? byId.get(current.parentId) : undefined
      }
    }
    return [...ids]
  }
}
