import React from 'react'
import { findModelOptionByIdentifier, useModelOptionsState } from '../../config/useModelOptions'
import { ChatModelControl } from '../../ui/chat/ChatModelControl'
import { readStoredChatModelValue, persistChatModelValue } from '../../ui/chat/chatModelSelection'
import { selectedModelCapabilities } from '../../ui/chat/chatModelCapabilities'
import { useChatModelSettings } from '../../ui/chat/useChatModelSettings'

export function HomeModelControl({ busy }: { busy: boolean }): JSX.Element {
  const { options, loading, error, retry } = useModelOptionsState('text')
  const [value, setValue] = React.useState(readStoredChatModelValue)
  const selected = findModelOptionByIdentifier(options, value)
  const { settings, setSettings } = useChatModelSettings()
  return <div className="ming-home-model">
    <ChatModelControl options={options.map(option => ({ value: option.value, label: option.label }))}
      value={selected?.value ?? null} placeholder={loading ? '读取模型…' : '选择模型'} disabled={busy || loading}
      capabilities={selectedModelCapabilities(selected)} settings={settings} onSettingsChange={setSettings}
      onModelChange={next => { setValue(next); persistChatModelValue(next) }} />
    {error && <button className="ming-home-model__error" type="button" onClick={retry} title={error.message}>模型加载失败，重试</button>}
  </div>
}
