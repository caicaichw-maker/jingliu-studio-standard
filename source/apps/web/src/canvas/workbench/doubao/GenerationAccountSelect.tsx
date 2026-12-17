import type { CanvasWorkbenchAccount, DoubaoSubmissionMode } from '../../../ui/doubao/canvasWorkbenchApi'
import { canvasAccountIssue, canvasAccountName } from '../../../ui/doubao/canvasAccountSelection'
import { DOUBAO_AUTO_ACCOUNT } from '../../../ui/doubao/doubaoAccountSelection'
import { WorkbenchSelect, type WorkbenchOption } from './WorkbenchSelect'
import './generationAccountSelect.css'

export function GenerationAccountSelect({accounts,mode,value,disabled,onChange}:{mode:DoubaoSubmissionMode;accounts:readonly CanvasWorkbenchAccount[];value:string;disabled:boolean;onChange:(value:string)=>void}) {
  const specified=value!==DOUBAO_AUTO_ACCOUNT,selected=accounts.find(account=>account.id===value)
  const issue=specified?canvasAccountIssue(selected,mode):''
  const accountOptions=accounts.map((account):WorkbenchOption<string>=>{
    const reason=canvasAccountIssue(account,mode)
    const quotaDetail=account.quota?(account.quota.shortShotOnly?`剩 ${account.quota.remaining} 次 · 限≤${account.quota.maxDuration??10}秒`:`剩 ${account.quota.remaining} 次`):undefined
    return {value:account.id,label:canvasAccountName(account),detail:reason||quotaDetail,issue:Boolean(reason)}
  })
  const options=[
    {value:DOUBAO_AUTO_ACCOUNT,label:'自动分配'},
    ...accountOptions.filter(option=>!option.issue),
    ...(specified&&!selected?[{value,label:'所选账号已移除',issue:true}]:[]),
    ...accountOptions.filter(option=>option.issue),
  ]
  return <div className="dw-generation-account-field">
    <div className="dw-generation-account"><span>生成账号</span>
      <WorkbenchSelect label="生成账号" value={value} options={options} placement="above" disabled={disabled} onChange={onChange}/>
    </div>
    {specified&&<p className="dw-generation-account-note" data-error={Boolean(issue)} role={issue?'status':undefined}>{issue?`${issue}；不会切换其他账号。`:'所选分镜仅使用此账号，依次生成。'}</p>}
  </div>
}
