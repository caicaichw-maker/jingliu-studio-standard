import { creationDocumentJsonSchema } from './creation-document'

/** Shared output protocol, independent of the user's creative instructions. */
export function creationAuthoringInstructions(): string {
  return '请按我选择的创作指令处理已确认剧本，交付唯一的 miimTV 制作 JSON v2。不要预选模型、画风、画幅或分辨率；画风在导入时选择，模型规格在节点生成时选择。只输出JSON，不生成媒体或修改画布。\n资产与分镜提示词必须完整，各引用编号必须准确。reuse仅可使用本次真实项目资产目录中的sourceId；没有资料不能猜来源。scriptText保留确认剧本。\nfacts.contextReads中的tapcanvas_production_context_get提供当前画布、项目真实图片和前集资料。currentCanvas是本集，continuity.previousCanvases是前集承接依据。本集内容以用户提供的本集确认剧本为准，不用前集剧本代替本集正文；缺少本集剧本时说明所需资料。创作方法沿用用户所选技能，输出字段遵循软件提供的合同。'
}

export function creationOutputInstructions(): string {
  const replicaTiming = '视频复刻（origin 为 replica）按原片自然转场分段。每段 shots[].duration 用整数秒，豆包支持 4–15 秒。提示词从本段 0 秒写起，片内切点可用小数，最后一个镜头的结束时间等于 duration。源时间留在拆解记录或自检，分镜提示词和标题只用本段时间。优先在无对白的转场或收尾调整整数差，保留完整台词和动作。'
  return `${creationAuthoringInstructions()}\n${replicaTiming}\n输出规范：\n${JSON.stringify(creationDocumentJsonSchema, null, 2)}`
}
