import React from 'react'
import { Button, Menu } from '@mantine/core'
import { IconCheck, IconChevronDown } from '@tabler/icons-react'
import { NodeToolbar, Position } from '@xyflow/react'
import { loadEditableImageSource } from '../../../utils/editableImageSource'
import { fitCropAspect, moveCropRect, type CropRect, type CropHandle } from './cropGeometry'
import './CropOverlayEditor.css'

export type AspectRatio='free'|'1:1'|'4:3'|'3:2'|'16:9'|'9:16'
const ASPECT_PRESETS:{key:AspectRatio;label:string;ratio:number|null}[]=[
  {key:'free',label:'自由裁剪',ratio:null},{key:'1:1',label:'1:1',ratio:1},
  {key:'4:3',label:'4:3',ratio:4/3},{key:'3:2',label:'3:2',ratio:3/2},
  {key:'16:9',label:'16:9',ratio:16/9},{key:'9:16',label:'9:16',ratio:9/16},
]
type CropOverlayEditorProps={
  imageUrl:string;displayWidth:number;displayHeight:number;naturalWidth:number;naturalHeight:number;isDarkUi:boolean
  onClose:()=>void;onConfirm:(blob:Blob,width:number,height:number)=>Promise<void>
}

export function CropOverlayEditor(props:CropOverlayEditorProps) {
  const {imageUrl,displayWidth,displayHeight,naturalWidth,naturalHeight}=props
  const size={width:naturalWidth,height:naturalHeight}
  const [aspect,setAspect]=React.useState<AspectRatio>('free')
  const [saving,setSaving]=React.useState(false),[error,setError]=React.useState('')
  // Source-pixel coordinates remain stable at every canvas zoom.
  const [rect,setRect]=React.useState<CropRect>(()=>({x:naturalWidth*.1,y:naturalHeight*.1,w:naturalWidth*.8,h:naturalHeight*.8}))
  const surface=React.useRef<HTMLDivElement>(null)
  const drag=React.useRef<{handle:CropHandle;x:number;y:number;rect:CropRect;scaleX:number;scaleY:number}|null>(null)
  const currentAspect = ASPECT_PRESETS.find(preset => preset.key === aspect)
  const ratio = currentAspect?.ratio ?? null
  const displayScale=Math.min(displayWidth/naturalWidth,displayHeight/naturalHeight)
  const width=naturalWidth*displayScale,height=naturalHeight*displayScale
  const outW=Math.max(1,Math.round(rect.w)),outH=Math.max(1,Math.round(rect.h))
  const startDrag=(event:React.PointerEvent<HTMLDivElement>,handle:CropHandle)=>{
    if(saving||!surface.current)return
    event.preventDefault();event.stopPropagation()
    const bounds=surface.current.getBoundingClientRect()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current={handle,x:event.clientX,y:event.clientY,rect:{...rect},scaleX:naturalWidth/bounds.width,scaleY:naturalHeight/bounds.height}
  }
  const onMove=(event:React.PointerEvent<HTMLDivElement>)=>{
    const start=drag.current;if(!start||saving)return
    event.preventDefault();event.stopPropagation()
    setRect(moveCropRect(start.rect,start.handle,(event.clientX-start.x)*start.scaleX,(event.clientY-start.y)*start.scaleY,size,ratio))
  }
  const onKey=(event:React.KeyboardEvent<HTMLDivElement>,handle:CropHandle)=>{
    const step=event.shiftKey?10:1
    const delta:Record<string,[number,number]>={ArrowLeft:[-step,0],ArrowRight:[step,0],ArrowUp:[0,-step],ArrowDown:[0,step]}
    const move=delta[event.key];if(!move||saving)return
    event.preventDefault();event.stopPropagation()
    setRect(current=>moveCropRect(current,handle,...move,size,ratio))
  }
  const confirm=async()=>{
    if(saving)return
    setSaving(true);setError('')
    let source:Awaited<ReturnType<typeof loadEditableImageSource>>|null=null
    try {
      source=await loadEditableImageSource(imageUrl)
      if(source.image.naturalWidth!==naturalWidth||source.image.naturalHeight!==naturalHeight)throw new Error('原图尺寸发生变化，请重新打开裁剪')
      const canvas=document.createElement('canvas');canvas.width=outW;canvas.height=outH
      const context=canvas.getContext('2d');if(!context)throw new Error('裁剪画布初始化失败')
      context.drawImage(source.image,rect.x,rect.y,rect.w,rect.h,0,0,outW,outH)
      const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error('裁剪图片导出失败')),'image/png'))
      await props.onConfirm(blob,outW,outH)
    } catch(cause){setError(cause instanceof Error?cause.message:'裁剪保存失败')}
    finally {source?.release();setSaving(false)}
  }
  return <>
    <NodeToolbar className="tc-crop-toolbar nodrag nopan" isVisible position={Position.Top} align="center" offset={42}>
      <div className="tc-crop-toolbar__content" style={{
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
        width: 'max-content', maxWidth: 'min(420px, calc(100vw - 24px))',
        padding: '8px 12px', borderRadius: 12, textAlign: 'center',
        background: props.isDarkUi ? 'var(--tc-color-surface-raised, #151517)' : '#f4f4f5',
        boxShadow: '0 8px 32px rgba(0,0,0,.28)',
      }}>
        <div className="tc-crop-toolbar__actions">
          <Button className="tc-crop-toolbar__close" type="button" size="compact-sm" variant="subtle" radius={8} disabled={saving} onClick={props.onClose}>取消裁剪</Button>
          <Menu position="bottom-start" offset={6} radius={12} width={136} shadow="md" zIndex={600} withinPortal returnFocus>
            <Menu.Target>
              <Button
                className="tc-crop-toolbar__aspect"
                type="button"
                variant="default"
                size="compact-sm"
                radius={8}
                aria-label={`裁剪比例 · ${currentAspect?.label}`}
                rightSection={<IconChevronDown className="tc-crop-toolbar__aspect-chevron" size={14} aria-hidden="true" />}
                disabled={saving}
              >
                {currentAspect?.label}
              </Button>
            </Menu.Target>
            <Menu.Dropdown className="tc-crop-toolbar__aspect-menu nodrag nopan">
              {ASPECT_PRESETS.map(preset => (
                <Menu.Item
                  className="tc-crop-toolbar__aspect-option"
                  key={preset.key}
                  aria-current={preset.key === aspect ? 'true' : undefined}
                  rightSection={preset.key === aspect ? <IconCheck className="tc-crop-toolbar__aspect-check" size={14} aria-hidden="true" /> : undefined}
                  onClick={() => {
                    if (preset.key === aspect) return
                    setAspect(preset.key)
                    setRect(current => fitCropAspect(current, size, preset.ratio))
                  }}
                >
                  {preset.label}
                </Menu.Item>
              ))}
            </Menu.Dropdown>
          </Menu>
          <Button className="tc-crop-toolbar__confirm" type="button" size="compact-sm" radius={8} loading={saving} disabled={saving} onClick={() => { void confirm() }}>创建裁剪图片</Button>
        </div>
        <span className="tc-crop-toolbar__hint" style={{fontSize:12}}>拖动选框或四角调整。{outW} × {outH} 像素</span>
        {error&&<span className="tc-crop-toolbar__error" role="alert" style={{overflowWrap:'anywhere',color:'var(--tc-color-danger)'}}>{error}</span>}
      </div>
    </NodeToolbar>
    <div className="tc-crop-overlay nodrag nopan" style={{position:'absolute',left:0,top:0,width:displayWidth,height:displayHeight,zIndex:50,overflow:'hidden',background:'rgba(0,0,0,.55)'}}>
      <div className="tc-crop-overlay__surface nodrag nopan" ref={surface} onPointerMove={onMove} onPointerUp={()=>{drag.current=null}} onPointerCancel={()=>{drag.current=null}}
        style={{position:'absolute',left:(displayWidth-width)/2,top:(displayHeight-height)/2,width,height,touchAction:'none'}}>
        <img className="tc-crop-overlay__image" src={imageUrl} alt="裁剪原图" draggable={false} style={{display:'block',width:'100%',height:'100%',pointerEvents:'none'}}/>
        <div className="tc-crop-overlay__selection nodrag nopan" role="button" aria-label="移动裁剪区域" tabIndex={saving?-1:0} onPointerDown={event=>startDrag(event,'move')} onKeyDown={event=>onKey(event,'move')}
          style={{position:'absolute',left:rect.x/naturalWidth*100+'%',top:rect.y/naturalHeight*100+'%',width:rect.w/naturalWidth*100+'%',height:rect.h/naturalHeight*100+'%',boxShadow:'0 0 0 9999px rgba(0,0,0,.55)',outline:'2px solid white',cursor:'move'}}>
          {[1/3,2/3].map(f=><React.Fragment key={f}>
            <div className="tc-crop-overlay__grid-v" style={{position:'absolute',left:f*100+'%',top:0,bottom:0,width:1,background:'rgba(255,255,255,.4)',pointerEvents:'none'}}/>
            <div className="tc-crop-overlay__grid-h" style={{position:'absolute',top:f*100+'%',left:0,right:0,height:1,background:'rgba(255,255,255,.4)',pointerEvents:'none'}}/>
          </React.Fragment>)}
          {(['tl','tr','bl','br'] as const).map(handle=><div className="tc-crop-overlay__handle nodrag nopan" key={handle} role="button" aria-label={'调整裁剪'+({tl:'左上角',tr:'右上角',bl:'左下角',br:'右下角'}[handle])} tabIndex={saving?-1:0}
            onPointerDown={event=>startDrag(event,handle)} onKeyDown={event=>onKey(event,handle)}
            style={{position:'absolute',...(handle.includes('t')?{top:-7}:{bottom:-7}),...(handle.includes('l')?{left:-7}:{right:-7}),width:14,height:14,background:'white',borderRadius:2,cursor:handle==='tl'||handle==='br'?'nwse-resize':'nesw-resize'}}/>)}
        </div>
      </div>
    </div>
  </>
}
