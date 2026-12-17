import React from 'react'
import { create } from 'zustand'
import { Alert, Button, Group, Modal, Select, Textarea } from '@mantine/core'
import { IconCopy, IconDownload, IconFileImport, IconRefresh } from '@tabler/icons-react'
import { useRFStore } from '../../canvas/store'
import { useUIStore } from '../uiStore'
import type { ProductionStyle } from '../../../../../packages/schemas/production-document'
import { parseProductionImportDocument } from '../../../../../packages/schemas/creation-document'
import { readProductionJSON } from '../../../../../packages/schemas/production-document'
import { creationOutputInstructions } from '../../../../../packages/schemas/creation-instructions'
import { useCurrentGuideScope } from './useProductionScope'
import { importProductionJSON, downloadProductionText } from './productionClient'
import { NovelVisualStylePicker } from '../creative-guide/NovelVisualStylePicker'
import { ProductionImportAssets } from './ProductionImportAssets'
import { useProductionImportContext } from './useProductionImportContext'
import { parseMsxCreation, sameMsxScope, type MsxRequest } from '../../../../../packages/schemas/msx-storyboard'
import './productionFileImport.css'

export type MsxImport = { turnId: string; sessionKey: string; request: Extract<MsxRequest, { step: 'creation' }> }
const useFileImport = create<{ open: boolean; input: { rawJSON: string; msx?: MsxImport } | null }>(() => ({ open: false, input: null }))
export const openProductionFileImport = () => useFileImport.setState({ open: true, input: null })
export const openProductionJsonImport = (rawJSON: string, msx?: MsxImport) => useFileImport.setState({ open: true, input: { rawJSON, ...(msx ? { msx } : {}) } })

export function ProductionFileImportModal(): JSX.Element {
  const opened = useFileImport(state => state.open)
  const input = useFileImport(state => state.input)
  const msx = input?.msx
  const scope = useCurrentGuideScope()
  const nodes = useRFStore(state => state.nodes)
  const projectName = useUIStore(state => state.currentProject?.name)
  const chapterTitle = useUIStore(state => state.currentChapter?.chapterTitle)
  const flowName = useUIStore(state => state.currentFlow.name)
  const targetName = scope?.chapterId ? chapterTitle : flowName
  const [raw, setRaw] = React.useState('')
  const [error, setError] = React.useState('')
  const [notice, setNotice] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [original, setOriginal] = React.useState('')
  const [style, setStyle] = React.useState<ProductionStyle | null>(null)
  const [videoAspect, setVideoAspect] = React.useState<string | null>(null)
  const { context, error: contextError, loading, refresh } = useProductionImportContext(scope, opened)
  const file = React.useRef<HTMLInputElement>(null)
  const running = React.useRef(false)
  const scopeKey = JSON.stringify(scope)

  React.useEffect(() => {
    setError('')
    setNotice('')
    setStyle(null)
    setVideoAspect(null)
  }, [scopeKey, input])
  React.useEffect(() => {
    if (opened) { setRaw(input?.rawJSON ?? ''); setOriginal(input?.rawJSON ?? '') }
  }, [opened, input])

  const parsed = React.useMemo(() => {
    if (!raw.trim()) return { document: null, creation: null, changes: [], error: '' }
    try {
      if (msx) parseMsxCreation(raw, msx.request)
      const { document, changes } = parseProductionImportDocument(raw, nodes.filter(node => node.data.imageUrl).map(node => node.id))
      return { document, creation: document.version === 2 ? document : null, changes, error: '' }
    } catch (cause: unknown) {
      return { document: null, creation: null, changes: [], error: cause instanceof Error ? cause.message : String(cause) }
    }
  }, [raw, nodes, msx])

  const perform = async (action: () => Promise<void>) => {
    if (running.current) return
    running.current = true
    setBusy(true)
    setError('')
    setNotice('')
    try { await action() }
    catch (cause: unknown) { setError(cause instanceof Error ? cause.message : String(cause)) }
    finally { running.current = false; setBusy(false) }
  }

  const reuseAssets = (parsed.creation?.assets ?? []).filter(asset => asset.reuse)
  const missingSources = reuseAssets.some(asset => !context?.projectAssets.some(source => source.sourceId === asset.reuse?.sourceId && source.role === asset.role))
  const awaitingSources = reuseAssets.length > 0 && (loading || !context)
  const directCount = reuseAssets.filter(asset => asset.reuse?.mode === 'reuse').length
  const newCount = (parsed.creation?.assets.length ?? 0) - directCount
  const isReplica = parsed.creation?.origin === 'replica'
  const needsStyle = Boolean(parsed.creation && !isReplica && !msx)
  const msxScopeMatches = !msx || sameMsxScope(msx.request.scope, scope)
  const importFile = () => perform(async () => {
    if (!scope) throw new Error('请先打开目标项目画布')
    if (!msxScopeMatches) throw new Error('请回到本次开拍设置对应的画布导入')
    if (needsStyle && !style?.stylePrompt.trim()) throw new Error('请选择本集画风')
    if (parsed.creation && (awaitingSources || missingSources)) throw new Error('复用来源尚未核对完成，请重新读取项目资料')
    const snapshot = Object.fromEntries((context?.projectAssets ?? []).map(source => [source.sourceId, source.imageUrl]))
    if (isReplica && !videoAspect) throw new Error('请按拆解中的原片规格选择复刻画幅')
    if (msx) await importProductionJSON(scope, raw, undefined, snapshot, undefined, { turnId: msx.turnId, sessionKey: msx.sessionKey })
    else await importProductionJSON(scope, raw, needsStyle ? style ?? undefined : undefined, snapshot, isReplica ? videoAspect ?? undefined : undefined)
    useFileImport.setState({ open: false, input: null })
  })
  const close = () => { if (!running.current) useFileImport.setState({ open: false }) }
  const blocked = !parsed.document || !scope || !msxScopeMatches || busy || awaitingSources || missingSources || (needsStyle && !style?.stylePrompt.trim()) || (isReplica && !videoAspect)

  return <Modal opened={opened} onClose={close} title="导入到画布" size="lg" centered zIndex={11000}
    closeOnClickOutside={!busy} closeOnEscape={!busy} withCloseButton={!busy}
    classNames={{ body: 'ming-production-file-body' }}>
    <div className="ming-production-file-scroll">
      <section className="ming-production-import-target" aria-label="目标画布">
        <span className="ming-production-import-label">目标画布</span>
        <strong>{targetName || '当前画布'}</strong>
        <span>{projectName}</span>
      </section>
      {parsed.document ? <section className="ming-production-import-document" aria-label="导入内容">
        <strong>{parsed.document.title}</strong>
        <p>{parsed.document.episodes.map(episode => episode.title).join('、')}</p>
        <span>{parsed.document.assets.length} 项资产 · {parsed.document.shots.length} 段分镜</span>
      </section> : <div className="ming-production-import-empty">
        <p>选择miim生成的制作 JSON 文件。</p>
        {!msx && <Button variant="default" leftSection={<IconFileImport size={16}/>} disabled={busy} onClick={() => file.current?.click()}>选择 JSON 文件</Button>}
      </div>}
      <input ref={file} type="file" hidden accept=".json,application/json" aria-label="选择制作JSON文件" onChange={event => {
        const picked = event.currentTarget.files?.[0]
        event.currentTarget.value = ''
        if (picked) void perform(async () => {
          if (picked.size > 4_000_000) throw new Error('文件超过4MB，请按集拆分')
          const text = await picked.text()
          setRaw(text)
          setOriginal(text)
        })
      }}/>
      {parsed.error && <Alert color="red" role="alert">制作文件校验失败。{parsed.error}</Alert>}
      {parsed.error && raw && <Textarea className="ming-production-import-edit" label="编辑制作 JSON" value={raw} minRows={5} maxRows={12} autosize disabled={busy} onChange={event=>setRaw(event.currentTarget.value)}/>}
      {parsed.changes.length > 0 && <Alert className="ming-production-import-repaired" color="violet" role="status">已修复格式（{parsed.changes.join('、')}）</Alert>}
      {needsStyle && <NovelVisualStylePicker value={style} onChange={setStyle} disabled={busy} compact/>}
      {msx && <section className="ming-production-import-reuse" aria-label="已确认的开拍设置">
        <strong>已确认的开拍设置</strong>
        <p>{msx.request.settings.style.styleName} · {msx.request.settings.aspect} · {msx.request.settings.segmentLimit ? `每份最长 ${msx.request.settings.segmentLimit} 秒` : '不分段'}</p>
        {!msxScopeMatches && <Alert color="red" role="alert">请回到本次开拍设置对应的画布导入。</Alert>}
      </section>}
      {isReplica && <Select label="复刻画幅" placeholder="按拆解中的原片规格选择" data={['9:16','16:9','1:1','4:3','3:4','3:2','2:3']} value={videoAspect} onChange={setVideoAspect} disabled={busy} description="应用到视频节点，模型和分辨率仍在节点中选择。" comboboxProps={{withinPortal:true,zIndex:11010}}/>}
      {parsed.creation && <section className="ming-production-import-reuse" aria-label="本集资产">
        <div className="ming-production-import-section-heading"><strong>本集资产</strong>
          {loading ? <span role="status">正在核对项目资料…</span> : <span>复用 {directCount} 项 · 新建或参考生成 {newCount} 项</span>}
        </div>
        {directCount > 0 && needsStyle && <p className="ming-production-import-hint">所选画风用于本集新生成的内容。</p>}
        {contextError && <Alert color="red" role="alert">项目资料读取失败。{contextError}<Button mt="xs" variant="subtle" size="xs" onClick={refresh}>重新读取</Button></Alert>}
        {!loading && missingSources && context && <Alert color="red" role="alert">部分复用图片已不可用，请重新读取或在miim调整本集资产方案。<Button mt="xs" variant="subtle" size="xs" onClick={refresh}>重新读取</Button></Alert>}
        <ProductionImportAssets assets={parsed.creation.assets} sources={context?.projectAssets ?? []} loading={loading}/>
      </section>}
      <details className="ming-production-import-tools">
        <summary>文件与外部工具</summary>
        <Group gap="xs">
          {parsed.document && !msx && <Button variant="subtle" size="xs" leftSection={<IconFileImport size={15}/>} disabled={busy} onClick={() => file.current?.click()}>更换文件</Button>}
          <Button variant="subtle" size="xs" leftSection={<IconDownload size={15}/>} disabled={!parsed.document || busy} onClick={() => downloadProductionText('miimTV-制作.json', readProductionJSON(raw).normalized, true)}>保存 JSON 文件</Button>
          {original && <Button className="ming-production-import-original" variant="subtle" size="xs" disabled={busy} onClick={()=>downloadProductionText('miimTV-制作原文.txt', original)}>保存原文</Button>}
          <Button variant="subtle" size="xs" leftSection={<IconRefresh size={15}/>} disabled={busy || loading || !scope} onClick={refresh}>刷新项目资料</Button>
          <Button variant="subtle" size="xs" leftSection={<IconCopy size={15}/>} disabled={busy} onClick={() => void perform(async () => {
            await navigator.clipboard.writeText(creationOutputInstructions())
            setNotice('已复制输出规范，可用于外部模型。')
          })}>复制输出规范</Button>
          <Button variant="subtle" size="xs" disabled={!context || busy || loading} onClick={() => void perform(async () => {
            await navigator.clipboard.writeText(JSON.stringify({ scope, ...context }, null, 2))
            setNotice('已复制当前项目的资产来源与前集资料。')
          })}>复制续集资料</Button>
        </Group>
        <p className="ming-production-import-hint">miim生成本集内容时会自动读取当前项目的资产与前集资料。使用外部模型时可复制这里的资料。</p>
      </details>
      {error && <Alert color="red" role="alert">{error}</Alert>}
      {notice && <Alert color="blue" role="status">{notice}</Alert>}
    </div>
    <footer className="ming-production-import-footer">
      <span>导入后在节点中设置模型并生成</span>
      <Group gap="xs"><Button variant="default" disabled={busy} onClick={close}>取消</Button>
        <Button color="mingPurple" loading={busy} disabled={blocked} onClick={() => void importFile()}>确认导入当前画布</Button>
      </Group>
    </footer>
  </Modal>
}
