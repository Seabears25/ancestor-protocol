# Ancestor Protocol

A trading card game of warrior cultures rebuilt with fantasy automation — LEGACY culture abilities fused with PROTOCOL machine abilities. Browse all 10 faction decks, then battle the CPU, right in the browser.

- **Card carousel** — all 10 factions, 60-card decks, 18 unique designs each (180 total)
- **Battle vs CPU** — pick your deck and the CPU's (mirrors allowed), full rules: Opening Guard Draw, Front/Back lines, Core from Faction cards (max 10, no carry-over), Core Break/Defend/Attack, Rank Up, Tools, both 8-Core Ancestors, faction mechanics, Commander life as the win condition
- Hard CPU by default (Normal selectable), picture-first battle table, deploy/movement/win animations, active/passive/status effect indicators, popup battle log

## Play

**GitHub Pages:** enable Pages for this repo's root — `index.html` is served as-is (`.nojekyll` included). All asset paths are relative, so it works from a project subpath too.

**Locally:** no build step and no dependencies. Clone, serve the folder with any static server, and open it:

```sh
git clone <repo-url>
cd ancestor-protocol
python3 -m http.server 8000
# open http://localhost:8000
```

## Repo layout

```
ancestor-protocol/
├── index.html      # the page: card carousel + battle table (HTML/CSS/JS)
├── README.md
├── .nojekyll       # serve files as-is on GitHub Pages
└── assets/
    ├── data.js     # all 10 factions, deck lists & card data
    ├── battle.js   # battle engine, CPU opponent & animations
    ├── cards/      # full card art — 18 designs × 10 factions (560px JPEG)
    └── thumbs/     # thumbnail art for the deck grid
```

## The game

**Factions:** Onna-Musha (Mark/Intercept), Norse (Shield), Agojie (Charge/Burning), Mexica (Tribute), Mongol (Momentum), Roman (Formation), Egyptian (Rebirth/Curse), Māori (Mana), Persian (Blind), Inca (Quipu Knots).

**Card types:** Commander, Rank 1, Rank 2, Tool, Faction — nothing else. Rank Up evolves a specific Rank 1 character into its Rank 2 form. Both 8-Core Ancestors (Front and Back) start face-up in the Command Zone. Tools come in General / Class / Signature — the narrower the holder, the stronger the Tool.

**Core** is the currency for every action: deploy, Rank Up, equip, attack, Channel, move, redeploy. Core per turn equals your Faction cards in play (max 10) with no carry-over — leftover Core is your Core Break fund on the opponent's turn, then it expires.

**Board:** 3 Front + 3 Back columns per side. Front protects Back from melee; Back is reached by Volley, Charge, Dive, Channel, or through an empty Front column. Only the Front card directly in front of a target can **Core Break** (spend 1 reserved Core to negate a Back Line attack, gain +1 Shield). **Core Defend** gives a Front ally +1 Shield; **Core Attack** gives a Back ally +1 ATK — once per turn each.

**Win condition:** Commander HP is your life total (printed HP + 44, ~50). No Commander attacks on Turn 1; a coin flip decides who goes first, and the second player draws 2. You draw every turn, with no hand limit.
