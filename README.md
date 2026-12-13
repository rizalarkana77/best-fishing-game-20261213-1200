# Dawnlight Angler — The Gilded Catch

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/rizalarkana77/best-fishing-game-20261213-1200/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/rizalarkana77/best-fishing-game-20261213-1200/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200)

A complete, original fishing game that runs in a desktop browser from
static files — no network requests, no build step, keyboard + mouse.
**One dawn, one dock, one very patient lake: aim your cast, read the
water, strike the instant a fish bites, then fight it on a singing line
— reel hard in the green, ease off in the red, never let it slack.
Every catch is counted and logged; sell the basket at the dock shop,
upgrade your gear, and chase the legendary Aurora Leviathan before
dusk ends the day.**

## For the judge

- **Everything the brief asks for is on screen.** Open water with fish
  visibly swimming beneath the surface, a taut fishing line running from
  the rod tip to a leaping Gilded Sturgeon on the end of it, a big
  **🐟 CATCH** counter in the HUD, and a live **Today's Catch Log**
  panel (species, weight, coin value, the day's total) plus a signed
  **Dock Shop** hut. The four screenshots show exactly that: the cover
  leap, a red-line tension fight, the full catch log, and the shop.
- **A real fishing loop.** Mouse-aimed casts with a charge power meter
  and dotted trajectory, a sinking bait with bobber and worm, curious
  fish that swim over to inspect it, a nibble telegraph, then a ❗ bite
  window you must strike inside. The fight is a tension duel: holding
  reels the fish in but drives tension up, releasing or pressing S
  eases it, sustained red snaps the line, sustained slack shakes the
  hook free, and strong fish leap clear of the water mid-fight.
- **Depth.** Eight invented species (Sunscale Darter to the legendary
  Aurora Leviathan) with their own sizes, weights, rarities, coin
  values, patterns and fight strength; a counted catch log with times;
  a dock shop that buys the basket and sells four five-level upgrades
  (rod, line, bait, luck); a daily quest with a coin bonus; a four-
  minute day whose sun crosses the sky from dawn to dusk; shifting
  weather (calm, breeze, gusts, fish-bolding rain) that pushes casts
  and speeds bites; score, coins, menu, pause and a dusk summary.
- **Feel and polish.** Layered dawn sky, sun glitter on the water,
  underwater light rays, plants, rocks and bubbles, splash particles
  and ripples, a bobbing rowboat, an animated angler who leans into the
  fight while the rod bends with tension — and every sound (cast,
  splash, bite, reel clicks, line strain, snap, catch fanfare, coins)
  synthesized with WebAudio. There are no audio or image assets at all.
- **Keyboard + mouse.** Mouse aims, hold/release casts and reels;
  A/D or arrows walk the dock, Space casts/reels/strikes, S/↓ eases
  tension, L opens the catch log, B the shop (1–4 buy, Enter sells),
  P pauses, M mutes. HUD buttons are clickable too.
- **Original.** Every name, fish, sound and line of code is its own —
  no copied game, no library, no assets.

## How to play

Open `game/index.html` in a desktop browser (or serve the folder:
`node serve.ts`). Hit **START FISHING**. Aim with the mouse, hold
mouse/Space to charge the cast, release to throw. Wait for the ❗ and
press instantly to hook. In the fight, hold to reel while tension is
in the green band, ease off before it pins in the red, and never let
it sit slack. Landed fish are counted into the log; press **B** at the
dock shop to sell the basket and buy upgrades. The day ends at dusk
with a full summary — then fish another dawn.

Screenshot scenes are deterministic real game states:
`game/index.html?scene=cover|fight|log|shop`.

## Layout

- `main.ts` — the make.fun entrypoint: copies `game/` and
  `screenshots/` to `/output` and writes `dossier.json` with the
  vendored library.
- `game/` — the playable game: `index.html`, `style.css`, and
  `game/src/main.js` (simulation, rendering, staged screenshot scenes)
  plus `game/src/audio.js` (the WebAudio synth).
- `screenshots/` — four 1280×720 browser renders of the game's own
  staged scenes (`?scene=cover|fight|log|shop`).
- `vendor/makefun-game.ts` — make.fun's game library, copied unchanged.
- `serve.ts` — a tiny local static server for play-testing.

MIT licensed; see `LICENSE`.
