import { useRFStore } from '../../canvas/store'
import { useUIStore } from '../uiStore'
import type { SourceInputKind } from './SourceInputKindFields'
import type { parseAutomaticNovelConfiguration } from './AutomaticNovelConfiguration'

type Configuration = ReturnType<typeof parseAutomaticNovelConfiguration>

/** Only application-owned configuration changes; the read-only source text stays intact. */
export function writeAutomaticNovelSourceConfiguration(sourceId: string, configuration: Configuration, sourceKind?: SourceInputKind): void {
  const source = useRFStore.getState().nodes.find(node => node.id === sourceId)
  if (!source || source.data.kind !== 'text') throw new Error('原稿节点不存在或类型已变化，没有发送。')
  const same = JSON.stringify(source.data.novelAutoConfiguration) === JSON.stringify(configuration)
    && (sourceKind === undefined || source.data.novelAutoSourceKind === sourceKind)
  if (same) return
  useRFStore.setState(state => ({ nodes: state.nodes.map(node => node.id === sourceId ? {
    ...node, data: { ...node.data, novelAutoConfiguration: configuration, ...(sourceKind ? {novelAutoSourceKind:sourceKind} : {}) },
  } : node) }))
  useUIStore.getState().setDirty(true)
}

export function prepareAutomaticNovelSource(input: { sourceNodeId: string | null; content: string; sourceKind: SourceInputKind; configuration: Configuration }): string {
  const content = input.sourceKind === 'script' ? input.content : input.content.trim()
  let source = input.sourceNodeId ? useRFStore.getState().nodes.find(node => node.id === input.sourceNodeId)
    : [...useRFStore.getState().nodes].reverse().find(node => node.data.kind === 'text' && node.data.novelAutoSource === true && node.data.content === content)
  if (input.sourceNodeId && !source) throw new Error('所选原稿节点已不存在，没有发送。')
  if (!source) {
    if (!content.trim()) throw new Error('请先粘贴正文或选择原稿节点。')
    const id = `novel-auto-source-${crypto.randomUUID()}`
    useRFStore.getState().addNode('taskNode', input.sourceKind === 'script' ? '已有剧本原稿' : '小说正文', {
      nodeId:id, kind:'text', content, readOnly:true, novelAutoSource:true,
      novelAutoSourceKind:input.sourceKind, novelAutoConfiguration:input.configuration,
    })
    source = useRFStore.getState().nodes.find(node => node.id === id)
    if (!source || source.data.content !== content) throw new Error('原稿没有完整接收，草稿已保留，没有发送。')
    useUIStore.getState().setDirty(true)
  }
  writeAutomaticNovelSourceConfiguration(source.id, input.configuration, input.sourceKind)
  return source.id
}
