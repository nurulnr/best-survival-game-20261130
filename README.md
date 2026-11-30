[![make.fun](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/nurulnr/best-survival-game-20261130/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/nurulnr/best-survival-game-20261130/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

# Emberfall Vale — a survival game

A complete, original survival game that plays offline in a desktop
browser from its own static files. You are a lone survivor in a wild
vale: gather by day, build by dusk, and survive the shadow wolves
that hunt after dark.

## How it plays

- **Gather** — chop trees for wood, mine rocks for stone, pick berries
  from bushes and fibre from grass tufts. Everything you gather is
  spent on something that keeps you alive.
- **Craft & build** — a campfire (6 wood + 4 stone) whose light the
  wolves will not cross, a torch (2 wood + 1 fibre) to carry light,
  an ember spear (3 wood + 2 stone) for longer reach and double
  damage, and trail stew (3 berries + 2 wood) that fills hunger and
  mends wounds.
- **Day and night** — an 80-second day and a 50-second night. Each
  night a bigger pack of wolves slips in from the dark; dawn sends
  the survivors home. Rain comes and goes.
- **Hunger and health** — hunger drains all the time and an empty
  stomach eats your health. Standing by a lit fire at night slowly
  warms you back up. Eating a berry helps; a stew helps more.
- **Score** — days survived, resources gathered, wolves driven off.

## Controls

| Action | Keys / Mouse |
|---|---|
| Move | WASD / Arrow keys |
| Chop, mine, pick, fight | Mouse — aim, click to swing |
| Gather nearest | E |
| Eat a berry | Space |
| Eat trail stew | Q |
| Craft campfire / torch / spear / stew | 1 / 2 / 3 / 4 |
| Pause | P or Esc |
| Mute | M |
| Start / restart | Enter / R (or click) |

## Feel

WebAudio synth sounds throughout — axe thocks, pickups, wolf
growls and howls, fire crackle, day and night chimes — over a quiet
ambient pad. No audio files, no network requests: the whole game is
static files under `game/`.

## Files

- `game/index.html` — the page; `game/src/` holds the game, one file
  per job: `config.js` (tuning), `random.js` (seeded RNG),
  `audio.js` (synth sounds), `input.js` (keyboard/mouse),
  `world.js` (vale, clock, weather), `player.js` (survivor),
  `wolves.js` (the night's threat), `crafting.js` (recipes),
  `render.js` (drawing, HUD, screens), `shots.js` (screenshot
  scenes), `main.js` (loop and state machine).
- `screenshots/` — title, gathering, night at the campfire, and game
  over, all real renders of the game's own code.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/`
  to the output and writes `dossier.json` with the kit's library.

## Play it locally

```sh
node serve.ts
# open http://localhost:8080
```

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
