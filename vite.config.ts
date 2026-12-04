import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// Identifies this build. Netlify sets COMMIT_REF; local builds use the build time.
const BUILD_ID = process.env.COMMIT_REF?.slice(0, 12) || Date.now().toString(36)

/** Writes dist/version.json so open tabs can notice that a newer build was deployed. */
function versionFile(): Plugin {
  return {
    name: 'quizrush-version-file',
    apply: 'build',
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD_ID }) })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), versionFile()],
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  // 5390: deliberately not Vite's default 5173 (often taken by other projects).
  server: { port: 5390, strictPort: true },
  preview: { port: 5391, strictPort: true },
  resolve: {
    alias: { '@': path.resolve(__dirname, './src') },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes('node_modules/@supabase')) return 'supabase'
          if (id.includes('node_modules/framer-motion') || id.includes('node_modules/motion')) return 'motion'
          if (id.includes('node_modules/react') || id.includes('node_modules/scheduler')) return 'react'
          return undefined
        },
      },
    },
  },
})
