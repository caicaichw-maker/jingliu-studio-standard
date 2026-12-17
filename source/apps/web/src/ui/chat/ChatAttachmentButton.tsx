import React from 'react'
import './ChatComposerAppearance.css'
import { Menu } from '@mantine/core'
import { IconPaperclip, IconPhoto, IconFileText, IconVideo } from '@tabler/icons-react'
import { useCurrentGuideScope } from '../production/useProductionScope'
import { useCreativeGuide } from '../creative-guide/creativeGuideClient'
import { openProductionImport } from './productionImportRequest'

export function ChatAttachmentButton({ disabled, onImages, onDocuments }: { disabled: boolean; onImages: () => void; onDocuments: () => void }): JSX.Element {
  const scope = useCurrentGuideScope(), { guide } = useCreativeGuide(scope)
  return <Menu position="top-start" withinPortal zIndex={11000}><Menu.Target><button className="chat-attachment-button" type="button" aria-label="添加资料" title="添加图片、小说或剧本" disabled={disabled}><IconPaperclip size={19}/></button></Menu.Target><Menu.Dropdown>
    <Menu.Item leftSection={<IconVideo size={15}/>} disabled={!scope} onClick={() => { if (scope) openProductionImport({ scope, replica: true, ...(guide?.skillIds.includes('mingstudio-video-replica') ? { guide } : {}) }) }}>原视频与产品图</Menu.Item>
    <Menu.Item leftSection={<IconPhoto size={15}/>} onClick={onImages}>上传图片</Menu.Item>
    <Menu.Item leftSection={<IconFileText size={15}/>} onClick={onDocuments}>上传小说或文档</Menu.Item>
  </Menu.Dropdown></Menu>
}
