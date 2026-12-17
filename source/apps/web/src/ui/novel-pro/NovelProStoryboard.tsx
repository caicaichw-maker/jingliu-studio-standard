import React from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { ProStoryboard } from '../../../../../packages/schemas/novel-pro'

/** Render the authored prompts themselves; the overview is only navigation. */
export function NovelProStoryboard({ value }: { value: ProStoryboard }): JSX.Element {
  return <article className="ming-production-reply" aria-label="完整分镜提示词">
    <header><strong>分镜与视频提示词</strong><span>{value.shots.length} 组 · 已保存</span></header>
    {value.content && <details className="novel-pro-storyboard-overview"><summary>查看分镜概览</summary><div className="novel-pro-markdown"><ReactMarkdown remarkPlugins={[remarkGfm]}>{value.content}</ReactMarkdown></div></details>}
    {value.shots.map((shot, index) => <section className="novel-pro-shot" key={shot.id} aria-label={`第${index + 1}组：${shot.label}`}>
      <div className="novel-pro-shot-heading"><h4>{index + 1}. {shot.label}</h4><span>{shot.duration}秒</span></div>
      <div className="novel-pro-shot-prompt">{shot.prompt}</div>
    </section>)}
  </article>
}
