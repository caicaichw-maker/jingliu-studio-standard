import React from 'react'
import { ActionIcon, Box, Group, Popover, Stack, Text, Tooltip, UnstyledButton } from '@mantine/core'
import {
  IconBug,
  IconChevronLeft,
  IconChevronRight,
  IconFileText,
  IconMovie,
  IconCpu,
  IconPlugConnected,
  IconSettings,
  IconUsersGroup,
  type TablerIcon,
} from '@tabler/icons-react'
import { useUIStore } from '../uiStore'
import { DirectorPersonaChip } from '../DirectorPersonaChip'
import { RoleSkillConfigModal } from '../chat/RoleSkillConfigModal'
import { ProjectLookBibleChip } from '../projectLookBible/ProjectLookBibleChip'

type ProjectConfigSection = 'overview' | 'lookBible' | 'director'

type ProjectConfigSectionDefinition = {
  id: Exclude<ProjectConfigSection, 'overview'> | 'roleSkills'
  title: string
  description: string
  icon: TablerIcon
}

const PROJECT_CONFIG_SECTIONS: readonly ProjectConfigSectionDefinition[] = [
  {
    id: 'lookBible',
    title: '项目视觉',
    description: '影调、灯光、时代与跨章节视觉规则',
    icon: IconFileText,
  },
  {
    id: 'director',
    title: '导演设置',
    description: '项目级导演人格与整片拍摄基调',
    icon: IconMovie,
  },
  {
    id: 'roleSkills',
    title: '角色技能配置',
    description: '为智能团角色指定系统或自定义 Skill',
    icon: IconUsersGroup,
  },
] as const

function getSectionDefinition(section: ProjectConfigSection): ProjectConfigSectionDefinition | null {
  return PROJECT_CONFIG_SECTIONS.find((candidate) => candidate.id === section) ?? null
}

export type ProjectConfigExtraAction = {
  key: string
  label: string
  description: string
  icon: React.ReactNode
  onClick: () => void
}

export type ProjectConfigChipProps = {
  showRoleSkillConfig?: boolean
  onOpenStateStorage?: () => void
  extraActions?: ProjectConfigExtraAction[]
}

export function ProjectConfigChip({
  showRoleSkillConfig = true,
  onOpenStateStorage,
  extraActions = [],
}: ProjectConfigChipProps = {}): JSX.Element | null {
  const projectId = useUIStore((state) => String(state.currentProject?.id || '').trim())
  const [opened, setOpened] = React.useState(false)
  const [section, setSection] = React.useState<ProjectConfigSection>('overview')
  const [roleSkillOpened, setRoleSkillOpened] = React.useState(false)

  const close = React.useCallback(() => {
    setOpened(false)
    setSection('overview')
  }, [])

  const handleOpenChange = React.useCallback((nextOpened: boolean) => {
    setOpened(nextOpened)
    if (nextOpened) return
    setSection('overview')
  }, [])

  if (!projectId && !onOpenStateStorage) return null

  const selectedDefinition = getSectionDefinition(section)
  const settingsLabel = projectId ? '项目配置' : '工作区设置'

  const chip = (
    <Popover
      className="project-config-popover"
      opened={opened}
      onChange={handleOpenChange}
      position="bottom-end"
      offset={12}
      shadow="md"
      radius="sm"
      withinPortal
      trapFocus={false}
    >
      <Popover.Target>
        <Box className="project-config-trigger-target">
          <Tooltip className="project-config-tooltip" label={settingsLabel} withArrow>
            <ActionIcon
              className="project-config-chip"
              variant="subtle"
              size="sm"
              aria-label={`打开${settingsLabel}`}
              aria-expanded={opened}
              onClick={() => handleOpenChange(!opened)}
            >
              <IconSettings className="project-config-chip__icon" size={18} />
            </ActionIcon>
          </Tooltip>
        </Box>
      </Popover.Target>
      <Popover.Dropdown
        className="project-config-dropdown"
        data-section={section}
        p={0}
      >
        {section === 'overview' ? (
          <Stack className="project-config-overview" gap={0}>
            <div className="project-config-overview__heading">
              <Text className="project-config-overview__title" size="sm" fw={650}>{settingsLabel}</Text>
              <Text className="project-config-overview__caption" size="xs" c="dimmed">
                {projectId ? '统一管理项目视觉、导演基调与角色技能' : '管理本机工作区的高级设置'}
              </Text>
            </div>
            <div className="project-config-overview__sections">
              {PROJECT_CONFIG_SECTIONS.filter(() => Boolean(projectId)).filter((item) => item.id !== 'roleSkills' || showRoleSkillConfig).map((item) => {
                const SectionIcon = item.icon
                return (
                  <UnstyledButton
                    className="project-config-section-row"
                    key={item.id}
                    onClick={() => {
                      if (item.id === 'roleSkills') {
                        handleOpenChange(false)
                        setRoleSkillOpened(true)
                        return
                      }
                      setSection(item.id)
                    }}
                  >
                    <Box className="project-config-section-row__icon-shell">
                      <SectionIcon className="project-config-section-row__icon" size={17} />
                    </Box>
                    <div className="project-config-section-row__copy">
                      <Text className="project-config-section-row__title" size="sm" fw={600}>{item.title}</Text>
                      <Text className="project-config-section-row__description" size="xs" c="dimmed">{item.description}</Text>
                    </div>
                    <IconChevronRight className="project-config-section-row__chevron" size={15} />
                  </UnstyledButton>
                )
              })}
            </div>
            {[...extraActions, {
              key: 'models',
              label: '设置',
              description: '模型连接、媒体目录与剪映草稿',
              icon: <IconPlugConnected size={17} />,
              onClick: () => useUIStore.getState().setActivePanel('models'),
            }, {
              key: 'agent-config',
              label: 'Agent 配置',
              description: '配置智能体能力与工具开关',
              icon: <IconCpu size={17} />,
              onClick: () => {
                const state = useUIStore.getState()
                state.requestCapabilityBayForFlow(state.currentChapter
                  ? `chapter:${state.currentChapter.chapterId}`
                  : state.currentFlow.id || '')
              },
            }].map((action) => (
              <UnstyledButton
                className="project-config-section-row"
                key={action.key}
                onClick={() => { close(); action.onClick() }}
              >
                <Box className="project-config-section-row__icon-shell">{action.icon}</Box>
                <div className="project-config-section-row__copy">
                  <Text className="project-config-section-row__title" size="sm" fw={600}>{action.label}</Text>
                  <Text className="project-config-section-row__description" size="xs" c="dimmed">{action.description}</Text>
                </div>
                <IconChevronRight className="project-config-section-row__chevron" size={15} />
              </UnstyledButton>
            ))}
            {onOpenStateStorage ? (
              <div className="project-config-advanced">
                <Text className="project-config-advanced__label" size="xs" c="dimmed">高级调试</Text>
                <UnstyledButton className="project-config-section-row" onClick={() => { close(); onOpenStateStorage() }}>
                  <Box className="project-config-section-row__icon-shell"><IconBug size={17} /></Box>
                  <div className="project-config-section-row__copy">
                    <Text className="project-config-section-row__title" size="sm" fw={600}>状态存储</Text>
                    <Text className="project-config-section-row__description" size="xs" c="dimmed">只读查看浏览器状态、资源占用与诊断快照</Text>
                  </div>
                  <IconChevronRight className="project-config-section-row__chevron" size={15} />
                </UnstyledButton>
              </div>
            ) : null}
          </Stack>
        ) : (
          <div className="project-config-detail">
            <Group className="project-config-detail__heading" gap="xs" wrap="nowrap">
              <UnstyledButton
                className="project-config-detail__back"
                aria-label="返回项目配置"
                onClick={() => setSection('overview')}
              >
                <IconChevronLeft className="project-config-detail__back-icon" size={17} />
              </UnstyledButton>
              <div className="project-config-detail__copy">
                <Text className="project-config-detail__title" size="sm" fw={650}>{selectedDefinition?.title}</Text>
                <Text className="project-config-detail__description" size="xs" c="dimmed">{selectedDefinition?.description}</Text>
              </div>
            </Group>
            <div className="project-config-detail__content">
              {section === 'lookBible' ? <ProjectLookBibleChip onApplied={close} /> : null}
              {section === 'director' ? <DirectorPersonaChip embedded onSelected={close} /> : null}
            </div>
          </div>
        )}
      </Popover.Dropdown>
    </Popover>
  )

  return (
    <>
      {chip}
      {showRoleSkillConfig ? (
        <RoleSkillConfigModal
          projectId={projectId}
          opened={roleSkillOpened}
          onClose={() => setRoleSkillOpened(false)}
        />
      ) : null}
    </>
  )
}
