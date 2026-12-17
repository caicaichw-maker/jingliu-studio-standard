import type {DoubaoReferenceMention} from '../../../../../packages/schemas/doubao-submission-text'
import {DOUBAO_REFERENCE_HEADING,withDoubaoReferenceLegend} from '../../../../../packages/schemas/doubao-submission-text'
export const DOUBAO_INLINE_REFERENCE_HEADING=DOUBAO_REFERENCE_HEADING
/** Always project the actual ordered attachments, including after source images change. */
export function doubaoInlinePrompt(prompt:string,images:readonly {name:string;url:string;token?:string}[],_mentions:readonly DoubaoReferenceMention[],_adopted:boolean):string{
 return withDoubaoReferenceLegend(prompt,images.filter(image=>Boolean(image.url)))
}
