import { Button } from '@mantine/core'
import type { SelectionArrangement } from '../selectionArrangement'

export function SelectionArrangeActions({ onArrange }: { onArrange: (direction: SelectionArrangement) => void }): JSX.Element {
  return <>
    {([['grid', '宫格排列'], ['row', '水平排列'], ['column', '垂直排列']] as const).map(([direction, label]) => (
      <Button key={direction} className="tc-canvas__selection-action-bar-action" size="xs" radius="xs" variant="subtle" color="gray"
        styles={{ root: { color: '#f5f5f7', fontWeight: 600 } }} onClick={() => onArrange(direction)}>{label}</Button>
    ))}
  </>
}
