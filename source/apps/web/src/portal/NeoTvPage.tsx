import React from 'react'
import { Loader } from '@mantine/core'
import {
  IconMicrophone,
  IconPlayerPlay,
  IconSend,
  IconX,
} from '@tabler/icons-react'
import { type AgentSkillDto, type HomepageSkillCard } from '../api/server'
import { LoginModal } from '../auth/LoginModal'
import { useAuth } from '../auth/store'
import DirectorPetLauncher from '../ui/DirectorPetLauncher'
import { ManagedImage } from '../domain/resource-runtime/components/ManagedImage'
import { SkillPickerPopover } from '../ui/chat/SkillPickerPopover'
import { useVoiceInput } from '../ui/chat/useVoiceInput'
import { SkillLibraryDialog } from '../ui/skills/SkillLibraryDialog'
import { SkillLogo } from '../ui/skills/SkillLogo'
import { useSkillLibraryData } from '../ui/skills/useSkillLibraryData'
import { toast } from '../ui/toast'
import { buildProjectEntryUrl } from '../projects/projectEpisodeEntry'
import { NewProjectDialog } from '../projects/NewProjectDialog'
import { useNewProjectCreation } from '../projects/useNewProjectCreation'
import { writeHomePendingPrompt } from '../utils/homePendingPrompt'
import { spaNavigate } from '../utils/spaNavigate'
import { NeoTvProjectShelf } from './NeoTvProjectShelf'
import { buildNeoTvSkillRows, hasSkillImage } from './neoTvSkillOptions'
import { PortalHeader } from './PortalHeader'
import { useNeoTvData } from './useNeoTvData'
import { useProjectDirectory } from './useProjectDirectory'
import { useProjectManagementActions } from './useProjectManagementActions'
import { ProjectRenameModal } from './ProjectRenameModal'
import { useHomepagePreviewSnapshot } from './homepagePreviewSnapshot'
import './portal.css'
import './NeoTvPage.css'

type ConfiguredSkillCardWithImage = HomepageSkillCard & { imageUrl: string }
type NeoTvSkillRenderRow = {
  skills: AgentSkillDto[]
  skeletonKeys: readonly string[]
}

function greetingForHour(hour: number): string {
  if (hour < 6) return '夜深了'
  if (hour < 11) return '上午好'
  if (hour < 14) return '中午好'
  if (hour < 18) return '下午好'
  return '晚上好'
}

const SKILL_SKELETON_KEYS = ['skill-a', 'skill-b', 'skill-c', 'skill-d', 'skill-e', 'skill-f', 'skill-g'] as const

export default function NeoTvPage(): JSX.Element {
  const auth = useAuth()
  const previewSnapshot = useHomepagePreviewSnapshot()
  const promptInputRef = React.useRef<HTMLTextAreaElement | null>(null)
  const skillLibrary = useSkillLibraryData()
  const [prompt, setPrompt] = React.useState('')
  const [selectedSkills, setSelectedSkills] = React.useState<AgentSkillDto[]>([])
  const [skillLibraryOpen, setSkillLibraryOpen] = React.useState(false)
  const [projectQuery, setProjectQuery] = React.useState('')
  const [loginOpen, setLoginOpen] = React.useState(false)
  const {
    projects,
    projectCovers,
    projectsLoading,
    projectsError,
    decoration,
    decorationLoading,
    decorationError,
    createProject: createStoredProject,
    registerProject,
    unregisterProject,
    reloadProjects,
  } = useNeoTvData(auth.token)
  const creation = useNewProjectCreation<{ prompt: string; skills: string[] } | null>({
    create: (_payload, name) => createStoredProject(name),
    enter: async (project, payload) => {
      if (payload) writeHomePendingPrompt(project.id, payload.prompt, payload.skills)
      spaNavigate(buildProjectEntryUrl(project.id))
    },
  })
  const promptBusy = creation.pending
  const projectDirectory = useProjectDirectory(auth.token, projects)
  const projectActions = useProjectManagementActions({
    directory: projectDirectory,
    registerProject,
    unregisterProject,
    reloadProjects,
  })
  const effectiveDecoration = previewSnapshot?.decoration ?? decoration
  const effectiveDecorationLoading = previewSnapshot ? false : decorationLoading
  const effectiveDecorationError = previewSnapshot ? '' : decorationError
  const configuredSkillCards = React.useMemo<ConfiguredSkillCardWithImage[]>(
    () => effectiveDecoration.skillCards.filter(
      (card): card is ConfiguredSkillCardWithImage => hasSkillImage(card.imageUrl),
    ),
    [effectiveDecoration.skillCards],
  )
  const officialSkillRowBudget: 1 | 2 = configuredSkillCards.length > 0 ? 1 : 2
  const officialSkillRows = React.useMemo(
    () => buildNeoTvSkillRows(skillLibrary.officialSkills, officialSkillRowBudget),
    [officialSkillRowBudget, skillLibrary.officialSkills],
  )
  const skillRenderRows: NeoTvSkillRenderRow[] = skillLibrary.loading
    ? Array.from({ length: officialSkillRowBudget }, (_, rowIndex) => ({
      skills: [],
      skeletonKeys: SKILL_SKELETON_KEYS.slice(
        rowIndex * 4,
        rowIndex * 4 + (rowIndex === officialSkillRowBudget - 1 ? 3 : 4),
      ),
    }))
    : officialSkillRows.map((skills) => ({ skills, skeletonKeys: [] }))

  const voiceInput = useVoiceInput({
    getBaseText: () => prompt,
    onText: setPrompt,
    onError: (message) => toast(message, 'error'),
    disabled: promptBusy || !auth.token,
  })

  React.useEffect(() => {
    if (!auth.token) {
      setSelectedSkills([])
      return
    }
    void skillLibrary.load()
  }, [auth.token, skillLibrary.load])

  React.useEffect(() => {
    setSelectedSkills((current) => current
      .map((selected) => skillLibrary.officialSkills.find((skill) => skill.id === selected.id))
      .filter((skill): skill is AgentSkillDto => Boolean(skill)))
  }, [skillLibrary.officialSkills])

  const requireLogin = React.useCallback((action: () => void) => {
    if (!auth.token) {
      setLoginOpen(true)
      return
    }
    action()
  }, [auth.token])

  const submitPrompt = () => {
    const content = prompt.trim()
    if (!content || promptBusy) return
    requireLogin(() => creation.request({
      prompt: content,
      skills: selectedSkills.map(skill => String(skill.key || skill.name || '').trim()).filter(Boolean),
    }))
  }

  const toggleSkill = React.useCallback((skill: AgentSkillDto) => {
    setSelectedSkills((current) => {
      if (current.some((item) => item.id === skill.id)) {
        return current.filter((item) => item.id !== skill.id)
      }
      if (current.length >= 5) {
        toast('最多选择 5 个技能', 'error')
        return current
      }
      return [...current, skill]
    })
  }, [])

  const toggleSkillById = React.useCallback((skillId: string): void => {
    const skill = skillLibrary.officialSkills.find((item) => item.id === skillId)
    if (!skill) {
      toast('该技能当前不可用', 'error')
      return
    }
    toggleSkill(skill)
  }, [skillLibrary.officialSkills, toggleSkill])

  const userName = auth.user?.name || auth.user?.login || auth.user?.phone || '创作者'
  const greeting = greetingForHour(new Date().getHours())

  return (
    <div className="neo-tv-page">
      {creation.dialogProps && <NewProjectDialog {...creation.dialogProps}/>}
      {creation.error && !creation.dialogProps && <p role="alert">{creation.error}</p>}
      <PortalHeader active="home" />
      <div className="tc-portal-scroll-area">
        <main className="neo-tv-main">
        <section className="neo-tv-launcher" aria-labelledby="neo-tv-greeting">
          <div className="neo-tv-launcher__heading">
            <h1 className="neo-tv-launcher__title" id="neo-tv-greeting">{greeting}，{userName}~</h1>
            {!effectiveDecorationLoading && effectiveDecoration.greetingSubtitle ? (
              <p className="neo-tv-launcher__subtitle">{effectiveDecoration.greetingSubtitle}</p>
            ) : null}
          </div>
          <div className={`neo-tv-launcher__box${voiceInput.isListening ? ' is-listening' : ''}`}>
            <div
              className="neo-tv-launcher__selected-skills"
              aria-hidden={selectedSkills.length === 0}
              aria-label={selectedSkills.length > 0 ? '已选择技能' : undefined}
            >
              {selectedSkills.map((skill) => (
                <span className="neo-tv-launcher__selected-skill" key={skill.id}>
                  <SkillLogo className="neo-tv-launcher__selected-skill-icon" skill={skill} priority="visible" />
                  <span className="neo-tv-launcher__selected-skill-name">{skill.name || skill.key}</span>
                  <button className="neo-tv-launcher__selected-skill-remove" type="button" aria-label={`移除 ${skill.name || skill.key}`} onClick={() => toggleSkill(skill)}>
                    <IconX className="neo-tv-launcher__selected-skill-remove-icon" size={11} />
                  </button>
                </span>
              ))}
            </div>
            <textarea
              ref={promptInputRef}
              className="neo-tv-launcher__input"
              value={prompt}
              onChange={(event) => setPrompt(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault()
                  void submitPrompt()
                }
              }}
              placeholder={effectiveDecoration.heroPlaceholder || '说说你的创意，Ming 助手 帮你在画布上实现 …'}
              rows={3}
            />
            <div className="neo-tv-launcher__toolbar">
              <div className="neo-tv-launcher__skill-selector">
                <SkillPickerPopover
                  selectionMode="multiple"
                  selectedSkillIds={selectedSkills.map((skill) => skill.id)}
                  disabled={promptBusy}
                  error={skillLibrary.error}
                  listMaxHeight={176}
                  loading={skillLibrary.loading}
                  skills={skillLibrary.officialSkills}
                  onManage={() => requireLogin(() => setSkillLibraryOpen(true))}
                  onRefresh={skillLibrary.load}
                  onSelect={toggleSkillById}
                  position="bottom-start"
                  triggerClassName="neo-tv-launcher__tool"
                  triggerIconClassName="neo-tv-launcher__tool-icon"
                />
              </div>
              <span className="neo-tv-launcher__spacer" />
              <button
                className={`neo-tv-launcher__voice${voiceInput.isListening ? ' is-active' : ''}`}
                type="button"
                aria-label={voiceInput.isListening ? '停止语音输入' : '语音输入'}
                onClick={() => requireLogin(voiceInput.toggle)}
              >
                <IconMicrophone className="neo-tv-launcher__voice-icon" size={18} />
              </button>
              <button
                className={`neo-tv-launcher__send${prompt.trim() ? ' is-active' : ''}`}
                type="button"
                aria-label="发送"
                disabled={!prompt.trim() || promptBusy}
                onClick={() => void submitPrompt()}
              >
                {promptBusy
                  ? <Loader className="neo-tv-launcher__loader" size={15} />
                  : <IconSend className="neo-tv-launcher__send-icon" size={16} />}
              </button>
            </div>
          </div>
          {!effectiveDecorationLoading && configuredSkillCards.length > 0 ? (
            <div className="neo-tv-configured-skills" aria-label="首页快捷入口">
              {configuredSkillCards.map((card, index) => {
                const content = (
                  <>
                    <ManagedImage
                      className="neo-tv-configured-skill__image"
                      src={card.imageUrl}
                      alt=""
                      priority="visible"
                    />
                    <span className="neo-tv-configured-skill__copy">
                      <strong className="neo-tv-configured-skill__title">{card.title}</strong>
                      {card.subtitle ? <span className="neo-tv-configured-skill__subtitle">{card.subtitle}</span> : null}
                    </span>
                  </>
                )
                return card.link ? (
                  <a className="neo-tv-configured-skill" href={card.link} key={`${card.title}-${index}`}>{content}</a>
                ) : (
                  <div className="neo-tv-configured-skill" key={`${card.title}-${index}`}>{content}</div>
                )
              })}
            </div>
          ) : null}
          {effectiveDecorationError ? <div className="neo-tv-inline-state neo-tv-inline-state--error" role="alert">{effectiveDecorationError}</div> : null}
          <div className="neo-tv-skills" aria-label="创作技能">
            {skillLibrary.error ? <span className="neo-tv-skills__state neo-tv-skills__state--error">{skillLibrary.error}</span> : null}
            {skillRenderRows.map((row, rowIndex) => (
              <div className="neo-tv-skills__row" key={`skill-row-${rowIndex}`}>
                {skillLibrary.loading ? row.skeletonKeys.map((key) => (
                  <span className="neo-tv-skill neo-tv-skill--skeleton tc-portal-skeleton" aria-hidden="true" key={key} />
                )) : !skillLibrary.error ? row.skills.map((skill) => {
                  const selected = selectedSkills.some((item) => item.id === skill.id)
                  return (
                    <button
                      className={`neo-tv-skill${selected ? ' is-selected' : ''}`}
                      type="button"
                      key={skill.id}
                      aria-pressed={selected}
                      onClick={() => toggleSkill(skill)}
                    >
                      <SkillLogo className="neo-tv-skill__icon" skill={skill} priority="prefetch" />
                      <span className="neo-tv-skill__label">{skill.name || skill.key}</span>
                    </button>
                  )
                }) : null}
              </div>
            ))}
          </div>
        </section>

        <NeoTvProjectShelf
          projects={projects}
          projectCovers={projectCovers}
          loading={projectsLoading}
          error={projectsError}
          signedIn={Boolean(auth.token)}
          query={projectQuery}
          busy={promptBusy}
          managingProjectId={projectActions.managingProjectId}
          sharingProjectId={projectActions.sharingProjectId}
          shareAvailable={projectActions.shareAvailable}
          onQueryChange={setProjectQuery}
          onCreate={() => requireLogin(() => creation.request(null))}
          onLogin={() => setLoginOpen(true)}
          onRenameProject={projectActions.renameProject}
          onDeleteProject={projectActions.deleteProject}
          onToggleShare={projectActions.toggleShare}
        />
        {projectActions.pendingCleanup ? (
          <div className="neo-tv-project-cleanup" role="alert">
            <span className="neo-tv-project-cleanup__message">
              画布“{projectActions.pendingCleanup.projectName}”已删除，但分组目录记录尚未清理：{projectActions.pendingCleanup.message}
            </span>
            <button
              className="neo-tv-project-cleanup__retry"
              type="button"
              disabled={projectDirectory.saving}
              onClick={() => void projectActions.retryPendingCleanup()}
            >
              重试清理
            </button>
          </div>
        ) : null}

        </main>
      </div>
      <DirectorPetLauncher onActivate={() => promptInputRef.current?.focus()} />

      <LoginModal opened={loginOpen} onClose={() => setLoginOpen(false)} />
      <ProjectRenameModal
        project={projectActions.renameTarget}
        draft={projectActions.renameDraft}
        busy={projectActions.managingProjectId === projectActions.renameTarget?.id}
        onDraftChange={projectActions.setRenameDraft}
        onClose={projectActions.closeRename}
        onSubmit={projectActions.submitRename}
      />
      <SkillLibraryDialog
        opened={skillLibraryOpen}
        onClose={() => setSkillLibraryOpen(false)}
        data={skillLibrary}
        selectedOfficialIds={selectedSkills.map((skill) => skill.id)}
        onToggleOfficial={toggleSkill}
        selectionMode="multiple"
      />

    </div>
  )
}

