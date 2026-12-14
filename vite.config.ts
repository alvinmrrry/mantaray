import { defineConfig } from 'vitest/config'

// GitHub Pages project sites are served from /<repo>/. Locally and on other hosts use root.
const base = process.env.GITHUB_ACTIONS ? '/mantaray/' : '/'

export default defineConfig({
  base,
  server: { host: '127.0.0.1', port: 5173 },
  build: { target: 'es2022' },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
})
