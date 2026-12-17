import React from 'react'
import { selectedSkillRoute } from '../../../../../packages/schemas/skill-picker-policy'
import { useCurrentGuideScope } from '../production/useProductionScope'
import { getCreativeGuideCache } from '../creative-guide/creativeGuideClient'
import { useProductionImportRequest, openProductionImport } from './productionImportRequest'
import { useUIStore } from '../uiStore'

export function productionComposerKey(selectedKey?: string | null, requiredSkills?: readonly string[]): string | null | undefined {
  if (!requiredSkills?.length) return selectedKey
  const entries = requiredSkills.filter(key => ['novel', 'replica', 'pro'].includes(selectedSkillRoute(key)))
  if (entries.length > 1) throw new Error('本次操作包含多个制作入口，请分别提交')
  return entries[0]
}

/** Dispatch the user's explicitly selected entry contract, never classify their prose. */
export async function dispatchProductionComposer(input: { skillKey?: string | null; text: string; intakeActive: boolean; submitIntake: (() => Promise<void>) | null; onAccepted: () => void }): Promise<boolean> {
  if (input.intakeActive) {
    if (!input.submitIntake) throw new Error('资料填写卡尚未就绪，请稍候再发送')
    await input.submitIntake(); return true
  }
  const route = selectedSkillRoute(input.skillKey)
  if (route === 'chat') return false
  if (route === 'novel' || route === 'replica' || route === 'pro') throw new Error('请先打开制作面板，再开始本次制作')
  throw new Error('此内部技能不能从普通对话入口执行，请使用对应的制作步骤')
}

export function useProductionComposer() {
  const scope = useCurrentGuideScope()
  const request = useProductionImportRequest(state => state.request)
  React.useEffect(() => {
    if (request && !request.replica) useProductionImportRequest.getState().clear()
  }, [request])
  const submitRef = React.useRef<(() => Promise<void>) | null>(null), lock = React.useRef(false)
  const [busy, setBusy] = React.useState(false)
  const active = false
  const submit = React.useCallback(async (skillKey: string | null | undefined, text: string, onAccepted: () => void) => {
    const pending = useProductionImportRequest.getState().request, ui = useUIStore.getState()
    const projectId = ui.currentChapter?.chapterId ? ui.currentChapter.projectId : ui.currentProject?.id
    const flowId = ui.currentChapter?.chapterId || ui.currentFlow.id
    const intakeActive = Boolean(pending && !pending.replica && pending.scope.projectId === projectId && pending.scope.flowId === flowId)
    if (!intakeActive && selectedSkillRoute(skillKey) === 'chat') return false
    if (!intakeActive && ['novel','replica','pro'].includes(selectedSkillRoute(skillKey))) {
      if (!projectId || !flowId) throw new Error('请先打开项目画布')
      openProductionImport({ scope: { projectId, flowId }, replica: selectedSkillRoute(skillKey) === 'replica', pro: selectedSkillRoute(skillKey) === 'pro' }); return true
    }
    if (lock.current) return true
    lock.current = true; setBusy(true)
    try { return await dispatchProductionComposer({ skillKey, text, intakeActive, submitIntake: submitRef.current, onAccepted }) }
    finally { lock.current = false; setBusy(false) }
  }, [])
  const select = (key: string | undefined) => {
    useProductionImportRequest.getState().clear()
    const route=selectedSkillRoute(key)
    if (route !== 'replica' && route !== 'novel' && route !== 'pro') return
    if (!scope) throw new Error('请先进入项目画布，再配置制作参数')
    const guide = getCreativeGuideCache(scope)
    openProductionImport({ scope, replica: route==='replica', pro:route==='pro', ...(guide?.skillIds.includes(key || '') ? { guide } : {}) })
  }
  return { scope, active, busy, setIntakeBusy: setBusy, submitRef, submit, select }
}
