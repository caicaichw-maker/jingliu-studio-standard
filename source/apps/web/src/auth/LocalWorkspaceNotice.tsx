import React from 'react'
import { Button, Stack, Text } from '@mantine/core'
import { useAuth } from './store'

export function LocalWorkspaceNotice(): JSX.Element {
  const loading = useAuth(state => state.loading)
  return <Stack gap="md"><Text fw={600}>连接本机工作区</Text><Text size="sm" c="dimmed">miimTV 无需注册或平台登录。请确认本机服务已启动，再重新连接。</Text><Button loading={loading} onClick={() => void useAuth.getState().hydrate()}>重新连接</Button></Stack>
}
