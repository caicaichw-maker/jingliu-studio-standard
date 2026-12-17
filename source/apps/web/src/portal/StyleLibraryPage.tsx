import React from 'react'
import { PortalWorkspaceShell } from './PortalWorkspaceShell'
import { HomeInspiration } from './home/HomeInspiration'
import { usePortalProjectCreation } from './usePortalProjectCreation'
import { NewProjectDialog } from '../projects/NewProjectDialog'

export default function StyleLibraryPage(): JSX.Element {
  const creation = usePortalProjectCreation()
  return <PortalWorkspaceShell active="styles">
    <HomeInspiration standaloneKind="style"/>
    {creation.dialogProps && <NewProjectDialog {...creation.dialogProps}/>}
    {creation.error && !creation.dialogProps && <p role="alert" className="ming-home-inline-error">{creation.error}</p>}
  </PortalWorkspaceShell>
}
