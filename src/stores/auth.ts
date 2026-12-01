import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api, tokenStore } from '../api/client'
import type { User } from '../types'

export const useAuthStore = defineStore('auth', () => {
  const user = ref<User | null>(null)
  const ready = ref(false)
  const isLoggedIn = computed(() => !!user.value)

  /** Called once on app start: restores the session from a saved token. */
  async function init() {
    if (ready.value) return
    if (tokenStore.get()) {
      try {
        user.value = await api.me()
      } catch {
        tokenStore.clear()
      }
    }
    ready.value = true
  }

  async function login(email: string, password: string) {
    const { access_token } = await api.login(email, password)
    tokenStore.set(access_token)
    user.value = await api.me()
  }

  async function register(email: string, fullName: string, password: string) {
    await api.register(email, fullName, password)
    await login(email, password)
  }

  function logout() {
    tokenStore.clear()
    user.value = null
  }

  return { user, ready, isLoggedIn, init, login, register, logout }
})
