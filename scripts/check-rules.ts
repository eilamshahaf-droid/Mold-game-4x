// Regression check for the core rules. Run: npx tsx scripts/check-rules.ts
import {
  CONFIG,
  DIFFICULTY_ORDER,
  GameState,
  MAP_TYPE_ORDER,
  MOLD_ORDER,
  applyRivalStartOfTurn,
  buildDistrict,
  buyEnzyme,
  buyTrait,
  calculateTurnIncomeForColony,
  canAttackEnemyYeastForColony,
  canConquerHexForColony,
  claimHex,
  conquerHex,
  countColonyHexes,
  countColonyTerrainHexes,
  createInitialGameState,
  finishTurnAfterRival,
  formatYieldParts,
  getClaimableHexKeys,
  getColonyEnzymes,
  getColonyMutations,
  getColonyScoreBreakdown,
  getConquestReadout,
  getMaxConquestsPerTurn,
  getMaxYeastAlive,
  getMoistureForecast,
  getSpreadableYeastHexKeys,
  getTraitStatusInfo,
  getYeastTypeForHex,
  hexKey,
  spreadYeast,
  ENZYME_ORDER,
  TRAIT_ORDER,
} from '../src/rules';
import { planRivalTurnActions } from '../src/ai';
import { generateMap } from '../src/mapgen';
import {
  SAVES_STORAGE_KEY,
  createSaveRecord,
  deserializeGameState,
  loadSaveStore,
  saveToSlot,
  serializeGameState,
} from '../src/saves';
import { readBreakdown, readPlayerNet } from '../src/readouts';

let checks = 0;
const failures = new Map<string, number>();
function check(ok: boolean, what: string): void {
  checks++;
  if (!ok) failures.set(what, (failures.get(what) ?? 0) + 1);
}

let randomState = 1;
function random(): number {
  randomState = (Math.imul(randomState, 1103515245) + 12345) & 0x7fffffff;
  return randomState / 0x7fffffff;
}
function pick<T>(list: readonly T[]): T {
  return list[Math.floor(random() * list.length)];
}

function newGame(i: number, mapType = MAP_TYPE_ORDER[i % MAP_TYPE_ORDER.length]): GameState {
  const seed = 200000 + i * 101;
  const map = generateMap(seed, CONFIG.mapRadius, mapType);
  const mold = MOLD_ORDER[i % MOLD_ORDER.length];
  return createInitialGameState(
    seed,
    map.hexes,
    map.nests,
    map.playerCapitalCoord,
    map.rivalCapitalCoord,
    mold,
    MOLD_ORDER[(i + 1 + (i % 5)) % MOLD_ORDER.length],
    DIFFICULTY_ORDER[i % DIFFICULTY_ORDER.length],
    mapType
  );
}

function checkState(s: GameState): void {
  for (const r of [s.resources, s.rival.resources]) {
    check(r.sugar >= 0 && r.moisture >= 0 && r.spores >= 0, 'no negative resources');
    check(
      Number.isInteger(r.sugar) && Number.isInteger(r.moisture) && Number.isInteger(r.spores),
      'resources are whole numbers'
    );
    check(r.moisture <= CONFIG.moistureCap, 'Moisture stays under its cap');
  }
  check(s.playerConquestsThisTurn <= getMaxConquestsPerTurn(s, 'player'), 'player conquest limit');
  check(s.rival.conquestsThisTurn <= getMaxConquestsPerTurn(s, 'rival'), 'rival conquest limit');
  check(s.rival.yeastSpreadThisTurn <= CONFIG.yeastPerTurn, 'rival yeast per turn limit');
  check((s.rival.enzymesBoughtThisTurn ?? 0) <= CONFIG.enzymesPerTurn, 'rival enzyme limit');
  check((s.rival.mutationsBoughtThisTurn ?? 0) <= CONFIG.mutationsPerTurn, 'rival mutation limit');
  for (const side of ['player', 'rival'] as const) {
    const traits = side === 'player' ? s.playerTraits : s.rival.traits;
    check(
      s.yeastCells.filter((c) => c.owner === side).length <= getMaxYeastAlive(traits),
      'max living yeast'
    );
  }
}

function checkReadouts(s: GameState): void {
  for (const side of ['player', 'rival'] as const) {
    const enemy = side === 'player' ? 'rival' : 'player';
    for (const hex of s.hexes.values()) {
      if (hex.owner !== enemy) continue;
      const r = getConquestReadout(s, hex.key, side);
      const sugar = side === 'player' ? s.resources.sugar : s.rival.resources.sugar;
      const sum = (l: { amount: number }[]) => l.reduce((n, x) => n + x.amount, 0);
      check(r.push >= 0 && r.need >= 0 && r.missing >= 0, 'readout is never negative');
      check([r.push, r.need, r.missing, r.cost].every(Number.isInteger), 'readout is whole numbers');
      check(sum(r.reasons) === r.push && sum(r.needReasons) === r.need, 'readout reasons add up');
      check(r.missing === Math.max(0, r.need - r.push), 'readout missing');
      check(
        r.reasons.concat(r.needReasons).every((x) => x.label.split(' ').length <= 3),
        'readout labels are short'
      );
      check(
        r.canConquer === (canConquerHexForColony(s, side, hex.key) && sugar >= r.cost),
        'readout agrees with the real conquest check'
      );
      if (r.blockedCode === 'support') check(r.push < r.need, 'support block means push < need');
      if (['none', 'sugar'].includes(r.blockedCode)) {
        check(r.push >= r.need, 'push >= need when takeable');
      }
    }
  }
}

/** The cards of all hexes of a colony add up to its income, and a free hex pays what its card says. */
function checkCards(s: GameState): void {
  const card = (g: GameState, key: string) => {
    const parts = formatYieldParts(
      g.hexes.get(key)!,
      g.playerTraits,
      g.rival.traits,
      g.playerMold,
      g.rival.mold,
      g.yeastCells,
      g.enzymes,
      g.rival.enzymes,
      g.hexes
    );
    const of = (name: string) => Number(parts.find((x) => x.endsWith(name))?.split(' ')[0] ?? 0);
    return { sugar: of('Sugar'), moisture: of('Moisture'), spores: of('Spores') };
  };
  for (const side of ['player', 'rival'] as const) {
    const mine = side === 'player';
    const traits = mine ? s.playerTraits : s.rival.traits;
    const mutations = getColonyMutations(s, side);
    const income = calculateTurnIncomeForColony(
      s.hexes,
      side,
      traits,
      mine ? s.playerMold : s.rival.mold,
      s.yeastCells,
      getColonyEnzymes(s, side),
      mutations,
      mine ? s.rival.traits : s.playerTraits
    );
    const sum = { sugar: 0, moisture: 0, spores: mutations.endure * CONFIG.sporulationSpores };
    if (traits.includes('amylase_burst')) {
      sum.sugar += Math.min(CONFIG.amylaseCrumbCap, countColonyTerrainHexes(s.hexes, side, 'crumb'));
    }
    for (const hex of s.hexes.values()) {
      if (hex.owner !== side) continue;
      const c = card(s, hex.key);
      sum.sugar += c.sugar;
      sum.moisture += c.moisture;
      sum.spores += c.spores;
    }
    check(JSON.stringify(sum) === JSON.stringify(income), 'hex cards add up to the income');
  }
  for (const key of getClaimableHexKeys(s)) {
    const terrain = s.hexes.get(key)!.terrain;
    if (terrain === 'crust' || terrain === 'morsel') continue;
    const after = claimHex({ ...s, resources: { ...s.resources, sugar: 9999 } }, key);
    check(
      JSON.stringify(card(s, key)) === JSON.stringify(card(after, key)),
      'a free hex pays what its card says'
    );
  }
}

/** What the top bar promises must be what the player gets when the rival takes nothing. */
function checkForecast(s: GameState): void {
  if (s.turn >= CONFIG.turnLimit) return;
  const next = finishTurnAfterRival(
    applyRivalStartOfTurn({ ...s, nests: [], swarms: [], mapType: 'bread_slice' })
  );
  const net = readPlayerNet(s);
  const { turnsLeft } = getMoistureForecast(s, 'player');
  check(s.resources.sugar + net.sugar === next.resources.sugar, 'Sugar forecast is exact');
  check(s.resources.spores + net.spores === next.resources.spores, 'Spores forecast is exact');
  check(
    Math.max(0, Math.min(CONFIG.moistureCap, s.resources.moisture + net.moisture)) ===
      next.resources.moisture,
    'Moisture forecast is exact'
  );
  check(next.isDrought === turnsLeft <= 1, 'the drought countdown is right about next turn');
  for (const id of ['sugar', 'moisture', 'spores'] as const) {
    const lines = readBreakdown(s, id, net[id]);
    check(lines.reduce((n, l) => n + l.amount, 0) === net[id], 'income lines add up');
    check(
      s.playerTraits.length > 0 || !lines.some((l) => l.label === 'Evolution'),
      'no "Evolution" income before evolving'
    );
  }
}

function randomPlayerTurn(state: GameState): GameState {
  let s = state;
  for (let i = 0; i < 10 && !s.isGameOver; i++) {
    const roll = random();
    const before = s;
    if (roll < 0.45) {
      const keys = [...getClaimableHexKeys(s)];
      if (keys.length) s = claimHex(s, pick(keys));
    } else if (roll < 0.6) {
      const own = [...s.hexes.values()].filter((h) => h.owner === 'player');
      s = buildDistrict(s, pick(own).key, pick(['pin_forest', 'dew_tap', 'spore_head', 'brush']));
    } else if (roll < 0.8) {
      const target = [...s.hexes.values()].find((h) => getConquestReadout(s, h.key, 'player').canConquer);
      if (target) {
        const cost = getConquestReadout(s, target.key, 'player').cost;
        s = conquerHex(s, target.key);
        check(s !== before, 'canConquer means conquering works');
        check(before.resources.sugar - s.resources.sugar === cost, 'conquest costs what it says');
      }
    } else if (roll < 0.9) {
      const keys = [...getSpreadableYeastHexKeys(s)];
      if (keys.length) {
        const key = pick(keys);
        const onOwn = s.hexes.get(key)?.owner === 'player';
        s = spreadYeast(s, key);
        const cell = s.yeastCells.find((c) => c.key === key);
        check(before.resources.sugar - s.resources.sugar === CONFIG.yeastSpreadCost, 'yeast costs Sugar');
        check(cell?.strain === (onOwn ? 'biofilm' : 'leech'), 'the hex decides the yeast type');
        check(getYeastTypeForHex(s, 'player', key) === cell?.strain, 'yeast type helper');
        check(getSpreadableYeastHexKeys(s).size === 0, 'one yeast per turn');
      }
    } else {
      s = buyEnzyme(s, pick(ENZYME_ORDER));
      const trait = TRAIT_ORDER.find((t) => getTraitStatusInfo(s, 'player', t).affordable);
      if (trait) {
        const scoreBefore = getColonyScoreBreakdown(s, 'player').total;
        s = buyTrait(s, trait);
        check(getColonyScoreBreakdown(s, 'player').total === scoreBefore, 'evolving keeps your Score');
      }
    }
    checkState(s);
  }
  return s;
}

const GAMES = 24;
for (let i = 0; i < GAMES; i++) {
  randomState = 1000 + i;
  let s = newGame(i);
  while (!s.isGameOver) {
    s = randomPlayerTurn(s);
    if (s.isGameOver) break;
    if (s.turn % 5 === 0) checkReadouts(s);
    for (const c of s.yeastCells) {
      check(!canAttackEnemyYeastForColony(s, c.owner === 'player' ? 'rival' : 'player', c.key), 'yeast cannot be attacked');
    }

    checkForecast(s);
    if (s.turn % 4 === 0) checkCards(s);
    const rivalStart = applyRivalStartOfTurn(s);
    const lowMoisture = rivalStart.rival.resources.moisture < CONFIG.aiYeastMinMoisture;
    const steps = planRivalTurnActions(rivalStart);
    let prev = rivalStart;
    for (const step of steps) {
      checkState(step);
      check(step.rival.resources.sugar <= prev.rival.resources.sugar, 'rival actions never add Sugar');
      for (const c of prev.yeastCells) {
        const conquered = prev.hexes.get(c.key)?.owner !== step.hexes.get(c.key)?.owner;
        check(conquered || step.yeastCells.some((x) => x.id === c.id), 'rival never kills yeast');
      }
      prev = step;
    }
    if (lowMoisture) {
      check(prev.yeastCells.length <= rivalStart.yeastCells.length, 'rival saves yeast when Moisture is low');
    }

    s = prev.isGameOver ? prev : finishTurnAfterRival(prev);
    checkState(s);

    if (s.turn % 7 === 0) {
      const text = JSON.stringify(serializeGameState(s));
      const loaded = deserializeGameState(JSON.parse(text));
      check(loaded !== null, 'a save loads');
      if (loaded) {
        check(JSON.stringify(serializeGameState(loaded)) === JSON.stringify(serializeGameState(deserializeGameState(JSON.parse(JSON.stringify(serializeGameState(loaded))))!)), 'loading twice gives the same game');
        check(loaded.resources.sugar === s.resources.sugar && loaded.turn === s.turn, 'a save keeps resources');
        check(countColonyHexes(loaded.hexes, 'player') === countColonyHexes(s.hexes, 'player'), 'a save keeps land');
        check(loaded.sporesSpent === (s.sporesSpent ?? 0), 'a save keeps spent Spores');
        check(loaded.yeastCells.length === s.yeastCells.length, 'a save keeps yeast');
      }
    }
  }
}

// An old save: no new fields, a Dry yeast on the board
{
  const s = newGame(0);
  const raw = JSON.parse(JSON.stringify(serializeGameState(s))) as Record<string, any>;
  for (const k of ['droughtTurns', 'sporesSpent']) {
    delete raw[k];
    delete raw.rival[k];
  }
  const cap = s.playerCapitalCoord;
  raw.yeastCells = [
    { id: 'old', owner: 'player', strain: 'dry', q: cap.q + 1, r: cap.r, key: hexKey(cap.q + 1, cap.r), hp: 2, maxHp: 2, createdSeq: 1 },
  ];
  const loaded = deserializeGameState(raw);
  check(loaded !== null, 'an old save loads');
  if (loaded) {
    check(loaded.yeastCells.length === 0, 'Dry yeast from old saves is gone');
    const next = finishTurnAfterRival(applyRivalStartOfTurn(loaded));
    checkState(next);
    check(next.turn === loaded.turn + 1, 'an old save plays on');
  }
}

// A slot this version cannot read (from a newer version, or damaged) is not lost on the next autosave
{
  const stored = new Map<string, string>();
  Object.assign(globalThis, {
    window: {
      localStorage: {
        getItem: (k: string) => stored.get(k) ?? null,
        setItem: (k: string, v: string) => void stored.set(k, v),
      },
    },
  });
  const s = newGame(0);
  const good = createSaveRecord('slot-1', s);
  const newer = { ...createSaveRecord('slot-2', s), version: 99, state: { from: 'a newer version' } };
  stored.set(SAVES_STORAGE_KEY, JSON.stringify({ 'slot-1': good, 'slot-2': newer }));
  check(loadSaveStore()['slot-1'] !== null, 'a bad slot does not hide a good one');
  check(saveToSlot('autosave', s) !== null, 'the autosave is written');
  const after = JSON.parse(stored.get(SAVES_STORAGE_KEY)!);
  check(JSON.stringify(after['slot-2']) === JSON.stringify(newer), 'an unreadable slot is kept');
  check(JSON.stringify(after['slot-1']) === JSON.stringify(good), 'other slots are kept as they are');
  for (const broken of ['{"slot-1":', 'null', '[]', '5']) {
    stored.set(SAVES_STORAGE_KEY, broken);
    check(saveToSlot('autosave', s) !== null, 'a broken store can be saved to again');
    check(loadSaveStore().autosave !== null, 'and read back');
  }
}

if (failures.size > 0) {
  for (const [what, n] of failures) console.error(`FAIL  ${what} (${n}x)`);
  process.exit(1);
}
console.log(`OK: ${checks} checks in ${GAMES} games`);
