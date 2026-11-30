import type { Scene } from './scenes'

/**
 * Famous experiments and the models that followed them. Each one is a small, fixed-step
 * simulation that shows what the original experiment saw, or how the model works.
 */

const fmt = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : '—')
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))

/* ---------------------- 1. Cathode ray tube (Thomson, 1897) ---------------------- */

interface CrtState {
  x: number
  y: number
  vx: number
  vy: number
  trail: [number, number][]
  hit: boolean
}

const SCREEN_X = 560
const PLATE_X = 240

export const crt: Scene<CrtState> = {
  id: 'crt',
  title: 'Cathode ray tube (Thomson)',
  topic: 'Atomic history',
  blurb: 'Electrons leave a hot cathode, speed up, and fly past charged plates and a magnet. Their path bends in an electric field one way and in a magnetic field the other. From the bending, Thomson found the charge-to-mass ratio of the electron.',
  formula: 'F = q(E + v × B)     e/m ≈ 1.76 × 10¹¹ C/kg',
  controls: [
    { key: 'volts', label: 'Accelerating voltage', min: 200, max: 3000, step: 50, value: 1000, unit: 'V' },
    { key: 'E', label: 'Plate electric field', min: -3, max: 3, step: 0.1, value: 1, unit: 'units' },
    { key: 'B', label: 'Magnetic field (out of page)', min: -3, max: 3, step: 0.1, value: 0, unit: 'units' },
  ],
  create: (p) => ({ x: 60, y: 190, vx: 60 + p.volts * 0.03, vy: 0, trail: [[60, 190]], hit: false }),
  step(s, p, dt) {
    if (s.hit) return
    const inPlates = s.x > PLATE_X && s.x < PLATE_X + 120
    const Ey = inPlates ? -p.E * 90 : 0 // plates push electrons toward the top when E > 0
    const speed = Math.hypot(s.vx, s.vy)
    const ax = (p.B * s.vy * 0.6 * 60) / Math.max(1, speed) * 0.05 * 60 * 0.02
    const ay = (-p.B * s.vx * 0.6 * 60) / Math.max(1, speed) * 0.05 * 60 * 0.02 + Ey * 0.02
    s.vx += ax * dt * 60
    s.vy += ay * dt * 60
    s.x += s.vx * dt
    s.y += s.vy * dt
    if (Math.round(s.x) % 6 === 0) s.trail.push([s.x, s.y])
    if (s.x >= SCREEN_X || s.y < 10 || s.y > 370) s.hit = true
  },
  draw(ctx, s, p, _w, h) {
    ctx.strokeStyle = '#2a2b2f'
    ctx.lineWidth = 2
    ctx.strokeRect(30, 40, SCREEN_X - 30, h - 80)
    ctx.fillStyle = '#9ca3af'
    ctx.fillRect(30, 40, 16, h - 80) // cathode
    ctx.fillStyle = '#e5e7eb'
    ctx.fillRect(SCREEN_X - 6, 40, 6, h - 80) // screen
    if (Math.abs(p.E) > 0.05) {
      ctx.fillStyle = 'rgba(96,165,250,0.5)'
      ctx.fillRect(PLATE_X, 60, 120, 20)
      ctx.fillRect(PLATE_X, h - 80, 120, 20)
    }
    ctx.strokeStyle = '#5b5bf0'
    ctx.lineWidth = 2
    ctx.beginPath()
    s.trail.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)))
    ctx.stroke()
    ctx.fillStyle = '#fbbf24'
    ctx.beginPath()
    ctx.arc(s.x, s.y, 4, 0, Math.PI * 2)
    ctx.fill()
    ctx.lineWidth = 1
  },
  readouts(s, p) {
    const e_m = 1.76e11
    const dev = s.y - 190
    return [
      { label: 'Speed', value: `${fmt(Math.hypot(s.vx, s.vy), 0)} (scaled)` },
      { label: 'Spot on screen (shift)', value: `${fmt(dev, 0)} px` },
      { label: 'Electron e/m (known)', value: `${fmt(e_m / 1e11, 2)} × 10¹¹ C/kg` },
      { label: 'Field E / B', value: `${fmt(p.E, 1)} / ${fmt(p.B, 1)}` },
    ]
  },
}

/* --------------------- 2. Gold foil scattering (Rutherford, 1909) -------------------- */

interface Alpha {
  x: number
  y: number
  vx: number
  vy: number
  done: boolean
  trail: [number, number][]
}

interface FoilState {
  parts: Alpha[]
  spawned: number
  timer: number
  deflected: number
  back: number
  total: number
}

const NUC = { x: 320, y: 190 }

export const foil: Scene<FoilState> = {
  id: 'foil',
  title: 'Gold foil scattering (Rutherford)',
  topic: 'Atomic history',
  blurb: 'Alpha particles are fired at a thin gold foil. Most pass straight through, a few bend, and a very few bounce back. So the atom is mostly empty space with a small, dense, positive nucleus at the centre.',
  formula: 'Coulomb repulsion F = k·q₁q₂ / r²     most particles pass; few reflect',
  controls: [
    { key: 'K', label: 'Nucleus charge strength', min: 0, max: 900, step: 10, value: 400, unit: 'units' },
    { key: 'speed', label: 'Alpha speed', min: 40, max: 200, step: 5, value: 110, unit: 'px/s' },
  ],
  create: () => ({ parts: [], spawned: 0, timer: 0, deflected: 0, back: 0, total: 0 }),
  step(s, p, dt) {
    s.timer += dt
    if (s.timer > 0.04 && s.spawned < 400) {
      s.timer = 0
      s.spawned += 1
      const b = (Math.random() - 0.5) * 300
      s.parts.push({ x: 15, y: 190 + b, vx: p.speed, vy: 0, done: false, trail: [[15, 190 + b]] })
    }
    for (const a of s.parts) {
      if (a.done) continue
      const dx = a.x - NUC.x
      const dy = a.y - NUC.y
      const r2 = Math.max(64, dx * dx + dy * dy)
      const r = Math.sqrt(r2)
      const f = (p.K * 100) / r2
      a.vx += (f * dx / r) * dt
      a.vy += (f * dy / r) * dt
      a.x += a.vx * dt
      a.y += a.vy * dt
      if (Math.round(a.x) % 5 === 0) a.trail.push([a.x, a.y])
      if (a.x > 630 || a.x < 5 || a.y < 5 || a.y > 375) {
        a.done = true
        s.total += 1
        const angle = Math.abs(Math.atan2(a.vy, a.vx)) * (180 / Math.PI)
        if (angle > 90) s.back += 1
        if (angle > 5) s.deflected += 1
      }
    }
    if (s.parts.length > 60) s.parts = s.parts.filter((a) => !a.done || a.trail.length > 0).slice(-60)
  },
  draw(ctx, s) {
    ctx.fillStyle = 'rgba(245,158,11,0.9)'
    ctx.beginPath()
    ctx.arc(NUC.x, NUC.y, 9, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgba(31,35,48,0.12)'
    ctx.fillRect(NUC.x - 6, 20, 12, 340)
    ctx.strokeStyle = 'rgba(91,91,240,0.55)'
    ctx.lineWidth = 1.2
    for (const a of s.parts) {
      ctx.beginPath()
      a.trail.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)))
      ctx.stroke()
    }
    ctx.lineWidth = 1
  },
  readouts(s) {
    const pct = (n: number) => (s.total ? fmt((100 * n) / s.total, 1) : '0.0')
    return [
      { label: 'Alpha particles fired', value: String(s.spawned) },
      { label: 'Finished', value: String(s.total) },
      { label: 'Deflected more than 5°', value: `${s.deflected} (${pct(s.deflected)} %)` },
      { label: 'Bounced back (> 90°)', value: `${s.back} (${pct(s.back)} %)` },
    ]
  },
}

/* ------------------ 3. Nitrogen transmutation (Rutherford, 1919) ------------------- */

interface NitrogenState {
  alpha: { x: number; y: number; vx: number; vy: number; live: boolean } | null
  products: { x: number; y: number; vx: number; vy: number; kind: 'O' | 'p' }[]
  timer: number
  shots: number
  hits: number
  note: string
}

const N_THRESHOLD = 1.5 // MeV, rough Coulomb barrier for nitrogen

export const nitrogen: Scene<NitrogenState> = {
  id: 'nitrogen',
  title: 'Nitrogen gas and alpha particles (1919)',
  topic: 'Atomic history',
  blurb: 'Rutherford fired alpha particles into nitrogen gas. Sometimes a nitrogen nucleus absorbed an alpha particle and emitted a proton: the first artificial change of one element into another. A minimum energy is needed to overcome the repulsion of the nucleus.',
  formula: '¹⁴N + ⁴He → ¹⁷O + ¹H     Q = −1.19 MeV (needs energy above the barrier)',
  controls: [{ key: 'E', label: 'Alpha energy', min: 0, max: 10, step: 0.1, value: 4, unit: 'MeV' }],
  create: () => ({ alpha: null, products: [], timer: 1, shots: 0, hits: 0, note: 'Waiting for the next alpha particle…' }),
  step(s, p, dt) {
    s.timer -= dt
    if (!s.alpha && s.timer <= 0) {
      s.shots += 1
      s.timer = 1.4
      s.alpha = { x: 20, y: 190 + (Math.random() - 0.5) * 40, vx: 60 + p.E * 20, vy: 0, live: true }
    }
    if (s.alpha && s.alpha.live) {
      const a = s.alpha
      const dx = a.x - NUC.x
      const dy = a.y - NUC.y
      const r = Math.hypot(dx, dy)
      if (r < 26 && p.E >= N_THRESHOLD) {
        a.live = false
        s.hits += 1
        s.note = 'Reaction! Oxygen-17 and a proton fly apart.'
        s.products.push({ x: NUC.x, y: NUC.y, vx: -40, vy: -30, kind: 'O' })
        s.products.push({ x: NUC.x, y: NUC.y, vx: 110, vy: 40, kind: 'p' })
      } else if (r < 26) {
        a.vx = -Math.abs(a.vx) // repelled back: not enough energy
        s.note = 'Too little energy: the alpha particle bounces off.'
        a.x = NUC.x - 26 - 2
      }
      a.x += a.vx * dt
      a.y += a.vy * dt
      if (a.x > 640) s.alpha = null
      if (a.x < 0) s.alpha = null
    }
    for (const q of s.products) {
      q.x += q.vx * dt
      q.y += q.vy * dt
    }
    s.products = s.products.filter((q) => q.x > -20 && q.x < 660 && q.y > -20 && q.y < 400).slice(-40)
  },
  draw(ctx, s) {
    ctx.fillStyle = 'rgba(91,91,240,0.85)'
    ctx.beginPath()
    ctx.arc(NUC.x, NUC.y, 18, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 11px Inter, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('¹⁴N', NUC.x, NUC.y + 4)
    if (s.alpha) {
      ctx.fillStyle = '#f59e0b'
      ctx.beginPath()
      ctx.arc(s.alpha.x, s.alpha.y, 6, 0, Math.PI * 2)
      ctx.fill()
    }
    for (const q of s.products) {
      ctx.fillStyle = q.kind === 'O' ? '#22c55e' : '#ef4444'
      ctx.beginPath()
      ctx.arc(q.x, q.y, q.kind === 'O' ? 9 : 5, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.textAlign = 'start'
  },
  readouts(s, p) {
    return [
      { label: 'Alpha energy', value: `${fmt(p.E, 1)} MeV (needs ≥ ${N_THRESHOLD})` },
      { label: 'Alpha particles fired', value: String(s.shots) },
      { label: 'Transmutations (N → O)', value: String(s.hits) },
      { label: 'Event', value: s.note },
    ]
  },
}

/* --------------- 4. Beryllium gives neutrons (Chadwick, 1932) ----------------- */

interface BeState {
  alpha: { x: number; y: number; live: boolean } | null
  neutrons: { x: number; y: number; vx: number; vy: number }[]
  timer: number
  shots: number
  made: number
}

export const beryllium: Scene<BeState> = {
  id: 'beryllium',
  title: 'Beryllium gives neutrons (Chadwick)',
  topic: 'Atomic history',
  blurb: 'Alpha particles hit beryllium. The beryllium nucleus absorbs the alpha and emits a neutron, which has no charge, so it travels straight through matter. Chadwick used this to discover the neutron in 1932.',
  formula: '⁹Be + ⁴He → ¹²C + ¹n     Q = +5.7 MeV (energy is released)',
  controls: [{ key: 'E', label: 'Alpha energy', min: 1, max: 10, step: 0.1, value: 5, unit: 'MeV' }],
  create: () => ({ alpha: null, neutrons: [], timer: 0.5, shots: 0, made: 0 }),
  step(s, p, dt) {
    s.timer -= dt
    if (!s.alpha && s.timer <= 0) {
      s.shots += 1
      s.timer = 1.2
      s.alpha = { x: 20, y: 190 + (Math.random() - 0.5) * 60, live: true }
    }
    if (s.alpha && s.alpha.live) {
      s.alpha.x += (80 + p.E * 12) * dt
      if (Math.abs(s.alpha.y - NUC.y) < 18 && Math.abs(s.alpha.x - NUC.x) < 6) {
        s.alpha.live = false
        s.made += 1
        const speed = 90 + p.E * 10
        s.neutrons.push({ x: NUC.x, y: NUC.y, vx: speed, vy: (Math.random() - 0.5) * 30 })
      }
      if (s.alpha.x > 640) s.alpha = null
    }
    for (const n of s.neutrons) {
      n.x += n.vx * dt // neutral: no electric deflection
      n.y += n.vy * dt
    }
    s.neutrons = s.neutrons.filter((n) => n.x < 660).slice(-60)
  },
  draw(ctx, s) {
    ctx.fillStyle = '#4b5563'
    ctx.beginPath()
    ctx.arc(NUC.x, NUC.y, 16, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 11px Inter, sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('⁹Be', NUC.x, NUC.y + 4)
    ctx.textAlign = 'start'
    if (s.alpha) {
      ctx.fillStyle = '#f59e0b'
      ctx.beginPath()
      ctx.arc(s.alpha.x, s.alpha.y, 6, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.strokeStyle = '#1f2330'
    for (const n of s.neutrons) {
      ctx.fillStyle = '#e5e7eb'
      ctx.beginPath()
      ctx.arc(n.x, n.y, 5, 0, Math.PI * 2)
      ctx.fill()
      ctx.stroke()
    }
  },
  readouts(s, p) {
    const speed = 90 + p.E * 10
    return [
      { label: 'Alpha energy', value: `${fmt(p.E, 1)} MeV` },
      { label: 'Alpha particles fired', value: String(s.shots) },
      { label: 'Neutrons produced', value: String(s.made) },
      { label: 'Neutron speed (no charge, no bending)', value: `${fmt(speed, 0)} px/s` },
    ]
  },
}

/* ---------------- 5. Electron as a standing wave (de Broglie) ----------------- */

interface StandingState {
  t: number
}

export const standing: Scene<StandingState> = {
  id: 'standing',
  title: 'Electron as a standing wave (de Broglie)',
  topic: 'Quantum model',
  blurb: 'An electron in an atom behaves as a wave that fits exactly around its orbit. Only whole numbers of wavelengths fit, so only certain orbits are allowed. The dot shows where the electron is at each moment; the ribbon shows the wave.',
  formula: 'n·λ = 2πr     λ = h / p     (orbit length = whole number of wavelengths)',
  controls: [
    { key: 'n', label: 'Wave number n (whole wavelengths)', min: 1, max: 8, step: 1, value: 4, unit: '' },
    { key: 'amp', label: 'Wave height', min: 0, max: 30, step: 1, value: 14, unit: 'px' },
  ],
  create: () => ({ t: 0 }),
  step(s, _p, dt) {
    s.t += dt
  },
  draw(ctx, s, p, w, h) {
    const cx = w / 2
    const cy = h / 2
    const R = 120
    ctx.strokeStyle = 'rgba(31,35,48,0.15)'
    ctx.setLineDash([4, 4])
    ctx.beginPath()
    ctx.arc(cx, cy, R, 0, Math.PI * 2)
    ctx.stroke()
    ctx.setLineDash([])
    // the standing wave: radial displacement sin(nθ) oscillating in time
    ctx.strokeStyle = '#5b5bf0'
    ctx.lineWidth = 2
    ctx.beginPath()
    for (let i = 0; i <= 360; i++) {
      const th = (i * Math.PI) / 180
      const d = p.amp * Math.sin(p.n * th) * Math.cos(2 * Math.PI * 0.5 * s.t)
      const r = R + d
      const x = cx + r * Math.cos(th)
      const y = cy + r * Math.sin(th)
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
    }
    ctx.stroke()
    ctx.lineWidth = 1
    // the electron as a particle, moving round the orbit
    const phase = (s.t * 0.6) % (2 * Math.PI)
    ctx.fillStyle = '#f59e0b'
    ctx.beginPath()
    ctx.arc(cx + R * Math.cos(phase), cy + R * Math.sin(phase), 6, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#1f2330'
    ctx.font = '12px Inter, sans-serif'
    ctx.fillText('nucleus', cx - 24, cy + 4)
  },
  readouts(_s, p) {
    const R = 120
    const circ = 2 * Math.PI * R
    const lambda = circ / p.n
    return [
      { label: 'Whole wavelengths around the orbit', value: String(p.n) },
      { label: 'Wavelength (px)', value: fmt(lambda, 1) },
      { label: 'Orbit length (px)', value: fmt(circ, 1) },
      { label: 'Check n·λ = circumference', value: `${p.n} × ${fmt(lambda, 1)} = ${fmt(p.n * lambda, 1)}` },
    ]
  },
}

/* ------------------------------- 6. Bohr model (1913) ------------------------------- */

interface BohrState {
  t: number
  phase: number
  photon: { x: number; y: number; t: number; colour: string } | null
  emitted: number
}

const RYDBERG = 1.097e7 // per metre

/** Visible colour for a wavelength in nanometres (rough RGB). */
function wavelengthColour(nm: number): string {
  if (nm < 380 || nm > 750) return '#6b7280' // ultraviolet or infrared: no visible colour
  let r = 0
  let g = 0
  let b = 0
  if (nm < 440) { r = -(nm - 440) / 60; b = 1 } else if (nm < 490) { g = (nm - 440) / 50; b = 1 } else if (nm < 510) { g = 1; b = -(nm - 510) / 20 } else if (nm < 580) { r = (nm - 510) / 70; g = 1 } else if (nm < 645) { r = 1; g = -(nm - 645) / 65 } else { r = 1 }
  return `rgb(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)})`
}

const orbitR = (n: number) => 20 + 22 * (n - 1)

export const bohr: Scene<BohrState> = {
  id: 'bohr',
  title: 'Bohr model: energy levels and light',
  topic: 'Quantum model',
  blurb: 'In Bohr’s model an electron can only sit on certain orbits. When it drops from a higher orbit to a lower one, it gives off one photon with energy equal to the difference. That is why atoms emit light only at specific colours.',
  formula: 'Eₙ = −13.6 / n² eV     1/λ = R (1/n_f² − 1/n_i²)     ΔE = hf',
  controls: [
    { key: 'ni', label: 'Start orbit (n)', min: 2, max: 6, step: 1, value: 3, unit: '' },
    { key: 'nf', label: 'End orbit (n)', min: 1, max: 5, step: 1, value: 2, unit: '' },
  ],
  create: () => ({ t: 0, phase: 0, photon: null, emitted: 0 }),
  step(s, p, dt) {
    s.t += dt
    s.phase += dt * (1.2 / p.ni)
    if (s.photon) {
      s.photon.t += dt
      if (s.photon.t > 2.5) s.photon = null
    }
    if (p.nf < p.ni && s.t > 2 && !s.photon) {
      const inv = RYDBERG * (1 / (p.nf * p.nf) - 1 / (p.ni * p.ni))
      const nm = Math.abs(1 / inv) * 1e9
      s.photon = { x: 330, y: 190, t: 0, colour: wavelengthColour(nm) }
      s.emitted += 1
      s.t = 0
    }
  },
  draw(ctx, s, p, w, h) {
    const cx = 330
    const cy = 190
    for (let n = 1; n <= 6; n++) {
      ctx.strokeStyle = n === p.ni ? '#f59e0b' : n === p.nf ? '#22c55e' : 'rgba(31,35,48,0.25)'
      ctx.lineWidth = n === p.ni || n === p.nf ? 2 : 1
      ctx.beginPath()
      ctx.arc(cx, cy, orbitR(n), 0, Math.PI * 2)
      ctx.stroke()
      ctx.fillStyle = '#6b7280'
      ctx.font = '11px Inter, sans-serif'
      ctx.fillText(`n=${n}`, cx + orbitR(n) + 4, cy - 2)
    }
    ctx.lineWidth = 1
    ctx.fillStyle = '#5b5bf0'
    ctx.beginPath()
    ctx.arc(cx, cy, 10, 0, Math.PI * 2)
    ctx.fill()
    // the electron: on the start orbit until it jumps, then on the end orbit
    const electronN = s.photon ? p.nf : p.ni
    const ang = s.phase
    ctx.fillStyle = '#f59e0b'
    ctx.beginPath()
    ctx.arc(cx + orbitR(electronN) * Math.cos(ang), cy + orbitR(electronN) * Math.sin(ang), 6, 0, Math.PI * 2)
    ctx.fill()
    if (s.photon) {
      const k = s.photon.t / 2.5
      const x = s.photon.x + k * 260
      ctx.strokeStyle = s.photon.colour
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.moveTo(s.photon.x, s.photon.y - 30 * k)
      ctx.lineTo(x, s.photon.y - 30 * k)
      ctx.stroke()
      ctx.lineWidth = 1
    }
    // spectrum strip (Balmer and friends)
    const lines = [656, 486, 434, 410]
    lines.forEach((nm, i) => {
      ctx.fillStyle = wavelengthColour(nm)
      ctx.fillRect(480 + i * 36, h - 40, 28, 22)
    })
    void w
  },
  readouts(s, p) {
    const Ei = -13.6 / (p.ni * p.ni)
    const Ef = -13.6 / (p.nf * p.nf)
    const valid = p.nf < p.ni
    const inv = RYDBERG * (1 / (p.nf * p.nf) - 1 / (p.ni * p.ni))
    const lam = valid ? Math.abs(1 / inv) * 1e9 : NaN
    const series = p.nf === 1 ? 'Lyman (UV)' : p.nf === 2 ? 'Balmer (visible)' : p.nf === 3 ? 'Paschen (IR)' : 'other'
    return [
      { label: `Energy of n=${p.ni}`, value: `${fmt(Ei, 2)} eV` },
      { label: `Energy of n=${p.nf}`, value: `${fmt(Ef, 2)} eV` },
      { label: 'Photon energy ΔE', value: valid ? `${fmt(Ei - Ef, 2)} eV` : 'needs end < start' },
      { label: 'Wavelength / series', value: valid ? `${fmt(lam, 0)} nm · ${series}` : '—' },
      { label: 'Photons emitted', value: String(s.emitted) },
    ]
  },
}

/* ----------------------------- 7. Planck (1900) ------------------------------ */

interface PlanckState {
  t: number
}

const H_PLANCK = 6.626e-34
const C_LIGHT = 3e8
const K_BOLTZ = 1.381e-23

/** Planck's law: spectral radiance at wavelength λ (m) and temperature T (K). */
export function planck(lambda: number, T: number): number {
  const a = 2 * H_PLANCK * C_LIGHT * C_LIGHT / Math.pow(lambda, 5)
  const x = (H_PLANCK * C_LIGHT) / (lambda * K_BOLTZ * T)
  return a / (Math.exp(Math.min(700, x)) - 1)
}

export const planckScene: Scene<PlanckState> = {
  id: 'planck',
  title: 'Planck: quantised light (blackbody)',
  topic: 'Quantum model',
  blurb: 'A hot object glows with a spectrum that classical physics could not explain. Planck solved it by assuming light is emitted in packets (quanta) with energy E = hf. The peak moves to shorter wavelengths as the object gets hotter.',
  formula: 'B(λ,T) = 2hc² / λ⁵ · 1/(e^{hc/λkT} − 1)     E = hf     λ_max·T = 2.9 × 10⁻³ m·K',
  controls: [{ key: 'T', label: 'Temperature', min: 2000, max: 8000, step: 100, value: 5000, unit: 'K' }],
  create: () => ({ t: 0 }),
  step(s, _p, dt) {
    s.t += dt
  },
  draw(ctx, _s, p, w, h) {
    const x0 = 40
    const x1 = w - 20
    const y0 = h - 40
    const yTop = 30
    ctx.strokeStyle = '#2a2b2f'
    ctx.beginPath()
    ctx.moveTo(x0, y0)
    ctx.lineTo(x1, y0)
    ctx.moveTo(x0, y0)
    ctx.lineTo(x0, yTop)
    ctx.stroke()
    // compute the curve and its maximum
    const lam = (i: number) => (300 + (i / 300) * 2200) * 1e-9
    let peak = 0
    for (let i = 0; i <= 300; i++) peak = Math.max(peak, planck(lam(i), p.T))
    ctx.strokeStyle = '#5b5bf0'
    ctx.lineWidth = 2
    ctx.beginPath()
    for (let i = 0; i <= 300; i++) {
      const x = x0 + (i / 300) * (x1 - x0)
      const y = y0 - (planck(lam(i), p.T) / peak) * (y0 - yTop)
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
    }
    ctx.stroke()
    ctx.lineWidth = 1
    const lm = 2.898e-3 / p.T
    const px = x0 + ((lm * 1e9 - 300) / 2200) * (x1 - x0)
    ctx.setLineDash([4, 4])
    ctx.strokeStyle = '#ef4444'
    ctx.beginPath()
    ctx.moveTo(px, y0)
    ctx.lineTo(px, yTop)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = '#1f2330'
    ctx.font = '11px Inter, sans-serif'
    ctx.fillText('wavelength (300 nm → 2500 nm)', x0 + 120, y0 + 16)
  },
  readouts(_s, p) {
    const lm = 2.898e-3 / p.T
    const Ephot = (H_PLANCK * C_LIGHT) / lm / 1.602e-19
    return [
      { label: 'Temperature', value: `${fmt(p.T, 0)} K` },
      { label: 'Peak wavelength (Wien)', value: `${fmt(lm * 1e9, 0)} nm` },
      { label: 'Energy of a quantum at the peak', value: `${fmt(Ephot, 2)} eV` },
      { label: 'Quantum rule', value: 'E = hf (energy comes in packets)' },
    ]
  },
}

/* ------------------------ 8. Schrödinger: particle in a box ------------------------ */

interface SchroState {
  t: number
}

const M_E = 9.11e-31
const HBAR = 1.0546e-34
const EV = 1.602e-19

export const schrodinger: Scene<SchroState> = {
  id: 'schrodinger',
  title: 'Schrödinger: wave function in a box',
  topic: 'Quantum model',
  blurb: 'Schrödinger’s equation gives a wave function ψ for an electron. Its square |ψ|² is the probability of finding the electron at each point. Confined in a box, only certain energies are allowed, and each one has a fixed number of nodes.',
  formula: '−(ħ²/2m) ψ″ + Vψ = Eψ     ψₙ = √(2/L) sin(nπx/L)     Eₙ = n²h²/(8mL²)',
  controls: [
    { key: 'n', label: 'Quantum number n', min: 1, max: 5, step: 1, value: 2, unit: '' },
    { key: 'L', label: 'Box width', min: 0.2, max: 1, step: 0.05, value: 0.5, unit: 'nm' },
  ],
  create: () => ({ t: 0 }),
  step(s, _p, dt) {
    s.t += dt
  },
  draw(ctx, s, p, w, h) {
    const x0 = 60
    const x1 = w - 40
    const yc = h / 2 + 10
    const scale = 110
    ctx.strokeStyle = '#2a2b2f'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(x0, 40)
    ctx.lineTo(x0, h - 40)
    ctx.lineTo(x1, h - 40)
    ctx.lineTo(x1, 40)
    ctx.stroke()
    ctx.lineWidth = 1
    const N = 200
    // probability density |ψ|² (filled, stationary)
    ctx.fillStyle = 'rgba(245,158,11,0.35)'
    ctx.beginPath()
    ctx.moveTo(x0, yc)
    for (let i = 0; i <= N; i++) {
      const u = i / N
      const psi = Math.sqrt(2) * Math.sin(p.n * Math.PI * u)
      ctx.lineTo(x0 + u * (x1 - x0), yc - scale * psi * psi * 0.5)
    }
    ctx.lineTo(x1, yc)
    ctx.closePath()
    ctx.fill()
    // the wave function ψ, oscillating in time
    ctx.strokeStyle = '#5b5bf0'
    ctx.lineWidth = 2
    ctx.beginPath()
    const phase = 2 * Math.PI * 0.4 * s.t
    for (let i = 0; i <= N; i++) {
      const u = i / N
      const psi = Math.sqrt(2) * Math.sin(p.n * Math.PI * u) * Math.cos(phase)
      const x = x0 + u * (x1 - x0)
      const y = yc - scale * psi * 0.5
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
    }
    ctx.stroke()
    ctx.lineWidth = 1
    ctx.fillStyle = '#1f2330'
    ctx.font = '11px Inter, sans-serif'
    ctx.fillText('ψ (blue, oscillates)   |ψ|² (orange, probability)', x0, 30)
  },
  readouts(_s, p) {
    const L = p.L * 1e-9
    const E = (p.n * p.n * Math.pow(2 * Math.PI * HBAR, 2)) / (8 * M_E * L * L) / EV
    return [
      { label: 'Energy level Eₙ', value: `${fmt(E, 3)} eV` },
      { label: 'Nodes (zeros of ψ inside)', value: String(p.n - 1) },
      { label: 'Probability peaks', value: String(p.n === 1 ? 1 : Math.ceil(p.n / 2)) },
      { label: 'Box width', value: `${fmt(p.L, 2)} nm` },
    ]
  },
}

export const HISTORY_SCENES: Scene<any>[] = [crt, foil, nitrogen, beryllium, standing, bohr, planckScene, schrodinger]
void clamp
