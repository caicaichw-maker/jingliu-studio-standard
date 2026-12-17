import React from 'react'
import { Button, Modal, Textarea } from '@mantine/core'
import type { NovelVisualStyle } from '../../../../../packages/schemas/novel-authoring'
import { StyleLibraryPanel } from '../styleLibrary/StyleLibraryPanel'
import { ManagedImage } from '../../domain/resource-runtime/components/ManagedImage'
import './NovelVisualStylePicker.css'

export function NovelVisualStylePicker({ value, onChange, disabled, compact = false, emptyLabel = '请选择' }: {
  value: NovelVisualStyle | null; onChange: (style: NovelVisualStyle | null) => void; disabled: boolean; compact?: boolean; emptyLabel?: string
}): JSX.Element {
  const [opened, setOpened] = React.useState(false)
  return <section className={`novel-visual-style${compact?' novel-visual-style--compact':''}`} aria-label="制作画风">
    <div className="novel-visual-style__heading"><strong className="novel-visual-style__title">{compact ? `画风：${value?.styleName || emptyLabel}` : '制作画风'}</strong>
      <Button className="novel-visual-style__choose" size="compact-sm" variant="default" disabled={disabled} onClick={() => setOpened(true)}>{value ? '更换风格' : '从风格库选择'}</Button>
    </div>
    {!compact && (value ? <div className="novel-visual-style__selection">
      {value.referenceImageUrl && <ManagedImage className="novel-visual-style__cover" src={value.referenceImageUrl} alt={value.styleName} priority="visible"/>}
      <div className="novel-visual-style__copy"><strong className="novel-visual-style__name">{value.styleName}</strong><p className="novel-visual-style__hint">应用于本次人物、场景、道具及分镜。时代与服饰沿用剧本。</p></div>
    </div> : <p className="novel-visual-style__hint">先选择画风，再准备资产和分镜。支持真人、2D、3D及自定义。</p>)}
    {!compact && value && <Textarea className="novel-visual-style__prompt" label="风格说明（可自定义修改）" value={value.stylePrompt} disabled={disabled} onChange={event => onChange({ ...value, stylePrompt: event.currentTarget.value })} autosize minRows={2} maxRows={5} maxLength={8000}/>}
    <Modal className="novel-visual-style__modal" opened={opened} onClose={() => setOpened(false)} withCloseButton={false} size="xl" centered zIndex={11000}>
      <StyleLibraryPanel selectedStyleId={value?.styleId ?? null} initialCustomText={value?.stylePrompt ?? ''} scopeLabel="本次制作" includePresetPrompt
        onPickPreset={({styleId,styleName,stylePrompt,referenceImageUrl}) => { onChange({styleId,styleName,stylePrompt,referenceImageUrl}); setOpened(false) }}
        onPickCustom={stylePrompt => { onChange({ styleId: 'custom', styleName: '自定义风格', referenceImageUrl: null, stylePrompt }); setOpened(false) }}
        onClear={() => { onChange(null); setOpened(false) }} onClose={() => setOpened(false)}/>
    </Modal>
  </section>
}
