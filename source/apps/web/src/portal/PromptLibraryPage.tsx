import React from 'react'
import { CharacterPromptComposer } from '../domain/character-prompts/CharacterPromptComposer'
import { ToastHost, toast } from '../ui/toast'
import { PortalWorkspaceShell } from './PortalWorkspaceShell'

export default function PromptLibraryPage(): JSX.Element {
  const copyPrompt = async (prompt: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(prompt)
      toast('已复制组合提示词', 'success')
    } catch {
      toast('复制失败，可在提示词预览中手动复制', 'error')
    }
  }

  return (
    <PortalWorkspaceShell active="prompts">
      <section className="character-prompt-library-page">
        <ToastHost className="character-prompt-library-page__toast" />
        <h1 className="character-prompt-library-page__title">人物特征库</h1>
        <CharacterPromptComposer applyLabel="复制组合提示词" onApply={copyPrompt} actionInsidePreview />
      </section>
    </PortalWorkspaceShell>
  )
}
