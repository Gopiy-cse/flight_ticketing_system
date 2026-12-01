import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { templateCompilerOptions } from '@tresjs/core'

export default defineConfig({
  // templateCompilerOptions lets Vue understand <TresMesh>, <TresGroup>... tags
  plugins: [vue({ ...templateCompilerOptions })],
  server: {
    port: 5173,
    // Forward /api calls to FastAPI, so there are no CORS headaches in dev
    proxy: { '/api': 'http://localhost:8000' },
  },
})
