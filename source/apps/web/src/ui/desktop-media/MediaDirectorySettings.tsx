import React from 'react'
import { Alert, Button, Group, Stack, Text, TextInput } from '@mantine/core'
import { IconFolder, IconFolderOpen } from '@tabler/icons-react'
import { desktopMediaApi, type MediaSettings } from './desktopMediaApi'
export function MediaDirectorySettings({ section }: { section?: 'media' | 'draft' }): JSX.Element {
  const [value, setValue] = React.useState<MediaSettings | null>(null)
  const [busy, setBusy] = React.useState(false), [error, setError] = React.useState(''), [saved, setSaved] = React.useState(false)
  React.useEffect(() => { let active = true; desktopMediaApi.settings().then(data => { if (active) setValue(data) }).catch((error: unknown) => { if (active) setError(String(error)) }); return () => { active = false } }, [])
  const perform = async (action: () => Promise<void>) => { setBusy(true); setError(''); setSaved(false); try { await action() } catch (error: unknown) { setError(error instanceof Error ? error.message : String(error)) } finally { setBusy(false) } }
  const kinds: ReadonlyArray<'media' | 'draft'> = section ? [section] : ['media', 'draft']
  return <Stack className="media-directory-settings" gap="md">
    <div className="settings-section-heading"><h2 className="settings-section-title">{section === 'draft' ? '剪映草稿目录' : section === 'media' ? '素材存放位置' : '文件与剪映'}</h2></div>
    {section === 'draft' && <details className="directory-guide"><summary className="directory-guide-title">在哪里查看剪映草稿路径？</summary><ol className="directory-guide-steps"><li className="directory-guide-step">打开剪映的设置，找到「草稿位置」或「草稿保存位置」。</li><li className="directory-guide-step">复制该路径到下方，或选择同一个文件夹。</li></ol><Text className="directory-guide-note" size="xs" c="dimmed">请选择草稿总目录。</Text></details>}
    {value ? kinds.map(kind => { const key = kind === 'media' ? 'mediaDirectory' : 'draftDirectory'; return <Stack className="directory-field-group" key={kind} gap="sm"><TextInput className="directory-path-input" leftSection={<IconFolder className="directory-field-icon" size={17}/>} label={kind === 'media' ? '图片与视频存放文件夹' : '剪映草稿目录'} placeholder={kind === 'media' ? '输入路径，或点击下方选择文件夹' : '粘贴剪映的草稿保存路径'} value={value[key]} onChange={event => { setValue({ ...value, [key]: event.currentTarget.value }); setSaved(false) }} disabled={busy}/>
      {(window.mingDesktop?.chooseDirectory || window.mingDesktop?.openFolder) && <Group className="directory-choose-row" gap="xs">
        {window.mingDesktop?.chooseDirectory && <Button className="directory-choose-button" leftSection={<IconFolderOpen className="directory-choose-icon" size={16}/>} variant="default" disabled={busy} onClick={() => void perform(async () => { const chosen = await window.mingDesktop!.chooseDirectory({ kind, current: value[key] }); if (chosen) setValue({ ...value, [key]: chosen }) })}>选择文件夹</Button>}
        {window.mingDesktop?.openFolder && value[key]?.trim() && <Button className="directory-open-button" leftSection={<IconFolder size={15}/>} variant="subtle" disabled={busy} onClick={() => void perform(async () => { await window.mingDesktop!.openFolder(value[key].trim()) })}>打开文件夹</Button>}
      </Group>}
      <Text className="directory-change-note" size="xs" c="dimmed">{kind === 'media' ? '仅新素材写入此处，已有文件保留原位。' : '保存后，每次导出会创建一个新草稿，不覆盖原有项目。'}</Text>
    </Stack> }) : <Text className="directory-loading" size="sm" role="status">正在读取目录设置…</Text>}
    {error && <Alert className="directory-error" color="red" title="目录设置未完成">{error}</Alert>}{saved && <Text className="directory-saved" size="sm" role="status">目录已保存。</Text>}
    <Group className="directory-save-row"><Button className="directory-save-button" color="mingPurple" disabled={!value} loading={busy} onClick={() => void perform(async () => { if (value) { setValue(await desktopMediaApi.saveSettings(value)); setSaved(true) } })}>保存目录</Button></Group>
  </Stack>
}
