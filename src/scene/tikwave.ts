import * as THREE from 'three'
import { lang, t } from '../i18n'

/** Adresse ouverte depuis la scène : la source dit d'où vient la visite. */
export const TIKWAVE_URL = 'https://tikwave.fr/?utm_source=etbpc-ecran'

const FONT = '"Schibsted Grotesk", "Instrument Sans", system-ui, sans-serif'
const cache = new Map<string, THREE.CanvasTexture>()

function draw(c: CanvasRenderingContext2D, w: number, h: number, night: boolean) {
  const u = h / 100
  const p = Math.round(h * 0.09)
  // Fond sombre de TikWave, un peu moins noir le jour pour ne pas trouer la pièce claire.
  c.fillStyle = night ? '#0d0c11' : '#1b1921'
  c.fillRect(0, 0, w, h)
  const glow = c.createRadialGradient(w * 0.82, h * 0.2, 0, w * 0.82, h * 0.2, h * 0.9)
  glow.addColorStop(0, 'rgba(240,166,200,0.22)')
  glow.addColorStop(1, 'rgba(240,166,200,0)')
  c.fillStyle = glow
  c.fillRect(0, 0, w, h)
  const warm = c.createLinearGradient(0, 0, w, 0)
  warm.addColorStop(0, '#f6c19a')
  warm.addColorStop(1, '#f0a6c8')
  c.textBaseline = 'middle'

  // Mention discrète, mais lisible : c'est une publicité.
  c.font = `600 ${3.6 * u}px ${FONT}`
  const tag = t('promo.tag')
  const tw = c.measureText(tag).width + 3.6 * u
  c.fillStyle = 'rgba(255,255,255,0.09)'
  c.beginPath()
  c.roundRect(p, p * 0.8, tw, 6.4 * u, 3.2 * u)
  c.fill()
  c.fillStyle = 'rgba(255,255,255,0.6)'
  c.fillText(tag, p + 1.8 * u, p * 0.8 + 3.3 * u)

  // Logo : carré blanc à barres, puis le nom.
  const logo = 14 * u
  const ly = h * 0.3
  c.fillStyle = '#fff'
  c.beginPath()
  c.roundRect(p, ly, logo, logo, 3.4 * u)
  c.fill()
  c.fillStyle = '#16141b'
  ;[0.45, 0.8, 0.6, 0.3].forEach((bar, i) => {
    const bh = logo * 0.62 * bar
    c.beginPath()
    c.roundRect(p + logo * (0.2 + i * 0.17), ly + logo / 2 - bh / 2, logo * 0.1, bh, logo * 0.05)
    c.fill()
  })
  c.fillStyle = '#fff'
  c.font = `800 ${15 * u}px ${FONT}`
  c.fillText('TikWave', p + logo + 4 * u, ly + logo / 2 + 0.6 * u)
  const nameEnd = p + logo + 4 * u + c.measureText('TikWave').width

  c.font = `600 ${7 * u}px ${FONT}`
  c.fillStyle = 'rgba(255,255,255,0.88)'
  const tagline = t('tikwave.tagline')
  c.fillText(tagline, p, h * 0.6)
  const textEnd = Math.max(nameEnd, p + c.measureText(tagline).width)

  // Bouton et adresse.
  c.font = `700 ${6 * u}px ${FONT}`
  const get = t('tikwave.get')
  const bw = c.measureText(get).width + 9 * u
  const by = h * 0.73
  c.fillStyle = warm
  c.beginPath()
  c.roundRect(p, by, bw, 12 * u, 6 * u)
  c.fill()
  c.fillStyle = '#1a1320'
  c.fillText(get, p + 4.5 * u, by + 6.3 * u)
  c.font = `600 ${5.4 * u}px ${FONT}`
  c.fillStyle = 'rgba(255,255,255,0.72)'
  c.fillText('tikwave.fr', p + bw + 4 * u, by + 6.3 * u)

  // Onde sonore dans la place qui reste à droite, comme sur l'accueil du site.
  const left = textEnd + 6 * u
  const right = w - p
  if (right - left < 20 * u) return
  const n = Math.max(8, Math.floor((right - left) / (3.4 * u)))
  const step = (right - left) / n
  for (let i = 0; i < n; i++) {
    const bh = h * (0.12 + 0.3 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.6)))
    c.fillStyle = i % 3 ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.45)'
    c.beginPath()
    c.roundRect(left + i * step, h * 0.47 - bh / 2, step * 0.5, bh, step * 0.25)
    c.fill()
  }
}

/** Encart TikWave pour l'écran du setup, dessiné une fois (et une seconde quand la police arrive). */
export function tikwaveAd(night: boolean, aspect: number): THREE.CanvasTexture {
  const key = `${lang()}:${night}:${aspect.toFixed(2)}`
  const found = cache.get(key)
  if (found) return found
  const canvas = document.createElement('canvas')
  canvas.width = 1280
  canvas.height = Math.round(1280 / aspect)
  const c = canvas.getContext('2d')!
  draw(c, canvas.width, canvas.height, night)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  if (document.fonts && document.fonts.status !== 'loaded')
    void document.fonts.ready.then(() => {
      draw(c, canvas.width, canvas.height, night)
      texture.needsUpdate = true
    })
  cache.set(key, texture)
  return texture
}
