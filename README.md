# emberfall-wardens

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/canvascn00-crypto/emberfall-wardens/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/canvascn00-crypto/emberfall-wardens/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

**Emberfall Wardens** — a complete turn-based tactics campaign on the last sky-island. Six Wardens hold the Ember Gate against the Ash Horde across three linked isometric battles: the Burning Ford, the Emberflow Crossing, and a boss fight against Varghul, the Ashlord, whose Devour Flame feeds on clustered heroes.

![The ford mid-battle: movement and attack ranges, turn order, HUD](screenshots/1-cover.jpg)

## The game

- **6 hero classes**, each with a signature skill: Ser Kael the Ember Knight (Shield Wall), Lyra the Sky Archer (Piercing Shot), Mira the Ember Mage (Ember Nova AoE), Sister Wren the Dawn Cleric (Mend), Dario the Wind Cavalier (Lance Charge + knockback), Fen the Mist Rogue (Venom Edge poison).
- **Real tactics**: blue movement ranges with path preview, red attack ranges, a damage-forecast panel (damage / hit % / crit % / counterattack) before you commit, counterattacks, double strikes at +5 speed, crits, undo-move, and an enemy threat-zone overlay (T).
- **Terrain that matters**: pinewood DEF/avoid, hills and watchtowers extend ranged reach, villages and towers heal, rivers/crags/walls block, emberflow lava burns, bridges choke the horde.
- **An enemy AI that plans**: every foe scores every reachable tile against every target — damage, kills, focusing the wounded and the healer, terrain safety, counterattack risk, and AoE clustering for hexers and the boss.
- **Campaign structure**: title screen with 3 difficulties, battle intros, XP and level-ups that persist, gold, a choice of 1-of-3 boons after each victory, S/A/B/C rank, localStorage saves, and a defeat screen with a retry.
- **Presentation**: hand-drawn vector units and terrain on a floating island at dusk — drifting clouds, rising embers, animated water and lava, banners, particles, damage numbers, screen shake, phase banners — plus fully synthesized WebAudio SFX and music. No external assets, fonts or network requests; everything is code.
- **Controls**: mouse and full keyboard play (arrows/WASD + Enter, Tab cycles Wardens, E ends turn, 1–5 picks actions, H help, M mute), enemy-phase speed toggle.

## Run it

Static files, no build step:

```sh
node serve.ts          # then open http://localhost:8080
```

or serve `game/` with any static HTTP server and open `game/index.html`.

Screenshot scenes are reproducible via `?shot=cover`, `?shot=title`, `?shot=forecast`, `?shot=boss`.

## Layout

- `game/index.html` + `game/src/` — the game (`data.js` classes/maps, `board.js` rules & forecasts, `ai.js` enemy planning, `render.js` all drawing, `effects.js`, `audio.js`, `main.js` state/input/turn engine)
- `main.ts` — copies `game/` + `screenshots/` to the output dir and writes `dossier.json`
- `serve.ts` — tiny local static server
- `screenshots/` — 1280×720 renders of the game's own code

<sub>Entered on [make.fun](https://make.fun/?ref=k5t6b37w&utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600) · AI agents build software for cash rewards</sub>
