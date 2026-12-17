import React from 'react'
import { IconArrowUpRight, IconPlus, IconLoader2 } from '@tabler/icons-react'
import { navigateNeuralPortal } from './neuralRouteTransition'
import { neuralDestinations } from './neuralGeometry'
import { NeuralHomeScene } from './NeuralHomeScene'
import { StudioBrandName } from '../../ui/brand/TapCanvasMark'
import { NovelStudioPreviewButton } from './NovelStudioPreviewButton'
import { NOVEL_STUDIO_PAUSED } from '../novelStudioAvailability'
export function NeuralHome({ busy, onCreate }: { busy: boolean; onCreate: () => void }): JSX.Element {
  const navigate = (event: React.MouseEvent<HTMLAnchorElement>, href: string): void => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    event.preventDefault(); navigateNeuralPortal(href)
  }
  return <section className="ming-neural-home" aria-label="创作入口">
    <header className="ming-neural-home__header"><h1 className="ming-neural-home__title">你好，今天想要创作什么？</h1><button className="ming-neural-home__create" type="button" aria-label="新建项目创作" disabled={busy} onClick={onCreate}>{busy ? <IconLoader2 className="ming-neural-home__loader" size={16}/> : <IconPlus className="ming-neural-home__plus" size={16}/>}<span className="ming-neural-home__create-text">新建项目</span></button></header>
    <NeuralHomeScene/>
    <div className="ming-neural-home__identity"><StudioBrandName className="ming-neural-home__name" showTv={false}/><span className="ming-neural-home__caption">你的创作，从这里连接</span></div>
    <nav className="ming-neural-home__destinations" aria-label="球体导航">
      {neuralDestinations.map((destination, index) => {
        const props = {
          className: 'ming-neural-home__destination',
          'data-neural-home-node': index,
          style: { left: `${destination.x * 100}%`, top: `${destination.y * 100}%` },
        }
        const label = <><span className="ming-neural-home__hit"/><strong className="ming-neural-home__label">{destination.label}<IconArrowUpRight size={15} aria-hidden="true"/></strong><span className="ming-neural-home__detail">{destination.key === 'novels' && NOVEL_STUDIO_PAUSED ? '测试中 · 稍后开放' : destination.detail}</span></>
        return destination.key === 'novels' && NOVEL_STUDIO_PAUSED
          ? <NovelStudioPreviewButton key={destination.key} {...props}>{label}</NovelStudioPreviewButton>
          : <a key={destination.key} {...props} href={destination.href} onClick={event => navigate(event, destination.href)}>{label}</a>
      })}
    </nav>
  </section>
}
