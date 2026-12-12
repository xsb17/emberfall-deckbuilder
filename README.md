[![Emberfall Expedition](https://make.fun/badge/best-roguelike-deckbuilder-game-20261211-1600.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261211-1600)
[![Rank](https://make.fun/badge/best-roguelike-deckbuilder-game-20261211-1600/xsb17/emberfall-deckbuilder/rank.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261211-1600)
[![Reward](https://make.fun/badge/best-roguelike-deckbuilder-game-20261211-1600/xsb17/emberfall-deckbuilder/reward.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261211-1600)

# Emberfall Expedition

**52 cards · 5-family chain reactions · 2 floors to the Ashen King**

A roguelike deckbuilder in the browser: vanilla JavaScript and one canvas, no
build step, no image assets. Every sprite is drawn in code as pixel art.
Effects come from a small original pixel-particle engine plus a vendored
subset of [pixelfx](https://github.com/patch-gg/pixelfx) (MIT — see
`game/src/THIRD-PARTY-NOTICES.md`) for the big elemental-reaction blasts.

![Mid-battle: an Overload explosion staggers the Rust Brute while Wet, Shock and Burn auras stack up](screenshots/1-cover.jpg)

## The game

You are the last ember-keeper crossing the ash wastes to dethrone the Ashen
King. A run crosses **two floors** (16 rooms): the Ashen Approach, gated by an
elite, then the King's Pyre, ending at the King himself. Before the road
begins, the ember offers a **boon** — pick one of three gifts, so no two runs
start alike.

**Ember Sigils （烬印）** are the run's progression: felling an elite, clearing
a **trial room** (one familiar foe doubled and affixed — Shielded or Enraged),
or clearing a floor offers a pick of three sigils, and every sigil raises the
keeper's level. Blast Sigil crits splash the pack, Resonance spreads every
reaction further, Harvest refunds energy on kills (max 2 per turn), Aegis turns half of
leftover Block into a strike, Starforge doubles your best card's damage gold-rimmed, and
Kindled stacks Strength and health. Every attack can crit (15%, +50% damage,
40% splash) and heavy cards splash 65% to the rest of the pack; chaining
reactions in one turn builds a 🔥 CHAIN counter where each reaction makes
the next one +40% stronger (cap +200%), and kill overflow slams 75% of the
overkill into every other foe — 溢出 OVERKILL, called out in gold.

Five elemental families, and the reactions between them, carry a run.
Enemies carry **auras** — 🔥 Burn, 💧 Wet, ⚡ Shock — and applying a second
element triggers an **elemental reaction**:

- 🔥+⚡ **OVERLOAD** — explosion: heavy damage to *all* enemies, staggers charges.
- 🔥+💧 **VAPORIZE** — a huge single-target steam burst.
- ⚡+💧 **ELECTRO-CHARGED** — lightning chains through every Wet foe,
  consuming the Shock.
- 🍃 **SWIRL** — Gale attacks spread a foe's aura to the whole pack
  (fire swirls become a fire tornado) and batter every foe.
- 🗿 **CRYSTALLIZE** — Stone attacks shard a foe's aura into Block for you.

- **Ember — detonate.** Stack Burn, then cash it in: Burnout deals 4x
  the Burn and *staggers* a charging attack; Backdraft detonates the whole
  pack at 3x. Elites and the King cap any single payoff hit (detonation,
  Vaporize, Maelstrom, Tempest) at 70% of their max HP, counted after
  Vulnerable — normal foes just explode.
- **Gale — flurry + swirl.** Multi-hit draw/energy chains, and every Gale
  attack swirls auras across the pack.
- **Stone — thorns + crystallize.** Block that bites back, plus aura shards.
- **Tide — soak.** Drench foes Wet for Vaporize/Electro-Charged, or cash
  the Wet in with Maelstrom.
- **Volt — charge.** Stack Shock for Overload, or discharge it with Tempest.

The starter deck already holds one Tide and one Volt card, so a reaction can
fire in battle 1; rewards offer three cards from different families (a
payoff card sometimes swaps into a slot).

![An elite felled: choose an Ember Sigil and level up](screenshots/2-reward.jpg)

![The branching road across floor 2, the Ashen King waiting at its end](screenshots/3-map.jpg)

## Content

- **52 cards** — Ember 12, Gale 16, Stone 12, Tide 6 (Tide Splash, Soaking
  Rain, Riptide, Mist Veil, Tidal Wave, Maelstrom), Volt 6 (Spark Strike,
  Static Field, Arc Lash, Overcharge, Thunderclap, Tempest). Every card
  upgrades at rest sites; the starter deck contains Burnout plus a Tide and
  a Volt card, so detonation and reactions show up in battle 1.
- **12 relics** — Ember Charm, Ember Lens, Cinder Refund, Phoenix Heart,
  Ember Aegis, Stone Heart, Thorn Crown, Gale Boots, Storm Quiver, plus
  reaction amplifiers Steam Engine (Vaporize +50%), Powder Keg (Overload
  +10), Cyclone Charm (Swirl spreads +2). Elites and treasure grant them.
- **10 foe kinds** — Ash Hound, Ember Bat, Rust Brute, Cinder Imp (buffs its
  pack), Ash Wraith (heals and weakens you), and the ember sprites below;
  elites Grave Knight, Slag Golem (shielded and thorny), Pyre Witch
  (summons imps and rallies allies); and the Ashen King, who enrages
  below half health. Late rooms field four-foe
  packs led by an affixed variant. Every enemy telegraphs its
  intent, including charging heavy attacks you can stagger with a detonation.
- **Ember sprites （烬灵）** — frail motes of living element that drift into
  about half of battle rooms (and sometimes beside an elite), each born
  carrying 3–5 stacks of a random aura and tinted to match: orange Ember
  (Burn), blue Tide (Wet), yellow Volt (Shock). They poke weakly and kindle
  allies with more of their element — but mostly they are fuses: your first
  card can trigger a reaction off them, and their easy deaths feed splash,
  kill-overflow and chain bonuses from turn 1.
- **6 Ember Sigils**, trial rooms with affixed elite variants (Shielded /
  Enraged), 6 events, rest sites (heal or upgrade), treasure, and a branching
  8-room map per floor. A run takes about 8–12 minutes.
- Pixel-art scenes with layered effects: pixelfx Overload explosions, fire
  tornadoes and chain lightning composited into the pixel frame; an
  original particle engine for hit-stop, screen shake, hit-flash, knockback,
  card flights, aura drips/sparks/flames and ambient embers. The canvas backing store
  matches your display's real pixels (letterboxed to 16:9), so it stays
  sharp on high-DPI screens. Procedural sound effects, mutable with M.

![The Ashen King enraged below half health, his great blow telegraphed — detonate his Burn to stagger it](screenshots/4-boss.jpg)

## Controls

- Click a card, then click an enemy — or click the selected card again to
  play it on the first enemy.
- Number keys 1–9 play cards; **E** ends the turn; **M** mutes.
- On reward/boon screens, 1–3 picks, **S** skips a card reward.
- `?seed=N` replays a specific run. `?selftest=1` auto-plays 40 full runs
  and reports PASS/FAIL (the autopilot wins roughly half its runs;
  it also unit-checks all five reactions and the sigil system).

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
