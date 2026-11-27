import type { Board, Cpu, Ram, Ssd } from '../core/model'
import { LITE, useBuilt } from './detail'
import type { TowerPlan, V3 } from './layout'
import { aluminium, brushed, chip, contacts, decal, diffuserMaterial, gold, printed, shell, shellDeep, shellSoft, solid, steel } from './materials'
import { box, cylinder, edgeSegments, frame, plane, roundedBox, strip, torus } from './shapes'
import { boardTexture, labelTexture, textTexture } from './textures'

/** Pas des emplacements mémoire, d'axe en axe. */
const DIMM = 0.098
/** Longueur d'un port PCI Express x16 (89 mm), centré sur les contacts de la carte graphique. */
const SLOT = 0.9

/** Hasard reproductible pour semer les petits composants : la même carte donne toujours le même dessin. */
const seeded = (seed: number) => {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296)
}

/**
 * Carte mère, dans son propre repère : x vers la vitre (négatif), y en haut, z vers l'avant du boîtier.
 * L'origine est le centre de la carte.
 */
export function MainBoard({ board, plan }: { board: Board; plan: TowerPlan }) {
  const { h, w, top, back, y, z } = plan.board
  const white = board.look === 'blanc'
  const Y = (world: number) => world - y
  const Z = (world: number) => world - z
  const compact = board.size === 'mATX'
  const face = -0.03
  const [, cpuY, cpuZ] = plan.cpu
  /** Emplacements mémoire alignés sur les barrettes (repère de la tour). */
  const dimm = (i: number) => back + 2.06 + (i - 1.5) * DIMM
  /** Point posé sur la carte : `out` = hauteur au-dessus de la face. */
  const on = (out: number, wy: number, wz: number): V3 => [face - out, Y(wy), Z(wz)]
  const flat = compact ? 2.08 : 2.35

  const detail = useBuilt(
    (kit) => {
      // Support du processeur : cadre de maintien en acier, levier sur le côté, charnières.
      // Le corps arrive juste sous le substrat du processeur ; le cadre le dépasse à peine.
      kit.add(frame(0.62, 0.62, 0.07, 0.03, 0.03), brushed, on(0.065, cpuY, cpuZ), [0, -Math.PI / 2, 0])
      kit.add(box(0.075, 0.56, 0.56), shellDeep(white), on(0.0375, cpuY, cpuZ))
      // Champ de contacts doré, visible quand le processeur est sorti.
      kit.add(box(0.004, 0.4, 0.4), gold, on(0.076, cpuY, cpuZ))
      kit.add(cylinder(0.014, 0.014, 0.66, 10), steel(false), on(0.06, cpuY, cpuZ + 0.36))
      kit.add(box(0.03, 0.025, 0.09), steel(false), on(0.06, cpuY + 0.33, cpuZ + 0.32))
      for (const s of [-1, 1]) kit.add(box(0.05, 0.08, 0.06), brushed, on(0.035, cpuY + s * 0.22, cpuZ - 0.34))

      // Emplacements mémoire : rainure sombre, loquet au bout côté carte graphique.
      for (let i = 0; i < 4; i++) {
        kit.add(box(0.012, 1.3, 0.016), chip, on(0.091, top - 0.86, dimm(i)))
        kit.add(box(0.13, 0.07, 0.06), i % 2 ? shellSoft(white) : shellDeep(white), on(0.06, top - 1.605, dimm(i)))
      }

      // Port principal blindé de métal, avec son loquet ; second port sans blindage.
      const slotZ = back + 0.75
      // Pas plus haut que le port : la plaque arrière de la carte graphique passe juste au-dessus.
      if (board.tier >= 2) kit.add(roundedBox(0.102, 0.125, SLOT + 0.04, 0.012, 1), brushed, on(0.051, top - 1.8, slotZ))
      kit.add(box(0.012, 0.012, SLOT - 0.06), chip, on(0.107, top - 1.8, slotZ))
      kit.add(box(0.1, 0.09, 0.08), shellDeep(white), on(0.05, top - 1.8, slotZ + SLOT / 2 + 0.05))
      if (!compact) kit.add(box(0.012, 0.012, SLOT - 0.06), chip, on(0.102, top - 2.6, slotZ))

      // Couvercle des prises arrière : lignes en biais et ouïes.
      for (let i = 0; i < 4; i++) kit.add(box(0.012, 0.02, 0.26), shellDeep(white), on(0.462, top - 0.5 - i * 0.07, back + 0.15), [0.5, 0, 0])
      if (board.rgb) kit.add(box(0.02, 0.6, 0.03), diffuserMaterial, on(0.47, top - 1.3, back + 0.27))
      // Radiateur du chipset et du second SSD : rainures et vis.
      for (const dy of [-0.2, -0.12, 0.12, 0.2]) kit.add(box(0.012, 0.016, 0.5), shellDeep(white), on(0.085, top - flat + dy, back + 1.95))
      for (const dz of [-0.5, 0.5]) if (!compact) kit.add(cylinder(0.022, 0.022, 0.012, 10), brushed, on(0.096, top - 2.3, back + 0.9 + dz), [0, 0, Math.PI / 2])

      // Prise 24 broches : loquet et alvéoles vers l'avant ; prise 4 broches de plus pour le processeur en haut de gamme.
      const atx24 = back + w - 0.09
      kit.add(box(0.03, 0.08, 0.05), chip, on(0.155, top - 1.15, atx24 + 0.02))
      if (!LITE) for (let r = 0; r < 2; r++) for (let c = 0; c < 12; c++) kit.add(box(0.026, 0.026, 0.004), gold, on(0.035 + r * 0.05, top - 1.15 - 0.24 + c * 0.0436, atx24 + 0.051))
      if (board.tier >= 3) kit.add(roundedBox(0.1, 0.1, 0.12, 0.015, 1), chip, on(0.05, top - 0.09, back + 2.13))

      // Vis de fixation de la carte, aux emplacements du format ATX (environ) : têtes chromées.
      const holes: [number, number][] = [
        [top - 0.1, back + 0.2],
        [top - 0.1, back + 1.57],
        [top - 0.1, back + w - 0.2],
        [cpuY - 0.7, back + 0.2],
        [cpuY - 0.7, back + 1.57],
        [cpuY - 0.7, back + w - 0.2],
        ...(compact ? [] : ([[y - h / 2 + 0.1, back + 0.2], [y - h / 2 + 0.1, back + 1.57], [y - h / 2 + 0.1, back + w - 0.2]] as [number, number][])),
      ]
      for (const [hy, hz] of holes) {
        kit.add(cylinder(0.05, 0.05, 0.006, 16), brushed, on(0.003, hy, hz), [0, 0, Math.PI / 2])
        kit.add(cylinder(0.032, 0.032, 0.02, 12), aluminium, on(0.012, hy, hz), [0, 0, Math.PI / 2])
      }

      if (LITE) return
      // Broches du bas : façade, USB, ventilateurs. Et quelques diodes de diagnostic près de la mémoire.
      const bottom = y - h / 2 + 0.06
      for (let c = 0; c < 5; c++) for (let r = 0; r < 2; r++) kit.add(box(0.05, 0.008, 0.008), gold, on(0.025, bottom + r * 0.025, back + 1.85 + c * 0.025))
      for (const [fy, fz] of [[top - 0.05, back + 1.3], [cpuY + 0.42, back + 1.45], [bottom + 0.01, back + 1.55]] as const) kit.add(box(0.06, 0.04, 0.1), shellSoft(white), on(0.03, fy, fz))
      for (let i = 0; i < 4; i++) kit.add(box(0.015, 0.025, 0.035), diffuserMaterial, on(0.008, top - 1.7, back + 2.32 - i * 0.05))
      // Condensateurs audio et petits composants semés autour du support et de l'alimentation.
      for (let i = 0; i < 4; i++) kit.add(cylinder(0.03, 0.03, 0.07, 12), gold, on(0.035, bottom + 0.18 + (i % 2) * 0.08, back + 0.15 + Math.floor(i / 2) * 0.08), [0, 0, Math.PI / 2])
      const rnd = seeded(board.id.length * 31 + board.tier)
      const zones: [number, number, number, number][] = [
        [cpuY - 0.42, cpuY + 0.42, cpuZ - 0.46, cpuZ - 0.36],
        [cpuY - 0.5, cpuY - 0.36, cpuZ - 0.3, cpuZ + 0.3],
        [cpuY - 0.42, cpuY + 0.42, cpuZ + 0.4, cpuZ + 0.6],
        [top - flat - 0.5, top - flat - 0.3, back + 1.5, back + 2.3],
      ]
      for (const [y0, y1, z0, z1] of zones)
        for (let i = 0; i < 18; i++) {
          const big = rnd() > 0.8
          kit.add(box(0.008, big ? 0.03 : 0.018, big ? 0.05 : 0.026), rnd() > 0.5 ? chip : steel(false), on(0.004, y0 + (y1 - y0) * rnd(), z0 + (z1 - z0) * rnd()), [rnd() > 0.5 ? Math.PI / 2 : 0, 0, 0])
        }
    },
    // Valeurs simples seulement : un nouveau `plan` à chaque changement du bureau ne doit pas reconstruire hors du regroupement.
    [board.id, white, top, back, w, h, y, z, cpuY, cpuZ],
  )

  return (
    <group>
      <mesh geometry={roundedBox(0.05, h, w, 0.02)} material={shellDeep(white)} castShadow receiveShadow />
      <mesh geometry={plane(w - 0.02, h - 0.02)} rotation={[0, -Math.PI / 2, 0]} position={[face, 0, 0]} material={printed(boardTexture(white, compact), `board:${white}:${compact}`, 0.55)} receiveShadow />

      {/* Radiateurs d'alimentation du processeur */}
      <mesh geometry={roundedBox(0.34, 1.2, 0.32, 0.05)} position={[face - 0.17, Y(cpuY), Z(back + 0.43)]} material={shell(white)} castShadow />
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} geometry={roundedBox(0.02, 1.02, 0.02, 0.005, 1)} position={[face - 0.345, Y(cpuY), Z(back + 0.32 + i * 0.055)]} material={shellDeep(white)} />
      ))}
      <mesh geometry={roundedBox(0.28, 0.26, 1.15, 0.05)} position={[face - 0.14, Y(top - 0.2), Z(back + 1.2)]} material={shell(white)} castShadow />
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} geometry={roundedBox(0.02, 0.02, 1.0, 0.005, 1)} position={[face - 0.29, Y(top - 0.2 + (i - 1.5) * 0.055), Z(back + 1.2)]} material={shellDeep(white)} />
      ))}
      {/* Bobines de l'étage d'alimentation, en L sous les radiateurs */}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <mesh key={`v${i}`} geometry={roundedBox(0.09, 0.12, 0.1, 0.015, 1)} position={[face - 0.045, Y(cpuY + (i - 2.5) * 0.15), Z(back + 0.65)]} material={chip} />
      ))}
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={`h${i}`} geometry={roundedBox(0.09, 0.12, 0.1, 0.015, 1)} position={[face - 0.045, Y(top - 0.42), Z(back + 0.85 + i * 0.15)]} material={chip} />
      ))}
      {/* Prise 8 broches du processeur, dans le coin haut */}
      <mesh geometry={roundedBox(0.1, 0.1, 0.22, 0.015, 1)} position={[face - 0.05, Y(top - 0.09), Z(back + 1.95)]} material={chip} />
      {board.rgb && <mesh geometry={roundedBox(0.02, 0.9, 0.04, 0.01)} position={[face - 0.35, Y(cpuY), Z(back + 0.6)]} material={diffuserMaterial} />}

      {/* Capot des connecteurs arrière */}
      <mesh geometry={roundedBox(0.46, 1.72, 0.3, 0.06)} position={[face - 0.23, Y(top - 0.98), Z(back + 0.15)]} material={shellSoft(white)} castShadow />
      {[0.2, 0.5, 0.82, 1.16, 1.5].map((dy, i) => (
        <mesh key={dy} geometry={roundedBox(0.28, 0.2, 0.06, 0.02)} position={[face - 0.24, Y(top - 0.2 - dy), Z(back - 0.01)]} material={i % 2 ? brushed : chip} />
      ))}

      {/* Emplacements mémoire, en face des barrettes */}
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} geometry={roundedBox(0.09, 1.42, 0.055, 0.015)} position={[face - 0.045, Y(top - 0.86), Z(dimm(i))]} material={i % 2 ? shellSoft(white) : shellDeep(white)} />
      ))}

      {/* Ports PCI Express, radiateur du chipset et des SSD */}
      <mesh geometry={roundedBox(0.1, 0.1, SLOT, 0.02)} position={[face - 0.05, Y(top - 1.8), Z(back + 0.75)]} material={board.tier >= 2 ? chip : steel(white)} />
      {!compact && <mesh geometry={roundedBox(0.1, 0.1, SLOT, 0.02)} position={[face - 0.05, Y(top - 2.6), Z(back + 0.75)]} material={shellDeep(white)} />}
      {/* Plats sous la carte graphique : son radiateur passe au-dessus sans les toucher */}
      <mesh geometry={roundedBox(0.08, 0.52, 0.62, 0.03)} position={[face - 0.04, Y(top - flat), Z(back + 1.95)]} material={shell(white)} castShadow />
      {!compact && <mesh geometry={roundedBox(0.09, 0.24, 1.1, 0.03)} position={[face - 0.045, Y(top - 2.3), Z(back + 0.9)]} material={shellSoft(white)} />}
      {!compact &&
        [-1, 0, 1].map((i) => (
          <mesh key={i} geometry={roundedBox(0.012, 0.02, 1.0, 0.004, 1)} position={[face - 0.093, Y(top - 2.3 + i * 0.065), Z(back + 0.9)]} material={shellDeep(white)} />
        ))}
      {/* Prise M.2 et sa vis : elles restent quand on sort le SSD */}
      <mesh geometry={roundedBox(0.06, 0.22, 0.08, 0.01, 1)} position={[face - 0.03, Y(top - 1.55), Z(back + 0.63)]} material={chip} />
      <mesh geometry={cylinder(0.03, 0.03, 0.025, 12)} rotation={[0, 0, Math.PI / 2]} position={[face - 0.0125, Y(top - 1.55), Z(back + 1.47)]} material={brushed} />
      <mesh
        geometry={plane(0.5, 0.16)}
        rotation={[0, -Math.PI / 2, 0]}
        position={[face - 0.085, Y(top - flat), Z(back + 1.95)]}
        material={decal(textTexture(board.socket, white ? '#7b7e7c' : '#b9bdbe', 256, 82, 54, 'center'), `sock:${board.socket}:${white}`)}
      />

      {/* Pile, condensateurs, prise d'alimentation */}
      <mesh geometry={cylinder(0.1, 0.1, 0.03, 32)} rotation={[0, 0, Math.PI / 2]} position={[face - 0.02, Y(top - 2.02), Z(back + 0.2)]} material={aluminium} />
      <mesh geometry={roundedBox(0.14, 0.54, 0.1, 0.02)} position={[face - 0.07, Y(top - 1.15), Z(back + w - 0.09)]} material={shellDeep(white)} />
      {[0, 1, 2, 3, 4, 5, 6].map((i) => (
        <mesh key={i} geometry={cylinder(0.035, 0.035, 0.1, 16)} rotation={[0, 0, Math.PI / 2]} position={[face - 0.05, Y(top - 0.42 - i * 0.12), Z(back + 1.6)]} material={brushed} />
      ))}
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} geometry={roundedBox(0.1, 0.1, 0.16, 0.02)} position={[face - 0.05, Y(y - h / 2 + 0.12), Z(back + 0.5 + i * 0.42)]} material={shellDeep(white)} />
      ))}
      <primitive object={detail} />
    </group>
  )
}

/** Processeur : la plaque métallique gravée, posée sur son support. */
export function Processor({ cpu }: { cpu: Cpu }) {
  const amd = cpu.vendor === 'amd'
  const name = cpu.name.replace('Ryzen ', 'RYZEN ').replace('Core ', 'CORE ')
  return (
    <group>
      <mesh geometry={roundedBox(0.035, 0.42, 0.42, 0.015)} material={solid('substrate', { color: '#2c5b45', roughness: 0.5 })} castShadow />
      <mesh geometry={roundedBox(0.04, amd ? 0.37 : 0.4, amd ? 0.37 : 0.3, 0.03)} position={[-0.03, 0, 0]} material={aluminium} castShadow />
      <mesh geometry={plane(0.34, 0.17)} rotation={[0, -Math.PI / 2, 0]} position={[-0.0525, 0.02, 0]} material={decal(textTexture(name, '#3a3f42', 640, 160, 74, 'center'), `cpu:${cpu.id}`)} />
      <mesh geometry={plane(0.2, 0.05)} rotation={[0, -Math.PI / 2, 0]} position={[-0.0525, -0.1, 0]} material={decal(textTexture(amd ? 'AMD' : 'INTEL', '#4a5053', 256, 64, 46, 'center'), `cpub:${cpu.vendor}`)} />
      {[-1, 1].map((s) => (
        <mesh key={s} geometry={roundedBox(0.01, 0.34, 0.02, 0.004)} position={[0.02, 0, s * 0.19]} material={gold} />
      ))}
    </group>
  )
}

/** Contacts d'une barrette : décalés du centre par le détrompeur, pas de 0,85 mm sur DDR5. */
const DIMM_PINS = edgeSegments([70, 74], 0.0085, 0.02)

/** Barrettes de mémoire, debout sur la carte. */
export function MemorySticks({ ram }: { ram: Ram }) {
  const white = ram.look === 'blanc'
  const slots = ram.sticks === 4 ? [-0.147, -0.049, 0.049, 0.147] : [-0.049, 0.147]
  const detail = useBuilt(
    (kit) => {
      const span = DIMM_PINS.at(-1)![0] + DIMM_PINS.at(-1)![1]
      for (const dz of slots) {
        // Contacts dorés, coupés par le détrompeur.
        for (const [at, len] of DIMM_PINS) kit.add(strip(0.03, 0.032, len, 0.0085), contacts(), [0.21, -span / 2 + at + len / 2, dz], [Math.PI / 2, 0, 0])
        // Dissipateurs : biseau sur le haut et nervures, de chaque côté.
        for (const s of [-1, 1]) {
          kit.add(box(0.012, 1.1, 0.006), shellDeep(white), [-0.12, 0, dz + s * 0.0325])
          // Côté circuit, sous l'étiquette, pour ne pas la couvrir.
          if (!LITE) for (let i = 0; i < 6; i++) kit.add(box(0.07, 0.012, 0.005), shellDeep(white), [0.085, -0.5 + i * 0.2, dz + s * 0.0325], [0, 0, 0.6])
        }
      }
    },
    [ram.id, ram.sticks, white],
  )
  return (
    <group>
      {slots.map((dz) => (
        <group key={dz} position={[0, 0, dz]}>
          {/* Circuit entre deux dissipateurs, qui dépasse en bas avec ses contacts */}
          <mesh geometry={roundedBox(0.34, 1.31, 0.014, 0.005, 1)} position={[0.025, 0, 0]} material={chip} />
          {[-1, 1].map((s) => (
            <mesh key={s} geometry={roundedBox(0.3, 1.33, 0.016, 0.008)} position={[-0.02, 0, s * 0.022]} material={shell(white)} castShadow />
          ))}
          <mesh geometry={roundedBox(0.16, 1.02, 0.07, 0.02)} position={[-0.04, 0, 0]} material={shellSoft(white)} />
          {/* Crête : deux épaulements aux bouts, la barre (lumineuse ou non) entre eux */}
          <mesh geometry={roundedBox(0.06, 0.98, 0.05, 0.02)} position={[-0.195, 0, 0]} material={ram.rgb ? diffuserMaterial : shellDeep(white)} />
          {[-1, 1].map((s) => (
            <mesh key={s} geometry={roundedBox(0.07, 0.17, 0.064, 0.02)} position={[-0.2, s * 0.575, 0]} material={shell(white)} />
          ))}
          <mesh
            geometry={plane(0.9, 0.14)}
            rotation={[0, 0, -Math.PI / 2]}
            position={[-0.04, 0, 0.0365]}
            material={decal(textTexture(`${ram.brand}  ${ram.type}`, white ? '#6d706e' : '#c5c9ca', 640, 100, 58, 'center'), `ram:${ram.id}`)}
          />
        </group>
      ))}
      <primitive object={detail} />
    </group>
  )
}

/**
 * Contacts d'un SSD M.2 à clé M : 75 positions au demi-millimètre, la clé ôte les positions 59 à 66.
 * Ramenés à la largeur de la carte (22 mm) pour garder les proportions.
 */
const M2_UNIT = 0.19 / 75
const M2_PINS = edgeSegments([58, 9], M2_UNIT, 8 * M2_UNIT)

/** SSD M.2 2280 (22 × 80 mm) : circuit, contrôleur, puces de mémoire sous l'étiquette, encoche de vis. */
export function SolidDrive({ ssd }: { ssd: Ssd }) {
  const size = ssd.gb === 500 ? '500 GO' : `${ssd.gb / 1000} TO`
  const pcb = solid('pcb-ssd', { color: '#10231c', roughness: 0.5 })
  const detail = useBuilt(
    (kit) => {
      for (const [at, len] of M2_PINS) kit.add(strip(0.031, 0.03, len, M2_UNIT * 2), contacts(), [0, -0.095 + at + len / 2, -0.38], [Math.PI / 2, 0, 0])
      // Contrôleur près du connecteur, mémoire cache, deux boîtiers de mémoire flash sous l'étiquette.
      kit.add(box(0.008, 0.15, 0.15), chip, [-0.019, 0, -0.25])
      kit.add(box(0.007, 0.1, 0.08), chip, [-0.0185, 0.02, -0.1])
      for (const cz of [0.06, 0.25]) kit.add(box(0.008, 0.17, 0.15), chip, [-0.019, 0, cz])
      // Encoche de vis dorée au bout opposé.
      kit.add(torus(0.028, 0.016, 16, Math.PI, 6), gold, [0, 0, 0.4], [0, Math.PI / 2, -Math.PI / 2])
      if (LITE) return
      for (let i = 0; i < 5; i++) kit.add(box(0.006, 0.012, 0.02), i % 2 ? chip : steel(false), [-0.018, -0.08 + i * 0.04, -0.345])
    },
    [ssd.id],
  )
  return (
    <group>
      <mesh geometry={roundedBox(0.03, 0.22, 0.76, 0.01)} position={[0, 0, 0.02]} material={pcb} castShadow />
      <mesh
        geometry={plane(0.5, 0.19)}
        rotation={[0, -Math.PI / 2, 0]}
        position={[-0.0235, 0, 0.13]}
        material={printed(labelTexture([`${ssd.brand} ${ssd.name.split(' ').slice(0, -2).join(' ')}`, `${size}  NVMe Gen ${ssd.gen}`], '#e9ece8', '#16211c', 520, 190, 56), `ssd:${ssd.id}`, 0.5)}
      />
      <primitive object={detail} />
    </group>
  )
}
