import glob
import os
import subprocess
import threading
import time
import unittest
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

from playwright.sync_api import sync_playwright

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class QuietStaticHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=REPO_ROOT, **kwargs)

    def log_message(self, format, *args):
        pass


class CrownArenaTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = ThreadingHTTPServer(("127.0.0.1", 0), QuietStaticHandler)
        cls.port = cls.server.server_address[1]
        cls.base_url = f"http://127.0.0.1:{cls.port}"
        cls.server_thread = threading.Thread(target=cls.server.serve_forever, daemon=True)
        cls.server_thread.start()

        cls.playwright = sync_playwright().start()
        cls.browser = cls.playwright.chromium.launch(headless=True)

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()
        cls.server.shutdown()
        cls.server.server_close()

    def _open_game_page(self, context=None):
        owns_context = context is None
        if owns_context:
            context = self.browser.new_context(viewport={"width": 430, "height": 900})
        page = context.new_page()
        errors = []
        failed_local = []

        page.on("pageerror", lambda err: errors.append(f"PAGEERROR: {err}"))
        page.on(
            "console",
            lambda msg: errors.append(f"CONSOLE_ERROR: {msg.text}")
            if msg.type == "error"
            else None,
        )
        page.on(
            "response",
            lambda res: failed_local.append(f"{res.status} {res.url}")
            if res.url.startswith(self.base_url) and res.status >= 400
            else None,
        )

        page.goto(f"{self.base_url}/index.html", wait_until="domcontentloaded", timeout=20000)
        page.wait_for_function("() => window.game != null", timeout=15000)
        return context, owns_context, page, errors, failed_local

    def _assert_clean(self, errors, failed_local):
        self.assertEqual(failed_local, [], f"Failed local HTTP requests: {failed_local}")
        self.assertEqual(errors, [], f"Runtime JS/console errors: {errors}")

    def test_js_module_syntax(self):
        js_files = sorted(glob.glob(os.path.join(REPO_ROOT, "js", "*.js")))
        self.assertGreaterEqual(len(js_files), 9, "Expected modular JS files in js/")
        for path in js_files:
            res = subprocess.run(
                ["node", "--check", "--experimental-default-type=module", path],
                capture_output=True,
                text=True,
            )
            self.assertEqual(res.returncode, 0, f"Syntax check failed for {path}:\n{res.stderr}")

    def test_lobby_ui_and_modals(self):
        ctx, owns, page, errors, failed_local = self._open_game_page()
        try:
            result = page.evaluate("""() => {
                const g = window.game;
                const cardCount = Object.keys(g.cardProgress).length;

                // Cycle through all tabs
                for (const tab of ['cards', 'shop', 'clan', 'events', 'battle']) {
                    g.switchTab(tab);
                }

                // Card detail & upgrade check
                g.switchTab('cards');
                g.openCardDetail(g.selectedDeckIds[0]);
                g.closeCardDetail();

                // Shop free chest -> Lucky Drop modal tap-through
                g.switchTab('shop');
                g.buyShopChest('Gratis-Glücksbox', 0, 'free');
                for (let i = 0; i < 6; i++) {
                    const modal = document.getElementById('chest-modal');
                    if (modal && !modal.classList.contains('hidden')) {
                        g.tapOpenChest();
                    }
                }

                // Pass Royale, Trophy Road, Profile & Save Code round-trip
                g.openPassModal();
                g.closePassModal();
                g.openTrophyRoadModal();
                g.closeTrophyRoadModal();
                g.openProfileModal();
                const nameInput = document.getElementById('profile-name-input');
                if (nameInput) nameInput.value = 'TestKing';
                g.savePlayerName();
                g.closeProfileModal();

                g.switchTab('battle');
                return {
                    cardCount,
                    deckLen: g.selectedDeckIds.length,
                    playerName: g.playerName,
                    freeChestClaimed: g.freeChestClaimed,
                    appVersion: g.appVersion,
                    lobbyVersion: document.getElementById('lobby-version-badge')?.textContent?.trim(),
                    profileVersion: document.getElementById('profile-version-label')?.textContent?.trim(),
                    hasReload: typeof g.forceReloadApp === 'function',
                };
            }""")

            self.assertEqual(result["cardCount"], 49)
            self.assertEqual(result["deckLen"], 8)
            self.assertEqual(result["playerName"], "TestKing")
            self.assertTrue(result["freeChestClaimed"])
            self.assertTrue(result["appVersion"].startswith("v"))
            self.assertEqual(result["lobbyVersion"], result["appVersion"])
            self.assertEqual(result["profileVersion"], result["appVersion"])
            self.assertTrue(result["hasReload"])
            self._assert_clean(errors, failed_local)
        finally:
            if owns:
                ctx.close()

    def test_persistence_across_reload(self):
        ctx = self.browser.new_context(viewport={"width": 430, "height": 900})
        try:
            _, _, page, errors, failed_local = self._open_game_page(context=ctx)
            page.evaluate("""() => {
                const g = window.game;
                const nameInput = document.getElementById('profile-name-input');
                if (nameInput) nameInput.value = 'PersistedHero';
                g.savePlayerName();
                g.joinClan('Royal Knights DE');
            }""")
            time.sleep(0.25)

            page.reload(wait_until="domcontentloaded", timeout=20000)
            page.wait_for_function("() => window.game != null", timeout=15000)
            time.sleep(0.25)

            state = page.evaluate("""() => ({
                playerName: window.game.playerName,
                clanName: window.game.clanName,
            })""")
            self.assertEqual(state["playerName"], "PersistedHero")
            self.assertEqual(state["clanName"], "Royal Knights DE")
            self._assert_clean(errors, failed_local)
        finally:
            ctx.close()

    def test_clan_workflows(self):
        ctx, owns, page, errors, failed_local = self._open_game_page()
        try:
            res = page.evaluate("""() => {
                const g = window.game;
                g.switchTab('clan');
                g.joinClan('Royal Knights DE');
                g.openClanMembersModal();
                g.closeClanMembersModal();

                const chatInput = document.getElementById('clan-chat-input');
                if (chatInput) chatInput.value = 'Hallo Clan!';
                g.sendClanChatMessage();

                g.openClanRequestModal();
                g.submitClanCardRequest(g.selectedDeckIds[0]);
                g.postClanFriendlyBattleRequest();

                return {
                    clanName: g.clanName,
                    memberCount: g.clanMembers.length,
                    feedLen: g.clanFeed.length,
                };
            }""")
            self.assertEqual(res["clanName"], "Royal Knights DE")
            self.assertGreater(res["memberCount"], 1)
            self.assertGreater(res["feedLen"], 0)
            self._assert_clean(errors, failed_local)
        finally:
            if owns:
                ctx.close()

    def test_battle_towers_and_canvas_render(self):
        ctx, owns, page, errors, failed_local = self._open_game_page()
        try:
            res = page.evaluate("""() => {
                const g = window.game;
                g.startMatch();
                g.update(0.1);
                g.render();

                const towers = g.towers.map(t => ({
                    team: t.team,
                    kind: t.kind,
                    hp: t.hp,
                    maxHp: t.maxHp,
                    gx: t.gx,
                    gy: t.gy,
                }));

                // Verify canvas is non-blank at the arena center
                const canvas = g.canvas;
                const sx = Math.max(0, Math.floor(canvas.width / 2) - 25);
                const sy = Math.max(0, Math.floor(canvas.height / 2) - 25);
                const sw = Math.min(50, canvas.width - sx);
                const sh = Math.min(50, canvas.height - sy);
                const data = g.ctx.getImageData(sx, sy, sw, sh).data;
                let nonZeroPixels = 0;
                for (let i = 3; i < data.length; i += 4) {
                    if (data[i] > 0) nonZeroPixels++;
                }

                // Exercise tower damage and match end
                const enemyPrincess = g.towers.find(t => t.team === 'enemy' && t.kind === 'princess');
                g.damageEntity(enemyPrincess, enemyPrincess.hp + 10);
                const crownsAfter = g.playerCrowns;
                g.endMatch('player');

                return {
                    towerCount: towers.length,
                    allPositiveHp: towers.every(t => t.hp > 0 && t.maxHp > 0),
                    kingCount: towers.filter(t => t.kind === 'king').length,
                    princessCount: towers.filter(t => t.kind === 'princess').length,
                    nonZeroPixels,
                    crownsAfter,
                    runningAfterEnd: g.running,
                };
            }""")

            self.assertEqual(res["towerCount"], 6)
            self.assertTrue(res["allPositiveHp"])
            self.assertEqual(res["kingCount"], 2)
            self.assertEqual(res["princessCount"], 4)
            self.assertGreater(res["nonZeroPixels"], 0)
            self.assertGreaterEqual(res["crownsAfter"], 1)
            self.assertFalse(res["runningAfterEnd"])
            self._assert_clean(errors, failed_local)
        finally:
            if owns:
                ctx.close()

    def test_deploy_and_render_all_49_cards(self):
        ctx, owns, page, errors, failed_local = self._open_game_page()
        try:
            deployed_count = page.evaluate("""async () => {
                const { CARD_DEFS } = await import('./js/cards.js');
                const g = window.game;
                g.startMatch();

                let count = 0;
                for (const card of CARD_DEFS) {
                    // Deploy for player and enemy, tick simulation and render each
                    g.deployCard('player', card, 9, 23, 1);
                    g.deployCard('enemy', card, 9, 9, 1);
                    g.update(0.15);
                    g.render();
                    count++;
                }
                // Extra ticks so projectiles, spells, and buildings execute
                for (let i = 0; i < 10; i++) {
                    g.update(0.2);
                    g.render();
                }
                return count;
            }""")

            self.assertEqual(deployed_count, 49)
            self._assert_clean(errors, failed_local)
        finally:
            if owns:
                ctx.close()

    def test_graveyard_spawns_skeletons(self):
        ctx, owns, page, errors, failed_local = self._open_game_page()
        try:
            res = page.evaluate("""async () => {
                const { CARD_DEFS } = await import('./js/cards.js');
                const g = window.game;
                g.startMatch();
                g.units = [];
                g.graveyards = [];

                const gy = CARD_DEFS.find(c => c.id === 'graveyard');
                if (!gy) throw new Error('Graveyard card missing');

                g.deployCard('player', gy, 9, 20, 1);
                const activeZones = g.graveyards.length;

                // Advance simulation by 4 seconds in 0.25s steps
                for (let i = 0; i < 16; i++) {
                    g.update(0.25);
                    g.render();
                }
                const spawnedSkeletons = g.units.filter(
                    u => u.team === 'player' && u.def.id === 'skeleton_token'
                ).length;

                return { activeZones, spawnedSkeletons };
            }""")

            self.assertEqual(res["activeZones"], 1)
            self.assertGreaterEqual(res["spawnedSkeletons"], 2)
            self._assert_clean(errors, failed_local)
        finally:
            if owns:
                ctx.close()


if __name__ == "__main__":
    unittest.main()
