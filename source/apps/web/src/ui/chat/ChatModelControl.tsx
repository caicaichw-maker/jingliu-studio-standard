import { availableThinkingLevels, type ChatModelCapabilities } from './chatModelCapabilities'
import { forwardRef, useEffect, useState } from 'react'
import { Combobox, Slider, useCombobox } from '@mantine/core'
import { IconBolt, IconCheck, IconChevronDown, IconCpu } from '@tabler/icons-react'
import { type ChatModelSettings } from './useChatModelSettings'
import './ChatModelControl.css'

type Props = {
  options: Array<{ value: string; label: string }>
  value: string | null
  placeholder: string
  disabled: boolean
  capabilities: ChatModelCapabilities
  settings: ChatModelSettings
  onModelChange: (value: string | null) => void
  onSettingsChange: (settings: ChatModelSettings) => void
}

export const ChatModelControl = forwardRef<HTMLButtonElement, Props>(function ChatModelControl({
  options, value, placeholder, disabled, capabilities, settings, onModelChange, onSettingsChange,
}, ref) {
  const [search, setSearch] = useState('')
  const combobox = useCombobox({
    onDropdownOpen: () => { combobox.focusSearchInput(); combobox.updateSelectedOptionIndex('active') },
    onDropdownClose: () => { setSearch(''); combobox.resetSelectedOption(); combobox.focusTarget() },
  })
  const { closeDropdown } = combobox
  useEffect(() => { if (disabled) closeDropdown() }, [disabled, closeDropdown])
  const visibleOptions = options.filter(option => option.label.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
  const selected = options.find((option) => option.value === value)
  const label = selected?.value === 'gpt-6-astra' ? 'GPT-6 Astra' : selected?.label ?? placeholder
  const thinkingLevels = availableThinkingLevels(capabilities)
  const level = thinkingLevels.findIndex((item) => item.value === settings.reasoningEffort)
  const fast = settings.serviceTier === 'priority'
  return (
    <Combobox store={combobox} position="top-start" width={300} zIndex={10050} shadow="md"
      onOptionSubmit={next => { if (!disabled) { onModelChange(next); combobox.closeDropdown() } }}>
      <Combobox.Target targetType="button">
        <button ref={ref} type="button" className="tc-model-control__trigger" disabled={disabled}
          aria-label="模型与思考设置" aria-expanded={combobox.dropdownOpened} aria-haspopup="listbox"
          onClick={() => combobox.toggleDropdown()}>
          <IconCpu size={14} className="tc-model-control__model-icon" aria-hidden="true" />
          <span className="tc-model-control__purpose">推理</span>
          {fast && <IconBolt size={14} className="tc-model-control__bolt" aria-hidden="true" />}
          <span className="tc-model-control__name">{label}</span>
          {selected && capabilities.reasoning && <span className="tc-model-control__level">{thinkingLevels[level]?.label ?? "请选择"}</span>}
          <IconChevronDown className="chat-model-control__icon-chevron-down" size={14} aria-hidden="true" />
        </button>
      </Combobox.Target>
      <Combobox.Dropdown className="tc-model-control__panel">
        <p className="tc-model-control__purpose-note">文字推理模型 · 使用你配置的 API；图片与视频模型在节点中选择。</p>
        <Combobox.Search aria-label="搜索模型" placeholder="搜索模型" value={search}
          onChange={event => { setSearch(event.currentTarget.value); combobox.updateSelectedOptionIndex() }} />
        <Combobox.Options className="tc-model-control__models" aria-label="模型列表">
          {visibleOptions.length ? visibleOptions.map(option => <Combobox.Option key={option.value} value={option.value}
            active={option.value === value} aria-selected={option.value === value} className="tc-model-control__option">
            <span className="tc-model-control__name" title={option.label}>{option.label}</span>
            {option.value === value && <IconCheck size={15} className="tc-model-control__check" aria-hidden="true" />}
          </Combobox.Option>) : <Combobox.Empty>没有匹配的模型</Combobox.Empty>}
        </Combobox.Options>
        {(capabilities.reasoning || capabilities.priority) && <div className="tc-model-control__settings">
        {capabilities.reasoning && <>
        <div className="tc-model-control__thinking-caption"><span className="chat-model-control__span">思考程度</span><span className="chat-model-control__span">{thinkingLevels[level]?.label ?? "请选择"}</span></div>
        <Slider thumbLabel="思考程度" min={0} max={thinkingLevels.length - 1} step={1} value={Math.max(0, level)}
          onChange={(next) => { const item = thinkingLevels[next]; if (item) onSettingsChange({ ...settings, reasoningEffort: item.value }) }}
          label={(next) => thinkingLevels[next]?.label}
          marks={thinkingLevels.map((item, index) => ({ value: index, label: item.label }))}
          className="tc-model-control__slider" size={26} thumbSize={32} />
        </>}
        {capabilities.priority && <button type="button" role="switch" aria-label="优先服务" aria-checked={fast}
          onClick={() => onSettingsChange({ ...settings, serviceTier: fast ? 'default' : 'priority' })}
          className="tc-model-control__switch">
          <span className="chat-model-control__span">优先服务</span><span className="tc-model-control__switch-track" aria-hidden="true"><span className="chat-model-control__span" /></span>
        </button>}
        </div>}
      </Combobox.Dropdown>
    </Combobox>
  )
})
