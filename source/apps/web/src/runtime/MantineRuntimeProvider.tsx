import React from 'react'
import { MantineProvider, type MantineColorScheme, type MantineThemeOverride } from '@mantine/core'
import { ModalsProvider } from '@mantine/modals'
import { Notifications } from '@mantine/notifications'
import '@mantine/core/styles.css'
import '@mantine/notifications/styles.css'
import '@mantine/code-highlight/styles.css'
import '../dark.css'
import { buildTapCanvasTheme, mingCssVariablesResolver } from '../theme/tapCanvasTheme'

const darkTheme = buildTapCanvasTheme('dark')
const RuntimeScope=React.createContext(false)

type MantineRuntimeProviderProps = {
  children: React.ReactNode
  theme?: MantineThemeOverride
  colorScheme?: MantineColorScheme
}

export function MantineRuntimeProvider({ children, theme, colorScheme = 'dark' }: MantineRuntimeProviderProps): JSX.Element {
  const existing=React.useContext(RuntimeScope)
  if(existing)return <>{children}</>
  const activeScheme = colorScheme === 'light' ? 'light' : 'dark'
  return (
    <RuntimeScope.Provider value={true}><MantineProvider theme={theme ?? darkTheme} cssVariablesResolver={mingCssVariablesResolver} defaultColorScheme={activeScheme} forceColorScheme={activeScheme}>
        <ModalsProvider>
          <Notifications className="tc-mantine-runtime__notifications" position="top-right" zIndex={12_000} />
          {children}
        </ModalsProvider>
    </MantineProvider></RuntimeScope.Provider>
  )
}
