import type { Board, Cpu, Ram, Ssd } from '../core/model'
import type { TowerPlan } from './layout'
import { aluminium, brushed, chip, decal, diffuserMaterial, gold, printed, shell, shellDeep, shellSoft, solid, steel } from './materials'
import { cylinder, plane, roundedBox } from './shapes'
import { boardTexture, labelTexture, textTexture } from './textures'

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
  return (
    <group>
      <mesh geometry={roundedBox(0.05, h, w, 0.02)} material={shellDeep(white)} castShadow receiveShadow />
      <mesh geometry={plane(w - 0.02, h - 0.02)} rotation={[0, -Math.PI / 2, 0]} position={[face, 0, 0]} material={printed(boardTexture(white, compact), `board:${white}:${compact}`, 0.55)} receiveShadow />

      {/* Socket et cadre de fixation */}
      <mesh geometry={roundedBox(0.06, 0.62, 0.62, 0.03)} position={[face - 0.03, Y(plan.cpu[1]), Z(plan.cpu[2])]} material={brushed} castShadow />
      <mesh geometry={roundedBox(0.05, 0.46, 0.46, 0.02)} position={[face - 0.05, Y(plan.cpu[1]), Z(plan.cpu[2])]} material={chip} />

      {/* Radiateurs d'alimentation du processeur */}
      <mesh geometry={roundedBox(0.34, 1.2, 0.32, 0.05)} position={[face - 0.17, Y(plan.cpu[1]), Z(back + 0.43)]} material={shell(white)} castShadow />
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} geometry={roundedBox(0.02, 1.02, 0.02, 0.005)} position={[face - 0.345, Y(plan.cpu[1]), Z(back + 0.32 + i * 0.055)]} material={shellDeep(white)} />
      ))}
      <mesh geometry={roundedBox(0.28, 0.26, 1.15, 0.05)} position={[face - 0.14, Y(top - 0.2), Z(back + 1.2)]} material={shell(white)} castShadow />
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} geometry={roundedBox(0.02, 0.02, 1.0, 0.005, 1)} position={[face - 0.29, Y(top - 0.2 + (i - 1.5) * 0.055), Z(back + 1.2)]} material={shellDeep(white)} />
      ))}
      {/* Bobines de l'étage d'alimentation, en L sous les radiateurs */}
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <mesh key={`v${i}`} geometry={roundedBox(0.09, 0.12, 0.1, 0.015, 1)} position={[face - 0.045, Y(plan.cpu[1] + (i - 2.5) * 0.15), Z(back + 0.65)]} material={chip} />
      ))}
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={`h${i}`} geometry={roundedBox(0.09, 0.12, 0.1, 0.015, 1)} position={[face - 0.045, Y(top - 0.42), Z(back + 0.85 + i * 0.15)]} material={chip} />
      ))}
      {/* Prise 8 broches du processeur, dans le coin haut */}
      <mesh geometry={roundedBox(0.1, 0.1, 0.22, 0.015, 1)} position={[face - 0.05, Y(top - 0.09), Z(back + 1.95)]} material={chip} />
      {board.rgb && <mesh geometry={roundedBox(0.02, 0.9, 0.04, 0.01)} position={[face - 0.35, Y(plan.cpu[1]), Z(back + 0.6)]} material={diffuserMaterial} />}

      {/* Capot des connecteurs arrière */}
      <mesh geometry={roundedBox(0.46, 1.72, 0.3, 0.06)} position={[face - 0.23, Y(top - 0.98), Z(back + 0.15)]} material={shellSoft(white)} castShadow />
      {[0.2, 0.5, 0.82, 1.16, 1.5].map((dy, i) => (
        <mesh key={dy} geometry={roundedBox(0.28, 0.2, 0.06, 0.02)} position={[face - 0.24, Y(top - 0.2 - dy), Z(back - 0.01)]} material={i % 2 ? brushed : chip} />
      ))}

      {/* Emplacements mémoire */}
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} geometry={roundedBox(0.09, 1.42, 0.055, 0.015)} position={[face - 0.04, Y(top - 0.86), Z(back + 1.84 + i * 0.098)]} material={i % 2 ? shellSoft(white) : shellDeep(white)} />
      ))}

      {/* Ports PCI Express, radiateur du chipset et des SSD */}
      <mesh geometry={roundedBox(0.1, 0.1, 1.15, 0.02)} position={[face - 0.05, Y(top - 1.8), Z(back + 0.9)]} material={steel(white)} />
      {!compact && <mesh geometry={roundedBox(0.1, 0.1, 1.15, 0.02)} position={[face - 0.05, Y(top - 2.6), Z(back + 0.9)]} material={shellDeep(white)} />}
      {/* Plats sous la carte graphique : son radiateur passe au-dessus sans les toucher */}
      <mesh geometry={roundedBox(0.08, 0.52, 0.62, 0.03)} position={[face - 0.04, Y(top - (compact ? 2.08 : 2.35)), Z(back + 1.95)]} material={shell(white)} castShadow />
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
        position={[face - 0.085, Y(top - (compact ? 2.08 : 2.35)), Z(back + 1.95)]}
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

/** Barrettes de mémoire, debout sur la carte. */
export function MemorySticks({ ram }: { ram: Ram }) {
  const white = ram.look === 'blanc'
  const slots = ram.sticks === 4 ? [-0.147, -0.049, 0.049, 0.147] : [-0.049, 0.147]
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
          {/* Contacts dorés, coupés par le détrompeur */}
          <mesh geometry={roundedBox(0.03, 0.64, 0.03, 0.005)} position={[0.21, -0.3, 0]} material={gold} />
          <mesh geometry={roundedBox(0.03, 0.56, 0.03, 0.005)} position={[0.21, 0.35, 0]} material={gold} />
          <mesh
            geometry={plane(0.9, 0.14)}
            rotation={[0, 0, -Math.PI / 2]}
            position={[-0.04, 0, 0.0365]}
            material={decal(textTexture(`${ram.brand}  ${ram.type}`, white ? '#6d706e' : '#c5c9ca', 640, 100, 58, 'center'), `ram:${ram.id}`)}
          />
        </group>
      ))}
    </group>
  )
}

/** SSD M.2 : une fine plaquette avec son étiquette. */
export function SolidDrive({ ssd }: { ssd: Ssd }) {
  const size = ssd.gb === 500 ? '500 GO' : `${ssd.gb / 1000} TO`
  return (
    <group>
      <mesh geometry={roundedBox(0.03, 0.22, 0.8, 0.01)} material={solid('pcb-ssd', { color: '#10231c', roughness: 0.5 })} castShadow />
      <mesh geometry={plane(0.66, 0.19)} rotation={[0, -Math.PI / 2, 0]} position={[-0.018, 0, -0.03]} material={printed(labelTexture([`${ssd.brand} ${ssd.name.split(' ').slice(0, -2).join(' ')}`, `${size}  NVMe Gen ${ssd.gen}`], '#e9ece8', '#16211c', 660, 190, 62), `ssd:${ssd.id}`, 0.5)} />
      <mesh geometry={roundedBox(0.028, 0.2, 0.04, 0.005)} position={[0, 0, -0.39]} material={gold} />
    </group>
  )
}
