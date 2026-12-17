import React from 'react'
import {openProductionFileImport} from '../../ui/production/ProductionFileImportModal'
import {useCurrentGuideScope} from '../../ui/production/useProductionScope'
export function PipelineProductionControls({active=true}:{active?:boolean}):JSX.Element {
 const scope=useCurrentGuideScope()
 return <section aria-label="制作入口" hidden={!active}>
  <span>在miim选择创作技能，确认剧本后新开对话生成资产与分镜 JSON。</span>
  <button type="button" disabled={!scope} onClick={openProductionFileImport}>导入制作 JSON</button>
 </section>
}
