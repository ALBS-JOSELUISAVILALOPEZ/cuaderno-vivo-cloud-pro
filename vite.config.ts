/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

// `npm run build` genera la app normal (dist/) para Vercel o Cloudflare.
// `npm run build:single` genera un único archivo HTML autocontenido
// (dist-single/index.html) que se abre con doble clic, sin servidor ni internet.
export default defineConfig(({ mode }) => {
  const single = mode === 'single'
  return {
    plugins: single ? [react(), viteSingleFile()] : [react()],
    server: { port: 5173, strictPort: false },
    // La integración de Supabase en Vercel crea las claves públicas con el prefijo NEXT_PUBLIC_.
    // Solo se exponen esos prefijos (nunca la clave de servicio, que no lleva prefijo público).
    envPrefix: ['VITE_', 'NEXT_PUBLIC_'],
    // En Vercel: 'production' (dirección principal), 'preview' (vista previa de un PR) o vacío (local).
    define: { __ENTORNO__: JSON.stringify(process.env.VERCEL_ENV ?? '') },
    build: single
      ? { outDir: 'dist-single', assetsInlineLimit: 100_000_000, chunkSizeWarningLimit: 100_000 }
      : { outDir: 'dist', chunkSizeWarningLimit: 2000 },
    test: {
      include: ['src/**/*.test.ts'],
      environment: 'node',
    },
  }
})
