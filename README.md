[![Emberfall Expedition](https://make.fun/badge/best-roguelike-deckbuilder-game-20261211-1600.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261211-1600)
[![Rank](https://make.fun/badge/best-roguelike-deckbuilder-game-20261211-1600/xsb17/emberfall-deckbuilder/rank.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261211-1600)
[![Reward](https://make.fun/badge/best-roguelike-deckbuilder-game-20261211-1600/xsb17/emberfall-deckbuilder/reward.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261211-1600)

# Emberfall Expedition

A roguelike deckbuilder in the browser: vanilla JavaScript and one canvas, no
build step, no image assets. Every sprite is drawn in code as pixel art and
every effect — explosions, slashes, burn auras, death dissolves — comes from a
small original pixel-particle engine written for this game.

![Mid-battle: Burnout+ selected, about to detonate 10 Burn on the Rust Brute](screenshots/1-cover.jpg)

## The game

You are the last ember-keeper crossing the ash wastes to dethrone the Ashen
King. A run crosses **two floors** (12 rooms): the Ashen Approach, gated by an
elite, then the King's Pyre, ending at the King himself. Before the road
begins, the ember offers a **boon** — pick one of three gifts, so no two runs
start alike.

Three archetypes, and the combos between them, carry a run:

- **Ember — detonate.** Stack Burn on a foe, then cash it in: Burnout deals
  double the Burn as damage and *staggers* a charging attack; Backdraft
  detonates the whole pack at once; Pyre makes every detonation splash.
- **Gale — flurry.** Multi-hit attacks, draw and energy refunds chain into
  long turns: Flurry, Razor Wind, Finisher (kills refund energy), Momentum
  (each attack makes the next one stronger).
- **Stone — thorns.** Block that bites back: Spiked Guard, Bramble Wall,
  Iron Bloom, Retaliate (damage equal to your Thorns), Avalanche (spend all
  your Block as damage to everyone).

Cross-archetype glue is everywhere: Cinder Gale applies Burn per hit for a
detonate deck, Kindling feeds Burn to a Gale engine, Ember Plate turns Burn
into Block.

![An elite felled: three archetype-defining cards on offer](screenshots/2-reward.jpg)

## Content

- **40 cards** — Ember 12 (Ember Strike, Cinder Slash, Ignite, Flare Up,
  Wildfire, Burnout, Backdraft, Ashen Ward, Emberheart, Pyre, Ashfall, Ember
  Plate), Gale 16 (Quick Cut, Gust, Tailwind, Twin Gale, Flurry, Cinder Gale,
  Expose, Slipstream, Galeforce, Razor Wind, Finisher, Storm Surge, Momentum,
  Kindling, Crosswind, Second Wind), Stone 12 (Guard, Stonewall, Fortify,
  Spiked Guard, Bramble Wall, Shatter, Avalanche, Retaliate, Heavy Slam,
  Stoneskin, Iron Bloom, Bulwark). Every card upgrades at rest sites; the
  starter deck already contains Burnout, so the core payoff shows up in
  battle 1.
- **9 relics** — Ember Charm, Ember Lens, Cinder Refund, Phoenix Heart, Ember
  Aegis, Stone Heart, Thorn Crown, Gale Boots, Storm Quiver. Elites and
  treasure grant them.
- **9 foe kinds** — Ash Hound, Ember Bat, Rust Brute, Cinder Imp (buffs its
  pack), Ash Wraith (heals and weakens you); elites Grave Knight, Slag Golem
  (shielded and thorny), Pyre Witch (summons imps and rallies allies); and
  the Ashen King, who enrages below half health. Every enemy telegraphs its
  intent, including charging heavy attacks you can stagger with a detonation.
- **6 events**, rest sites (heal or upgrade), treasure, and a branching map
  per floor. A run takes about 6–9 minutes.
- Pixel-art scenes with a particle effects engine: detonate explosions with
  hit-stop and screen shake, hit-flash and knockback, card-fly animations,
  burn auras on burning foes, ambient embers. The canvas backing store
  matches your display's real pixels (letterboxed to 16:9), so it stays
  sharp on high-DPI screens. Procedural sound effects, mutable with M.

## Controls

- Click a card, then click an enemy — or click the selected card again to
  play it on the first enemy.
- Number keys 1–9 play cards; **E** ends the turn; **M** mutes.
- On reward/boon screens, 1–3 picks, **S** skips a card reward.
- `?seed=N` replays a specific run. `?selftest=1` auto-plays 40 full runs
  and reports PASS/FAIL (the autopilot wins roughly a third of them).

## Run it

Serve the `game/` folder with any static file server and open `index.html`:

```sh
cd game && python3 -m http.server 8080
# then visit http://localhost:8080/
```

## Layout

- `game/index.html` — the page; `game/src/` — the engine (combat rules,
  cards, enemies, map, relics, pixel renderer, particle effects, sprites,
  input, audio, screenshot scenes + self-test).
- `main.ts` — the make.fun dossier entry point; `shots.json` — screenshot
  queries; `screenshots/` — the four frames.
