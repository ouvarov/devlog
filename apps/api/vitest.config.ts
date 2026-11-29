import swc from 'unplugin-swc'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [swc.vite({ module: { type: 'es6' } })],
  test: {
    include: ['src/**/*.spec.ts'],
    // Setup hooks create PGlite (WASM cold start plus migrations), which takes over 10 s when all spec files run in parallel.
    hookTimeout: 30_000,
  },
})
