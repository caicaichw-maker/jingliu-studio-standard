import React from 'react'
import { createTheme, mergeThemeOverrides } from '@mantine/core'
import { MantineRuntimeProvider } from '../runtime/MantineRuntimeProvider'
import { buildTapCanvasTheme } from '../theme/tapCanvasTheme'
import { useWorkbenchAppearanceStore } from '../canvas/workbench/doubao/workbenchAppearanceStore'
import { installPageMediaLifecycle } from '../utils/mediaPlayback'

const WorkbenchStudioApp = React.lazy(() => import('./WorkbenchStudioApp'))

// 镜流 Studio 专属主色调色板（Hot Magenta #F03CBF），彻底替代旧画布紫色 mingPurple
const JINGLIU_MAGENTA_PALETTE = [
  '#ffe8f7',
  '#ffccee',
  '#ff99de',
  '#fb66cb',
  '#f642c2',
  '#f03cbf',
  '#df27ad',
  '#c11b93',
  '#9e1478',
  '#7b0d5d',
] as const

function buildJingliuMantineTheme(appearance: 'dark' | 'light') {
  const base = buildTapCanvasTheme(appearance)
  const isDark = appearance === 'dark'
  return mergeThemeOverrides(
    base,
    createTheme({
      primaryColor: 'mingPurple',
      colors: {
        mingPurple: [...JINGLIU_MAGENTA_PALETTE],
        blue: [...JINGLIU_MAGENTA_PALETTE],
        violet: [...JINGLIU_MAGENTA_PALETTE],
        grape: [...JINGLIU_MAGENTA_PALETTE],
        dark: [
          '#f2f3f5',
          '#c5c7ce',
          '#8e929c',
          '#666a73',
          '#303138',
          '#23242a',
          '#1b1b1f',
          '#161619',
          '#111113',
          '#0b0b0d',
        ],
      },
      components: {
        Modal: {
          styles: {
            content: {
              backgroundColor: isDark ? '#161619' : '#ffffff',
              border: isDark ? '1px solid rgba(255,255,255,0.10)' : '1px solid rgba(24,24,27,0.10)',
              borderRadius: '16px',
            },
            header: {
              backgroundColor: isDark ? '#161619' : '#ffffff',
              borderBottom: isDark ? '1px solid rgba(255,255,255,0.06)' : '1px solid rgba(24,24,27,0.07)',
            },
          },
        },
        Popover: {
          styles: {
            dropdown: {
              backgroundColor: isDark ? '#1b1b20' : '#ffffff',
              borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(24,24,27,0.12)',
              borderRadius: '12px',
            },
          },
        },
      },
    }),
  )
}

const jingliuDarkTheme = buildJingliuMantineTheme('dark')
const jingliuLightTheme = buildJingliuMantineTheme('light')

export default function WorkbenchStudioRuntime(): JSX.Element {
  const appearance = useWorkbenchAppearanceStore((s) => s.appearance)

  React.useLayoutEffect(() => {
    document.documentElement.dataset.jlsStudio = '1'
    return () => {
      delete document.documentElement.dataset.jlsStudio
    }
  }, [])
  React.useEffect(() => {
    if (import.meta.env.VITE_DELIVERY_MODE === '1') return installPageMediaLifecycle(() => {})
  }, [])

  const colorScheme = appearance === 'light' ? 'light' : 'dark'

  return (
    <MantineRuntimeProvider
      theme={appearance === 'light' ? jingliuLightTheme : jingliuDarkTheme}
      colorScheme={colorScheme}
    >
      <WorkbenchStudioApp />
    </MantineRuntimeProvider>
  )
}
