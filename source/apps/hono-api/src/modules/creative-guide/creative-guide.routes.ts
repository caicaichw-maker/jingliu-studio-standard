import { Hono } from 'hono';
import { z } from 'zod';
import {getCookie} from 'hono/cookie';
import type { AppEnv } from '../../types';
import { authMiddleware } from '../../middleware/auth';
import { AppError } from '../../middleware/error';
import { activateCreativeGuideBatch, confirmCreativeGuide, getCreativeGuide, updateCreativeGuide } from './creative-guide.service';
import {adaptH3Prompt,H3PromptRequestSchema} from './h3-prompt.service';
import {getAuthorVersions} from './author-versions.service';
export const creativeGuideRouter=new Hono<AppEnv>();
const scopeSchema=z.object({projectId:z.string().min(1),flowId:z.string().min(1),chapterId:z.string().min(1).optional()}).strict();
creativeGuideRouter.use('*',authMiddleware);
creativeGuideRouter.get('/author-versions',async c=>c.json({versions:await getAuthorVersions(c)}));
creativeGuideRouter.post('/video-prompt/h3',async c=>{
  const input=z.object({scope:scopeSchema,request:H3PromptRequestSchema}).strict().parse(await c.req.json());
  return c.json(await adaptH3Prompt(c,c.get('userId')!,input.scope,input.request));
});
creativeGuideRouter.get('/',async c=>{const scope=scopeSchema.parse(c.req.query());return c.json({guide:await getCreativeGuide(c,c.get('userId')!,scope)});});
creativeGuideRouter.post('/batch',async c=>{
  const body=z.object({scope:scopeSchema,batch:z.object({expectedRevision:z.number().int().nonnegative(),templateBatchId:z.string(),title:z.string().min(1).max(200),sourceNodeIds:z.array(z.string().min(1)).min(1).max(100),brief:z.string().max(8000)}).strict()}).strict().parse(await c.req.json());
  const owner=c.get('userId')!,current=await getCreativeGuide(c,owner,body.scope);
  if(!current)throw new AppError('请先建立第一批复刻步骤',{status:409,code:'creative_guide_missing'});
  const template=current.stages.filter(stage=>stage.batchId===body.batch.templateBatchId);
  if(!template.length)throw new AppError('要复用的批次步骤不存在，请刷新后重试',{status:409,code:'creative_guide_batch_missing'});
  // Explicit user action: duplicate existing Agent-authored stage definitions, not a local SOP.
  return c.json({guide:await updateCreativeGuide(c,owner,body.scope,{operation:'add_batch',
    expectedRevision:body.batch.expectedRevision,title:body.batch.title,sourceNodeIds:body.batch.sourceNodeIds,brief:body.batch.brief,
    stages:template.map((stage,index)=>({id:`step-${index+1}`,title:stage.title,purpose:stage.purpose,completion:stage.completion}))})});
});
creativeGuideRouter.post('/confirm',async c=>{
  // Browser-only human confirmation: Agent/API-key tool transports cannot approve their own proposal.
  if(!getCookie(c,'ming_token')||c.req.header('Authorization')||c.req.header('X-API-Key')||!c.req.header('Origin'))throw new AppError('请在miimTV界面确认此步骤',{status:403,code:'creative_guide_human_confirmation_required'});
  const body=z.object({scope:scopeSchema,confirmation:z.unknown()}).strict().parse(await c.req.json());
  return c.json({guide:await confirmCreativeGuide(c,c.get('userId')!,body.scope,body.confirmation)});
});

creativeGuideRouter.post('/batch/activate',async c=>{
  if(!getCookie(c,'ming_token')||c.req.header('Authorization')||c.req.header('X-API-Key')||!c.req.header('Origin'))throw new AppError('请在miimTV界面开始下一批',{status:403,code:'creative_guide_human_confirmation_required'});
  const body=z.object({scope:scopeSchema,batch:z.object({batchId:z.string().min(1),expectedRevision:z.number().int().nonnegative()}).strict()}).strict().parse(await c.req.json());
  return c.json({guide:await activateCreativeGuideBatch(c,c.get('userId')!,body.scope,body.batch)});
});
