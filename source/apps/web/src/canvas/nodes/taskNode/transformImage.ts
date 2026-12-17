import { loadEditableImageSource } from '../../../utils/editableImageSource'

export function transformedImageSize(width:number,height:number,angle:number):{width:number;height:number} {
  if (![width,height,angle].every(Number.isFinite)||width<=0||height<=0) throw new Error('旋转图片尺寸或角度无效')
  const radians=angle*Math.PI/180
  const cos=Math.abs(Math.cos(radians)),sin=Math.abs(Math.sin(radians))
  return {width:Math.ceil(width*cos+height*sin-1e-8),height:Math.ceil(width*sin+height*cos-1e-8)}
}

/** Matches CSS rotate(...) scaleX(...) scaleY(...), and always exports original pixels. */
export async function transformImage(input:{url:string;angle:number;flipH:boolean;flipV:boolean}) {
  const source=await loadEditableImageSource(input.url)
  try {
    const sourceWidth=source.image.naturalWidth,sourceHeight=source.image.naturalHeight
    const size=transformedImageSize(sourceWidth,sourceHeight,input.angle)
    const canvas=document.createElement('canvas')
    canvas.width=size.width;canvas.height=size.height
    const ctx=canvas.getContext('2d')
    if(!ctx)throw new Error('旋转图片画布初始化失败')
    ctx.translate(size.width/2,size.height/2)
    ctx.rotate(input.angle*Math.PI/180)
    ctx.scale(input.flipH?-1:1,input.flipV?-1:1)
    ctx.drawImage(source.image,-sourceWidth/2,-sourceHeight/2)
    const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error('旋转图片导出失败')),'image/png'))
    return {blob,...size,sourceWidth,sourceHeight}
  } finally { source.release() }
}
