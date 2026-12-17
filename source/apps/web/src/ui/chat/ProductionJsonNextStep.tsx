import React from 'react'
import { Button, Text } from '@mantine/core'
import { IconEdit, IconFileImport } from '@tabler/icons-react'
import { parseCreationDocument } from '../../../../../packages/schemas/creation-document'
import { openProductionJsonImport, type MsxImport } from '../production/ProductionFileImportModal'
import { parseMsxCreation } from '../../../../../packages/schemas/msx-storyboard'

export function ProductionJsonNextStep({ rawJSON, disabled, msx }: { rawJSON: string; disabled: boolean; msx?: MsxImport }): JSX.Element | null {
  const parsed = React.useMemo(() => {
    try { return { document: msx ? parseMsxCreation(rawJSON, msx.request) : parseCreationDocument(rawJSON), error: '' } }
    catch (cause: unknown) { return { document: null, error: cause instanceof Error ? cause.message : String(cause) } }
  }, [rawJSON, msx])
  if (!rawJSON.trim()) return null
  const document = parsed.document
  if (!document) return <section className="tc-screenplay-next" aria-label="制作 JSON 需要修正">
    <Text className="tc-production-next-title" fw={600} size="sm">制作 JSON 需要修正</Text>
    <Text className="tc-production-next-error" size="xs" c="red" role="alert">{parsed.error}</Text>
    <Button className="tc-production-next-edit" mt="sm" variant="light" leftSection={<IconEdit size={16}/>} disabled={disabled} onClick={() => openProductionJsonImport(rawJSON, msx)}>编辑已返回的 JSON</Button>
    <Text className="tc-production-next-hint" mt="xs" size="xs" c="dimmed">原文已保留，修正并通过校验后才能导入。</Text>
  </section>
  return <section className="tc-screenplay-next" aria-label="制作 JSON 下一步">
    <Text className="tc-production-next-title" fw={600} size="sm">制作 JSON 已就绪</Text>
    <Text className="tc-production-next-summary" size="xs" c="dimmed">{document.episodes.length} 集 · {document.assets.length} 项资产 · {document.shots.length} 段分镜。{msx ? `沿用 ${msx.request.settings.style.styleName} · ${msx.request.settings.aspect}。` : '选好画风即可建立节点，无需下载或复制。'}</Text>
    <Button className="tc-production-next-import" mt="sm" leftSection={<IconFileImport size={16}/>} disabled={disabled} onClick={() => openProductionJsonImport(rawJSON, msx)}>导入当前画布</Button>
    <Text className="tc-production-next-hint" mt="xs" size="xs" c="dimmed">导入后在节点中选择模型并生成。</Text>
  </section>
}
