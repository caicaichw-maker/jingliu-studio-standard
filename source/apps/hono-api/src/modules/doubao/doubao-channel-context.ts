import type { AppContext } from '../../types'
import { DOUBAO_DESKTOP_VIDEO_CHANNEL, type DesktopVideoChannelSummary } from '../../../../../packages/schemas/doubao-desktop-channel'

/** Report configured transport facts; account login/quota are verified at submission. */
export function configuredDesktopVideoChannels(c: AppContext): DesktopVideoChannelSummary[] {
  const url=String(c.env.MING_DOUBAO_URL || process.env.MING_DOUBAO_URL || '').trim()
  const token=String(c.env.MING_DOUBAO_TOKEN || process.env.MING_DOUBAO_TOKEN || '')
  return url && token.length>=32 ? [DOUBAO_DESKTOP_VIDEO_CHANNEL] : []
}
