import React from 'react'
import { Button, NativeSelect, Textarea, TextInput } from '@mantine/core'
import { IconMaximize } from '@tabler/icons-react'
import { characterEras, characterFeaturePresets, characterParts, referenceLookEras, referenceLooks, type CharacterEra, type CharacterFeatures, type CharacterPart } from './catalog'
import { featureParts, readCharacterFeatures, writeCharacterFeatures } from './prompt'
import { CharacterArtwork } from './CharacterArtwork'
import { CharacterReferenceDetail } from './CharacterReferenceDetail'
import { referenceArtwork, type ReferenceArtwork } from './referenceArtwork'
import './characterPromptComposer.css'

type Category = CharacterPart | 'look'
const categories = { face: '脸部', hair: '发型', outfit: '服装与配饰', look: '参考造型' } as const
const filters = [{ value: '', label: '全部题材' }, ...Object.entries(characterEras).map(([value, label]) => ({ value, label }))]

type ReferenceDetail = {
  title: string
  artwork: ReferenceArtwork
  view: Category
  apply: () => void
}

type Props = {
  currentPrompt?: string
  applyLabel: string
  actionInsidePreview?: boolean
  onApply: (prompt: string) => void
}

export function CharacterPromptComposer({ currentPrompt = '', applyLabel, onApply, actionInsidePreview = false }: Props): JSX.Element {
  const [features, setFeatures] = React.useState<CharacterFeatures>(() => readCharacterFeatures(currentPrompt).features)
  const [category, setCategory] = React.useState<Category>('face')
  const [era, setEra] = React.useState<CharacterEra | ''>('')
  const [query, setQuery] = React.useState('')
  const [detail, setDetail] = React.useState<ReferenceDetail | null>(null)
  const container = React.useRef<HTMLDivElement>(null)
  const returnTo = React.useRef<string | null>(null)
  React.useEffect(() => {
    if (!detail && returnTo.current) {
      container.current?.querySelector<HTMLButtonElement>(`[data-reference-entry="${returnTo.current}"]`)?.focus()
      returnTo.current = null
    }
  }, [detail])
  const entries = category === 'look'
    ? referenceLooks.filter(look => !era || referenceLookEras(look).includes(era)).map(look => ({
      id: look.id, title: look.title, text: Object.values(look.features).join(' '),
      artwork: referenceArtwork[look.id],
      selected: featureParts.every(part => features[part] === look.features[part]),
      apply: () => setFeatures({ ...look.features }),
    }))
    : characterFeaturePresets.filter(preset => preset.part === category && (!era || !preset.eras || preset.eras.includes(era))).map(preset => ({
      id: preset.id, title: preset.title, text: preset.text,
      artwork: preset.referenceLookId ? referenceArtwork[preset.referenceLookId] : undefined,
      selected: features[preset.part] === preset.text,
      apply: () => setFeatures(current => ({ ...current, [preset.part]: preset.text })),
    }))
  const term = query.trim().toLocaleLowerCase()
  const visibleEntries = entries.filter(entry => [entry.title, entry.text].some(value => value.toLocaleLowerCase().includes(term)))
    .sort((left, right) => Number(Boolean(right.artwork)) - Number(Boolean(left.artwork)))
  const preview = writeCharacterFeatures(currentPrompt, features)
  const applyAction = <div className="character-prompt-composer__actions">
    <Button className="character-prompt-composer__apply" disabled={preview === currentPrompt} onClick={() => onApply(preview)}>{applyLabel}</Button>
  </div>

  return (
    <div ref={container} className="character-prompt-composer nodrag nopan nowheel">
      {detail ? (
        <CharacterReferenceDetail title={detail.title} artwork={detail.artwork} initialView={detail.view}
          onBack={() => setDetail(null)} onPick={() => { detail.apply(); setDetail(null) }} />
      ) : <>
      <div className="character-prompt-composer__layout">
        <section className="character-prompt-composer__library" aria-label="人物特征词条">
          <div className="character-prompt-composer__categories" aria-label="特征分类" role="group">
            {(Object.keys(categories) as Category[]).map(key => (
              <button className="character-prompt-composer__category" type="button" key={key} aria-pressed={category === key}
                onClick={() => { setCategory(key); setQuery('') }}>{categories[key]}</button>
            ))}
          </div>
          <div className="character-prompt-composer__filters">
            <TextInput className="character-prompt-composer__search" size="sm" aria-label="搜索人物特征" placeholder="搜索脸型、发色、服装" value={query} onChange={event => setQuery(event.currentTarget.value)} />
            <NativeSelect className="character-prompt-composer__era" size="sm" aria-label="筛选题材" data={filters} value={era} onChange={event => setEra(event.currentTarget.value as CharacterEra | '')} />
          </div>
          <div className="character-prompt-composer__entries" aria-label="可用词条">
            {visibleEntries.length === 0 && <p className="character-prompt-composer__empty">没有匹配的词条。试试其他题材或关键词。</p>}
            {visibleEntries.map(entry => {
              const artwork = entry.artwork
              return (
                <div className="character-prompt-composer__entry-row" key={entry.id} data-selected={entry.selected}>
                  {artwork && <button type="button" className="character-prompt-composer__art-button" data-reference-entry={entry.id}
                    aria-label={`查看效果参考 · ${entry.title}`} title="查看效果参考" onClick={() => {
                      returnTo.current = entry.id
                      setDetail({ title: entry.title, artwork, view: category, apply: entry.apply })
                    }}>
                    <CharacterArtwork artwork={artwork} view={category} alt="" />
                    <IconMaximize className="character-prompt-composer__art-icon" size={14} aria-hidden="true" />
                  </button>}
                  <button type="button" className="character-prompt-composer__entry" aria-label={`选择 ${entry.title}`} aria-pressed={entry.selected} onClick={entry.apply}>
                    <span className="character-prompt-composer__entry-title">{entry.title}</span>
                    <span className="character-prompt-composer__entry-source">{artwork ? '纯文字实测出图' : '待配效果图'}</span>
                    <span className="character-prompt-composer__entry-text">{entry.text}</span>
                  </button>
                </div>
              )
            })}
          </div>
        </section>
        <section className="character-prompt-composer__selection" aria-label="当前人物特征">
          {featureParts.map(part => (
            <div className="character-prompt-composer__field" key={part}>
              <Textarea className="character-prompt-composer__feature-input" size="sm" label={characterParts[part]} placeholder="从左侧选择，或直接输入" minRows={2} autosize maxRows={3}
                maxLength={600} value={features[part]} onChange={event => {
                  const value = event.currentTarget.value
                  setFeatures(current => ({ ...current, [part]: value }))
                }} />
            </div>
          ))}
          <Textarea className="character-prompt-composer__preview" size="sm" label="提示词预览" readOnly value={preview} minRows={3} maxRows={5} autosize />
          {actionInsidePreview && applyAction}
        </section>
      </div>
      {!actionInsidePreview && applyAction}
      </>}
    </div>
  )
}
