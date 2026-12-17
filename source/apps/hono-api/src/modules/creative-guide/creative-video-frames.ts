import {createCanvas, loadImage} from '@napi-rs/canvas';

export type TimedVideoFrame = {time: number; file: string; candidate: boolean};

/** Decoder timestamps, not inferred scene boundaries. */
export function readVideoFrameTimes(log: string, filter: string): number[] {
  return log.replace(/\r/g, '\n').split('\n').filter(line => line.includes(filter))
    .flatMap(line => {const match=/pts_time:([\d.]+)/.exec(line);return match ? [Number(match[1])] : [];});
}

/** Keep the earliest cut anchor separate from its later visual evidence. */
export function groupVideoCutCandidates(times: number[]): number[][] {
  const groups: number[][]=[];
  for(const time of times.filter(t=>t>0.001)) {
    const previous=groups[groups.length-1];
    if(previous && time-previous[previous.length-1]<=0.08+1e-6) previous.push(time);
    else groups.push([time]);
  }
  return groups;
}

/** Every decoded sample is present once; timestamps remain legible in full-frame sheets. */
export async function videoFrameSheets(frames: TimedVideoFrame[],options:{shortEdge?:number;columns?:number;rows?:number}={}): Promise<Buffer[]> {
  const sheets: Buffer[]=[];
  if(!frames.length)return sheets;
  const first=await loadImage(frames[0].file),shortEdge=options.shortEdge??540,scale=shortEdge/Math.min(first.width,first.height);
  const width=Math.ceil(first.width*scale),height=Math.ceil(first.height*scale)+30;
  const columns=Math.max(1,Math.min(options.columns??2,Math.floor(2048/width))),rows=Math.max(1,Math.min(options.rows??2,Math.floor(2048/height))),perPage=columns*rows;
  for(let start=0;start<frames.length;start+=perPage) {
    const page=frames.slice(start,start+perPage);
    const canvas=createCanvas(width*Math.min(columns,page.length),height*Math.ceil(page.length/columns)),context=canvas.getContext('2d');
    context.fillStyle='#111111';context.fillRect(0,0,canvas.width,canvas.height);
    for(const [index,frame] of page.entries()) {
      const img=await loadImage(frame.file),x=(index%columns)*width,y=Math.floor(index/columns)*height;
      const scale=Math.min(width/img.width,(height-30)/img.height);
      context.drawImage(img,x+(width-img.width*scale)/2,y+(height-30-img.height*scale)/2,img.width*scale,img.height*scale);
      context.fillStyle='#ffffff';context.font='18px sans-serif';
      context.fillText(`${frame.time.toFixed(3)}s${frame.candidate?' | CUT CANDIDATE':''}`,x+10,y+height-9);
    }
    sheets.push(canvas.toBuffer('image/jpeg',85));
  }
  return sheets;
}
