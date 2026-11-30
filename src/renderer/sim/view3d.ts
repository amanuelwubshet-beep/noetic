import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import type { Params } from './scenes'

/**
 * 3D view for the Simulations section. The same physics state that drives the 2D
 * canvas is drawn here as solid objects; drag with the mouse to look around.
 */

const COLORS = {
  water: 0x60a5fa,
  block: 0xc9f26b,
  blockHeavy: 0x7c83c9,
  ball: 0x5b5bf0,
  rod: 0x2a2b2f,
  ground: 0xd6d3c9,
  red: 0xef4444,
  blue: 0x3b82f6,
  green: 0x22c55e,
  star: 0xf59e0b,
  trail: 0x5b5bf0,
  ray: 0xf59e0b,
  refracted: 0x5b5bf0,
  reflected: 0xef4444,
  energyKE: 0xf59e0b,
  energyPE: 0x5b5bf0,
  energyQ: 0xef4444,
}

export class View3D {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera: THREE.PerspectiveCamera
  readonly controls: OrbitControls
  private readonly root = new THREE.Group()

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false })
    this.renderer.setPixelRatio(window.devicePixelRatio || 1)
    this.renderer.setClearColor(0xffffff, 1)
    this.camera = new THREE.PerspectiveCamera(45, 1.6, 0.1, 200)
    this.camera.position.set(0, 4, 16)
    this.controls = new OrbitControls(this.camera, canvas)
    this.controls.enableDamping = true
    this.controls.target.set(0, 1.5, 0)
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.75))
    const sun = new THREE.DirectionalLight(0xffffff, 0.9)
    sun.position.set(6, 12, 8)
    this.scene.add(sun)
    this.scene.add(this.root)
  }

  resize(width: number, height: number) {
    this.renderer.setSize(width, height, false)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
  }

  /** Replace the objects with the ones for this frame, then draw. */
  render(build: (g: THREE.Group) => void) {
    for (const child of [...this.root.children]) {
      this.root.remove(child)
      child.traverse((o) => {
        const m = o as THREE.Mesh
        m.geometry?.dispose?.()
        const mat = m.material as THREE.Material | THREE.Material[] | undefined
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose())
        else mat?.dispose?.()
      })
    }
    const group = new THREE.Group()
    build(group)
    this.root.add(group)
    this.controls.update()
    this.renderer.render(this.scene, this.camera)
  }

  dispose() {
    this.controls.dispose()
    this.renderer.dispose()
  }
}

/* ------------------------------- helpers ------------------------------- */

function box(w: number, h: number, d: number, color: number, opacity = 1) {
  const mat = new THREE.MeshStandardMaterial({ color, transparent: opacity < 1, opacity, roughness: 0.5 })
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
}

function sphere(r: number, color: number, emissive = false) {
  const mat = emissive
    ? new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.6 })
    : new THREE.MeshStandardMaterial({ color, roughness: 0.4 })
  return new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mat)
}

function line(points: THREE.Vector3[], color: number) {
  const geo = new THREE.BufferGeometry().setFromPoints(points)
  return new THREE.Line(geo, new THREE.LineBasicMaterial({ color }))
}

function at(obj: THREE.Object3D, x: number, y: number, z = 0) {
  obj.position.set(x, y, z)
  return obj
}

/* ----------------------------- scene builders -------------------------- */

/** Scenes that have a 3D view. The others show only the 2D canvas. */
export const SUPPORTS_3D = new Set(['buoyancy', 'viscosity', 'energy', 'motion', 'reaction', 'waves', 'field', 'gas', 'orbit', 'refraction'])

/** Builds the 3D objects for one simulation. Returns false when the scene has no 3D view. */
export function build3d(id: string, s: any, p: Params, g: THREE.Group): boolean {
  switch (id) {
    case 'buoyancy': {
      const h = 1
      g.add(at(box(6, 4, 3, COLORS.water, 0.35), 0, -2, 0))
      const block = box(1.4, h, 1.4, p.objD > p.fluidD ? COLORS.blockHeavy : COLORS.block)
      g.add(at(block, 0, s.z - h / 2, 0))
      g.add(at(box(7, 0.1, 4, 0xe5e7eb), 0, -4.05, 0))
      return true
    }
    case 'viscosity': {
      const depth = 8
      g.add(at(box(6, depth, 3, COLORS.water, 0.4), 0, -depth / 2, 0))
      const y = -(s.y / 20) * depth
      g.add(at(sphere(0.45, COLORS.ball), 0, y, 0))
      return true
    }
    case 'energy': {
      const pivot = new THREE.Vector3(0, 4, 0)
      const L = 2.2 * (p.len / 2)
      const bx = pivot.x + L * Math.sin(s.th)
      const by = pivot.y - L * Math.cos(s.th)
      g.add(line([pivot, new THREE.Vector3(bx, by, 0)], COLORS.rod))
      g.add(at(sphere(0.35, COLORS.ball), bx, by, 0))
      g.add(at(sphere(0.12, COLORS.rod), pivot.x, pivot.y, 0))
      // energy bars
      const ke = 0.5 * (p.len * s.w) * (p.len * s.w)
      const pe = 9.8 * p.len * (1 - Math.cos(s.th))
      const total = Math.max(1, ke + pe + s.heat)
      const bars = [
        { v: ke, c: COLORS.energyKE },
        { v: pe, c: COLORS.energyPE },
        { v: s.heat, c: COLORS.energyQ },
      ]
      bars.forEach((b, i) => {
        const hh = (b.v / total) * 6
        g.add(at(box(0.6, Math.max(0.02, hh), 0.6, b.c), 4 + i * 1, hh / 2, 0))
      })
      g.add(at(box(0.1, 0.1, 0.1, 0x000000), 0, 0, 0))
      return true
    }
    case 'motion': {
      g.add(at(box(40, 0.2, 10, COLORS.ground), 0, -0.1, 0))
      const sc = 0.03
      const pts = (s.trail as [number, number][]).map(([x, y]) => new THREE.Vector3(x * sc, y * sc, 0))
      if (pts.length > 1) g.add(line(pts, COLORS.trail))
      g.add(at(sphere(0.3, COLORS.ball), s.x * sc, Math.max(0.3, s.y * sc + 0.3), 0))
      return true
    }
    case 'reaction': {
      g.add(at(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(6, 6, 6)), new THREE.LineBasicMaterial({ color: 0x9ca3af })), 0, 3, 0))
      for (const q of s.ps as { x: number; y: number; kind: string; color: string }[]) {
        g.add(at(sphere(0.14, new THREE.Color(q.color).getHex()), (q.x - 0.5) * 6, (q.y - 0.5) * 6 + 3, ((q.x * 7 + q.y * 13) % 1 - 0.5) * 0.6))
      }
      for (const pf of (s.puffs ?? []) as { x: number; y: number; age: number; kind: string }[]) {
        const fade = Math.max(0, 1 - pf.age / 2.5)
        const pos = new THREE.Vector3((pf.x - 0.5) * 6, (pf.y - 0.5) * 6 + 3, 0)
        if (pf.kind === 'heat') {
          const m = new THREE.Mesh(new THREE.SphereGeometry(0.3 + pf.age * 0.35, 16, 12), new THREE.MeshBasicMaterial({ color: COLORS.reflected, transparent: true, opacity: 0.3 * fade }))
          m.position.copy(pos)
          g.add(m)
        } else {
          const flake = line([pos.clone().add(new THREE.Vector3(-0.25, 0, 0)), pos.clone().add(new THREE.Vector3(0.25, 0, 0))], 0x38bdf8)
          const flake2 = line([pos.clone().add(new THREE.Vector3(0, -0.25, 0)), pos.clone().add(new THREE.Vector3(0, 0.25, 0))], 0x38bdf8)
          g.add(flake)
          g.add(flake2)
        }
      }
      return true
    }
    case 'waves': {
      const seg = 60
      const geo = new THREE.PlaneGeometry(12, 8, seg, seg / 2)
      geo.rotateX(-Math.PI / 2)
      const pos = geo.attributes.position as THREE.BufferAttribute
      const lambda = 110 / p.freq
      const k = (2 * Math.PI) / lambda
      const omega = 2 * Math.PI * p.freq
      const gap = p.gap / 40 // 2D px to 3D units (scaled)
      const t = s.t as number
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i)
        const z = pos.getZ(i)
        const r1 = Math.hypot(x - -gap / 2, z)
        const r2 = Math.hypot(x - gap / 2, z)
        const y = (p.amp * (Math.sin(k * r1 * 40 * 0.1 - omega * t) + Math.sin(k * r2 * 40 * 0.1 - omega * t))) / 2
        pos.setY(i, y * 0.8)
      }
      geo.computeVertexNormals()
      const mat = new THREE.MeshStandardMaterial({ color: COLORS.water, side: THREE.DoubleSide, roughness: 0.3 })
      g.add(new THREE.Mesh(geo, mat))
      return true
    }
    case 'field': {
      const x1 = -p.sep / 80
      const x2 = p.sep / 80
      g.add(at(sphere(0.4, p.q1 >= 0 ? COLORS.red : COLORS.blue), x1, 0, 0))
      g.add(at(sphere(0.4, p.q2 >= 0 ? COLORS.red : COLORS.blue), x2, 0, 0))
      const field = (x: number, y: number) => {
        let ex = 0
        let ey = 0
        for (const [qx, q] of [[x1, p.q1], [x2, p.q2]] as const) {
          const dx = x - qx
          const dy = y - 0
          const r2 = Math.max(0.2, dx * dx + dy * dy)
          const r = Math.sqrt(r2)
          ex += (q * dx) / (r2 * r)
          ey += (q * dy) / (r2 * r)
        }
        return new THREE.Vector3(ex, ey, 0)
      }
      for (let i = -5; i <= 5; i++) {
        for (let j = -3; j <= 3; j++) {
          const pos = new THREE.Vector3(i * 1.2, j * 1.2, 0)
          const v = field(pos.x, pos.y)
          const m = v.length()
          if (m < 1e-6) continue
          const len = Math.min(1.2, 0.3 + 2 * Math.sqrt(m))
          g.add(new THREE.ArrowHelper(v.clone().normalize(), pos, len, 0x5b5bf0, 0.2, 0.12))
        }
      }
      return true
    }
    case 'gas': {
      const w = p.width / 40
      g.add(at(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(w, 7, 3)), new THREE.LineBasicMaterial({ color: 0x2a2b2f })), 0, 3.5, 0))
      for (const q of s.ps as { x: number; y: number }[]) {
        g.add(at(sphere(0.1, COLORS.ball), (q.x - 20 - (p.width - 40) / 2) / 40 * 1.0 * (w / ((p.width - 40) / 40)) * 0.95, 3.5 - (q.y - 160) / 40, 0))
      }
      return true
    }
    case 'orbit': {
      g.add(at(sphere(0.9, COLORS.star, true), 0, 0, 0))
      const k = 0.01
      const pts = (s.trail as [number, number][]).map(([x, y]) => new THREE.Vector3(x * k, 0, y * k))
      if (pts.length > 1) g.add(line(pts, COLORS.trail))
      g.add(at(sphere(0.3, COLORS.ball), s.x * k, 0, s.y * k))
      return true
    }
    case 'refraction': {
      g.add(at(box(8, 0.05, 4, 0xe5e7eb), 0, 0, 0))
      g.add(at(box(8, 3, 4, COLORS.water, 0.25), 0, -1.5, 0))
      const th1 = (p.inc * Math.PI) / 180
      const ratio = Math.sin(th1) / p.n2
      const L = 4
      const start = new THREE.Vector3(-L * Math.sin(th1), L * Math.cos(th1), 0)
      g.add(line([start, new THREE.Vector3(0, 0, 0)], COLORS.ray))
      if (Math.abs(ratio) <= 1) {
        const th2 = Math.asin(ratio)
        const end = new THREE.Vector3(L * Math.sin(th2), -L * Math.cos(th2), 0)
        g.add(line([new THREE.Vector3(0, 0, 0), end], COLORS.refracted))
      } else {
        const end = new THREE.Vector3(L * Math.sin(th1), L * Math.cos(th1), 0)
        g.add(line([new THREE.Vector3(0, 0, 0), end], COLORS.reflected))
      }
      return true
    }
    default:
      return false
  }
}
