import React from 'react'
import { useRFStore } from '../canvas/store'
import { exportCanvasAsJSON, importCanvasFromFile } from '../canvas/utils/serialization'
import { createReusableWorkflowGraph, readReusableWorkflowGraph } from '../canvas/reusableWorkflowGraph'
import { useUIStore } from './uiStore'
import { toast } from './toast'

export function useCanvasFileTransfer() {
  const canvasInput = React.useRef<HTMLInputElement>(null)
  const workflowInput = React.useRef<HTMLInputElement>(null)
  const reportError = (error: unknown) => toast(error instanceof Error ? error.message : String(error), 'error')
  const onExportCanvas = () => {
    try {
      const { nodes, edges } = useRFStore.getState()
      const { currentProject, currentFlow, canvasViewport } = useUIStore.getState()
      const title = currentProject?.name || currentFlow.name || 'canvas'
      const filename = `${title.replace(/[\\/:*?"<>|]+/g, '-')}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`
      exportCanvasAsJSON(nodes, edges, filename, { viewport: canvasViewport, metadata: { title } })
      toast('已导出', 'success')
    } catch (error: unknown) { reportError(error) }
  }
  const onExportWorkflow = () => {
    try {
      const { nodes, edges } = useRFStore.getState()
      const workflow = createReusableWorkflowGraph(nodes, edges)
      exportCanvasAsJSON(workflow.nodes, workflow.edges, `${workflow.name.replace(/[\\/:*?"<>|]+/g, '-')}.workflow.json`, {
        metadata: { title: workflow.name, description: 'TapCanvas 可复用工作流；插入时会生成新的节点与工作流实例身份。', tags: ['tapcanvas-workflow'] },
      })
      toast('已导出可复用工作流', 'success')
    } catch (error: unknown) { reportError(error) }
  }
  const importFile = async (event: React.ChangeEvent<HTMLInputElement>, workflow: boolean) => {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file) return
    if (useUIStore.getState().viewOnly) return reportError('当前画布为只读，联网验证后可导入。')
    try {
      const data = await importCanvasFromFile(file)
      if (useUIStore.getState().viewOnly) return reportError('当前画布为只读，联网验证后可导入。')
      if (workflow) {
        const graph = readReusableWorkflowGraph(data)
        useRFStore.getState().importWorkflow({ nodes: graph.nodes, edges: graph.edges })
        toast(`已插入工作流：${graph.name}`, 'success')
      } else {
        useRFStore.setState({ nodes: data.nodes || [], edges: data.edges || [] })
        toast('导入成功', 'success')
      }
      useUIStore.getState().setDirty(true)
    } catch (error: unknown) { reportError(error) }
  }
  return {
    actions: { onExportCanvas, onExportWorkflow, onImportCanvas: () => canvasInput.current?.click(), onImportWorkflow: () => workflowInput.current?.click() },
    inputs: <>
      <input className="app-canvas-import-input" ref={canvasInput} type="file" accept=".json,application/json" hidden onChange={event => { void importFile(event, false) }} />
      <input className="app-workflow-import-input" ref={workflowInput} type="file" accept=".json,application/json" hidden onChange={event => { void importFile(event, true) }} />
    </>,
  }
}
