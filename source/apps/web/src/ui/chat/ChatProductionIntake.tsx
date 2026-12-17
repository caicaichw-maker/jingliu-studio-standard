import React from 'react'
import { IconX } from '@tabler/icons-react'
import { useCurrentGuideScope } from '../production/useProductionScope'
import { useProductionImportRequest } from './productionImportRequest'
import { ReplicaMediaIntake } from './ReplicaMediaIntake'
import './chatProductionIntake.css'

export function ChatProductionIntake({ activeSkillKey, onSelectSkill, disabled = false, onBusyChange }: { brief: string; submitRef: React.MutableRefObject<(() => Promise<void>) | null>; onBusyChange: (busy: boolean) => void; onStarted: () => void; activeSkillKey?: string; onSelectSkill?: (key: string) => void; disabled?: boolean }): JSX.Element | null {
  const { request, clear } = useProductionImportRequest(), current = useCurrentGuideScope()
  const [collapsed, setCollapsed] = React.useState(false)
  const matching = Boolean(request?.replica && request.scope.projectId === current?.projectId && request.scope.flowId === current?.flowId)
  React.useEffect(() => { setCollapsed(false) }, [request?.id,activeSkillKey])
  React.useEffect(() => { if (matching && onSelectSkill && activeSkillKey !== 'mingstudio-replica-breakdown') onSelectSkill('mingstudio-replica-breakdown') }, [matching,request?.id,activeSkillKey,onSelectSkill])
  const materialsOnly = activeSkillKey === 'mingstudio-replica-creation' && !matching
  if (collapsed || !current || !matching && activeSkillKey !== 'mingstudio-replica-breakdown' && !materialsOnly) return null
  return <section className="chat-production-intake" aria-label="miim资料导入">
    <header><strong>{materialsOnly ? '复刻资料图' : '原片与资料'}</strong><button type="button" aria-label="收起资料导入" onClick={()=>{clear();setCollapsed(true)}}><IconX size={16}/></button></header>
    <ReplicaMediaIntake scope={current} initialSourceId={matching?request?.sourceNodeId:undefined} materialsOnly={materialsOnly} disabled={disabled} onBusyChange={onBusyChange}/>
  </section>
}
