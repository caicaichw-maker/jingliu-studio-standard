export type DecodedPreviewFrame = Readonly<{ canvas: HTMLCanvasElement; width: number; height: number }>

/** Static preview pixels, separate from the six interactive playback decoders. */
export function createDecodedPreviewFrameCache({maxEntries=64,maxPixels=16*1024*1024,maxEdge=640}={}) {
  const frames=new Map<string,DecodedPreviewFrame>()
  let pixels=0
  const touch=(src:string,frame:DecodedPreviewFrame)=>{frames.delete(src);frames.set(src,frame)}
  const capture = (src:string,source:CanvasImageSource,sourceWidth:number,sourceHeight:number):DecodedPreviewFrame => {
      const existing=frames.get(src)
      if(existing){touch(src,existing);return existing}
      const scale=Math.min(1,maxEdge/Math.max(sourceWidth,sourceHeight))
      const width=Math.max(1,Math.round(sourceWidth*scale)),height=Math.max(1,Math.round(sourceHeight*scale))
      const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height
      const context=canvas.getContext('2d')
      if(!context)throw Error('浏览器无法创建媒体预览画面')
      // Keep pixels in memory; never export a data URL or read cross-origin pixels.
      // Tainted media can still be drawn and displayed without changing its CORS policy.
      context.drawImage(source,0,0,width,height)
      const frame={canvas,width,height};frames.set(src,frame);pixels+=width*height
      while(frames.size>maxEntries||pixels>maxPixels){
        const oldest=frames.entries().next().value
        if(!oldest)break
        frames.delete(oldest[0]);pixels-=oldest[1].width*oldest[1].height
      }
      return frame
  }
  return {
    get:(src:string):DecodedPreviewFrame|undefined=>frames.get(src),
    captureVideo(src:string,video:HTMLVideoElement):DecodedPreviewFrame|null {
      if(video.readyState<2||video.videoWidth<=0||video.videoHeight<=0)return null
      return capture(src,video,video.videoWidth,video.videoHeight)
    },
    captureImage(src:string,image:HTMLImageElement):DecodedPreviewFrame|null {
      if(!image.complete||image.naturalWidth<=0||image.naturalHeight<=0)return null
      return capture(src,image,image.naturalWidth,image.naturalHeight)
    },
    paint(src:string,frame:DecodedPreviewFrame,target:HTMLCanvasElement):void {
      const context=target.getContext('2d')
      if(!context)throw Error('浏览器无法显示媒体预览画面')
      target.width=frame.width;target.height=frame.height
      context.drawImage(frame.canvas,0,0)
      if(frames.get(src)===frame)touch(src,frame)
    },
    clear(){frames.clear();pixels=0},
    stats:()=>({entries:frames.size,pixels}),
  }
}

export const videoPreviewFrameCache=createDecodedPreviewFrameCache()
export const imagePreviewFrameCache=createDecodedPreviewFrameCache()
