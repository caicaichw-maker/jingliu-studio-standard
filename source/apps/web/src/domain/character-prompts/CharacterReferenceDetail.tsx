import React from 'react'
import { Button } from '@mantine/core'
import { IconArrowLeft } from '@tabler/icons-react'
import { CharacterArtwork } from './CharacterArtwork'
import type { ArtworkView, ReferenceArtwork } from './referenceArtwork'

const views = { look: '整套设定', face: '脸部', hair: '发型', outfit: '服装与配饰' } as const
const viewKeys = Object.keys(views) as ArtworkView[]

export function CharacterReferenceDetail({ title, artwork, initialView, onBack, onPick }: {
  title: string
  artwork: ReferenceArtwork
  initialView: ArtworkView
  onBack: () => void
  onPick: () => void
}): JSX.Element {
  const [view, setView] = React.useState(initialView)
  const back = React.useRef<HTMLButtonElement>(null)
  React.useEffect(() => { back.current?.focus() }, [])
  return (
    <section className="character-reference-detail" aria-label="出图效果参考">
      <header className="character-reference-detail__header">
        <Button ref={back} className="character-reference-detail__back" variant="subtle" size="compact-sm"
          leftSection={<IconArrowLeft className="character-reference-detail__back-icon" size={16} />} onClick={onBack}>返回词条</Button>
        <div className="character-reference-detail__identity">
          <h3 className="character-reference-detail__title">{title}</h3>
          <p className="character-reference-detail__source">内置生图 · 纯文字实测</p>
        </div>
      </header>
      <div className="character-reference-detail__views" role="group" aria-label="查看部位">
        {viewKeys.map(key => (
          <button type="button" key={key} className="character-prompt-composer__category" aria-pressed={view === key}
            onClick={() => setView(key)}>{views[key]}</button>
        ))}
      </div>
      <div className="character-reference-detail__stage">
        <div className={`character-reference-detail__art character-reference-detail__art--${view}`}>
          <CharacterArtwork artwork={artwork} view={view} alt={`${title} · ${views[view]}效果参考`} expanded />
        </div>
      </div>
      <div className="character-prompt-composer__actions">
        <Button className="character-reference-detail__pick" onClick={onPick}>采用{initialView === 'look' ? '整套造型' : views[initialView] + '词条'}</Button>
      </div>
    </section>
  )
}
