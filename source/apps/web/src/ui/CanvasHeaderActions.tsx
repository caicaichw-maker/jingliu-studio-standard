import type { ReactNode } from 'react'
import { LicenseAvatar } from '../portal/account/LicenseAvatar'

type Props = {
  shareMenu: ReactNode
  configuration: ReactNode
}

/** Project and chapter routes share the same visible toolbar and common commands. */
export function CanvasHeaderActions({ shareMenu, configuration }: Props): JSX.Element {
  return <>
    {shareMenu}
    {configuration}
    <LicenseAvatar />
  </>
}
