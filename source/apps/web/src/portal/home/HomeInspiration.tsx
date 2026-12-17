import React from 'react'
import { ActionIcon, Modal } from '@mantine/core'
import { IconArrowUpRight, IconCopy, IconPhoto, IconSparkles, IconTrash, IconPencil } from '@tabler/icons-react'
import { useAuth } from '../../auth/store'
import { ManagedImage } from '../../domain/resource-runtime/components/ManagedImage'
import { useHomeInspiration, type HomeInspirationItem, type InspirationKind } from './useHomeInspiration'
import { CustomStyleForm } from '../../ui/styleLibrary/CustomStyleForm'
import { DeleteStyleDialog } from '../../ui/styleLibrary/DeleteStyleDialog'
import { BuiltInStyleEditor } from '../../ui/styleLibrary/BuiltInStyleEditor'
import { useIsAdmin } from '../../auth/isAdmin'

export function HomeInspiration({ onUse, standaloneKind }: { onUse?: (text: string) => void; standaloneKind?: InspirationKind }): JSX.Element {
  const token = useAuth(state => state.token)
  const canEditBuiltIn = useIsAdmin()
  const [kind, setKind] = React.useState<InspirationKind>(standaloneKind ?? 'prompt')
  const [expanded, setExpanded] = React.useState(Boolean(standaloneKind))
  const [preview, setPreview] = React.useState<HomeInspirationItem | null>(null)
  const [copyStatus, setCopyStatus] = React.useState('')
  const [deletion, setDeletion] = React.useState<HomeInspirationItem | null>(null)
  const [editing, setEditing] = React.useState<HomeInspirationItem | null>(null)
  const feed = useHomeInspiration(kind, token)
  const Title = standaloneKind ? 'h1' : 'h2'
  const manageStyles = standaloneKind === 'style'
  return <section className={`ming-home-inspiration${manageStyles ? ' ming-home-inspiration--styles' : ''}`} aria-label={manageStyles ? '风格库' : '灵感'}>
    <header className="ming-home-section-heading"><Title className="ming-home-section-title">{standaloneKind === 'style' ? '风格库' : '灵感'}</Title>
      {!standaloneKind && <div className="ming-home-tabs" role="tablist" aria-label="灵感分类">{([{ value: 'prompt', label: '提示词' }, { value: 'style', label: '风格库' }] as const).map(tab => <button className="ming-home-tab" type="button" role="tab" id={`home-${tab.value}-tab`} aria-selected={kind === tab.value} aria-controls="home-inspiration-panel" key={tab.value} onClick={() => { setKind(tab.value); setExpanded(false) }}>{tab.label}</button>)}</div>}
      {!standaloneKind && feed.items.length > 4 && <button className="ming-home-text-button ming-home-section-more" type="button" onClick={() => setExpanded(current => !current)}>{expanded ? '收起' : `查看全部 ${feed.items.length}`}<IconArrowUpRight className="ming-home-icon" size={15} /></button>}
    </header>
    {manageStyles && <CustomStyleForm initialPrompt="" onSaved={feed.reload} />}
    <div className="ming-home-inspiration__panel" id="home-inspiration-panel" role={standaloneKind ? 'region' : 'tabpanel'} aria-label={standaloneKind ? '风格列表' : undefined} aria-labelledby={standaloneKind ? undefined : `home-${kind}-tab`} aria-busy={feed.loading}>
      {feed.error && <div className="ming-home-inline-error" role="alert"><span className="ming-home-error-text">{feed.error}</span><button className="ming-home-text-button" type="button" onClick={feed.reload}>重新加载</button></div>}
      {feed.loading ? <p className="ming-home-empty" role="status">正在读取{kind === 'prompt' ? '提示词' : '风格库'}…</p> : <div className={`ming-home-inspiration__grid${expanded ? ' is-expanded' : ''}`} data-count={Math.min(feed.items.length, 4)}>
        {(expanded ? feed.items : feed.items.slice(0, 4)).map((item, index) => <div className="ming-home-inspiration-card-slot" key={item.id}>
          <button className={`ming-home-inspiration-card${index === 0 ? ' is-featured' : ''}`} type="button" onClick={() => { setPreview(item); setCopyStatus('') }} aria-label={`预览${kind === 'prompt' ? '提示词' : '风格'}：${item.title}`}>
          <span className="ming-home-inspiration-card__visual">
            {item.media ? item.media.kind === 'image' || item.media.thumbnail ? <ManagedImage className="ming-home-inspiration-card__image" src={item.media.thumbnail || item.media.url} alt={item.title} priority="visible" /> : <video className="ming-home-inspiration-card__video" src={item.media.url} muted playsInline preload="metadata" /> : <span className="ming-home-inspiration-card__excerpt"><span className="ming-home-inspiration-card__excerpt-icon">{kind === 'style' ? <IconPhoto className="ming-home-icon" size={22} /> : <IconSparkles className="ming-home-icon" size={22} />}</span><span className="ming-home-inspiration-card__text">{item.prompt || item.description || item.title}</span></span>}
            <span className="ming-home-inspiration-card__badge">{item.media?.kind === 'video' ? '视频提示词' : kind === 'style' ? '风格参考' : '提示词'}</span>
          </span>
          <span className="ming-home-inspiration-card__caption"><strong className="ming-home-inspiration-card__title">{item.title}</strong><span className="ming-home-inspiration-card__source">{item.source}<IconArrowUpRight className="ming-home-icon" size={14} /></span></span>
          </button>
          {manageStyles && item.personalPresetId && <ActionIcon className="style-library-card-delete" variant="default" size={28}
            aria-label={`删除风格：${item.title}`} title={`删除「${item.title}」`}
            onClick={() => setDeletion(item)}><IconTrash size={16} /></ActionIcon>}
          {manageStyles && canEditBuiltIn && item.basePresetId && <ActionIcon className="style-library-card-edit" variant="default" size={28}
            aria-label={`编辑内置风格：${item.title}`} title={`编辑「${item.title}」提示词`}
            onClick={() => setEditing(item)}><IconPencil className="style-library-card-edit-icon" size={16} /></ActionIcon>}
        </div>)}
        {feed.items.length === 0 && <p className="ming-home-empty">{kind === 'style' ? '暂无风格，可添加自己的风格。' : '暂无提示词内容。'}</p>}
      </div>}
    </div>
    <Modal className="ming-home-preview" opened={preview !== null} onClose={() => setPreview(null)} title={preview?.title} size="lg" centered>
      {preview && <div className="ming-home-preview__body">
        {preview.media && (preview.media.kind === 'video' ? <video className="ming-home-preview__media" src={preview.media.url} poster={preview.media.thumbnail || undefined} controls playsInline preload="metadata" /> : <ManagedImage className="ming-home-preview__media" src={preview.media.url} alt={preview.title} priority="visible" />)}
        {preview.description && <p className="ming-home-preview__description">{preview.description}</p>}
        <pre className="ming-home-preview__text">{preview.prompt || '该素材未附提示词。'}</pre>
        <div className="ming-home-preview__actions">{onUse && <button className="ming-home-primary" type="button" disabled={!preview.prompt} onClick={() => { onUse(preview.prompt); setPreview(null) }}>加入创意</button>}<button className="ming-home-text-button" type="button" disabled={!preview.prompt} onClick={() => { void navigator.clipboard.writeText(preview.prompt).then(() => setCopyStatus('已复制提示词')).catch((error: unknown) => setCopyStatus(`复制失败：${error instanceof Error ? error.message : String(error)}`)) }}><IconCopy className="ming-home-icon" size={16} />复制提示词</button>{preview.href && <a className="ming-home-text-button" href={preview.href}>打开完整提示词<IconArrowUpRight className="ming-home-icon" size={15} /></a>}</div>
        {copyStatus && <p className="ming-home-preview__status" role="status">{copyStatus}</p>}
      </div>}
    </Modal>
    {deletion?.personalPresetId && <DeleteStyleDialog preset={{ id: deletion.personalPresetId, title: deletion.title, scope: 'user' }} selected={false} onClose={() => setDeletion(null)} onDeleted={() => {
      setDeletion(null)
      feed.reload()
    }} />}
    {editing?.basePresetId && <BuiltInStyleEditor key={editing.basePresetId} preset={{ id: editing.basePresetId, title: editing.title }}
      onClose={() => setEditing(null)} onSaved={() => { setEditing(null); setPreview(null); feed.reload() }} />}
  </section>
}
