import {
  AxialCoord,
  CONFIG,
  DistrictType,
  GameState,
  getDistrictDefinition,
  getTraitDefinition,
  getEnzymeDefinition,
  getColonyEnzymes,
  getColonyMutations,
  getMutationDefinition,
  isHexDamagedBy,
  isYeastBlocked,
  MUTATION_PATH_ORDER,
} from './rules';
import { countsAsLand, leechBite, readCapitalDanger } from './readouts';
import type { FirstTimeId } from './firstTimes';

export type LossCause = 'rival' | 'swarm' | 'drought';

export interface BoardMark {
  key: string;
  coord: AxialCoord;
  tone: 'loss' | 'threat' | 'rival';
}

export interface TurnNotice {
  id: number;
  tone: 'loss' | 'threat' | 'rival';
  text: string;
  mark: BoardMark | null;
  /** Comes before everything else, also before what was lost. */
  first?: boolean;
  /** A longer line that is only said once. Marked as told when it is on screen. */
  tells?: FirstTimeId;
}

export interface TurnReport {
  /** Turn that has just begun. */
  turn: number;
  /** Net change of the rival's land, counted like the race bar. */
  rivalDelta: number;
  lost: Array<{ mark: BoardMark; cause: LossCause; district: DistrictType | null }>;
  /** Where the rival grew. */
  rivalClaims: BoardMark[];
  threats: BoardMark[];
  notices: TurnNotice[];
}

let seq = 1;

/** Compares the board the player left with the board they get back. */
export function buildTurnReport(
  before: GameState,
  after: GameState,
  explainLeech = false
): TurnReport {
  const rivalName = CONFIG.molds[after.rival.mold].name;
  const eaten = new Set(after.lastTurnEffects.eatenHexKeys);
  const lost: TurnReport['lost'] = [];
  const rivalClaims: BoardMark[] = [];
  const threats: BoardMark[] = [];
  let rivalDelta = 0;

  for (const [key, was] of before.hexes) {
    const now = after.hexes.get(key);
    if (!now) continue;
    if (was.owner === 'rival' && countsAsLand(was)) rivalDelta -= 1;
    if (now.owner === 'rival' && countsAsLand(now)) rivalDelta += 1;
    const coord = { q: now.q, r: now.r };
    if (was.owner === 'player' && now.owner !== 'player') {
      lost.push({
        mark: { key, coord, tone: 'loss' },
        cause: now.owner === 'rival' ? 'rival' : eaten.has(key) ? 'swarm' : 'drought',
        district: was.district,
      });
    } else if (now.owner === 'rival' && was.owner !== 'rival') {
      rivalClaims.push({ key, coord, tone: 'rival' });
    }
    if (
      now.owner === 'player' &&
      isHexDamagedBy(after, now, 'rival') &&
      !isHexDamagedBy(before, was, 'rival')
    ) {
      threats.push({ key, coord, tone: 'threat' });
    }
  }
  const knownYeast = new Set(before.yeastCells.map((c) => c.id));
  const newLeech = after.yeastCells.filter(
    (c) => c.owner === 'rival' && c.strain === 'leech' && !knownYeast.has(c.id)
  );
  for (const c of newLeech) {
    threats.push({ key: c.key, coord: { q: c.q, r: c.r }, tone: 'threat' });
  }

  const notices: TurnNotice[] = [];
  if (lost.length > 0) {
    const byRival = lost.filter((l) => l.cause === 'rival').length;
    const bySwarm = lost.filter((l) => l.cause === 'swarm').length;
    const byDrought = lost.length - byRival - bySwarm;
    const building = lost.find((l) => l.district !== null)?.district ?? null;
    const subject =
      building !== null && lost.length === 1
        ? `your ${getDistrictDefinition(building).name}`
        : lost.length === 1
          ? 'your hex'
          : `${lost.length} of your hexes`;
    const text =
      byRival === lost.length
        ? `${rivalName} took ${subject}`
        : bySwarm === lost.length
          ? `Bacteria ate ${subject}`
          : byDrought === lost.length
            ? `Drought killed ${subject}`
            : `You lost ${lost.length}: ${[
                byRival > 0 ? `${rivalName} took ${byRival}` : '',
                bySwarm > 0 ? `bacteria ate ${bySwarm}` : '',
                byDrought > 0 ? `${byDrought} dried out` : '',
              ]
                .filter(Boolean)
                .join(', ')}`;
    notices.push({
      id: seq++,
      tone: 'loss',
      text,
      mark: (lost.find((l) => l.district !== null) ?? lost[0]).mark,
    });
  }

  if (!after.isGameOver) {
    const capital = after.hexes.get(after.playerCapitalKey);
    const danger = readCapitalDanger(after);
    const dangerBefore = readCapitalDanger(before);
    if (capital && danger !== null) {
      const mark: BoardMark = {
        key: capital.key,
        coord: { q: capital.q, r: capital.r },
        tone: 'threat',
      };
      if (danger.level === 'falling') {
        // The ring stays while the danger does. The words come only when it gets worse:
        // said every turn, they stopped meaning anything
        threats.unshift(mark);
        const worse =
          dangerBefore?.level !== 'falling' ||
          (danger.missing === 0 && dangerBefore.missing > 0);
        if (worse) {
          notices.push({
            id: seq++,
            tone: 'threat',
            text: 'Your Capital can fall',
            mark,
            first: true,
          });
        }
      } else if (dangerBefore === null) {
        // Early and quiet: no ring on the board, no alarm colour
        notices.push({
          id: seq++,
          tone: 'rival',
          text: `${rivalName} has reached your Capital. Hold the hexes around it.`,
          mark,
          first: true,
        });
      }
    }
    if (newLeech.length > 0) {
      notices.push({
        id: seq++,
        tone: 'threat',
        text: explainLeech
          ? `A Leech eats ${leechBite(after)} the food around it. It leaves in ${newLeech[0].turnsLeft} turns. Your Biofilm beside it stops it.`
          : 'Enemy Leech on your border',
        tells: explainLeech ? 'leech' : undefined,
        mark: { key: newLeech[0].key, coord: { q: newLeech[0].q, r: newLeech[0].r }, tone: 'threat' },
      });
    }
    const early = describeEarlyYeast(before, after);
    if (early) notices.push({ id: seq++, tone: 'threat', ...early });
    const cutOff = after.yeastCells.find(
      (c) =>
        c.owner === 'player' &&
        c.strain === 'leech' &&
        isYeastBlocked(after.yeastCells, c) &&
        before.yeastCells.some((b) => b.id === c.id && !isYeastBlocked(before.yeastCells, b))
    );
    if (cutOff) {
      notices.push({
        id: seq++,
        tone: 'threat',
        text: 'Their yeast shut off your Leech',
        mark: { key: cutOff.key, coord: { q: cutOff.q, r: cutOff.r }, tone: 'threat' },
      });
    }
    const cracked = threats.find(
      (m) => m.key !== capital?.key && !newLeech.some((c) => c.key === m.key)
    );
    if (cracked) {
      notices.push({ id: seq++, tone: 'threat', text: 'Your hex is cracked', mark: cracked });
    }
  }

  for (const t of after.rival.traits) {
    if (!before.rival.traits.includes(t)) {
      notices.push({
        id: seq++,
        tone: 'rival',
        text: `${rivalName} evolved ${getTraitDefinition(t).name}`,
        mark: null,
      });
    }
  }
  const hadEnzymes = getColonyEnzymes(before, 'rival');
  for (const e of getColonyEnzymes(after, 'rival')) {
    if (!hadEnzymes.includes(e)) {
      notices.push({
        id: seq++,
        tone: 'rival',
        text: `${rivalName} evolved ${getEnzymeDefinition(e).name}`,
        mark: null,
      });
    }
  }
  const mutA = getColonyMutations(before, 'rival');
  const mutB = getColonyMutations(after, 'rival');
  for (const p of MUTATION_PATH_ORDER) {
    if (mutB[p] > mutA[p]) {
      notices.push({
        id: seq++,
        tone: 'rival',
        text: `${rivalName} evolved ${getMutationDefinition(p).name}`,
        mark: null,
      });
    }
  }

  return { turn: after.turn, rivalDelta, lost, rivalClaims, threats, notices };
}

/** Why a yeast of the player left before its time ran out, or null when none did. */
function describeEarlyYeast(
  before: GameState,
  after: GameState
): Pick<TurnNotice, 'text' | 'mark'> | null {
  const alive = new Set(after.yeastCells.map((c) => c.id));
  const gone = before.yeastCells.filter(
    (c) => c.owner === 'player' && c.turnsLeft > 1 && !alive.has(c.id)
  );
  if (gone.length === 0) return null;
  const thirsty = gone.filter((c) => after.playerYeastTurnMetrics.starvedKeys.includes(c.key));
  const c = thirsty[0] ?? gone[0];
  const mark: BoardMark = { key: c.key, coord: { q: c.q, r: c.r }, tone: 'threat' };
  const name = c.strain === 'biofilm' ? 'Biofilm' : 'Leech';
  if (thirsty.length > 1) {
    return { text: `${thirsty.length} yeast left early: too little Moisture`, mark };
  }
  if (thirsty.length === 1) {
    return { text: `Your ${name} left early: too little Moisture`, mark };
  }
  return {
    text:
      c.strain === 'biofilm'
        ? 'Your Biofilm is gone: you lost its hex'
        : 'Your Leech is gone: the rival lost its hex',
    mark,
  };
}

export function makeRivalNearGoalNotice(state: GameState): TurnNotice {
  return {
    id: seq++,
    tone: 'threat',
    text: `${CONFIG.molds[state.rival.mold].name} is close to winning`,
    mark: null,
  };
}

/** Everything worth visiting this turn, most important first. */
export function reportStops(report: TurnReport): BoardMark[] {
  const seen = new Set<string>();
  return [...report.lost.map((l) => l.mark), ...report.threats, ...report.rivalClaims].filter(
    (m) => (seen.has(m.key) ? false : (seen.add(m.key), true))
  );
}
