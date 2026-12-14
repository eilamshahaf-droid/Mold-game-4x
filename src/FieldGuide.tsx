import React, { useEffect, useRef, useState } from 'react';
import {
  BacteriaNest,
  BacteriaSwarm,
  CONFIG,
  DISTRICT_ORDER,
  DistrictType,
  ENZYME_ORDER,
  MAP_TYPE_ORDER,
  MOLD_ORDER,
  MapTypeId,
  MoldId,
  ResourceYield,
  TRAIT_PATHS,
  TRAIT_PATH_ORDER,
  TerrainType,
  YeastCell,
  getMapTypeDefinition,
  getMoldDefinition,
  traitPathToMutationPath,
} from './rules';
import { drawTerrainSwatch } from './drawTerrain';
import {
  drawCapitalDome,
  drawCrawlingSwarm,
  drawDistrictStructure,
  drawMoldPatchPreview,
  drawSlimeNest,
  drawYeastCell,
} from './drawMoldAndBacteria';

export type GuideTabId =
  | 'what'
  | 'turn'
  | 'resources'
  | 'terrain'
  | 'buildings'
  | 'evolution'
  | 'yeast_bacteria'
  | 'molds'
  | 'maps'
  | 'win'
  | 'tips';

interface FieldGuideProps {
  open: boolean;
  playerMold: MoldId;
  currentMapType: MapTypeId;
  initialTab?: GuideTabId;
  onTabViewed?: (tab: GuideTabId) => void;
  onReopenWelcome: () => void;
  onClose: () => void;
}

const GUIDE_TABS: readonly { id: GuideTabId; label: string }[] = [
  { id: 'what', label: 'What is this?' },
  { id: 'turn', label: 'A turn' },
  { id: 'resources', label: 'Resources' },
  { id: 'terrain', label: 'Terrain' },
  { id: 'buildings', label: 'Buildings' },
  { id: 'evolution', label: 'Evolution' },
  { id: 'yeast_bacteria', label: 'Yeast & Bacteria' },
  { id: 'molds', label: 'Molds' },
  { id: 'maps', label: 'Maps' },
  { id: 'win', label: 'How to win' },
  { id: 'tips', label: 'First game tips' },
];

const TERRAIN_GUIDE_ORDER: readonly TerrainType[] = [
  'crumb',
  'seed_hills',
  'marsh',
  'butter_plains',
  'flour_dunes',
  'jam_sea',
  'salt_field',
  'burnt_lands',
  'crust',
  'counter',
  'morsel',
];

const TERRAIN_FLAVOUR: Record<TerrainType, string> = {
  crumb: 'the soft inside of the bread',
  seed_hills: 'seeds baked into the dough',
  marsh: 'a wet patch',
  butter_plains: 'a smear of butter',
  flour_dunes: 'dry flour, cheap to claim',
  jam_sea: 'too sweet for most molds',
  salt_field: 'salt kills most molds',
  burnt_lands: 'charred toast, only fire-loving molds live here',
  crust: 'the hard edge',
  counter:
    'bare kitchen counter, the sea between food islands; you can stretch a thin bridge over it',
  morsel: 'a lone crumb on the counter',
};

const DISTRICT_REAL_LIFE: Record<DistrictType, string> = {
  pin_forest: 'the forest of tiny stalks you see on old bread.',
  dew_tap: 'hyphae that pull water from the surface.',
  spore_head: 'the fuzzy tips that release spores into the air.',
  brush: 'many molds make antibiotics to keep bacteria away.',
};

const MOLD_BIOLOGY: Record<MoldId, string> = {
  penicillium:
    'The blue-green mold on old bread and oranges. In 1928 Alexander Fleming noticed that it killed bacteria around it, and discovered penicillin. In the game: attacks on bacteria cost 2 Sugar instead of 4, while conquests cost ×1.2.',
  neurospora:
    'An orange-pink bread mold that is famous for appearing after fires: heat wakes up its spores, and it is often the first thing to grow on burnt plants. In the game: claims Burnt Lands and gains Momentum (−10% conquest cost per consecutive conquest turn, up to −30%), but conquered hexes never get Settling.',
  fusarium:
    'A pink-purple mold that attacks living plants from the inside and causes wilt diseases in crops like bananas and wheat. In the game: claiming or conquering terrain that matches an adjacent Fusarium hex costs ×0.8, while any other terrain costs ×1.3.',
  aspergillus:
    'A yellow-green to black mold. One species, Aspergillus niger, is used by industry to make citric acid, the sour in soft drinks. In the game: enemies pay ×1.3 to conquer its hexes, while its own claims cost ×1.05.',
  rhizopus:
    'Black bread mold. It is one of the fastest-growing molds and spreads with runners that arch over the surface. In the game: claiming empty hexes costs ×0.8, while enemies conquer its hexes at ×0.8 cost.',
  cladosporium:
    'One of the most common molds in the air, dark olive to black. Its dark pigment, melanin, protects it from sun and drying out. In the game: its non-Capital hexes take 2 hits to fall (×0.65 cost per hit), while its own conquests cost ×1.5.',
};

const MAP_DESCRIPTIONS: Record<MapTypeId, string> = {
  bread_slice:
    'One big slice: soft Crumb in the middle, hard Crust around the edge, and patches of seeds, butter, jam, salt and burnt toast.',
  leftovers:
    'Food islands on a kitchen counter. Each mold starts on its own island and must bridge the counter to reach the rest.',
  cutting_board:
    'Two big continents of food with a few small islands between them.',
};

function formatYieldList(y: ResourceYield): string {
  const parts: string[] = [];
  if (y.sugar !== 0) parts.push(`+${y.sugar} Sugar`);
  if (y.moisture !== 0) parts.push(`+${y.moisture} Moisture`);
  if (y.spores !== 0) parts.push(`+${y.spores} ${y.spores === 1 ? 'Spore' : 'Spores'}`);
  return parts.length > 0 ? parts.join(', ') : 'None';
}

const TerrainSwatchCanvas: React.FC<{ terrain: TerrainType; size?: number }> = ({
  terrain,
  size = 54,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawTerrainSwatch(ctx, terrain, size, size);
  }, [terrain, size]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className="shrink-0"
      aria-hidden="true"
    />
  );
};

const DistrictArtCanvas: React.FC<{
  district: DistrictType;
  mold: MoldId;
  backdropTerrain: TerrainType;
  size?: number;
}> = ({ district, mold, backdropTerrain, size = 62 }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawTerrainSwatch(ctx, backdropTerrain, size, size);
    drawDistrictStructure(
      ctx,
      district,
      size / 2,
      size / 2,
      size * 0.44,
      'player',
      mold,
      undefined,
      0,
      true,
      false
    );
  }, [district, mold, backdropTerrain, size]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className="shrink-0"
      aria-hidden="true"
    />
  );
};

const CapitalArtCanvas: React.FC<{ mold: MoldId; size?: number }> = ({
  mold,
  size = 56,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawTerrainSwatch(ctx, 'crumb', size, size);
    drawCapitalDome(ctx, size / 2, size / 2, size * 0.44, 0, true, 'player', mold, false);
  }, [mold, size]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className="shrink-0"
      aria-hidden="true"
    />
  );
};

const UnitArtCanvas: React.FC<{
  kind: 'yeast' | 'nest' | 'swarm';
  mold: MoldId;
  size?: number;
}> = ({ kind, mold, size = 60 }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawTerrainSwatch(ctx, kind === 'yeast' ? 'flour_dunes' : 'crumb', size, size);

    if (kind === 'yeast') {
      const sampleCell: YeastCell = {
        id: 'guide-yeast',
        owner: 'player',
        strain: 'leech',
        q: 0,
        r: 0,
        key: '0,0',
        hp: CONFIG.yeastMaxHp,
        maxHp: CONFIG.yeastMaxHp,
        turnsLeft: CONFIG.yeastLeechLifespan,
        createdSeq: 1,
      };
      drawYeastCell(
        ctx,
        sampleCell,
        size / 2,
        size / 2,
        size * 0.46,
        mold,
        0,
        true
      );
    } else if (kind === 'nest') {
      const sampleNest: BacteriaNest = {
        id: 'guide-nest',
        q: 0,
        r: 0,
        key: '0,0',
        hp: CONFIG.nestMaxHp,
        maxHp: CONFIG.nestMaxHp,
        awake: true,
        spawnTimer: 2,
      };
      drawSlimeNest(ctx, sampleNest, size / 2, size / 2, size * 0.46, 0, true);
    } else {
      const sampleSwarm: BacteriaSwarm = {
        id: 'guide-swarm',
        nestId: 'guide-nest',
        q: 0,
        r: 0,
        key: '0,0',
        hp: CONFIG.swarmMaxHp,
        maxHp: CONFIG.swarmMaxHp,
      };
      drawCrawlingSwarm(ctx, sampleSwarm, size / 2, size / 2, size * 0.46, 0, true, false);
    }
  }, [kind, mold, size]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      style={{ width: size, height: size }}
      className="shrink-0"
      aria-hidden="true"
    />
  );
};

const MoldSwatchCanvas: React.FC<{ mold: MoldId }> = ({ mold }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const width = 92;
    const height = 56;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawMoldPatchPreview(ctx, mold, width, height, 0, true);
  }, [mold]);

  return (
    <canvas
      ref={canvasRef}
      width={92}
      height={56}
      className="h-14 w-[92px] shrink-0 rounded-lg border border-white/12"
      aria-hidden="true"
    />
  );
};

export const FieldGuide: React.FC<FieldGuideProps> = ({
  open,
  playerMold,
  currentMapType,
  initialTab,
  onTabViewed,
  onReopenWelcome,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<GuideTabId>(initialTab ?? 'what');
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const onTabViewedRef = useRef(onTabViewed);
  onTabViewedRef.current = onTabViewed;
  const moldDef = getMoldDefinition(playerMold);

  useEffect(() => {
    if (open && initialTab) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  useEffect(() => {
    if (!open) return;
    onTabViewedRef.current?.(activeTab);
  }, [open, activeTab]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
  }, [activeTab, open]);

  if (!open) return null;

  const currentMapDef = getMapTypeDefinition(currentMapType);
  const currentDomPct = Math.round(currentMapDef.dominationFraction * 100);
  const capitalBonusText = formatYieldList(CONFIG.capitalBonus);

  const getTerrainGiveAndRequirement = (
    terrain: TerrainType
  ): { gives: string; requirement: string | null } => {
    const def = CONFIG.terrains[terrain];
    if (terrain === 'butter_plains') {
      return {
        gives: formatYieldList(def.yield),
        requirement: `Needs Lipase enzyme (${CONFIG.enzymeCost} Spores)`,
      };
    }
    if (terrain === 'jam_sea') {
      return {
        gives: `${formatYieldList(CONFIG.glycerolJamSeaYield)} (unlocked)`,
        requirement: `Needs Pectinase enzyme (${CONFIG.enzymeCost} Spores)`,
      };
    }
    if (terrain === 'salt_field') {
      return {
        gives: `${formatYieldList(CONFIG.saltPumpSaltFieldYield)} (unlocked)`,
        requirement: `Needs Halotolerance enzyme (${CONFIG.enzymeCost} Spores)`,
      };
    }
    if (terrain === 'burnt_lands') {
      return {
        gives: `${formatYieldList(CONFIG.rivalBurntLandsYield)} (Neurospora)`,
        requirement: `Only ${CONFIG.molds.neurospora.name} (Fire Waker)`,
      };
    }
    if (terrain === 'crust') {
      return {
        gives: `Turns into Crumb (${formatYieldList(CONFIG.terrains.crumb.yield)})`,
        requirement: `Needs ${CONFIG.traits.citric_etch.name} trait (+${CONFIG.citricEtchExtraSugarCost} Sugar)`,
      };
    }
    if (terrain === 'counter') {
      return {
        gives: 'None',
        requirement: `Bridge: +${CONFIG.bridgeExtra} Sugar to claim`,
      };
    }
    if (terrain === 'flour_dunes') {
      return {
        gives: `${formatYieldList(def.yield)} (+2 Sugar with Amylase)`,
        requirement: `-${CONFIG.flourDunesDiscount} Sugar claim discount`,
      };
    }
    return {
      gives: formatYieldList(def.yield),
      requirement: null,
    };
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="field-guide-title"
      className="fixed inset-0 z-50 flex flex-col bg-[#0b0d12]/96 text-slate-100 backdrop-blur-md"
    >
      {/* Top sticky header with always-visible Close button */}
      <div className="shrink-0 border-b border-white/10 bg-[#0e131e]">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <h2
              id="field-guide-title"
              className="text-lg font-bold tracking-tight text-white"
            >
              Field Guide
            </h2>
            <p className="text-[11px] text-slate-400">
              How MoldX works — rules, species & real biology
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 shrink-0 items-center justify-center rounded-lg border border-white/16 bg-white/8 px-3.5 text-xs font-bold text-slate-100 transition-colors hover:border-white/30 hover:bg-white/14 active:scale-[0.98]"
          >
            Close
          </button>
        </div>

        {/* Horizontally scrollable tabs */}
        <div className="mx-auto max-w-3xl overflow-x-auto px-3 pb-2.5 sm:px-5">
          <div className="flex w-max items-center gap-1.5" role="tablist">
            {GUIDE_TABS.map((tab) => {
              const selected = tab.id === activeTab;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveTab(tab.id)}
                  className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-all ${
                    selected
                      ? 'shadow-sm'
                      : 'border-white/10 bg-white/4 text-slate-300 hover:border-white/22 hover:text-white'
                  }`}
                  style={
                    selected
                      ? {
                          borderColor: moldDef.color,
                          backgroundColor: `${moldDef.color}26`,
                          color: moldDef.textColor,
                        }
                      : undefined
                  }
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Scrollable content body */}
      <div
        ref={scrollBodyRef}
        className="flex-1 overflow-y-auto px-4 py-5 pb-[max(2rem,env(safe-area-inset-bottom))] sm:px-6"
      >
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
          {/* TAB 1: What is this? */}
          {activeTab === 'what' && (
            <div className="flex flex-col gap-3.5">
              <div className="rounded-xl border border-white/10 bg-[#111622] p-4 sm:p-5">
                <h3 className="text-base font-bold text-white">What is MoldX?</h3>
                <div className="mt-3 flex flex-col gap-3 text-sm leading-relaxed text-slate-300">
                  <p>
                    MoldX is a 4X strategy game. 4X means eXplore, eXpand, eXploit and
                    eXterminate: you start small, grow across the map, use what the land
                    gives you, and push out your rival. Famous examples are Civilization
                    and Polytopia.
                  </p>
                  <p>
                    It is turn based: you act, then the rival acts. Nothing happens while
                    you think.
                  </p>
                  <p>
                    Instead of nations you play a mold, and the world is food: a slice of
                    bread, or leftovers on a kitchen counter. Every mold in the game is a
                    real species, and its special ability comes from what it really does.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#111622] px-4 py-3">
                <span className="text-xs text-slate-300">
                  Want to see the 3-page welcome intro again?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onReopenWelcome();
                  }}
                  className="shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors hover:brightness-115"
                  style={{
                    borderColor: `${moldDef.color}66`,
                    backgroundColor: `${moldDef.color}1e`,
                    color: moldDef.textColor,
                  }}
                >
                  Open welcome
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: A turn */}
          {activeTab === 'turn' && (
            <div className="rounded-xl border border-white/10 bg-[#111622] p-4 sm:p-5">
              <h3 className="text-base font-bold text-white">How a turn works</h3>
              <ol className="mt-3.5 flex flex-col gap-3">
                {[
                  `Start of turn: you collect Sugar, Moisture and Spores from your hexes and buildings, and pay Moisture to keep your colony alive (1 for every ${CONFIG.upkeepDivisor} hexes).`,
                  'Claim: tap an empty hex that touches your colony and pay Sugar. Each new hex costs a bit more than the last.',
                  'Build: tap one of your hexes to build a district on it.',
                  'Evolve: open EVOLVE and spend Spores on a trait.',
                  `Conquer: take a rival hex if you surround it with more of your hexes than they have around it. A hex you just lost is Settling for one turn – you need +${CONFIG.settlingExtraSupport} support to take it back. Build pressure or flank it first. Worn hexes fought over repeatedly cost +50% more per recent flip (resets after ${CONFIG.wornHexWindow} quiet turns).`,
                  'Tap END TURN. The rival plays, then bacteria move.',
                ].map((step, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-3 rounded-lg border border-white/8 bg-[#0d121c] p-3 text-sm leading-relaxed text-slate-200"
                  >
                    <span
                      className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold"
                      style={{
                        backgroundColor: `${moldDef.color}26`,
                        color: moldDef.textColor,
                      }}
                    >
                      {idx + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}

          {/* TAB 3: Resources */}
          {activeTab === 'resources' && (
            <div className="flex flex-col gap-3">
              <div className="rounded-xl border border-white/10 bg-[#111622] p-4">
                <div className="font-mono text-sm font-bold text-amber-200">Sugar</div>
                <p className="mt-1 text-sm leading-relaxed text-slate-300">
                  Pays for claiming hexes and building. Comes from Crumb, Seed Hills,
                  Butter and Pin Forests.
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#111622] p-4">
                <div className="font-mono text-sm font-bold text-sky-300">Moisture</div>
                <p className="mt-1 text-sm leading-relaxed text-slate-300">
                  Keeps you alive. If it runs out you are in drought: claims cost double
                  and you lose your farthest hex each turn. Max{' '}
                  <span className="font-mono font-semibold text-white">
                    {CONFIG.moistureCap}
                  </span>
                  . Comes from Marsh and Dew Taps.
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#111622] p-4">
                <div
                  className="font-mono text-sm font-bold"
                  style={{ color: moldDef.textColor }}
                >
                  Spores
                </div>
                <p className="mt-1 text-sm leading-relaxed text-slate-300">
                  Pays for evolution, and decides the winner if time runs out. Comes from
                  Butter and Spore Heads.
                </p>
              </div>

              <div className="flex items-center gap-3.5 rounded-xl border border-white/12 bg-[#111622] p-4">
                <CapitalArtCanvas mold={playerMold} size={56} />
                <div>
                  <div className="text-sm font-bold text-white">Capital bonus</div>
                  <p className="mt-0.5 text-sm leading-relaxed text-slate-300">
                    Your Capital always adds{' '}
                    <span className="font-mono font-semibold text-white">
                      {capitalBonusText}
                    </span>
                    .
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: Terrain */}
          {activeTab === 'terrain' && (
            <div className="flex flex-col gap-2.5">
              {TERRAIN_GUIDE_ORDER.map((terrainId) => {
                const def = CONFIG.terrains[terrainId];
                const { gives, requirement } = getTerrainGiveAndRequirement(terrainId);
                const isKitchenOnly = terrainId === 'counter' || terrainId === 'morsel';
                return (
                  <div
                    key={terrainId}
                    className="flex items-start gap-3.5 rounded-xl border border-white/10 bg-[#111622] p-3"
                  >
                    <TerrainSwatchCanvas terrain={terrainId} size={54} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-white">{def.name}</span>
                          {isKitchenOnly && (
                            <span className="rounded border border-white/14 bg-white/6 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                              Kitchen maps
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-xs font-semibold text-amber-200">
                          {gives}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-300">
                        {TERRAIN_FLAVOUR[terrainId]}
                      </p>
                      {requirement && (
                        <div className="mt-1.5 text-[11px] font-semibold text-teal-300">
                          {requirement}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 5: Buildings */}
          {activeTab === 'buildings' && (
            <div className="flex flex-col gap-2.5">
              {DISTRICT_ORDER.map((districtId) => {
                const def = CONFIG.districts[districtId];
                const backdrop: TerrainType = def.bonusTerrain ?? 'crumb';
                const costLabel = `Base ${def.baseCost} Sugar (+${CONFIG.districtCostStep} each)`;

                let effectLine = '';
                if (districtId === 'brush') {
                  effectLine = `Antibiotics damage bacteria within range ${CONFIG.baseBrushRange} (${CONFIG.antibioticHaloRange} with ${CONFIG.traits.antibiotic_halo.name}).`;
                } else {
                  const baseStr = formatYieldList(def.baseYield);
                  if (def.bonusTerrain && def.bonusYield) {
                    const bonusTerrainName = CONFIG.terrains[def.bonusTerrain].name;
                    effectLine = `${baseStr} (${formatYieldList(def.bonusYield)} on ${bonusTerrainName}).`;
                  } else {
                    effectLine = `${baseStr}.`;
                  }
                }

                return (
                  <div
                    key={districtId}
                    className="flex items-start gap-3.5 rounded-xl border border-white/10 bg-[#111622] p-3.5"
                  >
                    <DistrictArtCanvas
                      district={districtId}
                      mold={playerMold}
                      backdropTerrain={backdrop}
                      size={62}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-sm font-bold text-white">{def.name}</span>
                        <span className="font-mono text-xs font-semibold text-amber-200">
                          {costLabel}
                        </span>
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-slate-200">
                        {effectLine}
                      </p>
                      <p className="mt-1 text-xs italic text-slate-400">
                        In real life: {DISTRICT_REAL_LIFE[districtId]}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 6: Evolution */}
          {activeTab === 'evolution' && (
            <div className="flex flex-col gap-4">
              <div className="space-y-2 rounded-xl border border-white/10 bg-[#111622] p-4 text-sm leading-relaxed text-slate-300">
                <p>
                  Start in <strong className="text-amber-300">Core</strong> (buy
                  Amylase or any {CONFIG.enzymeCost}-Spore Enzyme) to open the
                  three win paths:
                </p>
                <ul className="space-y-1 text-xs text-slate-200">
                  <li>
                    <strong className="text-emerald-300">Spread:</strong> win by
                    territory.
                  </li>
                  <li>
                    <strong className="text-rose-300">Invade:</strong> win by
                    taking the rival Capital.
                  </li>
                  <li>
                    <strong className="text-purple-300">Endure:</strong> win on
                    points at Turn {CONFIG.turnLimit}.
                  </li>
                </ul>
                <p className="text-xs text-slate-300">
                  Every trait is half price when you meet its condition. Tier 2
                  opens after{' '}
                  <span className="font-mono font-semibold text-white">
                    {CONFIG.tier2UnlockPerPath}
                  </span>{' '}
                  Tier 1 traits in that path (pick one in Invade or Endure).
                  Each path also ends in a repeatable{' '}
                  <strong className="text-white">Tier 3 Mutation</strong> (up to
                  level {CONFIG.mutationMaxLevel}, {CONFIG.mutationBaseCost} /{' '}
                  {CONFIG.mutationBaseCost + CONFIG.mutationStepCost} /{' '}
                  {CONFIG.mutationBaseCost + CONFIG.mutationStepCost * 2}{' '}
                  Spores, 1 per turn).
                </p>
              </div>

              {TRAIT_PATH_ORDER.map((pathId) => {
                const pathDef = TRAIT_PATHS[pathId];
                const ids = [...pathDef.tier1, ...pathDef.tier2];
                const mutPath = traitPathToMutationPath(pathId);
                const mutDef = mutPath ? CONFIG.mutations[mutPath] : null;
                return (
                  <div key={pathId} className="flex flex-col gap-2">
                    <div className="flex items-baseline justify-between px-0.5">
                      <h3
                        className="text-xs font-bold uppercase tracking-wider"
                        style={{ color: pathDef.color }}
                      >
                        {pathDef.name}
                      </h3>
                      <span className="text-[11px] text-slate-400">
                        {pathDef.subtitle}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {ids.map((traitId) => {
                        const def = CONFIG.traits[traitId];
                        const halfPrice = Math.floor(
                          def.baseCost / CONFIG.traitHalfPriceDivisor
                        );
                        return (
                          <div
                            key={traitId}
                            className="flex flex-col gap-1 rounded-xl border border-white/10 bg-[#111622] p-3"
                          >
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-sm font-bold text-white">
                                {def.name}{' '}
                                <span className="font-mono text-[10px] font-medium text-slate-400">
                                  T{def.tier}
                                </span>
                              </span>
                              <span className="font-mono text-[11px] font-semibold text-teal-300">
                                {def.baseCost} ({halfPrice} half)
                              </span>
                            </div>
                            <p className="text-xs leading-snug text-slate-200">
                              {def.effectText}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-400">
                              Half price when: {def.adaptConditionLabel}
                            </p>
                          </div>
                        );
                      })}

                      {pathId === 'digestion' &&
                        ENZYME_ORDER.map((enzymeId) => {
                          const enz = CONFIG.enzymes[enzymeId];
                          return (
                            <div
                              key={enzymeId}
                              className="flex flex-col gap-1 rounded-xl border border-white/10 bg-[#111622] p-3"
                            >
                              <div className="flex items-baseline justify-between gap-2">
                                <span className="text-sm font-bold text-white">
                                  {enz.name}{' '}
                                  <span className="font-mono text-[10px] font-medium text-amber-300">
                                    Enzyme
                                  </span>
                                </span>
                                <span className="font-mono text-[11px] font-semibold text-amber-300">
                                  {CONFIG.enzymeCost} Spores
                                </span>
                              </div>
                              <p className="text-xs leading-snug text-slate-200">
                                {enz.shortText}
                              </p>
                              <p className="mt-0.5 text-[11px] italic text-slate-400">
                                {enz.fact}
                              </p>
                            </div>
                          );
                        })}

                      {mutDef && (
                        <div className="flex flex-col gap-1 rounded-xl border border-white/12 bg-[#0e1524] p-3 sm:col-span-2">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-sm font-bold text-white">
                              {mutDef.name}{' '}
                              <span
                                className="font-mono text-[10px] font-semibold"
                                style={{ color: pathDef.color }}
                              >
                                T3 Mutation (×{CONFIG.mutationMaxLevel})
                              </span>
                            </span>
                            <span className="font-mono text-[11px] font-semibold text-amber-300">
                              {CONFIG.mutationBaseCost} /{' '}
                              {CONFIG.mutationBaseCost + CONFIG.mutationStepCost}{' '}
                              /{' '}
                              {CONFIG.mutationBaseCost +
                                CONFIG.mutationStepCost * 2}{' '}
                              Spores
                            </span>
                          </div>
                          <p className="text-xs leading-snug text-slate-200">
                            {mutDef.shortText}
                          </p>
                          <p className="mt-0.5 text-[11px] italic text-slate-400">
                            {mutDef.fact}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 7: Yeast & Bacteria */}
          {activeTab === 'yeast_bacteria' && (
            <div className="flex flex-col gap-3.5">
              <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-[#111622] p-4 sm:flex-row sm:items-start">
                <UnitArtCanvas kind="yeast" mold={playerMold} size={64} />
                <div className="min-w-0 flex-1">
                  <h3 className="text-base font-bold text-white">Yeast</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                    Free to place (0 Sugar),{' '}
                    {CONFIG.yeastUpkeepCost} Sugar/turn upkeep (oldest starves
                    if unpaid; max {CONFIG.yeastMaxAlive} alive, or 4 with
                    Dimorphic Switch, 1 new/turn).{' '}
                    <strong className="text-rose-300">Leech (attack)</strong>{' '}
                    sits on an enemy border hex for {CONFIG.yeastLeechLifespan}{' '}
                    turns, cuts adjacent enemy yields in half (¼ with Osmotic
                    Yeast), and reduces conquest margin by 2/3/4.{' '}
                    <strong className="text-teal-300">Biofilm (defend)</strong>{' '}
                    sits on your own non-Capital border hex for{' '}
                    {CONFIG.yeastBiofilmLifespan} turns, blocking conquest until
                    it expires at the end of your turn. A Leech touching an
                    enemy yeast has no effect and loses 1 extra turn each turn;
                    Biofilm is not weakened. Every Yeast has {CONFIG.yeastMaxHp}{' '}
                    HP: attack for {CONFIG.yeastKillCost} Sugar (1 damage) or
                    damage it with Brushes ({CONFIG.brushDamage} damage/turn).
                  </p>
                  <p className="mt-1.5 text-xs italic text-teal-200/85">
                    Yeasts build a sticky biofilm that shields them, then break it up and spread.
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-3 rounded-xl border border-white/10 bg-[#111622] p-4 sm:flex-row sm:items-start">
                <div className="flex shrink-0 items-center gap-2">
                  <UnitArtCanvas kind="nest" mold={playerMold} size={58} />
                  <UnitArtCanvas kind="swarm" mold={playerMold} size={58} />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-base font-bold text-lime-200">Bacteria</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                    Bacteria are the barbarians. Nests sleep until a colony comes within{' '}
                    <span className="font-mono font-semibold text-white">
                      {CONFIG.nestWakeRange}
                    </span>{' '}
                    hexes, then send swarms that eat hexes. Brushes and your Capital
                    damage them. Destroying a swarm gives{' '}
                    <span className="font-mono font-semibold text-amber-200">
                      {CONFIG.swarmDestroyReward} Sugar
                    </span>
                    , a nest gives{' '}
                    <span className="font-mono font-semibold text-amber-200">
                      {CONFIG.nestDestroyReward}
                    </span>
                    .
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 8: Molds */}
          {activeTab === 'molds' && (
            <div className="flex flex-col gap-3">
              {MOLD_ORDER.map((moldId) => {
                const def = getMoldDefinition(moldId);
                return (
                  <div
                    key={moldId}
                    className="flex flex-col gap-3 rounded-xl border bg-[#111622] p-4 sm:flex-row sm:items-start"
                    style={{ borderColor: `${def.color}44` }}
                  >
                    <MoldSwatchCanvas mold={moldId} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="h-3 w-3 shrink-0 rounded-full border border-black/40"
                          style={{ backgroundColor: def.color }}
                          aria-hidden="true"
                        />
                        <span
                          className="text-base font-bold"
                          style={{ color: def.textColor }}
                        >
                          {def.name}
                        </span>
                        <span className="rounded border border-white/12 bg-white/5 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-300">
                          {def.role}
                        </span>
                      </div>
                      <p className="mt-1 text-xs font-semibold text-slate-200">
                        {def.abilityText}
                      </p>
                      <p className="mt-2 text-sm leading-relaxed text-slate-300">
                        {MOLD_BIOLOGY[moldId]}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 9: Maps */}
          {activeTab === 'maps' && (
            <div className="flex flex-col gap-3">
              {MAP_TYPE_ORDER.map((mapId) => {
                const def = getMapTypeDefinition(mapId);
                const pct = Math.round(def.dominationFraction * 100);
                return (
                  <div
                    key={mapId}
                    className="rounded-xl border border-white/10 bg-[#111622] p-4"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="text-base font-bold text-white">{def.label}</h3>
                      <span className="font-mono text-xs text-slate-400">
                        Domination target: {pct}% of food hexes
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-300">
                      {MAP_DESCRIPTIONS[mapId]}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 10: How to win */}
          {activeTab === 'win' && (
            <div className="flex flex-col gap-3">
              <div className="rounded-xl border border-white/10 bg-[#111622] p-4">
                <h3 className="text-sm font-bold text-white">1. Capture the rival Capital</h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-300">
                  Conquer your rival&apos;s starting Capital hex to win on the spot.
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#111622] p-4">
                <h3 className="text-sm font-bold text-white">2. Domination</h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-300">
                  Own{' '}
                  <span className="font-mono font-semibold text-white">
                    {currentDomPct}%
                  </span>{' '}
                  of all food hexes on {currentMapDef.label} (the white target line on the
                  score bar).
                </p>
                <p className="mt-1.5 font-mono text-[11px] text-slate-400">
                  {MAP_TYPE_ORDER.map((id) => {
                    const m = getMapTypeDefinition(id);
                    return `${m.label}: ${Math.round(m.dominationFraction * 100)}%`;
                  }).join(' · ')}
                </p>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#111622] p-4">
                <h3 className="text-sm font-bold text-white">3. Time up</h3>
                <p className="mt-1 text-sm leading-relaxed text-slate-300">
                  After{' '}
                  <span className="font-mono font-semibold text-white">
                    {CONFIG.turnLimit}
                  </span>{' '}
                  turns, the mold with the highest Score (Spores +{' '}
                  {CONFIG.landScorePerHex} × hexes) wins.
                </p>
              </div>

              <div className="rounded-xl border border-white/12 bg-[#0e1420] p-4">
                <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Reading the race bar
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-200">
                  Shows your food hexes, the rival&apos;s food hexes, the Domination goal,
                  and live Score (Spores + {CONFIG.landScorePerHex} × hexes). Tap the bar
                  anytime for full win progress.
                </p>
              </div>
            </div>
          )}

          {/* TAB 11: First game tips */}
          {activeTab === 'tips' && (
            <div className="rounded-xl border border-white/10 bg-[#111622] p-4 sm:p-5">
              <h3 className="text-base font-bold text-white">First game tips</h3>
              <ul className="mt-3.5 flex flex-col gap-2.5">
                {[
                  'Claim Marsh early. Without Moisture you dry out.',
                  'Build Pin Forests on Seed Hills and Spore Heads on Butter.',
                  'Keep a Brush near nests and near the rival.',
                  "Don't spread too thin: every hex costs Moisture.",
                  `Final Score is Spores + ${CONFIG.landScorePerHex} × hexes — keep spreading and banking Spores.`,
                ].map((tip, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 rounded-lg border border-white/8 bg-[#0d121c] p-3 text-sm leading-relaxed text-slate-200"
                  >
                    <span
                      className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: moldDef.color }}
                      aria-hidden="true"
                    />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
