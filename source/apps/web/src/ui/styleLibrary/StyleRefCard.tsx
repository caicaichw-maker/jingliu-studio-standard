import React from 'react'
import { ActionIcon, Box, Skeleton, Text, UnstyledButton } from '@mantine/core'
import { IconCheck, IconTrash, IconPencil } from '@tabler/icons-react'
import { ManagedImage } from '../../domain/resource-runtime/components/ManagedImage'
import type { LlmNodePresetDto } from '../../api/server'
import { getPrimaryStyleReferenceCategoryLabel } from '../styleReferenceFacets'

export function StyleRefCard({
  preset,
  selected,
  disabled,
  onSelect,
  onDelete,
  onEdit,
}: {
  preset: LlmNodePresetDto
  selected: boolean
  disabled: boolean
  onSelect: (p: LlmNodePresetDto) => void
  onDelete?: (p: LlmNodePresetDto) => void
  onEdit?: (p: LlmNodePresetDto) => void
}) {
  const [loaded, setLoaded] = React.useState(false)
  return (
    <div className="style-library-card-slot">
    <UnstyledButton
      className="style-library-card"
      aria-label={`选择风格：${preset.title}`}
      aria-pressed={selected}
      disabled={disabled}
      title={preset.title}
      onClick={() => onSelect(preset)}
    >
      <Box
        className="style-library-card-preview"
        style={{
          position: 'relative',
          height: 112,
          borderRadius: 8,
          overflow: 'hidden',
          border: selected ? '2px solid var(--mantine-color-violet-5)' : '1px solid var(--mantine-color-gray-3)',
        }}
      >
        {preset.referenceImageUrl ? <>
          {!loaded && <Skeleton style={{ position: 'absolute', inset: 0 }} radius={0} />}
          <ManagedImage
          className="style-library-card-image"
          src={preset.referenceImageUrl}
          alt={preset.title}
          priority="visible"
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', opacity: loaded ? 1 : 0 }}
          onLoad={() => setLoaded(true)}
          />
        </> : <Box className="style-library-card-text-preview">
          <Text size="sm" lineClamp={4}>{preset.prompt}</Text>
        </Box>}
        {selected ? (
          <div
            className="style-library-card-check"
            style={{
              position: 'absolute',
              top: 6,
              left: 6,
              width: 22,
              height: 22,
              borderRadius: '50%',
              background: 'var(--mantine-color-violet-6)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <IconCheck size={14} color="white" stroke={3} />
          </div>
        ) : null}
      </Box>
      <Text className="style-library-card-title" lineClamp={1}>
        {preset.title}
      </Text>
      <Text className="style-library-card-meta" lineClamp={1}>
        {preset.scope === 'user' ? '自定义' : preset.styleReference ? getPrimaryStyleReferenceCategoryLabel(preset) : '内置'}
      </Text>
    </UnstyledButton>
    {onEdit && <ActionIcon className="style-library-card-edit" variant="default" size={28}
      aria-label={`编辑内置风格：${preset.title}`} title={`编辑「${preset.title}」提示词`} onClick={() => onEdit(preset)}>
      <IconPencil className="style-library-card-edit-icon" size={16} />
    </ActionIcon>}
    {onDelete && <ActionIcon className="style-library-card-delete" variant="default" size={28}
      aria-label={`删除风格：${preset.title}`} title={`删除「${preset.title}」`} onClick={() => onDelete(preset)}>
      <IconTrash size={16} />
    </ActionIcon>}
    </div>
  )
}
