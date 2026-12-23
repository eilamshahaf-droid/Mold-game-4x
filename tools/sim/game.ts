import * as R from '@rules'; import { generateMap } from '@mapgen'; import { planRivalTurnActions } from '@ai';
import { POLICIES, conquerables, affordableEvo, coreValues, inc_ } from './policies';
export function mulberry(a: number) { return () => { a |= 0; a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export function play(o: { seed: number; map: R.MapTypeId; p: R.MoldId; r: R.MoldId; diff: R.DifficultyId; policy: string; mem?: any }) {
  const m = generateMap(o.seed, R.CONFIG.mapRadius, o.map);
  let s = R.createInitialGameState(o.seed, m.hexes, m.nests, m.playerCapitalCoord, m.rivalCapitalCoord, o.p, o.r, o.diff, o.map);
  const rng = mulberry(o.seed * 7 + 13), mem: any = { ...(o.mem ?? {}) };
  const st: any = { ...o, hx: {}, contact: 0, evoTurns: [] as number[], rEvo: 0, sugUnspent: 0, turns: 0, dr: 0, rdr: 0, cq: 0, rcq: 0, cqTurnsAfter: 0, pp: 0, monoN: 0, mono: 0, mono2: 0, firstTrait: 0, lateSug: 0, lateN: 0, rYeast: 0, pYeast: 0, inc: {} };
  const evoN = (s: R.GameState, c: R.ColonyId) => R.getColonyTraits(s, c).length + R.getColonyEnzymes(s, c).length + Object.values(R.getColonyMutations(s, c)).reduce((a, b) => a + b, 0);
  const owners = (s: R.GameState) => { const m = new Map<string, any>(); for (const h of s.hexes.values()) if (h.owner) m.set(h.key, h.owner); return m; };
  const lastFlip = new Map<string, number>();
  const flips = (a: Map<string, any>, s2: R.GameState) => { for (const h of s2.hexes.values()) { const b = a.get(h.key); if (b && h.owner && b !== h.owner) { if (h.owner === 'player') st.cq++; else st.rcq++; const lf = lastFlip.get(h.key); if (lf != null && s2.turn - lf <= 3) st.pp++; lastFlip.set(h.key, s2.turn); } } };
  while (!s.isGameOver) {
    st.turns++;
    if ([10, 16, 20, 30, 40].includes(s.turn)) { st.hx[s.turn] = [R.countColonyHexes(s.hexes, 'player'), R.countColonyHexes(s.hexes, 'rival')]; st.inc[s.turn] = [inc_(s, 'player').sugar, inc_(s, 'rival').sugar, inc_(s, 'player').spores, inc_(s, 'rival').spores, s.resources.sugar, s.rival.resources.sugar]; }
    if (!st.contact && R.countColonyHexesTouchingEnemy(s.hexes, 'player') > 0) st.contact = s.turn;
    if (s.isDrought) st.dr++; if (s.rival.isDrought) st.rdr++;
    if (s.turn > 3) {
      st.monoN++;
      const cq = conquerables(s).some(x => x.bd.canConquerWithSugar); const at = [...s.swarms, ...s.nests].some(w => R.canAttackHex(s, w.key)) && s.resources.sugar >= R.getBacteriaAttackCostForColony(s, 'player');
      const ev = affordableEvo(s).length > 0; const ye = R.getSpreadableYeastHexKeys(s, 'leech').size > 0 || R.getSpreadableYeastHexKeys(s, 'biofilm').size > 0;
      if (!cq && !at && !ev && !ye) { st.mono++; } if (s.turn <= 14) { st.eN = (st.eN ?? 0) + 1; if (!cq && !at && !ev && !ye) st.eM = (st.eM ?? 0) + 1; }
    }
    const e0 = evoN(s, 'player'); const y0 = s.nextYeastSeq; let ow = owners(s);
    const s1 = POLICIES[o.policy](s, rng, mem);
    flips(ow, s1); st.pYeast += s1.nextYeastSeq - y0;
    if (s1.resources.sugar < 0 || s1.resources.spores < 0) throw new Error('negative');
    const e1 = evoN(s1, 'player'); for (let i = e0; i < e1; i++) st.evoTurns.push(s1.turn);
    if (!st.firstTrait && s1.playerTraits.some(t => t !== 'amylase_burst')) st.firstTrait = s1.turn;
    st.sugUnspent += s1.resources.sugar; if (s1.turn >= 30) { st.lateSug += s1.resources.sugar; st.lateN++; }
    s = s1; if (s.isGameOver) break;
    const a = R.applyRivalStartOfTurn(s); ow = owners(a); const y1 = a.nextYeastSeq;
    const steps = planRivalTurnActions(a); const b = steps.length ? steps[steps.length - 1] : a; flips(ow, b); st.rYeast += b.nextYeastSeq - y1;
    s = b.isGameOver ? b : R.finishTurnAfterRival(b);
  }
  st.win = s.winner === 'player' ? 1 : 0; st.reason = s.gameOverReason; st.end = s.turn; st.evo = evoN(s, 'player'); st.rEvo = evoN(s, 'rival'); st.core = mem.core ?? null; st.traits = s.playerTraits; st.enz = s.enzymes; st.mut = s.mutations; st.fh = [R.countColonyHexes(s.hexes, 'player'), R.countColonyHexes(s.hexes, 'rival')]; st.sp = [R.getColonyScoreBreakdown(s,"player").spores, R.getColonyScoreBreakdown(s,"rival").spores];
  st.dist = { ...s.districtsBuiltCount }; st.rdist = { ...s.rival.districtsBuiltCount }; st.rsug = s.rival.resources.sugar; st.rtr = [...s.rival.traits, ...(s.rival.enzymes ?? [])]; st.lostB = s.playerHexesLostToBacteria; st.lead30 = st.hx[30] ?? null; st.nestsK = s.nestsDestroyed;
  st.final = s;
  return st;
}
