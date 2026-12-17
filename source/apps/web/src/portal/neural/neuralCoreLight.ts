import type { NeuralSceneMetrics } from './neuralSceneLayout'

type Sample = { x: number; y: number; z: number }
type Star = (x: number, y: number, size: number, alpha: number, sprite: HTMLCanvasElement) => void
type Material = { color: string; sprite: HTMLCanvasElement }
const turn = Math.PI * 2

// Uneven strands share a rotating plane. Splitting at its horizon lets the shell
// occlude the far side without sorting particles or building neighbours every frame.
const knots = Array.from({ length: 44 }, (_, i) => ({
  angle: turn * (i + .27 * Math.sin(i * 7.13)) / 44,
  width: .08 + .15 * (.5 + .5 * Math.sin(i * 9.27)),
  offset: .09 * Math.sin(i * 3.71),
}))

export function createCoreLight(ctx: CanvasRenderingContext2D, star: Star, silver: Material, violet: Material, amber: Material) {
  let orbit: Sample[][] = []
  function prepare(time: number, yaw: number, pitch: number) {
    const tilt = .27 + .35 * Math.sin(pitch)
    const azimuth = -.18 + .12 * Math.sin(yaw)
    const cos = Math.cos(azimuth), sin = Math.sin(azimuth)
    orbit = knots.map(({ angle, width, offset }) => {
      const a = angle + time * .19 + yaw
      return [0, 1, 2].map(lane => {
        const radius = 1.27 + (lane - 1) * width + offset
        const x = Math.cos(a) * radius, z = Math.sin(a) * radius
        const y = z * tilt + (lane - 1) * (.12 + offset) + .11 * Math.sin(3 * a + lane * .45)
        return { x: x * cos - y * sin, y: x * sin + y * cos, z }
      })
    })
  }

  function drawOrbit({ cx, cy, r }: NeuralSceneMetrics, time: number, glow: number, front: boolean) {
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(r, r)
    ctx.globalCompositeOperation = 'lighter'
    for (const material of [violet, silver]) {
      ctx.beginPath()
      for (let i = 0; i < knots.length; i++) {
        const row = orbit[i], next = orbit[(i + 1) % knots.length]
        if ((row[1].z > 0) !== front || (row[1].x < 0) !== (material === violet)) continue
        for (let lane = 0; lane < 3; lane++) {
          const a = row[lane], b = next[lane]
          ctx.moveTo(a.x, a.y)
          ctx.lineTo(b.x, b.y)
          if ((lane + i) % 3 === 0) ctx.lineTo(row[(lane + 1) % 3].x, row[(lane + 1) % 3].y)
        }
      }
      ctx.lineWidth = .75 / r
      ctx.strokeStyle = 'rgba(' + material.color + ',' + (front ? .39 : .21) + ')'
      ctx.stroke()
    }
    orbit.forEach((row, i) => {
      const p = row[i % 3]
      if ((p.z > 0) !== front) return
      const light = .5 + .5 * Math.cos(knots[i].angle * 3 - time * .9)
      const material = p.x < 0 ? violet : silver
      star(p.x, p.y, .018 + .065 * light, glow * (.37 + .62 * light), material.sprite)
    })
    ctx.restore()
  }

  function drawNucleus({ cx, cy, r }: NeuralSceneMetrics, time: number, yaw: number, pitch: number, glow: number) {
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(-.45 + Math.sin(yaw) * .35)
    ctx.scale(r, r)
    const halo = ctx.createRadialGradient(0, 0, .07, 0, 0, .52)
    halo.addColorStop(0, 'rgba(12,9,19,.98)')
    halo.addColorStop(.45, 'rgba(26,21,33,.92)')
    halo.addColorStop(.65, 'rgba(165,124,110,' + .18 * glow + ')')
    halo.addColorStop(1, 'rgba(103,87,134,0)')
    ctx.fillStyle = halo
    ctx.fillRect(-.52, -.52, 1.04, 1.04)
    ctx.globalCompositeOperation = 'lighter'
    const segments = 56
    function rim(index: number, band: number) {
      const a = index * turn / segments
      const fold = .036 * Math.sin(a * 5 + time * .72 + yaw) + .021 * Math.cos(a * 9 - time * .53)
      const radius = .25 + band * .029 + fold + .018 * Math.sin(a * 11 + band * 1.4)
      return { x: Math.cos(a) * radius, y: Math.sin(a) * radius * (.83 + .1 * Math.sin(pitch)) }
    }
    const rows = Array.from({ length: 3 }, (_, band) => Array.from({ length: segments }, (_, i) => rim(i, band)))
    for (let i = 0; i < segments; i++) {
      const a = i * turn / segments
      const heat = (.5 + .5 * Math.cos(a - time * .86 - yaw)) ** 6
      const material = heat > .25 ? amber : violet
      ctx.beginPath()
      for (let band = 0; band < rows.length; band++) {
        const p = rows[band][i], q = rows[band][(i + 1) % segments]
        ctx.moveTo(p.x, p.y)
        ctx.lineTo(q.x, q.y)
        if (band < 2) ctx.lineTo(rows[band + 1][i].x, rows[band + 1][i].y)
      }
      ctx.strokeStyle = 'rgba(' + material.color + ',' + (.18 + heat * .7 * glow) + ')'
      ctx.lineWidth = (.7 + heat * .8) / r
      ctx.stroke()
      const p = rows[i % 3][i]
      if (i % 2 === 0) star(p.x, p.y, .02 + heat * .095, (.28 + heat * .7) * glow, material.sprite)
      const drift = (i * .618 + time * .19) % 1
      star(p.x * (1 + drift * .9), p.y * (1 + drift * .9), .009 + heat * .021, (1 - drift) * glow * (.28 + heat * .65), material.sprite)
    }
    ctx.restore()
  }
  return { prepare, drawOrbit, drawNucleus }
}
