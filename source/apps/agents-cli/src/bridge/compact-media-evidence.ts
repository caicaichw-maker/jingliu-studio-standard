import {createHash} from 'node:crypto';
import {isJsonObject,type JsonObject} from './contracts.js';

/** Diagnostic identity only: no media bytes, signed URLs, keys or semantic verdicts. */
export function compactMediaEvidence(parts:readonly JsonObject[]):JsonObject {
 const records:JsonObject[]=[];
 for(const part of parts){
  if(part.type==='input_audio'&&isJsonObject(part.input_audio)&&typeof part.input_audio.data==='string'){
   const bytes=Buffer.from(part.input_audio.data,'base64');records.push({type:'input_audio',format:String(part.input_audio.format),bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});
  }else if(part.type==='image_url'&&isJsonObject(part.image_url)&&typeof part.image_url.url==='string'){
   const comma=part.image_url.url.indexOf(','),inline=part.image_url.url.startsWith('data:');
   if(inline&&comma>=0){const bytes=Buffer.from(part.image_url.url.slice(comma+1),'base64');records.push({type:'image_url',bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')})}
   else records.push({type:'image_url',inline:false});
  }
 }
 return{images:records.filter(record=>record.type==='image_url').length,audio:records.filter(record=>record.type==='input_audio').length,textParts:parts.filter(part=>part.type==='text').length,records};
}
