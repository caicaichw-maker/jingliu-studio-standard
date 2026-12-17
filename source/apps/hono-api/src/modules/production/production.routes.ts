import { Hono } from 'hono'
import { z } from 'zod'
import type { AppEnv } from '../../types'
import { authMiddleware } from '../../middleware/auth'
import { AppError, honoErrorHandler } from '../../middleware/error'
import { ProductionStyleSchema, ProductionTargetSchema, productionDocumentJsonSchema } from '../../../../../packages/schemas/production-document'
import { productionDocumentExample } from '../../../../../packages/schemas/production-example'
import { createProductionDraft, beginProductionStep, checkedDraft, latestProductionDraft, archiveProductionDraft, listProductionDrafts, resumeProductionDraft } from './drafts.service'
import { importProductionFile } from './import.service'
import {streamProductionDraft} from './draft-stream.routes'
import { creationDocumentJsonSchema } from '../../../../../packages/schemas/creation-document'
import { loadCreationContext } from './creation-context'
import { creationOutputInstructions } from '../../../../../packages/schemas/creation-instructions'
import { requireMsxImportRequest } from './msx-turn'

export const productionRouter = new Hono<AppEnv>()
productionRouter.onError((error,c)=>error.name==='ZodError'?c.json({message:'制作配置或文件字段不符合格式，请核对必填项。',details:error.message,code:'production_validation_failed'},422):honoErrorHandler(error,c))
const scope = z.object({ projectId: z.string().min(1), flowId: z.string().min(1), chapterId: z.string().optional() }).strict()
productionRouter.use('*', authMiddleware)
productionRouter.get('/format', c => c.json({ schema: productionDocumentJsonSchema, example: productionDocumentExample, creationSchema: creationDocumentJsonSchema }))
productionRouter.get('/context', async c => c.json(await loadCreationContext(c, c.get('userId')!, scope.parse(c.req.query()))))
productionRouter.get('/drafts/latest', async c => {
  const {replica,...query}=c.req.query()
  return c.json({ draft: await latestProductionDraft(c, c.get('userId')!, scope.parse(query), replica === 'true') })
})
productionRouter.get('/drafts', async c => {
  const { replica, ...query } = c.req.query()
  return c.json({ drafts: await listProductionDrafts(c, c.get('userId')!, scope.parse(query), replica === 'true') })
})
productionRouter.post('/drafts', async c => {
  const input = z.object({ scope, origin: z.enum(['novel', 'script', 'replica']), sourceText: z.string().max(48000), sourceNodeIds: z.array(z.string()).max(21) }).strict().parse(await c.req.json())
  return c.json({ draft: await createProductionDraft(c, c.get('userId')!, input) }, 201)
})
productionRouter.get('/drafts/:id', async c => c.json({ draft: await checkedDraft(c, c.get('userId')!, z.string().uuid().parse(c.req.param('id'))) }))
productionRouter.get('/drafts/:id/events',async c=>streamProductionDraft(c,c.get('userId')!,z.string().uuid().parse(c.req.param('id'))))
productionRouter.post('/drafts/:id/resume', async c => {
  const input = z.object({ scope }).strict().parse(await c.req.json())
  return c.json({ draft: await resumeProductionDraft(c, c.get('userId')!, z.string().uuid().parse(c.req.param('id')), input.scope) })
})
productionRouter.post('/drafts/:id/archive', async c => {
  const input = z.object({ screenplay: z.string().max(50000).optional(), rawJSON: z.string().max(4_000_000).optional(), target: z.unknown().optional(), visualStyle: z.unknown().optional() }).strict().parse(await c.req.json())
  const { target, visualStyle, ...edits } = input
  await archiveProductionDraft(c, c.get('userId')!, z.string().uuid().parse(c.req.param('id')), { ...edits, ...(target ? {target:ProductionTargetSchema.parse(target)} : {}), ...(visualStyle ? {visualStyle:ProductionStyleSchema.parse(visualStyle)} : {}) })
  return c.json({archived:true})
})
productionRouter.post('/drafts/:id/generate', async c => {
  const input = z.object({ step: z.enum(['script', 'json']), modelKey: z.string().min(1), reasoningEffort: z.enum(['minimal','low','medium','high','xhigh']).optional(), authorVersion: z.string().optional(), adaptationMode: z.enum(['faithful', 'reconstruct']).optional(), screenplay: z.string().max(50000).optional(), target: z.unknown().optional(), visualStyle: z.unknown().optional() }).strict().parse(await c.req.json())
  const { target: rawTarget, visualStyle: rawStyle, ...rest } = input
  const parsed = { ...rest, ...(rawTarget ? { target: ProductionTargetSchema.parse(rawTarget) } : {}), ...(rawStyle ? { visualStyle: ProductionStyleSchema.parse(rawStyle) } : {}) }
  return c.json({ draft: await beginProductionStep(c, c.get('userId')!, z.string().uuid().parse(c.req.param('id')), parsed) }, 202)
})
productionRouter.post('/import', async c => {
  const input = z.object({ scope, rawJSON: z.string().min(1).max(4_000_000), creationStyle: z.unknown().optional(), reuseSnapshot: z.record(z.string(), z.string()).optional(), videoAspect: z.enum(['16:9','9:16','1:1','4:3','3:4','3:2','2:3']).optional(), msxSource: z.object({ turnId: z.string().min(1).max(160), sessionKey: z.string().min(1).max(2000) }).strict().optional() }).strict().parse(await c.req.json())
  try {
    const owner = c.get('userId')!
    if (input.msxSource) {
      if (input.creationStyle || input.videoAspect) throw new Error('MSX 导入须沿用本次开拍设置')
      const msx = await requireMsxImportRequest(c, owner, input.scope, input.msxSource)
      return c.json(await importProductionFile(c, owner, input.scope, input.rawJSON, {}, msx.settings.style, input.reuseSnapshot, msx.settings.aspect, msx))
    }
    return c.json(await importProductionFile(c, owner, input.scope, input.rawJSON, {}, input.creationStyle ? ProductionStyleSchema.parse(input.creationStyle) : undefined, input.reuseSnapshot, input.videoAspect))
  }
  catch (error: unknown) { if (error instanceof AppError) throw error; throw new AppError(error instanceof Error ? error.message : String(error), { status: 422, code: 'production_file_invalid' }) }
})
productionRouter.post('/instructions', async c => {
  const input = z.object({ origin: z.enum(['novel', 'script', 'replica']), target: z.unknown(), visualStyle: z.unknown(), authorVersion: z.string().optional() }).strict().parse(await c.req.json())
  const target = ProductionTargetSchema.parse(input.target), visualStyle = ProductionStyleSchema.parse(input.visualStyle)
  return c.json({ text: `${creationOutputInstructions()}\n\n本次导入配置：\n${JSON.stringify({ origin: input.origin, target, visualStyle }, null, 2)}` })
})
