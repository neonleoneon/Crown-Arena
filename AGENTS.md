# Crown Arena Royale — Agent Instructions

> **MANDATORY RULES FOR ALL SESSIONS:**  
> 1. Before finishing any task or pushing changes to `main`, **always update this `AGENTS.md` file** with the latest project status, architecture changes, new files/modules, test coverage, and next-step notes so the next chat starts with accurate, up-to-date context.  
> 2. **Always commit and push directly to `main`** once the automated test suite passes — the user does **not** want to manually review files or approve pushes.  
> 3. **Always bump `APP_VERSION`** in `js/version.js` (and the `?v=` query strings in `index.html`) on every user-facing change so the in-game version badge updates and mobile/iPhone Home Screen shortcuts bypass stale cache.  
> 4. **Always verify GitHub Actions & GitHub Pages deployment after pushing**: check `gh run list -R neonleoneon/Crown-Arena --limit 6` until both `Automated Browser & Module Tests` and `pages-build-deployment` show `completed` / `success` for the pushed commit, and explicitly tell the user the new version number is live and ready to test.

---

## 1. Project Overview
- **Repository**: `https://github.com/neonleoneon/Crown-Arena` (branch: `main`)
- **Live Site (GitHub Pages)**: `https://neonleoneon.github.io/Crown-Arena/`
- **What it is**: A German-UI web clone of *Clash Royale* featuring 60 cards (troops, spells, and buildings), tournament-standard 18×32 arena, dual controls (drag & drop + tap-to-deploy), 2× elixir, Sudden Death overtime, trophy-scaled bot ("Trainer Max"), 3D Lucky Drops, 30-tier Pass Royale, 18-milestone Trophy Road, editable profile, multi-layer client persistence, Clan system with AI fallback, and zero-setup Online 1v1 Multiplayer over PeerJS WebRTC.
- **Tech Stack & Hard Constraints**:
  - **Zero-build static site** (GitHub Pages–ready — no bundler, no `package.json`/`node_modules` required to run the app).
  - Vanilla HTML/CSS/JS using **native ES Modules** (`<script type="module" src="js/main.js">`).
  - External CDNs: Tailwind CSS, Tone.js (SFX & lobby music), Google Fonts (`Lilita One`, `Nunito`), PeerJS 1.5.4 (lazy-loaded on demand with jsDelivr -> unpkg fallback).
  - Keep all user-facing UI text in **German**.
  - Preserve `window.game` because HTML templates use inline `onclick="game.method(...)"` handlers.
  - Preserve save keys (`crown_arena_royale_save_v1`, `crown_arena_royale_save_v2`, IndexedDB `CrownArenaRoyaleDB`) so existing player saves never break.

---

## 2. Architecture & File Map

| File | Responsibility |
| :--- | :--- |
| `index.html` | HTML shell, Clash Royale–style startup loading screen (`#loading-screen`), battle HUD, lobby tabs & modals; loads `styles/main.css?v=...` and `js/main.js?v=...` |
| `styles/main.css` | Custom animations, loading screen sunburst/glossy blue progress bar styles, rarity styles, 3D Lucky Box styles, layout rules |
| `js/version.js` | Single `APP_VERSION` constant displayed on loading screen, lobby & Profile modal |
| `js/main.js` | ES module entrypoint: attaches prototype modules onto `ClashGame` and boots `setupCloudAndMultiplayer()` |
| `js/audio.js` | `CanvasRenderingContext2D.roundRect` polyfill, `SoundFX` class (iOS/desktop synchronous audio unlock, master limiter + hall reverb + dynamics compressor, short C-major loading jingle, Clash Royale–style G-major/E-minor orchestral main menu theme with pizzicato strings, woodwind lead, French horns & celesta, native Web Audio DSP foley engine with stereo lane panning, pitch jitter & crowd cheer, formant vocalizer, optional German `speechSynthesis` voice lines), exported `sfx` singleton |
| `js/card-audio.js` | `CARD_AUDIO_PROFILES`, `playCardSpawnAudio()`, `getCardAttackSoundStyle()`: bespoke spawn SFX, formant vocalizations, weapon attack styles, and German character voice lines for all 60 cards + 6 sub-units/events |
| `js/cards.js` | All 60 `CARD_DEFS`, sub-unit defs (`GOBLIN_UNIT_DEF`, `SKELETON_UNIT_DEF`, `LAVAPUP_UNIT_DEF`, `GOBLIN_BRAWLER_DEF`, `BAT_UNIT_DEF`), arena grid constants (`GRID_W`, `GRID_H`, `RIVER_Y`, `BRIDGE_LEFT_X`, `BRIDGE_RIGHT_X`) |
| `js/game-core.js` | `ClashGame` class: constructor, startup loading screen (`startLoadingScreen`/`dismissLoadingScreen` with multi-event iOS/desktop unlock & ~5.45s pacing), version badge sync, `forceReloadApp()`, `toggleVoiceLines()`, `previewCardSound()`, tab switching, toast, profile/save-code UI, shop, music toggle, resize/coord helpers, `bindEvents` |
| `js/clan.js` | `attachClanMethods(ClashGame)`: clan join/create/leave/kick, roster & rank modals, autonomous loop, `askGeminiClanAI()`, chat, card requests/donations, friendly battles, Online 1v1 lobby/sync/rematch UI hooks |
| `js/progression.js` | `attachProgressionMethods(ClashGame)`: Lucky Drops & chest slots, 30-tier Pass Royale, 18-milestone Trophy Road, Joker picker, card upgrades, deck builder, `updateLobbyUI` |
| `js/battle.js` | `attachBattleMethods(ClashGame)`: `startMatch`, `initTowers`, deploy validation, `deployCard`/`spawnUnit`, simulation `loop` & `update` (including Host-to-Guest sync, Freeze/Tornado zones, Charge, Snare Bolas & spatial match-flow/foley SFX), AI, targeting, combat/damage, `endMatch`, HUD & hand rendering |
| `js/renderer.js` | `attachRendererMethods(ClashGame)`: 2D canvas arena & pseudo-3D unit/building/tower/crown renderer (including Freeze/Tornado zones, chain lightning arcs, frozen ice shells & charge auras) |
| `js/multiplayer.js` | `setupMultiplayer(game)`: zero-setup PeerJS WebRTC P2P 1v1 lobby engine (4-digit room codes, `?join=XXXX` invite links, STUN config, mirrored deploys, periodic tower/clock sync, authoritative match-end, live rematch, keep-alive & disconnect handling, plus `BroadcastChannel` local fallback) |
| `js/persistence.js` | `setupCloudAndMultiplayer()`: `localStorage`, `sessionStorage`, `IndexedDB`, `window.name` save persistence; delegates multiplayer to `js/multiplayer.js` |
| `tests/test_game.py` | Automated Playwright (headless Chromium) + Node ESM syntax test suite (12 tests) |
| `.github/workflows/test.yml` | GitHub Actions CI workflow running `tests/test_game.py` on every push & PR to `main` |

---

## 3. How to Start a New Session
1. Pull/check `git status` and read this `AGENTS.md`.
2. Run the automated test suite to verify a clean baseline before editing:
   ```bash
   python3 -m unittest discover -s tests -v
   ```
3. Make changes in the appropriate module under `js/` or `styles/` (or `index.html`).
4. Bump `APP_VERSION` in `js/version.js` and the `?v=` query params in `index.html`.
5. Add or update tests in `tests/test_game.py` for any new feature or bug fix.
6. Re-run `python3 -m unittest discover -s tests -v` and confirm all tests pass with **0 console/page/HTTP errors**.
7. **Update `AGENTS.md`** (Current Status, Architecture if changed, and Open / Next Items).
8. Commit and push directly to `main`.
9. Wait/verify via `gh run list -R neonleoneon/Crown-Arena --limit 6` that both `Automated Browser & Module Tests` and `pages-build-deployment` succeed for the pushed commit, then notify the user with the live version number.

---

## 4. Current Status (Last Updated: 2026-12-03 — `v1.0.7`)
- **Completed**:
  - Confirmed live GitHub Pages build working cleanly.
  - Refactored the 9,169-line single-file `index.html` monolith into zero-build ES modules (`styles/main.css` + 12 files under `js/`).
  - Added automated Playwright & Node syntax test suite (`tests/test_game.py`, 12/12 passing) + GitHub Actions CI (`.github/workflows/test.yml`).
  - Added `js/version.js`, visible loading/lobby/Profile build version badges, cache-busting `?v=` query strings in `index.html`, and a one-tap **🔄 Aktualisieren** (`forceReloadApp()`) button in the Profile modal for iPhone Home Screen shortcut users.
  - Built **real-time Online 1v1 Multiplayer over PeerJS WebRTC** (`v1.0.2`, `js/multiplayer.js`) with 4-digit codes, `?join=XXXX` invite links, mirrored deploys, periodic tower/clock sync, authoritative match-end, live rematch, keep-alive ping, and disconnect forfeit handling.
  - Built **Clash Royale–style startup loading screen** (`v1.0.3`, `index.html`, `styles/main.css`, `js/game-core.js`): custom SVG royal crest, rotating golden sunburst, beveled gold `CROWN ARENA ROYALE` logo, glossy blue stepped progress bar, rotating German pro tips, and fast-track loading for `?join=` invite links.
  - Overhauled **Loading Jingle, Per-Card Sounds/Voice Lines & Audio Unlock** (`v1.0.4`, `js/audio.js`, `js/card-audio.js`, `js/game-core.js`, `js/battle.js`, `index.html`): synchronous iOS/desktop unlock, ~5.45s loading screen, ~2.1s C-major loading jingle, bespoke spawn SFX + formant vocalizations + German voice lines for all cards, Card Detail `🔊 Sound` preview, and Profile `🗣️ Stimmen: AN/AUS` toggle.
  - Upgraded to **Real-Game-Style Orchestral Main Menu Theme & Web Audio Foley DSP Match SFX** (`v1.0.5`, `js/audio.js`, `js/battle.js`): G-major/E-minor orchestral main menu theme, native Web Audio foley DSP engine with stereo lane panning, pitch jitter, Elixir drop bloop, King Tower wake-up, crowd cheers, and combat/impact foley.
  - Fixed **Tower HP Balancing** (`v1.0.6`, `js/battle.js`): removed exponential King XP / card-upgrade tower scaling in `initTowers()` so both player and enemy always have fixed fair tournament-standard tower stats (**3025 HP** Princess Towers, **4824 HP** King Towers, **109** damage) regardless of card upgrades.
  - Added **11 Iconic New Clash Royale Cards (49 → 60 total)** (`v1.0.7`, `js/cards.js`, `js/battle.js`, `js/renderer.js`, `js/card-audio.js`, `js/game-core.js`, `js/progression.js`, `index.html`): **Frost** (`freeze` 4s freeze + ice shell), **Tornado** (`tornado` swirling vortex pull), **Blitz** (`lightning` top-3 highest-HP skybolts), **Dunkler Prinz** (`darkprince` shield + 2× charge + splash), **Elektrodrache** (`electrodragon` 3-target chain lightning + stun), **Widderreiterin** (`ramrider` river jump + 2× charge + independent snare bolas), **Nachthexe** (`nightwitch` periodic & death Bat spawning with `BAT_UNIT_DEF`), **Blasrohrkobold** (`dartgoblin` 6.5-range rapid sniper), **Königsriese** (`royalgiant` 5.0-range building-targeting cannon tank), **Feuergeist** (`firespirit` 1-elixir kamikaze splash jumper), and **Bombenturm** (`bombtower` splash bombs + death bomb), each with custom 3D visuals and bespoke spawn SFX/voice lines.

---

## 5. Open / Next Items
- **`Events` tab**: Currently a placeholder — ready to be designed and built out (e.g., special game modes like 2×/3× Elixir, Sudden Death Challenge, Draft, or Ramp-Up).
- **Online 1v1 Multiplayer enhancements (optional)**: Optional TURN relay or Firebase Realtime DB fallback if players hit strict cellular/school NAT firewalls, plus optional in-match Emotes!
- **Clan AI (`askGeminiClanAI`)**: Currently runs on local fallback (no API key configured); keep local fallback solid or add optional BYOK setting if requested.
- **Further modularization (optional)**: `js/battle.js` (~2,170 lines) and `js/renderer.js` (~2,012 lines) can be split further if needed (e.g., `js/ai.js`, `js/render-units.js`).
