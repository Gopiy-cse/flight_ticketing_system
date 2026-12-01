<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { TresCanvas } from '@tresjs/core'
import { OrbitControls } from '@tresjs/cientos'
import AircraftScene from './AircraftScene.vue'

const emit = defineEmits<{ enterCabin: [] }>()

const cameraPosition = ref<[number, number, number]>([20, 15, 23])
const cameraTarget: [number, number, number] = [0, 0, 0]
const entering = ref(false)
let raf = 0

function enterCabin() {
  if (entering.value) return
  entering.value = true
  const start = performance.now()
  const duration = 1250
  const from = [...cameraPosition.value] as [number, number, number]
  const to: [number, number, number] = [4.6, 2.8, 5.4]

  function animate(now: number) {
    const progress = Math.min((now - start) / duration, 1)
    const eased = progress * progress * (3 - 2 * progress)
    cameraPosition.value = from.map((value, index) => value + (to[index] - value) * eased) as [
      number,
      number,
      number,
    ]

    if (progress < 1) {
      raf = requestAnimationFrame(animate)
    } else {
      emit('enterCabin')
    }
  }

  raf = requestAnimationFrame(animate)
}

onBeforeUnmount(() => cancelAnimationFrame(raf))
</script>

<template>
  <div class="cabin-3d aircraft-3d">
    <TresCanvas clear-color="#a9c5d8">
      <TresPerspectiveCamera :position="cameraPosition" :fov="42" :near="0.1" :far="180" />
      <OrbitControls
        make-default
        enable-damping
        :auto-rotate="!entering"
        :auto-rotate-speed="0.25"
        :target="cameraTarget"
        :min-distance="entering ? 6.5 : 22"
        :max-distance="54"
        :max-polar-angle="1.55"
      />
      <TresFog :args="['#a9c5d8', 55, 115]" />
      <AircraftScene />
    </TresCanvas>

    <div class="hud hud-top aircraft-hud">
      <div class="aircraft-title chip">
        <span>FLIGHT EXPERIENCE</span>
        <strong>Explore your aircraft</strong>
      </div>
      <span class="chip muted">Drag to orbit · scroll to zoom</span>
    </div>

    <div class="hud hud-bottom aircraft-hud-bottom">
      <span class="chip">Aircraft exterior · in-flight view</span>
      <button type="button" class="btn" :disabled="entering" @click="enterCabin">
        {{ entering ? 'Entering cabin…' : 'Select seats · Explore cabin' }}
        <span v-if="!entering" aria-hidden="true">→</span>
      </button>
    </div>
  </div>
</template>
