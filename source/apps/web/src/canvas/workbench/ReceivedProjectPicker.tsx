import type {ReceivedBoard} from './doubao/receivedShots'
import {WorkbenchSelect, type WorkbenchOption} from './doubao/WorkbenchSelect'

type Scope = ReceivedBoard['scope']
export const receivedScopeKey = (scope: Scope) => JSON.stringify([scope.projectId,scope.kind,scope.canvasId])

interface Props {
  boards: readonly ReceivedBoard[]
  current: ReceivedBoard
  disabled: boolean
  onSelect: (key: string) => void
}

export function ReceivedProjectPicker({boards,current,disabled,onSelect}: Props) {
  const projects = new Map<string,ReceivedBoard[]>()
  for (const board of boards) {
    const members = projects.get(board.scope.projectId)
    if (members) members.push(board)
    else projects.set(board.scope.projectId,[board])
  }
  const names = new Map<string,string>()
  for (const [id,members] of projects) {
    // Earlier handoffs only stored the board title. Keep those projects recognizable.
    const name = members.find(board=>board.projectName?.trim())?.projectName?.trim() || members[0].name || id
    names.set(id,name)
  }
  const members = projects.get(current.scope.projectId) || [current]
  const boardLabel = (board:ReceivedBoard) => (board.scope.kind==='chapter'?'章节':'画布')+' · '+(board.name || board.scope.canvasId)

  const projectOptions: WorkbenchOption<string>[] = [...names].map(([id,name])=>{
    const group = projects.get(id) || []
    const duplicate = [...names.values()].filter(other=>other===name).length > 1
    return {
      value: id,
      label: duplicate ? `${name} · ${id}` : name,
      detail: `${group.reduce((sum,b)=>sum+b.shots.length,0)} 镜`,
    }
  })

  const sourceOptions: WorkbenchOption<string>[] = members.map(board=>{
    const base = boardLabel(board)
    const duplicate = members.filter(other=>boardLabel(other)===base).length > 1
    return {
      value: receivedScopeKey(board.scope),
      label: duplicate ? `${base} · ${board.scope.canvasId}` : base,
      detail: `${board.shots.length} 镜`,
    }
  })

  return <div className="jl-project-crumb" role="group" aria-label="项目与分镜来源">
    <div className="jl-picker-field" title="切换镜流已接收的项目">
      <WorkbenchSelect label="项目" value={current.scope.projectId} options={projectOptions} disabled={disabled}
        onChange={value=>{
          const first = projects.get(value)?.[0]
          if (first) onSelect(receivedScopeKey(first.scope))
        }}/>
    </div>
    <span className="jl-crumb-sep" aria-hidden="true">/</span>
    <div className="jl-picker-field" title="选择当前项目中的画布或章节，查看其中的分镜">
      <WorkbenchSelect label="分镜来源" value={receivedScopeKey(current.scope)} options={sourceOptions} disabled={disabled}
        onChange={value=>onSelect(value)}/>
    </div>
    <span className="jl-crumb-count">{current.shots.length} 镜</span>
  </div>
}
