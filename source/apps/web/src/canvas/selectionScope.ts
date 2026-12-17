import type { Node } from '@xyflow/react'

export function parentOf(node: Node): string | undefined {
  const legacy = (node as Node & { parentNode?: string }).parentNode
  return node.parentId?.trim() || legacy?.trim() || undefined
}

/** Selecting a container includes its descendants once; child selection alone stays scoped. */
export function selectionTaskIds(nodes: readonly Node[], selectedIds: readonly string[]): string[] {
  const included = new Set(selectedIds)
  const children = new Map<string, Node[]>()
  for (const node of nodes) {
    const parent = parentOf(node)
    if (parent) {
      const siblings = children.get(parent)
      if (siblings) siblings.push(node)
      else children.set(parent, [node])
    }
  }
  const queue = [...selectedIds]
  for (let index = 0; index < queue.length; index += 1) {
    for (const child of children.get(queue[index]) ?? []) {
      if (included.has(child.id)) continue
      included.add(child.id)
      queue.push(child.id)
    }
  }
  return nodes.filter(node => included.has(node.id) && node.type === 'taskNode').map(node => node.id)
}

export function selectionLayoutIds(nodes: readonly Node[], selectedIds: readonly string[]): string[] {
  const selected = new Set(selectedIds)
  const byId = new Map(nodes.map(node => [node.id, node]))
  const roots = nodes.filter(node => {
    if (!selected.has(node.id)) return false
    const visited = new Set<string>([node.id])
    let parent = parentOf(node)
    while (parent && !visited.has(parent)) {
      if (selected.has(parent)) return false
      visited.add(parent)
      const ancestor = byId.get(parent)
      parent = ancestor ? parentOf(ancestor) : undefined
    }
    return true
  })
  if (roots.length === 1 && roots[0].type === 'groupNode') {
    return nodes.filter(node => parentOf(node) === roots[0].id).map(node => node.id)
  }
  return roots.map(node => node.id)
}
