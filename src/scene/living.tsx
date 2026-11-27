import { useCursor } from '@react-three/drei'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { play } from '../state/sound'
import { useWorkspace } from '../state/workspace'
import { breeze, sway } from './breeze'
import { Cat, Vacuum } from './creature'
import { backDecor, floorDecor, frontDecor, halo, lampshade, leftDecor, rightDecor, topDecor } from './decor'
import { Tag } from './labels'
import { t } from '../i18n'
import type { V3 } from './layout'
import { diffuserMaterial, printed, solid } from './materials'
import { mood, themed } from './palette'
import { ROOM, WINDOW, clockHands, facesRoom } from './roomplan'
import { cylinder, roundedBox, torus } from './shapes'
import { cloudTexture, dialTexture, fadeTexture, skyline, softDot, vinylTexture } from './textures'

type Zone = 'back' | 'front' | 'left' | 'right' | 'top'

const { x0, x1, y0, y1, z0, z1 } = ROOM
const W = x1 - x0
const H = y1 - y0
const D = z1 - z0
const ZC = (z0 + z1) / 2
const YC = (y0 + y1) / 2

/** Mur de gauche, percé de sa fenêtre. Dessiné à plat, puis tourné vers l'intérieur. */
function pierced() {
  const s = new THREE.Shape()
  s.moveTo(-z1, y0)
  s.lineTo(-z0, y0)
  s.lineTo(-z0, y1)
  s.lineTo(-z1, y1)
  const hole = new THREE.Path()
  hole.moveTo(-WINDOW.z1, WINDOW.y0)
  hole.lineTo(-WINDOW.z0, WINDOW.y0)
  hole.lineTo(-WINDOW.z0, WINDOW.y1)
  hole.lineTo(-WINDOW.z1, WINDOW.y1)
  s.holes.push(hole)
  const g = new THREE.ShapeGeometry(s)
  const uv = g.getAttribute('uv') as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / D, uv.getY(i) / H)
  return g
}

/** Toute la pièce autour du bureau. Le mur qu'on a dans le dos s'efface. */
export function Living({ simple, calm }: { simple: boolean; calm: boolean }) {
  const zones = useRef<Partial<Record<Zone, THREE.Group | null>>>({})
  const set = (zone: Zone) => (g: THREE.Group | null) => {
    zones.current[zone] = g
  }
  const made = useMemo(() => ({ back: backDecor(), left: leftDecor(), right: rightDecor(), front: frontDecor(), floor: floorDecor(), top: topDecor() }), [])
  const walls = useMemo(
    () => ({
      back: new THREE.PlaneGeometry(W, H),
      side: new THREE.PlaneGeometry(D, H),
      flat: new THREE.PlaneGeometry(W, D),
      left: pierced(),
    }),
    [],
  )
  useEffect(
    () => () => {
      for (const g of Object.values(walls)) g.dispose()
      for (const group of Object.values(made))
        for (const child of group.children) (child as THREE.Mesh).geometry.dispose()
    },
    [made, walls],
  )
  const lantern = useRef<THREE.PointLight>(null)
  const lamp = useRef<THREE.PointLight>(null)

  useFrame(({ camera, clock }) => {
    const seen = facesRoom(camera.position)
    for (const zone of Object.keys(seen) as Zone[]) {
      const g = zones.current[zone]
      if (g) g.visible = seen[zone]
    }
    const n = mood.night
    if (!calm) breeze.value = clock.elapsedTime
    lampshade.emissiveIntensity = n * 1.35
    halo.opacity = n * 0.42
    halo.color.copy(diffuserMaterial.emissive)
    if (lantern.current) lantern.current.intensity = n * 95
    if (lamp.current) lamp.current.intensity = n * 60
  })

  return (
    <>
      <mesh geometry={walls.flat} material={themed.floor} rotation={[-Math.PI / 2, 0, 0]} position={[0, y0, ZC]} receiveShadow />
      <primitive object={made.floor} />

      <group ref={set('back')}>
        <mesh geometry={walls.back} material={themed.accent} position={[0, YC, z0]} receiveShadow />
        <primitive object={made.back} />
        <WallClock />
      </group>
      <group ref={set('left')}>
        <mesh geometry={walls.left} material={themed.wall} rotation={[0, Math.PI / 2, 0]} position={[x0, 0, 0]} receiveShadow />
        <primitive object={made.left} />
        <Outside />
        <Curtains />
      </group>
      <group ref={set('right')}>
        <mesh geometry={walls.side} material={themed.wall} rotation={[0, -Math.PI / 2, 0]} position={[x1, YC, ZC]} receiveShadow />
        <primitive object={made.right} />
      </group>
      <group ref={set('front')}>
        <mesh geometry={walls.back} material={themed.wall} rotation={[0, Math.PI, 0]} position={[0, YC, z1]} receiveShadow />
        <primitive object={made.front} />
        <Vinyl calm={calm} />
      </group>
      <group ref={set('top')}>
        <mesh geometry={walls.flat} material={themed.ceiling} rotation={[Math.PI / 2, 0, 0]} position={[0, y1, ZC]} />
        <primitive object={made.top} />
      </group>

      <group position={[-19.9, y0 + 4.86, 8]}>
        <Cat calm={calm} />
      </group>
      <Vacuum calm={calm} />
      <LampSwitch at={[19.9, y0 + 15, 11.7]} />
      <group position={[5.8, y0 + 4.36, 19.6]}>
        <Steam calm={calm} />
      </group>
      {!simple && <SunBeams />}
      <Dust count={simple ? 60 : 150} calm={calm} />

      <pointLight ref={lantern} position={[3, y1 - 6.6, 20]} color="#ffc98a" distance={64} decay={1.5} intensity={0} />
      {!simple && <pointLight ref={lamp} position={[19, y0 + 14.2, 11.4]} color="#ffbf78" distance={44} decay={1.6} intensity={0} />}
    </>
  )
}

/* Les shaders maison finissent par la conversion de couleur : sans passes d'image (téléphone), personne d'autre ne la fait. */

/** Le dehors, projeté loin derrière l'ouverture : il glisse quand on se déplace, comme un vrai paysage. */
function Outside() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { day: { value: skyline(false) }, dark: { value: skyline(true) }, clouds: { value: cloudTexture() }, night: { value: mood.night }, time: { value: 0 } },
        vertexShader: `
          varying vec3 spot;
          void main() {
            spot = (modelMatrix * vec4(position, 1.0)).xyz;
            gl_Position = projectionMatrix * viewMatrix * vec4(spot, 1.0);
          }`,
        fragmentShader: `
          uniform sampler2D day, dark, clouds;
          uniform float night, time;
          varying vec3 spot;
          void main() {
            vec3 d = spot - cameraPosition;
            vec3 p = cameraPosition + d * ((-125.0 - cameraPosition.x) / min(d.x, -0.001));
            vec2 uv = clamp(vec2(0.5 - (p.z - 6.0) / 250.0, (p.y + 34.0) / 112.0), 0.002, 0.998);
            vec4 c = texture2D(clouds, vec2(uv.x * 1.6 + time * 0.0016, clamp((uv.y - 0.5) * 2.2, 0.01, 0.99)));
            vec3 light = mix(texture2D(day, uv).rgb * 1.3, vec3(1.45), c.a * 0.75);
            vec3 moon = texture2D(dark, uv).rgb * 1.15 + c.rgb * c.a * 0.03;
            gl_FragColor = vec4(mix(light, moon, night), 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    [],
  )
  useEffect(() => () => material.dispose(), [material])
  useFrame(({ clock }) => {
    material.uniforms.night!.value = mood.night
    material.uniforms.time!.value = clock.elapsedTime
  })
  return (
    <mesh material={material} rotation={[0, Math.PI / 2, 0]} position={[x0 - 1.2, (WINDOW.y0 + WINDOW.y1) / 2, (WINDOW.z0 + WINDOW.z1) / 2]}>
      <planeGeometry args={[WINDOW.z1 - WINDOW.z0 + 0.4, WINDOW.y1 - WINDOW.y0 + 0.4]} />
    </mesh>
  )
}

/** Deux rideaux plissés, remués par l'air. */
function Curtains() {
  const cloth = useMemo(() => {
    const w = 4.4
    const h = WINDOW.y1 + 1.9 - y0 - 0.5
    const g = new THREE.PlaneGeometry(w, h, 72, 14)
    const pos = g.getAttribute('position') as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i)
      const low = 0.5 - pos.getY(i) / h
      // Plis : la profondeur suit une onde, plus ample en bas.
      pos.setXYZ(i, Math.sin(u * 5.4) * (0.2 + low * 0.16) + Math.sin(u * 2.1 + 1) * 0.08, pos.getY(i), -u * (1 - low * 0.05))
    }
    g.computeVertexNormals()
    return g
  }, [])
  const material = useMemo(() => sway(themed.curtain, 'cloth'), [])
  useEffect(() => () => cloth.dispose(), [cloth])
  const y = (WINDOW.y1 + 1.9 + y0 + 0.5) / 2
  return (
    <>
      <mesh geometry={cloth} material={material} position={[x0 + 1.15, y, WINDOW.z0 - 1.2]} />
      <mesh geometry={cloth} material={material} position={[x0 + 1.15, y, WINDOW.z1 + 1.2]} />
    </>
  )
}

const hand = solid('clock-hand', { color: '#22262a', roughness: 0.4 })
const trotteuse = solid('clock-second', { color: '#e0744f', roughness: 0.4 })

/** Horloge à l'heure. */
function WallClock() {
  const hour = useRef<THREE.Group>(null)
  const minute = useRef<THREE.Group>(null)
  const second = useRef<THREE.Group>(null)
  const shown = useRef(-1)
  useFrame(() => {
    const date = new Date()
    // Une mise à jour par seconde suffit.
    if (date.getSeconds() === shown.current) return
    shown.current = date.getSeconds()
    const now = clockHands(date)
    if (hour.current) hour.current.rotation.z = now.hour
    if (minute.current) minute.current.rotation.z = now.minute
    if (second.current) second.current.rotation.z = now.second
  })
  return (
    <group position={[-10.6, 12.6, z0 + 0.12]}>
      <mesh geometry={cylinder(1.6, 1.6, 0.16, 64)} rotation={[Math.PI / 2, 0, 0]} material={hand} castShadow />
      <mesh position={[0, 0, 0.09]} material={printed(dialTexture(), 'dial', 0.5)}>
        <circleGeometry args={[1.5, 56]} />
      </mesh>
      <mesh geometry={torus(1.55, 0.09, 72)} position={[0, 0, 0.08]} material={hand} />
      <group ref={hour} position={[0, 0, 0.14]}>
        <mesh geometry={roundedBox(0.11, 0.86, 0.03, 0.015)} position={[0, 0.34, 0]} material={hand} />
      </group>
      <group ref={minute} position={[0, 0, 0.18]}>
        <mesh geometry={roundedBox(0.08, 1.24, 0.03, 0.015)} position={[0, 0.52, 0]} material={hand} />
      </group>
      <group ref={second} position={[0, 0, 0.22]}>
        <mesh geometry={roundedBox(0.03, 1.5, 0.02, 0.01)} position={[0, 0.54, 0]} material={trotteuse} />
        <mesh geometry={cylinder(0.08, 0.08, 0.05, 20)} rotation={[Math.PI / 2, 0, 0]} material={trotteuse} />
      </group>
    </group>
  )
}

function Vinyl({ calm }: { calm: boolean }) {
  const ref = useRef<THREE.Mesh>(null)
  useFrame((_, dt) => {
    if (ref.current && !calm) ref.current.rotation.z -= Math.min(dt, 0.1) * 3.4
  })
  return (
    <mesh ref={ref} rotation={[-Math.PI / 2, 0, 0]} position={[-17.1, y0 + 6.19, z1 - 1.75]} material={printed(vinylTexture(), 'vinyl', 0.28)}>
      <circleGeometry args={[1.28, 56]} />
    </mesh>
  )
}

/** Un clic sur le lampadaire : le jour, la nuit. */
function LampSwitch({ at }: { at: V3 }) {
  const night = useWorkspace((s) => s.night)
  const setView = useWorkspace((s) => s.setView)
  const [hover, setHover] = useState(false)
  useCursor(hover)
  return (
    <group position={at}>
      <mesh
        visible={false}
        geometry={cylinder(1.3, 1.8, 2.4, 12)}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => (e.stopPropagation(), setHover(true))}
        onPointerOut={() => setHover(false)}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          if (e.delta > 6) return
          e.stopPropagation()
          setView({ night: !night })
          play(night ? 'off' : 'on')
        }}
      />
      {hover && <Tag at={[0, 1.9, 0]}>{night ? t('scene.lampOff') : t('scene.lampOn')}</Tag>}
    </group>
  )
}

/** Volutes au-dessus d'une tasse. */
export function Steam({ calm }: { calm: boolean }) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { time: { value: 0 } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `
          uniform float time;
          varying vec2 v;
          void main() {
            float x = v.x - 0.5 + 0.13 * sin(v.y * 6.5 - time * 1.1) + 0.05 * sin(v.y * 15.0 - time * 1.9);
            float a = smoothstep(0.26, 0.0, abs(x)) * smoothstep(0.0, 0.2, v.y) * pow(1.0 - v.y, 1.4);
            gl_FragColor = vec4(vec3(1.0), a * (0.2 + 0.06 * sin(time * 0.8)));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    [],
  )
  useEffect(() => () => material.dispose(), [material])
  useFrame(({ clock, camera }) => {
    material.uniforms.time!.value = calm ? 2 : clock.elapsedTime
    // Toujours face à l'œil, mais debout.
    if (ref.current) ref.current.rotation.y = Math.atan2(camera.position.x - ref.current.getWorldPosition(spot).x, camera.position.z - spot.z)
  })
  const ref = useRef<THREE.Mesh>(null)
  return (
    <mesh ref={ref} position={[0, 0.8, 0]} material={material}>
      <planeGeometry args={[0.8, 1.6]} />
    </mesh>
  )
}
const spot = new THREE.Vector3()

const SUN: V3 = [27, -7.5, -12.1]

/** Faisceaux de soleil entre la fenêtre et le bureau : cinq voiles très légers. */
function SunBeams() {
  const material = useMemo(() => new THREE.MeshBasicMaterial({ map: fadeTexture(), color: '#ffe3b0', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), [])
  const shape = useMemo(() => {
    const points: number[] = []
    const uv: number[] = []
    const k = 0.95
    for (let i = 0; i < 5; i++) {
      const z = WINDOW.z0 + 1.4 + (i / 4) * (WINDOW.z1 - WINDOW.z0 - 2.8)
      const a = [x0, WINDOW.y1 - 0.8, z] as const
      const b = [x0, WINDOW.y0 + 0.8, z] as const
      const far = (p: readonly [number, number, number]) => [p[0] + SUN[0] * k, p[1] + SUN[1] * k, p[2] + SUN[2] * k] as const
      const quad = [a, b, far(b), a, far(b), far(a)]
      const marks = [[0.1, 1], [0.9, 1], [0.9, 0], [0.1, 1], [0.9, 0], [0.1, 0]]
      quad.forEach((p, j) => {
        points.push(...p)
        uv.push(...marks[j]!)
      })
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    return g
  }, [])
  useEffect(
    () => () => {
      material.dispose()
      shape.dispose()
    },
    [material, shape],
  )
  useFrame(({ camera }) => {
    material.opacity = camera.position.x > x0 + 1 ? 0.075 * (1 - mood.night) : 0
  })
  return <mesh geometry={shape} material={material} renderOrder={3} />
}

/** Poussières qui flottent dans la lumière. */
function Dust({ count, calm }: { count: number; calm: boolean }) {
  const points = useMemo(() => {
    const at = new Float32Array(count * 3)
    const seed = new Float32Array(count)
    let s = 17
    const r = () => {
      s = (s * 1664525 + 1013904223) >>> 0
      return s / 4294967296
    }
    for (let i = 0; i < count; i++) {
      at.set([x0 + 1 + r() * 30, -5 + r() * 19, -3 + r() * 24], i * 3)
      seed[i] = r()
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(at, 3))
    g.setAttribute('seed', new THREE.BufferAttribute(seed, 1))
    return g
  }, [count])
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { time: { value: 0 }, dim: { value: 1 }, scale: { value: 1 }, dot: { value: softDot('255,255,255') } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `
          attribute float seed;
          uniform float time, scale;
          varying float glow;
          void main() {
            vec3 p = position;
            float t = time * (0.25 + seed * 0.5);
            p += vec3(sin(t * 0.7 + seed * 40.0) * 1.4, sin(t * 0.43 + seed * 91.0) * 1.8, cos(t * 0.52 + seed * 23.0) * 1.4);
            vec4 eye = modelViewMatrix * vec4(p, 1.0);
            glow = 0.35 + 0.65 * sin(t * 1.3 + seed * 60.0) * sin(t * 1.3 + seed * 60.0);
            gl_PointSize = min((0.05 + seed * 0.07) * scale / -eye.z, 36.0);
            gl_Position = projectionMatrix * eye;
          }`,
        fragmentShader: `
          uniform sampler2D dot;
          uniform float dim;
          varying float glow;
          void main() {
            gl_FragColor = vec4(1.0, 0.93, 0.8, texture2D(dot, gl_PointCoord).a * glow * dim);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
    [],
  )
  useEffect(
    () => () => {
      points.dispose()
      material.dispose()
    },
    [points, material],
  )
  useFrame(({ clock, gl, camera }) => {
    material.uniforms.time!.value = calm ? 4 : clock.elapsedTime
    material.uniforms.dim!.value = 0.6 - mood.night * 0.42
    material.uniforms.scale!.value = gl.domElement.height / Math.tan(((camera as THREE.PerspectiveCamera).fov * Math.PI) / 360) / 2
  })
  return <points geometry={points} material={material} renderOrder={4} />
}
