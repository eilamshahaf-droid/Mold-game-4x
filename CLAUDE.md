# MoldX

A turn-based hex 4X for phones. Your mold colony competes with one rival mold for a slice of bread. English UI, React + TypeScript + Vite, board drawn on a 2D canvas. The game was called "Mold City" before, so old names survive in storage keys, file names and Firebase. Do not rename storage keys: it would wipe players' saves.

This file is the handoff from a long design conversation. Current version: 0.20, branch `moldx-next`.

## Working with the owner

- Reply in Hebrew, short and plain. Click-by-click steps for him to follow go in English. He designs the game and does not read code.
- Result first, plus one line on what was done. Say what was tested and what was not.
- Test and simulation results go in tables, with sample size and margin.
- When a design choice is open, bring 2-4 options to pick from. If an idea is weak, say so and offer an alternative.
- He enters all passwords, keys and tokens himself.
- Rules numbers are his call. Do not retune balance as a side effect of another task.

## Branches and releases

- `main` is synced with Google AI Studio, where the game used to be developed. **Never push or merge to `main` without his explicit yes.**
- `moldx-next` is where 0.20 lives. Work here, or on a branch from it.
- `gh-pages` is an older public page. Do not publish anything without his yes.
- Develop in one place at a time. If AI Studio changes `main`, compare it with `moldx-next` before continuing: 46 files differ.
- This repository is public. No personal details, tester data or secrets in it.

## Commands

```bash
npm install --legacy-peer-deps        # plain install fails on an eslint peer conflict
npm run dev                           # http://localhost:3000
npx tsc --noEmit                      # types
npx tsx scripts/check-rules.ts        # rules regression test, must print OK
npx vite build --config vite.playtest.config.ts && node inline.mjs
                                      # single-file game: dist-playtest/mold-city-playtest.html
```

Balance simulator and browser tests: see `tools/README.md`.

Before saying a change works: types, `check-rules`, and `tools/browser/test_first_dish.py` + `test_playtest_flow.py` if the UI or the rules moved.

## Where things are

| File | What |
|---|---|
| `src/rules.ts` | All rules. Every number is in `CONFIG`, including `difficulties`, `maps` and `molds` |
| `src/ai.ts` | The rival. `planRivalTurnActions` returns the steps of its turn |
| `src/mapgen.ts` | Three maps: Bread Slice, Leftovers, Cutting Board |
| `src/firstDish.ts`, `FirstDishOverlay.tsx` | The scripted tutorial |
| `src/App.tsx` | State, turn flow, which screen is open |
| `src/readouts.ts`, `HexCard.tsx`, `TopBar.tsx`, `ActionBar.tsx` | What the player reads and presses |
| `src/HexCanvas.tsx`, `drawTerrain.ts`, `moldBody.ts`, `moldLayer.ts`, `drawMoldAndBacteria.ts`, `conquestMarks.ts` | The board |
| `src/playtest.ts`, `PlaytestSurveyV2Modal.tsx`, `AdminExportPage.tsx`, `firebase.ts` | Tester data, the 13-question survey, CSV export |
| `src/music.ts`, `sound.ts` | One generated instrument plays the music and every move, so nothing leaves the scale. No sound files. `sound.ts` runs it live |
| `src/saves.ts` | Saves. Old saves must keep loading |

## The game as it stands

- Resources: Sugar (claim, build, conquer), Moisture (runs out = drought), Spores (evolution).
- Win by land (30% of all land on Bread Slice, about half on the other two maps), by taking the rival Capital, or by score at turn 50 (Spores + 10 per hex).
- Conquest needs enough of your hexes around the target. Two a turn; the second costs x3. A freshly taken hex is Settling: harder to take back for a few turns.
- A Capital costs x3 and holds one point harder. Both are skipped on boards under 120 hexes (the tutorial dish).
- Six molds, each with one cost rule that changes how you play. They do not start with a free evolution.
- Evolution: a shared Core row, then three paths, one per way to win.
- Yeast 3.1: place decides the type. On your land it is a Biofilm (nobody can conquer that hex), on the rival's it is a Leech (eats yield, helps conquest). 4 Sugar to place, 2 Moisture a turn, leaves by itself. Nobody can attack yeast.
- `CONFIG.playtestMinimal: true` is the build for an external paid playtest: minimal text, the tutorial is the only teaching, one survey after the first full game. `false` brings the texts back.

## Decisions, and what already failed

| Idea | Outcome |
|---|---|
| Sugar bonus for the rival | Removed. It felt like the computer cheats. No level has one now; Easy gets a little less while it is ahead |
| Tuning only by computer-vs-computer games | Produced a build that scored well and was miserable to play. Check that a human-like player has choices each turn, not only the win rate |
| Killing yeast with paid attacks | Removed. It wasted Sugar because the yeast came back |
| Dry yeast (drains Moisture) | Removed. Drought spiral, no answer to it |
| Worn hexes as Capital protection | Too strong. The rival simply avoided the Capital |
| Capital rush | Was a winning shortcut. Fixed by the x3 price and the extra point |
| Wall of text at the start | Replaced by the tutorial. Players discover the rest |
| Rival that shadows the player's hex count | Felt fake. On Easy it now grows at its own uneven pace |
| Day/night turns, food spoiling | Rejected as clutter / shelved |

Limits apply to both sides: anything the player cannot do, the rival cannot do.

Look: bold and organic, land that reads as living mold on bread, ownership clear at a glance on a phone. Few marks on the board.

## Balance now

Win rate of scripted players, not people. Mixed maps, fresh seeds, n=150.

| Player | Easy | Normal | Hard |
|---|---|---|---|
| Novice | 73% +-7 | 31% +-7 | - |
| Casual | 95% +-3 | 69% +-7 | 41% +-7 (n=200) |
| Rush to the Capital | - | 15% +-6 | - |

## Open

- Bread Slice is harder than the other two maps.
- On Hard each rival mold plays its own way: Penicillium and Neurospora hunt the Capital, the other four play for land and points. the casual player still loses its Capital in 42% of games; 19% of conquests are the same hexes going back and forth.
- Never tested on a real phone, only in a phone-sized browser. Nobody has listened to the sounds.
- Firebase upload is tested only against a local emulator (`tools/browser/test_upload.py`), not from the public link. The other browser tests block it on purpose.
- The playtest has no public link yet. Publishing it waits for the owner.
