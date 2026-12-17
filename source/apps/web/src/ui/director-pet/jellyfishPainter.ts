type Point = { x: number; y: number; z: number }
export type JellyfishPose = 'floating' | 'perching' | 'node-edge' | 'avatar'

/** Parametric membrane with the neural home's dome, lattice and delayed-wave language. */
export function paintJellyfish(ctx: CanvasRenderingContext2D, seconds: number, pose: JellyfishPose, working = false): void {
  const perched = pose === 'perching', atNode = pose === 'node-edge', compact = pose === 'avatar'
  const tau = Math.PI * 2, t = seconds, pulse = 1 + Math.sin(t * 1.65) * .045
  const cx = perched ? 84 : 58, cy = compact ? 40 : 34, radius = compact ? 43 : 35
  const tilt = perched ? -.42 : (atNode ? -.18 : -.10) + Math.sin(t * .3) * .045
  const line = (points: readonly Point[], alpha: number, width = .65): void => {
    ctx.beginPath(); points.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))
    ctx.strokeStyle = `rgba(194,176,237,${alpha})`; ctx.lineWidth = width; ctx.stroke()
  }
  const light = (p: Point, size: number, alpha: number): void => {
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, size)
    g.addColorStop(0, `rgba(242,231,255,${alpha})`); g.addColorStop(.18, `rgba(211,187,251,${alpha * .8})`); g.addColorStop(1, 'rgba(170,145,217,0)')
    ctx.fillStyle = g; ctx.fillRect(p.x - size, p.y - size, size * 2, size * 2)
  }
  const project = (p: Point): Point => {
    const x = p.x, y = p.y + p.z * .30
    return { x: cx + (x * Math.cos(tilt) - y * Math.sin(tilt)) * radius,
      y: cy + (x * Math.sin(tilt) + y * Math.cos(tilt)) * radius, z: p.z }
  }
  const bell = (u: number, a: number): Point => {
    const rho = Math.sin(u * Math.PI / 2) * pulse
    return project({ x: rho * Math.cos(a), y: -.83 * Math.cos(u * Math.PI / 2) + .12 + Math.sin(a * 7 + t * 1.5) * .038 * u * u, z: rho * Math.sin(a) })
  }
  ctx.clearRect(0, 0, 116, 116)
  ctx.save()
  if (perched) {ctx.beginPath(); ctx.rect(0,0,96,116); ctx.clip()}
  // Use the projected membrane itself as the backing for the face, including its front lip.
  const contour: Point[] = []
  for (let i = 0; i <= 20; i++) contour.push(bell(1 - i / 20, Math.PI))
  for (let i = 1; i <= 20; i++) contour.push(bell(i / 20, 0))
  for (let i = 1; i <= 40; i++) contour.push(bell(1, Math.PI * i / 40))
  const membrane = ctx.createRadialGradient(cx, cy + 5, 2, cx, cy, radius * 1.10)
  membrane.addColorStop(0, 'rgba(38,30,55,.91)')
  membrane.addColorStop(.73, 'rgba(56,46,78,.78)')
  membrane.addColorStop(1, 'rgba(69,56,92,.56)')
  ctx.beginPath()
  contour.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))
  ctx.closePath(); ctx.fillStyle = membrane; ctx.fill()
  ctx.strokeStyle = 'rgba(32,24,44,.84)'; ctx.lineWidth = 2.8; ctx.stroke()
  line(contour, .72, 1)
  const rows = compact ? 4 : 5, columns = compact ? 12 : 16
  const mesh = Array.from({ length: rows + 1 }, (_, r) => Array.from({ length: columns }, (_, c) => bell(r / rows, tau * (c + (r % 2) * .5) / columns)))
  for (let r = 1; r <= rows; r++) for (let c = 0; c < columns; c++) {
    const a = mesh[r][c], b = mesh[r][(c + 1) % columns], d = mesh[r - 1][c], front = (a.z + b.z + d.z) > 0
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(d.x, d.y); ctx.closePath()
    ctx.fillStyle = `rgba(177,161,208,${front ? .018 : .007})`; ctx.fill()
    line([a,b,d,a], front ? (perched ? .43 : .34) : .13, compact ? 1.1 : .52)
  }
  const rim = Array.from({length: 81}, (_, i) => bell(1, tau * i / 80))
  line(rim, .13, compact ? 3 : 2.5); line(rim, .83, compact ? 1.6 : .95)
  const phase = (t * .43) % 1
  for (let i = 0; i < 5; i++) {
    const angle = (i + .35) * Math.PI / 5
    const rib = (u: number) => bell(u, angle + .16 * Math.sin(u * 3 + i))
    line(Array.from({length: 17}, (_, n) => rib(n / 16)), .52, .9)
    if (working && phase < .5) light(rib(phase * 2), 4, .75 * Math.sin(phase * 2 * Math.PI))
  }
  if (!compact) for (let k = 0; k < 7; k++) {
    const root = bell(1, tau * (.09 + k / 7)), length = 36 + (k % 3) * 9
    const points = Array.from({length: 33}, (_, q): Point => {
      const u = q / 32, wave = t * 1.45 - u * 4.8 + k * .7
      return { x: root.x + Math.sin(wave) * u * (5 + k % 3) + (perched ? -7 : 4) * u * u,
        y: root.y + length * u, z: 0 }
    })
    line(points, k % 3 === 0 ? .57 : .24, k % 3 === 0 ? .8 : .45)
    if (working && phase >= .5 && k % 3 === 0) light(points[Math.floor((phase - .5) * 64)], 3.2, .68)
  }
  ctx.restore()
  // Arms grow from the moving membrane itself, with their tips anchored on the seam.
  for (let k = 0; k < 2; k++) {
    const attachment = atNode ? (k === 0 ? .20 : .86) : perched ? (k === 0 ? 2.65 : 2.15) : (k === 0 ? 2.4 : .75)
    const origin = bell(1, attachment)
    const tip = atNode ? {x: 104, y: 42 + k * 16} : perched ? {x: 96, y: 47 + k * 24} : {x: 44 + k * 28, y: 57}
    const points = Array.from({length: 37}, (_, q): Point => {
      const u = q / 36, curve = Math.sin(u * Math.PI), flutter = Math.sin(t * 1.2 + k) * .8 * curve
      return {x: origin.x + (tip.x - origin.x) * u + curve * (perched ? 4 : k === 0 ? -5 : 5),
        y: origin.y + (tip.y - origin.y) * u - curve * 9 + flutter, z: 0}
    })
    line([bell(.91, attachment), origin], .72, compact ? 1.8 : 1.05)
    line(points, .16, compact ? 4 : 3); line(points, .84, compact ? 1.8 : 1.05)
    if (!compact) light({...tip,z:0}, 3.1, .68)
  }
  const blinkPhase = t % 6.4, blink = blinkPhase > 5.8 && blinkPhase < 6 ? .18 : 1
  for (let k = 0; k < 2; k++) {
    const p = {x: perched ? 71 + k * 14 : cx + (k === 0 ? -8 : 8), y: cy + (compact ? 7 : 6) - (perched ? k * 4 : 0), z: 0}
    light(p, compact ? 5 : 5.3, .53)
    ctx.fillStyle = '#f5efff'; ctx.beginPath(); ctx.ellipse(p.x,p.y,compact ? 2.5 : 2.1,(compact ? 3 : 2.7) * blink,0,0,tau); ctx.fill()
  }
}
