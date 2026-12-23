/**
 * Things the game explains to a player once: the first Leech, the first price that rises,
 * the first building. Kept outside the save, so a new match does not repeat them.
 */
export type FirstTimeId = 'leech' | 'core_price' | 'path_price' | 'first_building';

const TOLD_STORAGE_KEY = 'moldx_told_v1';

/** For a browser that refuses storage: at least not twice in one visit. */
const toldNow = new Set<string>();

function readTold(): string[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(TOLD_STORAGE_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function wasTold(id: FirstTimeId): boolean {
  return toldNow.has(id) || readTold().includes(id);
}

export function markTold(id: FirstTimeId): void {
  if (wasTold(id)) return;
  toldNow.add(id);
  try {
    window.localStorage.setItem(TOLD_STORAGE_KEY, JSON.stringify([...readTold(), id]));
  } catch {
    // Said again next visit, which is fine
  }
}
