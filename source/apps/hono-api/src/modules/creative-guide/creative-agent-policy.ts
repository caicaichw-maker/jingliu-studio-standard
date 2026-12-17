import { readRemoteToolSurfaceMetadata } from '../task/agents-bridge-remote-tool-surface';
/** Product authorization boundary. Media analysis is separate from creating media. */
export function isManualCreativeTool(name:string):boolean {
  const metadata=readRemoteToolSurfaceMetadata(name);
  if(['paid_media_generation','one_click_video','workflow_execution','book_read','book_persistence','execution_diagnostics','diagnostic_reviewer'].includes(metadata.capability))return false;
  // These legacy helpers depend on the platform relay or create derived media.
  // Source analysis in this product uses the selected-model analyze tools instead.
  return !['tapcanvas_books_list','tapcanvas_story_preview_orchestrate','tapcanvas_director_desk','tapcanvas_prompt_library_sync','tapcanvas_decompose_video','tapcanvas_distill_director_breakdown','tapcanvas_video_compare','tapcanvas_master_storyboard_split'].includes(name);
}
