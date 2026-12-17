import React from 'react'
import { Button } from '@mantine/core'
import { modals } from '@mantine/modals'
import type { Imported } from './productionClient'
import { IS_DELIVERY_BUILD } from '../../workbench-studio/studioFeatureFlags'
import './productionImportSummary.css'

export type ProductionImportSummary = {
  characters: number; scenes: number; props: number; shots: number
  pets: number; scripts: number; other: number; total: number; alreadyImported: boolean
}

/** Count only the returned import batch; existing reference nodes are not imports. */
export function countProductionImport(result: Imported): ProductionImportSummary {
  const ids = new Set(result.alreadyImported ? result.nodeIds : result.createdNodeIds)
  const summary: ProductionImportSummary = { characters: 0, scenes: 0, props: 0, shots: 0, pets: 0, scripts: 0, other: 0, total: 0, alreadyImported: result.alreadyImported }
  for (const node of result.graph.nodes) {
    if (!ids.has(node.id)) continue
    summary.total++
    const data = node.data
    if (data.kind === 'video') summary.shots++
    else if (data.kind === 'text') summary.scripts++
    else if (data.kind === 'image' || data.kind === 'imageEdit') {
      const role = data.novelAssetRole ?? data.replicaAssetRole ?? data.referenceType
      if (role === 'character') summary.characters++
      else if (role === 'scene') summary.scenes++
      else if (role === 'prop') summary.props++
      else if (role === 'pet') summary.pets++
      else summary.other++
    } else summary.other++
  }
  return summary
}

const MODAL_ID = 'production-import-summary'
export function ProductionImportSummaryContent({ summary, onClose }: { summary: ProductionImportSummary; onClose: () => void }): JSX.Element {
  const rows = [
    { label: '人物', count: summary.characters },
    { label: '场景', count: summary.scenes },
    { label: '道具', count: summary.props },
    ...(summary.pets ? [{ label: '动物 / 非人角色', count: summary.pets }] : []),
    { label: '分镜提示词', count: summary.shots },
    ...(summary.other ? [{ label: IS_DELIVERY_BUILD ? '其他内容' : '其他节点', count: summary.other }] : []),
  ]
  return <div className="production-import-summary">
    <p className="production-import-summary__intro">{IS_DELIVERY_BUILD
      ? (summary.alreadyImported ? '本集已有这份内容，已保留原记录。' : '以下内容已导入当前剧集。')
      : (summary.alreadyImported ? '这份内容已在画布中，未重复新增节点。' : '已将以下内容导入当前画布：')}</p>
    <dl className="production-import-summary__counts">{rows.map(row => <div className="production-import-summary__row" key={row.label}><dt>{row.label}</dt><dd><strong>{row.count}</strong><span>项</span></dd></div>)}</dl>
    <p className="production-import-summary__note">共 {summary.total}{IS_DELIVERY_BUILD ? ' 项内容' : ' 个节点'}{summary.scripts ? `，含剧本 ${summary.scripts} 项` : ''}。人物不同造型或年代版本分别计数。</p>
    <Button className="production-import-summary__close" fullWidth color="mingPurple" onClick={onClose}>知道了</Button>
  </div>
}

export function showProductionImportSummary(result: Imported): void {
  const summary = countProductionImport(result)
  modals.close(MODAL_ID)
  modals.open({ modalId: MODAL_ID, title: result.alreadyImported ? '这份内容已导入' : IS_DELIVERY_BUILD ? '已导入本集' : '已导入画布', centered: true, size: 400, zIndex: 11150,
    children: <ProductionImportSummaryContent summary={summary} onClose={() => modals.close(MODAL_ID)}/>,
  })
}
