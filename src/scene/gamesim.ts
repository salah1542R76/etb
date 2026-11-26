/**
 * Mini-simulations d'illustration : des décors dessinés ici, au canvas, qui évoquent le genre du jeu.
 * Ce ne sont ni des captures ni des reproductions : elles servent à voir à quoi ressemble une fluidité donnée.
 */

export type Scene = 'voxel' | 'city' | 'island' | 'arena' | 'neon' | 'ruins' | 'western' | 'map'

/** 0 : bas, 1 : moyen, 2 : élevé, 3 : ultra. */
export type Detail = 0 | 1 | 2 | 3

export interface SimSettings {
  scene: Scene
  fps: number
  detail: Detail
  /** Taille du dessin interne : plus la résolution est haute, plus c'est net. */
  width: number
  height: number
  /** Teinte d'accent de la scène, pour distinguer deux jeux du même genre. */
  accent: string
}

const TAU = Math.PI * 2
const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** Bruit doux et reproductible en une dimension. */
function wave(x: number, seed = 0) {
  return Math.sin(x * 1.3 + seed) * 0.5 + Math.sin(x * 0.57 + seed * 2.1) * 0.35 + Math.sin(x * 2.9 + seed * 0.7) * 0.15
}
function hash(n: number) {
  const s = Math.sin(n * 127.1) * 43758.5453
  return s - Math.floor(s)
}

function sky(c: CanvasRenderingContext2D, w: number, h: number, top: string, bottom: string, to = 0.7) {
  const g = c.createLinearGradient(0, 0, 0, h * to)
  g.addColorStop(0, top)
  g.addColorStop(1, bottom)
  c.fillStyle = g
  c.fillRect(0, 0, w, h)
}

function glow(c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number) {
  const g = c.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, color)
  g.addColorStop(1, 'rgba(0,0,0,0)')
  c.globalAlpha = alpha
  c.fillStyle = g
  c.fillRect(x - r, y - r, r * 2, r * 2)
  c.globalAlpha = 1
}

function voxel(c: CanvasRenderingContext2D, w: number, h: number, t: number, d: Detail) {
  sky(c, w, h, '#74b4ff', '#d8efff')
  c.fillStyle = '#fff6b0'
  c.fillRect(w * 0.78, h * 0.1, h * 0.12, h * 0.12)
  const size = Math.max(6, Math.round(h / (d < 2 ? 14 : 20)))
  const cols = Math.ceil(w / size) + 2
  const scroll = t * size * 3
  for (let i = -1; i < cols; i++) {
    const world = Math.floor((i * size + scroll) / size)
    const top = Math.round(h * 0.62 - (wave(world * 0.2) * 0.5 + 0.5) * h * 0.24)
    const x = i * size - (scroll % size)
    for (let y = top; y < h; y += size) {
      const depth = (y - top) / size
      c.fillStyle = depth === 0 ? '#5fae3d' : depth < 3 ? '#8a5a35' : '#7d7d80'
      c.fillRect(x, y, size, size)
      if (d >= 1) {
        c.fillStyle = depth === 0 ? '#74c64d' : 'rgba(0,0,0,.14)'
        c.fillRect(x, y, size, depth === 0 ? size * 0.3 : 1)
        if (d >= 2) c.fillRect(x + size - 1, y, 1, size)
      }
    }
    if (d >= 1 && hash(world) > 0.9) {
      c.fillStyle = '#6b4a2b'
      c.fillRect(x + size * 0.35, top - size * 3, size * 0.3, size * 3)
      c.fillStyle = '#2f7d32'
      c.fillRect(x - size, top - size * 5, size * 3, size * 2.2)
    }
  }
  c.fillStyle = 'rgba(255,255,255,.9)'
  for (let i = 0; i < (d < 1 ? 2 : 4); i++) c.fillRect(((i * 0.31 * w + t * size * 0.8) % (w + 60)) - 40, h * (0.12 + i * 0.07), size * 3.4, size * 1.1)
  if (d === 3) {
    c.fillStyle = 'rgba(40,130,255,.35)'
    c.fillRect(0, h * 0.86, w, h * 0.14)
  }
}

function city(c: CanvasRenderingContext2D, w: number, h: number, t: number, d: Detail, accent: string) {
  sky(c, w, h, '#2a1b4d', accent, 0.55)
  glow(c, w * 0.5, h * 0.42, h * 0.5, '#ffe2a0', d >= 2 ? 0.8 : 0.5)
  const vx = w / 2
  const vy = h * 0.46
  // Immeubles de chaque côté, qui défilent vers nous.
  for (let k = 0; k < (d < 1 ? 5 : 9); k++) {
    const p = (k / 9 + t * 0.35) % 1
    const s = p * p
    for (const side of [-1, 1]) {
      const bw = w * 0.2 * (0.3 + s * 1.4)
      const bh = h * (0.12 + hash(k * 3 + (side > 0 ? 1 : 0)) * 0.3) * (0.4 + s * 2.2)
      const x = vx + side * (w * 0.07 + s * w * 0.55) - (side < 0 ? bw : 0)
      const y = vy + s * h * 0.2
      c.fillStyle = `rgba(${20 + k * 6},${20 + k * 5},${44 + k * 5},1)`
      c.fillRect(x, y - bh, bw, bh)
      if (d >= 1) {
        c.fillStyle = 'rgba(255,214,120,.8)'
        for (let wy = y - bh + 4; wy < y - 6; wy += 9 + s * 8)
          for (let wx = x + 4; wx < x + bw - 6; wx += 9 + s * 8) if (hash(wx * 7 + wy * 13 + k) > 0.55) c.fillRect(wx, wy, 3 + s * 3, 4 + s * 4)
      }
    }
  }
  // Route en perspective.
  c.fillStyle = '#26262c'
  c.beginPath()
  c.moveTo(vx - 4, vy)
  c.lineTo(vx + 4, vy)
  c.lineTo(w * 1.05, h)
  c.lineTo(-w * 0.05, h)
  c.fill()
  c.fillStyle = '#f2f2f2'
  for (let i = 0; i < 8; i++) {
    const p = (i / 8 + t * 1.1) % 1
    const s = p * p
    const y = mix(vy, h, s)
    const lw = 2 + s * w * 0.014
    c.fillRect(vx - lw / 2, y, lw, 3 + s * h * 0.07)
  }
  // Voiture vue de dos.
  const bob = Math.sin(t * 9) * (d >= 1 ? 1.2 : 0)
  const cw = w * 0.2
  const cx = vx - cw / 2
  const cy = h * 0.74 + bob
  c.fillStyle = '#c8302b'
  c.fillRect(cx, cy, cw, h * 0.1)
  c.fillStyle = '#7b1e1b'
  c.fillRect(cx + cw * 0.12, cy - h * 0.06, cw * 0.76, h * 0.07)
  c.fillStyle = '#ff5050'
  c.fillRect(cx + 2, cy + h * 0.025, cw * 0.18, h * 0.025)
  c.fillRect(cx + cw * 0.82 - 2, cy + h * 0.025, cw * 0.18, h * 0.025)
  if (d >= 2) {
    glow(c, cx + cw * 0.1, cy + h * 0.04, h * 0.1, '#ff3030', 0.7)
    glow(c, cx + cw * 0.9, cy + h * 0.04, h * 0.1, '#ff3030', 0.7)
  }
}

function island(c: CanvasRenderingContext2D, w: number, h: number, t: number, d: Detail, accent: string) {
  sky(c, w, h, '#4aa8ff', '#bfe6ff')
  c.fillStyle = 'rgba(255,255,255,.85)'
  for (let i = 0; i < 3; i++) c.fillRect(((i * 0.4 * w + t * 12) % (w + 80)) - 60, h * (0.1 + i * 0.09), w * 0.14, h * 0.05)
  for (let layer = 0; layer < 3; layer++) {
    c.fillStyle = ['#6fcf6a', '#4fb85a', '#34a050'][layer]!
    c.beginPath()
    c.moveTo(0, h)
    for (let x = 0; x <= w; x += 6) c.lineTo(x, h * (0.56 + layer * 0.1) - (wave((x + t * (20 + layer * 30)) * 0.02, layer) * 0.5 + 0.5) * h * 0.14)
    c.lineTo(w, h)
    c.fill()
  }
  const palette = [accent, '#ffd23f', '#ff7a59', '#f4f4f4']
  for (let i = 0; i < (d < 1 ? 3 : 7); i++) {
    const x = ((((i * 0.17 * w - t * 60) % (w + 40)) + w + 40) % (w + 40)) - 20
    const bw = w * 0.07
    c.fillStyle = palette[i % 4]!
    c.fillRect(x, h * 0.74 - bw * 0.8, bw, bw * 0.8)
    c.fillStyle = '#3b2c24'
    c.beginPath()
    c.moveTo(x - 3, h * 0.74 - bw * 0.8)
    c.lineTo(x + bw / 2, h * 0.74 - bw * 1.4)
    c.lineTo(x + bw + 3, h * 0.74 - bw * 0.8)
    c.fill()
    if (d >= 2) {
      c.fillStyle = 'rgba(0,0,0,.18)'
      c.fillRect(x + bw, h * 0.74 - 3, bw * 0.7, 3)
    }
  }
  const gx = w * 0.5 + Math.sin(t * 1.3) * w * 0.06
  const gy = h * 0.3 + Math.sin(t * 2.1) * 4
  c.fillStyle = accent
  c.beginPath()
  c.ellipse(gx, gy, w * 0.09, h * 0.05, 0, Math.PI, TAU)
  c.fill()
  c.strokeStyle = '#fff'
  c.lineWidth = 1
  c.beginPath()
  c.moveTo(gx - w * 0.09, gy)
  c.lineTo(gx, gy + h * 0.14)
  c.lineTo(gx + w * 0.09, gy)
  c.stroke()
  c.fillStyle = '#222'
  c.fillRect(gx - 3, gy + h * 0.14, 6, 9)
  if (d >= 1) {
    c.fillStyle = 'rgba(130,60,220,.35)'
    c.fillRect(w - ((t * 4) % 30) - w * 0.1, 0, w * 0.1 + 30, h)
  }
}

function arena(c: CanvasRenderingContext2D, w: number, h: number, t: number, d: Detail, accent: string) {
  c.fillStyle = '#16181d'
  c.fillRect(0, 0, w, h)
  const vx = w / 2
  const vy = h * 0.46
  const wall = (x0: number, x1: number, color: string) => {
    c.fillStyle = color
    c.beginPath()
    c.moveTo(x0, 0)
    c.lineTo(x1, vy - h * 0.12)
    c.lineTo(x1, vy + h * 0.12)
    c.lineTo(x0, h)
    c.fill()
  }
  wall(0, vx - w * 0.14, '#3a3f4a')
  c.save()
  c.translate(w, 0)
  c.scale(-1, 1)
  wall(0, vx - w * 0.14, '#32363f')
  c.restore()
  c.fillStyle = '#4c4b52'
  c.fillRect(vx - w * 0.14, vy - h * 0.12, w * 0.28, h * 0.24)
  c.strokeStyle = 'rgba(255,255,255,.08)'
  for (let i = 0; i < 10; i++) {
    const p = (i / 10 + t * 0.5) % 1
    const y = mix(vy + h * 0.12, h, p * p)
    c.beginPath()
    c.moveTo(0, y)
    c.lineTo(w, y)
    c.stroke()
  }
  if (d >= 1) glow(c, vx, vy, h * 0.4, accent, 0.45)
  if (Math.sin(t * 1.6) > 0.2) {
    const ex = vx + Math.sin(t * 3) * w * 0.03
    c.fillStyle = '#0b0c10'
    c.fillRect(ex - w * 0.015, vy - h * 0.06, w * 0.03, h * 0.12)
    c.beginPath()
    c.arc(ex, vy - h * 0.075, w * 0.012, 0, TAU)
    c.fill()
  }
  if ((t * 3) % 1 < 0.08) {
    glow(c, vx + w * 0.16, h * 0.9, h * 0.3, '#ffd27a', 0.9)
    c.strokeStyle = d >= 2 ? '#ffe9a8' : '#ffffff'
    c.lineWidth = 1.5
    c.beginPath()
    c.moveTo(vx + w * 0.14, h * 0.88)
    c.lineTo(vx, vy)
    c.stroke()
  }
  c.fillStyle = '#20232a'
  c.fillRect(vx + w * 0.08, h * 0.78 + Math.sin(t * 7) * (d ? 1 : 0), w * 0.2, h * 0.3)
  c.fillStyle = '#5b606b'
  c.fillRect(vx + w * 0.08, h * 0.78, w * 0.2, 3)
  c.strokeStyle = '#7dffb2'
  c.lineWidth = 1.2
  c.beginPath()
  c.moveTo(vx - 8, vy)
  c.lineTo(vx - 3, vy)
  c.moveTo(vx + 3, vy)
  c.lineTo(vx + 8, vy)
  c.moveTo(vx, vy - 8)
  c.lineTo(vx, vy - 3)
  c.moveTo(vx, vy + 3)
  c.lineTo(vx, vy + 8)
  c.stroke()
}

function neon(c: CanvasRenderingContext2D, w: number, h: number, t: number, d: Detail, accent: string) {
  sky(c, w, h, '#0a0620', '#341450', 0.75)
  const cols = ['#ff2d95', '#18e0ff', '#ffe14a', accent]
  for (let layer = 0; layer < 3; layer++) {
    const speed = 6 + layer * 12
    let x = -((t * speed) % 120)
    let i = 0
    while (x < w) {
      const bw = 40 + hash(i + layer * 31) * 50 + layer * 20
      const bh = h * (0.25 + hash(i * 5 + layer) * 0.4) * (1 - layer * 0.12)
      c.fillStyle = ['#150b2a', '#1b0f35', '#241344'][layer]!
      c.fillRect(x, h * 0.82 - bh, bw, bh + h)
      if (d >= 1 && hash(i * 9 + layer) > 0.35) {
        c.fillStyle = cols[(i + layer) % 4]!
        c.fillRect(x + bw * 0.2, h * 0.82 - bh + 8 + hash(i) * bh * 0.4, bw * 0.6, 3)
        if (d >= 2) glow(c, x + bw / 2, h * 0.82 - bh + 14, bw * 0.9, cols[(i + layer) % 4]!, 0.5)
      }
      x += bw + 6
      i++
    }
  }
  c.fillStyle = '#10091f'
  c.fillRect(0, h * 0.82, w, h * 0.18)
  for (let i = 0; i < (d < 1 ? 2 : 5); i++) {
    const x = ((i * 0.27 * w + t * w * (0.3 + i * 0.1)) % (w + 80)) - 40
    c.fillStyle = i % 2 ? '#ff4050' : '#fff2c8'
    c.fillRect(x, h * (0.86 + i * 0.02), w * 0.07, 2)
    if (d >= 2) {
      c.globalAlpha = 0.25
      c.fillRect(x, h * (0.9 + i * 0.012), w * 0.07, 2)
      c.globalAlpha = 1
    }
  }
  c.strokeStyle = 'rgba(190,220,255,.35)'
  c.lineWidth = 1
  const drops = [20, 60, 120, 200][d]!
  for (let i = 0; i < drops; i++) {
    const x = (hash(i) * w + t * 40) % w
    const y = (hash(i + 99) * h + t * h * 1.6) % h
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x - 2, y + 7)
    c.stroke()
  }
}

function ruins(c: CanvasRenderingContext2D, w: number, h: number, t: number, d: Detail, accent: string) {
  sky(c, w, h, '#18150f', '#5a4a2a', 0.8)
  glow(c, w * 0.7, h * 0.4, h * 0.7, accent, d >= 2 ? 0.75 : 0.5)
  c.strokeStyle = '#2a1f10'
  c.lineWidth = Math.max(3, w * 0.012)
  c.beginPath()
  c.moveTo(w * 0.7, h * 0.85)
  c.lineTo(w * 0.7, h * 0.4)
  c.stroke()
  c.fillStyle = accent
  c.globalAlpha = 0.85
  c.beginPath()
  c.ellipse(w * 0.7, h * 0.34, w * 0.18, h * 0.2, 0, 0, TAU)
  c.fill()
  c.globalAlpha = 1
  for (let layer = 0; layer < 2; layer++) {
    c.fillStyle = ['#2c261b', '#1b170f'][layer]!
    const shift = (t * (4 + layer * 8)) % 160
    for (let i = -1; i < 5; i++) {
      const x = i * 160 - shift + layer * 50
      c.fillRect(x, h * 0.45, 22, h)
      c.fillRect(x + 80, h * 0.45, 22, h)
      c.beginPath()
      c.arc(x + 51, h * 0.45, 40, Math.PI, TAU)
      c.fill()
    }
  }
  const x = w * 0.3
  c.fillStyle = '#0c0a07'
  c.fillRect(x - 5, h * 0.7 + Math.sin(t * 5) * (d ? 1 : 0), 10, h * 0.16)
  c.beginPath()
  c.arc(x, h * 0.68, 5, 0, TAU)
  c.fill()
  c.fillRect(x + 4, h * 0.6, 2, h * 0.2)
  c.fillStyle = accent
  for (let i = 0; i < [6, 14, 26, 44][d]!; i++) c.fillRect((hash(i) * w + Math.sin(t + i) * 8) % w, h - ((hash(i + 7) * h + t * 20) % h), 1.6, 1.6)
  if (d >= 1) {
    const fog = c.createLinearGradient(0, h * 0.7, 0, h)
    fog.addColorStop(0, 'rgba(160,150,130,0)')
    fog.addColorStop(1, 'rgba(160,150,130,.45)')
    c.fillStyle = fog
    c.fillRect(0, h * 0.7, w, h * 0.3)
  }
}

function western(c: CanvasRenderingContext2D, w: number, h: number, t: number, d: Detail) {
  sky(c, w, h, '#f6a85a', '#ffe0a0', 0.6)
  glow(c, w * 0.25, h * 0.52, h * 0.55, '#fff2c0', d >= 2 ? 0.95 : 0.6)
  ;['#a8683a', '#8a4e2c', '#5f3520'].forEach((tone, i) => {
    c.fillStyle = tone
    c.beginPath()
    c.moveTo(0, h)
    for (let x = 0; x <= w; x += 6) c.lineTo(x, h * (0.5 + i * 0.1) - (wave((x + t * (8 + i * 16)) * 0.012, i * 2) * 0.5 + 0.5) * h * (0.2 - i * 0.04))
    c.lineTo(w, h)
    c.fill()
  })
  const bob = Math.sin(t * 11) * (d ? 2.5 : 1)
  const x = w * 0.45
  const y = h * 0.78 + bob
  c.fillStyle = '#1a1008'
  c.fillRect(x, y - h * 0.08, w * 0.14, h * 0.07)
  c.fillRect(x + w * 0.12, y - h * 0.15, w * 0.04, h * 0.1)
  for (const [dx, sw] of [[0.01, 0.6], [0.11, -0.6]] as const) {
    c.save()
    c.translate(x + w * dx, y - h * 0.02)
    c.rotate(Math.sin(t * 11 + sw) * 0.45)
    c.fillRect(-1.5, 0, 3, h * 0.1)
    c.restore()
  }
  c.fillRect(x + w * 0.04, y - h * 0.17, w * 0.03, h * 0.09)
  c.beginPath()
  c.arc(x + w * 0.055, y - h * 0.19, w * 0.014, 0, TAU)
  c.fill()
  c.fillStyle = 'rgba(224,180,120,.5)'
  for (let i = 0; i < [3, 8, 14, 24][d]!; i++) {
    const k = (t * 1.5 + i * 0.13) % 1
    c.beginPath()
    c.arc(x - k * w * 0.22, y + h * 0.02 - k * 8, 2 + k * 6, 0, TAU)
    c.fill()
  }
}

function map(c: CanvasRenderingContext2D, w: number, h: number, t: number, d: Detail, accent: string) {
  c.fillStyle = '#1e2a22'
  c.fillRect(0, 0, w, h)
  if (d >= 1) {
    c.strokeStyle = 'rgba(255,255,255,.06)'
    for (let x = 0; x < w; x += w / 12) {
      c.beginPath()
      c.moveTo(x, 0)
      c.lineTo(x, h)
      c.stroke()
    }
  }
  for (let i = 0; i < 9; i++) {
    c.fillStyle = ['#2c3b2e', '#3a3f35', '#2a3440'][i % 3]!
    c.fillRect(hash(i) * w * 0.9, hash(i + 3) * h * 0.8, w * (0.06 + hash(i + 9) * 0.1), h * (0.06 + hash(i + 5) * 0.12))
  }
  const r = h * (0.46 - ((t * 0.02) % 0.2))
  c.strokeStyle = accent
  c.lineWidth = 2
  c.beginPath()
  c.arc(w * 0.5, h * 0.5, r, 0, TAU)
  c.stroke()
  c.fillStyle = 'rgba(70,120,255,.18)'
  c.beginPath()
  c.rect(0, 0, w, h)
  c.arc(w * 0.5, h * 0.5, r, 0, TAU, true)
  c.fill('evenodd')
  for (let i = 0; i < [8, 16, 28, 44][d]!; i++) {
    const a = hash(i) * TAU
    const rr = (h * 0.5 - ((t * 7 + i * 5) % (h * 0.5))) * (0.4 + hash(i + 2) * 0.6) + r * 0.1
    c.fillStyle = i === 0 ? '#ffffff' : '#ff6a4a'
    c.fillRect(w * 0.5 + Math.cos(a + t * 0.05) * rr, h * 0.5 + Math.sin(a + t * 0.05) * rr, 2.5, 2.5)
  }
}

const DRAW: Record<Scene, (c: CanvasRenderingContext2D, w: number, h: number, t: number, d: Detail, accent: string) => void> = {
  voxel: (c, w, h, t, d) => voxel(c, w, h, t, d),
  city,
  island,
  arena,
  neon,
  ruins,
  western: (c, w, h, t, d) => western(c, w, h, t, d),
  map,
}

const tone = (fps: number) => (fps >= 60 ? '#5dffa0' : fps >= 30 ? '#ffd85d' : '#ff6a5d')

/** Largeur de l'image envoyée à l'écran : fixe, pour que la texture 3D n'ait pas à changer de taille. */
const OUT_WIDTH = 1024

/** Un petit moteur qui produit une image au rythme exact du nombre d'images par seconde annoncé. */
export class GameSim {
  /** Image finale, celle qu'on montre. */
  readonly canvas: HTMLCanvasElement
  private out: CanvasRenderingContext2D
  /** Dessin interne : sa taille dit la résolution simulée, puis on l'agrandit sans lisser. */
  private work: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private settings: SimSettings | undefined
  private last = 0
  private clock = 0
  private gaps: number[] = []
  /** Change à chaque nouveau dessin : la texture 3D sait alors qu'elle doit se rafraîchir. */
  version = 0

  constructor() {
    this.canvas = document.createElement('canvas')
    this.work = document.createElement('canvas')
    this.out = this.canvas.getContext('2d')!
    this.ctx = this.work.getContext('2d')!
    this.resize(16 / 9)
  }

  /** Règle la forme de l'image sur celle de l'écran : 16/9, très large, etc. */
  resize(ratio: number) {
    const h = Math.round(OUT_WIDTH / ratio)
    if (this.canvas.width !== OUT_WIDTH || this.canvas.height !== h) {
      this.canvas.width = OUT_WIDTH
      this.canvas.height = h
    }
  }

  set(settings: SimSettings) {
    const s = this.settings
    if (!s || s.width !== settings.width || s.height !== settings.height) {
      this.work.width = settings.width
      this.work.height = settings.height
    }
    this.settings = settings
    this.last = 0
    this.gaps = []
  }

  /** À appeler à chaque image de l'écran. Renvoie vrai si un nouveau dessin est prêt. */
  tick(now: number): boolean {
    const s = this.settings
    if (!s) return false
    const step = 1000 / Math.max(1, s.fps)
    const gap = this.last ? now - this.last : step
    // On attend que l'image suivante soit « produite » : à 20 images par seconde, on dessine toutes les 50 ms.
    if (this.last && gap < step - 1) return false
    this.last = now
    this.clock += Math.min(gap, 250) / 1000
    this.gaps.push(Math.min(gap, 120))
    if (this.gaps.length > 90) this.gaps.shift()
    const c = this.ctx
    c.save()
    DRAW[s.scene](c, s.width, s.height, this.clock, s.detail, s.accent)
    c.restore()
    // Agrandissement net : on voit les gros points d'une basse résolution.
    this.out.imageSmoothingEnabled = false
    this.out.drawImage(this.work, 0, 0, this.canvas.width, this.canvas.height)
    this.hud(this.out, s)
    this.version++
    return true
  }

  private hud(c: CanvasRenderingContext2D, s: SimSettings) {
    const u = this.canvas.height / 270
    c.fillStyle = 'rgba(0,0,0,.55)'
    c.fillRect(6 * u, 6 * u, 76 * u, 32 * u)
    c.fillStyle = tone(s.fps)
    c.font = `700 ${14 * u}px sans-serif`
    c.textBaseline = 'top'
    c.fillText(`${s.fps} FPS`, 11 * u, 9 * u)
    // Temps entre deux images : une ligne plate veut dire fluide.
    c.strokeStyle = tone(s.fps)
    c.lineWidth = Math.max(1, u * 0.8)
    c.beginPath()
    const n = this.gaps.length
    this.gaps.forEach((g, i) => {
      const x = (11 + (i / Math.max(1, n - 1)) * 66) * u
      const y = (34 - Math.min(11, g / 4)) * u
      if (i === 0) c.moveTo(x, y)
      else c.lineTo(x, y)
    })
    c.stroke()
  }
}
