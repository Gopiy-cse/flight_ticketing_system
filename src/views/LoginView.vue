<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'

const auth = useAuthStore()
const router = useRouter()
const route = useRoute()
const email = ref('')
const password = ref('')
const error = ref('')
const loading = ref(false)

async function submit() {
  error.value = ''
  loading.value = true
  try {
    await auth.login(email.value, password.value)
    router.push((route.query.redirect as string) || '/')
  } catch (e: any) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <form class="card auth" @submit.prevent="submit">
    <h1>Welcome back</h1>
    <label>Email <input v-model="email" type="email" autocomplete="email" required /></label>
    <label>Password <input v-model="password" type="password" autocomplete="current-password" required /></label>
    <p v-if="error" class="error">{{ error }}</p>
    <button class="btn" :disabled="loading">{{ loading ? 'Logging in…' : 'Log in' }}</button>
    <p class="muted">New here? <RouterLink to="/register">Create an account</RouterLink></p>
  </form>
</template>
