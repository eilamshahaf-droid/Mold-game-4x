# Test tools

Not part of the game build. `tsconfig.json` leaves this folder out.

## Balance simulator (`sim/`)

Scripted players against the real rival, no graphics. About 0.2-0.4 s a game.

```bash
node tools/sim/build.mjs
node tools/sim/out/sim.mjs n=150 cells=normal:casual,normal:rush s0=900000 by=map,p
```

- `cells`: difficulty:player. Players: `novice`, `casual`, `skilled`, `rush`, `lazy`, `idle`.
- `maps`: `bread_slice,leftovers,cutting_board` (default all). `molds`: limit the player's mold.
- `s0`: first seed. Use seeds you did not tune on for the final numbers.
- `set=capitalConquestCostMult:2,yeastSpreadCost:5` tries `CONFIG` values without editing the code.
- `by=map,p` splits the wins by map and by mold.

Compare before and after: build a second file from another copy of `src`, and run both with the same seeds:
`node tools/sim/build.mjs /path/to/old/src tools/sim/out/old.mjs`

Columns: `pp%` = conquests that flip a hex back within 3 turns. `mono%` = turns with no choice but claim or build. `hx10` = hexes at turn 10, me/rival.
These are bots. They find broken rules; they do not say if the game is fun.

## Browser tests (`browser/`)

A phone-sized Chromium taps through the built game. **All outside requests are blocked, so tests never write into the real playtest database.**

```bash
pip install playwright && playwright install chromium
npx vite build --config vite.playtest.config.ts && node inline.mjs
python3 tools/browser/test_first_dish.py       # the whole tutorial
python3 tools/browser/test_playtest_flow.py    # consent, survey, game over
python3 tools/browser/test_music.py            # music and move sounds obey the settings, the background, the end
python3 tools/browser/play_full_game.py 420    # a bot plays a full Easy game; crash test
python3 tools/browser/test_upload.py           # game + survey into a local Firestore emulator, and out through #admin
```

`test_upload.py` makes its own build that can only talk to the emulator, loaded with the real `firestore.rules`. It needs Java 21+ and downloads the emulator once (about 120 MB). It does not prove the live project: that its rules are the ones in this repository, and that Google sign-in for `#admin` is allowed from the public address.

`SHOTS=some/folder` keeps the screenshots there. Look at them: a passing test does not mean it looks right.
If Chromium comes preinstalled, install the matching `playwright` version (`pip install playwright==X`) instead of downloading another browser.
If Chromium cannot be installed in the session, say so instead of skipping quietly.
