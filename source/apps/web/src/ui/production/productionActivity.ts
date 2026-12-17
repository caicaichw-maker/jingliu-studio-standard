import { createStore } from 'zustand/vanilla'
export const productionImportActivity = createStore<{ activeScopes: Record<string, boolean> }>(() => ({ activeScopes: {} }))
export function setProductionImportActive(scopeKey: string, active: boolean): void { productionImportActivity.setState(state => ({ activeScopes: { ...state.activeScopes, [scopeKey]: active } })) }
