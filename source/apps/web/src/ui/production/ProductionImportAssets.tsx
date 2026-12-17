import type { CreationDocument } from '../../../../../packages/schemas/creation-document'
import type { ProProjectAsset } from '../../../../../packages/schemas/novel-pro'
import { ManagedImage } from '../../domain/resource-runtime/components/ManagedImage'

export function ProductionImportAssets({ assets, sources, loading }: {
  assets: CreationDocument['assets']
  sources: ProProjectAsset[]
  loading: boolean
}): JSX.Element {
  return <div className="ming-production-import-assets">
    {assets.map(asset => {
      const source = asset.reuse ? sources.find(item => item.sourceId === asset.reuse?.sourceId && item.role === asset.role) : undefined
      const status = !asset.reuse ? '新建资产' : loading ? '正在核对' : !source ? '来源不可用' : asset.reuse.mode === 'reuse' ? '直接复用' : '参考旧图生成'
      return <div className="ming-production-import-asset" key={asset.id}>
        {source ? <ManagedImage className="ming-production-import-asset__image" src={source.imageUrl} alt={source.name} priority="visible"/>
          : <span className="ming-production-import-asset__placeholder" aria-hidden="true"/>}
        <div className="ming-production-import-asset__copy"><strong>{asset.name}</strong><span>{source ? `${source.canvasName} · ${source.stateVersion || source.name}` : asset.reuse ? '核对项目中的原始图片' : asset.stateVersion}</span></div>
        <span className="ming-production-import-asset__status" data-error={Boolean(asset.reuse && !loading && !source)}>{status}</span>
      </div>
    })}
  </div>
}
