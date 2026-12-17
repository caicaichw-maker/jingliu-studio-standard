import { consumeSse } from '../../../../packages/local-models/src/sse.mjs';
import { isJsonObject, type JsonObject } from './contracts.js';
import { compactAuthoredText, compactMessageRefused, compactProviderId, inspectCompactResponse } from './compact-response.js';

export type CompactStreamDiagnostics = {
 responseIds: string[];
 frames: number;
 rejectedResponse?: { responseId: string; text: string };
};

export async function readCompactProviderOutput(response:Response,onText?:(delta:string)=>Promise<void>,diagnostics:CompactStreamDiagnostics={responseIds:[],frames:0}):Promise<unknown>{
 if(!response.headers.get('content-type')?.includes('text/event-stream')){const body:unknown=await response.json();const raw=inspectCompactResponse(body,65536).raw;if(raw&&onText)await onText(raw);return body;}
 let raw = '', finished = false, refused = false;
 let finishReason: string | null = null, usage: JsonObject | null = null, id: string | null = null;
 const state: { terminal?: JsonObject } = {};
 const recordResponse = (value: unknown, text: string) => {
  const responseId = compactProviderId(value);
  if (!responseId || diagnostics.responseIds.includes(responseId)) return;
  diagnostics.responseIds.push(responseId);
  if (diagnostics.responseIds.length > 1) {
   diagnostics.rejectedResponse = { responseId, text };
   throw new Error('模型流式响应 ID 发生变化，不能将不同响应拼成一份文档；已保留此前正文和异常帧正文，未自动重发');
  }
 };
 const append = async (text: string) => {
  if (!text) return;
  raw += text;
  if (onText) await onText(text);
 };
 const reconcileSnapshot = async (text: string, filtered: boolean) => {
  if (!text || text === raw) return;
  if (text.startsWith(raw)) await append(text.slice(raw.length));
  else if (!filtered) throw new Error('模型流式正文与结束帧中的完整正文不一致，已保留流式候选');
 };
 await consumeSse(response,async frame=>{
  if(frame.data==='[DONE]'){finished=true;return false;}
  const body:unknown=JSON.parse(frame.data);if(!isJsonObject(body))throw new Error('模型流式响应格式错误');
  diagnostics.frames++;
  if(body.error||body.type==='error'||body.type==='response.failed')throw new Error('模型流式响应失败，已收到的正文已保留，未自动重发');
  if (typeof body.type === 'string' && body.type.startsWith('response.')) {
   const terminal = isJsonObject(body.response) ? body.response : null;
   recordResponse(terminal?.id ?? body.response_id, terminal ? inspectCompactResponse(terminal,65536).raw : compactAuthoredText(body.delta));
  }
  if(isJsonObject(body.usage))usage=body.usage;
  if(body.type==='response.completed'||body.type==='response.incomplete'){finished=true;state.terminal=isJsonObject(body.response)?body.response:body;return false;}
  if (body.type === 'response.output_text.delta') await append(compactAuthoredText(body.delta));
  if (body.type === 'response.refusal.delta' || body.type === 'response.refusal.done') refused = true;
  const choice = Array.isArray(body.choices) ? body.choices[0] : null;
  if (!isJsonObject(choice)) return;
  recordResponse(body.id, compactAuthoredText(isJsonObject(choice.delta) ? choice.delta.content : null) || compactAuthoredText(isJsonObject(choice.message) ? choice.message.content : null));
  id ??= compactProviderId(body.id);
  if (typeof choice.finish_reason === 'string') finishReason = choice.finish_reason;
  const delta = isJsonObject(choice.delta) ? choice.delta : null;
  const message = isJsonObject(choice.message) ? choice.message : null;
  refused ||= finishReason === 'content_filter' || compactMessageRefused(delta) || compactMessageRefused(message);
  // Read delta first, then reconcile a full message without emitting duplicate text.
  await append(compactAuthoredText(delta?.content));
  await reconcileSnapshot(compactAuthoredText(message?.content), refused);
 });
 if(!finished)throw new Error('模型流式连接提前结束，已收到的正文已保留，未自动重发；请先核对接口记录');
 if (state.terminal) {
  const complete = inspectCompactResponse(state.terminal, 65536);
  await reconcileSnapshot(complete.raw, refused || complete.refused);
  return { ...state.terminal, output_text: raw, usage: state.terminal.usage ?? usage, ...(refused ? { refusal: true } : {}) };
 }
 return { id, choices: [{ message: { content: raw, ...(refused ? { refusal: 'refusal' } : {}) }, finish_reason: finishReason }], usage };
}
