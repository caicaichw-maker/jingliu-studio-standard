import type { DoubaoTransfer } from '../../../ui/doubao/doubaoApi'
import { ShotTaskActions, type ShotTaskHandler } from './ShotTaskActions'
export function ShotTaskHistory({tasks,onAction,onViewTask}:{tasks:readonly DoubaoTransfer[];onAction:ShotTaskHandler;onViewTask:(id:string)=>void}) {
  return <div className="dw-shot-task-history">{!tasks.length&&<p>还没有任务记录。</p>}{tasks.map(task=><section key={task.id} className="dw-shot-task-record" aria-label={`任务记录：${task.title}`}>
    <strong>{task.title}</strong><span>{task.accountName||'待分配账号'} · {task.phase==='completed'?'已完成':task.acknowledged?'已处理':task.phase==='error'?'失败':task.progress||task.phase}</span>
    {task.createdAt&&<time dateTime={task.createdAt}>{new Date(task.createdAt).toLocaleString('zh-CN')}</time>}
    {(task.error||task.warning)&&<p>{task.error||task.warning}</p>}
    {task.acknowledged&&<p>原记录已保留，不再作为待处理提醒。</p>}
    {typeof task.sourceSnapshot?.submissionText==='string' && <details><summary>该任务提交文本</summary><pre>{task.sourceSnapshot.submissionText}</pre></details>}
    <div className="dw-shot-history-actions"><button type="button" onClick={()=>onViewTask(task.id)}>{window.independentJingliu||window.ensureJingliuBackground?'查看豆包现场':'查看原任务'}</button><ShotTaskActions task={task} onAction={onAction}/></div>
  </section>)}</div>
}
