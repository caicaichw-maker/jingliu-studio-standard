/** Shared persisted contract. Stage meaning and order are authored by the Agent. */
export const RETIRED_CREATIVE_SKILLS: readonly string[] = ['mingstudio-novel', 'mingstudio-original', 'mingstudio-script']
export type CreativeGuideMode = 'stepwise' | 'build_all';
export type CreativeGuideStage = {
  id: string; title: string; purpose: string; completion: 'review' | 'media';
  status: 'pending' | 'review' | 'confirmed';
  summary: string; nodeIds: string[]; contentHash: string | null;
  /** 串行批次：该阶段属于哪个复刻批次；老数据缺省视为第一批。 */
  batchId?: string;
};
export type CreativeGuideChapterRange = {
  from: string; to: string; fromTitle: string; toTitle: string;
};
/** 视频复刻的串行批次：同一时刻只有 active 批次可推进。 */
export type CreativeGuideBatch = {
  id: string; title: string; sourceNodeId: string | null;
  /** Product/reference images provided with this source; not generated results. */
  materialNodeIds?: string[];
  brief?: string;
  status: 'queued' | 'active' | 'done';
};
export type CreativeGuide = {
  version: 1; id: string; revision: number; title: string; mode: CreativeGuideMode;
  /** Agent-authored brief, preserved to carry settled user requirements forward. */
  brief?: string;
  sourceNodeIds: string[]; sourceHash: string; skillIds: string[]; skillKey?: string;
  chapterRange?: CreativeGuideChapterRange; stages: CreativeGuideStage[];
  activeStageId: string | null; updatedAt: string;
  /** 复刻串行批次列表；非复刻或老数据可缺省。 */
  batches?: CreativeGuideBatch[];
  activeBatchId?: string | null;
};
export type CreativeGuideScope = { projectId: string; flowId: string; chapterId?: string };
export function isRetiredCreativeGuide(guide: Pick<CreativeGuide, 'skillIds' | 'skillKey'>): boolean {
  return RETIRED_CREATIVE_SKILLS.includes(guide.skillKey ?? '') || guide.skillIds.some(key => RETIRED_CREATIVE_SKILLS.includes(key))
}
