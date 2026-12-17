import React from 'react'
import { isMsxSkillKey, MSX_COMMERCE_SKILL_KEY, MSX_SKILL_KEY } from '../../../../../packages/schemas/msx-storyboard'
import { productionSkillStage } from '../../../../../packages/schemas/production-skill-pairs'
import { IconMovie, IconScript } from '@tabler/icons-react'
import { ManagedImage } from '../../domain/resource-runtime/components/ManagedImage'
import './SkillLogo.css'

export type SkillLogoData = {
  id: string
  key?: string
  name: string
  logoUrl: string | null
}

const builtinSkillLogos = new Map<string, string>([
  [MSX_SKILL_KEY, '/skill-thumbnails/msx-comic.webp'],
  [MSX_COMMERCE_SKILL_KEY, '/skill-thumbnails/msx-commerce.webp'],
])

export function getSkillLogoUrl(skill: Pick<SkillLogoData, 'key' | 'logoUrl'>): string | null {
  return skill.logoUrl ?? (skill.key ? builtinSkillLogos.get(skill.key) ?? null : null)
}

type SkillLogoProps = {
  skill: SkillLogoData
  className?: string
  priority?: 'critical' | 'visible' | 'prefetch' | 'background'
}

export function SkillLogo({ skill, className = '', priority = 'visible' }: SkillLogoProps): JSX.Element {
  const classes = `tc-skill-logo${className ? ` ${className}` : ''}`
  const stage = isMsxSkillKey(skill.key) ? 'creation' : productionSkillStage(skill.key)
  if (stage) {
    const Icon = stage === 'screenplay' ? IconScript : IconMovie
    return <span className={classes} role="img" aria-label={skill.name}><Icon size={22} /></span>
  }
  const logoUrl = getSkillLogoUrl(skill)
  if (logoUrl) {
    return (
      <ManagedImage
        className={`${classes} tc-skill-logo--image`}
        src={logoUrl}
        alt=""
        priority={priority}
      />
    )
  }
  return (
    <span className={`${classes} tc-skill-logo--missing`} role="img" aria-label={`${skill.name} 图片缺失`}>
      <span className="tc-skill-logo__missing-label">无图</span>
    </span>
  )
}
