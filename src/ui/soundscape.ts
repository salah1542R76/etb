import { play, type SoundName } from '../state/sound'
import { useWorkspace } from '../state/workspace'

/** Donne un son à chaque geste, sans que chaque bouton ait à y penser. */
export function soundscape(): () => void {
  const click = (e: Event) => {
    const target = e.target as Element | null
    const own = target?.closest<HTMLElement>('[data-sound]')
    if (own) return play(own.dataset.sound as SoundName)
    if (target?.closest('button, a[href], summary')) play('tap')
  }
  const change = (e: Event) => {
    const input = e.target
    if (input instanceof HTMLInputElement && input.type === 'checkbox') play(input.checked ? 'on' : 'off')
    else if ((input instanceof HTMLInputElement && input.type === 'radio') || input instanceof HTMLSelectElement) play('select')
  }
  const slide = (e: Event) => {
    if (e.target instanceof HTMLInputElement && e.target.type === 'range') play('tick')
  }
  document.addEventListener('click', click, true)
  document.addEventListener('change', change, true)
  document.addEventListener('input', slide, true)
  const off = useWorkspace.subscribe((s, before) => {
    if (s.exploded !== before.exploded) play(s.exploded ? 'burst' : 'close')
    else if (s.focus !== before.focus) play(s.focus === null ? 'close' : 'open')
  })
  return () => {
    document.removeEventListener('click', click, true)
    document.removeEventListener('change', change, true)
    document.removeEventListener('input', slide, true)
    off()
  }
}
