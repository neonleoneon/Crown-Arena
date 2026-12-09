// --- LIVE FIREBASE REALTIME DATABASE CLOUD SYNC ---
// Zero-dependency REST sync for real players across all devices:
// - /players/<uid>.json       -> Live Global/Local Real-Player Leaderboard & Same-Clan membership
// - /clans/<key>/chat.json    -> Live cross-device Clan Chat between real players in the same Clan
// Automatically skipped under navigator.webdriver so automated CI tests never pollute live data.

import { computePlayerTag } from './leaderboard.js';

export const FIREBASE_DB_URL = 'https://crown-arena-royale-default-rtdb.europe-west1.firebasedatabase.app';

const PLAYER_UID_STORAGE_KEY = 'crown_arena_player_uid_v1';
const CLOUD_CACHE_STORAGE_KEY = 'crown_arena_cloud_players_cache_v1';

function isAutomatedBrowser() {
    return typeof navigator !== 'undefined' && Boolean(navigator.webdriver);
}

function getOrCreatePlayerUid() {
    try {
        let uid = localStorage.getItem(PLAYER_UID_STORAGE_KEY);
        if (uid && /^[a-zA-Z0-9_-]{8,40}$/.test(uid)) return uid;
        uid = 'p_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
        localStorage.setItem(PLAYER_UID_STORAGE_KEY, uid);
        return uid;
    } catch (e) {
        return 'p_session_' + Math.random().toString(36).slice(2, 10);
    }
}

export function normalizeClanKey(clanName) {
    return String(clanName || '')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9äöüß]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 48);
}

async function fetchJsonWithTimeout(url, options = {}, timeoutMs = 6000) {
    if (typeof fetch !== 'function' || isAutomatedBrowser()) return null;
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
        const resp = await fetch(url, ctrl ? { ...options, signal: ctrl.signal } : options);
        if (!resp || !resp.ok) return null;
        return await resp.json();
    } catch (e) {
        return null;
    } finally {
        if (timer) clearTimeout(timer);
    }
}

export function attachCloudSyncMethods(ClashGame) {
    Object.assign(ClashGame.prototype, {
        initCloudSync() {
            if (this._cloudSyncInitialized) return;
            this._cloudSyncInitialized = true;
            this.cloudUid = getOrCreatePlayerUid();
            this.cloudPlayers = this.loadCachedCloudPlayers();
            this.cloudOnline = false;
            this._lastCloudUploadTs = 0;
            this._lastCloudFetchTs = 0;
            this._seenCloudChatIds = new Set();

            if (isAutomatedBrowser()) return;

            // Initial upload + fetch shortly after boot so persisted save has loaded first
            setTimeout(async () => {
                const wiped = await this.checkIfMyAccountWasDeleted();
                if (wiped) return;
                this.syncMyProfileToCloud(true);
                this.fetchCloudPlayers(true);
                if (typeof this.checkIncomingAdminGifts === 'function') {
                    this.checkIncomingAdminGifts();
                }
                if (typeof this.pollPlayerChatInbox === 'function') {
                    this.pollPlayerChatInbox();
                }
            }, 1400);

            // Periodic background sync (players, admin gifts & DM inbox every 25s, clan chat every 6s when in a clan)
            this._cloudPlayersTimer = setInterval(async () => {
                if (this.running) return; // Don't interrupt active 3D match frames
                const wiped = await this.checkIfMyAccountWasDeleted();
                if (wiped) return;
                this.fetchCloudPlayers(false);
                if (typeof this.checkIncomingAdminGifts === 'function') {
                    this.checkIncomingAdminGifts();
                }
                if (typeof this.pollPlayerChatInbox === 'function') {
                    this.pollPlayerChatInbox();
                }
            }, 25000);

            this._cloudClanChatTimer = setInterval(() => {
                if (!this.clanName || this.running) return;
                this.pollCloudClanChat();
            }, 6000);
        },

        async checkIfMyAccountWasDeleted() {
            if (isAutomatedBrowser() || !this.cloudUid || this._accountDeleted) return false;
            const rec = await fetchJsonWithTimeout(`${FIREBASE_DB_URL}/deletedAccounts/${encodeURIComponent(this.cloudUid)}.json`);
            if (rec && typeof rec === 'object' && rec.deletedAt) {
                if (typeof this.executeSelfAccountDeletion === 'function') {
                    await this.executeSelfAccountDeletion({ fromAdminRemote: true });
                }
                return true;
            }
            return false;
        },

        async deleteCloudPlayerAccount(uid, markDeleted = false) {
            if (!uid) return false;
            // Remove from local cloudPlayers cache immediately
            if (Array.isArray(this.cloudPlayers)) {
                this.cloudPlayers = this.cloudPlayers.filter(p => p && p.uid !== uid);
                this.saveCachedCloudPlayers(this.cloudPlayers);
            }
            if (isAutomatedBrowser()) return true;

            await Promise.all([
                fetchJsonWithTimeout(`${FIREBASE_DB_URL}/players/${encodeURIComponent(uid)}.json`, { method: 'DELETE' }),
                fetchJsonWithTimeout(`${FIREBASE_DB_URL}/playerBackups/${encodeURIComponent(uid)}.json`, { method: 'DELETE' }),
                fetchJsonWithTimeout(`${FIREBASE_DB_URL}/adminGifts/${encodeURIComponent(uid)}.json`, { method: 'DELETE' }),
                fetchJsonWithTimeout(`${FIREBASE_DB_URL}/directInbox/${encodeURIComponent(uid)}.json`, { method: 'DELETE' }),
                markDeleted
                    ? fetchJsonWithTimeout(`${FIREBASE_DB_URL}/deletedAccounts/${encodeURIComponent(uid)}.json`, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ deletedAt: Date.now(), deletedBy: 'admin' })
                    })
                    : Promise.resolve(null)
            ]);
            return true;
        },

        loadCachedCloudPlayers() {
            try {
                const raw = localStorage.getItem(CLOUD_CACHE_STORAGE_KEY);
                if (!raw) return [];
                const arr = JSON.parse(raw);
                return Array.isArray(arr) ? arr : [];
            } catch (e) {
                return [];
            }
        },

        saveCachedCloudPlayers(list) {
            try {
                localStorage.setItem(CLOUD_CACHE_STORAGE_KEY, JSON.stringify((list || []).slice(0, 150)));
            } catch (e) {}
        },

        buildMyCloudProfilePayload() {
            const pName = (this.playerName || '• NEON •').trim().slice(0, 24);
            const kingLvl = this.getKingLevel ? this.getKingLevel() : 1;
            const trophies = Math.max(0, Number(this.trophies) || 0);
            const wins = Math.max(0, Number(this.totalWins) || Math.floor(trophies / 30));
            return {
                uid: this.cloudUid || getOrCreatePlayerUid(),
                name: pName,
                tag: computePlayerTag(pName),
                trophies,
                bestTrophies: Math.max(trophies, Number(this.bestTrophies) || trophies),
                wins,
                threeCrowns: Math.floor(wins * 0.42),
                kingLevel: kingLvl,
                clanName: this.clanName || 'Kein Clan',
                deckIds: Array.isArray(this.selectedDeckIds) ? this.selectedDeckIds.slice(0, 8) : [],
                region: 'DE',
                flag: '🇩🇪',
                isRealPlayer: true,
                updatedAt: Date.now()
            };
        },

        async syncMyProfileToCloud(force = false) {
            if (isAutomatedBrowser() || this._accountDeleted) return false;
            // Don't pollute Firebase with unnamed placeholder "• NEON •" ghost accounts before first-time setup!
            if (!this.hasCompletedNameSetup && (this.playerName || '• NEON •').trim() === '• NEON •' && (Number(this.trophies) || 0) === 0) {
                return false;
            }
            const now = Date.now();
            if (!force && now - (this._lastCloudUploadTs || 0) < 4000) return false;
            this._lastCloudUploadTs = now;

            const payload = this.buildMyCloudProfilePayload();
            const url = `${FIREBASE_DB_URL}/players/${encodeURIComponent(payload.uid)}.json`;
            const res = await fetchJsonWithTimeout(url, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            if (res) {
                this.cloudOnline = true;
                // Also sync full Save Code backup so Admin can recover this player's exact account anytime
                if (typeof window.__getSerializedSave === 'function') {
                    try {
                        const saveCode = window.__getSerializedSave();
                        if (saveCode && saveCode.length < 45000) {
                            fetchJsonWithTimeout(`${FIREBASE_DB_URL}/playerBackups/${encodeURIComponent(payload.uid)}.json`, {
                                method: 'PUT',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                    uid: payload.uid,
                                    name: payload.name,
                                    saveCode,
                                    updatedAt: Date.now()
                                })
                            });
                        }
                    } catch (e) {}
                }
                return true;
            }
            return false;
        },

        async fetchCloudPlayers(force = false) {
            if (isAutomatedBrowser()) return this.cloudPlayers || [];
            const now = Date.now();
            if (!force && now - (this._lastCloudFetchTs || 0) < 5000) {
                return this.cloudPlayers || [];
            }
            this._lastCloudFetchTs = now;

            const data = await fetchJsonWithTimeout(`${FIREBASE_DB_URL}/players.json`);
            if (!data || typeof data !== 'object') {
                return this.cloudPlayers || [];
            }

            this.cloudOnline = true;
            const myUid = this.cloudUid || getOrCreatePlayerUid();
            const parsed = [];
            for (const [uid, val] of Object.entries(data)) {
                if (!val || typeof val !== 'object' || !val.name) continue;
                if (uid === myUid) continue;
                parsed.push({
                    id: 'cloud_' + uid,
                    uid,
                    tag: val.tag || computePlayerTag(val.name),
                    name: String(val.name).trim().slice(0, 24),
                    region: val.region || 'DE',
                    flag: val.flag || '🇩🇪',
                    trophies: Math.max(0, Number(val.trophies) || 0),
                    bestTrophies: Math.max(Number(val.trophies) || 0, Number(val.bestTrophies) || 0),
                    wins: Math.max(0, Number(val.wins) || 0),
                    threeCrowns: Math.max(0, Number(val.threeCrowns) || 0),
                    kingLevel: Math.max(1, Math.min(15, Number(val.kingLevel) || 1)),
                    clanName: val.clanName || 'Kein Clan',
                    clanBadge: '🛡️',
                    rankDelta: 0,
                    isRealPlayer: true,
                    deckIds: Array.isArray(val.deckIds) ? val.deckIds.slice(0, 8) : [],
                    updatedAt: Number(val.updatedAt) || 0
                });
            }

            this.cloudPlayers = parsed;
            this.saveCachedCloudPlayers(parsed);

            // Live-refresh open views & sync real players into current clan + friends!
            this.syncRealPlayersIntoCurrentClan?.();
            this.refreshFriendsFromCloud?.(parsed);

            const lbModal = document.getElementById('leaderboard-modal');
            if (lbModal && !lbModal.classList.contains('hidden')) {
                this.renderLeaderboard?.();
            }
            const noClanView = document.getElementById('no-clan-view');
            if (noClanView && !noClanView.classList.contains('hidden')) {
                const clanSearch = document.getElementById('clan-browser-search');
                this.renderClanBrowser?.(clanSearch ? clanSearch.value : '');
            }
            return parsed;
        },

        refreshFriendsFromCloud(cloudList) {
            if (!Array.isArray(cloudList) || cloudList.length === 0 || typeof this.loadFriends !== 'function') return;
            const friends = this.loadFriends();
            if (friends.length === 0) return;
            let updated = false;
            const byName = new Map(cloudList.map(p => [p.name.toLowerCase(), p]));
            for (const f of friends) {
                const fresh = byName.get((f.name || '').toLowerCase());
                if (fresh && (fresh.updatedAt || 0) >= (f.updatedAt || 0)) {
                    f.trophies = fresh.trophies;
                    f.bestTrophies = Math.max(f.bestTrophies || 0, fresh.bestTrophies || 0);
                    f.wins = fresh.wins;
                    f.kingLevel = fresh.kingLevel;
                    f.clanName = fresh.clanName;
                    if (Array.isArray(fresh.deckIds) && fresh.deckIds.length === 8) f.deckIds = fresh.deckIds;
                    f.updatedAt = fresh.updatedAt;
                    updated = true;
                }
            }
            if (updated) {
                this.saveFriends?.(friends);
                const fModal = document.getElementById('friends-modal');
                if (fModal && !fModal.classList.contains('hidden')) {
                    this.renderFriendsModal?.();
                }
            }
        },

        async publishCloudClanChatMessage(text) {
            if (isAutomatedBrowser() || !this.clanName || !text) return false;
            const clanKey = normalizeClanKey(this.clanName);
            if (!clanKey) return false;

            const me = this.getMyClanMember ? this.getMyClanMember() : { role: 'Mitglied' };
            const msgId = 'cc_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
            if (!this._seenCloudChatIds) this._seenCloudChatIds = new Set();
            this._seenCloudChatIds.add(msgId);

            const payload = {
                id: msgId,
                uid: this.cloudUid || getOrCreatePlayerUid(),
                sender: (this.playerName || '• NEON •').trim().slice(0, 24),
                senderRole: me.role || 'Mitglied',
                text: String(text).trim().slice(0, 220),
                ts: Date.now()
            };

            const url = `${FIREBASE_DB_URL}/clans/${encodeURIComponent(clanKey)}/chat/${encodeURIComponent(msgId)}.json`;
            const res = await fetchJsonWithTimeout(url, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            return Boolean(res);
        },

        async pollCloudClanChat() {
            if (isAutomatedBrowser() || !this.clanName) return;
            const clanKey = normalizeClanKey(this.clanName);
            if (!clanKey) return;

            const data = await fetchJsonWithTimeout(`${FIREBASE_DB_URL}/clans/${encodeURIComponent(clanKey)}/chat.json`);
            if (!data || typeof data !== 'object') return;
            this.mergeCloudClanMessages(Object.values(data));
        },

        mergeCloudClanMessages(messages) {
            if (!Array.isArray(messages) || !this.clanName || !Array.isArray(this.clanFeed)) return 0;
            if (!this._seenCloudChatIds) this._seenCloudChatIds = new Set();
            const myUid = this.cloudUid || '';
            const myNameLower = (this.playerName || '• NEON •').toLowerCase();

            const sorted = messages
                .filter(m => m && m.id && m.sender && m.text)
                .sort((a, b) => (Number(a.ts) || 0) - (Number(b.ts) || 0))
                .slice(-25);

            let added = 0;
            for (const m of sorted) {
                if (this._seenCloudChatIds.has(m.id)) continue;
                this._seenCloudChatIds.add(m.id);
                // Don't duplicate messages we just sent locally in this session
                const isOwnRecent = (m.uid && m.uid === myUid) && this.clanFeed.some(
                    f => f.kind === 'chat' && f.sender.toLowerCase() === myNameLower && f.text === m.text
                );
                if (isOwnRecent) continue;

                this.clanFeed.push({
                    id: m.id,
                    kind: 'chat',
                    sender: m.sender,
                    senderRole: m.senderRole || 'Mitglied',
                    text: m.text,
                    isRealPlayer: m.uid !== myUid
                });
                if (this.clanFeed.length > 45) this.clanFeed.shift();
                added++;
            }
            if (added > 0) {
                this.renderClanFeed?.();
            }
            return added;
        }
    });
}
