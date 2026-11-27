import * as THREE from 'three'

const cache = new Map<string, THREE.Texture>()

function paint(key: string, w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void, color = true): THREE.Texture {
  const found = cache.get(key)
  if (found) return found
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!, w, h)
  const texture = new THREE.CanvasTexture(canvas)
  if (color) texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  cache.set(key, texture)
  return texture
}

/** Hasard reproductible : la même graine donne la même image. */
function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

export const woodTexture = (tone: 'clair' | 'miel') =>
  paint(`wood:${tone}`, 1024, 512, (c, w, h) => {
    const [a, b, d] = tone === 'clair' ? ['#e2d2b9', '#d3bd9d', '#b99f7c'] : ['#c79f6f', '#b98c5b', '#9c7247']
    c.fillStyle = a!
    c.fillRect(0, 0, w, h)
    const rnd = seeded(7)
    for (let i = 0; i < 240; i++) {
      const y = rnd() * h
      c.strokeStyle = i % 3 ? b! : d!
      c.globalAlpha = 0.07 + rnd() * 0.16
      c.lineWidth = 0.6 + rnd() * 2.4
      c.beginPath()
      c.moveTo(0, y)
      const amp = 3 + rnd() * 10
      const f = 1 + rnd() * 2
      for (let x = 0; x <= w; x += 32) c.lineTo(x, y + Math.sin((x / w) * Math.PI * f + i) * amp)
      c.stroke()
    }
    c.globalAlpha = 1
  })

/** Lames de parquet, très douces. */
export const floorTexture = () => {
  const t = paint('floor', 1024, 1024, (c, w, h) => {
    const rnd = seeded(21)
    const rows = 8
    for (let r = 0; r < rows; r++) {
      let x = -rnd() * 300
      while (x < w) {
        const len = 300 + rnd() * 260
        const l = 83 + rnd() * 4
        c.fillStyle = `hsl(38 22% ${l}%)`
        c.fillRect(x, (r * h) / rows, len, h / rows)
        c.strokeStyle = 'rgba(120,98,66,.16)'
        c.lineWidth = 2
        c.strokeRect(x, (r * h) / rows, len, h / rows)
        for (let i = 0; i < 12; i++) {
          c.strokeStyle = `rgba(140,112,74,${0.03 + rnd() * 0.05})`
          const y = (r * h) / rows + rnd() * (h / rows)
          c.beginPath()
          c.moveTo(x, y)
          c.lineTo(x + len, y + (rnd() - 0.5) * 8)
          c.stroke()
        }
        x += len
      }
    }
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(5, 5)
  return t
}

/** Lumière d'une fenêtre à quatre carreaux, bords flous. */
export const windowLight = () =>
  paint('window', 512, 512, (c, w, h) => {
    c.fillStyle = '#000'
    c.fillRect(0, 0, w, h)
    c.filter = 'blur(9px)'
    c.fillStyle = '#fff'
    for (const [x, y] of [[96, 66], [266, 66], [96, 262], [266, 262]] as const) c.fillRect(x, y, 150, 176)
    c.filter = 'none'
  })

/** Circuit imprimé : pistes, composants et sérigraphie. */
export const boardTexture = (white: boolean, compact: boolean) =>
  paint(`board:${white}:${compact}`, 1024, compact ? 1024 : 1280, (c, w, h) => {
    c.fillStyle = white ? '#e6e5e0' : '#1d2327'
    c.fillRect(0, 0, w, h)
    const rnd = seeded(compact ? 3 : 11)
    c.lineWidth = 2
    for (let i = 0; i < 190; i++) {
      c.strokeStyle = white ? `rgba(150,152,150,${0.12 + rnd() * 0.18})` : `rgba(140,158,165,${0.1 + rnd() * 0.18})`
      let x = rnd() * w
      let y = rnd() * h
      c.beginPath()
      c.moveTo(x, y)
      for (let s = 0; s < 4; s++) {
        const len = 30 + rnd() * 150
        const dir = Math.floor(rnd() * 8) * (Math.PI / 4)
        x += Math.cos(dir) * len
        y += Math.sin(dir) * len
        c.lineTo(x, y)
      }
      c.stroke()
    }
    for (let i = 0; i < 260; i++) {
      const x = rnd() * w
      const y = rnd() * h
      c.fillStyle = white ? (rnd() > 0.5 ? '#c4c3bd' : '#a7a7a2') : rnd() > 0.6 ? '#2d3236' : '#3b3f42'
      c.fillRect(x, y, 5 + rnd() * 10, 4 + rnd() * 6)
    }
    c.fillStyle = white ? 'rgba(120,122,120,.5)' : 'rgba(200,206,208,.28)'
    c.font = '500 20px "DM Mono", monospace'
    for (const [t, x, y] of [['DIMM_A2', 700, 470], ['M2_1', 420, 560], ['PCIEX16_1', 380, 690], ['CPU_FAN', 560, 60]] as const) c.fillText(t, x, y)
  })

/** Grille perforée. */
export const meshTexture = () => {
  const t = paint(
    'mesh',
    64,
    64,
    (c, w, h) => {
      c.fillStyle = '#fff'
      c.fillRect(0, 0, w, h)
      c.fillStyle = '#000'
      for (const [x, y] of [[16, 16], [48, 48]] as const) {
        c.beginPath()
        c.arc(x, y, 12, 0, Math.PI * 2)
        c.fill()
      }
    },
    false,
  )
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/**
 * Faisceau de radiateur vu de dessus : tubes plats (bandes claires) et, entre eux, ailettes en accordéon serrées.
 * Un motif = un tube et ses ailettes, à peu près 9 mm de large ; répété sur la largeur et la longueur.
 */
export const finTexture = () => {
  const t = paint('fins2', 32, 16, (c, w, h) => {
    c.fillStyle = '#3c3c3c'
    c.fillRect(0, 0, w, h)
    for (let y = 0; y < h; y += 4) {
      c.fillStyle = '#e8e8e8'
      c.fillRect(6, y, w - 6, 1)
      c.fillStyle = '#9a9a9a'
      c.fillRect(6, y + 1, w - 6, 1)
    }
    c.fillStyle = '#f4f4f4'
    c.fillRect(0, 0, 5, h)
    c.fillStyle = '#7a7a7a'
    c.fillRect(5, 0, 1, h)
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(13, 70)
  return t
}

/**
 * Opacité d'une vitre : un fond presque clair et deux bandes obliques un peu plus présentes, comme un reflet de fenêtre.
 * Lue en niveaux de gris (canal vert) par `alphaMap`, multipliée par l'opacité de la matière.
 */
export const sheenTexture = () =>
  paint(
    'sheen',
    256,
    256,
    (c, w, h) => {
      c.fillStyle = '#808080'
      c.fillRect(0, 0, w, h)
      const band = (x: number, width: number, peak: string) => {
        const g = c.createLinearGradient(x - width, 0, x + width, 0)
        g.addColorStop(0, 'rgba(255,255,255,0)')
        g.addColorStop(0.5, peak)
        g.addColorStop(1, 'rgba(255,255,255,0)')
        c.save()
        c.translate(w / 2, h / 2)
        c.rotate(-0.5)
        c.translate(-w / 2, -h / 2)
        c.fillStyle = g
        c.fillRect(x - width, -h, width * 2, h * 3)
        c.restore()
      }
      band(78, 34, 'rgba(255,255,255,.95)')
      band(132, 12, 'rgba(255,255,255,.7)')
    },
    false,
  )

/** Contacts dorés d'un peigne : une bande dorée par motif, un filet de circuit entre deux. */
export const contactTexture = () => {
  const t = paint('contacts', 16, 4, (c, w, h) => {
    c.fillStyle = '#e2c06a'
    c.fillRect(0, 0, w, h)
    c.fillStyle = '#1d2a24'
    c.fillRect(12, 0, 4, h)
  })
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/** Maille de tissu, en relief. */
export const weaveTexture = () => {
  const t = paint(
    'weave',
    128,
    128,
    (c, w, h) => {
      c.fillStyle = '#808080'
      c.fillRect(0, 0, w, h)
      for (let y = 0; y < h; y += 8)
        for (let x = 0; x < w; x += 8) {
          c.fillStyle = (x / 8 + y / 8) % 2 ? '#9a9a9a' : '#666'
          c.fillRect(x, y, 7, 7)
        }
    },
    false,
  )
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/** Étiquette : deux lignes de texte sur fond uni. */
export const labelTexture = (lines: string[], bg: string, fg: string, w = 512, h = 128, size = 42) =>
  paint(`label:${lines.join('|')}:${bg}:${fg}:${w}:${h}:${size}`, w, h, (c) => {
    c.fillStyle = bg
    c.fillRect(0, 0, w, h)
    c.fillStyle = fg
    c.textBaseline = 'middle'
    lines.forEach((line, i) => {
      c.font = `${i === 0 ? 700 : 500} ${i === 0 ? size : size * 0.55}px "Schibsted Grotesk", "Instrument Sans", sans-serif`
      c.fillText(line, 22, h / 2 + (i - (lines.length - 1) / 2) * size * 1.05, w - 44)
    })
  })

/** Texte seul, fond transparent. */
export const textTexture = (text: string, color: string, w = 512, h = 96, size = 60, align: CanvasTextAlign = 'left') =>
  paint(`text:${text}:${color}:${w}:${h}:${size}:${align}`, w, h, (c) => {
    c.fillStyle = color
    c.textBaseline = 'middle'
    c.textAlign = align
    c.font = `700 ${size}px "Schibsted Grotesk", sans-serif`
    c.fillText(text, align === 'center' ? w / 2 : 6, h / 2, w - 12)
  })

/**
 * Écran rond de pompe : jauge graduée et température du processeur, comme l'affichage par défaut des pompes à écran.
 * La valeur est un exemple fixe, pas une mesure.
 */
export const pumpScreen = () =>
  paint('pump2', 256, 256, (c) => {
    const g = c.createRadialGradient(128, 128, 20, 128, 128, 128)
    g.addColorStop(0, '#0d1f1a')
    g.addColorStop(1, '#040807')
    c.fillStyle = g
    c.fillRect(0, 0, 256, 256)
    // Graduations sur trois quarts de tour, puis l'arc rempli jusqu'à la valeur.
    for (let i = 0; i <= 30; i++) {
      const a = Math.PI * 0.75 + (i / 30) * Math.PI * 1.5
      c.strokeStyle = i % 5 ? 'rgba(143,240,194,.35)' : 'rgba(220,255,238,.8)'
      c.lineWidth = i % 5 ? 2 : 3
      c.beginPath()
      c.moveTo(128 + Math.cos(a) * 112, 128 + Math.sin(a) * 112)
      c.lineTo(128 + Math.cos(a) * (i % 5 ? 104 : 98), 128 + Math.sin(a) * (i % 5 ? 104 : 98))
      c.stroke()
    }
    c.strokeStyle = '#8ff0c2'
    c.lineWidth = 10
    c.lineCap = 'round'
    c.beginPath()
    c.arc(128, 128, 88, Math.PI * 0.75, Math.PI * 1.75)
    c.stroke()
    c.fillStyle = '#f2fff8'
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = '700 70px "Schibsted Grotesk", sans-serif'
    c.fillText('42°', 132, 126)
    c.fillStyle = 'rgba(200,240,222,.75)'
    c.font = '600 22px "Schibsted Grotesk", sans-serif'
    c.fillText('CPU', 128, 178)
  })

// --- La pièce ---

/** Vue par la fenêtre : toits, collines et ciel. Peinte une fois, projetée au loin. */
export const skyline = (night: boolean) =>
  paint(`skyline:${night}`, 2048, 1024, (c, w, h) => {
    const rnd = seeded(91)
    const sky = c.createLinearGradient(0, 0, 0, h * 0.78)
    if (night) {
      sky.addColorStop(0, '#071027')
      sky.addColorStop(0.55, '#15264b')
      sky.addColorStop(1, '#3c4a70')
    } else {
      sky.addColorStop(0, '#7db4de')
      sky.addColorStop(0.6, '#c2dfee')
      sky.addColorStop(1, '#fbeed6')
    }
    c.fillStyle = sky
    c.fillRect(0, 0, w, h)
    const gx = w * (night ? 0.36 : 0.22)
    const gy = h * (night ? 0.22 : 0.42)
    const orb = c.createRadialGradient(gx, gy, 2, gx, gy, night ? 150 : 420)
    orb.addColorStop(0, night ? 'rgba(236,242,255,.5)' : 'rgba(255,250,228,1)')
    orb.addColorStop(0.2, night ? 'rgba(190,206,255,.16)' : 'rgba(255,240,198,.6)')
    orb.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = orb
    c.fillRect(0, 0, w, h)
    if (night) {
      for (let i = 0; i < 260; i++) {
        c.fillStyle = `rgba(255,255,255,${0.15 + rnd() * 0.7})`
        c.fillRect(rnd() * w, rnd() * h * 0.55, 1 + rnd() * 1.6, 1 + rnd() * 1.6)
      }
      c.fillStyle = '#f4f1e2'
      c.beginPath()
      c.arc(gx, gy, 30, 0, 7)
      c.fill()
      c.fillStyle = 'rgba(190,190,180,.5)'
      for (const [x, y, r] of [[-9, -6, 6], [10, 5, 8], [-4, 12, 5]] as const) {
        c.beginPath()
        c.arc(gx + x, gy + y, r, 0, 7)
        c.fill()
      }
    }
    // Collines, de la plus pâle à la plus proche.
    const hills = night ? ['#28365a', '#1f2c4c'] : ['#b3cfd4', '#93b9b0']
    hills.forEach((tone, i) => {
      c.fillStyle = tone
      c.beginPath()
      c.moveTo(0, h)
      for (let x = 0; x <= w; x += 12) c.lineTo(x, h * (0.56 + i * 0.06) + Math.sin((x / w) * (5 + i * 3) + i * 2) * 34 + Math.sin((x / w) * 17 + i) * 8)
      c.lineTo(w, h)
      c.fill()
    })
    // Trois rangs d'immeubles.
    const ranks = night ? ['#1d2846', '#151d36', '#0d1426'] : ['#c9c3bd', '#d8c3ab', '#c99f7f']
    ranks.forEach((tone, r) => {
      let x = -20
      while (x < w) {
        const bw = 50 + rnd() * (60 + r * 46)
        const top = h * (0.62 + r * 0.095) - rnd() * h * (0.13 - r * 0.02)
        c.fillStyle = tone
        c.globalAlpha = 1
        c.fillRect(x, top, bw, h)
        c.globalAlpha = night ? 0.25 : 0.14
        c.fillStyle = night ? '#000' : '#5b4334'
        c.fillRect(x + bw * 0.72, top, bw * 0.28, h)
        if (r > 0 && rnd() > 0.4) {
          c.globalAlpha = 1
          c.fillStyle = night ? '#1a2036' : '#8d5a45'
          c.beginPath()
          c.moveTo(x - 4, top + 1)
          c.lineTo(x + bw / 2, top - 26 - rnd() * 16)
          c.lineTo(x + bw + 4, top + 1)
          c.fill()
        }
        c.globalAlpha = 1
        const step = 17 + r * 5
        for (let wy = top + 14; wy < h; wy += step * 1.3)
          for (let wx = x + 9; wx < x + bw - 10; wx += step) {
            const lit = rnd() > 0.62
            c.fillStyle = night ? (lit ? ['#ffd58c', '#ffe9c2', '#ffc46b', '#bfe0ff'][Math.floor(rnd() * 4)]! : 'rgba(0,0,0,.3)') : lit ? 'rgba(255,255,255,.65)' : 'rgba(74,92,108,.5)'
            c.fillRect(wx, wy, 6 + r * 2, 8 + r * 3)
          }
        x += bw + rnd() * 16
      }
    })
    // Cimes d'arbres au premier plan.
    for (let i = 0; i < 260; i++) {
      const x = rnd() * w
      const y = h * (0.95 + rnd() * 0.06)
      c.fillStyle = night ? `rgba(8,${18 + rnd() * 12},26,1)` : `hsl(${95 + rnd() * 40} ${26 + rnd() * 16}% ${30 + rnd() * 18}%)`
      c.beginPath()
      c.arc(x, y, 18 + rnd() * 34, 0, 7)
      c.fill()
    }
  })

/** Nuages, seuls, pour dériver devant le ciel. */
export const cloudTexture = () => {
  const t = paint('clouds', 1024, 256, (c, w, h) => {
    const rnd = seeded(5)
    c.filter = 'blur(10px)'
    for (let i = 0; i < 9; i++) {
      const x = rnd() * w
      const y = h * (0.25 + rnd() * 0.5)
      for (let p = 0; p < 9; p++) {
        c.fillStyle = `rgba(255,255,255,${0.2 + rnd() * 0.3})`
        const px = x + (rnd() - 0.5) * 150
        for (const dx of [-w, 0, w]) {
          c.beginPath()
          c.ellipse(px + dx, y + (rnd() - 0.5) * 26, 26 + rnd() * 44, 12 + rnd() * 16, 0, 0, 7)
          c.fill()
        }
      }
    }
    c.filter = 'none'
  })
  t.wrapS = THREE.RepeatWrapping
  return t
}

/** Enduit très légèrement irrégulier : sans lui, un mur a l'air en plastique. */
export const plasterTexture = () => {
  const t = paint(
    'plaster',
    256,
    256,
    (c, w, h) => {
      const rnd = seeded(33)
      c.fillStyle = '#808080'
      c.fillRect(0, 0, w, h)
      for (let i = 0; i < 5200; i++) {
        const l = 108 + rnd() * 40
        c.fillStyle = `rgba(${l},${l},${l},.5)`
        c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 3, 1 + rnd() * 3)
      }
    },
    false,
  )
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(9, 5)
  return t
}

/** Tapis : grands arcs doux, franges claires. Presque blanc : la matière lui donne sa teinte. */
export const rugTexture = () =>
  paint('rug', 1024, 768, (c, w, h) => {
    c.fillStyle = '#f4efe6'
    c.fillRect(0, 0, w, h)
    const arcs: [number, number, number, string][] = [
      [w * 0.2, h, 400, '#d8c6ab'],
      [w * 0.2, h, 300, '#f4efe6'],
      [w * 0.2, h, 210, '#c9b091'],
      [w * 0.82, 0, 380, '#dccdb6'],
      [w * 0.82, 0, 290, '#f4efe6'],
      [w * 0.82, 0, 190, '#bfa98c'],
    ]
    for (const [x, y, r, tone] of arcs) {
      c.fillStyle = tone
      c.beginPath()
      c.arc(x, y, r, 0, 7)
      c.fill()
    }
    const rnd = seeded(8)
    for (let i = 0; i < 22000; i++) {
      c.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '96,74,48'},${0.05 + rnd() * 0.09})`
      c.fillRect(rnd() * w, rnd() * h, 2, 5)
    }
    c.strokeStyle = 'rgba(120,96,66,.3)'
    c.lineWidth = 6
    c.strokeRect(22, 22, w - 44, h - 44)
  })

/** Affiches dessinées ici : aucune image empruntée. */
export const posterTexture = (which: number) =>
  paint(`poster:${which}`, 512, 680, (c, w, h) => {
    const sheets = [
      ['#f1e6d2', '#d96f4d', '#2d5f57', '#e8b15c'],
      ['#1f2a44', '#f0c987', '#c65b4e', '#f7f0df'],
      ['#e7ede6', '#3f7d63', '#20453a', '#f4a98a'],
      ['#f4ede2', '#22324d', '#7aa6b8', '#e0744f'],
      ['#2b2f36', '#8ce0c0', '#f2f2ec', '#5a7dff'],
    ]
    const [paper, a, b, d] = sheets[which % sheets.length]! as [string, string, string, string]
    c.fillStyle = paper
    c.fillRect(0, 0, w, h)
    const disc = (x: number, y: number, r: number, tone: string) => {
      c.fillStyle = tone
      c.beginPath()
      c.arc(x, y, r, 0, 7)
      c.fill()
    }
    if (which % 5 === 0) {
      disc(w * 0.62, h * 0.32, 110, d)
      for (let i = 0; i < 3; i++) {
        c.fillStyle = [a, b, '#173c37'][i]!
        c.beginPath()
        c.moveTo(0, h)
        for (let x = 0; x <= w; x += 8) c.lineTo(x, h * (0.5 + i * 0.13) + Math.sin(x / (70 + i * 20) + i * 2) * 46)
        c.lineTo(w, h)
        c.fill()
      }
    } else if (which % 5 === 1) {
      disc(w / 2, h * 0.42, 165, a)
      c.strokeStyle = d
      c.lineWidth = 9
      c.beginPath()
      c.ellipse(w / 2, h * 0.42, 236, 62, -0.32, 0, 7)
      c.stroke()
      disc(w * 0.24, h * 0.17, 20, b)
      disc(w * 0.8, h * 0.72, 34, b)
      for (let i = 0; i < 40; i++) disc((i * 137) % w, (i * 211) % h, 2, d)
    } else if (which % 5 === 2) {
      for (let i = 0; i < 9; i++) {
        c.save()
        c.translate(w / 2, h * 0.8)
        c.rotate(-1.1 + i * 0.275)
        c.fillStyle = i % 2 ? a : b
        c.beginPath()
        c.moveTo(0, 0)
        c.quadraticCurveTo(58, -190, 0, -410 + Math.abs(i - 4) * 34)
        c.quadraticCurveTo(-58, -190, 0, 0)
        c.fill()
        c.restore()
      }
      c.fillStyle = d
      c.fillRect(w / 2 - 92, h * 0.76, 184, 118)
    } else if (which % 5 === 3) {
      for (let y = 0; y < 4; y++)
        for (let x = 0; x < 3; x++) {
          c.fillStyle = [a, b, d][(x + y) % 3]!
          const s = 132
          const px = 58 + x * s
          const py = 74 + y * s
          c.beginPath()
          if ((x * 2 + y) % 3 === 0) c.arc(px + s / 2, py + s / 2, s * 0.42, 0, 7)
          else if ((x + y) % 2) c.rect(px + 8, py + 8, s - 16, s - 16)
          else {
            c.arc(px + 8, py + 8, s - 16, 0, Math.PI / 2)
            c.lineTo(px + 8, py + 8)
          }
          c.fill()
        }
    } else {
      c.strokeStyle = a
      c.lineWidth = 3
      for (let i = 0; i < 26; i++) {
        c.beginPath()
        for (let x = 40; x <= w - 40; x += 6) {
          const u = (x - w / 2) / 150
          const y = 130 + i * 18 - Math.exp(-u * u) * (40 + 34 * Math.sin(i * 1.7 + x / 26))
          if (x === 40) c.moveTo(x, y)
          else c.lineTo(x, y)
        }
        c.stroke()
      }
      disc(w * 0.76, h * 0.13, 26, d)
    }
  })

/** Cadran à douze traits. */
export const dialTexture = () =>
  paint('dial', 512, 512, (c) => {
    c.fillStyle = '#f7f4ec'
    c.fillRect(0, 0, 512, 512)
    c.translate(256, 256)
    for (let i = 0; i < 60; i++) {
      c.fillStyle = i % 5 ? 'rgba(60,60,58,.35)' : '#22262a'
      c.fillRect(i % 5 ? -2 : -5, -232, i % 5 ? 4 : 10, i % 5 ? 12 : 40)
      c.rotate(Math.PI / 30)
    }
  })

/** Disque vinyle : sillons et étiquette. */
export const vinylTexture = () =>
  paint('vinyl', 512, 512, (c) => {
    c.fillStyle = '#111214'
    c.fillRect(0, 0, 512, 512)
    c.translate(256, 256)
    for (let r = 96; r < 250; r += 3) {
      c.strokeStyle = `rgba(255,255,255,${0.03 + (r % 4) * 0.012})`
      c.beginPath()
      c.arc(0, 0, r, 0, 7)
      c.stroke()
    }
    c.fillStyle = '#e0744f'
    c.beginPath()
    c.arc(0, 0, 84, 0, 7)
    c.fill()
    c.fillStyle = '#f6efe0'
    c.fillRect(-60, -8, 120, 5)
    c.fillRect(-34, 10, 68, 5)
    c.beginPath()
    c.arc(0, 0, 7, 0, 7)
    c.fill()
  })

/** Rond flou : ombre au sol, halo, poussière. */
export const softDot = (tone: string) =>
  paint(`dot:${tone}`, 128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64)
    g.addColorStop(0, `rgba(${tone},1)`)
    g.addColorStop(0.45, `rgba(${tone},.55)`)
    g.addColorStop(1, `rgba(${tone},0)`)
    c.fillStyle = g
    c.fillRect(0, 0, 128, 128)
  })

/** Dégradé qui s'éteint : rayon de soleil, halo de ruban lumineux. */
export const fadeTexture = () =>
  paint('fade', 64, 256, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, 'rgba(255,255,255,1)')
    g.addColorStop(0.4, 'rgba(255,255,255,.35)')
    g.addColorStop(1, 'rgba(255,255,255,0)')
    c.fillStyle = g
    c.fillRect(0, 0, w, h)
    const side = c.createLinearGradient(0, 0, w, 0)
    side.addColorStop(0, 'rgba(0,0,0,1)')
    side.addColorStop(0.18, 'rgba(0,0,0,0)')
    side.addColorStop(0.82, 'rgba(0,0,0,0)')
    side.addColorStop(1, 'rgba(0,0,0,1)')
    c.globalCompositeOperation = 'destination-out'
    c.fillStyle = side
    c.fillRect(0, 0, w, h)
  })
