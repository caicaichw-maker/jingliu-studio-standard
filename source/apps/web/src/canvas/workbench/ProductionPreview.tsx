import React, { useState } from 'react'
import { IconArrowsMaximize, IconDownload, IconMovie, IconPhoto } from '@tabler/icons-react'
import { useUIStore } from '../../ui/uiStore'
import type { WorkbenchItem } from './workbenchModel'
import { workbenchMedia } from './WorkbenchCard'
import { SourceVideoPreview } from './SourceVideoPreview'

export function ProductionThumbnail({ item }: { item: WorkbenchItem }): JSX.Element {
  if (item.imageUrl) return <img src={item.imageUrl} alt="" loading="lazy"/>
  if (item.videoUrl) return <video src={item.videoUrl + '#t=0.1'} muted preload="metadata" aria-hidden/>
  return item.category === 'video' ? <IconMovie size={24} stroke={1.3}/> : <IconPhoto size={24} stroke={1.3}/>
}

export function ProductionPreview({ item, source, pending }: { item: WorkbenchItem | null; source: WorkbenchItem | null; pending: boolean }): JSX.Element {
  const [original, setOriginal] = useState(false)
  const current = original && source ? source : item ?? source
  const media = current ? workbenchMedia(current) : null
  return <section className="production-preview" aria-label="作品预览">
    <header><strong title={item?.label}>{item?.label || source?.label || '作品预览'}</strong><div>
      {source && item && source.id !== item.id && <div className="production-segmented"><button type="button" aria-pressed={original} onClick={() => setOriginal(true)}>原片</button><button type="button" aria-pressed={!original} onClick={() => setOriginal(false)}>当前成果</button></div>}
      {media && <><a href={media.url} target="_blank" rel="noreferrer" download aria-label="下载当前成果" title="下载 / 打开原文件"><IconDownload size={16}/></a><button type="button" aria-label="全屏预览" onClick={() => useUIStore.getState().openPreview({ ...media, name: current!.label })}><IconArrowsMaximize size={16}/></button></>}
    </div></header>
    <div className="production-screen">
      {current?.videoUrl ? current.id === source?.id ? <SourceVideoPreview key={current.videoUrl} url={current.videoUrl} name={current.label}/> : <video key={current.videoUrl} src={current.videoUrl} controls playsInline preload="metadata" aria-label={`成果预览：${current.label}`}/>
        : current?.imageUrl ? <img src={current.imageUrl} alt={current.label}/>
          : current?.audioUrl ? <audio src={current.audioUrl} controls/>
            : current?.text && !(current.canGenerate && !current.hasResult) ? <article className="production-document">{current.text}</article>
              : <div className="production-empty"><IconMovie size={40} stroke={1.1}/><h2>{pending || current?.busy ? '正在生成' : current ? '等待生成成果' : '开始你的制作'}</h2><p>{pending || current?.busy ? '任务继续运行，可以切换素材或准备下一批。' : current ? '在右侧编辑提示词、选用参考图片，然后生成。' : '上传原片和可选资料，或从项目素材开始。'}</p></div>}
    </div>
    <div className="production-preview-meta"><span>{current?.busy || pending ? '任务进行中' : media ? '已有成果' : '内容准备'}{current?.durationSeconds && current.id !== source?.id ? ` · ${current.durationSeconds} 秒` : ''}</span>{item && <span>{item.label}</span>}</div>
  </section>
}
