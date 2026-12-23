import * as R from '@rules';
import { planRivalTurnActions as planMirror } from '@ai2';
type S = R.GameState; type Rng = () => number;
export type Mem = any;
const has = (n: string) => typeof (R as any)[n] === 'function';
export const net = (s: S, side: R.ColonyId = 'player') => {
  const inc = inc_(s, side); return { inc, net: inc.moisture - R.getNextUpkeep(R.countColonyHexes(s.hexes, side)) };
};
export function inc_(s: S, side: R.ColonyId) {
  const e = side === 'player' ? 'rival' : 'player';
  return R.calculateTurnIncomeForColony(s.hexes, side, R.getColonyTraits(s, side), R.getColonyMold(s, side), s.yeastCells, R.getColonyEnzymes(s, side), R.getColonyMutations(s, side), R.getColonyTraits(s, e));
}
export function droughtIn(s: S) { const n = net(s).net; if (n >= 0) return 99; return Math.floor(s.resources.moisture / -n) + 1; }
const ty = (s: S, t: R.TerrainType) => R.getTerrainYieldForColony('player', t, s.playerTraits, s.playerMold, R.getColonyEnzymes(s, 'player'));
const val = (y: R.ResourceYield, wm = 1, wsp = 1) => y.sugar + y.moisture * wm + y.spores * wsp;
const cost = (s: S, k: string) => R.getClaimCostForHex(s, 'player', k) ?? 999;
const nbs = (s: S, h: R.AxialCoord) => R.HEX_DIRECTIONS.map(d => s.hexes.get(R.hexKey(h.q + d.q, h.r + d.r))).filter(Boolean) as R.HexTile[];

function buildable(s: S) { return [...s.hexes.values()].filter(h => R.canBuildDistrictOnHexForColony(s, 'player', h.key)); }
function tryBuild(s: S, d: R.DistrictType, pick: (h: R.HexTile) => number): S {
  if (s.resources.sugar < R.getDistrictCost(d, s.districtsBuiltCount)) return s;
  const c = buildable(s).map(h => ({ h, v: pick(h) })).filter(x => x.v > -1e8).sort((a, b) => b.v - a.v || (a.h.key < b.h.key ? -1 : 1));
  for (const x of c.slice(0, 3)) { const n = R.buildDistrict(s, x.h.key, d); if (n !== s) return n; }
  return s;
}
const bonusPick = (s: S, d: R.DistrictType) => (h: R.HexTile) => {
  const y = (R as any).getDistrictYieldOnHex ? (R as any).getDistrictYieldOnHex(s.hexes, h, d, s.playerTraits) : R.getDistrictYield(d, h.terrain, s.playerTraits);
  const hub = 0;
  const front = nbs(s, h).some(n => n.owner === 'rival') ? 2 : 0;
  return (val(y) + hub) * 10 - front * 5 - val(ty(s, h.terrain)) ;
};
export function affordableEvo(s: S): { kind: 'e' | 't' | 'm'; id: any; cost: number }[] {
  const out: any[] = [];
  for (const e of R.ENZYME_ORDER) if (R.canBuyEnzyme(s, e)) out.push({ kind: 'e', id: e, cost: (R as any).getEnzymeCost ? (R as any).getEnzymeCost(s, 'player') : R.CONFIG.enzymeCost });
  for (const t of R.TRAIT_ORDER) { const i = R.getTraitStatusInfo(s, 'player', t); if (i.affordable) out.push({ kind: 't', id: t, cost: i.currentCost }); }
  for (const m of R.MUTATION_PATH_ORDER) if (R.canBuyMutation(s, m)) out.push({ kind: 'm', id: m, cost: R.getMutationCost(R.getMutationLevel(s, 'player', m)) });
  return out;
}
export function buyEvo(s: S, x: { kind: string; id: any }): S {
  return x.kind === 'e' ? R.buyEnzyme(s, x.id) : x.kind === 't' ? R.buyTrait(s, x.id) : R.buyMutation(s, x.id);
}
export function conquerables(s: S) {
  const out: { h: R.HexTile; bd: R.ConquestBreakdown }[] = [];
  for (const h of s.hexes.values()) { if (h.owner !== 'rival' || !R.isAdjacentToColony(s.hexes, h, 'player')) continue; const bd = R.getConquestBreakdown(s, 'player', h.key); if (bd.canConquerIgnoringSugar) out.push({ h, bd }); }
  return out;
}
function attackSwarms(s: S, budget: number, rng: Rng, react = 1): S {
  let guard = 0; const c = R.getBacteriaAttackCostForColony(s, 'player');
  while (guard++ < 12 && s.resources.sugar >= c && budget >= c) {
    const t = s.swarms.filter(w => R.canAttackHex(s, w.key)).sort((a, b) => a.hp - b.hp)[0];
    if (!t || (guard === 1 && rng() > react)) break;
    const n = R.attackBacteria(s, t.key); if (n === s) break; s = n; budget -= c;
  } return s;
}
function attackNests(s: S, reserve: number, max: number): S {
  const c = R.getBacteriaAttackCostForColony(s, 'player'); let k = 0;
  while (k++ < max && s.resources.sugar - c >= reserve) {
    const t = s.nests.filter(w => R.canAttackHex(s, w.key)).sort((a, b) => a.hp - b.hp)[0]; if (!t) break;
    const n = R.attackBacteria(s, t.key); if (n === s) break; s = n;
  } return s;
}
// expected use of a Core item, as a person reads it off the map: hexes it touches within 3 steps x yield
export function coreValues(s: S): Record<string, number> {
  const own = [...s.hexes.values()].filter(h => h.owner === 'player');
  const near = (t: R.TerrainType, d: number) => { let n = 0; for (const h of s.hexes.values()) { if (h.terrain !== t || h.owner === 'rival') continue; if (own.some(o => R.hexDistance(o, h) <= d)) n += own.some(o => R.hexDistance(o, h) <= 2) ? 1 : 0.5; } return n; };
  const C: any = R.CONFIG;
  const pj = C.glycerolJamSeaYield.sugar, ps = C.saltPumpSaltFieldYield, pf = C.amylaseFlourDunesYield, bu = C.terrains.butter_plains.yield;
  const cap = (n: number) => Math.min(n, 9);
  const v: Record<string, number> = {
    lipase: cap(near('butter_plains', 3)) * (val(bu) - 0.7),
    pectinase: cap(near('jam_sea', 3)) * (pj - 0.7),
    halotolerance: cap(near('salt_field', 3)) * (val(ps) - 0.7),
    amylase: cap(near('flour_dunes', 3)) * (val(pf) - 0.6),
  };
  const crumb = own.filter(h => h.terrain === 'crumb').length + cap(near('crumb', 2)) * 0.5;
  v.amylase_burst = (C.amylaseCrumbCap ? Math.min(C.amylaseCrumbCap, crumb) : crumb) * C.amylaseCrumbSugarBonus * (C.amylaseCrumbPer ? 1 / C.amylaseCrumbPer : 1);
  return v;
}
export const PATH: Record<string, R.TraitPath> = { rhizopus: 'mycelium', fusarium: 'mycelium', penicillium: 'fermentation', neurospora: 'fermentation', aspergillus: 'chemistry', cladosporium: 'chemistry' };

// ---------------- NOVICE ----------------
export function novice(s: S, rng: Rng, mem: Mem): S {
  // reacts late to Moisture: only once drought is here or 1 turn away
  if (s.isDrought || droughtIn(s) <= 1) s = tryBuild(s, 'dew_tap', bonusPick(s, 'dew_tap'));
  if (droughtIn(s) <= 1 && s.isDrought) s = tryBuild(s, 'dew_tap', bonusPick(s, 'dew_tap'));
  s = attackSwarms(s, Math.max(12, s.resources.sugar * 0.5), rng, 0.85);
  const ev = affordableEvo(s); if (ev.length) s = buyEvo(s, ev[Math.floor(rng() * Math.min(3, ev.length))]);
  if (s.isGameOver) return s;
  const cq = conquerables(s).filter(x => x.bd.canConquerWithSugar);
  if (cq.length) { cq.sort((a, b) => (b.h.isCapital ? 99 : val(ty(s, b.h.terrain)) + (b.h.district ? 2 : 0)) - (a.h.isCapital ? 99 : val(ty(s, a.h.terrain)) + (a.h.district ? 2 : 0))); s = R.conquerHex(s, cq[rng() < 0.6 ? 0 : Math.floor(rng() * cq.length)].h.key); if (s.isGameOver) return s; }
  else if (rng() < 0.2) { const ks = [...R.getSpreadableYeastHexKeys(s, 'leech')]; if (ks.length) s = R.spreadYeast(s, ks[Math.floor(rng() * ks.length)], 'leech'); }
  if (s.turn % 4 === 2) s = tryBuild(s, rng() < 0.75 ? 'pin_forest' : 'spore_head', bonusPick(s, 'pin_forest'));
  const maxClaims = 4;
  for (let i = 0; i < maxClaims; i++) {
    const c = [...R.getClaimableHexKeys(s)].map(k => ({ k, h: s.hexes.get(k)! })).filter(x => cost(s, x.k) <= s.resources.sugar && x.h.terrain !== 'counter')
      .map(x => ({ ...x, v: val(ty(s, x.h.terrain)) + rng() * 0.9 })).sort((a, b) => b.v - a.v);
    if (!c.length) { // bridges when there is nothing else
      const br = [...R.getClaimableHexKeys(s)].filter(k => cost(s, k) <= s.resources.sugar); if (!br.length) break;
      const n = R.claimHex(s, br[Math.floor(rng() * br.length)]); if (n === s) break; s = n; continue;
    }
    const n = R.claimHex(s, c[0].k); if (n === s) break; s = n; if (s.isGameOver) return s;
  }
  return s;
}

// ---------------- CASUAL ----------------
export function casual(s: S, rng: Rng, mem: Mem): S {
  const path = (mem.path ??= (mem.forcePath ?? PATH[s.playerMold]));
  const tapAt = 4;
  let g = 0;
  while (g++ < 2 && (droughtIn(s) <= tapAt)) { const n = tryBuild(s, 'dew_tap', bonusPick(s, 'dew_tap')); if (n === s) break; s = n; }
  s = attackSwarms(s, 16, rng, 0.95);
  // evolution
  if (!R.hasColonyCoreUnlocked(s, 'player')) {
    const v = coreValues(s); const order = Object.entries(v).sort((a, b) => b[1] - a[1]);
    const want = mem.forceCore ?? order[0][0]; mem.wantCore = want;
    const x = affordableEvo(s).find(e => e.id === want); if (x) { s = buyEvo(s, x); mem.core = want; }
  } else {
    const ev = affordableEvo(s); const T = R.TRAIT_PATHS[path]; const left = R.CONFIG.turnLimit - s.turn;
    const score = (e: any) => {
      if (e.kind === 'm') return (R.mutationPathToTraitPath(e.id) === path ? 6 : 2) + (left > 8 ? 0 : -20);
      if (e.kind === 'e' || e.id === 'amylase_burst') { const v = coreValues(s)[e.id]; return v >= 6 ? 7 + v / 10 : -1; }
      const d = R.CONFIG.traits[e.id as R.TraitId]; if (left < 8) return d.tier === 2 ? 1 : -1;
      if (d.path !== path) return e.cost <= 15 ? 3 : -1;
      return (d.tier === 2 ? 9 : 5) + (T.tier1.indexOf(e.id) >= 0 ? -0.1 * T.tier1.indexOf(e.id) : 0);
    };
    for (let i = 0; i < 2; i++) { const l = affordableEvo(s).map(e => ({ e, v: score(e) })).filter(x => x.v > 0).sort((a, b) => b.v - a.v); if (!l.length) break; const n = buyEvo(s, l[0].e); if (n === s) break; s = n; }
  }
  // conquest
  const capD = (h: R.AxialCoord) => R.hexDistance(h, s.rival.capitalCoord);
  const cv = (h: R.HexTile) => h.isCapital ? 100 : val(ty(s, h.terrain)) + (h.district ? 3 : 0) + (path === 'fermentation' ? Math.max(0, 5 - capD(h)) : Math.max(0, 3 - capD(h)) * 0.7) + (h.damagedBy === 'player' ? 4 : 0);
  const doConquer = () => { for (let i = 0; i < 4; i++) { const c = conquerables(s).filter(x => x.bd.canConquerWithSugar && (x.h.isCapital || x.bd.cost <= Math.max(14, inc_(s, 'player').sugar * 0.8))).sort((a, b) => cv(b.h) - b.bd.cost * 0.05 - cv(a.h) + a.bd.cost * 0.05); if (!c.length) break; const n = R.conquerHex(s, c[0].h.key); if (n === s) break; s = n; if (s.isGameOver) return; } };
  doConquer(); if (s.isGameOver) return s;
  // yeast: a Leech that unlocks a take, else a Biofilm on a threatened building
  if (s.playerYeastSpreadThisTurn < 1 && s.resources.moisture >= 8 && rng() < 0.8) {
    let best: any = null;
    const opt = [...R.getSpreadableYeastHexKeys(s, 'leech')];
    const locked = s.playerConquestsThisTurn < R.getMaxConquestsPerTurn(s, 'player');
    for (const k of opt) { const h = s.hexes.get(k)!; let v = 0; for (const t of [h, ...nbs(s, h)]) { if (t.owner !== 'rival') continue; const bd = R.getConquestBreakdown(s, 'player', t.key); if (bd.biofilmProtected || !bd.touching) continue; if (bd.support < bd.needed && bd.support + 2 >= bd.needed) v = Math.max(v, cv(t)); } if (v > (locked ? 0.5 : 3) && (!best || v > best.v)) best = { k, v, t: 'leech' }; }
    for (const k of R.getSpreadableYeastHexKeys(s, 'biofilm')) { const h = s.hexes.get(k)!; if (!h.district) continue; const bd = R.getConquestBreakdown(s, 'rival', k); if (bd.touching && bd.support >= bd.needed) { const v = 4; if (!best || v > best.v) best = { k, v, t: 'biofilm' }; } }
    if (best) { s = R.spreadYeast(s, best.k, best.t); doConquer(); if (s.isGameOver) return s; }
  }
  if (R.canFerment(s) && s.resources.sugar >= R.CONFIG.fermentSugarCost + 10) s = R.ferment(s);
  s = attackNests(s, 8, 4);
  // build or claim until the Sugar is gone
  const front = conquerables(s).length > 0 && s.playerConquestsThisTurn === 0;
  for (let i = 0; i < 14; i++) {
    const sug = s.resources.sugar; const left = R.CONFIG.turnLimit - s.turn + 1;
    const m = net(s);
    const ck = [...R.getClaimableHexKeys(s)].filter(k => cost(s, k) <= sug).map(k => {
      const h = s.hexes.get(k)!; const y = ty(s, h.terrain); const c = cost(s, k);
      let v = val(y, m.net < 1 ? 1.6 : 1) * Math.min(left, 10) + 5; if (left <= 12) v += 5;
      if (h.terrain === 'counter') v = 4 + (nbs(s, h).some(n => n.owner === null && n.terrain !== 'counter' && R.isHabitableForColony('player', n.terrain, s.playerTraits, s.playerMold, R.getColonyEnzymes(s, 'player'))) ? 5 : 0);
      const near = nbs(s, h); if (near.some(n => n.owner === 'rival')) v += 4; v += Math.max(0, 9 - capD(h)) * (path === 'fermentation' ? 0.8 : 0.3);
      if (s.swarms.some(w => R.hexDistance(w, h) === 1)) v -= 8;
      if (m.net + y.moisture < 0 && s.resources.moisture + 3 * (m.net) < 3) v -= 12;
      return { k, r: (v + rng() * 2) / (c + 2), };
    }).sort((a, b) => b.r - a.r)[0];
    const pinC = R.getDistrictCost('pin_forest', s.districtsBuiltCount), spC = R.getDistrictCost('spore_head', s.districtsBuiltCount), brC = R.getDistrictCost('brush', s.districtsBuiltCount), dwC = R.getDistrictCost('dew_tap', s.districtsBuiltCount);
    const bestY = (d: R.DistrictType) => { let b = 0; for (const h of buildable(s)) b = Math.max(b, val((R as any).getDistrictYieldOnHex ? (R as any).getDistrictYieldOnHex(s.hexes, h, d, s.playerTraits) : R.getDistrictYield(d, h.terrain, s.playerTraits))); return b; };
    const opts: { r: number; f: () => S }[] = [];
    if (ck) opts.push({ r: ck.r, f: () => R.claimHex(s, ck.k) });
    if (left > 7) { opts.push({ r: bestY('pin_forest') * Math.min(left, 10) / (pinC + 2), f: () => tryBuild(s, 'pin_forest', bonusPick(s, 'pin_forest')) }); }
    opts.push({ r: bestY('spore_head') * Math.min(left, 12) * (path === 'chemistry' ? 1.25 : 0.9) / (spC + 2), f: () => tryBuild(s, 'spore_head', bonusPick(s, 'spore_head')) });
    if (droughtIn(s) <= 7) opts.push({ r: 4, f: () => tryBuild(s, 'dew_tap', bonusPick(s, 'dew_tap')) });
    const nestThreat = s.nests.filter(n => n.awake && [...s.hexes.values()].some(h => h.owner === 'player' && R.hexDistance(h, n) <= 1));
    if (nestThreat.length && !R.isHexInColonyAntibioticRange(s, 'player', nestThreat[0])) opts.push({ r: 1.8, f: () => tryBuild(s, 'brush', h => R.hexDistance(h, nestThreat[0]) <= 1 ? 1 : -1e9) });
    opts.sort((a, b) => b.r - a.r); let done = true;
    for (const o of opts) { if (o.r < 0.25) continue; const n = o.f(); if (n !== s) { s = n; done = false; break; } }
    if (s.isGameOver || done) break;
  }
  if (s.playerConquestsThisTurn < R.getMaxConquestsPerTurn(s, 'player')) doConquer();
  return s;
}

// ---------------- LAZY / RUSH ----------------
export function lazy(s: S, rng: Rng): S {
  for (let i = 0; i < 20; i++) { const c = [...R.getClaimableHexKeys(s)].filter(k => cost(s, k) <= s.resources.sugar).map(k => ({ k, v: val(ty(s, s.hexes.get(k)!.terrain)) - (s.hexes.get(k)!.terrain === 'counter' ? 1 : 0) + rng() * 0.5 })).sort((a, b) => b.v - a.v); if (!c.length) break; s = R.claimHex(s, c[0].k); if (s.isGameOver) break; } return s;
}
export function rush(s: S, rng: Rng): S {
  if (droughtIn(s) <= 1) s = tryBuild(s, 'dew_tap', bonusPick(s, 'dew_tap'));
  const D = (h: R.AxialCoord) => R.hexDistance(h, s.rival.capitalCoord);
  const cq = () => { for (let i = 0; i < 3; i++) { const c = conquerables(s).filter(x => x.bd.canConquerWithSugar).sort((a, b) => D(a.h) - D(b.h)); if (!c.length) return; const n = R.conquerHex(s, c[0].h.key); if (n === s) return; s = n; if (s.isGameOver) return; } };
  cq(); if (s.isGameOver) return s;
  const y = [...R.getSpreadableYeastHexKeys(s, 'leech')].sort((a, b) => D(s.hexes.get(a)!) - D(s.hexes.get(b)!)); if (y.length) { s = R.spreadYeast(s, y[0], 'leech'); cq(); if (s.isGameOver) return s; }
  for (const w of affordableEvo(s)) if (w.kind !== 't' || R.CONFIG.traits[w.id as R.TraitId].path !== 'chemistry') { s = buyEvo(s, w); break; }
  for (let i = 0; i < 20; i++) { const c = [...R.getClaimableHexKeys(s)].filter(k => cost(s, k) <= s.resources.sugar).map(k => ({ k, v: -D(s.hexes.get(k)!) + val(ty(s, s.hexes.get(k)!.terrain)) * 0.3 + rng() * 0.2 })).sort((a, b) => b.v - a.v); if (!c.length) break; const n = R.claimHex(s, c[0].k); if (n === s) break; s = n; if (s.isGameOver) break; }
  return s;
}

// ---------------- SKILLED: the Hard planner on a mirrored board, replayed through the real rules ----------------
const sw = (c: any): any => c === 'player' ? 'rival' : c === 'rival' ? 'player' : c;
export function mirror(s: S): S {
  const hexes = new Map<string, R.HexTile>();
  for (const [k, h] of s.hexes) {
    const o = sw(h.owner);
    hexes.set(k, { ...h, owner: o, owned: o === 'player', capitalOf: sw(h.capitalOf), settledBy: sw(h.settledBy ?? null), settledTurn: h.settledTurn == null ? undefined : h.settledTurn + (h.settledBy === 'rival' ? 1 : -1), damagedBy: sw(h.damagedBy ?? null), lostToPlayerTurn: h.conqueredByRivalTurn, conqueredByRivalTurn: h.lostToPlayerTurn, biofilmDiedBy: sw(h.biofilmDiedBy ?? null) });
  }
  const r = s.rival;
  return { ...s, seed: s.seed + 5000000, hexes, difficulty: 'hard', playerMold: r.mold, resources: r.resources, isDrought: r.isDrought, lastDroughtLostKey: r.lastDroughtLostKey, playerConquestsThisTurn: 0, playerYeastSpreadThisTurn: 0, playerFermentedThisTurn: false,
    playerCapitalCoord: r.capitalCoord, playerCapitalKey: r.capitalKey, playerTraits: r.traits, enzymes: r.enzymes, enzymesBoughtThisTurn: 0, mutations: r.mutations, mutationsBoughtThisTurn: 0,
    playerHexesLostToConquest: r.hexesLostToConquest, playerHexesLostToBacteria: r.hexesLostToBacteria, playerHexesLostTotal: r.hexesLostTotal, playerHexesConquered: r.hexesConquered, districtsBuiltCount: r.districtsBuiltCount, nestsDestroyed: r.nestsDestroyed,
    rival: { ...r, mold: s.playerMold, resources: s.resources, isDrought: s.isDrought, lastDroughtLostKey: s.lastDroughtLostKey, districtsBuiltCount: s.districtsBuiltCount, conquestsThisTurn: s.playerConquestsThisTurn, yeastSpreadThisTurn: s.playerYeastSpreadThisTurn, fermentedThisTurn: s.playerFermentedThisTurn, capitalCoord: s.playerCapitalCoord, capitalKey: s.playerCapitalKey, traits: s.playerTraits, enzymes: s.enzymes, enzymesBoughtThisTurn: s.enzymesBoughtThisTurn, mutations: s.mutations, mutationsBoughtThisTurn: s.mutationsBoughtThisTurn, hexesLostToConquest: s.playerHexesLostToConquest, hexesLostToBacteria: s.playerHexesLostToBacteria, hexesLostTotal: s.playerHexesLostTotal, hexesConquered: s.playerHexesConquered, nestsDestroyed: s.nestsDestroyed },
    yeastCells: s.yeastCells.map(c => ({ ...c, owner: sw(c.owner) })), momentum: s.momentum ? { player: s.momentum.rival, rival: s.momentum.player } : undefined } as S;
}
export function applyKey(s: S, k: string): S {
  const p = k.split(':');
  switch (p[0]) {
    case 'claim': return R.claimHex(s, p[1]); case 'conquer': return R.conquerHex(s, p[1]); case 'build': return R.buildDistrict(s, p[2], p[1] as any);
    case 'trait': return R.buyTrait(s, p[1] as any); case 'enzyme': return R.buyEnzyme(s, p[1] as any); case 'mutation': return R.buyMutation(s, p[1] as any);
    case 'attack': return R.attackBacteria(s, p[2]); case 'spread_yeast': return R.spreadYeast(s, p[2], p[1] as any); case 'ferment': return R.ferment(s);
    case 'kill_yeast': return (R as any).killEnemyYeast(s, p[1]); default: throw new Error('unknown action ' + k);
  }
}
export function skilled(s: S): S {
  const keys: string[] = []; planMirror(mirror(s), r => keys.push(r.chosen.tieKey));
  for (const k of keys) { s = applyKey(s, k); if (s.isGameOver) break; } return s;
}
export const POLICIES: Record<string, (s: S, rng: Rng, mem: Mem) => S> = { novice, casual, skilled, lazy, rush, idle: (s: S) => s };
