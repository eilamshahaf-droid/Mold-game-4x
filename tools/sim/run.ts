import { play } from './game'; import * as R from '@rules'; import { appendFileSync, writeFileSync } from 'fs';
const A: any = Object.fromEntries(process.argv.slice(2).map(x => { const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)]; }));
const maps = (A.maps ?? 'bread_slice,leftovers,cutting_board').split(','); const cells = (A.cells ?? 'easy:novice,normal:novice,normal:casual,hard:casual,hard:skilled').split(',');
const n = +(A.n ?? 60), s0 = +(A.s0 ?? 100000); const molds = A.molds ? A.molds.split(',') : R.MOLD_ORDER;
if (A.set) { for (const kv of A.set.split(',')) { const [k, v] = kv.split(':'); const p = k.split('.'); let o: any = R.CONFIG; for (const x of p.slice(0, -1)) o = o[x]; o[p[p.length - 1]] = v === 'true' ? true : v === 'false' ? false : isNaN(+v) ? v : +v; } }
const avg = (a: number[]) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN; const f1 = (x: number) => isNaN(x) ? '-' : x.toFixed(1); const pc = (x: number) => isNaN(x) ? '-' : (100 * x).toFixed(0) + '%';
const med = (a: number[]) => { const b = [...a].sort((x, y) => x - y); return b.length ? b[b.length >> 1] : NaN; };
if (A.out) writeFileSync(A.out, '');
console.log('cell | n | win ±95 | why(win) dom/cap/pts | why(loss) dom/cap/pts | end | hx10 hx16 hx20 hx30 (me/riv) | contact | evo1 evo2 trait1 evoN rEvo | sugar left (late) | drought me/riv | cq me/riv | pp% | mono% | yeast me/riv');
for (const c of cells) {
  const [diff, policy] = c.split(':'); const res: any[] = []; const t0 = Date.now();
  for (let i = 0; i < n; i++) {
    const p = molds[i % molds.length]; const others = R.MOLD_ORDER.filter(x => x !== p); const r = others[Math.floor(i / molds.length) % 5]; const map = maps[(Math.floor(i / molds.length) + i) % maps.length];
    const g = play({ seed: s0 + i * 37, map: map as any, p, r, diff: diff as any, policy, mem: { forceCore: A.core, forcePath: A.path } }); delete g.final; res.push(g); if (A.out) appendFileSync(A.out, JSON.stringify(g) + '\n');
  }
  const w = avg(res.map(x => x.win)), ci = 1.96 * Math.sqrt(w * (1 - w) / n); const why = (v: number) => ['domination', 'capture', 'time_up'].map(q => pc(res.filter(x => x.win === v && x.reason === q).length / n)).join('/');
  const hx = (t: number) => { const a = res.filter(x => x.hx[t]); return f1(avg(a.map(x => x.hx[t][0]))) + '/' + f1(avg(a.map(x => x.hx[t][1]))); };
  const cqs = avg(res.map(x => x.contact ? x.cq / Math.max(1, x.end - x.contact) : 0)), rq = avg(res.map(x => x.contact ? x.rcq / Math.max(1, x.end - x.contact) : 0)); const C = res.reduce((a, x) => a + x.cq + x.rcq, 0);
  console.log(`${c} | ${n} | ${pc(w)} ±${(100 * ci).toFixed(0)} | ${why(1)} | ${why(0)} | ${f1(avg(res.map(x => x.end)))} | ${hx(10)} ${hx(16)} ${hx(20)} ${hx(30)} | ${f1(avg(res.filter(x => x.contact).map(x => x.contact)))} | ${f1(avg(res.filter(x => x.evoTurns[0]).map(x => x.evoTurns[0])))} ${f1(avg(res.filter(x => x.evoTurns[1]).map(x => x.evoTurns[1])))} ${f1(avg(res.filter(x => x.firstTrait).map(x => x.firstTrait)))} ${f1(avg(res.map(x => x.evo)))} ${f1(avg(res.map(x => x.rEvo)))} | ${f1(avg(res.map(x => x.sugUnspent / x.turns)))} (${f1(avg(res.filter(x => x.lateN).map(x => x.lateSug / x.lateN)))}) | ${f1(avg(res.map(x => x.dr)))}/${f1(avg(res.map(x => x.rdr)))} | ${cqs.toFixed(2)}/${rq.toFixed(2)} | ${pc(res.reduce((a, x) => a + x.pp, 0) / Math.max(1, C))} | ${pc(avg(res.map(x => x.mono / Math.max(1, x.monoN))))} | ${f1(avg(res.map(x => x.pYeast)))}/${f1(avg(res.map(x => x.rYeast)))}  [${((Date.now() - t0) / n).toFixed(0)}ms/g]`);
  if (A.molds2 || A.by) { for (const k of (A.by ?? 'p').split(',')) { const g: any = {}; for (const x of res) (g[k === 'core' ? x.core : x[k]] ??= []).push(x); console.log('   by ' + k + ': ' + Object.entries(g).map(([q, v]: any) => `${q} ${pc(avg(v.map((x: any) => x.win)))} (${v.length}, share ${pc(v.length / n)})`).join('  ')); } }
}
