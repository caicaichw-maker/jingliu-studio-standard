import React from 'react'
import { Alert, Button, Group, Modal, TextInput } from '@mantine/core'

export type NewProjectDialogProps = {
  name: string
  onNameChange: (name: string) => void
  busy: boolean
  created: boolean
  error: string
  onSubmit: () => void
  onClose: () => void
}

export function NewProjectDialog({ name, onNameChange, busy, created, error, onSubmit, onClose }: NewProjectDialogProps): JSX.Element {
  return <Modal opened centered size="sm" title="新建项目" onClose={onClose} closeOnEscape={!busy} closeOnClickOutside={!busy} withCloseButton={!busy}>
    <form onSubmit={event => { event.preventDefault(); onSubmit() }}>
      <TextInput label="项目名称" placeholder="输入项目名称" value={name} required maxLength={120} data-autofocus disabled={busy || created} onChange={event => onNameChange(event.currentTarget.value)}/>
      {error && <Alert mt="sm" color="red" role="alert">{error}</Alert>}
      <Group mt="md" justify="flex-end">
        <Button type="button" variant="subtle" disabled={busy} onClick={onClose}>取消</Button>
        <Button type="submit" loading={busy} disabled={!name.trim()}>{created ? '重试打开' : '创建项目'}</Button>
      </Group>
    </form>
  </Modal>
}
