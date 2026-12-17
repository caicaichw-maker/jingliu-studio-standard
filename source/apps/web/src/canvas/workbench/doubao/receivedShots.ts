import type { Edge, Node } from '@xyflow/react'
import { projectWorkbench } from '../workbenchModel'
import { assertManualNodePrerequisites } from '../../../runner/dag'
import { buildDoubaoNodeDraft, validateDoubaoDraft, doubaoWorkbenchModel, type DoubaoGenerationDraft } from '../../../ui/doubao/doubaoNodeDraft'
import type { VideoCanvasScope } from '../../../../../../packages/schemas/video-generation'
import { desktopCanvasId } from '../../../../../../packages/schemas/video-generation'
import { buildDoubaoSubmissionText } from '../../../../../../packages/schemas/doubao-submission-text'
import { submissionAccount } from '../../../ui/doubao/doubaoAccountSelection'
import { transferSchema } from '../../../ui/doubao/doubaoApi'
import { DOUBAO_VIDEO_MODEL_NAME } from '../../../ui/doubao/doubaoVideoModel'
import type { DoubaoSubmissionMode } from '../../../ui/doubao/canvasWorkbenchApi'

export function projectGenerationShots(nodes: Node[], edges: Edge[], referenceIds: readonly string[]) {
  return projectWorkbench(nodes, edges).filter(item => item.kind === 'video' && !referenceIds.includes(item.id)).map(item => {
    let draft: DoubaoGenerationDraft | null = null
    try {
      draft = buildDoubaoNodeDraft(item.id, nodes, edges, doubaoWorkbenchModel)
      validateDoubaoDraft(draft)
      assertManualNodePrerequisites(item.id, nodes, edges)
      return { ...item, draft, problem: '' }
    } catch (error) {
      return { ...item, draft, problem: error instanceof Error ? error.message : String(error) }
    }
  })
}
export type ReceivedShot = ReturnType<typeof projectGenerationShots>[number] & {
  rawPrompt: string
  readOnly: boolean
  poster?: string
}
export type ReceivedBoard = {
  version: 1
  scope: VideoCanvasScope
  projectName?: string
  name: string
  receivedAt: string
  shots: ReceivedShot[]
}

declare global {
  interface Window {
    jingliuHandoff?: (board: ReceivedBoard, action?: 'open') => Promise<void>
    ensureJingliuBackground?: () => Promise<void>
    onJingliuEdit?: (listener:(input:{scope:VideoCanvasScope;id?:string})=>void)=>void
    independentJingliu?: {
      quit: () => Promise<void>
      boards: () => Promise<ReceivedBoard[]>
      location: () => Promise<VideoCanvasScope | null>
      select: (scope: VideoCanvasScope) => Promise<void>
      control: (operation: string, input?: unknown) => Promise<unknown>
      edit: (scope: VideoCanvasScope, nodeId?: string) => Promise<void>
      exportJianying?: (scope: VideoCanvasScope, draftDirectory?: string) => Promise<
        | { status: 'needs-directory' }
        | { status: 'exported'; receipt: { path: string; name: string; clips: number; duration: number } }
      >
    }
  }
}

export function orderGenerationShots<T extends {id:string;clipIndex:number|null}>(items:T[],nodes:Node[]) {
  const byId=new Map(nodes.map(node=>[node.id,node]))
  const order=(item:T)=>{
    const value=byId.get(item.id)?.data?.novelLayoutOrder
    return typeof value==='number'&&Number.isFinite(value)?value:item.clipIndex??Number.MAX_SAFE_INTEGER
  }
  return [...items].sort((a,b)=>{
    const left=byId.get(a.id)?.position,right=byId.get(b.id)?.position
    return order(a)-order(b)||(left?.y??0)-(right?.y??0)||(left?.x??0)-(right?.x??0)||a.id.localeCompare(b.id)
  })
}

export async function generateReceivedShot(board: ReceivedBoard, id: string, account: string, mode: DoubaoSubmissionMode) {
  const shot = board.shots.find(item => item.id === id)
  if (!window.independentJingliu || !shot?.draft || shot.readOnly || shot.busy || shot.problem)
    throw Error(shot?.problem || '此分镜未准备好，请回画布核对后重新交接')
  const draft = shot.draft
  validateDoubaoDraft(draft)
  const text = buildDoubaoSubmissionText(draft.submissionPrompt ?? draft.editorPrompt ?? draft.prompt, draft.references, draft.referenceMentions, draft.editorPrompt !== undefined)
  const target = { projectId: board.scope.projectId, episodeId: desktopCanvasId(board.scope), shotId: id }
  return transferSchema.parse(await window.independentJingliu.control('enqueue', {
    ...submissionAccount(account), mode, title: draft.title, text, model: DOUBAO_VIDEO_MODEL_NAME,
    duration: draft.duration, ratio: draft.ratio, images: draft.references, videos: draft.videos,
    target,
    sourceSnapshot: { prompt: draft.prompt, submissionText: text, referenceImages: draft.references, referenceVideos: draft.videos, target, createdAt: new Date().toISOString() },
  }))
}
