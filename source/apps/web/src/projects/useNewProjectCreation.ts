import { useRef, useState } from 'react'
import type { ProjectDto } from '../api/server'
import { useAuth } from '../auth/store'
import { useRouteNavigationLease, type RouteNavigationLease } from '../utils/useRouteNavigationLease'
import type { NewProjectDialogProps } from './NewProjectDialog'

type Intent<T> = { payload: T; userId: string; navigation: RouteNavigationLease; project?: ProjectDto }
type Options<T> = {
  prepare?: (payload: T) => Promise<unknown>
  create: (payload: T, name: string) => Promise<ProjectDto>
  enter: (project: ProjectDto, payload: T, navigation: RouteNavigationLease) => Promise<void>
}

/** Only the explicit submission of a nonblank project name can create a project. */
export function useNewProjectCreation<T>({ prepare, create, enter }: Options<T>) {
  const user = useAuth(state => state.user)
  const userId = user ? String(user.sub) : null
  const currentUser = useRef(userId); currentUser.current = userId
  const lease = useRouteNavigationLease()
  const intent = useRef<Intent<T> | null>(null), running = useRef(false)
  const [choosing, setChoosing] = useState(false), [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [name, setName] = useState('')
  const valid = (pending: Intent<T>) => pending.navigation.isCurrent() && currentUser.current === pending.userId
  const reset = () => { intent.current = null; setChoosing(false); setBusy(false); running.current = false }
  const commit = async () => {
    const pending = intent.current
    if (!pending || running.current) return
    const confirmedName = name.trim()
    if (!confirmedName || confirmedName.length > 120) { setError('请输入 1–120 个字符的项目名称'); return }
    if (!valid(pending)) { reset(); return }
    running.current = true; setBusy(true); setError('')
    try {
      if (!pending.project) {
        await prepare?.(pending.payload)
        if (!valid(pending)) { reset(); return }
        pending.project = await create(pending.payload, confirmedName)
      }
      if (!valid(pending)) { reset(); return }
      await enter(pending.project, pending.payload, pending.navigation)
      reset()
    } catch (failure: unknown) {
      if (valid(pending)) {
        const message = failure instanceof Error ? failure.message : String(failure)
        setError(pending.project ? `项目已创建，重试会继续打开同一个项目：${message}` : message)
        setChoosing(true)
      } else { reset() }
    } finally { running.current = false; setBusy(false) }
  }
  const request = (payload: T) => {
    if (intent.current || running.current) return
    setError('')
    try {
      if (!userId) throw new Error('当前账号未就绪，请先登录')
      intent.current = { payload, userId, navigation: lease() }
      setName('')
      setChoosing(true)
    } catch (failure: unknown) { setError(failure instanceof Error ? failure.message : String(failure)); reset() }
  }
  const dialogProps: NewProjectDialogProps | null = choosing ? {
    name, onNameChange: value => { setName(value); setError('') }, created: Boolean(intent.current?.project),
    busy, error, onSubmit: () => { void commit() }, onClose: () => { if (!running.current) { setError(''); reset() } },
  } : null
  return { request, busy, pending: choosing || busy, error, dialogProps }
}
