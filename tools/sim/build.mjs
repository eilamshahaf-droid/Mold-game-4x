// Bundles the headless simulator against one copy of the rules.
// Usage: node tools/sim/build.mjs [src dir = src] [out file = tools/sim/out/sim.mjs]
// Build a second copy from another src dir to compare rules before and after a change.
import { build } from 'esbuild';
import path from 'path';
import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.resolve(process.argv[2] ?? path.join(here, '../../src'));
const out = path.resolve(process.argv[3] ?? path.join(here, 'out/sim.mjs'));
await build({
  entryPoints: [path.join(here, 'run.ts')], bundle: true, platform: 'node', format: 'esm', outfile: out, logLevel: 'error',
  plugins: [{ name: 'game-src', setup(b) {
    b.onResolve({ filter: /^@/ }, (a) => {
      if (a.path === '@ai2') return { path: path.join(src, 'ai.ts'), suffix: '?2' };
      const n = a.path.slice(1);
      if (['ai', 'rules', 'mapgen', 'saves'].includes(n)) return { path: path.join(src, n + '.ts') };
    });
  } }],
});
console.log('built', path.relative(process.cwd(), out), 'from', path.relative(process.cwd(), src) || src);
