import { Hono } from 'hono'
import { z } from 'zod/v4'
import type { AppEnv } from '../../types'
import { authMiddleware } from '../../middleware/auth'
import { honoErrorHandler } from '../../middleware/error'
import { ProCreateSchema, ProGenerateSchema, ProScopeSchema } from '../../../../../packages/schemas/novel-pro'
import { beginProStage, checkedProDraft, createProDraft, importProDraft, listCheckedProDrafts } from './pro.service'
import { streamProDraft } from './pro-stream.routes'
import { loadProProjectAssets } from './pro-project-assets'

export const novelProRouter = new Hono<AppEnv>()
novelProRouter.use('*',authMiddleware)
novelProRouter.onError((error,c)=>error.name==='ZodError'?c.json({message:'输入或文档字段不符合格式，请核对当前内容。',details:error.message},422):honoErrorHandler(error,c))
novelProRouter.get('/project-assets',async c=>c.json({assets:await loadProProjectAssets(c,c.get('userId')!,ProScopeSchema.parse(c.req.query()))}))
novelProRouter.get('/drafts',async c=>c.json({drafts:await listCheckedProDrafts(c,c.get('userId')!,ProScopeSchema.parse(c.req.query()))}))
novelProRouter.post('/drafts',async c=>c.json({draft:await createProDraft(c,c.get('userId')!,ProCreateSchema.parse(await c.req.json()))},201))
novelProRouter.get('/drafts/:id',async c=>c.json({draft:await checkedProDraft(c,c.get('userId')!,z.string().uuid().parse(c.req.param('id')))}))
novelProRouter.get('/drafts/:id/events',async c=>streamProDraft(c,c.get('userId')!,z.string().uuid().parse(c.req.param('id'))))
novelProRouter.post('/drafts/:id/generate',async c=>c.json({draft:await beginProStage(c,c.get('userId')!,z.string().uuid().parse(c.req.param('id')),ProGenerateSchema.parse(await c.req.json()))},202))
novelProRouter.post('/drafts/:id/import',async c=>{
  const input=z.object({expectedRevision:z.number().int().nonnegative()}).strict().parse(await c.req.json())
  return c.json(await importProDraft(c,c.get('userId')!,z.string().uuid().parse(c.req.param('id')),input.expectedRevision))
})
