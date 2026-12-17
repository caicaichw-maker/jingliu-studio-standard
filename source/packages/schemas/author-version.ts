import { z } from 'zod'
export const AuthorStageSchema = z.enum(['novel_script', 'production_assets', 'production_shots', 'production_document', 'replica_analysis', 'video_replica'])
export type AuthorStage = z.infer<typeof AuthorStageSchema>
export const AuthorVersionSchema = z.object({ id: z.string().min(1), skillKey: z.string().min(1), stage: AuthorStageSchema, label: z.string().min(1), contract: z.string().min(1), version: z.string().min(1), default: z.boolean() }).strict()
export type AuthorVersion = z.infer<typeof AuthorVersionSchema>
export const AuthorSelectionsSchema = z.object({ novel_script: z.string().optional(), production_assets: z.string().optional(), production_shots: z.string().optional(), production_document: z.string().optional(), replica_analysis: z.string().optional(), video_replica: z.string().optional() }).strict()
export type AuthorSelections = z.infer<typeof AuthorSelectionsSchema>
export const AUTHOR_CONTRACTS: Record<AuthorStage, string> = { novel_script: 'screenplay-text-v1', production_assets: 'novel-assets-v1', production_shots: 'novel-shots-v1', production_document: 'mingstudio-production-v1', replica_analysis: 'replica-analysis-text-v1', video_replica: 'mingstudio-production-v1' }
