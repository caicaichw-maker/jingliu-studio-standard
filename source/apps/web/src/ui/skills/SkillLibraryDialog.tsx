import React from 'react'
import { Modal } from '@mantine/core'
import type { AgentSkillDto } from '../../api/server'
import { LocalSkillLibraryPanel } from './LocalSkillLibraryPanel'
import type { SkillLibraryData } from './useSkillLibraryData'

type Props = {
  opened: boolean; onClose: () => void; data: SkillLibraryData;
  selectedOfficialIds: readonly string[]; onToggleOfficial: (skill: AgentSkillDto) => void;
  selectionMode: 'single' | 'multiple';
}
export function SkillLibraryDialog({ opened, onClose, ...props }: Props): JSX.Element {
  return <Modal opened={opened} onClose={onClose} title="本地技能库" size="lg" centered zIndex={10200}>
    <LocalSkillLibraryPanel active={opened} {...props} />
  </Modal>
}
