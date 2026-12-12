[![Emberfall Expedition](https://make.fun/badge/best-roguelike-deckbuilder-game-20261211-1600.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261211-1600)
[![Rank](https://make.fun/badge/best-roguelike-deckbuilder-game-20261211-1600/xsb17/emberfall-deckbuilder/rank.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261211-1600)
[![Reward](https://make.fun/badge/best-roguelike-deckbuilder-game-20261211-1600/xsb17/emberfall-deckbuilder/reward.svg)](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261211-1600)

# Emberfall Expedition

![Emberfall Expedition — a three-foe pack battle, Burn stacked and Burnout ready to detonate](screenshots/1-cover.jpg)

A complete, original roguelike deckbuilder for the [make.fun bounty](https://make.fun/bounty/best-roguelike-deckbuilder-game-20261211-1600): *Make the best roguelike deckbuilder game*.

You are the last ember-keeper, crossing a cursed ash-waste to dethrone the Ashen King. Build a deck from three card families — **Ember** (burn your foes and detonate the burn for a big payoff), **Gale** (energy and Vulnerable), and **Stone** (block, thorns and retaliation) — fight three enemy archetypes plus an elite knight and a boss that enrages at half health, and pick your road through a branching map of battles, elites, rest sites, treasure rooms and events. The whole waste is drawn in layered canvas art — an ember sun over ruined towers, big creature silhouettes with readable intents, flame tongues on burning foes, and a targeting arc that previews every detonation. Every enemy shows its intent before it acts; detonating a foe that is charging a big attack staggers it out of the blow. Every run ends at the boss or at 0 HP.

![Elite felled — a relic gained and three cards to choose from](screenshots/2-reward.jpg)

- 29 unique cards across three families with real synergies (burn payoffs, block-as-damage, lasting powers, all-enemy Burn, strength and draw engines)
- 3 enemy archetypes with varied numbers and intent sequences per encounter, an elite Grave Knight, and the Ashen King, each with a readable move pattern and telegraphed big attacks
- 6 relics, several of which change the rules (detonating refunds energy; gaining block kindles burn; extra opening draw and block), card rewards after every battle, card upgrades at campfires
- Seeded runs (`?seed=N`), a `?selftest=1` mode that auto-plays 40 runs, and `?shot=` scenes for screenshots
- Vanilla JavaScript on canvas, no libraries, no network requests, synth sound effects with a mute toggle

## What's in the game

**29 cards** (cost in brackets), in three families:

- **Ember** (10) — burn, then detonate: Ember Strike (1), Cinder Slash (1), Ignite (1), Flare Up (0), Wildfire (2), Burnout (1), Ashen Ward (1), Emberheart (2), Ashfall (1), Ember Plate (1)
- **Gale** (11) — draw, energy, Vulnerable: Quick Cut (0), Gust (1), Tailwind (1), Twin Gale (1), Expose (1), Slipstream (0), Galeforce (2), Storm Surge (3), Kindling (1), Crosswind (1), Second Wind (1)
- **Stone** (8) — block and retaliation: Guard (1), Stonewall (2), Fortify (1), Spiked Guard (1), Shatter (2), Heavy Slam (2), Stoneskin (2), Bulwark (2)

Every card can be upgraded at a campfire; rewards after each battle offer three.

**6 relics**, earned from elites and treasure rooms:

- **Ember Charm** — at the start of combat, apply 3 Burn to all enemies
- **Ember Lens** — your Burn deals +1 damage each tick
- **Cinder Refund** — detonating Burn refunds 1 Energy
- **Ember Aegis** — gaining Block also applies 1 Burn to all enemies
- **Gale Boots** — draw 1 extra card on the first turn of each combat
- **Stone Heart** — start each combat with 8 Block

**5 enemy kinds**: 3 foes (Ash Hound, Ember Bat, Rust Brute — late battles can field all three at once as a pack), 1 elite (the Grave Knight, whose telegraphed big blow a detonation can stagger), and the boss, the Ashen King, who enrages at half health. The road is 6 rooms — battle, a choice of elite or rest, battle or treasure, rest or event, a last elite, then the King.

## Run it

Serve `game/` with any static server and open `index.html`:

```sh
node serve.ts
# then open http://localhost:8080
```

Mouse and keyboard: click a card, then click an enemy to play it; number keys play cards, `E` ends your turn, `M` mutes.

## Hand in

`main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with `buildDossier` from `vendor/makefun-game.ts`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## License

MIT — see [LICENSE](LICENSE).
