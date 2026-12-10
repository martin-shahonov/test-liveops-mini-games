import { createServer } from 'vite'
import fs from 'node:fs'
const root = process.cwd()
const server = await createServer({ root, server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } })
const pub = root + '/public'
globalThis.fetch = async (url) => ({ json: async () => JSON.parse(fs.readFileSync(pub + url, 'utf8')), ok: true })
const out = {}
try {
  const wheelSkin = await server.ssrLoadModule('/src/games/daily-wheel/skin/loadSkin.ts')
  const wheelAssets = await server.ssrLoadModule('/src/games/daily-wheel/assets.ts')
  const base = '/test-liveops-assets/daily-wheel/'
  const { skin } = await wheelSkin.loadSkin(base, 'Ruby')
  out.wheel = wheelAssets.boardAssets(skin, base).map(a => a.src)
} catch (e) { out.wheelError = String(e.stack || e).slice(0, 600) }
try {
  const sk = await server.ssrLoadModule('/src/games/daily-scratcher/skin/loadSkin.ts')
  const mod = await server.ssrLoadModule('/src/games/daily-scratcher/assets.ts')
  const back = await server.ssrLoadModule('/src/games/daily-scratcher/backend/mockBackend.ts')
  const base = '/test-liveops-assets/daily-scratcher/'
  const skin = await sk.loadSkin(base)
  const card = await new back.MockScratcherBackend().card()
  out.scratcher = mod.cardAssets(skin, card, base).map(a => a.src)
} catch (e) { out.scratcherError = String(e.stack || e).slice(0, 600) }
fs.writeFileSync('/tmp/assets.json', JSON.stringify(out, null, 1))
await server.close()
console.log(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, Array.isArray(v) ? v.length : v])))
process.exit(0)
