# Game Testing Hub — Notes

A workspace for exploring, designing, and prototyping game ideas.

---

## Project Tracks

### Track 1: 2–8 Player Café & Word Game Hub — **TableGames** *(Active)*
- **Core Idea:** Build **one shared 2–8 player web hub** where friends join a single room (via a short 4-letter room code) and play **8 games** (3 big-group 2–8P games, 2 tight 2–4P bluff games, 2P/4P Word Grid, and 2 crisp 1v1 duels) without leaving the room.
- **Core Constraints & Vibe:**
  - Runs in any browser (Vite + React, tiny bundle, low bandwidth, reconnect-safe)
  - **2–4 players** (2 players can play all 7 games; 3–4 players unlock the 4 party games while 2P-only games cleanly show `2 Players Only`)
  - **Sunlit Medieval Parchment & Carved Oak** tabletop theme with live player presence bar + always-visible Room Chat
  - **Non-gamer friendly** — clear on-screen rules you learn in 30 seconds
  - **English-learning friendly** — 315 curated, defined words combined & randomized (with subtle A1–C1 badges), tap-for-definition modal, and shared Wordbook

#### Shared Hub Architecture *(Built Once, Reused by All 6 Games)*
- **Room & Lobby:** Create/Join room with a 4-letter code + nickname. Auto-reconnect if someone refreshes or has brief lag.
- **Game Switcher:** Pick any of the 6 games from the room lobby, choose difficulty/settings, play, rematch, or switch games without leaving the room.
- **Shared English Dictionary Module:** Curated word packs (Everyday, Food, Travel, Nature, Jobs, Abstract) with learner-friendly definitions, difficulty tiers, and word-pair scales.
- **Built-in Room Chat:** Lightweight text chat right alongside the game (handy when not on a voice call).
- **Modular Game Engine:** Each game lives in its own clean module (`games/spectrum.js`, `games/taboo.js`, etc.) sharing the same room state sync.

#### The 7 Games
1. **Taste Scale *(2–4 Players · 1–50 Mind Game)***
   - **2P:** Both players simultaneously share 1 item (Text, compressed Photo, or YouTube/Spotify Song) on their own 1–50 scale + honest secret rating, then guess each other's number in up to 3 tries with playful reaction chips + hints.
   - **3–4P (Host Spotlight):** One rotating Host seals a card & secret 1–50 rating while all other players guess across 3 tries with individual reactions from the Host, then compare tastes side-by-side at reveal.
2. **Liar's Café *(2–4 Players · 20-Card Bluff + 6 Mystery Cups)***
   - 20-card deck (6 Kings, 6 Queens, 6 Aces, 2 Wild Jokers), dealing 5 cards per alive player. Play 1–3 cards face-down claiming the Table Card clockwise, or call **LIAR!** Loser sips 1 of 6 mystery cups (5 safe sweet honey tea, 1 cursed espresso); eliminated players spectate until the last survivor wins.
3. **Minimal Bluff Cards *(2–4 Players · Love Letter-style)***
   - 16-card text deck (values 1–8), hold 1, draw 1, play 1 with target opponent picker in 3–4P mode (first to 3 tokens wins).
4. **Secret Word / Taboo *(2–4 Players)***
   - One rotating Explainer describes a secret English word without using 3 forbidden words; in 2P it's co-op Team Score, in 3–4P all guessers race to solve first for individual points + Explainer bonus.
5. **5-Letter Word Duel *(2 Players · Live Simultaneous Wordle Race)***
   - Each player chooses a secret 5-letter word (custom or random) and races side-by-side with live opponent typing dots + end-of-round dictionary definitions.
6. **Text "Guess Who" — English Edition *(2 Players · Deduction)***
   - 4 themed boards, `All Themes Mix`, or free `"Who Am I?"` with optional photo; already-asked starter questions cross off automatically.
7. **Word Grid *(2P Co-op Duet or 4P 2v2 Codenames · 3×3 / 4×4 / 5×5)***
   - Choose `3×3 Mini`, `4×4 Quick`, or `5×5 Classic` before dealing; play color-only split cards in 2P Co-op or Crimson vs Sapphire 2v2 Codenames with 4 players.
8. **Exploding Cats *(2–8 Players · Party Pack Card Chaos)***
   - Every player starts with 4 cards + 1 Defuse while `Players - 1` Exploding Cats hide in the deck. Play Skip, stackable Attack 2×, Reverse, See the Future, Shuffle, Draw from Bottom, Favor, or pairs of matching Café Cats to steal cards — and secretly re-insert defused Exploding Cats anywhere in the deck!

#### Tech Stack *(Locked In)*
- **Frontend:** Vite + React + lightweight custom CSS design system (warm tabletop aesthetic, responsive on mobile & desktop, tiny bundle)
- **Multiplayer & Hosting:** Firebase Hosting + Firebase Realtime Database + Anonymous Auth (100% free on Firebase Spark plan)
- **Dev / Offline Testing:** Built-in **Local 2-Tab Mode** (`BroadcastChannel` + `localStorage`) so you can test both players immediately on `localhost` before pasting Firebase credentials
- **Privacy without a server:** Active Clue Giver / Explainer generates their round secret locally and persists it only under their own player path until reveal

#### Build Phases
- **Phase 1 (Done):** Shared Room Hub + Room Chat + English Wordbook + **Word Spectrum** + **Secret Word / Taboo**
- **Phase 2 (Done):** Added **5-Letter Word Duel**, **Text "Guess Who"**, **Word Grid Co-op**, **Minimal Bluff Cards**, and **Liar's Tavern** + Sunlit Medieval Parchment theme + combined randomized word pools
- **Phase 3 (Done):** Expanded room capacity and the 4 party games (**Word Spectrum**, **Liar's Tavern**, **Minimal Bluff Cards**, **Secret Word**) to **2–4 players** while gating 2P-only duels cleanly
- **Phase 4 (Done):** Deployed live to Firebase Hosting + Realtime Database at `https://tablegames-cafe.web.app`!

---

### Track 2: 2D Metroidvania — Directional Orb-Pogo *(Parked for Later)*
- **Inspiration:** *Hollow Knight*
- **Engine:** Unity (existing prototype) + optional Blender assets
- **Core Mechanic:**
  - Main character uses **Orbs**, each with unique abilities.
  - **Primary Orb:** Pushes enemies back **and** lets the player pogo not just downward, but diagonally (**45°** left/right).
  - **Signature Traversal Example:** Jumping between two tall walls, hitting the right wall at an angle to launch upward-left, then hitting the left wall to launch upward-right — chaining angled orb-pogos to climb.
- **Future Ideas to Explore:**
  - Additional orb types (heavy knockback, delayed burst, tether/pull, ricochet) doubling as combat + traversal keys.
  - Feel tuning: knockback angles, gravity curve, hitstop, coyote time, orb cooldown/reset on hit.
- **Setup Notes:**
  - Can connect directly to the Unity project folder to edit C# scripts, plus optional Unity plugin / Unity MCP and Blender Python / Blender MCP.

---

## Folder Plan
- `NOTES.md` — High-level ideas, design decisions, and roadmap
- `html-game/` — Track 1 prototype (once we pick a concept)
- `experiments/` — Any quick side-tests (e.g., 2D physics sandbox)
