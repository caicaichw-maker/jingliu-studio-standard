import React from 'react'
import { ActionIcon, Box, Button, Center, Group, Stack, Text, TextInput, Textarea, Tooltip } from '@mantine/core'
import { IconSearch, IconSparkles, IconBan, IconCheck, IconX } from '@tabler/icons-react'
import type { LlmNodePresetDto } from '../../api/server'
import { useStylePresets } from '../../hooks/useStylePresets'
import { StyleRefGrid } from './StyleRefGrid'
import { CustomStyleForm } from './CustomStyleForm'
import { DeleteStyleDialog } from './DeleteStyleDialog'
import { BuiltInStyleEditor } from './BuiltInStyleEditor'
import { useIsAdmin } from '../../auth/isAdmin'
import {
  COARSE_STYLE_CATEGORY_OPTIONS,
  filterStyleLibraryPresets,
  resolveCoarseStyleCategories,
  type CoarseStyleCategory,
} from './coarseCategory'
import type { LockedStyle } from '../../canvas/projectImageSettingsStore'

// 画布保存个人风格，制作和章节入口可直接使用本次自定义文字。
export function StyleLibraryPanel({
  selectedStyleId,
  onPickPreset,
  onPickCustom,
  onClear,
  scopeLabel = '全局',
  initialCustomText = '',
  includePresetPrompt = false,
  currentStyleName,
  requireReferenceImage = false,
  onClose,
}: {
  selectedStyleId: string | null
  onPickPreset: (lock: LockedStyle) => void
  onPickCustom?: (stylePrompt: string) => void
  onClear: () => void
  scopeLabel?: string
  includePresetPrompt?: boolean
  initialCustomText?: string
  currentStyleName?: string
  requireReferenceImage?: boolean
  onClose?: () => void
}) {
  const { basePresets, userPresets, loading, error, reload } = useStylePresets()
  const canEditBuiltIn = useIsAdmin()
  const [category, setCategory] = React.useState<CoarseStyleCategory>('all')
  const [query, setQuery] = React.useState('')
  const [customOpen, setCustomOpen] = React.useState(selectedStyleId === 'custom')
  const [customText, setCustomText] = React.useState(initialCustomText)
  const [savedPresets, setSavedPresets] = React.useState<LlmNodePresetDto[]>([])
  const [deletedIds, setDeletedIds] = React.useState<string[]>([])
  const [deletion, setDeletion] = React.useState<LlmNodePresetDto | null>(null)
  const [editing, setEditing] = React.useState<LlmNodePresetDto | null>(null)

  React.useEffect(() => {
    setCustomText(initialCustomText)
  }, [initialCustomText, selectedStyleId])

  const presets = React.useMemo(
    () => [...savedPresets, ...[...userPresets, ...basePresets].filter(preset => !savedPresets.some(saved => saved.id === preset.id))]
      .filter(preset => !deletedIds.includes(preset.id)),
    [basePresets, deletedIds, savedPresets, userPresets],
  )
  const visible = React.useMemo(
    () => filterStyleLibraryPresets({ presets, category, query }),
    [presets, category, query],
  )

  const handlePickPreset = (preset: LlmNodePresetDto) => {
    const url = preset.referenceImageUrl?.trim() || null
    if (requireReferenceImage && !url) return
    onPickPreset({
      styleId: preset.id,
      styleName: preset.title,
      referenceImageUrl: url,
      stylePrompt: includePresetPrompt || preset.scope === 'user' ? preset.prompt : '',
      category: resolveCoarseStyleCategories(preset)[0] || 'all',
    })
  }

  const handleSaved = (preset: LlmNodePresetDto) => {
    setSavedPresets(current => [preset, ...current.filter(item => item.id !== preset.id)])
    setCategory('all')
    setQuery('')
  }

  return (
    <Stack className="style-library-panel" gap="sm" style={{ width: '100%', maxWidth: '100%' }}>
      <Group className="style-library-panel-heading" justify="space-between" align="center">
        <Text className="style-library-panel-title" fw={600}>风格库</Text>
        <Group className="style-library-panel-heading-actions" gap={4} wrap="nowrap">
          <Button
            className="style-library-panel-clear"
            size="compact-sm"
            variant="subtle"
            color="gray"
            leftSection={<IconBan size={14} />}
            onClick={() => { setCustomOpen(false); onClear() }}
            disabled={!selectedStyleId}
          >
            {scopeLabel === '全局' ? '清除项目默认' : `清除${scopeLabel}风格`}
          </Button>
          {onClose ? (
            <Tooltip className="style-library-panel-close-tooltip" label="关闭" withArrow>
              <ActionIcon
                className="style-library-panel-close"
                size="sm"
                variant="subtle"
                color="gray"
                onClick={onClose}
                aria-label="关闭风格库"
              >
                <IconX className="style-library-panel-close-icon" size={15} />
              </ActionIcon>
            </Tooltip>
          ) : null}
        </Group>
      </Group>

      {currentStyleName !== undefined && (
        <Text className="style-library-secondary" title={initialCustomText || undefined}>
          {currentStyleName ? `项目默认风格 · ${currentStyleName}` : '点选下方风格可设为项目默认'}
        </Text>
      )}
      {requireReferenceImage && <Text className="style-library-secondary">当前操作需要带参考图的风格</Text>}

      {!onPickCustom && <CustomStyleForm initialPrompt={initialCustomText} onSaved={handleSaved} />}
      <Group className="style-library-panel-tabs" gap={6} wrap="wrap">
        {COARSE_STYLE_CATEGORY_OPTIONS.map((option) => (
          <Button
            key={option.key}
            size="compact-sm"
            radius="xl"
            aria-pressed={category === option.key}
            variant={category === option.key ? 'filled' : 'default'}
            color={category === option.key ? 'dark' : 'gray'}
            onClick={() => setCategory(option.key)}
          >
            {option.label}
          </Button>
        ))}
        <TextInput
          className="style-library-panel-search"
          leftSection={<IconSearch size={14} />}
          value={query}
          onChange={(e) => setQuery(e.currentTarget.value)}
          placeholder="搜索风格"
          aria-label="搜索风格"
          size="sm"
          style={{ flex: '1 1 160px', minWidth: 120 }}
        />
      </Group>

      {/* 自定义风格提示词卡：纯文字风格，无参考图。 */}
      {onPickCustom && <Box
        className="style-library-custom-card"
        style={{
          border: selectedStyleId === 'custom'
            ? '2px solid var(--mantine-color-violet-5)'
            : '1px dashed var(--mantine-color-gray-4)',
          borderRadius: 8,
          padding: customOpen ? 12 : '10px 12px',
        }}
      >
        {!customOpen ? (
          <Group
            justify="space-between"
            style={{ cursor: 'pointer' }}
            onClick={() => setCustomOpen(true)}
          >
            <Group gap={8}>
              <IconSparkles size={16} />
              <Text size="sm">自定义风格提示词</Text>
            </Group>
            {selectedStyleId === 'custom' ? <IconCheck size={16} color="var(--mantine-color-violet-6)" /> : null}
          </Group>
        ) : (
          <Stack gap={8}>
            <Group gap={8}>
              <IconSparkles size={16} />
              <Text size="sm" fw={500}>自定义风格提示词</Text>
            </Group>
            <Textarea
              value={customText}
              onChange={(e) => setCustomText(e.currentTarget.value)}
              placeholder={`用文字描述${scopeLabel}画风，如：低饱和胶片质感、柔和侧光、颗粒感、复古色调`}
              autosize
              minRows={2}
              maxRows={5}
            />
            <Group justify="flex-end" gap={8}>
              <Button size="compact-sm" variant="subtle" color="gray" onClick={() => setCustomOpen(false)}>
                取消
              </Button>
              <Button
                size="compact-sm"
                disabled={!customText.trim()}
                onClick={() => onPickCustom(customText.trim())}
              >
                锁定为{scopeLabel}风格
              </Button>
            </Group>
          </Stack>
        )}
      </Box>}

      {error && <div className="style-library-error" role="alert"><Text size="sm">{error}</Text><Button className="style-library-retry" size="compact-sm" onClick={reload}>重新加载</Button></div>}
      {visible.length > 0 ? (
        <StyleRefGrid key={`${category}:${query}:${savedPresets[0]?.id ?? ''}:${deletedIds.length}`} assets={visible} selectedId={selectedStyleId}
          onSelect={handlePickPreset} onDelete={onPickCustom ? undefined : setDeletion} onEdit={canEditBuiltIn ? setEditing : undefined} requireReferenceImage={requireReferenceImage} />
      ) : loading ? (
        <Center h={200}><Text size="sm" c="dimmed">加载风格库…</Text></Center>
      ) : !error ? (
        <Center h={200}><Text size="sm" c="dimmed">没有匹配的风格</Text></Center>
      ) : null}
      {deletion && <DeleteStyleDialog preset={deletion} selected={deletion.id === selectedStyleId}
        onClose={() => setDeletion(null)} onDeleted={id => {
          setDeletedIds(current => [...current, id])
          setSavedPresets(current => current.filter(preset => preset.id !== id))
          setDeletion(null)
        }} />}
      {editing && <BuiltInStyleEditor key={editing.id} preset={editing} onClose={() => setEditing(null)}
        onSaved={preset => { handleSaved(preset); setEditing(null); reload() }} />}
    </Stack>
  )
}
