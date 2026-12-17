import React from 'react'
import { TapCanvasMark } from '../brand/TapCanvasMark'

export function CreativeChatEmptyState({ greetingName }: { greetingName: string }): JSX.Element {
  const name = greetingName.trim()
  const greeting = name && name !== '本机工作区' ? `Hi ${name}!` : 'Hi!'

  return (
    <div className="tc-ai-chat__empty-state">
      <div className="tc-ai-chat__greeting">
        <div className="tc-ai-chat__greeting-hi">
          <TapCanvasMark className="tc-ai-chat__greeting-logo" size={24} alt="" />
          <span>{greeting}</span>
        </div>
        <h2 className="tc-ai-chat__greeting-title">今天一起创作点什么？</h2>
      </div>
    </div>
  )
}
