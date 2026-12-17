import React from 'react'
import { Button, Menu } from '@mantine/core'
import { IconCheck, IconChevronDown, IconRefresh } from '@tabler/icons-react'
import './NodeParameterSurface.css'

export type NodeModelMenuProps = {
  label: string
  selectedValue?: string
  options: ReadonlyArray<{ value: string; label: string }>
  loading?: boolean
  error?: Error | null
  disabled?: boolean
  chipStyle: React.CSSProperties
  valueStyle: React.CSSProperties
  onChange: (value: string) => void
  onReload?: () => void
}

/** Keep model selection reachable even while the live catalog is empty or unavailable. */
export function NodeModelMenu({
  label, selectedValue, options, loading = false, error = null, disabled = false,
  chipStyle, valueStyle, onChange, onReload,
}: NodeModelMenuProps): JSX.Element {
  return (
    <Menu withinPortal position="bottom-start" width={300}>
      <Menu.Target>
        <Button
          className="control-chips-button control-chips-menu--model"
          type="button"
          variant="transparent"
          radius={0}
          size="compact-sm"
          disabled={disabled}
          aria-label="选择生成模型"
          title={`选择模型 · ${label}`}
          rightSection={<IconChevronDown size={12} />}
          style={{ ...chipStyle, minWidth: 92, maxWidth: 220, flexShrink: 1 }}
        >
          <span className="control-chips-value" style={valueStyle}>
            {options.length > 0 ? label : '选择模型'}
          </span>
        </Button>
      </Menu.Target>
      <Menu.Dropdown className="control-chips-menu-dropdown tc-node-parameter-surface">
        <Menu.Label>生成模型</Menu.Label>
        {loading ? (
          <Menu.Label>正在读取模型列表…</Menu.Label>
        ) : null}
        {error ? (
          <Menu.Label style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}>
            模型目录加载失败：{error.message}
          </Menu.Label>
        ) : !loading && options.length === 0 ? (
          <Menu.Label style={{ whiteSpace: 'normal' }}>
            暂无可用模型，请在「模型连接」中添加并启用对应用途的连接。
          </Menu.Label>
        ) : null}
        {options.map(option => (
          <Menu.Item
            className="control-chips-menu-item"
            key={option.value}
            aria-current={option.value === selectedValue || undefined}
            rightSection={option.value === selectedValue ? <IconCheck size={15} aria-hidden="true" /> : undefined}
            onClick={() => onChange(option.value)}
            style={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}
          >
            {option.label}
          </Menu.Item>
        ))}
        {onReload && (
          <>
            <Menu.Divider />
            <Menu.Item
              leftSection={<IconRefresh size={14} />}
              disabled={loading}
              onClick={onReload}
            >
              重新加载模型列表
            </Menu.Item>
          </>
        )}
      </Menu.Dropdown>
    </Menu>
  )
}
