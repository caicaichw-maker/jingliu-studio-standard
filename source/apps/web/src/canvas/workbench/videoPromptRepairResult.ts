import {z} from 'zod'
const review = z.object({
  diagnosis:z.array(z.string().max(3000)).max(40),
  changes:z.array(z.string().max(3000)).max(40),
  remainingRisks:z.array(z.string().max(3000)).max(40),
})
const result = z.discriminatedUnion('status',[
  z.object({status:z.literal('ready'),prompt:z.string().trim().min(1).max(30000),review}),
  z.object({status:z.literal('needs_input'),message:z.string().trim().min(1).max(3000)}),
])
export type VideoPromptRepairReview = z.infer<typeof review>
export function parseVideoPromptRepairResult(text:string): z.infer<typeof result> {
  try {return result.parse(JSON.parse(text))}
  catch {throw new Error('模型未返回有效的优化结果，原稿保留。请检查优化指令的输出格式后重试。')}
}
