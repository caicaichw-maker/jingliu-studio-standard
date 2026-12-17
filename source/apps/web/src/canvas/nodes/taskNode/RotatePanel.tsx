import { Button } from '@mantine/core'
import { NodeToolbar, Position } from '@xyflow/react'

type RotatePanelProps = {
  isOpen:boolean;isDarkUi:boolean;angle:number;flipH:boolean;flipV:boolean;saving:boolean;error?:string
  onAngleChange:(angle:number)=>void;onFlipHChange:(value:boolean)=>void;onFlipVChange:(value:boolean)=>void
  onSave:()=>void;onClose:()=>void
}

export function RotatePanel(props:RotatePanelProps) {
  const {angle,flipH,flipV,saving}=props
  return <NodeToolbar className="tc-rotate-toolbar nodrag nopan" isVisible={props.isOpen} position={Position.Top} align="center" offset={42}>
    <div className="tc-rotate-toolbar__content" style={{display:'flex',alignItems:'center',justifyContent:'center',flexWrap:'wrap',gap:8,padding:'8px 12px',maxWidth:'92vw',borderRadius:12,background:props.isDarkUi?'var(--tc-color-surface-raised, #151517)':'#f4f4f5',boxShadow:'0 8px 32px rgba(0,0,0,.28)'}}>
      <span className="tc-rotate-toolbar__title">旋转与镜像</span>
      <label className="tc-rotate-toolbar__angle-label" style={{display:'flex',alignItems:'center',gap:4}}>
        角度<input className="tc-rotate-toolbar__angle" aria-label="旋转角度" type="number" min={-180} max={180} step={1} value={angle} disabled={saving}
          onChange={event=>{const next=Number(event.target.value);if(Number.isFinite(next))props.onAngleChange(Math.max(-180,Math.min(180,next)))}}
          style={{width:58,padding:5,color:'inherit',background:'transparent',textAlign:'center'}}/>°
      </label>
      <Button className="tc-rotate-toolbar__quarter-turn" variant="subtle" size="compact-sm" disabled={saving} onClick={()=>props.onAngleChange(((angle+270)%360)-180)}>旋转90°</Button>
      <Button className="tc-rotate-toolbar__flip-h" variant={flipH?'light':'subtle'} aria-pressed={flipH} size="compact-sm" disabled={saving} onClick={()=>props.onFlipHChange(!flipH)}>水平镜像</Button>
      <Button className="tc-rotate-toolbar__flip-v" variant={flipV?'light':'subtle'} aria-pressed={flipV} size="compact-sm" disabled={saving} onClick={()=>props.onFlipVChange(!flipV)}>垂直镜像</Button>
      <Button className="tc-rotate-toolbar__save" size="compact-sm" loading={saving} disabled={saving||(!angle&&!flipH&&!flipV)} onClick={props.onSave}>保存图片</Button>
      <Button className="tc-rotate-toolbar__cancel" variant="subtle" size="compact-sm" disabled={saving} onClick={props.onClose}>取消</Button>
      {props.error&&<span className="tc-rotate-toolbar__error" role="alert" style={{width:'100%',maxWidth:720,textAlign:'center',color:'var(--tc-color-danger)'}}>{props.error}</span>}
    </div>
  </NodeToolbar>
}
