import { useRFStore } from '../store'
import { useHoveredCanvasNode } from '../nodes/taskNode/useNodeHoverActions'

export function useEdgeEmphasis(source: string, target: string, selected: boolean) {
  const hovered = useHoveredCanvasNode(s => s.nodeId === source || s.nodeId === target)
  const connectedSelection = useRFStore(s => s.nodes.some(n => n.selected && (n.id === source || n.id === target)))
  return selected || hovered || connectedSelection
}
