export type PromptReplacement = Readonly<{id:string;prompt:string}>

/** An accepted repair or undo is an explicit replacement, unlike a late store echo. */
export function readVideoPromptReplacement(data:Record<string,unknown>):PromptReplacement|undefined {
  const history=data.videoPromptRepairHistory
  if(!Array.isArray(history)||!history.length||typeof data.prompt!=='string')return undefined
  const last:unknown=history[history.length-1]
  if(!last||typeof last!=='object'||!('createdAt' in last)||typeof last.createdAt!=='string')return undefined
  return {id:`${history.length}:${last.createdAt}`,prompt:data.prompt}
}
