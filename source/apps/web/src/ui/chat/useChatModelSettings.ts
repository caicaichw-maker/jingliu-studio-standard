import { useLocalStorage } from '@mantine/hooks'

export const THINKING_LEVELS = [
  { value: 'minimal', label: '极简' },
  { value: 'low', label: '低' },
  { value: 'medium', label: '中' },
  { value: 'high', label: '高' },
  { value: 'xhigh', label: '极高' },
] as const

export type ChatModelSettings = {
  reasoningEffort: typeof THINKING_LEVELS[number]['value']
  serviceTier: 'default' | 'priority'
}

export const DEFAULT_CHAT_MODEL_SETTINGS: ChatModelSettings = {
  reasoningEffort: 'medium',
  serviceTier: 'default',
}

/** Read the exact composer preference when freezing a durable turn. */
export function readStoredChatModelSettings(): ChatModelSettings {
  const raw = localStorage.getItem('tapcanvas-chat-model-settings')
  if (raw === null) return { ...DEFAULT_CHAT_MODEL_SETTINGS }
  const parsed: unknown = JSON.parse(raw)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('模型设置格式无效，请在模型菜单重新设置')
  const value = parsed as Record<string, unknown>
  const level = THINKING_LEVELS.find(item => item.value === value.reasoningEffort)
  if (!level || (value.serviceTier !== 'default' && value.serviceTier !== 'priority')) throw new Error('模型设置无效，请在模型菜单重新设置')
  return { reasoningEffort: level.value, serviceTier: value.serviceTier }
}

export function useChatModelSettings() {
  const [settings, setSettings] = useLocalStorage<ChatModelSettings>({
    key: 'tapcanvas-chat-model-settings',
    defaultValue: DEFAULT_CHAT_MODEL_SETTINGS,
    getInitialValueInEffect: false,
  })
  return { settings, setSettings }
}
