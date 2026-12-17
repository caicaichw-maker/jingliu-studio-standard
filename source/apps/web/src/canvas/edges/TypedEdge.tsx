import { useEdgeEmphasis } from './useEdgeEmphasis'
import React from 'react'
import {
  BaseEdge,
  getBezierPath,
  type Edge,
  type EdgeProps,
} from '@xyflow/react'
import { useEdgeVisuals } from './useEdgeVisuals'
import { CanvasLODContext } from '../CanvasLODContext'
import {
  isWorkflowCanvasEdge,
  WorkflowEdgeDirectionMarker,
  workflowEdgeMarkerId,
} from './WorkflowEdgeDirectionMarker'
import {
  resolveWorkflowEdgeVisualStyle,
} from './workflowEdgeVisuals'
import { WORKFLOW_EDGE_ROUTE_OFFSET } from '../workflowNodeGeometry'
import { useWorkflowEdgeRoute } from './useWorkflowEdgeRoute'
import { useCanvasEdgeExecutionState } from './useCanvasEdgeExecutionState'
import { EdgeSignals } from './EdgeSignals'

function inferType(sourceHandle?: string | null, targetHandle?: string | null) {
  if (sourceHandle && sourceHandle.startsWith('out-')) return sourceHandle.slice(4)
  if (targetHandle && targetHandle.startsWith('in-')) return targetHandle.slice(3)
  return 'any'
}

type TypedCanvasEdge = Edge<Record<string, unknown>, 'typed'>

const TypedEdge = React.memo(function TypedEdge(props: EdgeProps<TypedCanvasEdge>) {
  const explicitEdgeType = typeof props.data?.edgeType === 'string' ? props.data.edgeType : null
  const t = explicitEdgeType || inferType(props.sourceHandleId, props.targetHandleId)
  const { edgeStyle, isLight } = useEdgeVisuals(t)
  const emphasized = useEdgeEmphasis(props.source, props.target, Boolean(props.selected))
  // 重画布降级：拉远到 overview 尺度时，仅跳过删除按钮的 label 子树——这个尺度下
  // 既看不清也点不中。连线始终走贝塞尔曲线（曲线计算本身廉价，不参与降级）。
  const degraded = React.useContext(CanvasLODContext)
  const isWorkflowEdge = isWorkflowCanvasEdge(props.sourceHandleId, props.targetHandleId)
  const executionState = useCanvasEdgeExecutionState(props.source, props.target, isWorkflowEdge)
  const workflowMarkerId = isWorkflowEdge ? workflowEdgeMarkerId(props.id) : null
  const renderedEdgeStyle = isWorkflowEdge
    ? {
        ...edgeStyle,
        ...resolveWorkflowEdgeVisualStyle({
          isLight,
          active: Boolean(props.selected),
          executionState,
        }),
      }
    : edgeStyle
  const markerColor = typeof renderedEdgeStyle.stroke === 'string' ? renderedEdgeStyle.stroke : 'currentColor'
  const workflowRoute = useWorkflowEdgeRoute({
    enabled: isWorkflowEdge,
    edgeId: props.id,
    sourceId: props.source,
    targetId: props.target,
    sourceX: props.sourceX,
    sourceY: props.sourceY,
    sourcePosition: props.sourcePosition,
    targetX: props.targetX,
    targetY: props.targetY,
    targetPosition: props.targetPosition,
    routeOffset: WORKFLOW_EDGE_ROUTE_OFFSET,
  })

  const [edgePath, labelX, labelY] = workflowRoute
    ? [workflowRoute.path, workflowRoute.labelX, workflowRoute.labelY]
    : getBezierPath({
        sourceX: props.sourceX,
        sourceY: props.sourceY,
        sourcePosition: props.sourcePosition,
        targetX: props.targetX,
        targetY: props.targetY,
        targetPosition: props.targetPosition,
        curvature: 0.35,
      })

  return (
    <>
      {workflowMarkerId ? (
        <WorkflowEdgeDirectionMarker markerId={workflowMarkerId} color={markerColor} />
      ) : null}
      <BaseEdge
        className={`tc-quiet-edge ${emphasized ? 'tc-edge-emphasized' : ''} typed-edge-path typed-edge-path--${executionState}${isWorkflowEdge ? ' typed-edge-path--workflow' : ''}`}
        id={props.id}
        path={edgePath}
        // strokeWidth 恒取 edgeStyle：历史边持久化过 defaultEdgeOptions 的 strokeWidth:2，
        // 不强制会新旧边粗细不一；选中/过滤高亮只经 props.style 动 opacity/stroke 色，不受影响。
        style={{ ...renderedEdgeStyle, ...(props.style || {}), strokeWidth: renderedEdgeStyle.strokeWidth }}
        markerEnd={props.markerEnd ?? (workflowMarkerId ? `url(#${workflowMarkerId})` : undefined)}
        markerStart={props.markerStart}
        interactionWidth={props.interactionWidth}
      />
      <EdgeSignals path={edgePath} running={executionState === 'running' && !degraded}/>

    </>
  )
})

export default TypedEdge
