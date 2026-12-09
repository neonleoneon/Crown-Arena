import { CARD_DEFS } from './cards.js';
import { ClashGame } from './game-core.js';
import { setupMultiplayer } from './multiplayer.js';

export function setupCloudAndMultiplayer() {
    const game = new ClashGame();
    window.game = game;
    const STORAGE_KEY = 'crown_arena_royale_save_v1';
    const STORAGE_KEY_V2 = 'crown_arena_royale_save_v2';
    const IDB_NAME = 'CrownArenaRoyaleDB';
    const IDB_STORE = 'saves';

    const openIDB = () => new Promise((resolve) => {
        try {
            const req = indexedDB.open(IDB_NAME, 1);
            req.onupgradeneeded = () => {
                if (!req.result.objectStoreNames.contains(IDB_STORE)) {
                    req.result.createObjectStore(IDB_STORE);
                }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => resolve(null);
        } catch (e) {
            resolve(null);
        }
    });

    const readIndexedDB = async () => {
        const db = await openIDB();
        if (!db) return null;
        return new Promise((resolve) => {
            try {
                const tx = db.transaction(IDB_STORE, 'readonly');
                const getReq = tx.objectStore(IDB_STORE).get('primary');
                getReq.onsuccess = () => resolve(getReq.result || null);
                getReq.onerror = () => resolve(null);
            } catch (e) {
                resolve(null);
            }
        });
    };

    const writeIndexedDB = async (serialized) => {
        const db = await openIDB();
        if (!db) return;
        try {
            const tx = db.transaction(IDB_STORE, 'readwrite');
            tx.objectStore(IDB_STORE).put(serialized, 'primary');
        } catch (e) {}
    };

    const applyParsedState = (data) => {
        if (!data || typeof data !== 'object') return false;
        if (typeof data.playerName === 'string' && data.playerName.trim()) window.game.playerName = data.playerName.trim();
        if (typeof data.gold === 'number') window.game.gold = data.gold;
        if (typeof data.gems === 'number') window.game.gems = data.gems;
        if (typeof data.trophies === 'number') window.game.trophies = data.trophies;
        if (Array.isArray(data.claimedTrophyMilestones)) window.game.claimedTrophyMilestones = data.claimedTrophyMilestones;
        if (Array.isArray(data.claimedKingMilestones)) window.game.claimedKingMilestones = data.claimedKingMilestones;
        if (typeof data.passCrowns === 'number') window.game.passCrowns = data.passCrowns;
        if (Array.isArray(data.claimedPassTiers)) window.game.claimedPassTiers = data.claimedPassTiers;
        if (typeof data.kingXp === 'number') window.game.kingXp = data.kingXp;
        if (typeof data.freeChestClaimed === 'boolean') window.game.freeChestClaimed = data.freeChestClaimed;
        if (Array.isArray(data.chestSlots) && data.chestSlots.length === 4) window.game.chestSlots = data.chestSlots;
        if (Array.isArray(data.deckSlots) && data.deckSlots.length === 10) {
            window.game.deckSlots = data.deckSlots.map(slot =>
                Array.isArray(slot) && slot.length === 8
                    ? slot.map(id => (id && CARD_DEFS.some(c => c.id === id)) ? id : null)
                    : null
            );
        }
        if (typeof data.activeDeckSlot === 'number' && data.activeDeckSlot >= 0 && data.activeDeckSlot <= 9) {
            window.game.activeDeckSlot = data.activeDeckSlot;
        }
        if (Array.isArray(data.selectedDeckIds) && data.selectedDeckIds.length === 8) {
            const sanitized = data.selectedDeckIds.map(id => (id && CARD_DEFS.some(c => c.id === id)) ? id : null);
            window.game.selectedDeckIds = sanitized;
        }
        if (typeof window.game.ensureDeckSlots === 'function') {
            window.game.ensureDeckSlots();
        }
        if (data.cardProgress && typeof data.cardProgress === 'object') {
            Object.assign(window.game.cardProgress, data.cardProgress);
        }
        if (data.clanName) {
            window.game.clanName = data.clanName;
            window.game.clanDesc = data.clanDesc || '';
            window.game.clanMembers = Array.isArray(data.clanMembers) ? data.clanMembers : [];
            const me = window.game.getMyClanMember();
            if (me) me.name = window.game.playerName;
            window.game.clanFeed = Array.isArray(data.clanFeed) ? data.clanFeed : [];
            window.game.startClanAutonomousLoop();
        }
        if (data.eventState && typeof data.eventState === 'object') {
            window.game.eventState = data.eventState;
        }
        if (data.dailyShopState && typeof data.dailyShopState === 'object') {
            window.game.dailyShopState = data.dailyShopState;
        }
        if (data.cardMastery && typeof data.cardMastery === 'object') {
            window.game.cardMastery = data.cardMastery;
        }
        if (Array.isArray(data.battleLog)) {
            window.game.battleLog = data.battleLog.slice(0, 30);
        }
        if (typeof data.hasCompletedNameSetup === 'boolean') {
            window.game.hasCompletedNameSetup = data.hasCompletedNameSetup;
        } else if (
            (typeof data.playerName === 'string' && data.playerName.trim() && data.playerName.trim() !== '• NEON •') ||
            (typeof data.trophies === 'number' && data.trophies > 0) ||
            (typeof data.gold === 'number' && data.gold > 0) ||
            Boolean(data.clanName) ||
            (Array.isArray(data.battleLog) && data.battleLog.length > 0)
        ) {
            window.game.hasCompletedNameSetup = true;
        }
        return true;
    };

    const buildPayload = () => ({
        playerName: window.game.playerName,
        hasCompletedNameSetup: Boolean(window.game.hasCompletedNameSetup),
        gold: window.game.gold,
        gems: window.game.gems,
        trophies: window.game.trophies,
        claimedTrophyMilestones: window.game.claimedTrophyMilestones,
        claimedKingMilestones: window.game.claimedKingMilestones || [],
        passCrowns: window.game.passCrowns,
        claimedPassTiers: window.game.claimedPassTiers,
        kingXp: window.game.kingXp,
        freeChestClaimed: window.game.freeChestClaimed,
        chestSlots: window.game.chestSlots,
        activeDeckSlot: typeof window.game.activeDeckSlot === 'number' ? window.game.activeDeckSlot : 0,
        deckSlots: Array.isArray(window.game.deckSlots) ? window.game.deckSlots : null,
        selectedDeckIds: window.game.selectedDeckIds,
        cardProgress: window.game.cardProgress,
        cardMastery: window.game.cardMastery || {},
        dailyShopState: window.game.dailyShopState || null,
        clanName: window.game.clanName,
        clanDesc: window.game.clanDesc,
        clanMembers: window.game.clanMembers,
        clanFeed: window.game.clanFeed.slice(-30),
        eventState: window.game.eventState || null,
        battleLog: Array.isArray(window.game.battleLog) ? window.game.battleLog.slice(0, 30) : []
    });

    const writeSavedState = (payload) => {
        const serialized = JSON.stringify(payload);
        try {
            localStorage.setItem(STORAGE_KEY_V2, serialized);
            localStorage.setItem(STORAGE_KEY, serialized);
        } catch (e) {}
        try {
            sessionStorage.setItem(STORAGE_KEY_V2, serialized);
        } catch (e) {}
        try {
            window.name = 'CAR_SAVE:' + serialized;
        } catch (e) {}
        writeIndexedDB(serialized);
    };

    window.__getSerializedSave = () => btoa(unescape(encodeURIComponent(JSON.stringify(buildPayload()))));
    window.__applyRawSave = (rawCode) => {
        try {
            const decoded = rawCode.trim().startsWith('{')
                ? rawCode.trim()
                : decodeURIComponent(escape(atob(rawCode.trim())));
            const parsed = JSON.parse(decoded);
            if (applyParsedState(parsed)) {
                window.game.updateLobbyUI();
                window.game.renderLobbyDeckBuilder();
                return true;
            }
        } catch (e) {}
        return false;
    };

    const readSyncState = () => {
        try {
            const rawV2 = localStorage.getItem(STORAGE_KEY_V2) || localStorage.getItem(STORAGE_KEY) || sessionStorage.getItem(STORAGE_KEY_V2);
            if (rawV2) return JSON.parse(rawV2);
        } catch (e) {}
        try {
            if (window.name && window.name.startsWith('CAR_SAVE:')) {
                return JSON.parse(window.name.slice('CAR_SAVE:'.length));
            }
        } catch (e) {}
        return null;
    };

    window.wipeAllLocalSaveData = () => {
        const keysToRemove = [
            STORAGE_KEY,
            STORAGE_KEY_V2,
            'crown_arena_player_uid_v1',
            'crown_arena_cloud_players_cache_v1',
            'crown_arena_real_players_v1',
            'crown_arena_friends_v1',
            'crown_arena_feedback_local_v1',
            'crown_arena_claimed_gifts_v1'
        ];
        for (const k of keysToRemove) {
            try { localStorage.removeItem(k); } catch (e) {}
        }
        try { sessionStorage.removeItem(STORAGE_KEY_V2); } catch (e) {}
        try { window.name = ''; } catch (e) {}
        try {
            if (typeof indexedDB !== 'undefined') {
                indexedDB.deleteDatabase(IDB_NAME);
            }
        } catch (e) {}
    };

    const origUpdateLobbyUI = window.game.updateLobbyUI.bind(window.game);
    window.game.updateLobbyUI = function () {
        origUpdateLobbyUI();
        if (!window.game._accountDeleted) {
            writeSavedState(buildPayload());
        }
    };

    const syncData = readSyncState();
    if (syncData) {
        applyParsedState(syncData);
        origUpdateLobbyUI();
        window.game.renderLobbyDeckBuilder();
    } else {
        readIndexedDB().then((idbRaw) => {
            if (idbRaw) {
                try {
                    const parsed = JSON.parse(idbRaw);
                    if (applyParsedState(parsed)) {
                        origUpdateLobbyUI();
                        window.game.renderLobbyDeckBuilder();
                    }
                } catch (e) {}
            }
            window.game.updateLobbyUI();
        });
    }

    setInterval(() => {
        if (!window.game._accountDeleted) window.game.updateLobbyUI();
    }, 5000);
    window.addEventListener('beforeunload', () => {
        if (!window.game._accountDeleted) window.game.updateLobbyUI();
    });
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden' && !window.game._accountDeleted) window.game.updateLobbyUI();
    });

    // --- REAL-TIME ONLINE 1v1 MULTIPLAYER ENGINE (PeerJS WebRTC + BroadcastChannel) ---
    setupMultiplayer(game);
}
