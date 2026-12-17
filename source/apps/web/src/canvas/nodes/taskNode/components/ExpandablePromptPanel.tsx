import React from 'react'
import { createPortal } from 'react-dom'
import { Modal } from '@mantine/core'
import { NodeToolbar, Position } from '@xyflow/react'
import './ExpandablePromptPanel.css'

type PromptPanelControls = {
  expanded: boolean
  expand: () => void
  restore: () => void
  toggle: () => void
  setEscapeBlocked: (blocked: boolean) => void
}
const PromptPanelContext = React.createContext<PromptPanelControls | null>(null)
export const usePromptPanel = (): PromptPanelControls | null => React.useContext(PromptPanelContext)

/** Move one live panel between anchors; never mount a second editor or model/reference controls. */
export function ExpandablePromptPanel({ children, pickingReplacement = false }: React.PropsWithChildren<{ pickingReplacement?: boolean }>): JSX.Element {
  const [expanded, setExpanded] = React.useState(false)
  const [escapeBlocked, setEscapeBlocked] = React.useState(false)
  const [host] = React.useState(() => {
    const element = document.createElement('div')
    element.className = 'tc-prompt-panel__host'
    return element
  })
  const inlineAnchor = React.useCallback((element: HTMLDivElement | null) => {
    if (element && !expanded) element.appendChild(host)
  }, [expanded, host])
  const expandedAnchor = React.useCallback((element: HTMLDivElement | null) => {
    if (element && expanded) element.appendChild(host)
  }, [expanded, host])
  const expand = React.useCallback(() => setExpanded(true), [])
  const restore = React.useCallback(() => setExpanded(false), [])
  const toggle = React.useCallback(() => setExpanded(value => !value), [])
  const controls = React.useMemo(() => ({ expanded, expand, restore, toggle, setEscapeBlocked }), [expanded, expand, restore, toggle])
  return <PromptPanelContext.Provider value={controls}>
    <NodeToolbar className="tc-task-node__toolbar" position={Position.Bottom} align="center" isVisible={pickingReplacement ? false : undefined}>
      <div ref={inlineAnchor} className="tc-prompt-panel__inline-slot"/>
    </NodeToolbar>
    <Modal.Root opened={expanded && !pickingReplacement} onClose={restore} closeOnEscape={!escapeBlocked} keepMounted centered
      transitionProps={pickingReplacement ? { duration: 0 } : undefined}
      size="min(1120px, calc(100vw - 32px))" padding={0} yOffset={16} zIndex={500}>
      <Modal.Overlay className="tc-prompt-panel__overlay" backgroundOpacity={0.6}/>
      <Modal.Content className="tc-prompt-panel__dialog" aria-label="放大的提示词面板">
        <Modal.Body className="tc-prompt-panel__dialog-body">
          <div ref={expandedAnchor} className="tc-prompt-panel__expanded-slot"/>
        </Modal.Body>
      </Modal.Content>
    </Modal.Root>
    {createPortal(children, host)}
  </PromptPanelContext.Provider>
}
