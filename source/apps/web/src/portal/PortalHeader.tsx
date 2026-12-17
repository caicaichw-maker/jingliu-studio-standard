import React from 'react'
import { LicenseAvatar } from './account/LicenseAvatar'
import {
  IconBraces,
  IconFolders,
  IconHome,
  IconSettings,
} from '@tabler/icons-react'
import { STUDIO_BRAND } from '../config/studioBrand'
import { TapCanvasWordmark } from '../ui/brand/TapCanvasMark'
import { spaNavigate } from '../utils/spaNavigate'
import { preloadPortalRoute } from './portalRouteModules'

const ModelSettingsModal = React.lazy(() => import('../ui/local-models/ModelSettingsModal'))

export type PortalRoute = 'home' | 'prompts' | 'projects' | 'skills'

type PortalHeaderProps = {
  active: PortalRoute
  onNavigate?: (href: string) => void
  onRequestLogin?: () => void
}

const NAV_ITEMS: ReadonlyArray<{
  key: PortalRoute | 'projects'
  label: string
  href: string
  icon: typeof IconHome
}> = [
  { key: 'home', label: '主页', href: '/', icon: IconHome },
  { key: 'prompts', label: '提示词', href: '/prompts', icon: IconBraces },
  { key: 'projects', label: '我的项目', href: '/canvas', icon: IconFolders },
]

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void | Promise<void>) => { finished: Promise<void> }
}

function navigatePortal(href: string): void {
  if (typeof document === 'undefined') return
  const startViewTransition = (document as ViewTransitionDocument).startViewTransition
  if (!startViewTransition) {
    spaNavigate(href)
    return
  }
  startViewTransition.call(document, () => {
    spaNavigate(href)
  })
}

export function PortalHeader({ active, onNavigate, onRequestLogin }: PortalHeaderProps): JSX.Element {
  const [settingsOpen, setSettingsOpen] = React.useState(false)

  React.useEffect(() => {
    if (onNavigate) return
    const onPointerDown = (event: PointerEvent): void => {
      if (!(event.target instanceof Element)) return
      const interactive = event.target.closest('button, a, [role="button"]')
      if (!interactive || interactive.hasAttribute('disabled')) return
      const feedback = document.createElement('span')
      feedback.className = 'tc-portal-click-feedback'
      feedback.style.left = `${event.clientX}px`
      feedback.style.top = `${event.clientY}px`
      document.body.append(feedback)
      feedback.addEventListener('animationend', () => feedback.remove(), { once: true })
    }
    document.addEventListener('pointerdown', onPointerDown, { passive: true })
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [onNavigate])

  const navigate = React.useCallback((href: string): void => {
    if (onNavigate) {
      onNavigate(href)
      return
    }
    navigatePortal(href)
  }, [onNavigate])

  return (
    <>
      <header className="neo-portal-header">
        <button className="neo-portal-brand" type="button" aria-label={`${STUDIO_BRAND.name} 首页`} onClick={() => navigate('/')}>
          <TapCanvasWordmark
            className="neo-portal-brand__wordmark"
            markClassName="neo-portal-brand__logo"
            nameClassName="neo-portal-brand__name"
            markSize={27}
          />
        </button>

        <nav className="neo-portal-nav" aria-label="主导航">
          {NAV_ITEMS.map((item) => {
            const ItemIcon = item.icon
            const selected = item.key === active
            return (
              <button
                key={item.key}
                className={`neo-portal-nav__item${selected ? ' is-active' : ''}`}
                type="button"
                aria-current={selected ? 'page' : undefined}
                onPointerEnter={() => {
                  void preloadPortalRoute(item.key).catch((error: unknown) => {
                    console.error(`[portal] failed to prefetch ${item.key}`, error)
                  })
                }}
                onFocus={() => {
                  void preloadPortalRoute(item.key).catch((error: unknown) => {
                    console.error(`[portal] failed to prefetch ${item.key}`, error)
                  })
                }}
                onClick={() => navigate(item.href)}
              >
                <ItemIcon className="neo-portal-nav__icon" size={15} stroke={1.8} />
                <span className="neo-portal-nav__label">{item.label}</span>
              </button>
            )
          })}
        </nav>

        <div className="neo-portal-header__actions">
            <button
              className="neo-portal-header__admin"
              type="button"
              aria-label="设置"
              onClick={() => setSettingsOpen(true)}
            >
              <IconSettings className="neo-portal-header__admin-icon" size={15} stroke={1.8} />
              <span className="neo-portal-header__admin-label">设置</span>
            </button>
            <LicenseAvatar />
        </div>
      </header>
      {settingsOpen ? (
        <React.Suspense fallback={null}>
          <ModelSettingsModal opened onClose={() => setSettingsOpen(false)} />
        </React.Suspense>
      ) : null}
    </>
  )
}
