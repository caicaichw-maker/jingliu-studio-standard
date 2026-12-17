export type WorkflowReferenceKind = 'skill' | 'knowledge'

export type WorkflowReferenceState = 'available'

export type WorkflowReferenceVisualState = WorkflowReferenceState | 'actual' | 'running'

export const resolveWorkflowReferenceVisualState = ({
  actualReadCount,
  referenceState,
  targetExecutionState,
}: {
  actualReadCount: number
  referenceState: WorkflowReferenceState
  targetExecutionState: string
}): WorkflowReferenceVisualState => {
  if (referenceState === 'available' && targetExecutionState === 'running') {
    return 'running'
  }
  if (actualReadCount > 0) return 'actual'
  return referenceState
}

export const resolveWorkflowReferenceEdgeStyle = ({
  kind,
  referenceState,
  visualState,
  actualReadCount = 0,
}: {
  kind: WorkflowReferenceKind
  referenceState: WorkflowReferenceState
  visualState: WorkflowReferenceVisualState
  actualReadCount?: number
}) => {
  const stroke = visualState === 'running'
    ? 'var(--tc-edge-running, #bba4e6)'
    : 'var(--tc-edge-idle, #70667e)'

  return {
    stroke,
    strokeWidth: visualState === 'running' ? 1.8 : 1.4,
    opacity: visualState === 'actual' || visualState === 'running'
      ? 1
      : 0.9,
    strokeDasharray: visualState === 'actual' || actualReadCount > 0
      ? undefined
      : visualState === 'running' ? '8 5' : '6 5',
    vectorEffect: 'non-scaling-stroke' as const,
  }
}
