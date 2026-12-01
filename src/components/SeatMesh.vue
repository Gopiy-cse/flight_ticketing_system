<script setup lang="ts">
import { computed } from 'vue'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import type { Seat } from '../types'

const props = defineProps<{
  seat: Seat
  x: number
  z: number
  state: 'available' | 'selected' | 'taken'
  hovered: boolean
}>()
const emit = defineEmits<{ select: [seat: Seat]; hover: [seat: Seat]; leave: [seat: Seat] }>()

const color = computed(() => {
  if (props.state === 'selected') return '#3ddc97'
  if (props.state === 'taken') return '#3a4263'
  return props.seat.seat_class === 'BUSINESS' ? '#d2b99a' : '#235b8c'
})
const isBusiness = computed(() => props.seat.seat_class === 'BUSINESS')
const emissive = computed(() => (props.state === 'selected' ? '#3ddc97' : '#ffffff'))
const emissiveIntensity = computed(() => {
  if (props.state === 'selected') return props.hovered ? 0.55 : 0.3
  return props.hovered && props.state === 'available' ? 0.3 : 0
})
const scale = computed<[number, number, number]>(() => (isBusiness.value ? [1.08, 1.08, 1.14] : [1, 1, 1]))
const pedestalGeometry = new RoundedBoxGeometry(0.3, 0.2, 0.32, 3, 0.04)
const cushionGeometry = new RoundedBoxGeometry(0.48, 0.16, 0.52, 4, 0.065)
const backShellGeometry = new RoundedBoxGeometry(0.48, 0.72, 0.15, 4, 0.065)
const backCushionGeometry = new RoundedBoxGeometry(0.39, 0.52, 0.09, 4, 0.04)
const headrestGeometry = new RoundedBoxGeometry(0.32, 0.16, 0.12, 4, 0.045)
const armrestGeometry = new RoundedBoxGeometry(0.06, 0.09, 0.42, 3, 0.025)
const podSideGeometry = new RoundedBoxGeometry(0.08, 0.46, 0.52, 3, 0.035)
const footrestGeometry = new RoundedBoxGeometry(0.42, 0.1, 0.36, 4, 0.04)
const trayGeometry = new RoundedBoxGeometry(0.34, 0.22, 0.035, 3, 0.02)
const screenGeometry = new RoundedBoxGeometry(0.22, 0.13, 0.025, 3, 0.018)

function onClick(e: any) {
  e.stopPropagation?.()
  emit('select', props.seat)
}
function onEnter(e: any) {
  e.stopPropagation?.()
  emit('hover', props.seat)
}
function onLeave() {
  emit('leave', props.seat)
}
</script>

<template>
  <TresGroup :position="[x, 0, z]" :scale="scale">
    <TresMesh :geometry="pedestalGeometry" :position="[0, 0.17, 0]">
      <TresMeshStandardMaterial color="#1c2639" :metalness="0.28" :roughness="0.48" />
    </TresMesh>
    <TresMesh :geometry="cushionGeometry" :position="[0, 0.35, -0.02]">
      <TresMeshStandardMaterial
        :color="color"
        :emissive="emissive"
        :emissive-intensity="emissiveIntensity"
        :roughness="0.74"
      />
    </TresMesh>
    <TresMesh :geometry="backShellGeometry" :position="[0, 0.7, 0.22]" :rotation="[0.08, 0, 0]">
      <TresMeshStandardMaterial :color="isBusiness ? '#76514a' : '#172f49'" :metalness="0.08" :roughness="0.56" />
    </TresMesh>
    <TresMesh :geometry="backCushionGeometry" :position="[0, 0.75, 0.145]" :rotation="[0.08, 0, 0]">
      <TresMeshStandardMaterial
        :color="color"
        :emissive="emissive"
        :emissive-intensity="emissiveIntensity"
        :roughness="0.76"
      />
    </TresMesh>
    <template v-if="isBusiness">
      <TresMesh :geometry="podSideGeometry" :position="[-0.29, 0.58, 0.22]">
        <TresMeshStandardMaterial color="#8c5a50" :roughness="0.64" />
      </TresMesh>
      <TresMesh :geometry="podSideGeometry" :position="[0.29, 0.58, 0.22]">
        <TresMeshStandardMaterial color="#8c5a50" :roughness="0.64" />
      </TresMesh>
      <TresMesh :geometry="footrestGeometry" :position="[0, 0.25, -0.43]">
        <TresMeshStandardMaterial color="#b89c7c" :roughness="0.72" />
      </TresMesh>
    </template>
    <template v-else>
      <TresMesh :geometry="trayGeometry" :position="[0, 0.78, 0.32]">
        <TresMeshStandardMaterial color="#c6ced5" :metalness="0.12" :roughness="0.58" />
      </TresMesh>
      <TresMesh :geometry="screenGeometry" :position="[0, 0.84, 0.296]">
        <TresMeshStandardMaterial color="#243b50" :metalness="0.18" :roughness="0.24" />
      </TresMesh>
    </template>
    <TresMesh :geometry="headrestGeometry" :position="[0, 1.12, 0.29]">
      <TresMeshStandardMaterial :color="color" :emissive="emissive" :emissive-intensity="emissiveIntensity" :roughness="0.72" />
    </TresMesh>
    <TresMesh :geometry="armrestGeometry" :position="[-0.27, 0.49, 0]">
      <TresMeshStandardMaterial color="#252f43" :metalness="0.2" :roughness="0.46" />
    </TresMesh>
    <TresMesh :geometry="armrestGeometry" :position="[0.27, 0.49, 0]">
      <TresMeshStandardMaterial color="#252f43" :metalness="0.2" :roughness="0.46" />
    </TresMesh>

    <TresMesh
      :position="[0, 0.55, 0.05]"
      @click="onClick"
      @pointer-enter="onEnter"
      @pointer-leave="onLeave"
    >
      <TresBoxGeometry :args="[0.5, 1.1, 0.62]" />
      <TresMeshBasicMaterial transparent :opacity="0" :depth-write="false" />
    </TresMesh>
  </TresGroup>
</template>
