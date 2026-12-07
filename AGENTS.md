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
- **What it is**: A German-UI web clone of *Clash Royale* featuring 70 cards (troops, spells, and buildings), tournament-standard 18×32 3D WebGL arena, dual controls (drag & drop + tap-to-deploy), 2× elixir, Sudden Death overtime, trophy-scaled bot ("Trainer Max"), 3D Lucky Drops, 30-tier Pass Royale, 18-milestone Trophy Road, editable profile, multi-layer client persistence, Clan system with Living Clan AI & optional BYOK Gemini 2.5 Flash, and zero-setup Online 1v1 Multiplayer over PeerJS WebRTC.
- **Tech Stack & Hard Constraints**:
  - **Zero-build static site** (GitHub Pages–ready — no bundler, no `package.json`/`node_modules` required to run the app).
  - Vanilla HTML/CSS/JS using **native ES Modules** (`<script type="module" src="js/main.js">`).
  - External CDNs: Tailwind CSS, Tone.js (SFX & lobby music), Three.js r128 (Real 3D WebGL match renderer), Google Fonts (`Lilita One`, `Nunito`), PeerJS 1.5.4 (lazy-loaded on demand with jsDelivr -> unpkg fallback).
  - Keep all user-facing UI text in **German**.
  - Preserve `window.game` because HTML templates use inline `onclick="game.method(...)"` handlers.
  - Preserve save keys (`crown_arena_royale_save_v1`, `crown_arena_royale_save_v2`, IndexedDB `CrownArenaRoyaleDB`) so existing player saves never break.

---

## 2. Architecture & File Map

| File | Responsibility |
| :--- | :--- |
| `index.html` | HTML shell, Clash Royale–style startup loading screen (`#loading-screen`), layered `#arena-3d-canvas` + `#arena-canvas`, 3D/2D toggle, battle HUD, lobby tabs & modals; loads `styles/main.css?v=...` and `js/main.js?v=...` |
| `styles/main.css` | Custom animations, loading screen sunburst/glossy blue progress bar styles, rarity styles, 3D Lucky Box styles, layout rules |
| `js/version.js` | Single `APP_VERSION` constant displayed on loading screen, lobby & Profile modal |
| `js/main.js` | ES module entrypoint: attaches prototype modules onto `ClashGame` and boots `setupCloudAndMultiplayer()` |
| `js/audio.js` | `CanvasRenderingContext2D.roundRect` polyfill, `SoundFX` class (iOS/desktop synchronous audio unlock, master limiter + hall reverb + dynamics compressor, short C-major loading jingle, Clash Royale–style G-major/E-minor orchestral main menu theme with pizzicato strings, woodwind lead, French horns & celesta, native Web Audio DSP foley engine with stereo lane panning, pitch jitter & crowd cheer, formant vocalizer, optional German `speechSynthesis` voice lines), exported `sfx` singleton |
| `js/card-audio.js` | `CARD_AUDIO_PROFILES`, `playCardSpawnAudio()`, `getCardAttackSoundStyle()`: bespoke spawn SFX, formant vocalizations, weapon attack styles, and German character voice lines for all 70 cards + sub-units/events |
| `js/cards.js` | All 70 `CARD_DEFS`, sub-unit defs (`GOBLIN_UNIT_DEF`, `SKELETON_UNIT_DEF`, `LAVAPUP_UNIT_DEF`, `GOBLIN_BRAWLER_DEF`, `BAT_UNIT_DEF`, `GOLEMITE_UNIT_DEF`, `SPEAR_GOBLIN_UNIT_DEF`), arena grid constants (`GRID_W`, `GRID_H`, `RIVER_Y`, `BRIDGE_LEFT_X`, `BRIDGE_RIGHT_X`) |
| `js/game-core.js` | `ClashGame` class: constructor, `Arena3DRenderer` lifecycle & `toggle3DGraphics()`, raycasted `screenToGrid()`, startup loading screen (`startLoadingScreen`/`dismissLoadingScreen` with multi-event iOS/desktop unlock & ~5.45s pacing), version badge sync, `forceReloadApp()`, `toggleVoiceLines()`, `previewCardSound()`, tab switching, toast, profile/save-code UI, shop, music toggle, resize/coord helpers, `bindEvents` |
| `js/clan-ai.js` | Living Clan AI brain (`generateLivingClanConversation`, `generateAutonomousClanEvent`): multi-personality German Clash Royale clanmates supporting direct `@name` addressing, real 8-card deck analysis, 70-card stats & counter Q&A, personal smalltalk, whole-clan questions with follow-up reactions, and random 2–3 message member-to-member dialogs |
| `js/clan.js` | `attachClanMethods(ClashGame)`: clan join/create/leave/kick, roster & rank modals, autonomous loop (`triggerAutonomousClanChat`), `askGeminiClanAI()` with optional BYOK Gemini 2.5 Flash (`configureClanAIKey`), chat, card requests/donations, friendly battles, Online 1v1 lobby/sync/rematch UI hooks |
| `js/leaderboard.js` | `attachLeaderboardMethods(ClashGame)`: Clash Royale–style Bestenlisten (Global/Local Players & 24 unique Clans), season countdown, search & real-player/clan filters, Online 1v1 & BroadcastChannel real-player sync, sticky "Dein Rang" bar, Player Profile Inspector modal with 8-card meta decks, `copyLeaderboardDeck()`, `challengeLeaderboardPlayer()`, `getLeaderboardRosterForClan()`, and one-tap clan joining |
| `js/friends.js` | `attachFriendMethods(ClashGame)`: Clash Royale–style Friend System (`👥 Freunde`), 1-tap Friend Invite links (`?friend=CR-...`) & pasteable Friend Codes, incoming Friend Request accept/decline modal, friend profile & 8-card deck inspection, Online 1v1 Testkampf invites (`🌐 1v1 Einladen`), offline deck duels (`⚔️`), and automatic same-clan & leaderboard sync |
| `js/events.js` | `attachEventsMethods(ClashGame)`: Rotating **Daily / Weekly / Season-Special Events** (`3× Elixier-Chaos`, `7× Elixier-Wahnsinn`, `Sudden Death`, `Spiegel-Duell`, `Elixier-Rampe`, `Königlicher Kronen-Cup`), **Daily Quests (Tagesaufgaben)**, live countdown timers, win-milestone reward tracks (Gold, Gems, Cards, Magic/Gold/Legendary King Lucky Boxes), and event battle launcher |
| `js/battle-log.js` | `attachBattleLogMethods(ClashGame)`: Clash Royale–style **Kampfprotokoll (Battle Log)** recording the last 30 matches across Solo, Events, Clan Friendly, and Online 1v1 with summary stats (Win Rate, Win Streak, Total Crowns), filters, both 8-card decks, 1-tap opponent deck copy (`copyBattleLogDeck()`), and instant rematch (`rematchFromBattleLog()`) |
| `js/emotes.js` | `attachEmoteMethods(ClashGame)`, `EMOTE_DEFS`, `playEmoteSound()`: 8 animated Clash Royale–style in-match emotes (`Heheheha!`, `Weinen`, `Top!`, `Wütend`, `Gähnen`, `Augenrollen`, `Hog-Schrei`, `Gutes Spiel`), 4 quick-chat bubbles, bespoke procedural Web Audio emote sounds, mute toggle, contextual bot reactions, and live Online 1v1 sync |
| `js/feedback.js` | `attachFeedbackMethods(ClashGame)`: Player **Ideen & Feedback** modal submitting real-player ideas/bugs/card suggestions to Firebase Realtime Database (`/feedback/<id>.json`), **`📬 Meine Ideen & Antworten`** player reply tracker, plus a secret Admin-Code–gated **Admin-Postfach** (read, filter, inline **`💬 Antworten`** reply back to the player, copy, mark done, delete) |
| `js/settings.js` | `attachSettingsMethods(ClashGame)`, `SUPPORTED_LANGUAGES`, `I18N_DICT`, `translateGameText()`: Full **Settings (`⚙️ Einstellungen`)** modal with independent Music & SFX volume sliders, Card Voices / Opponent Emotes / 3D Graphics / Haptics toggles, live 5-language full-game DOM translator (`MutationObserver` + `WeakMap` original-text cache), Feedback/Ideas shortcut, Profile/Battle Log/Update shortcuts, persisted in `localStorage` |
| `js/i18n-data.js` | `CARD_I18N_ROWS`, `PHRASE_I18N_ROWS`: Complete 5-language (`DE`, `EN`, `ES`, `FR`, `TR`) translation tables covering all 70 card names, all chests/Lucky Boxes, arenas, rarities, troop types, stats, Shop, Deck Builder, Pass Royale, Trophy Road, Events, Quests, Battle Log, Clan, Friends, Leaderboards, Emotes, Battle HUD, and Profile/Feedback modals |
| `js/cloud-sync.js` | `attachCloudSyncMethods(ClashGame)`: zero-dependency Firebase Realtime Database REST sync (`crown-arena-royale-default-rtdb.europe-west1.firebasedatabase.app`) syncing all real players (`/players/<uid>.json`) into Bestenlisten, shared Clans & Friend profiles, plus live cross-device Clan Chat (`/clans/<key>/chat.json`); automatically no-ops under `navigator.webdriver` so CI never pollutes live data |
| `js/chests.js` | Realistic Clash Royale–style Chest & Gacha engine (`CHEST_DEFS`, `SHOP_CHEST_ORDER`, `getChestUpgradeChance`, `buildChestRewards`, `renderChestSvg`): 9 distinct chest tiers (Wooden, Silver, Golden, Giant, Epic, Magic, Lightning, Mega Lightning, Legendary King), custom illustrated SVG treasure chest graphics, diminishing 1★→5★ probabilities, hard anti-exploit Gold/Gem bounds, and multi-stack card drops up to 1,300+ cards for late-game upgrades |
| `js/progression.js` | `attachProgressionMethods(ClashGame)`: Dynamic 9-chest Shop + Drop Odds drawer, custom SVG chest slots, multi-stack Chest Opening sequence & Summary Grid, 30-tier Pass Royale, 18-milestone Trophy Road, Joker picker, card upgrades, 10-slot deck builder with card removal/fast-add, `updateLobbyUI` |
| `js/battle.js` | `attachBattleMethods(ClashGame)`: `startMatch`, `initTowers`, deploy validation, `deployCard`/`spawnUnit`, simulation `loop` & `update` (including Event rules for 3×/7× Elixir, Ramp-Up, Sudden Death & Mirror Decks, Host-to-Guest sync, Freeze/Tornado zones, Charge, Snare Bolas & spatial match-flow/foley SFX), AI, targeting, combat/damage, `endMatch` (recording Event/Quest progress, Battle Log & Firebase sync), HUD & hand rendering |
| `js/models-3d.js` | Procedural Three.js 3D model factory (`buildTower3D`, `buildBuilding3D`, `buildTroop3D`, `buildProjectile3D`) with shared geometry/material caches for Princess/King Towers, all 70 cards + tokens, and 3D projectiles |
| `js/renderer-3d.js` | `Arena3DRenderer` class: real-time Three.js WebGL 3D match renderer with directional shadows, 3D checkered turf & cobblestone paths, animated river, 3D wooden bridges, stone walls & flickering torches, articulated walk/attack/wing animations, parabolic 3D projectiles, 3D spells & raycasting |
| `js/renderer.js` | `attachRendererMethods(ClashGame)`: drives `Arena3DRenderer` + `render3DHudOverlay()` (projected HP bars, shields, deploy clocks, placement rings & floating text) with automatic 2D Canvas fallback |
| `js/multiplayer.js` | `setupMultiplayer(game)`: zero-setup PeerJS WebRTC P2P 1v1 lobby engine (4-digit room codes, `?join=XXXX` invite links, STUN config, mirrored deploys, live emote sync, periodic tower/clock sync, authoritative match-end, live rematch, keep-alive & disconnect handling, plus `BroadcastChannel` local fallback and real-player Leaderboard capture) |
| `js/persistence.js` | `setupCloudAndMultiplayer()`: `localStorage`, `sessionStorage`, `IndexedDB`, `window.name` save persistence (including `deckSlots`, `activeDeckSlot`, `eventState`, `battleLog`, `hasCompletedNameSetup`); delegates multiplayer to `js/multiplayer.js` |
| `tests/test_game.py` | Automated Playwright (headless Chromium) + Node ESM syntax test suite (20 tests) |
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

## 4. Current Status (Last Updated: 2026-12-07 — `v1.0.32`)
- **Completed**:
  - Confirmed live GitHub Pages build working cleanly.
  - Refactored the 9,169-line single-file `index.html` monolith into zero-build ES modules (`styles/main.css` + 25 files under `js/`).
  - Added automated Playwright & Node syntax test suite (`tests/test_game.py`, 20/20 passing) + GitHub Actions CI (`.github/workflows/test.yml`).
  - Added `js/version.js`, visible loading/lobby/Profile build version badges, cache-busting `?v=` query strings in `index.html`, and a one-tap **🔄 Aktualisieren** (`forceReloadApp()`) button in the Profile modal for iPhone Home Screen shortcut users.
  - Built **real-time Online 1v1 Multiplayer over PeerJS WebRTC** (`v1.0.2`, `js/multiplayer.js`) with 4-digit codes, `?join=XXXX` invite links, mirrored deploys, periodic tower/clock sync, authoritative match-end, live rematch, keep-alive ping, and disconnect forfeit handling.
  - Built **Clash Royale–style startup loading screen** (`v1.0.3`, `index.html`, `styles/main.css`, `js/game-core.js`): custom SVG royal crest, rotating golden sunburst, beveled gold `CROWN ARENA ROYALE` logo, glossy blue stepped progress bar, rotating German pro tips, and fast-track loading for `?join=` invite links.
  - Overhauled **Loading Jingle, Per-Card Sounds/Voice Lines & Audio Unlock** (`v1.0.4`, `js/audio.js`, `js/card-audio.js`, `js/game-core.js`, `js/battle.js`, `index.html`): synchronous iOS/desktop unlock, ~5.45s loading screen, ~2.1s C-major loading jingle, bespoke spawn SFX + formant vocalizations + German voice lines for all cards, Card Detail `🔊 Sound` preview, and Profile `🗣️ Stimmen: AN/AUS` toggle.
  - Upgraded to **Real-Game-Style Orchestral Main Menu Theme & Web Audio Foley DSP Match SFX** (`v1.0.5`, `js/audio.js`, `js/battle.js`): G-major/E-minor orchestral main menu theme, native Web Audio foley DSP engine with stereo lane panning, pitch jitter, Elixir drop bloop, King Tower wake-up, crowd cheers, and combat/impact foley.
  - Fixed **Tower HP Balancing** (`v1.0.6`, `js/battle.js`): fixed fair tournament-standard tower stats (**3025 HP** Princess Towers, **4824 HP** King Towers, **109** damage) regardless of card upgrades.
  - Added **11 Iconic New Cards** (`v1.0.7`), built **Real 3D WebGL Match Graphics** (`v1.0.8`), polished **3D Lighting, PBR Textures & Volumetric Spells** (`v1.0.9`), audited **Clash Royale Parity + 75° Top-Down 3D Camera** (`v1.0.10`), rebuilt **Accurate Iconic 3D Models + Fast Under-Bridge Miner Tunneling** (`v1.0.11`), added **4 1-Elixir Cycle Cards** (`v1.0.12`), upgraded **All 3D Shot Models & Vivid Purple-Pink Rage Pool** (`v1.0.13`), expanded to **70 Total Cards + Full 70-Card 3D Model Audit & Overhaul** (`v1.0.14`), built **Living Clan AI + Autonomous Dialogs** (`v1.0.15`), upgraded to **Free Zero-Key 3-Tier Live LLM Clan AI** (`v1.0.16`), built **Clash Royale–Style Leaderboards (`Bestenlisten`)** (`v1.0.17`), fixed **Honest Real-Player Badges & Unified Per-Clan Rosters** (`v1.0.18`), built **Clash Royale–Style Friend System, 24 Unique Clans & Shared Real-Player Clan Membership** (`v1.0.19`), built **Daily / Weekly / Season-Special Events with Special Rewards & Clash Royale–Style Battle Log** (`v1.0.20`), built **In-Match Emotes with Custom Sounds, Animations & Online 1v1 Sync** (`v1.0.21`), boosted **In-Match Emote Audio Loudness & Clarity** (`v1.0.22`), wired **Live Firebase Realtime Database Global Sync** (`v1.0.23`, `js/cloud-sync.js`), added **First-Time Welcome Name Setup Modal** (`v1.0.24`), added **10 Switchable Battle Deck Slots & 1-Tap Card Removal / Fast-Add** (`v1.0.25`), added **Player Ideas & Feedback Menu + Secret Admin Inbox** (`v1.0.26`), added **Admin Replies to Player Feedback & Full Settings Menu** (`v1.0.27`), upgraded **Full-Game 5-Language Localization & Moved Settings Button to Music Slot** (`v1.0.28`), overhauled **Realistic Clash Royale–Style Chest & Gacha Economy** (`v1.0.29`), rebalanced **Chest Pricing & Buffed Progression Rewards across Pass Royale, Trophy Road, Daily Quests & Events** (`v1.0.30`), and upgraded **Secret Admin Control Center (`👑 ADMIN-ZENTRALE`, code `3.162277`) with Player Resource/Chest Gifting & Direct Admin Messages** (`v1.0.31`).
  - Built **6 Unique 3D Arena Themes, Daily Card Deals & 3-Tier Card Mastery** (`v1.0.32`, `js/renderer-3d.js`, `js/renderer.js`, `js/progression.js`, `js/battle.js`, `js/persistence.js`, `js/i18n-data.js`, `index.html`):
    - **6 Unique 3D & 2D Arena Themes (`ARENA_THEMES`)**: Each trophy Arena now has its own bespoke sky, fog, lighting, floor, river/moat, bridges, walls, and corner 3D props — *Koboldstadion* (lush forest), *Knochengrube* (desert sandstone & giant bone spikes), *Barbarenschüssel* (golden colosseum), *P.E.K.K.A-Spielplatz* (obsidian fortress & **glowing lava river**), *Zaubertal* (arcane indigo stone, purple elixir river & **floating spinning crystals**), and *Königliche Arena* (marble, gold crowns & azure moat).
    - **Daily Card Deals (`🛒 Tagesangebote`)**: 6 rotating daily deals at the top of the Shop (1 free daily gift + 5 Gold-purchasable Common/Rare/Epic/Legendary card stacks) persisted per day.
    - **3-Tier Card Mastery (`🏅 Karten-Meisterung`)**: Tracks plays & wins for all 70 cards with Bronze (`+500 🪙`), Silver (`+50 💎`), and Gold Master (`+1.500 🪙 & +150 💎`) rewards claimable inside `#card-detail-modal`.

---

## 5. Open / Next Items
- **PWA / Home Screen App (optional)**: Add `manifest.json`, custom high-res 180×180 & 512×512 app icon PNGs, and iOS/Android fullscreen meta tags when the user chooses their desired app name & icon style.
- **Card Evolutions / Star Levels (optional)**: Unlockable golden star levels or cycled Evolution abilities in battle.
- **Online 1v1 Multiplayer enhancements (optional)**: Optional TURN relay or Firebase Realtime DB fallback if players hit strict cellular/school NAT firewalls.
- **Further modularization (optional)**: `js/battle.js` (~2,900 lines) and `js/renderer.js` (~2,012 lines) can be split further if needed (e.g., `js/ai.js`, `js/render-units.js`).
