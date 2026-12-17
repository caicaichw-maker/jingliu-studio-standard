import { z } from 'zod'
import { API_BASE } from '../../api/server'
import type { DoubaoAccountSelection } from './doubaoAccountSelection'

const accountSchema = z.object({
  id: z.string(), name: z.string(), nickname: z.string().optional(), status: z.string(),
  online: z.boolean(), loginState: z.string(), enabled: z.boolean(),
  usedToday: z.number(), dailyLimit: z.number(), reserved: z.number(), remaining: z.number(),
  baseDailyLimit: z.number().optional(), todayExtra: z.number().optional(),
  activity: z.object({ taskId:z.string(), title:z.string(), phase:z.string(), active:z.boolean(), label:z.string(),message:z.string(),waitingReason:z.string(),accountId:z.string(),accountName:z.string() }).nullable().optional(),
  scheduling: z.object({state:z.string(),label:z.string(),reason:z.string()}).optional(),
  message: z.string().optional(), browserMode: z.string().optional(),
})
export const transferSchema = z.object({
  id: z.string(), title: z.string(), phase: z.string(), accountId: z.string(),
  target: z.object({ projectId: z.string(), episodeId: z.string(), shotId: z.string() }),
  accountName: z.string().optional(), progress: z.string().optional(), error: z.string().optional(),
  waitingReason:z.string().optional(), platformFailure:z.string().optional(),
  platformText: z.string().optional(), platformGenerating:z.boolean().optional(),
  chatConfirmationObservedAt:z.string().optional(),
  canCheckManualChat:z.boolean().optional(),
  sendIntentAt: z.string().nullish(), nodeId: z.string().nullish(),
  localVideo: z.string().nullish(), acknowledged: z.boolean().nullish(), reviewedAt: z.string().nullish(),
  warning: z.string().optional(), video: z.string().optional(), stage: z.string().optional(),
  submittedAt: z.string().optional(), uncertainSubmission: z.boolean().optional(),
  quotaRecorded: z.boolean().optional(), retryAllowed: z.boolean().optional(),
  supersededBy: z.string().optional(), createdAt: z.string().optional(),
  resultMode: z.string().optional(),
  mode: z.enum(['canvas','chat']).optional(),
  isolatedCanvas: z.boolean().optional(),
  conversationUrl: z.string().optional(),
  canvasUrl: z.string().optional(),
  resultVariant: z.literal('local-parser').optional(),
  automatic: z.boolean().optional(),
  sourceSnapshot: z.object({ prompt: z.string().optional() }).passthrough().optional(),
})
const statusSchema = z.object({
  accounts: z.array(accountSchema), transfers: z.array(transferSchema),
  managed: z.object({
    available: z.boolean(),
    accounts: z.array(z.object({ id: z.string(), active: z.object({ id: z.string(), returning: z.boolean().optional() }).nullable() })).optional(),
  }).optional(),
})
export type DoubaoAccount = z.infer<typeof accountSchema>
export type DoubaoTransfer = z.infer<typeof transferSchema>
export type DoubaoStatus = z.infer<typeof statusSchema>
export type DoubaoTarget = DoubaoTransfer['target']
export type DoubaoReference = { name: string; type: 'reference'; url: string }
export type DoubaoVideoReference = { name:string;url:string }
export type DoubaoOperation = 'accounts' | 'open' | 'confirm' | 'cancel' | 'retry' | 'allow-retry' | 'show-manager'
export type DoubaoSubmission = {
  mode?:'canvas'|'chat'
  inlinePrompt?:string
  referenceMentions?:Array<{token:string;url:string}>
  target: DoubaoTarget; title: string; text: string; model: string
  duration: number; ratio: string; images: DoubaoReference[]
  videos?:DoubaoVideoReference[]
} & DoubaoAccountSelection

export async function request(path: string, body?: unknown): Promise<unknown> {
  const response = await fetch(`${API_BASE}/doubao/${path}`, {
    credentials: 'include', method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(40000),
  })
  const value: unknown = await response.json()
  if (!response.ok) {
    const failure = z.object({ message: z.string().optional(), error: z.string().optional() }).safeParse(value)
    throw new Error(failure.success ? failure.data.message || failure.data.error || `豆包通道返回 ${response.status}` : `豆包通道返回 ${response.status}`)
  }
  return value
}
export const doubaoApi = {
  status: async (): Promise<DoubaoStatus> => statusSchema.parse(await request('status')),
  operate: async (operation: DoubaoOperation, body: Record<string, unknown>): Promise<DoubaoStatus> =>
    statusSchema.parse(await request(operation, body)),
  enqueue: async (body: DoubaoSubmission): Promise<DoubaoTransfer> => transferSchema.parse(await request('enqueue', body)),
}
