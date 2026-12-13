/// <reference types="vitest" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/finance-tracker/' : '/',
  plugins: [react(), tailwindcss()],
  test: { include: ['src/**/*.test.ts'] },
}))
