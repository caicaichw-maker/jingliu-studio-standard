export type ReferenceImageDescription={name:string;usage:string;inheritUsage?:false}
export type ReferenceImageDescriptions=Record<string,ReferenceImageDescription>
export function readReferenceImageDescriptions(value:unknown):ReferenceImageDescriptions{
 if(!value||typeof value!=='object'||Array.isArray(value))return {}
 const result:ReferenceImageDescriptions={}
 for(const [id,item]of Object.entries(value)){
  if(!item||typeof item!=='object'||Array.isArray(item))continue
  const fields=item as Record<string,unknown>
  const name=typeof fields.name==='string'?fields.name:''
  const usage=typeof fields.usage==='string'?fields.usage:''
  result[id]=fields.inheritUsage===false?{name,usage,inheritUsage:false}:{name:name.slice(0,120),usage:usage.slice(0,500)}
 }
 return result
}
