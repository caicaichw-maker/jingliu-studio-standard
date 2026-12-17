import React from 'react'
import type { ProDraft } from '../../../../../packages/schemas/novel-pro'
import { proCandidatePreview } from './proPreview'
import { useProTextReveal } from './useProTextReveal'

export function NovelProLiveText({draft}:{draft:ProDraft}):JSX.Element|null {
  const attempt = draft.attempts.at(-1)
  const text = React.useMemo(() => proCandidatePreview(attempt?.candidate ?? '', draft.stage !== 'script'), [attempt?.candidate,draft.stage])
  const shown = useProTextReveal(text, draft.status === 'running', attempt?.id ?? '')
  if (!attempt || !['running', 'failed'].includes(draft.status)) return null
  return <article className="ming-production-reply novel-pro-live" aria-label="正在返回的正文" aria-busy={draft.status === 'running'}>
    <header><strong>{draft.stage === 'script' ? '可阅读剧本' : draft.stage === 'assets' ? '资产规划与提示词' : '分镜与视频提示词'}</strong><span>{draft.status === 'running' ? shown ? '正在接收' : '等待模型返回正文' : '未完成正文已保留'}</span></header>
    {shown && <div className="novel-pro-live-text">{shown}</div>}
  </article>
}
