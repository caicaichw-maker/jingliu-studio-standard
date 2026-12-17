import React from 'react'
import { Button, Group, Modal, Tabs, Text } from '@mantine/core'
import { IconArrowRight } from '@tabler/icons-react'
import { MantineRuntimeProvider } from '../../runtime/MantineRuntimeProvider'
import { LocalModelSettings } from './LocalModelSettings'
import { MediaDirectorySettings } from '../desktop-media/MediaDirectorySettings'
import { MODEL_SETTINGS_MODAL_Z_INDEX } from './modelSettingsAppearance'
import './modelSettings.css'

type SettingsSection = 'models' | 'media' | 'draft'
const settingsModalStyles = {
  content: { backgroundColor: 'var(--tc-studio-graphite-panel)' },
  header: { backgroundColor: 'var(--tc-studio-graphite-panel)' },
}
const sections = [
  { value: 'models', title: '连接模型 API', description: '文字、图片与视频' },
  { value: 'media', title: '素材存放位置', description: '保存生成的图片与视频' },
  { value: 'draft', title: '剪映草稿目录', description: '导出草稿的位置' },
] as const

export default function ModelSettingsModal({ opened, onClose, welcome = false }: { opened: boolean; onClose: () => void; welcome?: boolean }): JSX.Element {
  const [section, setSection] = React.useState<SettingsSection>('models')
  const [dirty, setDirty] = React.useState(false)
  const [confirmClose, setConfirmClose] = React.useState(false)
  const requestClose = () => { if (dirty) setConfirmClose(true); else onClose() }
  const next = section === 'models' ? 'media' : 'draft'
  const productName = import.meta.env.VITE_DELIVERY_MODE === '1' ? '镜流 Studio' : 'miimTV'
  return (
    <MantineRuntimeProvider>
      <Modal
        className="model-settings-modal"
        styles={settingsModalStyles}
        opened={opened}
        onClose={requestClose}
        closeOnClickOutside={false}
        closeOnEscape={false}
        title={welcome ? `欢迎使用 ${productName} · 首次设置` : '设置'}
        size={960}
        centered
        zIndex={MODEL_SETTINGS_MODAL_Z_INDEX}
      >
        <Tabs
          className="model-settings-tabs"
          orientation="vertical"
          value={section}
          onChange={value => { if (value === 'models' || value === 'media' || value === 'draft') setSection(value) }}
          color="mingPurple"
        >
          <div className="model-settings-navigation">
            <Tabs.List className="model-settings-tabs__list" aria-label="设置分类">
              {sections.map((item, index) => (
                <Tabs.Tab className="model-settings-tabs__tab" value={item.value} key={item.value}>
                  <span className="model-settings-step" aria-hidden="true">{index + 1}</span>
                  <span className="model-settings-nav-copy">
                    <span className="model-settings-nav-title">{item.title}</span>
                    <span className="model-settings-nav-description">{item.description}</span>
                  </span>
                </Tabs.Tab>
              ))}
            </Tabs.List>
          </div>
          <div className="model-settings-workspace">
            <Tabs.Panel className="model-settings-tabs__panel" value="models" keepMounted>
              <LocalModelSettings onDirtyChange={setDirty} />
            </Tabs.Panel>
            <Tabs.Panel className="model-settings-tabs__panel" value={section === 'draft' ? 'draft' : 'media'} keepMounted>
              <MediaDirectorySettings section={section === 'draft' ? 'draft' : 'media'} />
            </Tabs.Panel>
            <div className="model-settings-footer">
              <Button className="model-settings-close" variant="subtle" color="gray" onClick={requestClose}>
                {welcome ? '完成 / 稍后设置' : '关闭设置'}
              </Button>
              {(section === 'models' || section === 'media') && (
                <Button
                  className="model-settings-next"
                  variant="light"
                  color="mingPurple"
                  rightSection={<IconArrowRight className="model-settings-next-icon" size={15} />}
                  onClick={() => setSection(next)}
                >
                  下一项：{section === 'models' ? '素材存放' : '剪映目录'}
                </Button>
              )}
            </div>
          </div>
        </Tabs>
      </Modal>
      <Modal
        className="model-settings-discard"
        styles={settingsModalStyles}
        opened={confirmClose}
        onClose={() => setConfirmClose(false)}
        closeOnClickOutside={false}
        closeOnEscape={false}
        centered
        title="连接尚未保存"
        zIndex={MODEL_SETTINGS_MODAL_Z_INDEX + 20}
      >
        <Text className="model-settings-discard__text">请返回保存连接，或放弃这次填写。已有连接不受影响。</Text>
        <Group className="model-settings-discard__actions" mt="md">
          <Button className="model-settings-discard__continue" onClick={() => setConfirmClose(false)}>继续编辑</Button>
          <Button className="model-settings-discard__close" variant="subtle" onClick={() => { setConfirmClose(false); onClose() }}>放弃并关闭</Button>
        </Group>
      </Modal>
    </MantineRuntimeProvider>
  )
}
