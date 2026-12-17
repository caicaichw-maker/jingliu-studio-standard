import type { SkillAuthoringPurpose } from '../../../../../packages/schemas/skill-authoring'
import { creationAuthoringInstructions } from '../../../../../packages/schemas/creation-instructions'
import { creationDocumentJsonSchema } from '../../../../../packages/schemas/creation-document'

/** Runtime configuration is returned by the authenticated skill resolver. */
export function userSkillAuthoring(purpose: SkillAuthoringPurpose) {
  if (purpose === 'text') return undefined
  return {
    instructions: creationAuthoringInstructions(),
    responseFormat: 'json',
    outputSchema: creationDocumentJsonSchema,
    contextReads: [{ name: 'tapcanvas_production_context_get', args: {} }],
  }
}
