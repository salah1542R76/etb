import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useT } from '../i18n/react'

/**
 * Liste qui se parcourt de gauche à droite : au doigt, avec les flèches, ou en la tirant à la souris.
 * Les flèches n'apparaissent que si tout ne tient pas.
 */
export function Rail({ className = '', label, children }: { className?: string; label?: string; children: ReactNode }) {
  const ref = useRef<HTMLUListElement>(null)
  const [edges, setEdges] = useState({ prev: false, next: false })
  const drag = useRef<{ x: number; from: number; moved: boolean }>(undefined)
  const t = useT()

  const measure = () => {
    const el = ref.current
    if (!el) return
    const prev = el.scrollLeft > 2
    const next = el.scrollLeft + el.clientWidth < el.scrollWidth - 2
    setEdges((e) => (e.prev === prev && e.next === next ? e : { prev, next }))
  }
  // Après chaque rendu (des cartes arrivent ou partent) et à chaque changement de taille (une carte s'ouvre).
  useEffect(() => {
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(ref.current!)
    return () => watch.disconnect()
  })

  const go = (way: 1 | -1) => {
    const el = ref.current!
    // Carte suivante ou précédente, pile sur un point d'aimantation : un pas quelconque, l'aimantation le ramenait au départ.
    const box = el.getBoundingClientRect().left - el.scrollLeft
    const lefts = [...el.children].map((c) => Math.round(c.getBoundingClientRect().left - box))
    const x = el.scrollLeft
    // Les dernières cartes ne peuvent pas venir à gauche : au-delà, c'est le bout de la liste.
    const max = el.scrollWidth - el.clientWidth
    const target = way > 0 ? Math.min(...lefts.filter((l) => l > x + 2 && l < max - 2), max) : Math.max(...lefts.filter((l) => l < x - 2), 0)
    el.scrollTo({ left: target, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }
  const drop = () => {
    delete ref.current!.dataset.drag
    // Le clic suit le lâcher : on l'oublie juste après lui.
    setTimeout(() => (drag.current = undefined), 0)
  }

  return (
    <div className="rail">
      <ul
        ref={ref}
        className={`rail__track ${className}`}
        aria-label={label}
        onScroll={measure}
        onPointerDown={(e) => {
          // Le doigt défile tout seul. Le clic continue jusqu'au document : les menus ouverts s'y referment.
          if (e.pointerType !== 'mouse' || e.button !== 0 || (e.target as Element).closest('input, select, textarea')) return
          drag.current = { x: e.clientX, from: e.currentTarget.scrollLeft, moved: false }
        }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d || !(e.buttons & 1)) return
          // Une rangée dans une rangée garde le glissé pour elle : celle du dessus ne bouge pas.
          e.stopPropagation()
          if (!d.moved && Math.abs(e.clientX - d.x) < 6) return
          if (!d.moved) {
            d.moved = true
            e.currentTarget.dataset.drag = ''
            e.currentTarget.setPointerCapture(e.pointerId)
          }
          e.currentTarget.scrollLeft = d.from - (e.clientX - d.x)
        }}
        onPointerUp={drop}
        onPointerCancel={drop}
        // Après avoir tiré la liste, la carte sous la souris n'est pas choisie.
        onClickCapture={(e) => {
          if (drag.current?.moved) {
            e.preventDefault()
            e.stopPropagation()
          }
        }}
      >
        {children}
      </ul>
      {(edges.prev || edges.next) && (
        <div className="rail__nav">
          {/* aria-disabled plutôt que disabled : au bout de la liste, le clavier garde le focus sur la flèche. */}
          <button type="button" aria-label={t('rail.prev')} aria-disabled={!edges.prev} onClick={() => edges.prev && go(-1)}>
            ‹
          </button>
          <button type="button" aria-label={t('rail.next')} aria-disabled={!edges.next} onClick={() => edges.next && go(1)}>
            ›
          </button>
        </div>
      )}
    </div>
  )
}
