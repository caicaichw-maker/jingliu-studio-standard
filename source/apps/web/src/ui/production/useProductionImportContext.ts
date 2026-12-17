import React from 'react'
import type { ProProjectAsset } from '../../../../../packages/schemas/novel-pro'
import type { CreativeGuideScope } from '../creative-guide/creativeGuideClient'
import { productionRequest } from './productionClient'

export type ProductionImportContext = {
  projectAssets: ProProjectAsset[]
  continuity: { previousCanvases: { name: string }[]; handoffNote: string }
}

export function useProductionImportContext(scope: CreativeGuideScope | null, opened: boolean) {
  const [revision, setRevision] = React.useState(0)
  const [state, setState] = React.useState<{
    key: string
    context: ProductionImportContext | null
    error: string
    loading: boolean
  }>({ key: '', context: null, error: '', loading: false })
  const key = scope ? JSON.stringify(scope) : ''

  React.useEffect(() => {
    if (!opened || !key) return
    let active = true
    setState({ key, context: null, error: '', loading: true })
    const target: CreativeGuideScope = JSON.parse(key)
    void productionRequest<ProductionImportContext>(`/context?${new URLSearchParams(target)}`).then(context => {
      if (active) setState({ key, context, error: '', loading: false })
    }).catch((error: unknown) => {
      if (active) setState({ key, context: null, error: error instanceof Error ? error.message : String(error), loading: false })
    })
    return () => { active = false }
  }, [opened, key, revision])

  return {
    context: state.key === key ? state.context : null,
    error: state.key === key ? state.error : '',
    loading: Boolean(opened && key && (state.key !== key || state.loading)),
    refresh: () => setRevision(value => value + 1),
  }
}
