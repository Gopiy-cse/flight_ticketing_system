<template>
  <div ref="container" class="viewer" :class="{ pov: mode === 'pov', 'fs-fake': fakeFs }">
    <canvas ref="canvas"></canvas>
    <div class="overlay">
      <button v-if="mode === 'pov'" class="btn-exit-pov" @click="$emit('exit-pov')">
        ← Plane view
      </button>
      <div class="legend" v-else>
        <span class="leg-item"><span class="dot gold"></span>Business</span>
        <span class="leg-item"><span class="dot blue"></span>Economy</span>
      </div>
      <button v-if="mode !== 'pov' && seats.length" class="btn-exit-pov" @click="$emit('enter-pov')">
        Seat POV →
      </button>
      <div v-if="mode === 'pov' && selectedSeat" class="seat-switch">
        <button class="sw-btn" aria-label="Previous seat" @click="stepSeat(-1)">‹</button>
        <select
          class="sw-select"
          aria-label="View from seat"
          :value="selectedSeat.seat_number"
          @change="pickSeat($event.target.value)"
        >
          <optgroup v-for="g in seatGroups" :key="g.label" :label="g.label">
            <option v-for="s in g.seats" :key="s.seat_number" :value="s.seat_number">
              Seat {{ s.seat_number }}{{ statusTag(s) }}
            </option>
          </optgroup>
        </select>
        <button class="sw-btn" aria-label="Next seat" @click="stepSeat(1)">›</button>
      </div>
    </div>
    <div class="look-hint">
      {{ mode === 'pov' ? 'Drag to look around 360° · scroll or pinch to zoom' : 'Drag to rotate · scroll or pinch to zoom' }}
    </div>
    <div class="view-ctrls">
      <button class="vc-btn" title="Zoom in" aria-label="Zoom in" @click="zoomBy(0.8)">
        <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>
      </button>
      <button class="vc-btn" title="Zoom out" aria-label="Zoom out" @click="zoomBy(1.25)">
        <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path d="M5 12h14"/></svg>
      </button>
      <button class="vc-btn" title="Reset view" aria-label="Reset view" @click="resetView">
        <svg width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>
      </button>
      <button
        class="vc-btn"
        :title="isFs ? 'Exit full screen' : 'Full screen'"
        :aria-label="isFs ? 'Exit full screen' : 'Full screen'"
        @click="toggleFullscreen"
      >
        <svg v-if="!isFs" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>
        <svg v-else width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path d="M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5"/></svg>
      </button>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

const props = defineProps({
  seats:        { type: Array,  default: () => [] },
  selectedSeat: { type: Object, default: null },
  mode:         { type: String, default: 'exterior' },
})
const emit = defineEmits(['exit-pov', 'enter-pov', 'pick-seat'])

const container = ref(null)
const canvas    = ref(null)

// Seat switcher: every seat can be viewed, whatever its status
const seatOrder = computed(() => [...props.seats].sort((a, b) => a.row - b.row || a.col.localeCompare(b.col)))
const seatGroups = computed(() => [
  { label: 'Business', seats: seatOrder.value.filter(s => s.seat_class === 'business') },
  { label: 'Economy',  seats: seatOrder.value.filter(s => s.seat_class !== 'business') },
])
const statusTag = s => (s.status === 'booked' ? ' · booked' : s.status === 'held' ? ' · on hold' : '')

function pickSeat(seatNumber) {
  const s = seatOrder.value.find(x => x.seat_number === seatNumber)
  if (s) emit('pick-seat', s)
}
function stepSeat(dir) {
  const list = seatOrder.value
  if (!list.length) return
  const i = list.findIndex(s => s.seat_number === props.selectedSeat?.seat_number)
  emit('pick-seat', list[(i + dir + list.length) % list.length])
}

let renderer, scene, camera, controls, animId, roRef, clock, pmrem
let planeGroup, extLights, sky, skyDome, cloudDeck, cabinGroup
const cloudPuffs = []
let extFog
// The passenger's own seat back sits just behind the eye and fills the view when turning around,
// so it is hidden in POV. ownSeats: 'economy' and each business column → { meshes, matrices }.
const ownSeats = {}
let hiddenOwn = null // { own, idx } currently hidden
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0)
const beacons = []
const strobes = []
const textures = []

// ── Shared helpers ──────────────────────────────────────────────────────

const std = (color, roughness = 0.6, metalness = 0, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra })

const RB = (w, h, d, r = 0.03, seg = 2) =>
  new RoundedBoxGeometry(w, h, d, seg, Math.min(r, Math.min(w, h, d) * 0.49))

function rng(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function canvasTex(w, h, draw, { srgb = true, repeat } = {}) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping
    t.repeat.set(repeat[0], repeat[1])
  }
  textures.push(t)
  return t
}

function smooth(g) {
  g.deleteAttribute('normal')
  g.deleteAttribute('uv')
  const m = mergeVertices(g, 1e-4)
  m.computeVertexNormals()
  return m
}

function rrShape(w, h, r, Kind = THREE.Shape) {
  const s = new Kind()
  const x = -w / 2, y = -h / 2
  s.moveTo(x + r, y)
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r)
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h)
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r)
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y)
  return s
}

// Groups many small geometries per material key, then emits one (instanced) mesh per key.
class PartSet {
  constructor() { this.b = {} }
  addM(key, geom, matrix) {
    const g = geom.index ? geom.toNonIndexed() : geom.clone()
    g.applyMatrix4(matrix)
    ;(this.b[key] ||= []).push(g)
  }
  add(key, geom, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1] } = {}) {
    const [rx, ry, rz, order = 'XYZ'] = r
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3(...p),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, order)),
      new THREE.Vector3(...s),
    )
    this.addM(key, geom, m)
  }
  build(mats, matrices) {
    const grp = new THREE.Group()
    for (const [key, list] of Object.entries(this.b)) {
      const geo = mergeGeometries(list)
      let mesh
      if (matrices) {
        mesh = new THREE.InstancedMesh(geo, mats[key], matrices.length)
        matrices.forEach((mt, i) => mesh.setMatrixAt(i, mt))
        mesh.instanceMatrix.needsUpdate = true
        mesh.computeBoundingSphere()
      } else {
        mesh = new THREE.Mesh(geo, mats[key])
      }
      mesh.name = key
      grp.add(mesh)
    }
    return grp
  }
}

const mtx = (x, y, z, ry = 0) => new THREE.Matrix4().compose(
  new THREE.Vector3(x, y, z),
  new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)),
  new THREE.Vector3(1, 1, 1),
)

// Point at distance d along a backrest tilted by th from pivot (px,py), offset n along its front normal.
function along(px, py, th, d, n) {
  return [px - d * Math.sin(th) + n * Math.cos(th), py + d * Math.cos(th) + n * Math.sin(th)]
}

// ── Exterior aircraft ────────────────────────────────────────────────────

const X_TAIL = -15.5, X_NOSE = 21.5, FR = 1.5

function fuseR(x) {
  if (x > 15.5) {
    const t = Math.min(1, (x - 15.5) / (X_NOSE - 15.5))
    return FR * Math.pow(Math.max(0, 1 - Math.pow(t, 2.4)), 0.55)
  }
  if (x < -7) {
    const t = Math.min(1, (-7 - x) / (-7 - X_TAIL))
    return FR * (1 - 0.78 * Math.pow(t, 1.5))
  }
  return FR
}
// Nose droop and tail upsweep: keeps the crown line flat while the belly rises aft.
function fuseYOff(x) {
  if (x > 15.5) { const t = (x - 15.5) / (X_NOSE - 15.5); return -0.32 * t * t }
  if (x < -7) return (FR - fuseR(x)) * 0.9
  return 0
}

function paintLivery(ctx, W, H, glow) {
  const X = x => (x - X_TAIL) / (X_NOSE - X_TAIL) * W
  const Y = (side, h) => {
    const a = Math.asin(Math.max(-1, Math.min(1, h))) / (2 * Math.PI)
    return side > 0 ? (0.25 + a) * H : (0.75 - a) * H
  }
  const poly = (side, pts) => {
    ctx.beginPath()
    pts.forEach(([x, h], i) => (i ? ctx.lineTo(X(x), Y(side, h)) : ctx.moveTo(X(x), Y(side, h))))
    ctx.closePath()
  }
  const sides = [1, -1]

  if (glow) {
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H)
  } else {
    ctx.fillStyle = '#f4f6f8'; ctx.fillRect(0, 0, W, H)
    for (const side of sides) {
      ctx.fillStyle = '#cdd3da'
      poly(side, [[X_TAIL, -1], [X_NOSE, -1], [X_NOSE, -0.5], [X_TAIL, -0.5]]); ctx.fill()
      // Cheatline: navy band with a thin red pinstripe, sweeping down at the nose
      ctx.fillStyle = '#1b2f6e'
      poly(side, [[-13.2, -0.02], [17.6, -0.02], [19.9, -0.32], [19.6, -0.38], [17.4, -0.2], [-13.2, -0.2]]); ctx.fill()
      ctx.fillStyle = '#d7192f'
      poly(side, [[-13.2, -0.25], [17.2, -0.25], [19.3, -0.45], [19.0, -0.5], [17.0, -0.31], [-13.2, -0.31]]); ctx.fill()
    }
  }

  // Cabin windows (glow map tints business gold and economy blue)
  for (let x = 12.6; x > -13.0; x -= 0.6) {
    if (x < -10.9 && x > -12.6) continue
    const biz = x > 5.4
    for (const side of sides) {
      const cx = X(x), cy = Y(side, 0.3)
      ctx.beginPath(); ctx.roundRect(cx - 12, cy - 16.5, 24, 33, 10)
      if (glow) ctx.fillStyle = biz ? '#ffc65a' : '#5da8ff'
      else ctx.fillStyle = biz ? '#3a2e1a' : '#1a2636'
      ctx.fill()
      if (!glow) { ctx.strokeStyle = '#8f99a5'; ctx.lineWidth = 2; ctx.stroke() }
    }
  }
  if (glow) return

  // Doors and overwing exits
  const door = (side, x, w, h0, h1) => {
    const a = Y(side, h0), b = Y(side, h1)
    ctx.beginPath(); ctx.roundRect(X(x - w / 2), Math.min(a, b), X(x + w / 2) - X(x - w / 2), Math.abs(b - a), 12)
    ctx.strokeStyle = '#97a1ac'; ctx.lineWidth = 3; ctx.stroke()
  }
  for (const side of sides) {
    door(side, 17.3, 0.75, -0.62, 0.62)
    door(side, -11.75, 0.75, -0.62, 0.62)
    door(side, -1.2, 0.48, 0.02, 0.56)
    door(side, -1.8, 0.48, 0.02, 0.56)
    for (const x of [17.3, -11.75]) {
      const cy = Y(side, 0.3)
      ctx.beginPath(); ctx.roundRect(X(x) - 10, cy - 14, 20, 28, 9)
      ctx.fillStyle = '#1a2636'; ctx.fill()
    }
  }

  // Flight deck glazing
  ctx.fillStyle = '#121a24'
  for (const side of sides) {
    poly(side, [[20.25, 0.36], [20.95, 0.42], [20.85, 0.86], [20.2, 0.78]]); ctx.fill()
    poly(side, [[19.65, 0.34], [20.12, 0.36], [20.08, 0.76], [19.62, 0.7]]); ctx.fill()
    poly(side, [[19.15, 0.38], [19.52, 0.36], [19.5, 0.62], [19.15, 0.62]]); ctx.fill()
  }

  // Titles (canvas is flipped on one side and mirrored on the other by the UV layout)
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  for (const side of sides) {
    ctx.save()
    ctx.translate(X(9.2), Y(side, 0.66))
    ctx.scale(side > 0 ? 1 : -1, side > 0 ? -1 : 1)
    ctx.font = 'italic 900 84px "Segoe UI", "Arial Black", Arial, sans-serif'
    ctx.fillStyle = '#d7192f'
    ctx.fillText('AIR INDIA', 0, 0)
    ctx.restore()

    ctx.save()
    ctx.translate(X(-12.7), Y(side, 0.42))
    ctx.scale(side > 0 ? 1 : -1, side > 0 ? -1 : 1)
    ctx.font = '600 26px Arial, sans-serif'
    ctx.fillStyle = '#5b6470'
    ctx.fillText('VT-AXB', 0, 0)
    ctx.restore()
  }
}

// Fin texture covers shape coords x∈[-16,-7.6], y∈[-0.5,5.3] at 100 px/unit.
function paintFin(ctx, W, H) {
  const P = (x, y) => [(x + 16) * 100, (5.3 - y) * 100]
  const g = ctx.createLinearGradient(0, H, 0, 0)
  g.addColorStop(0, '#c8102e'); g.addColorStop(1, '#a00a24')
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)

  ctx.fillStyle = '#f4f6f8'
  ctx.beginPath()
  ;[[-7.6, -0.5], [-7.6, 0.1], [-11.2, 1.25], [-11.8, 0.6], [-12.5, -0.5]].forEach(([x, y], i) => {
    const [px, py] = P(x, y); i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)
  })
  ctx.closePath(); ctx.fill()

  // Rudder hinge line
  ctx.strokeStyle = 'rgba(80,0,15,0.55)'; ctx.lineWidth = 3
  ctx.beginPath(); ctx.moveTo(...P(-14.45, 0.2)); ctx.lineTo(...P(-14.95, 4.95)); ctx.stroke()

  // Konark wheel emblem
  const [cx, cy] = P(-13.0, 2.75)
  ctx.save(); ctx.translate(cx, cy)
  ctx.strokeStyle = '#f6b221'; ctx.fillStyle = '#f6b221'
  ctx.lineWidth = 12; ctx.beginPath(); ctx.arc(0, 0, 92, 0, Math.PI * 2); ctx.stroke()
  ctx.lineWidth = 5;  ctx.beginPath(); ctx.arc(0, 0, 62, 0, Math.PI * 2); ctx.stroke()
  ctx.lineWidth = 3.5
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * 15, Math.sin(a) * 15); ctx.lineTo(Math.cos(a) * 62, Math.sin(a) * 62); ctx.stroke()
  }
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    ctx.beginPath(); ctx.arc(Math.cos(a) * 77, Math.sin(a) * 77, 6, 0, Math.PI * 2); ctx.fill()
  }
  ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI * 2); ctx.fill()
  ctx.restore()
}

function wingLikeGeom(shape, side, depth, bevel, span, taper) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 10,
  })
  g.translate(0, 0, -depth / 2)
  g.rotateX(side * Math.PI / 2)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const k = 1 - taper * Math.min(1, Math.abs(p.getZ(i)) / span)
    p.setY(i, p.getY(i) * k)
  }
  return smooth(g)
}

function buildEngine(mat) {
  const e = new THREE.Group()

  const prof = [[0.58, -0.45], [0.6, -0.15], [0.63, -0.03], [0.68, 0], [0.74, -0.03], [0.79, -0.25],
    [0.81, -0.8], [0.8, -1.8], [0.74, -2.6], [0.62, -3.1], [0.56, -3.25]].map(([r, y]) => new THREE.Vector2(r, y))
  const ng = new THREE.LatheGeometry(prof, 56)
  ng.rotateZ(-Math.PI / 2)
  const p = ng.attributes.position
  for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.35) p.setY(i, -0.35 + (p.getY(i) + 0.35) * 0.82)
  ng.computeVertexNormals()
  e.add(new THREE.Mesh(ng, mat.nacelle))

  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.67, 0.045, 12, 56), mat.lip)
  lip.rotation.y = Math.PI / 2; lip.position.x = -0.01
  e.add(lip)

  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.6, 40), mat.dark)
  disc.rotation.y = Math.PI / 2; disc.position.x = -0.44
  e.add(disc)

  const blades = []
  for (let k = 0; k < 24; k++) {
    const b = new THREE.BoxGeometry(0.1, 0.42, 0.012)
    b.rotateY(0.55); b.translate(0, 0.37, 0); b.rotateX((k / 24) * Math.PI * 2)
    blades.push(b)
  }
  const fan = new THREE.Mesh(mergeGeometries(blades), mat.fan)
  fan.position.x = -0.36
  e.add(fan)

  const spin = new THREE.LatheGeometry(
    [[0.2, 0], [0.18, 0.1], [0.12, 0.22], [0.05, 0.29], [0, 0.31]].map(([r, y]) => new THREE.Vector2(r, y)), 32)
  spin.rotateZ(-Math.PI / 2)
  const spinner = new THREE.Mesh(spin, mat.lip)
  spinner.position.x = -0.42
  e.add(spinner)

  const core = new THREE.LatheGeometry(
    [[0.56, -3.0], [0.52, -3.5], [0.42, -4.05]].map(([r, y]) => new THREE.Vector2(r, y)), 40)
  core.rotateZ(-Math.PI / 2)
  e.add(new THREE.Mesh(core, mat.core))
  const plug = new THREE.LatheGeometry(
    [[0.34, -3.95], [0.22, -4.4], [0, -4.8]].map(([r, y]) => new THREE.Vector2(r, y)), 32)
  plug.rotateZ(-Math.PI / 2)
  e.add(new THREE.Mesh(plug, mat.core))

  const ps = new THREE.Shape()
  ps.moveTo(-0.9, 0.62); ps.lineTo(-3.9, 0.62); ps.lineTo(-4.7, 1.25); ps.lineTo(-1.7, 1.55); ps.lineTo(-0.5, 1.3); ps.closePath()
  const pg = new THREE.ExtrudeGeometry(ps, { depth: 0.18, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 3 })
  pg.translate(0, 0, -0.09)
  e.add(new THREE.Mesh(smooth(pg), mat.wing))

  e.scale.setScalar(0.9)
  return e
}

function buildPlane() {
  planeGroup = new THREE.Group()

  const livery = canvasTex(4096, 1024, (c, w, h) => paintLivery(c, w, h, false))
  const glow   = canvasTex(4096, 1024, (c, w, h) => paintLivery(c, w, h, true))
  const finTex = canvasTex(840, 580, paintFin)
  finTex.repeat.set(1 / 8.4, 1 / 5.8)
  finTex.offset.set(16 / 8.4, 0.5 / 5.8)

  const mat = {
    body:    new THREE.MeshStandardMaterial({ map: livery, emissiveMap: glow, emissive: 0xffffff, emissiveIntensity: 1.1, metalness: 0.3, roughness: 0.35 }),
    fin:     new THREE.MeshStandardMaterial({ map: finTex, metalness: 0.2, roughness: 0.38 }),
    wing:    std(0xd3d9e0, 0.42, 0.55),
    belly:   std(0xc9cfd7, 0.5, 0.4),
    nacelle: std(0xeef1f4, 0.32, 0.35, { side: THREE.DoubleSide }),
    lip:     std(0xd0d5db, 0.18, 1.0),
    core:    std(0x6c737b, 0.35, 0.85, { side: THREE.DoubleSide }),
    fan:     std(0x2a2e34, 0.35, 0.8),
    dark:    std(0x0d1116, 0.5, 0.2, { side: THREE.DoubleSide }),
  }

  // ── Fuselage: lathe-turned profile with painted livery ──
  const pts = []
  for (let i = 0; i <= 200; i++) {
    const x = X_TAIL + (X_NOSE - X_TAIL) * (i / 200)
    pts.push(new THREE.Vector2(fuseR(x), x))
  }
  const fg = new THREE.LatheGeometry(pts, 128, Math.PI / 2) // seam along the belly
  fg.rotateZ(-Math.PI / 2)
  const fp = fg.attributes.position
  for (let i = 0; i < fp.count; i++) fp.setY(i, fp.getY(i) + fuseYOff(fp.getX(i)))
  const fuv = fg.attributes.uv
  for (let i = 0; i < fuv.count; i++) fuv.setXY(i, fuv.getY(i), fuv.getX(i))
  planeGroup.add(new THREE.Mesh(fg, mat.body))

  // APU exhaust
  const apu = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.33, 0.35, 24, 1, true), mat.core)
  apu.rotation.z = Math.PI / 2
  apu.position.set(-15.6, fuseYOff(X_TAIL), 0)
  planeGroup.add(apu)

  // Wing-to-body fairing
  const fair = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20), mat.belly)
  fair.scale.set(4.4, 0.62, 1.45); fair.position.set(-0.6, -1.08, 0)
  planeGroup.add(fair)

  // ── Wings, winglets, flap-track fairings ──
  const wingShape = new THREE.Shape()
  wingShape.moveTo(1.8, 0); wingShape.lineTo(-5.05, 14.7)
  wingShape.quadraticCurveTo(-5.75, 14.85, -6.45, 14.7)
  wingShape.lineTo(-3.75, 4.3); wingShape.lineTo(-3.75, 0); wingShape.closePath()

  const wlShape = new THREE.Shape()
  wlShape.moveTo(-5.1, 0); wlShape.lineTo(-6.85, 2.05)
  wlShape.quadraticCurveTo(-7.15, 2.25, -7.45, 2.1); wlShape.lineTo(-6.45, 0); wlShape.closePath()
  const wlGeom = new THREE.ExtrudeGeometry(wlShape, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 3 })
  wlGeom.translate(0, 0, -0.03)
  const winglet = smooth(wlGeom)

  const teX = s => (s < 4.3 ? -3.75 : -3.75 - ((s - 4.3) / (14.7 - 4.3)) * 2.7)
  const flapFair = new THREE.CapsuleGeometry(0.11, 1.3, 6, 14)
  flapFair.rotateZ(Math.PI / 2)

  for (const side of [1, -1]) {
    const wg = new THREE.Group()
    wg.add(new THREE.Mesh(wingLikeGeom(wingShape, side, 0.16, 0.08, 14.7, 0.6), mat.wing))

    const wl = new THREE.Mesh(winglet, mat.wing)
    wl.position.set(0, 0.02, side * 14.72); wl.rotation.x = side * 0.14
    wg.add(wl)

    for (const s of [3.2, 7.2, 10.6]) {
      const f = new THREE.Mesh(flapFair, mat.wing)
      f.position.set(teX(s) - 0.15, -0.2, side * s); f.scale.y = 1.3
      wg.add(f)
    }

    const nav = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 8),
      new THREE.MeshBasicMaterial({ color: side > 0 ? 0x22ff66 : 0xff2233 }))
    nav.position.set(-5.9, 0.06, side * 14.86)
    wg.add(nav)
    const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }))
    strobe.position.set(-6.25, 0.06, side * 14.88)
    wg.add(strobe); strobes.push(strobe)

    wg.position.set(0.3, -0.82, side * 1.0)
    wg.rotation.x = -side * 0.1
    planeGroup.add(wg)

    const eng = buildEngine(mat)
    eng.position.set(2.7, -1.72, side * 5.0)
    planeGroup.add(eng)
  }

  // ── Empennage ──
  const fin = new THREE.Shape()
  fin.moveTo(-8.0, -0.3); fin.lineTo(-8.0, 0)
  fin.quadraticCurveTo(-10.6, 0.35, -11.6, 1.6)
  fin.lineTo(-14.0, 5.0)
  fin.quadraticCurveTo(-14.8, 5.12, -15.55, 5.0)
  fin.lineTo(-15.1, 1.2); fin.lineTo(-14.9, -0.3); fin.closePath()
  const finGeom = new THREE.ExtrudeGeometry(fin, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 3, curveSegments: 16 })
  finGeom.translate(0, 0, -0.1)
  const finMesh = new THREE.Mesh(finGeom, mat.fin)
  finMesh.position.y = 1.3
  planeGroup.add(finMesh)

  const hs = new THREE.Shape()
  hs.moveTo(-12.4, 0); hs.lineTo(-15.0, 5.6)
  hs.quadraticCurveTo(-15.45, 5.7, -15.9, 5.6); hs.lineTo(-15.25, 0); hs.closePath()
  for (const side of [1, -1]) {
    const h = new THREE.Mesh(wingLikeGeom(hs, side, 0.1, 0.04, 5.6, 0.5), mat.wing)
    h.position.set(0, 0.72, side * 0.3); h.rotation.x = -side * 0.12
    planeGroup.add(h)
  }

  // Antennas, beacons, tail strobe
  for (const [x, y, rz] of [[6.5, 1.6, -0.3], [-3.5, 1.6, -0.3], [8, -1.6, 0.3]]) {
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.25, 0.03), mat.wing)
    a.position.set(x, y, 0); a.rotation.z = rz
    planeGroup.add(a)
  }
  for (const [x, y] of [[3, 1.53], [2, -1.53]]) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff2a2a }))
    b.position.set(x, y, 0)
    planeGroup.add(b); beacons.push(b)
  }
  const tailStrobe = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }))
  tailStrobe.position.set(-15.8, fuseYOff(X_TAIL) + 0.2, 0)
  planeGroup.add(tailStrobe); strobes.push(tailStrobe)

  scene.add(planeGroup)
  buildSky()
}

// ── Daytime sky: gradient dome, cloud deck below and drifting cloud puffs ──

const SUN_DIR = new THREE.Vector3(25, 30, 20).normalize() // matches the sun light
const HAZE = 0xd3e2f2 // horizon colour, shared by the dome and the fog so distance blends into sky

function buildSky() {
  sky = new THREE.Group()

  // The dome follows the camera (see animate) so it never clips, whatever the zoom
  skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(450, 48, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false,
      uniforms: {
        sunDir:  { value: SUN_DIR },
        zenith:  { value: new THREE.Color(0x2a66d0) },
        mid:     { value: new THREE.Color(0x7fb4ec) },
        horizon: { value: new THREE.Color(HAZE) },
        below:   { value: new THREE.Color(0xb7c9df) },
      },
      vertexShader: /* glsl */`
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 sunDir, zenith, mid, horizon, below;
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;
          vec3 col = mix(horizon, mid, smoothstep(-0.02, 0.1, h));
          col = mix(col, zenith, smoothstep(0.1, 0.6, h));
          col = mix(col, below, smoothstep(0.0, -0.35, h));
          float s = max(dot(d, sunDir), 0.0);
          col += vec3(1.0, 0.93, 0.78) * (pow(s, 900.0) * 2.0 + pow(s, 12.0) * 0.22);
          gl_FragColor = vec4(col, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  )
  skyDome.renderOrder = -1
  sky.add(skyDome)

  // Cloud deck far below for a sense of altitude
  const cloudTex = canvasTex(512, 512, (ctx, w, h) => {
    const r = rng(7)
    for (let i = 0; i < 70; i++) {
      const x0 = r() * w, y0 = r() * h, rad = 30 + r() * 80
      // Draw each puff wrapped across the edges so the repeated texture has no seams
      for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
        const x = x0 + ox, y = y0 + oy
        if (x + rad < 0 || x - rad > w || y + rad < 0 || y - rad > h) continue
        const g = ctx.createRadialGradient(x, y, 0, x, y, rad)
        g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)')
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill()
      }
    }
  }, { repeat: [7, 7] })
  cloudDeck = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200),
    new THREE.MeshBasicMaterial({ map: cloudTex, color: 0xf4f8ff, transparent: true, opacity: 0.95, depthWrite: false }))
  cloudDeck.rotation.x = -Math.PI / 2; cloudDeck.position.y = -26
  sky.add(cloudDeck)

  // Billboard cumulus puffs: a band hugging the deck plus a far ring at varied heights
  const puffTex = canvasTex(256, 128, (ctx, w, h) => {
    const r = rng(21)
    for (let i = 0; i < 22; i++) {
      const x = w * (0.18 + r() * 0.64), y = h * (0.42 + r() * 0.3), rad = 18 + r() * 30
      const g = ctx.createRadialGradient(x, y - rad * 0.2, 0, x, y, rad)
      g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.6, 'rgba(236,242,250,0.6)'); g.addColorStop(1, 'rgba(220,230,244,0)')
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill()
    }
  })
  const r = rng(33)
  for (let i = 0; i < 46; i++) {
    const far = i >= 24
    const ang = r() * Math.PI * 2
    const rad = far ? 170 + r() * 160 : 60 + r() * 140
    const mat = new THREE.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0.95 })
    const s = new THREE.Sprite(mat)
    const size = (far ? 60 : 26) + r() * (far ? 70 : 34)
    s.scale.set(size, size * 0.5, 1)
    s.position.set(Math.cos(ang) * rad, far ? -18 + r() * 50 : -24 + r() * 9, Math.sin(ang) * rad)
    s.userData.baseOpacity = mat.opacity
    cloudPuffs.push(s)
    sky.add(s)
  }

  scene.add(sky)
}

// Fade puffs that sit between the camera and the aircraft so they never hide it
const _toPuff = new THREE.Vector3()
function updatePuffs() {
  const d = camera.position.distanceTo(controls.target)
  for (const s of cloudPuffs) {
    const dc = _toPuff.copy(s.position).distanceTo(camera.position)
    const k = THREE.MathUtils.smoothstep(dc, d * 0.75, d + 20)
    s.material.opacity = s.userData.baseOpacity * k
  }
}

// ── Cabin interior (built once, metres) ─────────────────────────────────

const ECO_CZ = { A: -1.55, B: -1.05, C: -0.55, D: 0.55, E: 1.05, F: 1.55 }
const BIZ_CZ = { A: -1.34, B: -0.6, D: 0.6, E: 1.34 }
// Overwing exit rows get extra pitch ahead of them; keep in step with rowX in backend/src/cabin.js
const EXIT_ROWS = [18, 19], EXIT_GAP = 0.18
const cabRowX = r => (r <= 5
  ? 20 - (r - 1) * 1.5
  : 12 - (r - 6) * 0.8 - EXIT_ROWS.filter(e => r >= e).length * EXIT_GAP)
const CAB_X0 = -8.7, CAB_X1 = 21.5

function sweep(points, x0, x1) {
  const n = points.length
  const len = [0]
  for (let i = 1; i < n; i++) len.push(len[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]))
  const pos = [], uv = [], idx = []
  points.forEach(([z, y], i) => {
    const v = len[i] / len[n - 1]
    pos.push(x0, y, z, x1, y, z)
    uv.push(0, v, 1, v)
  })
  for (let i = 0; i < n - 1; i++) {
    const a = i * 2
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

function cabinTextures() {
  const noise = canvasTex(128, 128, (ctx, w, h) => {
    const img = ctx.createImageData(w, h), r = rng(3)
    for (let i = 0; i < img.data.length; i += 4) { const v = 110 + r() * 60; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255 }
    ctx.putImageData(img, 0, 0)
  }, { srgb: false, repeat: [3, 3] })

  const carpet = canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#1b2a57'; ctx.fillRect(0, 0, w, h)
    for (let y = 0; y < h; y += 32) for (let x = 0; x < w; x += 32) {
      ctx.fillStyle = '#243a78'
      ctx.beginPath(); ctx.moveTo(x + 16, y + 6); ctx.lineTo(x + 26, y + 16); ctx.lineTo(x + 16, y + 26); ctx.lineTo(x + 6, y + 16); ctx.fill()
      ctx.fillStyle = '#3b5cb3'; ctx.beginPath(); ctx.arc(x + 16, y + 16, 2.5, 0, Math.PI * 2); ctx.fill()
    }
  }, { repeat: [24, 3] })

  const runner = canvasTex(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#132049'; ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#2b4a9a'; ctx.fillRect(0, 4, w, 4); ctx.fillRect(0, h - 8, w, 4)
    ctx.fillStyle = '#1d2f66'
    for (let x = 0; x < w; x += 16) ctx.fillRect(x, 18, 8, h - 36)
  }, { repeat: [40, 1] })

  const ceilGlow = canvasTex(8, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, '#1f56ff'); g.addColorStop(0.16, '#2f6bff'); g.addColorStop(0.32, '#a9c2ff')
    g.addColorStop(0.5, '#f2f6ff'); g.addColorStop(0.68, '#a9c2ff'); g.addColorStop(0.84, '#2f6bff'); g.addColorStop(1, '#1f56ff')
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
  })

  const sky = canvasTex(64, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, '#2c69d4'); g.addColorStop(0.45, '#8ec1f2'); g.addColorStop(0.68, '#e8f2fb'); g.addColorStop(1, '#f6f8fb')
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
    const r = rng(11)
    for (let i = 0; i < 14; i++) {
      const x = r() * w, y = h * (0.72 + r() * 0.25), rad = 10 + r() * 18
      const cg = ctx.createRadialGradient(x, y, 0, x, y, rad)
      cg.addColorStop(0, 'rgba(255,255,255,0.95)'); cg.addColorStop(1, 'rgba(255,255,255,0)')
      ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill()
    }
  })

  const screen = canvasTex(512, 300, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h)
    g.addColorStop(0, '#0b1a3a'); g.addColorStop(1, '#173f7d')
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
    ctx.strokeStyle = 'rgba(120,170,255,0.18)'; ctx.lineWidth = 1
    for (let x = 0; x < w; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke() }
    for (let y = 0; y < h; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke() }
    ctx.setLineDash([10, 8]); ctx.strokeStyle = '#ffd25a'; ctx.lineWidth = 4
    ctx.beginPath(); ctx.moveTo(150, 90); ctx.quadraticCurveTo(260, 120, 300, 220); ctx.stroke(); ctx.setLineDash([])
    ctx.fillStyle = '#ffffff'
    for (const [x, y] of [[150, 90], [300, 220]]) { ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.fill() }
    ctx.font = 'bold 26px Arial'; ctx.fillText('DEL', 104, 72); ctx.fillText('BOM', 312, 250)
    ctx.font = 'bold 22px Arial'; ctx.fillStyle = '#ffd25a'; ctx.fillText('✈', 232, 140)
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, h - 46, w, 46)
    ctx.fillStyle = '#dfe9ff'; ctx.font = '600 20px Arial'
    ctx.fillText('AI 101  ·  1h 42m to Mumbai  ·  35,000 ft', 16, h - 16)
  })

  const wood = canvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#5a3822'; ctx.fillRect(0, 0, w, h)
    const r = rng(5)
    for (let i = 0; i < 120; i++) {
      const y0 = r() * h, amp = 4 + r() * 10, freq = 0.005 + r() * 0.01
      ctx.strokeStyle = r() > 0.5 ? `rgba(30,14,4,${0.15 + r() * 0.25})` : `rgba(140,90,55,${0.1 + r() * 0.15})`
      ctx.lineWidth = 0.6 + r() * 2.2
      ctx.beginPath()
      for (let x = 0; x <= w; x += 8) { const y = y0 + Math.sin(x * freq + i) * amp; x ? ctx.lineTo(x, y) : ctx.moveTo(x, y) }
      ctx.stroke()
    }
  })

  const marble = canvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#f3f0ea'; ctx.fillRect(0, 0, w, h)
    const r = rng(9)
    for (let i = 0; i < 26; i++) {
      ctx.strokeStyle = `rgba(110,110,118,${0.1 + r() * 0.25})`; ctx.lineWidth = 0.5 + r() * 2
      ctx.beginPath(); ctx.moveTo(r() * w, 0)
      ctx.bezierCurveTo(r() * w, r() * h, r() * w, r() * h, r() * w, h); ctx.stroke()
    }
  })

  const leaf = canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#8c9b80'; ctx.fillRect(0, 0, w, h)
    const r = rng(13)
    for (let i = 0; i < 46; i++) {
      const x = r() * w, y = r() * h, a = r() * Math.PI * 2, s = 8 + r() * 16
      ctx.save(); ctx.translate(x, y); ctx.rotate(a)
      ctx.fillStyle = `rgba(${50 + r() * 30},${72 + r() * 30},${48 + r() * 20},0.6)`
      ctx.beginPath(); ctx.ellipse(0, 0, s, s * 0.38, 0, 0, Math.PI * 2); ctx.fill()
      ctx.strokeStyle = 'rgba(220,230,210,0.35)'; ctx.lineWidth = 1
      ctx.beginPath(); ctx.moveTo(-s, 0); ctx.lineTo(s, 0); ctx.stroke()
      ctx.restore()
    }
  })

  const exit = canvasTex(256, 96, (ctx, w, h) => {
    ctx.fillStyle = '#0b0f12'; ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#3dff7a'; ctx.font = 'bold 60px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.fillText('EXIT', w / 2, h / 2 + 2)
  })

  return { noise, carpet, runner, ceilGlow, sky, screen, wood, marble, leaf, exit }
}

function ecoSeatParts() {
  const S = new PartSet()
  const th = 0.2, PX = -0.2, PY = 0.46
  let x, y
  S.add('seatPan', RB(0.42, 0.05, 0.4, 0.015), { p: [0, 0.355, 0] })
  S.add('cushion', RB(0.48, 0.12, 0.45, 0.05, 3), { p: [0.03, 0.43, 0], r: [0, 0, 0.06] })
  ;[x, y] = along(PX, PY, th, 0.36, 0)
  S.add('fabric', RB(0.12, 0.72, 0.45, 0.05, 3), { p: [x, y, 0], r: [0, 0, th] })
  for (const d of [0.22, 0.42]) {
    ;[x, y] = along(PX, PY, th, d, 0.061)
    S.add('stitch', RB(0.012, 0.014, 0.4, 0.005, 1), { p: [x, y, 0], r: [0, 0, th] })
  }
  ;[x, y] = along(PX, PY, th, 0.8, 0.015)
  S.add('fabricDark', RB(0.14, 0.2, 0.38, 0.06, 3), { p: [x, y, 0], r: [0, 0, th] })
  for (const sz of [-1, 1]) {
    ;[x, y] = along(PX, PY, th, 0.8, 0.04)
    S.add('fabricDark', RB(0.12, 0.19, 0.075, 0.03), { p: [x, y, sz * 0.2], r: [0, sz * 0.45, th, 'ZYX'] })
  }
  ;[x, y] = along(PX, PY, th, 0.37, -0.085)
  S.add('shell', RB(0.05, 0.78, 0.47, 0.02), { p: [x, y, 0], r: [0, 0, th] })
  ;[x, y] = along(PX, PY, th, 0.1, -0.12)
  S.add('pocket', RB(0.035, 0.2, 0.38, 0.015), { p: [x, y, 0], r: [0, 0, th] })
  ;[x, y] = along(PX, PY, th, 0.36, -0.118)
  S.add('tray', RB(0.018, 0.26, 0.4, 0.01), { p: [x, y, 0], r: [0, 0, th] })
  ;[x, y] = along(PX, PY, th, 0.5, -0.125)
  S.add('metal', RB(0.012, 0.02, 0.06, 0.004, 1), { p: [x, y, 0], r: [0, 0, th] })
  ;[x, y] = along(PX, PY, th, 0.63, -0.117)
  S.add('black', RB(0.016, 0.155, 0.245, 0.01), { p: [x, y, 0], r: [0, 0, th] })
  ;[x, y] = along(PX, PY, th, 0.63, -0.127)
  S.add('screen', new THREE.PlaneGeometry(0.21, 0.13), { p: [x, y, 0], r: [0, -Math.PI / 2, th, 'ZYX'] })
  return S
}

// Armrests, legs and beams for one 3-seat block (seats at z = -0.5, 0, 0.5).
function ecoBlockParts() {
  const B = new PartSet()
  for (const z of [-0.75, -0.25, 0.25, 0.75]) {
    B.add('shell', RB(0.42, 0.05, 0.05, 0.02), { p: [-0.03, 0.66, z] })
    B.add('shell', RB(0.06, 0.24, 0.04, 0.015), { p: [-0.2, 0.55, z] })
  }
  for (const z of [-0.42, 0.42]) {
    B.add('metal', RB(0.62, 0.03, 0.035, 0.01), { p: [-0.02, 0.02, z] })
    B.add('metal', RB(0.035, 0.36, 0.035, 0.01), { p: [0.16, 0.18, z], r: [0, 0, -0.18] })
    B.add('metal', RB(0.035, 0.36, 0.035, 0.01), { p: [-0.2, 0.18, z], r: [0, 0, 0.12] })
  }
  for (const x of [0.12, -0.14]) {
    B.add('metal', new THREE.CylinderGeometry(0.018, 0.018, 1.46, 8), { p: [x, 0.345, 0], r: [Math.PI / 2, 0, 0] })
  }
  for (const z of [-0.5, 0, 0.5]) B.add('pocket', RB(0.18, 0.05, 0.25, 0.015), { p: [0.05, 0.3, z] })
  return B
}

// Business suite; s = aircraft side (-1 left, +1 right) so the console sits toward the window/neighbour.
// Window suites get a low wall so the window stays visible; paired suites get a tall privacy divider.
function podParts(s, win) {
  const P = new PartSet()
  const sz = -s * 0.07, th = 0.22, PX = -0.3, PY = 0.48
  let x, y
  P.add('walnut', RB(1.3, 0.06, 0.72, 0.02), { p: [0, 0.03, 0] })
  P.add('trim', RB(0.5, 0.32, 0.46, 0.04), { p: [-0.05, 0.22, sz] })
  P.add('cream', RB(0.6, 0.13, 0.48, 0.06, 3), { p: [-0.02, 0.44, sz], r: [0, 0, 0.05] })
  // Seat back parts use 'back*' keys so the viewer's own suite can hide them when looking behind
  ;[x, y] = along(PX, PY, th, 0.42, 0)
  P.add('backCream', RB(0.15, 0.84, 0.48, 0.07, 3), { p: [x, y, sz], r: [0, 0, th] })
  for (const d of [0.25, 0.42, 0.59]) {
    ;[x, y] = along(PX, PY, th, d, 0.076)
    P.add('backPiping', RB(0.012, 0.014, 0.42, 0.005, 1), { p: [x, y, sz], r: [0, 0, th] })
  }
  ;[x, y] = along(PX, PY, th, 0.9, 0.05)
  P.add('backHead', RB(0.12, 0.2, 0.36, 0.06, 3), { p: [x, y, sz], r: [0, 0, th] })

  // Aisle armrest
  P.add('cream', RB(0.56, 0.07, 0.1, 0.03), { p: [-0.02, 0.66, -s * 0.3] })
  P.add('walnut', RB(0.5, 0.26, 0.08, 0.02), { p: [-0.02, 0.5, -s * 0.3] })

  // Marble-topped side console with lamp, glass and amenity kit
  const cz = s * 0.26
  P.add('walnut', RB(0.72, 0.58, 0.18, 0.02), { p: [0.02, 0.32, cz] })
  P.add('marble', RB(0.76, 0.035, 0.21, 0.012), { p: [0.02, 0.628, cz] })
  P.add('brass', RB(0.76, 0.012, 0.012, 0.004, 1), { p: [0.02, 0.605, cz - s * 0.1] })
  P.add('brass', new THREE.CylinderGeometry(0.035, 0.04, 0.02, 16), { p: [0.3, 0.655, cz + s * 0.02] })
  P.add('brass', new THREE.CylinderGeometry(0.007, 0.007, 0.2, 8), { p: [0.3, 0.76, cz + s * 0.02] })
  P.add('shade', new THREE.CylinderGeometry(0.04, 0.06, 0.075, 20, 1, true), { p: [0.3, 0.86, cz + s * 0.02] })
  P.add('bulb', new THREE.SphereGeometry(0.022, 12, 8), { p: [0.3, 0.845, cz + s * 0.02] })
  P.add('navy', RB(0.2, 0.045, 0.12, 0.015), { p: [-0.05, 0.668, cz] })
  P.add('glass', new THREE.CylinderGeometry(0.028, 0.024, 0.1, 16), { p: [0.12, 0.696, cz] })

  // Side wall with brass cap; tall dividers carry a botanical inset
  const wallH = win ? 0.72 : 1.2
  P.add('walnut', RB(1.32, wallH, 0.045, 0.02), { p: [0, 0.03 + wallH / 2, s * 0.37] })
  P.add('brass', RB(1.32, 0.014, 0.05, 0.005, 1), { p: [0, 0.035 + wallH, s * 0.37] })
  if (!win) P.add('panel', RB(0.95, 0.55, 0.012, 0.005, 1), { p: [-0.05, 0.86, s * 0.344] })

  // Curved high-back shell
  P.add('backShell', new THREE.CylinderGeometry(0.42, 0.42, 1.25, 24, 1, true, Math.PI, Math.PI), { p: [-0.35, 0.655, 0], s: [0.7, 1, 0.88] })
  const trim = new THREE.TorusGeometry(0.42, 0.012, 6, 24, Math.PI)
  trim.rotateX(-Math.PI / 2); trim.rotateY(Math.PI / 2)
  P.add('backTrim', trim, { p: [-0.35, 1.28, 0], s: [0.7, 1, 0.88] })

  // Ottoman and front wall with IFE screen
  P.add('walnut', RB(0.34, 0.36, 0.44, 0.03), { p: [0.42, 0.24, sz] })
  P.add('cream', RB(0.34, 0.06, 0.44, 0.025), { p: [0.42, 0.44, sz] })
  P.add('walnut', RB(0.05, 1.05, 0.68, 0.02), { p: [0.63, 0.555, 0] })
  P.add('black', RB(0.02, 0.36, 0.56, 0.01), { p: [0.6, 0.96, sz * 0.5] })
  P.add('screen', new THREE.PlaneGeometry(0.52, 0.31), { p: [0.589, 0.96, sz * 0.5], r: [0, -Math.PI / 2, 0] })
  return P
}

function buildCabin() {
  cabinGroup = new THREE.Group()
  const T = cabinTextures()
  const M = {
    wall:       std(0xe7eaee, 0.85),
    dado:       std(0x9ea7b2, 0.8),
    ceiling:    std(0xeef2f8, 0.9, 0, { emissive: 0xffffff, emissiveMap: T.ceilGlow, emissiveIntensity: 0.75, side: THREE.DoubleSide }),
    bin:        std(0xeceef1, 0.5, 0, { side: THREE.DoubleSide }),
    seam:       std(0xb3b9c1, 0.6),
    latch:      std(0x8b929b, 0.4, 0.6),
    cove:       new THREE.MeshBasicMaterial({ color: 0x4d86ff }),
    carpet:     std(0xffffff, 0.95, 0, { map: T.carpet }),
    runner:     std(0xffffff, 0.95, 0, { map: T.runner }),
    path:       new THREE.MeshBasicMaterial({ color: 0x5aa0ff }),
    psu:        std(0xd9dde2, 0.6),
    lamp:       new THREE.MeshBasicMaterial({ color: 0xfff1cf }),
    gasper:     std(0x6c737c, 0.4, 0.5),
    sign:       new THREE.MeshBasicMaterial({ color: 0xffe9a8 }),
    sky:        new THREE.MeshBasicMaterial({ map: T.sky }),
    shadeWin:   std(0xf1f0ec, 0.7, 0, { side: THREE.DoubleSide }),
    bezel:      std(0xf2f3f5, 0.5),
    fabric:     std(0x2450b8, 0.5, 0, { bumpMap: T.noise, bumpScale: 0.4 }),
    fabricDark: std(0x1b3d93, 0.55, 0, { bumpMap: T.noise, bumpScale: 0.4 }),
    stitch:     std(0x14306f, 0.6),
    shell:      std(0x3b4350, 0.45, 0.1),
    pocket:     std(0x262b33, 0.8),
    tray:       std(0x4a525e, 0.4, 0.1),
    metal:      std(0x9aa1aa, 0.35, 0.8),
    black:      std(0x0c0e12, 0.25, 0.2),
    screen:     new THREE.MeshBasicMaterial({ map: T.screen, color: 0xd8dde6, toneMapped: false }),
    walnut:     std(0xffffff, 0.45, 0, { map: T.wood, side: THREE.DoubleSide }),
    cream:      std(0xeadfcb, 0.55, 0, { bumpMap: T.noise, bumpScale: 0.3 }),
    creamLight: std(0xf4ece0, 0.6),
    piping:     std(0xcdbb9d, 0.6),
    trim:       std(0x3b2a20, 0.5),
    marble:     std(0xffffff, 0.2, 0.05, { map: T.marble }),
    brass:      std(0xc9a265, 0.3, 1.0, { side: THREE.DoubleSide }),
    shade:      std(0xf2e6cf, 0.8, 0, { side: THREE.DoubleSide, emissive: 0xffd9a0, emissiveIntensity: 0.4 }),
    bulb:       new THREE.MeshBasicMaterial({ color: 0xffd9a0 }),
    navy:       std(0x1c2846, 0.5),
    glass:      std(0xdfefff, 0.05, 0, { transparent: true, opacity: 0.35 }),
    panel:      std(0xffffff, 0.9, 0, { map: T.leaf }),
    divider:    std(0xddd3c3, 0.7),
    accent:     std(0x26468f, 0.7, 0, { bumpMap: T.noise, bumpScale: 0.3 }),
    lav:        std(0xd4d8de, 0.6),
    doorway:    std(0x2a2d33, 0.8),
    curtain:    std(0x1f2d5a, 0.85, 0, { side: THREE.DoubleSide }),
    exit:       new THREE.MeshBasicMaterial({ map: T.exit, toneMapped: false }),
  }
  // Own-seat parts that stay visible in POV get their own instanced meshes
  M.cushion = M.fabric
  M.seatPan = M.metal
  // Suite seat back parts, hideable per suite
  M.backCream = M.cream
  M.backPiping = M.piping
  M.backHead = M.creamLight
  M.backShell = M.walnut
  M.backTrim = M.brass
  const add =(geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); cabinGroup.add(m); return m }

  // ── Shell: dado, sidewall and blue-lit ceiling swept along the cabin ──
  const HALF = [[1.72, 0], [1.8, 0.18], [1.87, 0.45], [1.9, 0.8], [1.9, 1.15], [1.87, 1.45], [1.79, 1.7],
    [1.66, 1.92], [1.5, 2.12], [1.25, 2.27], [0.9, 2.36], [0.45, 2.4], [0, 2.41]]
  const half = new THREE.SplineCurve(HALF.map(([z, y]) => new THREE.Vector2(z, y))).getPoints(100).map(v => [v.x, v.y])
  const mir = ([z, y]) => [-z, y]
  const iA = half.findIndex(p => p[1] >= 0.32)
  const iB = half.findIndex(p => p[1] >= 1.7)
  const dado = half.slice(0, iA + 1), wall = half.slice(iA, iB + 1), ceil = half.slice(iB)
  for (const f of [p => p, mir]) {
    add(sweep(dado.map(f), CAB_X0, CAB_X1), M.dado).material.side = THREE.DoubleSide
    add(sweep(wall.map(f), CAB_X0, CAB_X1), M.wall).material.side = THREE.DoubleSide
  }
  add(sweep([...ceil.map(mir), ...ceil.slice().reverse().slice(1)], CAB_X0, CAB_X1), M.ceiling)

  // Floor: patterned carpet with aisle runner and path lighting
  const cabLen = CAB_X1 - CAB_X0, midX = (CAB_X0 + CAB_X1) / 2
  const floor = add(new THREE.PlaneGeometry(cabLen, 3.5), M.carpet, midX, 0, 0)
  floor.rotation.x = -Math.PI / 2
  const run = add(new THREE.PlaneGeometry(cabLen, 0.56), M.runner, midX, 0.004, 0)
  run.rotation.x = -Math.PI / 2
  for (const z of [-0.29, 0.29]) {
    const pl = add(new THREE.PlaneGeometry(cabLen, 0.018), M.path, midX, 0.006, z)
    pl.rotation.x = -Math.PI / 2
  }

  // ── Overhead bins with cove lighting, door seams and latches ──
  const BIN = [[1.8, 1.68], [1.45, 1.632], [1.1, 1.625], [0.99, 1.655], [0.93, 1.74], [0.905, 1.88],
    [0.92, 2.03], [0.98, 2.13], [1.1, 2.19], [1.4, 2.23], [1.62, 2.12]]
  const binPts = new THREE.SplineCurve(BIN.map(([z, y]) => new THREE.Vector2(z, y))).getPoints(60).map(v => [v.x, v.y])
  const binDetail = new PartSet()
  for (const sg of [1, -1]) {
    add(sweep(binPts.map(([z, y]) => [z * sg, y]), CAB_X0, CAB_X1), M.bin)
    const cove = add(new THREE.CylinderGeometry(0.012, 0.012, cabLen, 6), M.cove, midX, 2.168, sg * 1.03)
    cove.rotation.z = Math.PI / 2
    for (let x = CAB_X0 + 1.55; x < CAB_X1; x += 1.55) {
      binDetail.add('seam', RB(0.012, 0.42, 0.03, 0.004, 1), { p: [x, 1.9, sg * 0.905] })
      binDetail.add('latch', RB(0.16, 0.035, 0.03, 0.01), { p: [x - 0.775, 1.73, sg * 0.93] })
    }
  }
  cabinGroup.add(binDetail.build(M))

  // Passenger service units under the bins, one per row and side
  const psu = new PartSet()
  psu.add('psu', RB(0.5, 0.02, 0.34, 0.008, 1), { p: [0, 1.612, 1.3] })
  for (const dz of [-0.11, 0, 0.11]) {
    psu.add('lamp', new THREE.CylinderGeometry(0.022, 0.022, 0.008, 12), { p: [0.08, 1.6, 1.3 + dz] })
    psu.add('gasper', new THREE.CylinderGeometry(0.018, 0.022, 0.025, 10), { p: [-0.1, 1.595, 1.3 + dz] })
  }
  psu.add('sign', RB(0.07, 0.012, 0.14, 0.004, 1), { p: [0.2, 1.603, 1.3] })
  const psuM = []
  for (let r = 1; r <= 30; r++) for (const ry of [0, Math.PI]) psuM.push(mtx(cabRowX(r), 0, 0, ry))
  cabinGroup.add(psu.build(M, psuM))

  // ── Recessed oval windows with bezel, reveal and pull-down shade ──
  const winZ = Math.min(...half.filter(p => p[1] > 0.86 && p[1] < 1.3).map(p => p[0])) - 0.004
  const pane = new THREE.ShapeGeometry(rrShape(0.24, 0.36, 0.11), 12)
  const pp = pane.attributes.position, puv = pane.attributes.uv
  for (let i = 0; i < pp.count; i++) puv.setXY(i, pp.getX(i) / 0.24 + 0.5, pp.getY(i) / 0.36 + 0.5)
  const revealRing = rrShape(0.3, 0.44, 0.14)
  revealRing.holes.push(rrShape(0.24, 0.36, 0.11, THREE.Path))
  const reveal = toCreasedNormals(new THREE.ExtrudeGeometry(revealRing, { depth: 0.07, bevelEnabled: false, curveSegments: 24 }), Math.PI / 4)
  const bezelRing = rrShape(0.46, 0.62, 0.2)
  bezelRing.holes.push(rrShape(0.3, 0.44, 0.14, THREE.Path))
  const bezel = toCreasedNormals(new THREE.ExtrudeGeometry(bezelRing, { depth: 0.02, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 3, curveSegments: 24 }), Math.PI / 4)
  const L = (z, sy = 1, y = 0) => new THREE.Matrix4().compose(new THREE.Vector3(0, y, z), new THREE.Quaternion(), new THREE.Vector3(1, sy, 1))

  const winXs = []
  for (let r = 6; r <= 30; r++) winXs.push(cabRowX(r) + 0.08)
  for (let r = 1; r <= 5; r++) winXs.push(cabRowX(r) - 0.36, cabRowX(r) + 0.36)
  const shades = [0, 0, 0.12, 0, 0, 0.2, 0, 0.06, 0, 0.36]
  const wins = new PartSet()
  const shadeGeom = new THREE.PlaneGeometry(0.27, 1)
  winXs.forEach((wx, i) => {
    for (const sg of [1, -1]) {
      const W = mtx(wx, 1.08, sg * winZ, sg > 0 ? Math.PI : 0)
      wins.addM('sky', pane, W.clone().multiply(L(0)))
      wins.addM('bezel', reveal, W.clone().multiply(L(0)))
      wins.addM('bezel', bezel, W.clone().multiply(L(0.06)))
      const sh = shades[(i * 3 + (sg > 0 ? 1 : 0)) % shades.length]
      if (sh > 0) wins.addM('shadeWin', shadeGeom, W.clone().multiply(L(0.012, sh, 0.18 - sh / 2)))
    }
  })
  cabinGroup.add(wins.build(M))

  // ── Bulkheads, class divider, exit signs and curtain ──
  const outline = new THREE.Shape([...half.map(mir), ...half.slice().reverse().slice(1)].map(([z, y]) => new THREE.Vector2(z, y)))
  const bulk = new THREE.ShapeGeometry(outline, 8)
  add(bulk, M.divider, CAB_X1 - 0.06, 0, 0).rotation.y = -Math.PI / 2
  add(bulk, M.lav, CAB_X0 + 0.06, 0, 0).rotation.y = Math.PI / 2

  const exitSign = (x, y, ry) => { add(new THREE.PlaneGeometry(0.32, 0.11), M.exit, x, y, 0).rotation.y = ry }
  add(new THREE.PlaneGeometry(0.78, 1.95), M.doorway, CAB_X1 - 0.07, 0.975, 0).rotation.y = -Math.PI / 2
  for (const z of [-0.95, 0.95]) add(RB(0.03, 1.55, 0.95, 0.01), M.walnut, CAB_X1 - 0.08, 0.8, z)
  exitSign(CAB_X1 - 0.08, 2.08, -Math.PI / 2)

  for (const z of [-0.5, 0.5]) {
    add(RB(0.03, 1.9, 0.68, 0.02), M.lav, CAB_X0 + 0.08, 0.97, z)
    add(RB(0.03, 0.04, 0.12, 0.01), M.metal, CAB_X0 + 0.1, 1.0, z - Math.sign(z) * 0.24)
  }
  exitSign(CAB_X0 + 0.09, 2.08, Math.PI / 2)

  const DX = 13.05
  for (const sg of [1, -1]) {
    add(RB(0.06, 1.62, 1.5, 0.02), M.divider, DX, 0.81, sg * 1.09)
    add(RB(0.012, 1.45, 1.35, 0.005, 1), M.walnut, DX + 0.037, 0.85, sg * 1.12)
    add(RB(0.012, 0.8, 1.1, 0.005, 1), M.accent, DX - 0.037, 1.0, sg * 1.1)
  }
  add(RB(0.08, 0.42, 2.0, 0.02), M.divider, DX, 2.2, 0)
  exitSign(DX - 0.05, 1.93, -Math.PI / 2)

  const cg = new THREE.PlaneGeometry(0.16, 1.88, 16, 1)
  const cp = cg.attributes.position
  for (let i = 0; i < cp.count; i++) cp.setZ(i, Math.sin(cp.getX(i) * 120) * 0.018)
  cg.computeVertexNormals()
  add(cg, M.curtain, DX, 0.99, 0.24).rotation.y = Math.PI / 2

  // ── Economy seats (instanced) ──
  const seatM = [], blockM = []
  for (let r = 6; r <= 30; r++) {
    const x = cabRowX(r)
    for (const z of Object.values(ECO_CZ)) seatM.push(mtx(x, 0, z))
    for (const z of [-1.05, 1.05]) blockM.push(mtx(x, 0, z))
  }
  const ecoSeats = ecoSeatParts().build(M, seatM)
  ownSeats.economy = { meshes: ecoSeats.children.filter(m => m.name !== 'cushion' && m.name !== 'seatPan'), matrices: seatM }
  cabinGroup.add(ecoSeats)
  cabinGroup.add(ecoBlockParts().build(M, blockM))

  // ── Business suites (instanced per side and window/inner variant) ──
  for (const [col, z] of Object.entries(BIZ_CZ)) {
    const pm = []
    for (let r = 1; r <= 5; r++) pm.push(mtx(cabRowX(r), 0, z))
    const pods = podParts(Math.sign(z), Math.abs(z) > 1).build(M, pm)
    ownSeats[col] = { meshes: pods.children.filter(m => m.name.startsWith('back')), matrices: pm }
    cabinGroup.add(pods)
  }

  // ── Lighting ──
  cabinGroup.add(new THREE.HemisphereLight(0xf5f7ff, 0x8a93ad, 1.5))
  for (const x of [-6, -1, 4, 9, 15, 19]) {
    const l = new THREE.PointLight(x > 13 ? 0xffe2b8 : 0xf3f6ff, 3.5, 8, 2)
    l.position.set(x, 2.15, 0)
    cabinGroup.add(l)
  }

  cabinGroup.visible = false
  scene.add(cabinGroup)
}

// ── Camera / modes ──────────────────────────────────────────────────────

const pov = { eye: new THREE.Vector3(), yaw: 0, pitch: -0.1, drag: null }
const POV_FOV = 68, POV_FOV_MIN = 30, POV_FOV_MAX = 80

// Exterior framing: 41 m from the target fits the whole aircraft at 1.6:1; narrower views back off
const EXT_TARGET = new THREE.Vector3(3, -0.5, 0)
const EXT_DIR = new THREE.Vector3(21, 9.5, 34).normalize()
const extFitDist = aspect => 41 * Math.max(1, 1.6 / aspect)
let zoomGoal = null // exterior orbit distance being eased toward by the zoom buttons
const pointers = new Map() // active pointers on the canvas, for pinch zoom in POV
let pinchDist = 0

function setPovFov(f) {
  camera.fov = THREE.MathUtils.clamp(f, POV_FOV_MIN, POV_FOV_MAX)
  camera.updateProjectionMatrix()
}

function zoomBy(f) {
  if (props.mode === 'pov') return setPovFov(camera.fov * f)
  const d = zoomGoal ?? camera.position.distanceTo(controls.target)
  zoomGoal = THREE.MathUtils.clamp(d * f, controls.minDistance, controls.maxDistance)
  controls.autoRotate = false
}

function resetView() {
  if (props.mode === 'pov') { if (props.selectedSeat) setSeatPOV(props.selectedSeat) }
  else setExteriorView()
}

// Real fullscreen where the browser supports it on elements; otherwise cover the window with CSS
const nativeFs = ref(false)
const fakeFs = ref(false)
const isFs = computed(() => nativeFs.value || fakeFs.value)
function toggleFullscreen() {
  const el = container.value
  if (document.fullscreenElement) return document.exitFullscreen()
  if (fakeFs.value) { fakeFs.value = false; return }
  if (!el.requestFullscreen) { fakeFs.value = true; return }
  // Some embedded browsers neither grant nor reject the request, so fall back after a moment
  el.requestFullscreen().catch(() => {})
  setTimeout(() => { if (!document.fullscreenElement) fakeFs.value = true }, 400)
}
function onFsChange() {
  nativeFs.value = document.fullscreenElement === container.value
  if (nativeFs.value) fakeFs.value = false
}
function onKeyDown(e) { if (e.key === 'Escape' && fakeFs.value) fakeFs.value = false }

function applyLook() {
  const d = new THREE.Vector3(
    Math.cos(pov.pitch) * Math.cos(pov.yaw),
    Math.sin(pov.pitch),
    Math.cos(pov.pitch) * Math.sin(pov.yaw),
  )
  camera.position.copy(pov.eye)
  camera.lookAt(pov.eye.clone().add(d))
}

function hideOwnSeat(own, idx) {
  if (hiddenOwn) {
    const { own: o, idx: i } = hiddenOwn
    for (const m of o.meshes) { m.setMatrixAt(i, o.matrices[i]); m.instanceMatrix.needsUpdate = true }
  }
  hiddenOwn = own ? { own, idx } : null
  if (own) for (const m of own.meshes) { m.setMatrixAt(idx, HIDDEN); m.instanceMatrix.needsUpdate = true }
}

function setSeatPOV(seat) {
  if (!seat) return
  if (!cabinGroup) buildCabin()
  planeGroup.visible = false; extLights.visible = false; sky.visible = false
  cabinGroup.visible = true
  scene.fog = null
  scene.environmentIntensity = 0.3

  const isBiz = seat.seat_class === 'business'
  const x = cabRowX(seat.row)
  const z = (isBiz ? BIZ_CZ : ECO_CZ)[seat.col] ?? 0
  if (isBiz) {
    // Suite seats sit 7 cm toward the aisle (podParts sz); keep the eye over the cushion
    pov.eye.set(x - 0.15, 1.18, z - Math.sign(z) * 0.07)
    pov.pitch = -0.12
  } else {
    pov.eye.set(x - 0.2, 1.22, z)
    pov.pitch = -0.08
  }
  // Angle the default view slightly toward the aisle so the cabin depth is visible
  pov.yaw = -Math.sign(z) * (Math.abs(z) > 1 ? 0.32 : 0.14)

  hideOwnSeat(
    isBiz ? ownSeats[seat.col] : ownSeats.economy,
    isBiz ? seat.row - 1 : (seat.row - 6) * 6 + Object.keys(ECO_CZ).indexOf(seat.col),
  )

  camera.fov = POV_FOV; camera.near = 0.03; camera.updateProjectionMatrix()
  zoomGoal = null
  controls.enabled = false
  controls.autoRotate = false
  applyLook()
}

function setExteriorView() {
  planeGroup.visible = true; extLights.visible = true; sky.visible = true
  if (cabinGroup) cabinGroup.visible = false
  scene.fog = extFog
  scene.environmentIntensity = 0.55
  camera.fov = 40; camera.near = 0.1; camera.updateProjectionMatrix()
  const fit = extFitDist(camera.aspect)
  controls.maxDistance = fit * 2.2
  controls.target.copy(EXT_TARGET)
  camera.position.copy(EXT_TARGET).addScaledVector(EXT_DIR, fit)
  zoomGoal = null
  controls.enabled = true
  controls.autoRotate = true
  controls.update()
}

const pinchSpan = () => { const [a, b] = [...pointers.values()]; return Math.hypot(a.x - b.x, a.y - b.y) }

function onPointerDown(e) {
  if (props.mode !== 'pov') return
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  renderer.domElement.setPointerCapture(e.pointerId)
  if (pointers.size === 2) { pov.drag = null; pinchDist = pinchSpan() }
  else pov.drag = { x: e.clientX, y: e.clientY, yaw: pov.yaw, pitch: pov.pitch }
}
function onPointerMove(e) {
  if (!pointers.has(e.pointerId)) return
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (pointers.size === 2) {
    const span = pinchSpan()
    if (pinchDist > 0) setPovFov(camera.fov * pinchDist / span)
    pinchDist = span
    return
  }
  if (!pov.drag) return
  // Finer look control when zoomed in
  const k = camera.fov / POV_FOV
  // Yaw is unrestricted so the passenger can turn all the way round and look down the cabin behind
  pov.yaw = pov.drag.yaw + (e.clientX - pov.drag.x) * 0.005 * k
  pov.pitch = THREE.MathUtils.clamp(pov.drag.pitch - (e.clientY - pov.drag.y) * 0.004 * k, -0.7, 0.6)
  applyLook()
}
function onPointerUp(e) {
  pointers.delete(e.pointerId)
  pov.drag = null
  pinchDist = 0
}
function onWheel(e) {
  if (props.mode !== 'pov') return // OrbitControls handles exterior zoom
  e.preventDefault()
  setPovFov(camera.fov * Math.exp(e.deltaY * 0.001))
}

function init() {
  const W = container.value.clientWidth || 600
  const H = container.value.clientHeight || 400

  renderer = new THREE.WebGLRenderer({ canvas: canvas.value, antialias: true })
  renderer.setSize(W, H, false)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.0

  scene = new THREE.Scene()
  scene.background = new THREE.Color(HAZE)
  extFog = new THREE.Fog(HAZE, 70, 170)
  scene.fog = extFog

  pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environmentIntensity = 0.55

  camera = new THREE.PerspectiveCamera(40, W / H, 0.1, 600)

  extLights = new THREE.Group()
  // Sky above, light bounced off the cloud deck below
  extLights.add(new THREE.HemisphereLight(0xcfe0ff, 0x9fb0c6, 1.1))
  const sun = new THREE.DirectionalLight(0xfff1dc, 2.6)
  sun.position.set(25, 30, 20)
  extLights.add(sun)
  const rim = new THREE.DirectionalLight(0x6fa3ff, 1.0)
  rim.position.set(-25, 8, -25)
  extLights.add(rim)
  scene.add(extLights)

  controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.minDistance = 16
  controls.maxDistance = 90
  controls.autoRotateSpeed = 0.5
  controls.addEventListener('start', () => { zoomGoal = null })

  buildPlane()
  if (props.mode === 'pov' && props.selectedSeat) setSeatPOV(props.selectedSeat)
  else setExteriorView()

  renderer.domElement.addEventListener('pointerdown', onPointerDown)
  renderer.domElement.addEventListener('pointermove', onPointerMove)
  renderer.domElement.addEventListener('pointerup', onPointerUp)
  renderer.domElement.addEventListener('pointercancel', onPointerUp)
  renderer.domElement.addEventListener('wheel', onWheel, { passive: false })
  document.addEventListener('fullscreenchange', onFsChange)
  window.addEventListener('keydown', onKeyDown)

  roRef = new ResizeObserver(() => {
    if (!renderer) return
    const w = container.value.clientWidth
    const h = container.value.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    // Keep the user's exterior zoom relative to what fits the new shape
    const k = extFitDist(w / h) / extFitDist(camera.aspect)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    if (props.mode !== 'pov' && k !== 1) {
      controls.maxDistance = extFitDist(camera.aspect) * 2.2
      camera.position.sub(controls.target).multiplyScalar(k).add(controls.target)
      if (zoomGoal != null) zoomGoal *= k
    }
  })
  roRef.observe(container.value)

  clock = new THREE.Clock()
  animate()
}

watch(() => props.mode, m => {
  if (!renderer) return
  if (m === 'pov' && props.selectedSeat) setSeatPOV(props.selectedSeat)
  else setExteriorView()
})
watch(() => props.selectedSeat, s => {
  if (renderer && props.mode === 'pov' && s) setSeatPOV(s)
})

function animate() {
  animId = requestAnimationFrame(animate)
  const t = clock.getElapsedTime()
  for (const b of beacons) b.visible = t % 1.2 < 0.12
  for (const s of strobes) s.visible = t % 1.6 < 0.06 || (t + 0.15) % 1.6 < 0.05
  if (cloudDeck) cloudDeck.material.map.offset.x = t * 0.004
  if (zoomGoal != null && controls.enabled) {
    const off = camera.position.clone().sub(controls.target)
    const d = off.length()
    const nd = d + (zoomGoal - d) * 0.2
    camera.position.copy(controls.target).addScaledVector(off.normalize(), nd)
    if (Math.abs(zoomGoal - nd) < 0.02) zoomGoal = null
  }
  if (controls.enabled) {
    controls.update()
    // Fog starts just past the aircraft at any zoom, so zooming out never fades it away
    const d = camera.position.distanceTo(controls.target)
    extFog.near = d + 25
    extFog.far = d + 130
    skyDome.position.copy(camera.position)
    updatePuffs()
  }
  renderer.render(scene, camera)
}

onMounted(() => init())
onBeforeUnmount(() => {
  cancelAnimationFrame(animId)
  roRef?.disconnect()
  renderer?.domElement.removeEventListener('pointerdown', onPointerDown)
  renderer?.domElement.removeEventListener('pointermove', onPointerMove)
  renderer?.domElement.removeEventListener('pointerup', onPointerUp)
  renderer?.domElement.removeEventListener('pointercancel', onPointerUp)
  renderer?.domElement.removeEventListener('wheel', onWheel)
  document.removeEventListener('fullscreenchange', onFsChange)
  window.removeEventListener('keydown', onKeyDown)
  if (document.fullscreenElement === container.value) document.exitFullscreen()
  controls?.dispose()
  scene?.traverse(o => {
    o.geometry?.dispose()
    if (o.material) [].concat(o.material).forEach(m => m.dispose())
  })
  textures.forEach(t => t.dispose())
  scene?.environment?.dispose()
  pmrem?.dispose()
  renderer?.dispose()
})
</script>

<style scoped>
.viewer { position: relative; width: 100%; height: 100%; overflow: hidden; border-radius: inherit; }
.viewer.pov canvas { cursor: grab; }
.viewer.pov canvas:active { cursor: grabbing; }
canvas  { width: 100%; height: 100%; display: block; touch-action: none; }

.overlay {
  position: absolute; inset: 12px;
  display: flex; align-items: flex-start; justify-content: space-between;
  pointer-events: none;
}
.btn-exit-pov {
  pointer-events: all; padding: 7px 14px; border-radius: var(--radius-sm); white-space: nowrap;
  background: rgba(0,0,0,0.65); border: 1px solid rgba(255,255,255,0.15);
  color: var(--text-1); font-size: 0.8rem; cursor: pointer; backdrop-filter: blur(8px); transition: var(--t);
}
.btn-exit-pov:hover { background: rgba(255,255,255,0.1); }

.legend {
  display: flex; gap: 10px; padding: 6px 12px; border-radius: 100px;
  background: rgba(0,0,0,0.55); backdrop-filter: blur(8px);
}
.leg-item { display: flex; align-items: center; gap: 6px; font-size: 0.75rem; color: var(--text-2); }
.dot { width: 10px; height: 10px; border-radius: 50%; }
.dot.gold { background: #f59e0b; box-shadow: 0 0 6px #f59e0b80; }
.dot.blue { background: #3b82f6; box-shadow: 0 0 6px #3b82f680; }

.seat-switch {
  pointer-events: all; display: flex; align-items: center; gap: 2px; padding: 3px;
  border-radius: 100px; border: 1px solid rgba(255,255,255,0.15);
  background: rgba(0,0,0,0.65); backdrop-filter: blur(8px);
}
.sw-btn {
  width: 28px; height: 28px; border-radius: 50%; border: none;
  background: transparent; color: var(--text-1); font-size: 1.15rem; line-height: 1; cursor: pointer;
  display: flex; align-items: center; justify-content: center; transition: var(--t);
}
.sw-btn:hover { background: rgba(255,255,255,0.12); }
.sw-select {
  appearance: none; border: none; outline: none; cursor: pointer;
  background: transparent; color: var(--text-1);
  font-size: 0.78rem; font-weight: 600; padding: 4px 6px; max-width: 150px;
}
.sw-select:focus-visible { box-shadow: 0 0 0 2px var(--color-primary); border-radius: 6px; }
.sw-select option, .sw-select optgroup { background: #0d1426; color: #e6ebf5; }
.viewer.fs-fake { position: fixed; inset: 0; z-index: 2000; border-radius: 0; background: #060b18; }
.viewer:fullscreen { border-radius: 0; background: #060b18; }

.view-ctrls {
  position: absolute; right: 12px; bottom: 12px;
  display: flex; flex-direction: column; gap: 2px; padding: 3px;
  border-radius: 10px; border: 1px solid rgba(255,255,255,0.15);
  background: rgba(0,0,0,0.6); backdrop-filter: blur(8px);
}
.vc-btn {
  width: 32px; height: 32px; border-radius: 7px; border: none;
  background: transparent; color: var(--text-1); cursor: pointer;
  display: flex; align-items: center; justify-content: center; transition: var(--t);
}
.vc-btn:hover { background: rgba(255,255,255,0.12); }
.vc-btn:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }

.look-hint {
  max-width: calc(100% - 80px);
  position: absolute; left: 12px; bottom: 12px; pointer-events: none;
  font-size: 0.72rem; color: var(--text-2); padding: 5px 11px; border-radius: 100px;
  background: rgba(0,0,0,0.5); backdrop-filter: blur(8px);
}
</style>
