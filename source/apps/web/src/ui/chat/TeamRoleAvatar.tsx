import React from 'react'
import { getTeamRole, XIAOT_ROLE } from './teamRoster'
import { NeuralJellyfish } from '../director-pet/NeuralJellyfish'

type Props = Omit<React.HTMLAttributes<HTMLSpanElement>, 'children'> & {
  roleId?: string | null
  label?: string
}

/** Share the procedural identity; repeated message avatars remain static. */
export const TeamRoleAvatar = React.forwardRef<HTMLSpanElement, Props>(function TeamRoleAvatar(
  { roleId, label, style, ...props }, ref,
) {
  const member = getTeamRole(roleId) ?? XIAOT_ROLE
  return (
    <span {...props} ref={ref} role="img" aria-label={label ?? member.name}
      style={{ overflow: 'hidden', display: 'inline-flex', ...style }}>
      {member.id === XIAOT_ROLE.id ? (
        <NeuralJellyfish className="team-role-avatar__jellyfish" pose="avatar" animated={false} />
      ) : <img src={member.avatar} alt="" aria-hidden="true" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
    </span>
  )
})
