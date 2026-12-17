import React from 'react'
import type { CreativeGuideScope } from '../../ui/creative-guide/creativeGuideClient'
import { loadSelectedChatModel, readStoredChatModelValue } from '../../ui/chat/chatModelSelection'
import { readStoredChatModelSettings } from '../../ui/chat/useChatModelSettings'
import { chatModelSettingsPayload } from '../../ui/chat/chatModelCapabilities'
import {
  agentsChatStream,
  interruptAgentsChatTurn,
  type AgentsChatStreamEvent,
} from '../../api/server'
import { msxSkillIdFromKey } from '../../../../../packages/schemas/msx-storyboard'

function createPendingId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `studio-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function isTerminalChatResult(
  response: { trace?: Record<string, unknown> } | null | undefined,
): boolean {
  const trace = response?.trace as
    | { logicalTaskState?: { status?: string }; runOutcome?: { status?: string } }
    | undefined
  const logicalStatus = trace?.logicalTaskState?.status
  if (logicalStatus) {
    return (
      logicalStatus === 'succeeded' ||
      logicalStatus === 'failed' ||
      logicalStatus === 'cancelled' ||
      logicalStatus === 'waiting_input'
    )
  }
  const runStatus = trace?.runOutcome?.status
  if (runStatus === 'suspended' || runStatus === 'active' || runStatus === 'waiting_external') {
    return false
  }
  return true
}

export class SkillRunAbortedError extends Error {
  constructor() {
    super('用户已手动停止生成')
    this.name = 'SkillRunAbortedError'
  }
}

export type SkillTurnInput = {
  scope: CreativeGuideScope
  projectName: string
  skillKey: string
  prompt: string
  displayPrompt: string
  waitingLabel: string
  orbitLabel: string
  streamingLabel: string
  sessionPrefix: string
  onDelta?: (accumulatedText: string) => void
}

export type SkillTurnOutput = {
  text: string
  turnId: string
  sessionKey: string
  elapsedSec: number
}

/**
 * 统一流式技能执行器（所有技能共用一套传输、超时、中断与会话轮次隔离机制）
 * - 停止生成时同步通知后端 `/public/agents/chat/interrupt` 并递增会话轮次，彻底杜绝 HTTP 409
 * - 180s 零首包自动发出 API 中转断链提醒
 * - 组件卸载时自动清理在飞流
 */
export function useSkillRunner(
  onNotify: (message: string, tone?: 'info' | 'success' | 'warn') => void,
) {
  const [orbitLabel, setOrbitLabel] = React.useState('')
  const [running, setRunning] = React.useState(false)
  const [statusText, setStatusText] = React.useState('')
  const [elapsedSec, setElapsedSec] = React.useState(0)
  const [liveText, setLiveText] = React.useState('')
  const [error, setError] = React.useState('')

  const epochRef = React.useRef(0)
  const firstByteRef = React.useRef(false)
  const stallWarnedRef = React.useRef(false)
  const activeRef = React.useRef<{
    controller: AbortController
    close?: () => void
    abortedByUser: boolean
    sessionKey: string
    turnId: string
  } | null>(null)

  React.useEffect(() => {
    if (!running) {
      setElapsedSec(0)
      return
    }
    const startedAt = Date.now()
    setElapsedSec(0)
    const timer = window.setInterval(() => {
      const sec = Math.floor((Date.now() - startedAt) / 1000)
      setElapsedSec(sec)
      if (sec >= 180 && !firstByteRef.current && !stallWarnedRef.current) {
        stallWarnedRef.current = true
        const msg =
          'API 中转已超过 3 分钟未返回首包，可能已静默断链；建议点击「停止生成」，在右侧切换更稳定的文字模型后重试。'
        setError(msg)
        onNotify(msg, 'warn')
      }
    }, 1000)
    return () => window.clearInterval(timer)
  }, [running, onNotify])

  const stop = React.useCallback(
    (silent = false) => {
      const active = activeRef.current
      if (active) {
        active.abortedByUser = true
        try {
          active.controller.abort()
        } catch {
          /* ignore */
        }
        try {
          active.close?.()
        } catch {
          /* ignore */
        }
        if (active.turnId && active.sessionKey) {
          void interruptAgentsChatTurn({
            sessionKey: active.sessionKey,
            turnId: active.turnId,
            cancellationScope: 'logical_task',
          }).catch(() => undefined)
        }
        activeRef.current = null
      }
      epochRef.current += 1
      setRunning(false)
      setStatusText('')
      setLiveText('')
      if (!silent) {
        setError('')
        onNotify('已停止当前生成并通知服务端中断，可直接重新发起创作', 'info')
      }
    },
    [onNotify],
  )

  // 组件卸载（如切换项目/剧集重新挂载）时静默中断旧流
  React.useEffect(() => {
    return () => {
      const active = activeRef.current
      if (!active) return
      active.abortedByUser = true
      try {
        active.controller.abort()
      } catch {
        /* ignore */
      }
      try {
        active.close?.()
      } catch {
        /* ignore */
      }
      if (active.turnId && active.sessionKey) {
        void interruptAgentsChatTurn({
          sessionKey: active.sessionKey,
          turnId: active.turnId,
          cancellationScope: 'logical_task',
        }).catch(() => undefined)
      }
      activeRef.current = null
    }
  }, [])

  const runTurn = React.useCallback(async (input: SkillTurnInput): Promise<SkillTurnOutput> => {
    const selected = await loadSelectedChatModel(readStoredChatModelValue())
    if (selected.request.field !== 'modelKey') {
      throw new Error('请先点右上角「模型与 API 配置」添加并启用文字推理模型')
    }
    const modelSettings = chatModelSettingsPayload(
      selected.option.modelKey ?? selected.option.modelAlias ?? selected.request.model,
      readStoredChatModelSettings(),
    )

    epochRef.current += 1
    const sessionKey = `${input.sessionPrefix}:${input.scope.projectId}:${input.scope.chapterId ?? input.scope.flowId}:e${epochRef.current}`
    const startedAt = Date.now()

    firstByteRef.current = false
    stallWarnedRef.current = false
    setOrbitLabel(input.orbitLabel)
    setRunning(true)
    setError('')
    setLiveText('')
    setStatusText(input.waitingLabel)

    const handle = {
      controller: new AbortController(),
      abortedByUser: false,
      close: undefined as (() => void) | undefined,
      sessionKey,
      turnId: '',
    }
    activeRef.current = handle

    let finalText = ''
    try {
      await new Promise<void>((resolve, reject) => {
        let settled = false
        const ok = () => {
          if (settled) return
          settled = true
          resolve()
        }
        const fail = (err: Error) => {
          if (settled) return
          settled = true
          reject(err)
        }

        void agentsChatStream(
          {
            vendor: 'agents',
            clientPendingId: createPendingId(),
            prompt: input.prompt,
            displayPrompt: input.displayPrompt,
            sessionKey,
            canvasProjectId: input.scope.projectId,
            canvasFlowId: input.scope.flowId,
            ...(input.scope.chapterId ? { chapterId: input.scope.chapterId } : {}),
            modelKey: selected.request.model,
            ...(modelSettings.reasoningEffort
              ? { reasoningEffort: modelSettings.reasoningEffort as never }
              : {}),
            chatContext: {
              chatMode: 'creative' as const,
              currentProjectName: input.projectName,
              skill: { id: msxSkillIdFromKey(input.skillKey), source: 'system' },
            },
          } as never,
          {
            signal: handle.controller.signal,
            onOpen: (ctx) => {
              handle.turnId = ctx.turnId
            },
            onEvent: (event: AgentsChatStreamEvent) => {
              if (event.event === 'content' && typeof event.data?.delta === 'string') {
                firstByteRef.current = true
                finalText += event.data.delta
                setLiveText(finalText)
                setStatusText(`${input.streamingLabel}（已接收 ${finalText.length} 字）`)
                input.onDelta?.(finalText)
              } else if (event.event === 'thinking') {
                setStatusText('API 中转推理思考中，等待首包…')
              } else if (event.event === 'status-update' && event.data?.summary) {
                setStatusText(String(event.data.summary))
              } else if (event.event === 'result') {
                firstByteRef.current = true
                if (typeof event.data?.response?.text === 'string' && event.data.response.text) {
                  finalText = event.data.response.text
                  setLiveText(finalText)
                }
                if (isTerminalChatResult(event.data?.response)) ok()
              } else if (event.event === 'done') {
                if (event.data?.reason !== 'physical_suspended') ok()
              } else if (event.event === 'error') {
                fail(new Error(String(event.data?.message || '小M 执行失败')))
              }
            },
            onError: (err) => fail(err),
          },
        )
          .then((closeFn) => {
            handle.close = closeFn
          })
          .catch(fail)
      })
    } catch (err: unknown) {
      if (handle.abortedByUser) {
        throw new SkillRunAbortedError()
      }
      // 保留可能已流式收到的完整 JSON，交由上层容错解析器决定是否可自动抢救
      if (finalText.trim() && err instanceof Error) {
        const enriched = err as Error & { partialText?: string }
        enriched.partialText = finalText
      }
      throw err
    } finally {
      if (activeRef.current === handle) activeRef.current = null
      setRunning(false)
      setStatusText('')
    }

    return {
      text: finalText,
      turnId: handle.turnId,
      sessionKey,
      elapsedSec: Math.max(1, Math.round((Date.now() - startedAt) / 1000)),
    }
  }, [])

  return {
    running,
    orbitLabel,
    statusText,
    elapsedSec,
    liveText,
    error,
    setError,
    runTurn,
    stop,
  }
}
