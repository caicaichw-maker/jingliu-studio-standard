import React from 'react'
import { IconHome, IconFolders, IconSparkles, IconBraces, IconBook, IconLayoutSidebarLeftCollapse, IconLayoutSidebarLeftExpand, IconPlus, IconSettings } from '@tabler/icons-react'
import { TapCanvasWordmark } from '../../ui/brand/TapCanvasMark'
import { spaNavigate } from '../../utils/spaNavigate'
import type { PortalSidebarPage } from '../portalSidebarStore'
import { NovelStudioPreviewButton } from '../neural/NovelStudioPreviewButton'
import { NOVEL_STUDIO_PAUSED } from '../novelStudioAvailability'

const navigation = [
  { href: '/', label: '主页', Icon: IconHome },
  { href: '/canvas', label: '我的项目', Icon: IconFolders },
  { href: '/novels', label: '小说创作室', Icon: IconBook },
  { href: '/styles', label: '风格库', Icon: IconSparkles },
  { href: '/prompts', label: '提示词', Icon: IconBraces },
] as const
const ModelSettingsModal = React.lazy(() => import('../../ui/local-models/ModelSettingsModal'))

export function HomeSidebar({ collapsed, onToggle, busy, onCreate, active = 'home' }: {
  collapsed: boolean; onToggle: () => void; busy: boolean; onCreate: () => void; active?: PortalSidebarPage
}): JSX.Element {
  const [settingsOpen, setSettingsOpen] = React.useState(false)
  const activeHref = { home: '/', projects: '/canvas', styles: '/styles', prompts: '/prompts', novels: '/novels' }[active]
  const navigate = (event: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    if (!event.ctrlKey && !event.metaKey && !event.shiftKey && event.button === 0) { event.preventDefault(); spaNavigate(href) }
  }
  return <><aside className={`ming-home-sidebar${collapsed ? ' is-collapsed' : ''}`} aria-label="创作侧栏">
    <div className="ming-home-sidebar__brand-row">
      <a className="ming-home-sidebar__brand" href="/" aria-label="miimTV 主页" onClick={event => navigate(event, '/')}><TapCanvasWordmark className="ming-home-sidebar__wordmark" markClassName="ming-home-sidebar__mark" nameClassName="ming-home-sidebar__name" markSize={30} /></a>
      <button className="ming-home-sidebar__toggle" type="button" onClick={onToggle} aria-label={collapsed ? '展开侧栏' : '收起侧栏'} aria-expanded={!collapsed}>{collapsed ? <IconLayoutSidebarLeftExpand className="ming-home-sidebar__icon" size={19} /> : <IconLayoutSidebarLeftCollapse className="ming-home-sidebar__icon" size={19} />}</button>
    </div>
    <button className="ming-home-sidebar__create" type="button" disabled={busy} onClick={onCreate} aria-label="新建项目"><IconPlus className="ming-home-sidebar__icon" size={18} /><span className="ming-home-sidebar__label">新建项目</span></button>
    <nav className="ming-home-sidebar__links" aria-label="创作导航">
      {navigation.map(({ href, label, Icon }) => {
        const content = <><Icon className="ming-home-sidebar__icon" size={19} /><span className="ming-home-sidebar__label">{label}</span></>
        if (href === '/novels' && NOVEL_STUDIO_PAUSED) {
          return <NovelStudioPreviewButton key={href} className="ming-home-sidebar__link" aria-label={label} title={label}>{content}</NovelStudioPreviewButton>
        }
        return <a className={`ming-home-sidebar__link${href === activeHref ? ' is-active' : ''}`} key={href} href={href}
          aria-current={href === activeHref ? 'page' : undefined} aria-label={label} title={label} onClick={event => navigate(event, href)}>{content}</a>
      })}
    </nav>
    <div className="ming-home-sidebar__footer">
      <button className="ming-home-sidebar__link ming-home-sidebar__settings" type="button" aria-label="设置" title="设置" onClick={() => setSettingsOpen(true)}>
        <IconSettings className="ming-home-sidebar__icon" size={19}/><span className="ming-home-sidebar__label">设置</span>
      </button>
    </div>
  </aside>{settingsOpen && <React.Suspense fallback={null}><ModelSettingsModal opened onClose={() => setSettingsOpen(false)}/></React.Suspense>}</>
}
