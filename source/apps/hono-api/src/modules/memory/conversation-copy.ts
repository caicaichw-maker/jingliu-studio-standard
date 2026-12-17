import {createHash,randomUUID} from 'node:crypto';
import {z} from 'zod';
import type {AppContext} from '../../types';
import {AppError} from '../../middleware/error';
import {queryOne} from '../../db/db';
import {getFlowForOwner} from '../flow/flow.repo';
import {appendPublicChatMessage,findPublicChatSessionByKey,listPublicChatMessages,resolveOrCreatePublicChatSession} from '../apiKey/public-chat-session.repo';

const scope=z.object({projectId:z.string().min(1),flowId:z.string().min(1)});
export const ConversationCopySchema=z.object({source:scope.extend({sessionKey:z.string().min(1)}),target:scope.extend({conversationId:z.string().uuid().optional()})});
export async function copyCanvasConversation(c:AppContext,userId:string,input:z.infer<typeof ConversationCopySchema>):Promise<{sessionKey:string;messageCount:number}> {
 const sourcePrefix=`project:${input.source.projectId}:flow:${input.source.flowId}:`;
 const targetKey=`project:${input.target.projectId}:flow:${input.target.flowId}:${input.target.conversationId?`conversation:${input.target.conversationId}:`:''}lane:general:skill:default`;
 if(!input.source.sessionKey.startsWith(sourcePrefix)||input.source.sessionKey===targetKey)throw new AppError('会话与来源画布不一致',{status:400,code:'conversation_copy_scope'});
 for(const value of [input.source,input.target]){
  const flow=await getFlowForOwner(c.env.DB,value.flowId,userId);
  if(!flow||flow.project_id!==value.projectId)throw new AppError('画布不可访问',{status:404,code:'conversation_copy_scope'});
 }
 const source=await findPublicChatSessionByKey(c.env.DB,{userId,sessionKey:input.source.sessionKey});
 if(!source)throw new AppError('来源会话不存在',{status:404,code:'conversation_copy_source_missing'});
 const count=await queryOne<{total:number|string}>(c.env.DB,'SELECT COUNT(*) AS total FROM public_chat_messages WHERE user_id = ? AND session_id = ?',[userId,source.id]);
 if(Number(count?.total)>80)throw new AppError('会话超过80条，请分段复制；原记录未改动',{status:413,code:'conversation_copy_limit'});
 const messages=await listPublicChatMessages(c.env.DB,{userId,sessionId:source.id,limit:80});
 if(!messages.length)throw new AppError('来源会话没有可复制的消息',{status:400,code:'conversation_copy_empty'});
 const messageId=(id:string)=>'conversation-copy:'+createHash('sha256').update(JSON.stringify([userId,targetKey,id])).digest('hex');
 const ids=new Set(messages.map(message=>messageId(message.id)));
 let target=await findPublicChatSessionByKey(c.env.DB,{userId,sessionKey:targetKey});
 if(target){
  const existing=await listPublicChatMessages(c.env.DB,{userId,sessionId:target.id,limit:80});
  if(existing.some(message=>!ids.has(message.id)))throw new AppError('目标已有独立对话，未覆盖任何消息',{status:409,code:'conversation_copy_target_not_empty'});
 }
 const nowIso=new Date().toISOString();
 target=await resolveOrCreatePublicChatSession(c.env.DB,{id:target?.id??randomUUID(),userId,sessionKey:targetKey,nowIso});
 if(!target)throw new Error('无法创建目标会话');
 for(const message of messages)await appendPublicChatMessage(c.env.DB,{id:messageId(message.id),userId,sessionId:target.id,role:message.role,content:message.content,assetsJson:message.assets_json,nowIso:message.created_at});
 await resolveOrCreatePublicChatSession(c.env.DB,{id:target.id,userId,sessionKey:targetKey,nowIso});
 return {sessionKey:targetKey,messageCount:messages.length};
}
