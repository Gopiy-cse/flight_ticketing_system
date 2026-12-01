<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useAuthStore } from './stores/auth'

const auth = useAuthStore()
const router = useRouter()

function logout() {
  auth.logout()
  router.push({ name: 'search' })
}
</script>

<template>
  <header class="topbar">
    <RouterLink to="/" class="brand">✈ Skyline</RouterLink>
    <nav>
      <RouterLink to="/">Flights</RouterLink>
      <template v-if="auth.isLoggedIn">
        <RouterLink to="/bookings">My bookings</RouterLink>
        <span class="muted">Hi, {{ auth.user?.full_name.split(' ')[0] }}</span>
        <button class="btn ghost small" @click="logout">Log out</button>
      </template>
      <template v-else>
        <RouterLink to="/login">Log in</RouterLink>
        <RouterLink to="/register" class="btn small">Sign up</RouterLink>
      </template>
    </nav>
  </header>
  <main class="container">
    <RouterView />
  </main>
</template>
