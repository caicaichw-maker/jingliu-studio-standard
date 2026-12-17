export type CropRect={x:number;y:number;w:number;h:number}
export type CropHandle='tl'|'tr'|'bl'|'br'|'move'
export type ImageSize={width:number;height:number}
const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(max,value))

export function fitCropAspect(rect:CropRect,size:ImageSize,ratio:number|null):CropRect {
  let w=clamp(rect.w,1,size.width),h=clamp(rect.h,1,size.height)
  if(ratio!==null){w=Math.min(w,h*ratio,size.width,size.height*ratio);h=w/ratio}
  return {x:clamp(rect.x+(rect.w-w)/2,0,size.width-w),y:clamp(rect.y+(rect.h-h)/2,0,size.height-h),w,h}
}

export function moveCropRect(start:CropRect,handle:CropHandle,dx:number,dy:number,size:ImageSize,ratio:number|null):CropRect {
  if(handle==='move')return {...start,x:clamp(start.x+dx,0,size.width-start.w),y:clamp(start.y+dy,0,size.height-start.h)}
  const left=handle==='tl'||handle==='bl',top=handle==='tl'||handle==='tr'
  const anchorX=left?start.x+start.w:start.x,anchorY=top?start.y+start.h:start.y
  const maxW=left?anchorX:size.width-anchorX,maxH=top?anchorY:size.height-anchorY
  let w=clamp(start.w+(left?-dx:dx),1,maxW),h=clamp(start.h+(top?-dy:dy),1,maxH)
  if(ratio!==null){
    w=Math.min(Math.abs(dx)>=Math.abs(dy*ratio)?w:h*ratio,maxW,maxH*ratio)
    h=w/ratio
  }
  return {x:left?anchorX-w:anchorX,y:top?anchorY-h:anchorY,w,h}
}
