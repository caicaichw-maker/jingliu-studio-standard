export type VideoPromptVersion={key:string;index:number;prompt:string;sourcePrompt:string;createdAt:string;modelLabel:string}
export function readVideoPromptVersions(data:Record<string,unknown>):VideoPromptVersion[]{
  if(!Array.isArray(data.videoPromptRepairHistory))return []
  return data.videoPromptRepairHistory.flatMap((value:unknown,index)=>{
    if(!value||typeof value!=='object')return []
    const record=value as Record<string,unknown>
    if(record.kind!==undefined||typeof record.prompt!=='string'||typeof record.sourcePrompt!=='string'||typeof record.createdAt!=='string')return []
    return [{key:`${index}:${record.createdAt}`,index,prompt:record.prompt,sourcePrompt:record.sourcePrompt,createdAt:record.createdAt,modelLabel:typeof record.modelLabel==='string'?record.modelLabel:''}]
  })
}
