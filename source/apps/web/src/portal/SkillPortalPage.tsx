import React from 'react'
import { LocalSkillLibraryPanel } from '../ui/skills/LocalSkillLibraryPanel'
import { useSkillLibraryData } from '../ui/skills/useSkillLibraryData'
import { PortalHeader } from './PortalHeader'

// Existing bookmarks lead to the local library; the marketplace is not mounted.
export default function SkillPortalPage(): JSX.Element {
  const data = useSkillLibraryData()
  return <main>
    <PortalHeader active="skills" />
    <section className="ming-local-skill-page" aria-label="本地技能库">
      <h1>本地技能库</h1>
      <LocalSkillLibraryPanel active data={data} />
    </section>
  </main>
}
