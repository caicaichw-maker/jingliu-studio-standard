import { useState } from 'react'
import { IconMoon, IconRefresh, IconSun } from '@tabler/icons-react'
import type { WorkbenchPresentation } from '../../../ui/desktop-media/desktopMediaApi'
import { workbenchError } from './workbenchError'

export function AccountPageFooter({presentation,onError}:{presentation:WorkbenchPresentation; onError:(error:string)=>void}) {
  const [busy,setBusy]=useState(false)
  const dark=presentation.pageAppearance==='dark'
  const themeLabel=dark?'切换豆包网页为浅色':'切换豆包网页为深色'
  async function apply(action:'reload'|'appearance') {
    const control=window.mingDesktop?.doubaoControl
    if(!control||busy)return
    setBusy(true)
    try {
      if(action==='appearance')await control({command:'page-appearance',appearance:dark?'light':'dark'})
      else if(presentation.activeAccountId)await control({command:'reload-page',id:presentation.activeAccountId})
    } catch(error){onError(workbenchError(error))}
    finally {setBusy(false)}
  }
  return <footer className="dw-account-page-footer">
    <button type="button" title="刷新网页" aria-label="刷新当前账号网页" disabled={busy||!presentation.activeAccountId} onClick={()=>void apply('reload')}><IconRefresh size={16}/></button>
    <span>非官方工具 · 账号风险自担 · 登录仅存本机</span>
    <button type="button" title={themeLabel} aria-label={themeLabel} disabled={busy} onClick={()=>void apply('appearance')}>{dark?<IconSun size={16}/>:<IconMoon size={16}/>}</button>
  </footer>
}
