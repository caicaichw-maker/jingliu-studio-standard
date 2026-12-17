import {z} from 'zod';
import {validateH3PromptStructure} from './h3-prompt';
import {validateReplicaPromptFormat} from './replica-prompt-format';
const id=z.string().min(1).max(120),text=z.string(),refs=z.array(id).max(40);
const note=z.object({id,label:z.string().min(1).max(120),content:z.string().min(1)}).strict();
const role=z.enum(['character','pet','scene','prop']);
const identity={assetRole:role,subject:z.string().min(1).max(120),referenceDescription:z.string().min(1).max(500)};
const media=z.object({id,label:z.string().min(1).max(120),prompt:z.string().min(1),referenceIds:refs}).strict();
const asset=media.extend(identity);
const video=media.extend({duration:z.number().positive(),sourceStart:z.number().nonnegative(),sourceEnd:z.number().positive()});
export const CompactCanvasPlanSchema=z.object({title:z.string().min(1).max(200),sourceAnalysis:z.string().min(1),materialFacts:z.array(z.object({nodeId:id,facts:text,...identity,assetRole:z.enum(['character','pet','scene','prop','information'])}).strict()),notes:z.array(note).max(20),assets:z.array(asset).max(30),videos:z.array(video).max(40),stages:z.array(z.object({id,title:z.string().min(1).max(100),purpose:z.string().min(1).max(1500),summary:z.string().min(1).max(16000),nodeIds:refs}).strict()).min(1).max(12),selfCheck:z.string().min(1)}).strict();
export type CompactCanvasPlan=z.infer<typeof CompactCanvasPlanSchema>;
export function replicaSourceAspect(width:number,height:number):string{
 if(!Number.isInteger(width)||!Number.isInteger(height)||width<=0||height<=0)throw new Error('原片宽高无效，不能确定画幅');
 let a=width,b=height;while(b){const next=a%b;a=b;b=next;}return `${width/a}:${height/a}`;
}
/** Encoder tail padding of at most one measured frame does not create another paid task. */
export function replicaTaskDuration(measured:number,maxDuration:number,frameDuration:number):number{
 const boundary=Math.round(measured/maxDuration)*maxDuration;
 return boundary>0&&measured>boundary&&measured-boundary<=frameDuration+0.000001?boundary:measured;
}
export function compactCanvasContract(duration:number,maxDuration:number,existingIds?:readonly string[],promptFormat?:string):Record<string,unknown>{
 const string={type:'string'},identifier={type:'string',minLength:1,maxLength:120},references={type:'array',maxItems:40,items:identifier};
 const object=(properties:Record<string,unknown>)=>({type:'object',additionalProperties:false,properties,required:Object.keys(properties)});
 const identityProps={assetRole:{type:'string',enum:['character','pet','scene','prop']},subject:{type:'string',minLength:1,maxLength:120},referenceDescription:{type:'string',minLength:1,maxLength:500}};
 const assetProps={id:identifier,label:{type:'string',minLength:1,maxLength:120},prompt:{type:'string',minLength:1},referenceIds:references};
 const assetReferences=existingIds?.length?{...references,items:{...identifier,enum:existingIds}}:existingIds?{...references,maxItems:0}:references;
 return object({title:{type:'string',minLength:1,maxLength:200},sourceAnalysis:{type:'string',minLength:1},materialFacts:{type:'array',items:object({nodeId:identifier,facts:string,...identityProps,assetRole:{type:'string',enum:['character','pet','scene','prop','information']}})},notes:{type:'array',maxItems:20,items:object({id:identifier,label:identifier,content:{type:'string',minLength:1}})},assets:{type:'array',maxItems:30,items:object({...assetProps,...identityProps,referenceIds:assetReferences})},videos:{type:'array',minItems:Math.ceil((duration-0.001)/maxDuration),maxItems:Math.ceil((duration-0.001)/maxDuration),items:object({...assetProps,prompt:{type:'string',minLength:1,...(promptFormat==='h3-ref2va'?{pattern:'^subject_definitions:'}:{})},duration:{type:'number',exclusiveMinimum:0,maximum:maxDuration},sourceStart:{type:'number',minimum:0},sourceEnd:{type:'number',exclusiveMinimum:0,maximum:duration+0.001}})},stages:{type:'array',minItems:1,maxItems:12,items:object({id:identifier,title:{type:'string',minLength:1,maxLength:100},purpose:{type:'string',minLength:1,maxLength:1500},summary:{type:'string',minLength:1,maxLength:16000},nodeIds:references})},selfCheck:{type:'string',minLength:1}});
}
/** Structural timeline/reference checks only. Creative judgment belongs to the author. */
export function validateCompactCanvasPlan(value:unknown,duration:number,maxDuration:number,existingIds:readonly string[],promptFormat?:string,imageIds:readonly string[]=[]):CompactCanvasPlan{
 const plan=CompactCanvasPlanSchema.parse(value),all=[...plan.notes,...plan.assets,...plan.videos],ids=new Set(all.map(n=>n.id)),allowed=new Set([...existingIds,...ids]);
 if(ids.size!==all.length||new Set(plan.stages.map(s=>s.id)).size!==plan.stages.length)throw new Error('方案存在重复节点或阶段ID');
 if(plan.videos.length!==Math.ceil((duration-0.001)/maxDuration))throw new Error('视频节点数量与原片总时长/通道上限不一致；内部切镜不得单独拆成视频任务');
 let end=0;for(const v of plan.videos){if(Math.abs(v.sourceStart-end)>0.002||Math.abs(v.duration-(v.sourceEnd-v.sourceStart))>0.002||v.duration>maxDuration+0.001)throw new Error('视频时间轴不连续或分段时长不合法');end=v.sourceEnd;}
 if(Math.abs(end-duration)>0.002)throw new Error('视频未完整覆盖原片时长');
 const availableImages=new Set([...imageIds,...plan.assets.map(asset=>asset.id)]);
 for(const v of plan.videos)if(promptFormat==='h3-ref2va'){validateH3PromptStructure(v.prompt,v.referenceIds.length);if(v.referenceIds.some(ref=>!availableImages.has(ref)))throw new Error('H3视频只能引用图片资产，不能将原片或文本当作输入');}
 const factsIds=plan.materialFacts.map(f=>f.nodeId);if(factsIds.some(ref=>!existingIds.includes(ref))||new Set(factsIds).size!==factsIds.length)throw new Error('资料身份引用不合法或重复');
 for(const asset of plan.assets)if(asset.referenceIds.some(ref=>!existingIds.includes(ref)))throw new Error('单体资产应能独立生成，不能依赖其他待生成资产');
 const information=new Set(plan.materialFacts.filter(f=>f.assetRole==='information').map(f=>f.nodeId));
 for(const n of [...plan.assets,...plan.videos])if(n.referenceIds.some(ref=>information.has(ref)))throw new Error('事实资料图不能作为生成画面参考');
 for(const n of [...plan.assets,...plan.videos])if(n.referenceIds.some(ref=>!allowed.has(ref)||ref===n.id))throw new Error('方案引用了不存在或自身的节点');
 const claimed=plan.stages.flatMap(s=>s.nodeIds),planClaimed=claimed.filter(ref=>ids.has(ref));
 // 阶段里可以引用已存在的原片/资料节点（它们不参与新建），但方案自己的节点必须每个恰好归属一次。
 if(claimed.some(ref=>!allowed.has(ref))||new Set(planClaimed).size!==ids.size||planClaimed.length!==ids.size)throw new Error('阶段与节点归属不完整或重复');
 return plan;
}
