import React from 'react'
import { Popover } from '@mantine/core'
import { IconArrowUp, IconMicrophone, IconPlus, IconSparkles, IconX } from '@tabler/icons-react'
import type { AgentSkillDto } from '../../api/server'
import { useSkillLibraryData } from '../../ui/skills/useSkillLibraryData'
import { SkillPickerPopover } from '../../ui/chat/SkillPickerPopover'
import { useVoiceInput } from '../../ui/chat/useVoiceInput'
import { HomeModelControl } from './HomeModelControl'

const SkillLibraryDialog = React.lazy(() => import('../../ui/skills/SkillLibraryDialog').then(module => ({ default: module.SkillLibraryDialog })))

export function HomeComposer({ prompt, onChange, busy, onSubmit, inputRef, purpose = 'project' }: {
  prompt: string; onChange: (text: string) => void; busy: boolean; onSubmit: (skills: string[]) => void
  inputRef: React.RefObject<HTMLTextAreaElement>
  purpose?: 'project' | 'novel'
}): JSX.Element {
  const library = useSkillLibraryData()
  const [selectedIds, setSelectedIds] = React.useState<string[]>([])
  const [libraryOpen, setLibraryOpen] = React.useState(false)
  const [error, setError] = React.useState('')
  const fileInput = React.useRef<HTMLInputElement>(null)
  React.useEffect(() => { if (purpose === 'project') void library.load() }, [library.load, purpose])
  const selected = library.officialSkills.filter(skill => selectedIds.includes(skill.id))
  const toggle = (skill: AgentSkillDto): void => setSelectedIds(current => {
    if (current.includes(skill.id)) return current.filter(id => id !== skill.id)
    if (current.length >= 5) { setError('最多选择 5 个技能，请先移除一个。'); return current }
    setError(''); return [...current, skill.id]
  })
  const voice = useVoiceInput({ getBaseText: () => prompt, onText: onChange, onError: setError, disabled: busy })
  return <section className="ming-home-composer-area" aria-label={purpose === 'novel' ? '小说写作输入' : '创意输入'}>
    <form className={`ming-home-composer${voice.isListening ? ' is-listening' : ''}`} onSubmit={event => { event.preventDefault(); if (prompt.trim() && !busy) onSubmit(selected.map(skill => skill.key)) }}>
      <div className="ming-home-composer__body">
        <button className="ming-home-composer__attach" type="button" aria-label="添加文字素材" title="导入 TXT 或 Markdown 正文" disabled={busy} onClick={() => fileInput.current?.click()}><IconPlus className="ming-home-icon" size={22} /></button>
        <input className="ming-home-composer__file" ref={fileInput} type="file" accept=".txt,.md,text/plain,text/markdown" aria-label="选择文字素材" onChange={event => {
          const file = event.currentTarget.files?.[0]; event.currentTarget.value = ''
          if (!file) return
          if (file.size > 1024 * 1024) { setError('文字素材请控制在 1 MB 内。'); return }
          void file.text().then(text => { onChange([prompt, `【${file.name}】\n${text}`].filter(Boolean).join('\n\n')); inputRef.current?.focus() }).catch((cause: unknown) => setError(`读取素材失败：${cause instanceof Error ? cause.message : String(cause)}`))
        }} />
        <div className="ming-home-composer__writing">
          {selected.length > 0 && <div className="ming-home-composer__selected" aria-label="已选择技能">{selected.map(skill => <button className="ming-home-selected-skill" type="button" key={skill.id} disabled={busy} aria-label={`移除技能：${skill.name}`} onClick={() => toggle(skill)}><span className="ming-home-selected-skill__name">{skill.name}</span><IconX className="ming-home-icon" size={12} /></button>)}</div>}
          <textarea className="ming-home-composer__input" ref={inputRef} value={prompt} onChange={event => onChange(event.currentTarget.value)} disabled={busy} rows={3} aria-label="描述你的创意" placeholder={purpose === 'novel' ? '描述你的小说构思，或添加文字素材，开始创作' : '描述你的创意，或添加文字素材，让miim陪你开始创作'} />
        </div>
      </div>
      <div className="ming-home-composer__toolbar">
        <span className="ming-home-composer__mode"><IconSparkles className="ming-home-icon" size={16} />Agent 模式</span>
        <HomeModelControl busy={busy} />
        {purpose === 'novel' ? <Popover position="top-start" width={260} shadow="md"><Popover.Target><button className="ming-home-composer__tool" type="button" aria-label="小说专用技能" title="小说专用技能"><IconSparkles className="ming-home-icon" size={18}/></button></Popover.Target><Popover.Dropdown className="novel-skill-popover"><strong className="novel-skill-popover__title">小说专用技能</strong><p className="novel-skill-popover__empty">暂无小说专用技能。后续可单独导入写作 Skill。</p></Popover.Dropdown></Popover> : <SkillPickerPopover selectionMode="multiple" selectedSkillIds={selectedIds} disabled={busy} error={library.error} loading={library.loading} skills={library.officialSkills} onManage={() => setLibraryOpen(true)} onRefresh={library.load} onSelect={id => { const skill = library.officialSkills.find(item => item.id === id); if (skill) toggle(skill); else setError('该技能当前不可用，请刷新技能库。') }} position="bottom-start" triggerClassName="ming-home-composer__tool" triggerIconClassName="ming-home-icon" />}
        <button className={`ming-home-composer__tool${voice.isListening ? ' is-active' : ''}`} type="button" disabled={busy} aria-label={voice.isListening ? '停止语音输入' : '语音输入'} aria-pressed={voice.isListening} onClick={voice.toggle}><IconMicrophone className="ming-home-icon" size={18} /></button>
        <button className="ming-home-composer__send" type="submit" aria-label={purpose === 'novel' ? '发送写作要求' : '发送创意并创建画布'} disabled={busy || !prompt.trim()}><IconArrowUp className="ming-home-icon" size={21} /></button>
      </div>
    </form>
    {error && <p className="ming-home-inline-error" role="alert">{error}</p>}
    {libraryOpen && <React.Suspense fallback={<p className="ming-home-muted" role="status">正在打开技能库…</p>}><SkillLibraryDialog opened onClose={() => setLibraryOpen(false)} data={library} selectedOfficialIds={selectedIds} onToggleOfficial={toggle} selectionMode="multiple" /></React.Suspense>}
  </section>
}
