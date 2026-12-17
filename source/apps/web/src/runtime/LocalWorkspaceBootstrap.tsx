import React from 'react'
import { useAuth } from '../auth/store'

export function LocalWorkspaceBootstrap(): null {
  React.useEffect(() => { void useAuth.getState().hydrate() }, [])
  return null
}
