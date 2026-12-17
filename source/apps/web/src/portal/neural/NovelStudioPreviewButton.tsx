import type { ComponentPropsWithoutRef } from 'react'
import { toast } from '../../ui/toast'
import { NOVEL_STUDIO_PAUSED_MESSAGE } from '../novelStudioAvailability'

export function NovelStudioPreviewButton(props: Pick<ComponentPropsWithoutRef<'button'>, 'className' | 'style' | 'children' | 'aria-label' | 'title'> & {
  'data-neural-home-node'?: number
}): JSX.Element {
  return <button {...props} type="button" onClick={() => toast(NOVEL_STUDIO_PAUSED_MESSAGE, 'info')} />
}
