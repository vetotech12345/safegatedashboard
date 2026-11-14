import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Upper-case drive letter on Windows: a lower-case one (c:\…) makes Vite/Vitest treat "@/x" and "./x"
// imports of the same file as two different modules (two copies of stores or the API client).
const srcDir = fileURLToPath(new URL('./src', import.meta.url)).replace(/^[a-z]:/, (d) => d.toUpperCase())

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': srcDir },
    dedupe: ['react', 'react-dom'],
  },
  // Pre-bundle every runtime dependency up front. Pages are lazy-loaded, so without this the dev
  // server discovers some packages late, re-optimizes mid-session and can load two copies of React.
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'react-dom/client',
      'react/jsx-runtime',
      'react/jsx-dev-runtime',
      'react-router',
      'react-router/dom',
      '@tanstack/react-query',
      '@tanstack/react-table',
      'axios',
      'zustand',
      'zustand/middleware',
      'react-hook-form',
      '@hookform/resolvers/zod',
      'zod',
      'recharts',
      'lucide-react',
      'sonner',
      'radix-ui',
      'class-variance-authority',
      'clsx',
      'tailwind-merge',
    ],
  },
  server: { port: 5173, strictPort: true },
  preview: { port: 4173 },
  build: { sourcemap: false },
})
