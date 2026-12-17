import { Button } from '@mantine/core'
import { NodeToolbar, Position } from '@xyflow/react'

type GridSplitToolbarProps = {
  rows:number
  cols:number
  selectedCount:number
  creating:boolean
  creatingHD:boolean
  progress?:string
  error?:string
  scale:number
  background:string
  shadow:string
  textColor:string
  onClose:()=>void
  onSelectAll:()=>void
  onCreate:()=>void
  onGenerateHD:()=>void
  onScale:(scale:number)=>void
}

export function GridSplitToolbar(props:GridSplitToolbarProps){
  const {rows,cols,selectedCount,creating,creatingHD}=props
  const busy=creating||creatingHD
  return <NodeToolbar className="tc-grid-split-toolbar nodrag nopan" isVisible position={Position.Top} align="center" offset={42}>
    <div className="tc-grid-split-toolbar__content" style={{display:'flex',alignItems:'center',justifyContent:'center',textAlign:'center',flexWrap:'wrap',gap:8,padding:'8px 12px',borderRadius:12,
      background:props.background,boxShadow:props.shadow,maxWidth:'92vw',color:props.textColor}}>
      <Button className="tc-grid-split-toolbar__exit" variant="subtle" size="compact-sm" onClick={props.onClose} disabled={busy}>退出切分</Button>
      <span className="tc-grid-split-toolbar__selection" role="status" style={{fontSize:13}}>{rows}×{cols}宫格 · 已选{selectedCount}/{rows*cols}格</span>
      <Button className="tc-grid-split-toolbar__select-all" variant="subtle" size="compact-sm" onClick={props.onSelectAll} disabled={busy}>{selectedCount===rows*cols?'取消全选':'全选宫格'}</Button>
      <Button className="tc-grid-split-toolbar__create" size="compact-sm" disabled={!selectedCount||busy} loading={creating} onClick={props.onCreate}>{selectedCount?`创建${selectedCount}张图片节点`:'创建图片节点'}</Button>
      <Button className="tc-grid-split-toolbar__hd" variant="subtle" size="compact-sm" disabled={!selectedCount||busy} loading={creatingHD} onClick={props.onGenerateHD}>生成高清图片</Button>
      <select className="tc-grid-split-toolbar__scale" aria-label="高清放大倍数" value={props.scale} disabled={busy} onChange={event=>props.onScale(Number(event.target.value))}
        style={{background:props.background,color:props.textColor,borderRadius:6,padding:5}}><option className="tc-grid-split-toolbar__scale-option" value={2}>2倍</option><option className="tc-grid-split-toolbar__scale-option" value={4}>4倍</option></select>
      {!selectedCount&&<span className="tc-grid-split-toolbar__hint" style={{fontSize:12,width:'100%'}}>点击图片中的格子选择，按住Shift可多选；或全选后创建。</span>}
      {props.progress&&<span className="tc-grid-split-toolbar__progress" role="status" style={{fontSize:12,width:'100%'}}>{props.progress}</span>}
      {props.error&&<span className="tc-grid-split-toolbar__error" role="alert" style={{fontSize:12,width:'100%',maxWidth:720,color:'var(--tc-color-danger)'}}>{props.error}</span>}
    </div>
  </NodeToolbar>
}
