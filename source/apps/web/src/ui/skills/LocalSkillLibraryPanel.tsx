import React from 'react'
import { Alert, Button, Group, Modal, ScrollArea, Stack, Tabs, Text, TextInput } from '@mantine/core'
import type { AgentSkillDto, UserContextAssetDto } from '../../api/server'
import { SkillEditorDialog } from './SkillEditorDialog'
import type { SkillLibraryData } from './useSkillLibraryData'
import './SkillLibraryDialog.css'

type Props = {
  active: boolean
  data: SkillLibraryData
  selectedOfficialIds?: readonly string[]
  onToggleOfficial?: (skill: AgentSkillDto) => void
  selectionMode?: 'single' | 'multiple'
}

export function LocalSkillLibraryPanel({ active, data, selectedOfficialIds = [], onToggleOfficial, selectionMode = 'multiple' }: Props): JSX.Element {
  const [tab, setTab] = React.useState<string | null>('system')
  const [query, setQuery] = React.useState('')
  const [editorOpen, setEditorOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<{ skill: UserContextAssetDto; content: string } | null>(null)
  const [reading, setReading] = React.useState(false)
  const [deleting, setDeleting] = React.useState<UserContextAssetDto | null>(null)
  React.useEffect(() => { if (active) void data.load() }, [active, data.load])
  const normalized = query.trim().toLocaleLowerCase('zh-CN')
  const matches = (skill: { name: string; description?: string | null }): boolean => !normalized || `${skill.name} ${skill.description || ''}`.toLocaleLowerCase('zh-CN').includes(normalized)
  const systemSkills = data.officialSkills.filter(matches)
  const personalSkills = data.personalSkills.filter(matches)
  const edit = async (skill: UserContextAssetDto): Promise<void> => {
    setReading(true)
    try { const content = await data.loadPersonalSkillContent(skill.id); if (content !== null) { setEditing({ skill, content }); setEditorOpen(true) } }
    finally { setReading(false) }
  }
  return <Stack gap="md">
    <Text size="sm" c="dimmed">系统技能与本机导入的个人技能。可在 Agent 配置里调整技能启停。</Text>
    <TextInput aria-label="搜索本地技能" placeholder="搜索技能名称或说明" value={query} onChange={event => setQuery(event.currentTarget.value)} />
    <Tabs value={tab} onChange={setTab}>
      <Tabs.List><Tabs.Tab value="system">系统技能（{data.officialSkills.length}）</Tabs.Tab><Tabs.Tab value="personal">个人技能（{data.personalSkills.length}）</Tabs.Tab></Tabs.List>
      <Tabs.Panel value="system" pt="sm">
        <ScrollArea.Autosize mah="min(58dvh, 540px)">
          {systemSkills.map(skill => <div className="ming-local-skill" key={skill.id}>
            <div className="ming-local-skill__copy"><Text size="sm" fw={600}>{skill.name || skill.key}</Text><Text size="xs" c="dimmed">{skill.description || skill.key}</Text></div>
            {onToggleOfficial ? <Button size="compact-xs" variant={selectedOfficialIds.includes(skill.id) ? 'light' : 'subtle'} aria-pressed={selectedOfficialIds.includes(skill.id)} onClick={() => onToggleOfficial(skill)}>{selectedOfficialIds.includes(skill.id) ? '取消选择' : selectionMode === 'single' ? '使用' : '选择'}</Button> : null}
          </div>)}
          {!data.loading && !systemSkills.length ? <Text c="dimmed" size="sm" py="md">没有匹配的系统技能。</Text> : null}
        </ScrollArea.Autosize>
      </Tabs.Panel>
      <Tabs.Panel value="personal" pt="sm">
        <Group justify="flex-end" mb="sm"><Button size="xs" variant="default" onClick={() => { setEditing(null); setEditorOpen(true) }}>导入技能</Button></Group>
        <ScrollArea.Autosize mah="min(58dvh, 540px)">
          {personalSkills.map(skill => <div className="ming-local-skill" key={skill.id}>
            <div className="ming-local-skill__copy"><Text size="sm" fw={600}>{skill.name || skill.fileName}</Text><Text size="xs" c="dimmed">{skill.authoringPurpose === 'production' ? '资产与分镜制作' : '普通文字'} · {skill.description || skill.fileName}</Text></div>
            <Group gap={4} wrap="nowrap"><Button size="compact-xs" variant="subtle" disabled={reading || Boolean(data.updatingPersonalId)} onClick={() => void edit(skill)}>编辑</Button><Button size="compact-xs" variant="subtle" color="red" disabled={Boolean(data.updatingPersonalId)} onClick={() => setDeleting(skill)}>删除</Button></Group>
          </div>)}
          {!data.loading && !personalSkills.length ? <Text c="dimmed" size="sm" py="md">还没有匹配的个人技能，可导入 Markdown 技能文件。</Text> : null}
        </ScrollArea.Autosize>
      </Tabs.Panel>
    </Tabs>
    {data.loading ? <Text role="status" size="sm" c="dimmed">正在读取技能…</Text> : null}
    {data.error ? <Alert color="red" title="技能加载或操作失败">{data.error}</Alert> : null}
    <SkillEditorDialog opened={editorOpen} initialValue={editing} submitting={data.uploading || Boolean(data.updatingPersonalId)} onClose={() => setEditorOpen(false)} onSubmit={async draft => { const result = editing ? await data.updatePersonalSkill(editing.skill, draft) : await data.uploadPersonalSkill(draft); if (result) setEditorOpen(false); return Boolean(result) }} />
    <Modal opened={Boolean(deleting)} onClose={() => setDeleting(null)} title="删除个人技能" centered size="sm" zIndex={10300}>
      <Text size="sm">将永久移除“{deleting?.name}”，无法恢复。</Text>
      <Group justify="flex-end" mt="md"><Button variant="default" disabled={Boolean(data.updatingPersonalId)} onClick={() => setDeleting(null)}>取消</Button><Button color="red" loading={Boolean(data.updatingPersonalId)} onClick={() => { if (deleting) void data.deletePersonalSkill(deleting).then(success => { if (success) setDeleting(null) }) }}>删除</Button></Group>
    </Modal>
  </Stack>
}
