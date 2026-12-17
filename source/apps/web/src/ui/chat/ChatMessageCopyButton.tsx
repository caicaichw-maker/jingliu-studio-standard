import React from 'react'
import { ActionIcon, Tooltip } from '@mantine/core'
import { IconCheck, IconCopy } from '@tabler/icons-react'
import { toast } from '../toast'
import './ChatMessageCopyButton.css'

type CopyableMessage = {
  role: 'user' | 'assistant'
  content: string
  phase?: 'thinking' | 'final'
  kind?: 'progress' | 'result' | 'error'
}

export function ChatMessageCopyButton({ message }: { message: CopyableMessage }): JSX.Element | null {
  const [copied, setCopied] = React.useState(false)
  const resetTimer = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  React.useEffect(() => {
    setCopied(false)
    return () => { if (resetTimer.current) clearTimeout(resetTimer.current) }
  }, [message.content])

  if (!message.content.trim() || (message.role === 'assistant' && (message.phase !== 'final' || message.kind === 'progress'))) return null

  const copy = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('当前环境无法访问剪贴板')
      // Preserve the authored text, including Markdown/JSON and every newline.
      await navigator.clipboard.writeText(message.content)
      setCopied(true)
      if (resetTimer.current) clearTimeout(resetTimer.current)
      resetTimer.current = setTimeout(() => setCopied(false), 1800)
    } catch {
      toast('复制失败，请选中文字复制', 'error')
    }
  }

  return <div className="tc-ai-chat-bubble__copy">
    <Tooltip className="tc-ai-chat-bubble__copy-tooltip" label={copied ? '已复制' : '复制全文'} withArrow>
      <ActionIcon className="tc-ai-chat-bubble__copy-button" variant="subtle" color="gray" size={32}
        aria-label={copied ? '已复制全文' : '复制全文'} title={copied ? '已复制' : '复制全文'} onClick={() => void copy()}>
        {copied ? <IconCheck className="tc-ai-chat-bubble__copy-icon" size={16} stroke={1.8} aria-hidden="true"/>
          : <IconCopy className="tc-ai-chat-bubble__copy-icon" size={16} stroke={1.8} aria-hidden="true"/>}
      </ActionIcon>
    </Tooltip>
  </div>
}
