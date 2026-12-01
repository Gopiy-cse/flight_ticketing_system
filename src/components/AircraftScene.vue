<script setup lang="ts">
import {
  BackSide,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  MeshBasicMaterial,
  Shape,
  SphereGeometry,
  Vector2,
} from 'three'

function extrudedProfile(points: [number, number][], depth: number) {
  const shape = new Shape()
  shape.moveTo(points[0][0], points[0][1])
  points.slice(1).forEach(([x, y]) => shape.lineTo(x, y))
  shape.closePath()
  return new ExtrudeGeometry(shape, { depth, bevelEnabled: false })
}

const skyGeometry = new SphereGeometry(100, 40, 28)
const skyPosition = skyGeometry.getAttribute('position')
const skyColors: number[] = []
const horizonColor = new Color('#dce8f0')
const zenithColor = new Color('#718faa')
for (let i = 0; i < skyPosition.count; i += 1) {
  const height = Math.max(0, Math.min(1, (skyPosition.getY(i) / 100 + 0.12) / 1.12))
  const blend = height * height * (3 - 2 * height)
  const color = horizonColor.clone().lerp(zenithColor, blend)
  skyColors.push(color.r, color.g, color.b)
}
skyGeometry.setAttribute('color', new Float32BufferAttribute(skyColors, 3))
const skyMaterial = new MeshBasicMaterial({ side: BackSide, vertexColors: true, fog: false })
const cloudMaterial = new MeshBasicMaterial({
  color: '#edf3f5',
  transparent: true,
  opacity: 0.88,
  depthWrite: false,
})

const fuselageGeometry = new LatheGeometry(
  [
    new Vector2(0, -13),
    new Vector2(0.35, -12.85),
    new Vector2(0.8, -12.25),
    new Vector2(1.25, -10.8),
    new Vector2(1.55, -8.5),
    new Vector2(1.7, -5),
    new Vector2(1.76, 0),
    new Vector2(1.72, 5),
    new Vector2(1.58, 8.5),
    new Vector2(1.3, 10.5),
    new Vector2(0.9, 12),
    new Vector2(0.5, 12.7),
    new Vector2(0, 13),
  ],
  64,
)
fuselageGeometry.rotateX(Math.PI / 2)

const wingGeometry = extrudedProfile([
  [-1.4, -1.3],
  [-11, -4.4],
  [-11, -4.95],
  [-1.1, -2.05],
  [1.1, -2.05],
  [11, -4.95],
  [11, -4.4],
  [1.4, -1.3],
], 0.16)
wingGeometry.rotateX(Math.PI / 2)

const tailplaneGeometry = extrudedProfile([
  [-0.45, -0.35],
  [-3.1, -1.15],
  [-3.1, -1.5],
  [3.1, -1.5],
  [3.1, -1.15],
  [0.45, -0.35],
], 0.13)
tailplaneGeometry.rotateX(Math.PI / 2)

const finGeometry = extrudedProfile([
  [1.7, 0],
  [-1.35, 0],
  [-0.35, 3.2],
  [0.05, 3.2],
], 0.14)
finGeometry.rotateY(Math.PI / 2)

const finAccentGeometry = extrudedProfile([
  [1.35, 0.24],
  [-0.95, 0.24],
  [-0.72, 0.42],
  [-0.15, 1.65],
  [0.1, 2.05],
], 0.02)
finAccentGeometry.rotateY(Math.PI / 2)

const windowGeometry = new SphereGeometry(1, 16, 12)
const engineGeometry = new CylinderGeometry(0.53, 0.68, 2.2, 32, 1)
engineGeometry.rotateX(Math.PI / 2)
const engineEndGeometry = new CylinderGeometry(0.47, 0.47, 0.08, 32)
engineEndGeometry.rotateX(Math.PI / 2)
const stripeGeometry = new CylinderGeometry(0.035, 0.035, 19, 10)
stripeGeometry.rotateX(Math.PI / 2)

const windows = Array.from({ length: 20 }, (_, i) => -8.2 + i * 0.86)
const clouds: { position: [number, number, number]; scale: [number, number, number] }[] = [
  { position: [-15, -7, -17], scale: [8, 2.2, 6] },
  { position: [0, -9, -20], scale: [9, 2.5, 6] },
  { position: [15, -7, -16], scale: [8, 2.1, 6] },
  { position: [-20, -8, -3], scale: [8, 2.2, 7] },
  { position: [20, -9, 1], scale: [9, 2.5, 7] },
  { position: [-16, -8, 14], scale: [9, 2.4, 7] },
  { position: [1, -9, 19], scale: [9, 2.3, 6] },
  { position: [17, -8, 16], scale: [8, 2.4, 7] },
  { position: [-6, -11, -9], scale: [6, 1.7, 5] },
  { position: [10, -11, 9], scale: [6, 1.8, 5] },
]
</script>

<template>
  <TresMesh :geometry="skyGeometry" :material="skyMaterial" />
  <TresHemisphereLight :args="['#f5fbff', '#64788c', 2]" />
  <TresDirectionalLight :position="[-12, 20, 10]" :intensity="2.4" />
  <TresDirectionalLight :position="[10, 5, -12]" :intensity="0.8" />

  <TresMesh
    v-for="(cloud, index) in clouds"
    :key="index"
    :position="cloud.position"
    :scale="cloud.scale"
    :material="cloudMaterial"
  >
    <TresSphereGeometry :args="[1, 28, 20]" />
  </TresMesh>

  <TresGroup :rotation="[0, 0.42, 0.08]">
    <!-- smooth pressurized fuselage -->
    <TresMesh :geometry="fuselageGeometry" cast-shadow receive-shadow>
      <TresMeshStandardMaterial color="#f0f3f5" :metalness="0.18" :roughness="0.38" />
    </TresMesh>
    <TresMesh :geometry="stripeGeometry" :position="[-0.09, 1.56, 0]">
      <TresMeshStandardMaterial color="#c99a58" :metalness="0.18" :roughness="0.42" />
    </TresMesh>
    <TresMesh :geometry="stripeGeometry" :position="[0.09, 1.56, 0]">
      <TresMeshStandardMaterial color="#b52d36" :metalness="0.12" :roughness="0.44" />
    </TresMesh>

    <!-- original red and gold tail markings -->
    <TresMesh :geometry="finGeometry" :position="[0, 0.55, 10.3]" cast-shadow>
      <TresMeshStandardMaterial color="#b52d36" :metalness="0.12" :roughness="0.44" :side="DoubleSide" />
    </TresMesh>
    <TresMesh :geometry="finAccentGeometry" :position="[0.08, 0.56, 10.3]">
      <TresMeshStandardMaterial color="#d3ad72" :metalness="0.16" :roughness="0.38" :side="DoubleSide" />
    </TresMesh>

    <!-- swept wings, tailplane and vertical fin -->
    <TresMesh :geometry="wingGeometry" :position="[0, 0.02, 0]" cast-shadow receive-shadow>
      <TresMeshStandardMaterial color="#e2e8eb" :metalness="0.12" :roughness="0.48" :side="DoubleSide" />
    </TresMesh>
    <TresMesh :geometry="tailplaneGeometry" :position="[0, 0.2, 10.5]" cast-shadow>
      <TresMeshStandardMaterial color="#e2e8eb" :metalness="0.12" :roughness="0.48" :side="DoubleSide" />
    </TresMesh>

    <!-- engine nacelles and their rear openings -->
    <template v-for="side in [-1, 1]" :key="side">
      <TresMesh
        :geometry="engineGeometry"
        :position="[side * 4.2, -0.54, -2.85]"
        cast-shadow
      >
        <TresMeshStandardMaterial color="#b9c5cc" :metalness="0.3" :roughness="0.34" />
      </TresMesh>
      <TresMesh
        :geometry="engineEndGeometry"
        :position="[side * 4.2, -0.54, -1.7]"
      >
        <TresMeshStandardMaterial color="#344451" :side="DoubleSide" />
      </TresMesh>
    </template>

    <!-- cockpit glazing and cabin windows -->
    <TresMesh :position="[-0.45, 0.62, -11.9]" :scale="[0.32, 0.2, 0.09]">
      <TresSphereGeometry :args="[1, 20, 14]" />
      <TresMeshStandardMaterial color="#263d50" :metalness="0.2" :roughness="0.2" />
    </TresMesh>
    <TresMesh :position="[0.45, 0.62, -11.9]" :scale="[0.32, 0.2, 0.09]">
      <TresSphereGeometry :args="[1, 20, 14]" />
      <TresMeshStandardMaterial color="#263d50" :metalness="0.2" :roughness="0.2" />
    </TresMesh>
    <template v-for="z in windows" :key="z">
      <TresMesh
        :geometry="windowGeometry"
        :position="[1.56, 0.62, z]"
        :scale="[0.055, 0.12, 0.085]"
      >
        <TresMeshStandardMaterial color="#27455b" :metalness="0.12" :roughness="0.22" />
      </TresMesh>
      <TresMesh
        :geometry="windowGeometry"
        :position="[-1.56, 0.62, z]"
        :scale="[0.055, 0.12, 0.085]"
      >
        <TresMeshStandardMaterial color="#27455b" :metalness="0.12" :roughness="0.22" />
      </TresMesh>
    </template>

    <!-- colored navigation lights and winglet tips -->
    <TresMesh :position="[10.7, 0.28, -4.5]">
      <TresSphereGeometry :args="[0.14, 16, 12]" />
      <TresMeshBasicMaterial color="#e54d5a" />
    </TresMesh>
    <TresMesh :position="[-10.7, 0.28, -4.5]">
      <TresSphereGeometry :args="[0.14, 16, 12]" />
      <TresMeshBasicMaterial color="#4d9eff" />
    </TresMesh>
  </TresGroup>
</template>
