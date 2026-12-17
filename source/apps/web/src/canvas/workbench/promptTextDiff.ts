/// <reference lib="es2022.intl" />
export type PromptDiffPart={kind:'same'|'removed'|'added';text:string}
const segmenter=new Intl.Segmenter('zh-CN',{granularity:'word'})
const words=(text:string)=>Array.from(segmenter.segment(text),part=>part.segment)

/** Text comparison only; never rewrites either version. Bounded for long prompts. */
function compare(a:string[],b:string[],limit:number):PromptDiffPart[]{
  let start=0,end=0
  while(start<a.length&&start<b.length&&a[start]===b[start])start++
  while(end<a.length-start&&end<b.length-start&&a[a.length-1-end]===b[b.length-1-end])end++
  const left=a.slice(start,a.length-end),right=b.slice(start,b.length-end),parts:PromptDiffPart[]=[]
  const push=(kind:PromptDiffPart['kind'],text:string)=>{if(!text)return;const last=parts.at(-1);if(last?.kind===kind)last.text+=text;else parts.push({kind,text})}
  push('same',a.slice(0,start).join(''))
  if((left.length+1)*(right.length+1)>limit){push('removed',left.join(''));push('added',right.join(''))}
  else{
    const width=right.length+1,table=new Uint32Array((left.length+1)*width)
    for(let i=left.length-1;i>=0;i--)for(let j=right.length-1;j>=0;j--)table[i*width+j]=left[i]===right[j]?table[(i+1)*width+j+1]+1:Math.max(table[(i+1)*width+j],table[i*width+j+1])
    let i=0,j=0
    while(i<left.length||j<right.length){
      if(i<left.length&&j<right.length&&left[i]===right[j]){push('same',left[i++]);j++}
      else if(i<left.length&&(j===right.length||table[(i+1)*width+j]>=table[i*width+j+1]))push('removed',left[i++])
      else push('added',right[j++])
    }
  }
  push('same',end?a.slice(a.length-end).join(''):'')
  return parts
}
export function diffPromptText(before:string,after:string):PromptDiffPart[]{
  const lines=(text:string)=>text.match(/[^\n]*\n|[^\n]+/g)??[]
  const blocks=compare(lines(before),lines(after),200000),result:PromptDiffPart[]=[]
  for(let i=0;i<blocks.length;){
    if(blocks[i].kind==='same'){result.push(blocks[i++]);continue}
    let left='',right=''
    while(i<blocks.length&&blocks[i].kind!=='same'){const part=blocks[i++];if(part.kind==='removed')left+=part.text;else right+=part.text}
    result.push(...compare(words(left),words(right),2000000))
  }
  return result
}
