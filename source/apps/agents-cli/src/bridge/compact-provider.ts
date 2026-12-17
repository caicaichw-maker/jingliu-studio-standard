import {isJsonObject,type JsonObject} from './contracts.js';

type ProviderInput={model:string;apiStyle?:string;reasoningEffort?:string;structuredOutput?:string};
export function compactProviderRequest(input:ProviderInput,messages:JsonObject[],maxTokens:number,schema:JsonObject|null,stream=false){
 const format=schema?(input.structuredOutput==='json_schema'?{type:'json_schema',json_schema:{name:'production_document',strict:true,schema}}:{type:'json_object'}):null;
 if(input.apiStyle!=='responses')return {endpoint:'/chat/completions',body:{model:input.model,stream,...(stream?{stream_options:{include_usage:true}}:{}),max_tokens:maxTokens,...(format?{response_format:format}:{}),...(input.reasoningEffort?{reasoning_effort:input.reasoningEffort}:{}),messages}};
 const instructions=messages.filter(m=>m.role==='system').map(m=>String(m.content)).join('\n\n');
 const nativeInput=messages.filter(m=>m.role!=='system').map(m=>({role:m.role,content:typeof m.content==='string'?[{type:'input_text',text:m.content}]:Array.isArray(m.content)?m.content.map((part:unknown)=>{
  if(!isJsonObject(part))throw new Error('Invalid multimodal input');
  if(part.type==='text'&&typeof part.text==='string')return {type:'input_text',text:part.text};
  if(part.type==='image_url'&&isJsonObject(part.image_url)&&typeof part.image_url.url==='string')return {type:'input_image',image_url:part.image_url.url};
  throw new Error('所选 Responses 连接不支持本次音频或视频输入，请明确选择支持该输入的连接');
 }):[]}));
 const nativeFormat=format?.type==='json_schema'&&'json_schema'in format?{type:'json_schema',...format.json_schema}:format;
 return {endpoint:'/responses',body:{model:input.model,stream,instructions,input:nativeInput,max_output_tokens:maxTokens,...(nativeFormat?{text:{format:nativeFormat}}:{}),...(input.reasoningEffort?{reasoning:{effort:input.reasoningEffort}}:{})}};
}
