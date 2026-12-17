import { API_BASE } from '../../api/server'
export type WorkbenchPresentation = {
  context: { projectId: string; episodeId: string } | null
  collapsed: boolean
  showBrowser: boolean
  taskId: string | null
  submissionMode?: 'canvas' | 'chat'
  pageAppearance?: 'light' | 'dark'
  activeAccountId?: string | null
}
export type JianyingClip = { id: string; url: string }
export type JianyingTimelineClip = JianyingClip & { instanceId: string; startUs: number; durationUs: number }
export type JianyingLaunchResult = { status: 'started' | 'missing' | 'failed' | 'canceled'; message?: string }
export type MediaSettings = { mediaDirectory: string; draftDirectory: string }
export type JianyingReceipt = { path: string; name: string; clips: number; duration: number }
export type WorkbenchTaskAction = 'refresh-original-failure' | 'acknowledge-unsent' | 'acknowledge-rejection' | 'review-result' | 'continue-chat' | 'retrieve-original'
type WorkbenchControl =
  | { command: 'concurrency'; value: number }
  | { command: 'view-task'; id: string; followSubmission?: boolean; target?:{projectId:string;episodeId:string;shotId:string} }
  | { command: 'overview' }
  | { command: 'reload-page'; id: string }
  | { command: 'page-appearance'; appearance: 'light' | 'dark' }
  | { command: 'manage-task'; action: WorkbenchTaskAction; id: string }
  | { command: 'external-api-mode'; active: boolean; label?: string }
  | { command: 'playback-priority'; active: boolean }
export type DesktopLicense = { usage: 'perpetual'; issuedAt: string }

declare global { interface Window {
  canRestartStudio?: () => boolean
  mingDesktop?: {
  onUpdateVersion?: (listener: (version: string | null) => void) => () => void
  showUpdate?: () => Promise<string | null>
  info?: () => Promise<{ license?: DesktopLicense | null }>; detachableWorkbench?: boolean; focusDetachedWorkbench?: () => void; presentShotPlayback?: (size: {width: number; height: number}) => void; readOnly?: () => Promise<boolean>; onReadOnly?: (listener: (value: boolean) => void) => () => void; chooseDirectory: (input: { kind: 'media' | 'draft'; current: string }) => Promise<string>; launchJianying?: (choose?: boolean) => Promise<JianyingLaunchResult>; openFolder: (directory: string) => Promise<void>; revealFile?: (filePath: string) => Promise<{ revealed: boolean; path?: string }>; quicklookSheet?: (assetUrl:string,duration:number)=>Promise<string|null>; revealLocalAsset?: (assetUrl: string) => Promise<{ revealed: boolean; path?: string; reason?: string }>; setTitleBarOverlay?:(appearance:'dark'|'light'|'charcoal')=>Promise<boolean>;onWorkbenchPresentation?:(callback:(value:WorkbenchPresentation)=>void)=>()=>void;accountRailAction?:(action:number|string)=>Promise<void>;onAccountRail?:(callback:(view:import('../../canvas/workbench/doubao/AccountRail').RailState|null)=>void)=>()=>void;doubaoPlacement?:(input:{accountRail?:boolean;reactRail?:boolean;detached?:boolean;visible:boolean;light:boolean;appearance?:'dark'|'light'|'charcoal';context?:{projectId:string;episodeId:string};bounds?:{x:number;y:number;width:number;height:number;railWidth?:number;page?:{x:number;y:number;width:number;height:number}}})=>Promise<{mode:string}>;doubaoControl?:(input:WorkbenchControl)=>Promise<unknown> } } }
async function request<T>(endpoint: string, body?: unknown): Promise<T> {
  const response = await fetch(`${API_BASE}/desktop-media/${endpoint}`, { credentials: 'include', method: body === undefined ? 'GET' : 'POST', headers: { 'Content-Type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })
  const value: unknown = await response.json()
  if (!response.ok) { const data = value && typeof value === 'object' ? value as Record<string, unknown> : {}; throw new Error(typeof data.message === 'string' ? data.message : typeof data.error === 'string' ? data.error : '本机媒体操作未完成') }
  return value as T
}
export const desktopMediaApi = { settings: () => request<MediaSettings>('settings'), saveSettings: (settings: MediaSettings) => request<MediaSettings>('settings', settings), resolveLocal: (url: string) => request<{ path: string }>('resolve-local', { url }), exportDraft: (input: { projectId: string; flowId: string; chapterId?: string; clips: JianyingClip[]; timeline?: JianyingTimelineClip[] }) => request<JianyingReceipt>('jianying', input) }
