import React from 'react'
import { Button } from '@mantine/core'
import { IconMovie } from '@tabler/icons-react'
import { useRFStore } from '../../canvas/store'
import { jianyingSelection } from '../../../../../packages/schemas/jianying-selection'
import { importSelectedVideosToJianying } from './exportJianying'
export function JianyingSelectionAction({ nodeIds }: { nodeIds: string[] }): JSX.Element | null {
  const [busy, setBusy] = React.useState(false)
  const clips = jianyingSelection(useRFStore.getState().nodes, nodeIds)
  if (!clips.length) return null
  return <Button className="tc-canvas__selection-action-bar-action" size="xs" radius="xs" variant="subtle" color="gray" leftSection={<IconMovie size={14}/>} loading={busy} onClick={() => { setBusy(true); void importSelectedVideosToJianying(nodeIds).finally(() => setBusy(false)) }}>导入剪映（{clips.length}）</Button>
}
