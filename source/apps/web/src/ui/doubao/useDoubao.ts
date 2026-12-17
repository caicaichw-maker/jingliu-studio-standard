import React from 'react'
import { useStore } from 'zustand'
import { doubaoApi } from './doubaoApi'
import { createDoubaoState } from './doubaoState'

// All mounted entry points share one status request and one polling clock.
export const doubaoState = createDoubaoState(doubaoApi, typeof window === 'undefined' ? undefined : window.localStorage)
export function useDoubao() {
  const snapshot = useStore(doubaoState.store)
  React.useEffect(() => doubaoState.acquire(), [])
  return snapshot
}
