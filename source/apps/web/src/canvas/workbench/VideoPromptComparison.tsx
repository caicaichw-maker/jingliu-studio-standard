import React from 'react'
import {Button,Modal,Select} from '@mantine/core'
import {useRFStore} from '../store'
import {readVideoPromptVersions} from './videoPromptVersions'
import {selectVideoPromptVersion} from './videoPromptRepair'
import {diffPromptText} from './promptTextDiff'
import './VideoPromptComparison.css'

export function VideoPromptComparison({nodeId,onClose,onApplied}:{nodeId:string;onClose:()=>void;onApplied:(prompt:string)=>void}):JSX.Element {
  const data=useRFStore(state=>state.nodes.find(node=>node.id===nodeId)?.data)
  const versions=React.useMemo(()=>readVideoPromptVersions(data??{}).reverse(),[data])
  const [selected,setSelected]=React.useState(versions[0]?.key??'')
  const version=versions.find(item=>item.key===selected)
  const [expectedPrompt,setExpectedPrompt]=React.useState(typeof data?.prompt==='string'?data.prompt:'')
  const [error,setError]=React.useState('')
  const [notice,setNotice]=React.useState('')
  const parts=React.useMemo(()=>version?diffPromptText(version.sourcePrompt,version.prompt):[],[version?.key,version?.sourcePrompt,version?.prompt])
  const same=version?.sourcePrompt===version?.prompt
  const protectedNode=data?.readOnly===true||data?.status==='running'||data?.status==='queued'
  const choose=(side:'original'|'optimized')=>{
    if(!version)return
    try{const prompt=selectVideoPromptVersion(nodeId,version,side,expectedPrompt);setExpectedPrompt(prompt);setError('');setNotice(side==='original'?'已使用原稿':'已使用优化稿');onApplied(prompt)}
    catch(cause:unknown){setError(cause instanceof Error?cause.message:String(cause));setNotice('')}
  }
  return <Modal opened onClose={onClose} title="提示词优化对比" size="min(1160px, calc(100vw - 32px))" centered zIndex={600} classNames={{content:'tc-prompt-compare',body:'tc-prompt-compare__body'}}>
    <div className="tc-prompt-compare__toolbar">
      <Select aria-label="选择优化记录" value={selected}
        onChange={value=>{if(value)setSelected(value);setError('');setNotice('')}}
        data={versions.map((item,index)=>({value:item.key,label:`第${versions.length-index}次优化 · ${new Date(item.createdAt).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'})}`}))}
        allowDeselect={false}/>
      <span className="tc-prompt-compare__legend"><span className="tc-prompt-compare__removed-key">删除／替换</span><span className="tc-prompt-compare__added-key">新增／替换</span></span>
    </div>
    {version?<>
      <div className="tc-prompt-compare__columns">
        {(['original','optimized'] as const).map(side=><section key={side} aria-label={side==='original'?'原稿对照':'优化稿对照'} className="tc-prompt-compare__version">
          <div className="tc-prompt-compare__heading"><strong>{side==='original'?'原稿':'优化稿'}</strong><span>{data?.prompt===(side==='original'?version.sourcePrompt:version.prompt)?'当前使用':`${(side==='original'?version.sourcePrompt:version.prompt).length} 字`}</span></div>
          <div className="tc-prompt-compare__text">{parts.filter(part=>part.kind!==(side==='original'?'added':'removed')).map((part,index)=>part.kind==='same'?<React.Fragment key={index}>{part.text}</React.Fragment>:<mark key={index} className={`tc-prompt-compare__${part.kind}`}>{part.text}</mark>)}</div>
        </section>)}
      </div>
      <div className={`tc-prompt-compare__feedback${error?' tc-prompt-compare__feedback--error':''}`} role="status">{error||notice||(protectedNode?'节点任务运行中，可查看对比，任务结束后再切换稿件。':same?'两版正文相同。':'仅切换本节点提示词，优化记录和已有视频保留。')}</div>
      <div className="tc-prompt-compare__footer"><Button variant="default" onClick={onClose}>关闭</Button><div><Button variant="default" disabled={protectedNode||data?.prompt===version.sourcePrompt} onClick={()=>choose('original')}>使用原稿</Button><Button disabled={protectedNode||data?.prompt===version.prompt} onClick={()=>choose('optimized')}>使用优化稿</Button></div></div>
    </>:<p>本节点还没有可对比的优化记录。</p>}
  </Modal>
}
