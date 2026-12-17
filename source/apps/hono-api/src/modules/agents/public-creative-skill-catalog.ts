import { AgentSkillSchema, type AgentSkillDto } from './agents.schemas'
import { isSkillPickerVisible } from '../../../../../packages/schemas/skill-picker-policy'
import { currentCreativeSkills } from './agent-configuration-catalog'

export function mergeBuiltinPublicSkills(skills: AgentSkillDto[]): AgentSkillDto[] {
  const now = new Date().toISOString(), out = skills.filter(skill => isSkillPickerVisible(skill.key)).map(skill => {
    const entry = currentCreativeSkills.find(item => item.key === skill.key)
    return entry ? { ...skill, name: entry.name, description: entry.description, sortOrder:entry.sortOrder, category: '制作技能', logoUrl: null } : skill
  })
  const entries = currentCreativeSkills
  for (const entry of entries) if (!out.some(skill => skill.key === entry.key)) out.push(AgentSkillSchema.parse({ ...entry,
    content: `# ${entry.name}\n在miim普通对话中使用。必须读取已安装的同名 Skill 及其完整规则文件；不打开旧制作步骤面板。`,
    logoUrl: null, category: '系统技能', enabled: true, visible: true, createdAt: now, updatedAt: now,
  }))
  return out.sort((a, b) => (a.sortOrder ?? Number.MAX_SAFE_INTEGER) - (b.sortOrder ?? Number.MAX_SAFE_INTEGER) || a.name.localeCompare(b.name, 'zh-CN'))
}
