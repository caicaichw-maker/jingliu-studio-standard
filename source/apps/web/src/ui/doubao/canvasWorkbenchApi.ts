import { z } from 'zod'
import { request, transferSchema, type DoubaoSubmission } from './doubaoApi'
const modeSchema=z.enum(['canvas','chat'])
const supportedModesSchema=z.enum(['both','canvas','chat'])
const schema=z.object({generationEnabled:z.boolean(),submissionMode:modeSchema.optional(),maxConcurrentTasks:z.number().int().min(1).max(10).optional(),tasks:z.array(transferSchema),accounts:z.array(z.object({id:z.string(),name:z.string(),enabled:z.boolean(),directoryArchived:z.boolean().optional(),mode:modeSchema.optional(),supportedModes:supportedModesSchema.optional(),login:z.object({state:z.string(),nickname:z.string()}),canvas:z.object({state:z.string()}),canvasUrl:z.string().optional(),quota:z.object({remaining:z.number().nonnegative(),shortShotBonus:z.number().int().nonnegative().optional(),shortShotOnly:z.boolean().optional(),maxDuration:z.number().nullable().optional()}).optional()}))})
export type DoubaoSubmissionMode = z.infer<typeof modeSchema>
export type AccountSupportedModes = z.infer<typeof supportedModesSchema>
export type CanvasWorkbenchAccount = z.infer<typeof schema>['accounts'][number]
const workbenchRequest=(operation:string,input?:DoubaoSubmission|{id:string;target:DoubaoSubmission['target']})=>
  window.independentJingliu?window.independentJingliu.control(operation,input):request('canvas-workbench/'+operation,input)
export const canvasWorkbenchApi={
  status:async(scope?:{projectId:string;episodeId:string})=>schema.parse(
    scope && !window.independentJingliu
      ? await request('canvas-workbench/status?' + new URLSearchParams(scope))
      : await workbenchRequest('status')
  ),
  enqueue:async(input:DoubaoSubmission)=>transferSchema.parse(await workbenchRequest('enqueue',input)),
  cancel:async(id:string,target:DoubaoSubmission['target'])=>transferSchema.parse(await workbenchRequest('cancel',{id,target})),
  recover:async(id:string,target:DoubaoSubmission['target'])=>schema.parse(await workbenchRequest('recover',{id,target})),
}
