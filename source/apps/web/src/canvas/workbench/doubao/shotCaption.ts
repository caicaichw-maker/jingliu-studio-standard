import type {EditSegment,TimelineShot} from './timelineDraft'
/** The source shot number is shared with the sidebar; segment position is an edit detail. */
export function createShotCaption(shots:readonly TimelineShot[]):(clip:EditSegment)=>string {
  const labels=new Map(shots.map((shot,index)=>[shot.id,`${String(index+1).padStart(2,'0')} · ${shot.label}`]))
  return clip=>labels.get(clip.shotId)??'已移除的画布分镜'
}
