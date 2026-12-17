import React from 'react'
import { Modal } from '@mantine/core'
import {
  IconArrowRight,
  IconCheck,
  IconDownload,
  IconFileCode,
  IconFolderOpen,
  IconUpload,
  IconAlertTriangle,
} from '@tabler/icons-react'

export type JsonImportNotice = {
  tone: 'success' | 'warn'
  message: string
}

export type StudioJsonToolModalProps = {
  opened: boolean
  value: string
  busy: boolean
  scriptTitle: string
  scriptText: string
  rawJson: string
  notice: JsonImportNotice | null
  onClose: () => void
  onChange: (next: string) => void
  onPickLocalFile: () => void
  onDropFiles: (files: File[]) => void
  onImport: () => void
  onDownloadScript: () => void
  onDownloadJson: () => void
}

const SUPPORTED_JSON_EXT_RE = /\.(json|txt)$/i

/** 判断拖拽载荷是否包含本地文件，避免影响文本框内正常的文字选区拖拽 */
export function isFileDragEvent(dataTransfer: DataTransfer | null | undefined): boolean {
  if (!dataTransfer) return false
  if (dataTransfer.files && dataTransfer.files.length > 0) return true
  const types = Array.from(dataTransfer.types ?? [])
  if (types.some((t) => t === 'Files' || t.toLowerCase() === 'files')) return true
  const items = Array.from(dataTransfer.items ?? [])
  return items.some((item) => item.kind === 'file')
}

/** 兼容不同浏览器/Electron 环境提取拖入的文件列表 */
export function extractDroppedFiles(dataTransfer: DataTransfer | null | undefined): File[] {
  if (!dataTransfer) return []
  const direct = Array.from(dataTransfer.files ?? [])
  if (direct.length > 0) return direct
  const items = Array.from(dataTransfer.items ?? [])
  return items
    .filter((item) => item.kind === 'file')
    .map((item) => item.getAsFile())
    .filter((file): file is File => Boolean(file))
}

/** 从拖入或选择的文件列表中挑选可解析的 JSON/文本文件 */
export function pickJsonImportFile(
  files: FileList | readonly File[] | null | undefined,
): { file: File | null; unsupportedName?: string } {
  const list = files ? Array.from(files) : []
  if (list.length === 0) return { file: null }

  const jsonFile = list.find(
    (f) => f.name.toLowerCase().endsWith('.json') || f.type === 'application/json',
  )
  if (jsonFile) return { file: jsonFile }

  const textFile = list.find(
    (f) => SUPPORTED_JSON_EXT_RE.test(f.name) || f.type === 'text/plain',
  )
  if (textFile) return { file: textFile }

  return { file: null, unsupportedName: list[0].name }
}

export function StudioJsonToolModal({
  opened,
  value,
  busy,
  scriptText,
  rawJson,
  notice,
  onClose,
  onChange,
  onPickLocalFile,
  onDropFiles,
  onImport,
  onDownloadScript,
  onDownloadJson,
}: StudioJsonToolModalProps): JSX.Element {
  const [isDragOver, setIsDragOver] = React.useState(false)
  const dragDepthRef = React.useRef(0)
  const handledDropsRef = React.useRef(new WeakSet<Event>())
  const onDropFilesRef = React.useRef(onDropFiles)
  onDropFilesRef.current = onDropFiles

  React.useEffect(() => {
    if (!opened) {
      dragDepthRef.current = 0
      setIsDragOver(false)
      return
    }
    // 弹窗打开期间阻止窗口默认文件导航，并兜底处理拖放到弹窗标题栏/边缘的文件
    const handleWindowDragOver = (e: DragEvent) => {
      if (!isFileDragEvent(e.dataTransfer)) return
      e.preventDefault()
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
    }
    const handleWindowDrop = (e: DragEvent) => {
      if (!isFileDragEvent(e.dataTransfer)) return
      e.preventDefault()
      dragDepthRef.current = 0
      setIsDragOver(false)
      if (handledDropsRef.current.has(e)) return
      const target = e.target as HTMLElement | null
      if (target?.closest('.mantine-Modal-content')) {
        const files = extractDroppedFiles(e.dataTransfer)
        if (files.length > 0) {
          handledDropsRef.current.add(e)
          onDropFilesRef.current(files)
        }
      }
    }
    window.addEventListener('dragover', handleWindowDragOver)
    window.addEventListener('drop', handleWindowDrop)
    return () => {
      window.removeEventListener('dragover', handleWindowDragOver)
      window.removeEventListener('drop', handleWindowDrop)
    }
  }, [opened])

  const handleDragEnter = (e: React.DragEvent) => {
    if (!isFileDragEvent(e.dataTransfer)) return
    e.preventDefault()
    e.stopPropagation()
    dragDepthRef.current += 1
    setIsDragOver(true)
  }

  const handleDragOver = (e: React.DragEvent) => {
    if (!isFileDragEvent(e.dataTransfer)) return
    e.preventDefault()
    e.stopPropagation()
    e.dataTransfer.dropEffect = 'copy'
    if (!isDragOver) setIsDragOver(true)
  }

  const handleDragLeave = (e: React.DragEvent) => {
    if (!isFileDragEvent(e.dataTransfer)) return
    e.preventDefault()
    e.stopPropagation()
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
    if (dragDepthRef.current === 0) {
      setIsDragOver(false)
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    const files = extractDroppedFiles(e.dataTransfer)
    if (files.length === 0 && !isFileDragEvent(e.dataTransfer)) return
    e.preventDefault()
    e.stopPropagation()
    dragDepthRef.current = 0
    setIsDragOver(false)
    if (handledDropsRef.current.has(e.nativeEvent)) return
    handledDropsRef.current.add(e.nativeEvent)
    if (files.length > 0) {
      onDropFiles(files)
    }
  }

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title="高级工具 · 导入 / 导出制作 JSON"
      size="lg"
      centered
    >
      <div
        className="jls-json-modal-body"
        data-drag-over={isDragOver ? 'true' : undefined}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
      >
        <div
          className="jls-toolbar-group"
          style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}
        >
          <div className="jls-toolbar-group">
            <button
              type="button"
              className="jls-btn-ghost"
              data-compact="true"
              onClick={onPickLocalFile}
            >
              <IconFolderOpen size={14} />
              <span>选择本地 .json 文件</span>
            </button>
            {scriptText.trim() && (
              <button
                type="button"
                className="jls-btn-ghost"
                data-compact="true"
                onClick={onDownloadScript}
              >
                <IconDownload size={14} />
                <span>下载剧本 (.txt)</span>
              </button>
            )}
            {(rawJson.trim() || value.trim()) && (
              <button
                type="button"
                className="jls-btn-ghost"
                data-compact="true"
                onClick={onDownloadJson}
              >
                <IconDownload size={14} />
                <span>导出 JSON (.json)</span>
              </button>
            )}
          </div>
          <span className="jls-json-drop-hint">
            <IconFileCode size={13} />
            <span>支持直接拖入 .json 文件到下方文本框</span>
          </span>
        </div>

        {notice && (
          <div
            role="status"
            className="jls-json-import-notice"
            data-tone={notice.tone}
          >
            {notice.tone === 'success' ? (
              <IconCheck size={14} style={{ flexShrink: 0 }} />
            ) : (
              <IconAlertTriangle size={14} style={{ flexShrink: 0 }} />
            )}
            <span>{notice.message}</span>
          </div>
        )}

        <div
          className="jls-json-dropzone"
          data-drag-over={isDragOver ? 'true' : undefined}
        >
          <textarea
            className="jls-textarea jls-scroll jls-mono"
            rows={12}
            value={value}
            onChange={(e) => onChange(e.currentTarget.value)}
            placeholder="可直接将本地 .json 文件拖到此处自动识别，或粘贴 CreationDocument v2 JSON / 点上方按钮选择文件（导入时自动补齐缺省字段并同步工作台）…"
            style={{ width: '100%', boxSizing: 'border-box', padding: '10px 12px', lineHeight: 1.6 }}
          />
          {isDragOver && (
            <div className="jls-json-drop-overlay" aria-hidden="true">
              <div className="jls-json-drop-overlay-card">
                <IconUpload size={22} />
                <div className="jls-json-drop-overlay-title">松开即可自动识别 .json 文件</div>
                <div className="jls-json-drop-overlay-sub">
                  自动读取内容、补齐缺省字段并填入文本框
                </div>
              </div>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="jls-btn-ghost" onClick={onClose}>
            关闭
          </button>
          <button
            type="button"
            className="jls-btn-primary"
            disabled={!value.trim() || busy}
            onClick={onImport}
          >
            <span>校验并同步入库</span>
            <IconArrowRight size={14} />
          </button>
        </div>
      </div>
    </Modal>
  )
}
