import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import * as THREE from 'three'
import type { Case, Psu } from '../core/model'
import { LITE, useBuilt } from './detail'
import { Fan } from './fans'
import { ease } from './hotspot'
import type { TowerPlan } from './layout'
import { aluminium, brushed, chip, decal, gold, paneGlass, perforated, printed, rubber, shell, shellDeep, shellSoft, solid, steel } from './materials'
import { box, cylinder, fanFrame, frame, plane, roundedBox, torus, tube } from './shapes'
import { labelTexture, meshTexture, textTexture, woodTexture } from './textures'
import { lang, t } from '../i18n'

const T = 0.07

/** Boîtier : châssis, façade selon le style, vitre qui s'efface quand on ouvre. */
export function Chassis({ box, plan, open, exploded }: { box: Case; plan: TowerPlan; open: boolean; exploded: boolean }) {
  const { W, H, D, tray, shroud } = plan
  const white = box.look === 'blanc'
  const front = D / 2
  const back = -D / 2
  const panoramic = box.style === 'panoramique'
  const frontFans = Math.min(3, Math.max(0, box.fans - 1))
  const fanRoom = H - shroud - 0.5
  const rows = Math.min(frontFans, Math.floor(fanRoom / 1.2))

  return (
    <group>
      {/* Socle, toit, côté plein, dos */}
      <mesh geometry={roundedBox(W, T, D, 0.03)} position={[0, T / 2, 0]} material={steel(white)} castShadow receiveShadow />
      <mesh geometry={roundedBox(T, H - 0.08, D, 0.03)} position={[W / 2 - T / 2, H / 2, 0]} material={shell(white)} castShadow receiveShadow />
      <Roof W={W} H={H} D={D} white={white} />
      <Rear plan={plan} white={white} />
      {/* Pieds : un plot moulé, un patin de caoutchouc dessous */}
      {[-1, 1].flatMap((sx) =>
        [-1, 1].map((sz) => (
          <group key={`${sx}${sz}`} position={[sx * (W / 2 - 0.3), 0, sz * (D / 2 - 0.45)]}>
            <mesh geometry={cylinder(0.15, 0.13, 0.1, 24)} position={[0, -0.04, 0]} material={shellDeep(white)} castShadow />
            <mesh geometry={cylinder(0.12, 0.12, 0.05, 24)} position={[0, -0.115, 0]} material={rubber} />
          </group>
        )),
      )}
      <CaseDetail plan={plan} white={white} />

      {/* Fond technique derrière la carte mère, avec ses passe-câbles */}
      <mesh geometry={roundedBox(0.05, H - 0.2, D - 0.24, 0.02)} position={[tray + 0.09, H / 2, -0.02]} material={shellSoft(white)} receiveShadow />
      {[0.22, 0.46, 0.7].map((t) => (
        <mesh key={t} geometry={roundedBox(0.03, 0.62, 0.2, 0.06)} position={[tray + 0.07, shroud + 0.2 + (H - shroud - 0.6) * t, plan.board.back + plan.board.w + 0.2]} material={rubber} />
      ))}

      {/* Cache de l'alimentation */}
      <mesh geometry={roundedBox(W - 0.3, 0.05, D - 0.2, 0.02)} position={[-0.02, shroud + 0.02, 0]} material={shell(white)} castShadow receiveShadow />
      {/* Fentes d'aération à l'avant du cache, en léger relief pour ne pas scintiller */}
      {Array.from({ length: 7 }, (_, i) => (
        <mesh key={i} geometry={roundedBox(1.1, 0.008, 0.04, 0.004, 1)} position={[-0.1, shroud + 0.047, front - 0.3 - i * 0.09]} material={shellDeep(white)} />
      ))}
      <mesh geometry={roundedBox(0.04, shroud - 0.04, D * 0.5, 0.02)} position={[-W / 2 + 0.2, shroud / 2 + 0.02, D * 0.23]} material={shell(white)} castShadow receiveShadow />
      <mesh
        geometry={plane(1.0, 0.22)}
        rotation={[0, -Math.PI / 2, 0]}
        position={[-W / 2 + 0.176, shroud / 2, D * 0.23]}
        material={decal(textTexture(box.brand, white ? '#a5a7a3' : '#63686b', 512, 112, 66, 'center'), `case:${box.brand}:${white}`)}
      />

      {/* Ventilateurs fournis */}
      {!panoramic &&
        Array.from({ length: rows }, (_, i) => (
          <Fan key={i} white={white} rgb={box.rgb} position={[-0.04, shroud + 0.2 + 0.6 + i * 1.2, front - 0.36]} />
        ))}
      {panoramic &&
        Array.from({ length: Math.min(3, frontFans) }, (_, i) => (
          <Fan key={i} white={white} rgb={box.rgb} position={[-0.1, shroud + 0.18, -0.95 + i * 1.2]} rotation={[Math.PI / 2, 0, 0]} />
        ))}
      {/* Décalé vers la vitre : il ne touche pas le capot des prises de la carte mère. */}
      {plan.rearFan && <Fan white={white} rgb={box.rgb} position={[-0.38, plan.cpu[1] - 0.02, back + 0.22]} />}

      <Front box={box} plan={plan} white={white} />
      <SidePane W={W} H={H} D={D} white={white} panoramic={panoramic} open={open || exploded} />

      {/* Bouton et prises */}
      <mesh geometry={cylinder(0.075, 0.075, 0.03, 32)} position={[W / 2 - 0.34, H + 0.005, front - 0.26]} material={aluminium} />
      {[0, 1].map((i) => (
        <mesh key={i} geometry={roundedBox(0.16, 0.02, 0.07, 0.01)} position={[W / 2 - 0.62 - i * 0.24, H + 0.002, front - 0.26]} material={chip} />
      ))}
    </group>
  )
}

/** Menus détails du boîtier : vis, ouïes des caches de slots, passe-câbles du cache, prises du dessus. */
function CaseDetail({ plan, white }: { plan: TowerPlan; white: boolean }) {
  const { W, H, D, board, shroud, tray } = plan
  const detail = useBuilt(
    (kit) => {
      const rear = -D / 2
      const slots = Math.max(4, Math.round((board.top - 1.6 - shroud) / 0.26))
      // Caches de slots vus de l'intérieur : trois ouïes chacun, une vis moletée côté vitre.
      for (let i = 0; i < slots; i++) {
        const sy = shroud + 0.2 + i * 0.26
        if (!LITE) for (const x of [-0.32, 0, 0.32]) kit.add(box(0.24, 0.035, 0.008), chip, [x - 0.02, sy, rear + 0.058])
        kit.add(cylinder(0.04, 0.04, 0.05, 16), brushed, [-0.6, sy, rear + 0.075], [Math.PI / 2, 0, 0])
      }
      // Vis moletées du dos, côté vitre, qui tiennent le panneau.
      for (const vy of [0.3, H - 0.3]) kit.add(cylinder(0.05, 0.05, 0.05, 16), brushed, [-W / 2 + 0.1, vy, rear - 0.03], [Math.PI / 2, 0, 0])
      // Passe-câbles en caoutchouc sur le cache, sous la carte graphique.
      kit.add(roundedBox(0.22, 0.014, 0.5, 0.007, 1), rubber, [tray - 0.18, shroud + 0.048, board.back + 0.9])
      // Dessus : USB-C, prise casque, bouton de réinitialisation, à côté du bouton et des USB existants.
      const front = D / 2 - 0.26
      kit.add(roundedBox(0.1, 0.02, 0.045, 0.02, 1), chip, [W / 2 - 1.12, H + 0.002, front])
      kit.add(cylinder(0.03, 0.03, 0.02, 16), chip, [W / 2 - 1.32, H + 0.002, front])
      kit.add(cylinder(0.035, 0.035, 0.02, 16), shellDeep(white), [W / 2 - 1.46, H + 0.004, front])
    },
    // Valeurs simples seulement : `plan.board` change d'objet à chaque changement du bureau.
    [W, H, D, board.top, board.back, shroud, tray, white],
  )
  return <primitive object={detail} />
}

function Roof({ W, H, D, white }: { W: number; H: number; D: number; white: boolean }) {
  return (
    <group position={[0, H - T / 2, 0]}>
      <group rotation={[-Math.PI / 2, 0, 0]}>
        <mesh geometry={frame(W, D, 0.22, T, 0.1)} material={shell(white)} castShadow receiveShadow />
      </group>
      <mesh geometry={plane(W - 0.4, D - 0.4)} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]} material={perforated(white, meshTexture(), [16, 34])} castShadow />
    </group>
  )
}

function Rear({ plan, white }: { plan: TowerPlan; white: boolean }) {
  const { W, H, D, board, shroud, cpu } = plan
  const z = -D / 2 + 0.03
  const slots = Math.max(4, Math.round((board.top - 1.6 - shroud) / 0.26))
  return (
    <group>
      {/* Montants, traverses, grille du ventilateur */}
      <mesh geometry={roundedBox(0.16, H - 0.1, T, 0.02)} position={[-W / 2 + 0.1, H / 2, z]} material={steel(white)} castShadow />
      <mesh geometry={roundedBox(W - 0.2, 0.24, T, 0.02)} position={[0, H - 0.2, z]} material={steel(white)} />
      <mesh geometry={plane(1.28, 1.28)} rotation={[0, Math.PI, 0]} position={[-0.38, cpu[1] - 0.02, z - 0.02]} material={perforated(white, meshTexture(), [13, 13])} />
      <mesh geometry={roundedBox(0.34, board.top - shroud - 0.2, T, 0.02)} position={[W / 2 - 0.2, (board.top + shroud) / 2, z]} material={steel(white)} />
      {Array.from({ length: slots }, (_, i) => (
        <mesh key={i} geometry={roundedBox(1.22, 0.2, 0.03, 0.01)} position={[-0.02, shroud + 0.2 + i * 0.26, z + 0.01]} material={brushed} />
      ))}
      <mesh geometry={roundedBox(W - 0.2, 0.1, T, 0.02)} position={[0, shroud + 0.04, z]} material={steel(white)} />
    </group>
  )
}

function Front({ box, plan, white }: { box: Case; plan: TowerPlan; white: boolean }) {
  const { W, H, D } = plan
  const z = D / 2
  if (box.style === 'panoramique')
    return (
      <group>
        <mesh geometry={plane(W - 0.06, H - 0.28)} position={[0, H / 2 + 0.02, z - 0.01]} material={paneGlass(0.15)} renderOrder={3} />
        <mesh geometry={roundedBox(W, 0.12, T, 0.02)} position={[0, 0.1, z - 0.03]} material={shell(white)} />
        <mesh geometry={roundedBox(0.1, H - 0.1, 0.1, 0.02)} position={[W / 2 - 0.05, H / 2, z - 0.05]} material={shell(white)} />
      </group>
    )
  if (box.style === 'bois') {
    const n = 15
    const step = (W - 0.16) / n
    const wood = solid('slat', { color: '#ffffff', roughness: 0.6, map: woodTexture('clair') })
    return (
      <group>
        <mesh geometry={plane(W - 0.1, H - 0.1)} position={[0, H / 2, z - 0.1]} material={perforated(white, meshTexture(), [16, 34])} />
        {Array.from({ length: n }, (_, i) => (
          <mesh key={i} geometry={roundedBox(step * 0.56, H - 0.16, 0.16, 0.03)} position={[-W / 2 + 0.08 + step * (i + 0.5), H / 2, z - 0.02]} material={wood} castShadow receiveShadow />
        ))}
        <mesh geometry={roundedBox(W, 0.07, 0.2, 0.02)} position={[0, H - 0.04, z - 0.03]} material={shell(white)} />
        <mesh geometry={roundedBox(W, 0.07, 0.2, 0.02)} position={[0, 0.04, z - 0.03]} material={shell(white)} />
      </group>
    )
  }
  if (box.style === 'silence')
    return (
      <group>
        <mesh geometry={roundedBox(W, H - 0.04, 0.16, 0.05)} position={[0, H / 2, z + 0.02]} material={shell(white)} castShadow />
        {[-1, 1].map((s) => (
          <mesh key={s} geometry={roundedBox(0.03, H - 0.5, 0.04, 0.01)} position={[s * (W / 2 - 0.12), H / 2, z + 0.1]} material={shellDeep(white)} />
        ))}
        <mesh geometry={plane(0.9, 0.16)} position={[0, H - 0.55, z + 0.102]} material={decal(textTexture(box.brand, white ? '#9a9c98' : '#8d9294', 512, 92, 58, 'center'), `front:${box.brand}`)} />
      </group>
    )
  return (
    <group position={[0, H / 2, z]}>
      <mesh geometry={frame(W, H - 0.02, 0.14, 0.1, 0.1)} material={shell(white)} castShadow />
      <mesh geometry={plane(W - 0.24, H - 0.26)} position={[0, 0, 0.02]} material={perforated(white, meshTexture(), [15, 33])} castShadow />
      <mesh geometry={plane(0.6, 0.12)} position={[0, -H / 2 + 0.07, 0.056]} material={decal(textTexture(box.brand, white ? '#a5a7a3' : '#7a7f82', 512, 102, 64, 'center'), `frontb:${box.brand}:${white}`)} />
    </group>
  )
}

/**
 * Vitre latérale. Ouverte, elle glisse un peu vers soi en rapetissant jusqu'à disparaître :
 * pas de coupure brusque, et elle n'est jamais sur le chemin des pièces qui sortent.
 */
function SidePane({ W, H, D, white, panoramic, open }: { W: number; H: number; D: number; white: boolean; panoramic: boolean; open: boolean }) {
  const ref = useRef<THREE.Group>(null)
  const pane = useRef<THREE.Mesh>(null)
  // Quatre plots vissés aux coins de la vitre, fondus en une forme : la vitre bouge, ils bougent avec elle.
  const studs = useBuilt(
    (kit) => {
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const)
        kit.add(cylinder(0.055, 0.06, 0.03, 20), brushed, [sx * (D / 2 - 0.16), sy * (H / 2 - 0.16), 0.02], [Math.PI / 2, 0, 0])
    },
    [D, H],
  )
  for (const c of studs.children) c.raycast = () => {}
  useFrame((_, dt) => {
    const g = ref.current
    if (!g || !pane.current) return
    const k = ease(dt, open ? 9 : 7)
    g.position.x += ((open ? -W / 2 - 0.5 : -W / 2 + 0.02) - g.position.x) * k
    const s = g.scale.x + ((open ? 0 : 1) - g.scale.x) * k
    g.scale.setScalar(Math.max(0.0001, s))
    g.visible = s > 0.02
    const m = pane.current.material as THREE.MeshPhysicalMaterial
    // L'opacité est modulée par les reflets peints (moitié au repos) : 0,13 donne le même voile qu'avant.
    const goal = open ? 0.05 : 0.13
    m.opacity += (goal - m.opacity) * ease(dt, 6)
  })
  return (
    <group ref={ref} position={[-W / 2 + 0.02, H / 2, 0]} userData={{ live: true }}>
      <group rotation={[0, -Math.PI / 2, 0]}>
        {!panoramic && <mesh geometry={frame(D - 0.02, H - 0.04, 0.07, 0.04, 0.06)} material={shell(white)} castShadow raycast={open ? () => null : undefined} />}
        <mesh ref={pane} geometry={plane(D - 0.1, H - 0.14)} material={paneGlass(0.13)} renderOrder={4} raycast={open ? () => null : undefined} />
        <primitive object={studs} />
      </group>
    </group>
  )
}

/**
 * Alimentation. Origine au centre. Ventilateur vers le haut, sous le cache : c'est la face qu'on voit
 * quand la pièce est sortie ou étalée. Grille en anneaux, prises modulaires à l'avant, prise secteur à l'arrière.
 */
export function PowerSupply({ psu }: { psu: Psu }) {
  const white = psu.look === 'blanc'
  const detail = useBuilt(
    (kit) => {
      // Grille du ventilateur : anneaux concentriques et quatre rayons, au ras du dessus.
      for (const r of LITE ? [0.2, 0.42, 0.6] : [0.14, 0.26, 0.38, 0.5, 0.62]) kit.add(torus(r, 0.009, 48, Math.PI * 2, 6), steel(false), [0, 0.405, 0], [Math.PI / 2, 0, 0])
      for (const a of [0, Math.PI / 2]) kit.add(box(1.28, 0.012, 0.022), steel(false), [0, 0.405, 0], [0, a + Math.PI / 4, 0])
      kit.add(cylinder(0.1, 0.1, 0.014, 24), steel(false), [0, 0.405, 0])
      // Prise secteur : cadre, trois broches ; interrupteur à bascule à côté.
      kit.add(box(0.06, 0.24, 0.32), chip, [0.4, 0.05, -0.765], [0, Math.PI / 2, 0])
      for (const [dx, dy] of [[-0.09, 0.03], [0.09, 0.03], [0, -0.06]] as const) kit.add(box(0.02, 0.05, 0.03), brushed, [0.4 + dx, 0.05 + dy, -0.79])
      kit.add(box(0.1, 0.09, 0.04), shellDeep(false), [0.12, 0.08, -0.79], [0.25, 0, 0])
      // Vis aux quatre coins du dos, comme sur un vrai bloc.
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) kit.add(cylinder(0.03, 0.03, 0.02, 12), brushed, [sx * 0.66, sy * 0.33, -0.76], [Math.PI / 2, 0, 0])
      if (psu.modular) {
        // Façade modulaire : prises 8 broches en haut, la large 24 broches et les SATA en bas.
        kit.add(box(1.3, 0.62, 0.012), shellDeep(white), [0, 0, 0.756])
        for (let i = 0; i < 5; i++) kit.add(box(0.2, 0.1, 0.05), chip, [-0.5 + i * 0.25, 0.16, 0.77])
        kit.add(box(0.4, 0.12, 0.05), chip, [-0.38, -0.08, 0.77])
        for (let i = 0; i < 3; i++) kit.add(box(0.16, 0.07, 0.05), chip, [0.06 + i * 0.2, -0.08, 0.77])
        if (!LITE) for (let i = 0; i < 5; i++) for (let p = 0; p < 4; p++) kit.add(box(0.03, 0.03, 0.004), gold, [-0.57 + i * 0.25 + p * 0.045, 0.16, 0.796])
      } else {
        // Câbles fixes gainés, qui sortent en faisceau par un passe-fil.
        kit.add(cylinder(0.16, 0.16, 0.06, 20), rubber, [0.35, 0, 0.77], [Math.PI / 2, 0, 0])
        for (let i = 0; i < 3; i++) kit.add(tube([[0.27 + i * 0.08, 0, 0.76], [0.27 + i * 0.08, -0.02, 0.95], [0.27 + i * 0.08, -0.12, 1.08]], 0.05, 12, 8), rubber, [0, 0, 0])
      }
    },
    [psu.id, white],
  )
  return (
    <group>
      {/* Caisson ouvert sur le dessus pour le ventilateur, plaque percée d'un rond par-dessus */}
      <mesh geometry={roundedBox(1.5, 0.66, 1.5, 0.07, 4)} position={[0, -0.08, 0]} material={steel(white)} castShadow receiveShadow />
      {[-1, 1].map((s) => (
        <mesh key={`x${s}`} geometry={box(0.06, 0.2, 1.5)} position={[s * 0.72, 0.29, 0]} material={steel(white)} castShadow />
      ))}
      {[-1, 1].map((s) => (
        <mesh key={`z${s}`} geometry={box(1.38, 0.2, 0.06)} position={[0, 0.29, s * 0.72]} material={steel(white)} castShadow />
      ))}
      <group position={[0, 0.385, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <mesh geometry={fanFrame(1.5, 0.05, 0.44)} material={steel(white)} castShadow receiveShadow />
      </group>
      <group position={[0, 0.31, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <Fan size={1.3} depth={0.08} white={white} rgb={false} speed={2} />
      </group>
      {/* Étiquette en retrait dans un cadre, sur le flanc qui regarde la vitre */}
      <group position={[-0.76, 0, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <mesh geometry={frame(1.34, 0.66, 0.07, 0.02, 0.05)} material={shellDeep(white)} />
      </group>
      <mesh
        geometry={plane(1.2, 0.52)}
        rotation={[0, -Math.PI / 2, 0]}
        position={[-0.753, 0, 0]}
        material={printed(labelTexture([psu.brand, `${psu.watts} W${psu.modular ? `, ${t('scene.modular')}` : ''}`], white ? '#e2e0d9' : '#25282a', white ? '#33383a' : '#e9ecea', 620, 260, 96), `psu:${psu.id}:${lang()}`, 0.6)}
      />
      {/* Dos : grille en nid d'abeille devant la sortie d'air */}
      <mesh geometry={plane(1.3, 0.66)} rotation={[0, Math.PI, 0]} position={[0, 0, -0.756]} material={perforated(white, meshTexture(), [14, 7])} />
      <primitive object={detail} />
    </group>
  )
}
