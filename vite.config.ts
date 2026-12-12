import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Lucide icon files the guest app imports (outside src/admin). Only these go in the shared `icons`
// chunk; admin-only icons stay in the lazy /admin chunks so guests never download them.
function guestIconFiles(): Set<string> {
  const src = fileURLToPath(new URL('./src', import.meta.url))
  const fileOf = new Map<string, string>()
  const map = readFileSync(fileURLToPath(new URL('./node_modules/lucide-react/dist/esm/lucide-react.mjs', import.meta.url)), 'utf8')
  for (const m of map.matchAll(/export \{([^}]*)\} from '\.\/icons\/([\w-]+)\.mjs'/g))
    for (const n of m[1].matchAll(/as (\w+)/g)) fileOf.set(n[1], m[2])
  const used = new Set<string>()
  const walk = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name)
      if (e.isDirectory()) { if (p !== join(src, 'admin')) walk(p) }
      else if (/\.tsx?$/.test(e.name))
        for (const m of readFileSync(p, 'utf8').matchAll(/import \{([^}]*)\} from ['"]lucide-react['"]/g))
          for (const n of m[1].split(',')) {
            const name = n.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0]
            const f = fileOf.get(name)
            if (f) used.add(f)
          }
    }
  }
  walk(src)
  return used
}
const GUEST_ICONS = guestIconFiles()

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    rolldownOptions: {
      output: {
        // Long-lived vendor chunks (cache across app deploys). Routes and sheets are
        // split separately with React.lazy (src/screens/loaders.ts, src/sheets/registry.ts).
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler|react-router|react-router-dom|cookie|set-cookie-parser)[\\/]/, priority: 40 },
            { name: 'motion', test: /node_modules[\\/](motion|framer-motion|motion-dom|motion-utils)[\\/]/, priority: 30 },
            { name: 'sheet', test: /node_modules[\\/](vaul|@radix-ui|aria-hidden|react-remove-scroll|react-remove-scroll-bar|react-style-singleton|use-callback-ref|use-sidecar|get-nonce|tslib|detect-node-es)[\\/]/, priority: 20 },
            { name: 'qrcode', test: /node_modules[\\/]qrcode\.react[\\/]/, priority: 20 },
            // Only the icons actually imported end up here (tree-shaken); one chunk instead of ~40 tiny ones.
            // Admin-only icons are left out (see GUEST_ICONS) so they ship with the admin chunks.
            {
              name: 'icons',
              test: (id) => {
                if (!/node_modules[\\/]lucide-react[\\/]/.test(id)) return false
                const icon = /[\\/]icons[\\/]([\w-]+)\.mjs$/.exec(id)
                return !icon || GUEST_ICONS.has(icon[1])
              },
              priority: 10,
            },
            // The rest of Lucide: admin-only icons, one chunk that only /admin loads.
            { name: 'admin-icons', test: /node_modules[\\/]lucide-react[\\/]/, priority: 9 },
            // Shared app foundation used by almost every screen: components, store, data, lib.
            // Sheet.tsx stays out so vaul only loads with the (lazy) sheets.
            {
              name: 'app',
              test: (id) => /[\\/]src[\\/](components[\\/]ui|store|data|lib)[\\/]/.test(id) && !/[\\/]components[\\/]ui[\\/]Sheet\.tsx$/.test(id),
              priority: 5,
            },
          ],
        },
      },
    },
  },
})
