export type ChatQuickActionGroup='context'|'project'|'starter'
export type ChatQuickActionPreset={key:string;label:string;description:string;prompt:string;group:ChatQuickActionGroup;disabled?:boolean}
type Input={currentProjectId:string|null;currentProjectName:string|null;hasFocusedReference:boolean;selectedNodeLabel:string|null;selectedNodeKind:string|null;hasStoryboardContext:boolean}
export function buildChatInspirationQuickActions(input:Input,t:(s:string)=>string):ChatQuickActionPreset[]{
 const manual='先和我讨论需要的内容，再按创作步骤保存节点。每一步完成后等待我修改或确认，不自动生成图片、视频或音频。'
 const actions:ChatQuickActionPreset[]=[]
 if(input.selectedNodeKind)actions.push({key:'selected-discuss',label:t('讨论当前节点'),description:t('根据真实内容讨论修改，确认后再继续'),group:'context',prompt:`请读取当前选中节点，与我讨论如何修改。${manual}`})
 actions.push({key:'guided-story',label:t('从想法开始创作'),description:t('先聊清楚想法，再逐步准备剧本、分镜和提示词'),group:'starter',prompt:`我想开始对话式创作，请先问我想法或正文来源，以及是逐步确认还是先搭全部节点。${manual}`},
 {key:'guided-replica',label:t('视频复刻与改编'),description:t('从真实原片开始，逐步讨论镜头、替换资料和视频提示词'),group:'starter',prompt:`我想做视频复刻或改编。请先和我确认原片来源、保留与替换范围、工作方式；没有原片时先等我导入。${manual}`},
 {key:'guided-existing',label:t('继续当前创作步骤'),description:t('读取已保存进度，继续当前开放的一步'),group:'project',disabled:!input.currentProjectId,prompt:`请读取当前画布已有的创作步骤，告诉我当前等待确认或修改的内容。${manual}`})
 return actions
}
