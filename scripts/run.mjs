// Run a TypeScript module with Vite's SSR loader: node scripts/run.mjs path/to/file.ts [args]
import { createServer } from 'vite';
import { resolve } from 'node:path';

const file = process.argv[2];
if (!file) {
  console.error('usage: node scripts/run.mjs <file.ts> [args]');
  process.exit(1);
}
const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true, include: [] } });
try {
  const mod = await server.ssrLoadModule(resolve(file));
  if (typeof mod.main === 'function') await mod.main(process.argv.slice(3));
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await server.close();
}
