import { sfx } from './audio.js';
import { CARD_DEFS, GRID_W, GRID_H } from './cards.js';
import { APP_VERSION } from './version.js';

export class ClashGame {
    constructor() {
        this.appVersion = APP_VERSION;
        const lobbyVerEl = document.getElementById('lobby-version-badge');
        if (lobbyVerEl) lobbyVerEl.textContent = APP_VERSION;
        const profileVerEl = document.getElementById('profile-version-label');
        if (profileVerEl) profileVerEl.textContent = APP_VERSION;

        this.canvas = document.getElementById('arena-canvas');
        this.ctx = this.canvas.getContext('2d');
        this.wrapper = document.getElementById('arena-wrapper');

        this.tileSize = 20;
        this.offsetX = 0;
        this.offsetY = 0;

        this.running = false;
        this.lastTime = 0;
        this.timeLeft = 180;
        this.overtime = false;

        // Lobby Resources & Customizable 8-Card Deck (Starts at 0!)
        this.playerName = '• NEON •';
        this.gold = 0;
        this.gems = 0;
        this.trophies = 0;
        this.claimedTrophyMilestones = [];
        this.passCrowns = 0;
        this.claimedPassTiers = [];
        this.pendingJoker = null;
        this.kingXp = 0;
        this.clanName = null;
        this.clanDesc = '';
        this.clanMembers = [];
        this.clanFeed = [];
        this.clanActivityTimer = null;
        this.preferredDuelOpponent = null;
        this.selectedMemberId = null;
        this.isBeingKicked = false;
        this.clanWarnings = 0;
        this.freeChestClaimed = false;
        this.chestSlots = [null, null, null, null];
        this.openingChest = null;
        this.inspectedCardId = null;
        this.pendingEquipCardId = null;
        this.matchEnemyLevel = 1;
        this.matchMode = 'solo'; // 'solo', 'clan_friendly', 'online_mp'
        this.enemyDisplayName = 'Trainer Max';
        this.mpState = {
            active: false,
            connected: false,
            transport: null, // 'peerjs' or 'local'
            roomCode: null,
            role: null, // 'host' or 'guest'
            opponentName: 'Online-Gegner',
            opponentLevel: 1,
            rematchMine: false,
            rematchOpponent: false,
            syncTimer: 0,
            guestEndWaitTimer: 0,
            onCreateRoom: null,
            onJoinRoom: null,
            onSendDeploy: null,
            onSendSync: null,
            onSendMatchEnd: null,
            onRequestRematch: null,
            onLeaveRoom: null
        };

        this.cardProgress = {};
        CARD_DEFS.forEach(c => {
            this.cardProgress[c.id] = { level: 1, count: 0 };
        });

        this.selectedDeckIds = ['hogrider', 'valkyrie', 'wizard', 'thelog', 'zap', 'minionhorde', 'knight', 'cannon'];

        this.playerElixir = 5;
        this.aiElixir = 5;
        this.playerCrowns = 0;
        this.aiCrowns = 0;

        this.playerDeck = [];
        this.playerHand = [];
        this.playerNext = null;
        this.selectedCardIndex = null;
        this.isDraggingCard = false;
        this.dragStartPos = null;
        this.selectedArenaBuilding = null;
        this.pointerGrid = null;

        this.aiDeck = [];
        this.aiHand = [];
        this.aiNext = null;
        this.aiTimer = 2.0;

        this.towers = [];
        this.units = [];
        this.projectiles = [];
        this.logs = [];
        this.effects = [];
        this.beams = [];
        this.burrowers = [];
        this.boulders = [];
        this.rageZones = [];
        this.poisonZones = [];
        this.graveyards = [];

        this.resize();
        this.bindEvents();
        this.updateLobbyUI();
        this.renderLobbyDeckBuilder();
    }

    // --- LOBBY NAVIGATION, CLAN HUB & ONLINE 1v1 MULTIPLAYER ---
    switchTab(tabName) {
        document.querySelectorAll('.tab-view').forEach(el => el.classList.add('hidden'));
        const target = document.getElementById(`tab-${tabName}`);
        if (target) target.classList.remove('hidden');

        document.querySelectorAll('.nav-tab').forEach(btn => {
            btn.classList.remove('active');
            const lbl = btn.querySelector('.nav-label');
            if (lbl) lbl.classList.add('hidden');
        });

        const activeBtn = document.getElementById(`nav-${tabName}`);
        if (activeBtn) {
            activeBtn.classList.add('active');
            const lbl = activeBtn.querySelector('.nav-label');
            if (lbl) lbl.classList.remove('hidden');
        }

        if (tabName === 'cards') {
            this.renderLobbyDeckBuilder();
        } else if (tabName === 'clan' && this.clanName) {
            this.renderClanFeed();
        }
    }

    showToast(msg) {
        const toast = document.getElementById('lobby-toast');
        if (!toast) return;
        toast.textContent = msg;
        toast.classList.remove('hidden');
        clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => toast.classList.add('hidden'), 2600);
    }

    openProfileModal() {
        const input = document.getElementById('profile-name-input');
        if (input) input.value = this.playerName || '• NEON •';
        document.getElementById('profile-import-box').classList.add('hidden');
        document.getElementById('profile-modal').classList.remove('hidden');
    }

    closeProfileModal() {
        document.getElementById('profile-modal').classList.add('hidden');
    }

    savePlayerName() {
        const input = document.getElementById('profile-name-input');
        const raw = input ? input.value.trim() : '';
        if (raw.length < 2) {
            this.showToast('Bitte gib einen Namen mit mindestens 2 Zeichen ein!');
            return;
        }
        const oldName = this.playerName;
        this.playerName = raw;

        // Update player's name in clan roster and feed if currently in a clan
        const me = this.getMyClanMember();
        if (me) me.name = this.playerName;
        if (Array.isArray(this.clanFeed)) {
            this.clanFeed.forEach(item => {
                if (item.sender === oldName) item.sender = this.playerName;
                if (item.challenger === oldName) item.challenger = this.playerName;
                if (typeof item.text === 'string' && oldName) {
                    item.text = item.text.split(oldName).join(this.playerName);
                }
            });
            this.renderClanFeed();
        }

        this.updateLobbyUI();
        this.closeProfileModal();
        this.showToast(`Name geändert zu „${this.playerName}“! 👑`);
    }

    toggleImportBox() {
        document.getElementById('profile-import-box').classList.toggle('hidden');
    }

    exportSaveCode() {
        if (typeof window.__getSerializedSave === 'function') {
            const code = window.__getSerializedSave();
            const temp = document.createElement('textarea');
            temp.value = code;
            document.body.appendChild(temp);
            temp.select();
            document.execCommand('copy');
            document.body.removeChild(temp);
            this.showToast('Spielstand-Code kopiert! 📋');
        }
    }

    importSaveCode() {
        const input = document.getElementById('profile-import-input');
        const raw = input ? input.value.trim() : '';
        if (!raw) return;
        if (typeof window.__applyRawSave === 'function' && window.__applyRawSave(raw)) {
            input.value = '';
            this.closeProfileModal();
            this.showToast('Spielstand erfolgreich geladen! 🎉');
        } else {
            sfx.playError();
            this.showToast('Ungültiger Spielstand-Code!');
        }
    }

    forceReloadApp() {
        const url = new URL(window.location.href);
        url.searchParams.set('r', String(Date.now()));
        window.location.replace(url.toString());
    }

    toggleLobbyMusic() {
        sfx.musicEnabled = !sfx.musicEnabled;
        const btn = document.getElementById('lobby-music-btn');
        if (btn) btn.textContent = sfx.musicEnabled ? '🎵' : '🔇';
        if (sfx.musicEnabled) {
            sfx.startLobbyMusic();
            this.showToast('Hauptmenü-Musik an 🎵');
        } else {
            sfx.stopLobbyMusic();
            this.showToast('Hauptmenü-Musik aus 🔇');
        }
    }

    buyShopChest(name, cost, currency, tier = 'lucky') {
        if (currency === 'free') {
            if (this.freeChestClaimed) {
                this.showToast('Gratis-Box wurde bereits abgeholt!');
                return;
            }
            this.freeChestClaimed = true;
            const btn = document.getElementById('shop-free-btn');
            if (btn) {
                btn.textContent = 'ABGEHOLT';
                btn.classList.replace('bg-emerald-500', 'bg-slate-600');
            }
            this.triggerChestModal({ name: 'Gratis-Glücksbox', icon: '🎲', tier: 'free' });
            return;
        }
        if (currency === 'gold') {
            if (this.gold < cost) {
                this.showToast('Nicht genug Gold! Gewinne Kämpfe für Boxen.');
                return;
            }
            this.gold -= cost;
            this.updateLobbyUI();
            this.triggerChestModal({ name, icon: '🎲', tier });
            return;
        }
        if (currency === 'gems') {
            if (this.gems < cost) {
                this.showToast('Nicht genug Juwelen!');
                return;
            }
            this.gems -= cost;
            this.updateLobbyUI();
            this.triggerChestModal({ name, icon: '👑', tier });
        }
    }

    // --- ARENA COORDINATES & RESIZING ---
    resize() {
        const rect = this.wrapper.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        this.canvas.width = rect.width * dpr;
        this.canvas.height = rect.height * dpr;
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        const scaleX = rect.width / GRID_W;
        const scaleY = rect.height / GRID_H;
        this.tileSize = Math.min(scaleX, scaleY);
        this.offsetX = (rect.width - GRID_W * this.tileSize) / 2;
        this.offsetY = (rect.height - GRID_H * this.tileSize) / 2;
    }

    screenToGrid(sx, sy) {
        const rect = this.canvas.getBoundingClientRect();
        const x = sx - rect.left - this.offsetX;
        const y = sy - rect.top - this.offsetY;
        return {
            gx: x / this.tileSize,
            gy: y / this.tileSize
        };
    }

    bindEvents() {
        window.addEventListener('resize', () => this.resize());

        const unlockLobbyAudio = () => {
            if (!this.running && sfx.musicEnabled && !sfx.musicPlaying) {
                sfx.startLobbyMusic();
            }
        };
        document.getElementById('main-lobby').addEventListener('pointerdown', unlockLobbyAudio);

        document.getElementById('sound-btn').addEventListener('click', () => {
            sfx.enabled = !sfx.enabled;
            document.getElementById('sound-btn').textContent = sfx.enabled ? '🔊' : '🔇';
            if (!sfx.enabled) sfx.stopLobbyMusic();
        });

        document.getElementById('start-btn')?.addEventListener('click', async () => {
            await sfx.init();
            sfx.stopLobbyMusic();
            document.getElementById('main-lobby').classList.add('hidden');
            document.getElementById('battle-hud-top').classList.remove('hidden');
            document.getElementById('battle-hud-bottom').classList.remove('hidden');
            this.resize();
            this.startMatch({ mode: 'solo' });
        });

        document.getElementById('restart-btn')?.addEventListener('click', () => {
            if (this.matchMode === 'online_mp') {
                if (this.mpState.connected) {
                    this.requestOnlineRematch();
                    return;
                }
                document.getElementById('gameover-overlay').classList.add('hidden');
                document.getElementById('battle-hud-top').classList.add('hidden');
                document.getElementById('battle-hud-bottom').classList.add('hidden');
                document.getElementById('main-lobby').classList.remove('hidden');
                sfx.startLobbyMusic();
                this.openMultiplayerModal();
                return;
            }
            document.getElementById('gameover-overlay').classList.add('hidden');
            this.startMatch({ mode: this.matchMode, enemyName: this.enemyDisplayName, enemyLevel: this.matchEnemyLevel });
        });

        document.getElementById('return-lobby-btn')?.addEventListener('click', () => {
            if (this.matchMode === 'online_mp' && typeof this.mpState.onLeaveRoom === 'function') {
                this.mpState.onLeaveRoom();
            }
            const restartBtn = document.getElementById('restart-btn');
            if (restartBtn) restartBtn.textContent = 'NOCHMAL SPIELEN ⚔️';
            document.getElementById('gameover-overlay').classList.add('hidden');
            document.getElementById('battle-hud-top').classList.add('hidden');
            document.getElementById('battle-hud-bottom').classList.add('hidden');
            document.getElementById('main-lobby').classList.remove('hidden');
            sfx.startLobbyMusic();
            this.updateLobbyUI();
            this.renderLobbyDeckBuilder();
        });

        const handleMove = (clientX, clientY) => {
            if (!this.running || this.selectedCardIndex === null) {
                this.pointerGrid = null;
                return;
            }
            this.pointerGrid = this.screenToGrid(clientX, clientY);
        };

        const handleDeploy = (clientX, clientY) => {
            if (!this.running) return;
            const pos = this.screenToGrid(clientX, clientY);
            if (this.selectedCardIndex !== null) {
                this.tryPlayPlayerCard(this.selectedCardIndex, pos.gx, pos.gy);
                return;
            }
            // Tap on a placed building on the arena to view its exact firing range ring!
            let clickedBuilding = null;
            let bestD = 1.4;
            for (const u of this.units) {
                if (u.def.type === 'building' && u.def.range > 0 && u.hp > 0) {
                    const d = Math.hypot(u.gx - pos.gx, u.gy - pos.gy);
                    if (d <= Math.max(1.1, u.def.radius + 0.35) && d < bestD) {
                        bestD = d;
                        clickedBuilding = u;
                    }
                }
            }
            this.selectedArenaBuilding = clickedBuilding;
        };

        // Mouse & Touch Hover / Drag Preview on Canvas & Global Release
        this.canvas.addEventListener('mousemove', (e) => handleMove(e.clientX, e.clientY));
        this.canvas.addEventListener('mousedown', (e) => handleDeploy(e.clientX, e.clientY));

        window.addEventListener('mousemove', (e) => {
            if (this.isDraggingCard && this.running && this.selectedCardIndex !== null) {
                handleMove(e.clientX, e.clientY);
            }
        });

        window.addEventListener('mouseup', (e) => {
            if (this.isDraggingCard && this.running && this.selectedCardIndex !== null) {
                this.isDraggingCard = false;
                const dragDist = this.dragStartPos
                    ? Math.hypot(e.clientX - this.dragStartPos.x, e.clientY - this.dragStartPos.y)
                    : 99;
                this.dragStartPos = null;
                // If user dragged onto the arena, deploy immediately on release; if they just tapped the card, keep it selected for tap-to-place!
                if (dragDist > 16) {
                    const pos = this.screenToGrid(e.clientX, e.clientY);
                    if (pos.gy <= GRID_H - 0.1) {
                        this.tryPlayPlayerCard(this.selectedCardIndex, pos.gx, pos.gy);
                    } else {
                        this.pointerGrid = null;
                    }
                }
            }
        });

        window.addEventListener('touchmove', (e) => {
            if (this.isDraggingCard && this.running && this.selectedCardIndex !== null && e.touches.length > 0) {
                handleMove(e.touches[0].clientX, e.touches[0].clientY);
            }
        }, { passive: true });

        window.addEventListener('touchend', (e) => {
            if (this.isDraggingCard && this.running && this.selectedCardIndex !== null) {
                this.isDraggingCard = false;
                const touch = e.changedTouches && e.changedTouches[0];
                const dragDist = (touch && this.dragStartPos)
                    ? Math.hypot(touch.clientX - this.dragStartPos.x, touch.clientY - this.dragStartPos.y)
                    : 99;
                this.dragStartPos = null;
                if (touch && dragDist > 16) {
                    const pos = this.screenToGrid(touch.clientX, touch.clientY);
                    if (pos.gy <= GRID_H - 0.1) {
                        this.tryPlayPlayerCard(this.selectedCardIndex, pos.gx, pos.gy);
                    } else {
                        this.pointerGrid = null;
                    }
                }
            }
        });

        this.canvas.addEventListener('touchmove', (e) => {
            if (e.touches.length > 0) {
                handleMove(e.touches[0].clientX, e.touches[0].clientY);
            }
        }, { passive: true });

        this.canvas.addEventListener('touchstart', (e) => {
            if (e.touches.length > 0 && !this.isDraggingCard) {
                handleMove(e.touches[0].clientX, e.touches[0].clientY);
                handleDeploy(e.touches[0].clientX, e.touches[0].clientY);
            }
        }, { passive: true });
    }
}
