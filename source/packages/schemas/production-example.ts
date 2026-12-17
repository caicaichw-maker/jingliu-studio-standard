import type { ProductionDocument } from './production-document'

/** Deliberately fictional format example, never a generation result or fallback. */
export const productionDocumentExample: ProductionDocument = {
  format: 'mingstudio-production', version: 1, title: '格式示例：门前的约定', origin: 'script',
  target: { model: 'mingstudio:doubao-seedance-2.0-fast', label: '豆包 · Seedance 2.0 Fast', aspect: '16:9', maxDuration: 15 },
  visualStyle: { styleId: 'custom', styleName: '示例画风', stylePrompt: '二维手绘动画，克制色彩，清晰人物轮廓。', referenceImageUrl: null },
  scriptText: '示例剧本：小禾站在屋门前。阿川从屋内走出，说：“明天见。”小禾点头。',
  episodes: [{ id: 'ep1', title: '示例第一集', scenes: [{ id: 'scene1', title: '屋门前，傍晚' }] }],
  assets: [{ id: 'character1', role: 'character', aspect: '16:9', name: '示例角色 · 小禾', prompt: '二维手绘角色参考板：年轻女性小禾，短发，米色外套。干净背景，面部特写、去头全身正面、保留头部的全身侧面及背面。各视图身份服装一致，无文字。', referenceIds: [], voice: '轻柔自然女声', stateVersion: '日常外套' },
    { id: 'scene1-image', role: 'scene', aspect: '16:9', name: '示例场景 · 屋门前', prompt: '二维手绘无人场景：木门朝向小巷，左侧一扇窗，傍晚柔和自然光，固定空间布局，画面无人物。', referenceIds: [], voice: '', stateVersion: '傍晚' }],
  shots: [{ id: 'shot1', episodeId: 'ep1', sceneIds: ['scene1'], label: '示例分镜 · 点头告别', duration: 6, prompt: '二维手绘动画，傍晚屋门前。0–3秒，中景，小禾站在门外，望向屋内。3–6秒，屋内传来阿川自然男声：“明天见。”小禾轻轻点头。参考角色图控制小禾身份与服装，场景图控制门窗位置。保持人物比例和光向连续。', referenceIds: ['character1', 'scene1-image'] }],
  selfCheck: '这是供查看字段结构的虚构示例，不代表已经生成图片或视频。',
}
