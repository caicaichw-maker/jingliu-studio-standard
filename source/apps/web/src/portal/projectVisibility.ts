import type { ProjectDto } from '../api/server'

// Reserved identities published by the greeting, one-click and video-production definitions.
// This is a gallery-only rule: keep the project data and workflow capabilities intact.
const systemWorkflowProjectIds = new Set([
  '00000000-0000-4000-8000-000000000101',
  '00000000-0000-4000-8000-000000000111',
  '00000000-0000-4000-8000-000000000141',
])

export function isVisibleInMyCanvases(project: Pick<ProjectDto, 'id'>): boolean {
  return !systemWorkflowProjectIds.has(project.id)
}
