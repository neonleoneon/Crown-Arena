import { sfx } from './audio.js';
import { CARD_DEFS } from './cards.js';
import { ClashGame } from './game-core.js';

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
        if (typeof data.passCrowns === 'number') window.game.passCrowns = data.passCrowns;
        if (Array.isArray(data.claimedPassTiers)) window.game.claimedPassTiers = data.claimedPassTiers;
        if (typeof data.kingXp === 'number') window.game.kingXp = data.kingXp;
        if (typeof data.freeChestClaimed === 'boolean') window.game.freeChestClaimed = data.freeChestClaimed;
        if (Array.isArray(data.chestSlots) && data.chestSlots.length === 4) window.game.chestSlots = data.chestSlots;
        if (Array.isArray(data.selectedDeckIds) && data.selectedDeckIds.length === 8) {
            const validSavedDeck = data.selectedDeckIds.filter(id => CARD_DEFS.some(c => c.id === id));
            if (validSavedDeck.length === 8) window.game.selectedDeckIds = validSavedDeck;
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
        return true;
    };

    const buildPayload = () => ({
        playerName: window.game.playerName,
        gold: window.game.gold,
        gems: window.game.gems,
        trophies: window.game.trophies,
        claimedTrophyMilestones: window.game.claimedTrophyMilestones,
        passCrowns: window.game.passCrowns,
        claimedPassTiers: window.game.claimedPassTiers,
        kingXp: window.game.kingXp,
        freeChestClaimed: window.game.freeChestClaimed,
        chestSlots: window.game.chestSlots,
        selectedDeckIds: window.game.selectedDeckIds,
        cardProgress: window.game.cardProgress,
        clanName: window.game.clanName,
        clanDesc: window.game.clanDesc,
        clanMembers: window.game.clanMembers,
        clanFeed: window.game.clanFeed.slice(-30)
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

    const origUpdateLobbyUI = window.game.updateLobbyUI.bind(window.game);
    window.game.updateLobbyUI = function () {
        origUpdateLobbyUI();
        writeSavedState(buildPayload());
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

    setInterval(() => window.game.updateLobbyUI(), 5000);
    window.addEventListener('beforeunload', () => window.game.updateLobbyUI());
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') window.game.updateLobbyUI();
    });

    // --- REAL-TIME ONLINE 1v1 MULTIPLAYER ENGINE (Firestore + BroadcastChannel Fallback) ---
    let activeUnsub = null;
    let activeChannel = null;
    let processedEventIds = new Set();
    const peerId = 'p_' + Math.random().toString(36).slice(2, 10);

    const cleanupRoomListeners = () => {
        if (activeUnsub) {
            try { activeUnsub(); } catch (e) {}
            activeUnsub = null;
        }
        if (activeChannel) {
            try { activeChannel.close(); } catch (e) {}
            activeChannel = null;
        }
        processedEventIds.clear();
    };

    const getMyKingLevel = () => 1 + Math.floor((window.game.kingXp || 0) / 100);

    const setupLocalChannel = (code, role) => {
        if (typeof BroadcastChannel === 'undefined') return null;
        const ch = new BroadcastChannel('crown_arena_mp_' + code);
        ch.onmessage = (ev) => {
            const msg = ev.data;
            if (!msg || msg.senderId === peerId) return;
            if (msg.type === 'guest_join' && role === 'host' && !window.game.mpState.active) {
                window.game.mpState.active = true;
                ch.postMessage({
                    type: 'host_ack',
                    senderId: peerId,
                    hostName: window.game.playerName || '• NEON •',
                    hostLevel: getMyKingLevel()
                });
                window.game.showToast(`${msg.guestName} ist deiner Lobby beigetreten! ⚔️`);
                window.game.beginOnlineMatch(msg.guestName, msg.guestLevel);
            } else if (msg.type === 'host_ack' && role === 'guest' && !window.game.mpState.active) {
                window.game.mpState.active = true;
                const statusEl = document.getElementById('mp-join-status');
                if (statusEl) statusEl.classList.add('hidden');
                window.game.showToast(`Verbunden mit ${msg.hostName}! ⚔️`);
                window.game.beginOnlineMatch(msg.hostName, msg.hostLevel);
            } else if (msg.type === 'deploy' && window.game.mpState.active) {
                if (!processedEventIds.has(msg.eventId)) {
                    processedEventIds.add(msg.eventId);
                    window.game.receiveRemoteDeploy(msg.cardId, msg.gx, msg.gy, msg.level);
                }
            } else if (msg.type === 'leave' && window.game.mpState.active) {
                window.game.showToast('Dein Gegner hat das Online-Match verlassen.');
            }
        };
        return ch;
    };

    const initFirebaseMultiplayer = async () => {
        if (typeof __firebase_config === 'undefined') return null;
        try {
            const appMod = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js');
            const authMod = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js');
            const fsMod = await import('https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js');

            const firebaseConfig = JSON.parse(__firebase_config);
            const app = appMod.initializeApp(firebaseConfig);
            const auth = authMod.getAuth(app);
            const db = fsMod.getFirestore(app);
            const appId = typeof __app_id !== 'undefined' ? __app_id : 'crown-arena-royale';

            if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
                await authMod.signInWithCustomToken(auth, __initial_auth_token);
            } else {
                await authMod.signInAnonymously(auth);
            }
            if (!auth.currentUser) return null;
            return { db, fsMod, appId };
        } catch (err) {
            return null;
        }
    };

    const fbPromise = initFirebaseMultiplayer();

    window.game.mpState.onCreateRoom = async (code) => {
        cleanupRoomListeners();
        window.game.mpState.active = false;
        window.game.mpState.roomCode = code;
        window.game.mpState.role = 'host';

        activeChannel = setupLocalChannel(code, 'host');

        const fb = await fbPromise;
        if (!fb) return;

        const { db, fsMod, appId } = fb;
        const roomRef = fsMod.doc(db, 'artifacts', appId, 'public', 'data', 'mp_rooms', code);

        try {
            await fsMod.setDoc(roomRef, {
                code,
                status: 'waiting',
                hostId: peerId,
                hostName: window.game.playerName || '• NEON •',
                hostLevel: getMyKingLevel(),
                guestId: null,
                guestName: null,
                guestLevel: 1,
                deploys: [],
                createdAt: Date.now()
            });

            activeUnsub = fsMod.onSnapshot(roomRef, (snap) => {
                if (!snap.exists()) return;
                const data = snap.data();

                if (data.status === 'playing' && !window.game.mpState.active && data.guestName) {
                    window.game.mpState.active = true;
                    window.game.showToast(`${data.guestName} ist deiner Lobby beigetreten! ⚔️`);
                    window.game.beginOnlineMatch(data.guestName, data.guestLevel || 1);
                }

                if (Array.isArray(data.deploys) && window.game.mpState.active) {
                    for (const ev of data.deploys) {
                        if (ev && ev.senderId !== peerId && !processedEventIds.has(ev.eventId)) {
                            processedEventIds.add(ev.eventId);
                            window.game.receiveRemoteDeploy(ev.cardId, ev.gx, ev.gy, ev.level);
                        }
                    }
                }
            }, (err) => console.warn('MP host snapshot error:', err));
        } catch (e) {
            console.warn('MP create room error:', e);
        }
    };

    window.game.mpState.onJoinRoom = async (code) => {
        cleanupRoomListeners();
        window.game.mpState.active = false;
        window.game.mpState.roomCode = code;
        window.game.mpState.role = 'guest';

        const statusEl = document.getElementById('mp-join-status');
        if (statusEl) {
            statusEl.textContent = `⏳ Suche Lobby ${code}...`;
            statusEl.classList.remove('hidden');
        }

        // 1. Check same-device tabs via BroadcastChannel immediately
        activeChannel = setupLocalChannel(code, 'guest');
        if (activeChannel) {
            activeChannel.postMessage({
                type: 'guest_join',
                senderId: peerId,
                guestName: window.game.playerName || '• NEON •',
                guestLevel: getMyKingLevel()
            });
        }

        // 2. Check Cloud Firestore room for cross-device / online friends
        const fb = await fbPromise;
        if (!fb) {
            setTimeout(() => {
                if (!window.game.mpState.active) {
                    if (statusEl) statusEl.classList.add('hidden');
                    sfx.playError();
                    window.game.showToast(`Lobby ${code} nicht gefunden! Prüfe den Code.`);
                }
            }, 1500);
            return;
        }

        const { db, fsMod, appId } = fb;
        const roomRef = fsMod.doc(db, 'artifacts', appId, 'public', 'data', 'mp_rooms', code);

        try {
            const snap = await fsMod.getDoc(roomRef);
            if (!snap.exists()) {
                if (statusEl) statusEl.classList.add('hidden');
                sfx.playError();
                window.game.showToast(`Lobby-Code ${code} existiert nicht!`);
                return;
            }

            const roomData = snap.data();
            if (roomData.status !== 'waiting' && roomData.guestId !== peerId) {
                if (statusEl) statusEl.classList.add('hidden');
                sfx.playError();
                window.game.showToast(`Lobby ${code} ist bereits voll!`);
                return;
            }

            await fsMod.updateDoc(roomRef, {
                status: 'playing',
                guestId: peerId,
                guestName: window.game.playerName || '• NEON •',
                guestLevel: getMyKingLevel()
            });

            if (statusEl) statusEl.classList.add('hidden');
            window.game.mpState.active = true;
            window.game.showToast(`Verbunden mit ${roomData.hostName || 'Host'}! ⚔️`);
            window.game.beginOnlineMatch(roomData.hostName || 'Online-Gegner', roomData.hostLevel || 1);

            activeUnsub = fsMod.onSnapshot(roomRef, (liveSnap) => {
                if (!liveSnap.exists()) return;
                const data = liveSnap.data();
                if (Array.isArray(data.deploys) && window.game.mpState.active) {
                    for (const ev of data.deploys) {
                        if (ev && ev.senderId !== peerId && !processedEventIds.has(ev.eventId)) {
                            processedEventIds.add(ev.eventId);
                            window.game.receiveRemoteDeploy(ev.cardId, ev.gx, ev.gy, ev.level);
                        }
                    }
                }
            }, (err) => console.warn('MP guest snapshot error:', err));
        } catch (err) {
            if (statusEl) statusEl.classList.add('hidden');
            sfx.playError();
            window.game.showToast('Verbindung zur Lobby fehlgeschlagen.');
        }
    };

    window.game.mpState.onSendDeploy = async (cardId, gx, gy, level) => {
        const code = window.game.mpState.roomCode;
        if (!code || !window.game.mpState.active) return;

        const eventId = peerId + '_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
        processedEventIds.add(eventId);

        if (activeChannel) {
            activeChannel.postMessage({
                type: 'deploy',
                senderId: peerId,
                eventId,
                cardId,
                gx,
                gy,
                level
            });
        }

        const fb = await fbPromise;
        if (!fb) return;
        const { db, fsMod, appId } = fb;
        const roomRef = fsMod.doc(db, 'artifacts', appId, 'public', 'data', 'mp_rooms', code);

        try {
            const snap = await fsMod.getDoc(roomRef);
            if (snap.exists()) {
                const existing = Array.isArray(snap.data().deploys) ? snap.data().deploys.slice(-35) : [];
                existing.push({ eventId, senderId: peerId, cardId, gx, gy, level });
                await fsMod.updateDoc(roomRef, { deploys: existing });
            }
        } catch (e) {}
    };

    window.game.mpState.onLeaveRoom = async () => {
        const code = window.game.mpState.roomCode;
        const wasHost = window.game.mpState.role === 'host';
        if (activeChannel) {
            activeChannel.postMessage({ type: 'leave', senderId: peerId });
        }
        cleanupRoomListeners();
        window.game.mpState.active = false;
        window.game.mpState.roomCode = null;
        window.game.mpState.role = null;

        if (code && wasHost) {
            const fb = await fbPromise;
            if (fb) {
                try {
                    const { db, fsMod, appId } = fb;
                    const roomRef = fsMod.doc(db, 'artifacts', appId, 'public', 'data', 'mp_rooms', code);
                    await fsMod.deleteDoc(roomRef);
                } catch (e) {}
            }
        }
    };
}
