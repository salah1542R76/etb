import { useFrame } from '@react-three/fiber'
import { useRef, type ReactNode } from 'react'
import type { Group } from 'three'
import { isPartFocus, useWorkspace } from '../state/workspace'
import { HeadsetModel, MicrophoneModel, MouseModel, MousePad, Mug, Plant, Speaker } from './accessories'
import { Monitor, ScreenArm, ScreenLight, Webcam } from './display'
import { Merge } from './fused'
import { Hotspot, ease } from './hotspot'
import { KeyboardModel } from './keyboard'
import { FLOOR, type SceneLayout } from './layout'
import { Chair, Desk, SideStand } from './room'

/**
 * Range ce qui est posé sur le bureau pendant que la tour est démontée.
 * `inside` : aussi quand la tour est ouverte. `parts` : aussi quand on regarde une pièce, qu'il cacherait.
 */
function Clearable({ children, inside = false, parts = false }: { children: ReactNode; inside?: boolean; parts?: boolean }) {
  const ref = useRef<Group>(null)
  const away = useWorkspace((s) => s.exploded || (inside && (s.focus === 'pc' || isPartFocus(s.focus))) || (parts && isPartFocus(s.focus)))
  useFrame((_, dt) => {
    if (!ref.current) return
    const s = ref.current.scale.x + ((away ? 0 : 1) - ref.current.scale.x) * ease(dt, 7)
    ref.current.scale.setScalar(Math.max(0.0001, s))
    ref.current.visible = s > 0.02
  })
  return <group ref={ref}>{children}</group>
}

/** Tout ce qui entoure la tour. Chaque objet choisi est cliquable. */
export function Desktop({ layout }: { layout: SceneLayout }) {
  const { has, deskW, deskD, screen, keyboard, mouse } = layout
  const item = {
    ecran: has('ecran'),
    clavier: has('clavier'),
    souris: has('souris'),
    tapis: has('tapis'),
    casque: has('casque'),
    micro: has('micro'),
    webcam: has('webcam'),
    enceintes: has('enceintes'),
    bureau: has('bureau'),
    chaise: has('chaise'),
    bras: has('bras'),
    lampe: has('lampe'),
  }
  const sig = [deskW, deskD, screen?.w, screen?.h, screen?.x, screen?.curved, keyboard.join(), mouse.join(), layout.pc.onDesk, ...Object.values(item).map((g) => g?.id ?? '')].join('|')
  const large = item.tapis?.shape.large
  const padW = Math.min(8.6, deskW - 4.6)
  const padX = large ? (keyboard[0] + mouse[0]) / 2 - 0.15 : mouse[0]
  const ground = item.tapis ? 0.035 : 0
  const soundX = screen ? Math.min(screen.w / 2 + 0.8, 4.4) : 2.2
  const soundC = screen?.x ?? -1.6
  const pcLeft = layout.pc.onDesk ? layout.pc.pos[0] - 1.9 : deskW / 2 - 0.2

  return (
    <group>
      {item.bureau ? (
        <Hotspot id="bureau" name="Bureau" label={[-deskW / 2 + 1.2, -0.9, deskD / 2]} lift={0}>
          <Merge id={`desk.${sig}`}><Desk gear={item.bureau} layout={layout} /></Merge>
        </Hotspot>
      ) : (
        <Desk gear={undefined} layout={layout} />
      )}
      {!layout.pc.onDesk && <SideStand layout={layout} />}

      <Clearable>
      <Clearable parts>
      {screen && item.ecran && (
        <Hotspot id="ecran" name="Écran" label={[0, screen.h / 2 + 0.35, 0]} position={[screen.x, screen.y, screen.z]}>
          <Merge id={`monitor.${sig}`}><Monitor gear={item.ecran} plan={screen} stand={!item.bras} /></Merge>
        </Hotspot>
      )}
      {screen && item.bras && (
        <Hotspot id="bras" name="Bras d’écran" label={[0.4, -0.6, -1]} position={[screen.x, screen.y, screen.z]}>
          <Merge id={`arm.${sig}`}><ScreenArm gear={item.bras} plan={screen} deskD={deskD} /></Merge>
        </Hotspot>
      )}
      {screen && item.lampe && (
        <Hotspot id="lampe" name="Lumière" label={[0, screen.h / 2 + 0.6, 0.2]} position={[screen.x, screen.y, screen.z]} lift={0}>
          <ScreenLight gear={item.lampe} plan={screen} deskW={deskW} deskD={deskD} />
        </Hotspot>
      )}
      {screen && item.webcam && (
        <Hotspot id="webcam" name="Webcam" label={[0, 0.65, 0]} position={[screen.x + (item.lampe?.shape.bar ? screen.w * 0.4 : 0), screen.y + screen.h / 2 + 0.03, screen.z + 0.02]}>
          <Merge id={`cam.${sig}`}><Webcam gear={item.webcam} /></Merge>
        </Hotspot>
      )}
      </Clearable>

      {item.tapis && (
        <Hotspot id="tapis" name="Tapis" label={[large ? -padW / 2 + 0.6 : 0, 0.3, 1.6]} position={[padX, 0.004, 1.62]} lift={0}>
          <Merge id={`pad.${sig}`}><MousePad gear={item.tapis} wide={padW} /></Merge>
        </Hotspot>
      )}
      {item.clavier && (
        <Hotspot id="clavier" name="Clavier" label={[0, 0.7, 0]} position={[keyboard[0], large ? ground : 0, keyboard[2]]}>
          <Merge id={`kb.${sig}`}><KeyboardModel gear={item.clavier} /></Merge>
        </Hotspot>
      )}
      {item.souris && (
        <Hotspot id="souris" name="Souris" label={[0, 0.85, 0]} position={[mouse[0], ground, mouse[2]]} rotation={[0, -0.08, 0]}>
          <Merge id={`mouse.${sig}`}><MouseModel gear={item.souris} /></Merge>
        </Hotspot>
      )}
      {item.casque && (
        <Hotspot id="casque" name="Casque" label={[0, -2.5, 0.4]} position={[-deskW / 2 + 1.15, -0.3, deskD / 2 - 0.2]} rotation={[0, 0.2, 0]}>
          <Merge id={`headset.${sig}`}><HeadsetModel gear={item.casque} /></Merge>
        </Hotspot>
      )}
      {item.micro && (
        <Hotspot id="micro" name="Micro" label={item.micro.shape.arm ? [1.65, 3.55, 1.75] : [0, 2.2, 0]} position={item.micro.shape.arm ? [-deskW / 2, 0, 0] : [keyboard[0] - 2.6, 0, 0.1]} rotation={[0, item.micro.shape.arm ? 0 : 0.4, 0]}>
          <Merge id={`mic.${sig}`}><MicrophoneModel gear={item.micro} /></Merge>
        </Hotspot>
      )}
      {item.enceintes && (
        <Hotspot id="enceintes" name="Enceintes" label={[0, 2.5, 0]} position={[soundC, 0, -0.95]}>
          <group position={[-soundX, 0, 0]} rotation={[0, 0.24, 0]}>
            <Speaker gear={item.enceintes} />
          </group>
          <group position={[Math.min(soundX, pcLeft - soundC - 0.75), 0, 0]} rotation={[0, -0.24, 0]}>
            <Clearable inside>
              <Speaker gear={item.enceintes} />
            </Clearable>
          </group>
        </Hotspot>
      )}
      {item.chaise && (
        <Hotspot id="chaise" name="Chaise" label={[0, 12.6, 1]} position={[-deskW / 2 - 3.1, FLOOR, 0.5]} rotation={[0, -0.95, 0]} lift={0}>
          <Merge id={`chair.${sig}`}><Chair gear={item.chaise} /></Merge>
        </Hotspot>
      )}

      <group position={[-deskW / 2 + 0.95, 0, -deskD / 2 + 1.1]}>
        <Plant />
      </group>
      <group position={[keyboard[0] - 2.75, 0, 2.55]}>{!item.tapis?.shape.large && <Mug />}</group>
      </Clearable>
    </group>
  )
}
