import type { CreativeGuideScope } from './creative-guide'
import type { ProductionDocument, ProductionStyle, ProductionTarget } from './production-document'
export type ProductionAttempt = { id: string; step: 'script' | 'json'; modelKey: string; startedAt: string; finishedAt?: string; error?: string; diagnostics?: Record<string, unknown> }
export type ProductionDraft = {
  id: string; owner: string; scope: CreativeGuideScope; origin: ProductionDocument['origin']; sourceText: string; sourceNodeIds: string[];
  screenplay: string; rawJSON: string; document?: ProductionDocument; error: string;
  status: 'source' | 'script_running' | 'script_ready' | 'json_running' | 'json_ready' | 'failed';
  sourceMedia?: {duration:number;width:number;height:number;aspect:string;frameDuration:number};
  target?: ProductionTarget; visualStyle?: ProductionStyle; archived?: boolean; attempts: ProductionAttempt[]; updatedAt: string;
  liveOutput?: {attemptId:string;step:'script'|'json';text:string};
}
export type ProductionDraftSummary = Pick<ProductionDraft, 'id' | 'scope' | 'origin' | 'status' | 'archived' | 'updatedAt'> & { title: string; hasScreenplay: boolean; hasJSON: boolean }
export type ProductionDraftEdits = Pick<ProductionDraft, 'screenplay' | 'rawJSON'> & { target?: ProductionTarget; visualStyle?: ProductionStyle }
