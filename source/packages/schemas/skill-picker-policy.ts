import retiredSkills from '../../apps/agents-cli/retired-skills.json'

/** Explicit lifecycle metadata, never a prose/keyword classifier. Future skills remain visible. */
const hidden = new Set<string>([...retiredSkills, 'skill_default', 'mingstudio-production-bounded',
  'mingstudio-plus-creation',
  'mingstudio-novel-pro', 'mingstudio-novel', 'mingstudio-video-replica',
  'mingstudio-novel-to-screenplay', 'mingstudio-screenplay-to-assets', 'mingstudio-screenplay-to-storyboard',
  'mingstudio-production-document', 'mingstudio-replica-analysis',
  'chapter-metadata', 'cinematic-feel-director', 'mingstudio-guided-creation', 'seedance-emotion-director',
  'tapcanvas-character-card', 'tapcanvas-dialogue-drama', 'tapcanvas-prop-card', 'tapcanvas-scene-card',
  'tapcanvas-source-coverage', 'tapcanvas-storyboard-expert', 'tapcanvas-style-pack',
  'tapcanvas-video-prompt-writer', 'wardrobe-continuity-director'])
export const isSkillPickerVisible = (key: string): boolean => !hidden.has(key)

export function selectedSkillRoute(key: string | null | undefined): 'novel' | 'replica' | 'pro' | 'internal' | 'chat' {
  if (key === 'mingstudio-novel-pro') return 'pro'
  if (key === 'mingstudio-novel') return 'novel'
  if (key === 'mingstudio-video-replica') return 'replica'
  if (key && !isSkillPickerVisible(key)) return 'internal'
  return 'chat'
}
