<template>
  <div class="app-wrapper">
    <nav class="nav">
      <RouterLink to="/" class="nav-logo">
        <svg class="logo-plane" viewBox="0 0 24 24" fill="currentColor" width="22" height="22">
          <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z"/>
        </svg>
        <span class="logo-text">SkyBook</span>
      </RouterLink>
      <div class="nav-links">
        <RouterLink to="/" class="nav-link">Search Flights</RouterLink>
      </div>
    </nav>

    <main class="main">
      <RouterView v-slot="{ Component }">
        <Transition name="fade" mode="out-in">
          <component :is="Component" />
        </Transition>
      </RouterView>
    </main>
  </div>
</template>

<script setup>
import { RouterLink, RouterView } from 'vue-router'
</script>

<style scoped>
.app-wrapper { min-height: 100dvh; display: flex; flex-direction: column; }

.nav {
  position: fixed; top: 0; left: 0; right: 0; z-index: 100;
  display: flex; align-items: center; justify-content: space-between;
  padding: 0 28px; height: 60px;
  background: var(--bg-nav);
  border-bottom: 1px solid var(--border);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
}

.nav-logo {
  display: flex; align-items: center; gap: 10px;
  font-weight: 700; font-size: 1.1rem;
  color: var(--text-1); text-decoration: none;
}
.logo-plane { color: var(--color-primary); }
.logo-text {
  background: linear-gradient(120deg, #e2e8f0 0%, #94a3b8 100%);
  -webkit-background-clip: text; -webkit-text-fill-color: transparent;
  letter-spacing: -0.02em;
}

.nav-links { display: flex; gap: 4px; }
.nav-link {
  padding: 7px 14px; border-radius: var(--radius-sm);
  color: var(--text-2); font-size: 0.875rem; transition: var(--t);
}
.nav-link:hover, .nav-link.router-link-exact-active {
  color: var(--text-1); background: var(--bg-card);
}

.main { flex: 1; padding-top: 60px; }

@media (max-width: 640px) {
  .nav { padding: 0 14px; }
}
</style>
