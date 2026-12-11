import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  // Rutas relativas: `dist/` funciona en la raíz o en un subdirectorio
  // (GitHub Pages, Netlify, Vercel o incluso abierto desde una carpeta).
  base: './',
  plugins: [react()],
  server: { port: 5173 },
})
