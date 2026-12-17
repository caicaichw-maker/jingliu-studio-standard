import { isSkillPickerVisible } from './skill-picker-policy'

/** Production identities also classify documents from previous conversations. */
export const productionSkillPairs = [
  { screenplay: 'mingstudio-replica-breakdown', creation: 'mingstudio-replica-creation' },
  { screenplay: 'mingstudio-pro-screenplay', creation: 'mingstudio-pro-creation' },
  { screenplay: 'mingstudio-plus-screenplay', creation: 'mingstudio-plus-creation' },
] as const

const retiredProductionSkillKeys = new Map([
  ['builtin_mingstudio_pro_screenplay', 'mingstudio-pro-screenplay'],
  ['builtin_mingstudio_pro_creation', 'mingstudio-pro-creation'],
  ['builtin_mingstudio_plus_creation', 'mingstudio-plus-creation'],
])

export function retiredProductionSkillKey(id: string): string | null {
  return retiredProductionSkillKeys.get(id) ?? null
}

export function screenplayContinuationSkill(key: string | null | undefined): string | null {
  const creation = productionSkillPairs.find(pair => pair.screenplay === key)?.creation
  return creation && isSkillPickerVisible(creation) ? creation : null
}

export function productionSkillStage(key: string | null | undefined): 'screenplay' | 'creation' | null {
  if (productionSkillPairs.some(pair => pair.screenplay === key)) return 'screenplay'
  if (productionSkillPairs.some(pair => pair.creation === key)) return 'creation'
  return null
}
