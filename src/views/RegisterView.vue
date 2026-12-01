<script setup lang="ts">
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'

const auth = useAuthStore()
const router = useRouter()
const fullName = ref('')
const email = ref('')
const password = ref('')
const error = ref('')
const loading = ref(false)

async function submit() {
  error.value = ''
  loading.value = true
  try {
    await auth.register(email.value, fullName.value, password.value)
    router.push('/')
  } catch (e: any) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <form class="card auth" @submit.prevent="submit">
    <h1>Create account</h1>
    <label>Full name <input v-model="fullName" minlength="2" autocomplete="name" required /></label>
    <label>Email <input v-model="email" type="email" autocomplete="email" required /></label>
    <label>Password <input v-model="password" type="password" minlength="8" autocomplete="new-password" required />
      <small class="muted">At least 8 characters</small>
    </label>
    <p v-if="error" class="error">{{ error }}</p>
    <button class="btn" :disabled="loading">{{ loading ? 'Creating…' : 'Sign up' }}</button>
    <p class="muted">Already registered? <RouterLink to="/login">Log in</RouterLink></p>
  </form>
</template>
