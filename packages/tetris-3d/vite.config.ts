import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'
import AutoImport from 'unplugin-auto-import/vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, __dirname)
  return {
    base: env.VITE_APP_PATHNAME || '/',
    plugins: [
      vue(),
      AutoImport({
        imports: ['vue'],
        dirs: ['./src/composables'],
        eslintrc: { enabled: true }
      })
    ]
  }
})
