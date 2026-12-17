import {isJsonObject,type JsonObject} from './contracts.js';

function tokenCount(value:unknown):number|null{
 return typeof value==='number'&&Number.isSafeInteger(value)&&value>=0?value:null;
}

/** Only explicit authored content parts are exposed to the canvas or chat. */
export function compactAuthoredText(content: unknown): string {
 if (typeof content === 'string') return content;
 if (!Array.isArray(content)) return '';
 return content.flatMap((part: unknown) => isJsonObject(part)
  && (part.type === 'text' || part.type === 'output_text')
  && typeof part.text === 'string' ? [part.text] : []).join('');
}

export function compactMessageRefused(message: unknown): boolean {
 return isJsonObject(message) && (
  (typeof message.refusal === 'string' && Boolean(message.refusal.trim())) ||
  (Array.isArray(message.content) && message.content.some((part: unknown) => isJsonObject(part) && part.type === 'refusal'))
 );
}

export function compactProviderId(value: unknown): string | null {
 return typeof value === 'string' && /^[A-Za-z0-9_.:-]{1,160}$/.test(value) ? value : null;
}

/** Inspect protocol metadata only; reasoning text is never used as an authored result. */
export function inspectCompactResponse(body:unknown,maxOutputTokens:number){
 const choice=isJsonObject(body)&&Array.isArray(body.choices)?body.choices[0]:null;
 const message=isJsonObject(choice)&&isJsonObject(choice.message)?choice.message:null;
 const responseMessages = isJsonObject(body) && Array.isArray(body.output)
  ? body.output.filter((item: unknown): item is JsonObject => isJsonObject(item) && item.type === 'message') : [];
 const raw = message ? compactAuthoredText(message.content)
  : (isJsonObject(body) ? compactAuthoredText(body.output_text) : '') || responseMessages.map(item => compactAuthoredText(item.content)).join('');
 const usage=isJsonObject(body)&&isJsonObject(body.usage)?body.usage:null;
 const details=usage&&isJsonObject(usage.completion_tokens_details)?usage.completion_tokens_details:usage&&isJsonObject(usage.output_tokens_details)?usage.output_tokens_details:null;
 const completionTokens=tokenCount(usage?.completion_tokens??usage?.output_tokens),reasoningTokens=tokenCount(details?.reasoning_tokens);
 const incomplete=isJsonObject(body)&&isJsonObject(body.incomplete_details)?body.incomplete_details:null;
 const finishReason=isJsonObject(choice)&&typeof choice.finish_reason==='string'?choice.finish_reason:isJsonObject(body)&&body.status==='completed'?'stop':incomplete?.reason==='max_output_tokens'?'length':incomplete?.reason==='content_filter'?'content_filter':null;
 const exhausted=finishReason==='length'||(finishReason===null&&!raw.trim()&&completionTokens!==null&&completionTokens>=maxOutputTokens);
 const refused=finishReason==='content_filter'||compactMessageRefused(message)||responseMessages.some(compactMessageRefused)||(isJsonObject(body)&&body.refusal===true);
 return {raw,usage,finishReason,completionTokens,reasoningTokens,exhausted,refused,
  responseId: isJsonObject(body) ? compactProviderId(body.id) : null,
  reasoningCharacters:message&&typeof message.reasoning_content==='string'?message.reasoning_content.length:0};
}

export function compactInputTextCharacters(messages:JsonObject[]):number{
 return messages.reduce((total,message)=>total+(typeof message.content==='string'?message.content.length:
  Array.isArray(message.content)?message.content.reduce((sum:number,part:unknown)=>sum+(isJsonObject(part)&&typeof part.text==='string'?part.text.length:0),0):0),0);
}

export function compactOutputFailure(result:ReturnType<typeof inspectCompactResponse>,maxOutputTokens:number):{code:string;message:string}|null{
 if(result.refused){
  const usage = result.completionTokens === null ? '' : `用量记录显示输出 ${result.completionTokens.toLocaleString('en-US')} token。`;
  const text = result.raw.trim() ? `已保存 ${result.raw.length.toLocaleString('en-US')} 字符的候选正文，供核对。` : '软件收到的可用正文为 0 字。';
  return {code:'compact_skill_content_filtered',message:`供应商因内容过滤或拒绝结束了本次请求。${usage}${text}`};
 }
 if(result.exhausted){
  const counts=result.reasoningTokens===null?'':`（思考 ${result.reasoningTokens} token）`;
  return {code:'compact_skill_output_limit',message:`模型输出达到 ${maxOutputTokens} token 上限${counts}，${result.raw.trim()?'正文未完整返回':'未返回正文'}。请提高该作者的输出上限或降低思考强度后再手动重试`};
 }
 if(!result.raw.trim())return {code:'compact_skill_empty',message:'模型未返回正文，请检查模型接口返回的终止原因'};
 return null;
}
