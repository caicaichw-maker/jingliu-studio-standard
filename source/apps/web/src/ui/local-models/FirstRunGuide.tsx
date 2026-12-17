import React from 'react'
import { useAuth } from '../../auth/store'

const Settings = React.lazy(()=>import('./ModelSettingsModal'))
export function FirstRunGuide(): JSX.Element | null {
  const owner=useAuth(state=>state.user?.sub)
  const [dismissed,setDismissed]=React.useState('')
  const storageKey=owner?`miimtv-first-run-v1:${owner}`:''
  if(!storageKey || dismissed === storageKey || localStorage.getItem(storageKey) === 'dismissed')return null
  return <React.Suspense fallback={null}><Settings key={storageKey} opened welcome onClose={()=>{localStorage.setItem(storageKey,'dismissed');setDismissed(storageKey)}}/></React.Suspense>
}
