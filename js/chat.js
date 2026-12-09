// --- LIVE REAL-PLAYER GLOBAL & DIRECT CHAT SYSTEM ---
// Enables real players to chat together in real time via Firebase Realtime Database:
// - /globalChat/<msgId>.json                     -> Shared Global Chat room for all real players
// - /directChats/<roomKey>/<msgId>.json          -> 1-on-1 private chat threads (symmetric roomKey)
// - /directInbox/<recipientUid>/<senderUid>.json -> Incoming DM summaries for unread notifications
// Automatically skips network calls under navigator.webdriver so CI tests never pollute live data.

import { sfx } from './audio.js';
import { FIREBASE_DB_URL } from './cloud-sync.js';

const CHAT_CACHE_KEY = 'crown_arena_player_chat_cache_v1';
const CHAT_READ_KEY = 'crown_arena_chat_read_v1';
const MAX_GLOBAL_MESSAGES = 80;
const MAX_DM_MESSAGES = 80;

function isAutomatedBrowser() {
    return typeof navigator !== 'undefined' && Boolean(navigator.webdriver);
}

function escapeChatHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function formatChatTime(ts) {
    if (!ts) return '';
    try {
        const d = new Date(ts);
        return d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
    } catch (e) {
        return '';
    }
}

export function makeDirectChatRoomKey(uidA, uidB) {
    const a = String(uidA || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const b = String(uidB || '').replace(/[^a-zA-Z0-9_-]/g, '');
    if (!a || !b) return '';
    return [a, b].sort().join('__');
}

async function chatFetchJson(url, options = {}, timeoutMs = 6000) {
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

export function attachPlayerChatMethods(ClashGame) {
    Object.assign(ClashGame.prototype, {
        initPlayerChatState() {
            if (this._playerChatInitialized) return;
            this._playerChatInitialized = true;
            this.playerChatTab = 'global'; // 'global' | 'dm'
            this.activeDmPeer = null; // { uid, name, trophies, clanName }
            this.playerChatSearchQuery = '';
            this.globalChatMessages = [];
            this.directChatMessagesByRoom = {}; // { [roomKey]: Message[] }
            this.directChatInbox = {}; // { [peerUid]: { fromUid, fromName, lastText, updatedAt, roomKey } }
            this.chatReadTimestamps = {}; // { global: ts, [peerUid]: ts }
            this._playerChatPollTimer = null;

            try {
                const cached = JSON.parse(localStorage.getItem(CHAT_CACHE_KEY) || '{}');
                if (cached && typeof cached === 'object') {
                    if (Array.isArray(cached.global)) this.globalChatMessages = cached.global.slice(-MAX_GLOBAL_MESSAGES);
                    if (cached.rooms && typeof cached.rooms === 'object') this.directChatMessagesByRoom = cached.rooms;
                    if (cached.inbox && typeof cached.inbox === 'object') this.directChatInbox = cached.inbox;
                }
            } catch (e) {}

            try {
                const reads = JSON.parse(localStorage.getItem(CHAT_READ_KEY) || '{}');
                if (reads && typeof reads === 'object') this.chatReadTimestamps = reads;
            } catch (e) {}
        },

        savePlayerChatCache() {
            try {
                const trimmedRooms = {};
                Object.entries(this.directChatMessagesByRoom || {}).forEach(([k, arr]) => {
                    if (Array.isArray(arr)) trimmedRooms[k] = arr.slice(-MAX_DM_MESSAGES);
                });
                localStorage.setItem(CHAT_CACHE_KEY, JSON.stringify({
                    global: (this.globalChatMessages || []).slice(-MAX_GLOBAL_MESSAGES),
                    rooms: trimmedRooms,
                    inbox: this.directChatInbox || {}
                }));
            } catch (e) {}
        },

        markChatChannelRead(channelKey) {
            this.initPlayerChatState();
            this.chatReadTimestamps[channelKey] = Date.now();
            try {
                localStorage.setItem(CHAT_READ_KEY, JSON.stringify(this.chatReadTimestamps));
            } catch (e) {}
            this.updatePlayerChatBadges();
        },

        getUnreadDirectChatCount() {
            this.initPlayerChatState();
            const myUid = this.cloudUid || '';
            let unread = 0;
            Object.entries(this.directChatInbox || {}).forEach(([peerUid, meta]) => {
                if (!meta || !meta.updatedAt || peerUid === myUid) return;
                if (meta.fromUid === myUid) return; // Own last message is never unread
                const lastRead = Number(this.chatReadTimestamps[peerUid] || 0);
                if (Number(meta.updatedAt) > lastRead) unread++;
            });
            return unread;
        },

        updatePlayerChatBadges() {
            const unreadDm = this.getUnreadDirectChatCount();
            const lobbyBadge = document.getElementById('lobby-chat-badge');
            if (lobbyBadge) {
                if (unreadDm > 0) {
                    lobbyBadge.textContent = unreadDm > 9 ? '9+' : String(unreadDm);
                    lobbyBadge.classList.remove('hidden');
                } else {
                    lobbyBadge.classList.add('hidden');
                }
            }
            const dmTabBadge = document.getElementById('chat-dm-tab-badge');
            if (dmTabBadge) {
                if (unreadDm > 0) {
                    dmTabBadge.textContent = unreadDm > 9 ? '9+' : String(unreadDm);
                    dmTabBadge.classList.remove('hidden');
                } else {
                    dmTabBadge.classList.add('hidden');
                }
            }
        },

        openPlayerChatModal(initialTab = 'global') {
            this.initPlayerChatState();
            const modal = document.getElementById('player-chat-modal');
            if (!modal) return;
            modal.classList.remove('hidden');
            sfx.playClick?.();

            this.switchPlayerChatTab(initialTab === 'dm' ? 'dm' : 'global');

            // Refresh real players & inbox immediately
            if (typeof this.fetchCloudPlayers === 'function') {
                this.fetchCloudPlayers(true).then(() => {
                    if (this.playerChatTab === 'dm' && !this.activeDmPeer) {
                        this.renderPlayerChatDmList();
                    }
                });
            }
            this.pollPlayerChatInbox();

            // Live 3-second polling while modal is open
            this.stopPlayerChatPolling();
            this._playerChatPollTimer = setInterval(() => {
                const m = document.getElementById('player-chat-modal');
                if (!m || m.classList.contains('hidden')) {
                    this.stopPlayerChatPolling();
                    return;
                }
                if (this.playerChatTab === 'global') {
                    this.pollGlobalChat();
                } else if (this.activeDmPeer && this.activeDmPeer.uid) {
                    this.pollDirectChat(this.activeDmPeer.uid);
                } else {
                    this.pollPlayerChatInbox();
                }
            }, 3000);
        },

        closePlayerChatModal() {
            const modal = document.getElementById('player-chat-modal');
            if (modal) modal.classList.add('hidden');
            this.stopPlayerChatPolling();
            sfx.playChime?.('G5', '32n', -14);
        },

        stopPlayerChatPolling() {
            if (this._playerChatPollTimer) {
                clearInterval(this._playerChatPollTimer);
                this._playerChatPollTimer = null;
            }
        },

        switchPlayerChatTab(tab = 'global') {
            this.initPlayerChatState();
            this.playerChatTab = tab === 'dm' ? 'dm' : 'global';

            const btnGlobal = document.getElementById('chat-tab-global');
            const btnDm = document.getElementById('chat-tab-dm');
            const paneGlobal = document.getElementById('chat-pane-global');
            const paneDm = document.getElementById('chat-pane-dm');

            if (btnGlobal && btnDm) {
                btnGlobal.className = this.playerChatTab === 'global'
                    ? 'flex-1 py-2 rounded-xl font-clash text-xs bg-sky-500 text-white border-b-2 border-sky-700 cursor-pointer shadow'
                    : 'flex-1 py-2 rounded-xl font-clash text-xs bg-slate-800 text-slate-300 border border-white/10 cursor-pointer';
                btnDm.className = this.playerChatTab === 'dm'
                    ? 'flex-1 py-2 rounded-xl font-clash text-xs bg-fuchsia-600 text-white border-b-2 border-fuchsia-800 cursor-pointer shadow relative'
                    : 'flex-1 py-2 rounded-xl font-clash text-xs bg-slate-800 text-slate-300 border border-white/10 cursor-pointer relative';
            }

            if (paneGlobal) paneGlobal.classList.toggle('hidden', this.playerChatTab !== 'global');
            if (paneDm) paneDm.classList.toggle('hidden', this.playerChatTab !== 'dm');

            if (this.playerChatTab === 'global') {
                this.markChatChannelRead('global');
                this.renderGlobalChatMessages(true);
                this.pollGlobalChat();
            } else {
                this.renderDirectChatView();
                if (this.activeDmPeer && this.activeDmPeer.uid) {
                    this.pollDirectChat(this.activeDmPeer.uid);
                } else {
                    this.pollPlayerChatInbox();
                }
            }
        },

        // Jump directly into a 1-on-1 private chat with a specific real player (from Global Chat, Leaderboard, etc.)
        openDirectChatWithPlayer(uid, name = '', trophies = 0, clanName = '') {
            this.initPlayerChatState();
            const cleanUid = String(uid || '').trim();
            if (!cleanUid || cleanUid === this.cloudUid) {
                this.showToast?.('💬 Du kannst keinen Privat-Chat mit dir selbst starten!');
                return;
            }
            const known = (this.cloudPlayers || []).find(p => p && p.uid === cleanUid);
            this.activeDmPeer = {
                uid: cleanUid,
                name: name || known?.name || 'Spieler',
                trophies: Number(trophies) || Number(known?.trophies) || 0,
                clanName: clanName || known?.clanName || 'Kein Clan'
            };

            // Close leaderboard inspector if it was open
            const lbInspector = document.getElementById('leaderboard-player-modal');
            if (lbInspector && !lbInspector.classList.contains('hidden')) {
                lbInspector.classList.add('hidden');
            }

            const modal = document.getElementById('player-chat-modal');
            if (modal && modal.classList.contains('hidden')) {
                this.openPlayerChatModal('dm');
            } else {
                this.switchPlayerChatTab('dm');
            }
            this.markChatChannelRead(cleanUid);
            this.pollDirectChat(cleanUid);
        },

        closeActiveDirectChat() {
            this.initPlayerChatState();
            this.activeDmPeer = null;
            this.renderDirectChatView();
            this.pollPlayerChatInbox();
        },

        setPlayerChatSearch(query) {
            this.initPlayerChatState();
            this.playerChatSearchQuery = String(query || '').trim().toLowerCase();
            this.renderPlayerChatDmList();
        },

        // --- GLOBAL CHAT ---
        async pollGlobalChat() {
            this.initPlayerChatState();
            const data = await chatFetchJson(`${FIREBASE_DB_URL}/globalChat.json`);
            if (!data || typeof data !== 'object') {
                this.renderGlobalChatMessages(false);
                return this.globalChatMessages;
            }
            const list = Object.entries(data)
                .map(([id, m]) => (m && typeof m === 'object' ? { ...m, id: m.id || id } : null))
                .filter(m => m && m.text)
                .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
                .slice(-MAX_GLOBAL_MESSAGES);

            const prevLastId = this.globalChatMessages.length ? this.globalChatMessages[this.globalChatMessages.length - 1].id : null;
            const nextLastId = list.length ? list[list.length - 1].id : null;
            this.globalChatMessages = list;
            this.savePlayerChatCache();
            this.renderGlobalChatMessages(prevLastId !== nextLastId);
            return list;
        },

        async sendGlobalChatMessage(presetText = null) {
            this.initPlayerChatState();
            const input = document.getElementById('global-chat-input');
            const rawText = presetText !== null ? String(presetText) : (input ? input.value : '');
            const text = rawText.trim().slice(0, 240);
            if (!text) return null;

            const myUid = this.cloudUid || 'p_local_player';
            const msgId = 'g_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
            const msg = {
                id: msgId,
                uid: myUid,
                senderName: (this.playerName || '• NEON •').trim().slice(0, 24),
                trophies: Math.max(0, Number(this.trophies) || 0),
                clanName: this.clanName || '',
                text,
                createdAt: Date.now()
            };

            if (input && presetText === null) input.value = '';

            // Optimistic local echo
            this.globalChatMessages.push(msg);
            if (this.globalChatMessages.length > MAX_GLOBAL_MESSAGES) {
                this.globalChatMessages = this.globalChatMessages.slice(-MAX_GLOBAL_MESSAGES);
            }
            this.savePlayerChatCache();
            this.markChatChannelRead('global');
            this.renderGlobalChatMessages(true);
            sfx.playChime?.('A5', '32n', -14);

            await chatFetchJson(`${FIREBASE_DB_URL}/globalChat/${encodeURIComponent(msgId)}.json`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(msg)
            });
            return msg;
        },

        async deleteGlobalChatMessage(msgId) {
            this.initPlayerChatState();
            if (!this.adminUnlocked || !msgId) return false;
            this.globalChatMessages = (this.globalChatMessages || []).filter(m => m.id !== msgId);
            this.savePlayerChatCache();
            this.renderGlobalChatMessages(false);
            await chatFetchJson(`${FIREBASE_DB_URL}/globalChat/${encodeURIComponent(msgId)}.json`, {
                method: 'DELETE'
            });
            this.showToast?.('🗑️ Nachricht gelöscht.');
            return true;
        },

        renderGlobalChatMessages(scrollToBottom = false) {
            this.initPlayerChatState();
            const listEl = document.getElementById('global-chat-messages');
            if (!listEl) return;

            const myUid = this.cloudUid || '';
            const msgs = this.globalChatMessages || [];

            if (!msgs.length) {
                listEl.innerHTML = `
                    <div class="text-center py-8 text-xs text-slate-400">
                        <div class="text-3xl mb-1.5">🌍</div>
                        <div class="font-bold text-slate-200">Noch keine Nachrichten im Globalen Chat</div>
                        <div class="text-[11px] mt-1">Schreib als Erster Hallo an alle echten Spieler!</div>
                    </div>
                `;
                return;
            }

            listEl.innerHTML = msgs.map(m => {
                const isMe = m.uid === myUid;
                const safeName = escapeChatHtml(m.senderName || 'Spieler');
                const safeText = escapeChatHtml(m.text || '');
                const safeClan = m.clanName ? ` • 🛡️ ${escapeChatHtml(m.clanName)}` : '';
                const safeUid = escapeChatHtml(m.uid || '');
                const timeStr = formatChatTime(m.createdAt);
                const canDm = !isMe && m.uid;
                const adminDel = this.adminUnlocked
                    ? `<button type="button" onclick="game.deleteGlobalChatMessage('${escapeChatHtml(m.id)}')" title="Nachricht löschen" class="ml-1 text-[10px] text-rose-300 hover:text-rose-200 cursor-pointer">🗑️</button>`
                    : '';

                return `
                    <div class="flex flex-col ${isMe ? 'items-end' : 'items-start'}">
                        <div class="max-w-[85%] rounded-2xl px-3 py-2 border shadow ${
                            isMe
                                ? 'bg-sky-600/90 border-sky-300/60 text-white rounded-br-sm'
                                : 'bg-slate-800/95 border-white/10 text-slate-100 rounded-bl-sm'
                        }">
                            <div class="flex items-center justify-between gap-2 mb-0.5">
                                <button type="button" ${canDm ? `onclick="game.openDirectChatWithPlayer('${safeUid}', '${safeName.replace(/'/g, '')}', ${Number(m.trophies) || 0}, '${escapeChatHtml(m.clanName || '').replace(/'/g, '')}')"` : ''} class="text-[10px] font-black ${isMe ? 'text-sky-100' : 'text-amber-300 hover:underline'} ${canDm ? 'cursor-pointer' : 'cursor-default'} text-left truncate">
                                    ${safeName} <span class="text-[9px] font-bold opacity-80">🏆${Number(m.trophies) || 0}${safeClan}</span>
                                </button>
                                <div class="flex items-center shrink-0">
                                    <span class="text-[9px] opacity-70">${timeStr}</span>
                                    ${adminDel}
                                </div>
                            </div>
                            <div class="text-xs leading-snug break-words whitespace-pre-wrap">${safeText}</div>
                            ${canDm ? `
                                <div class="mt-1 flex justify-end">
                                    <button type="button" onclick="game.openDirectChatWithPlayer('${safeUid}', '${safeName.replace(/'/g, '')}', ${Number(m.trophies) || 0}, '${escapeChatHtml(m.clanName || '').replace(/'/g, '')}')" class="text-[9px] font-bold text-fuchsia-300 hover:text-fuchsia-200 cursor-pointer">
                                        💌 Privat antworten
                                    </button>
                                </div>
                            ` : ''}
                        </div>
                    </div>
                `;
            }).join('');

            if (scrollToBottom) {
                listEl.scrollTop = listEl.scrollHeight;
            }
        },

        // --- DIRECT 1-ON-1 CHATS (DMs) ---
        async pollPlayerChatInbox() {
            this.initPlayerChatState();
            const myUid = this.cloudUid;
            if (!myUid) return this.directChatInbox;
            const data = await chatFetchJson(`${FIREBASE_DB_URL}/directInbox/${encodeURIComponent(myUid)}.json`);
            if (data && typeof data === 'object') {
                this.directChatInbox = { ...this.directChatInbox, ...data };
                this.savePlayerChatCache();
            }
            this.updatePlayerChatBadges();
            if (this.playerChatTab === 'dm' && !this.activeDmPeer) {
                this.renderPlayerChatDmList();
            }
            return this.directChatInbox;
        },

        async pollDirectChat(peerUid) {
            this.initPlayerChatState();
            const myUid = this.cloudUid || 'p_local_player';
            const roomKey = makeDirectChatRoomKey(myUid, peerUid);
            if (!roomKey) return [];

            const data = await chatFetchJson(`${FIREBASE_DB_URL}/directChats/${encodeURIComponent(roomKey)}.json`);
            if (data && typeof data === 'object') {
                const list = Object.entries(data)
                    .map(([id, m]) => (m && typeof m === 'object' ? { ...m, id: m.id || id } : null))
                    .filter(m => m && m.text)
                    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
                    .slice(-MAX_DM_MESSAGES);

                const prev = this.directChatMessagesByRoom[roomKey] || [];
                const prevLastId = prev.length ? prev[prev.length - 1].id : null;
                const nextLastId = list.length ? list[list.length - 1].id : null;
                this.directChatMessagesByRoom[roomKey] = list;
                this.savePlayerChatCache();
                if (this.activeDmPeer && this.activeDmPeer.uid === peerUid) {
                    this.markChatChannelRead(peerUid);
                    this.renderDirectChatMessages(prevLastId !== nextLastId);
                }
                return list;
            }

            if (this.activeDmPeer && this.activeDmPeer.uid === peerUid) {
                this.renderDirectChatMessages(false);
            }
            return this.directChatMessagesByRoom[roomKey] || [];
        },

        async sendDirectChatMessage(presetText = null) {
            this.initPlayerChatState();
            if (!this.activeDmPeer || !this.activeDmPeer.uid) return null;
            const input = document.getElementById('dm-chat-input');
            const rawText = presetText !== null ? String(presetText) : (input ? input.value : '');
            const text = rawText.trim().slice(0, 240);
            if (!text) return null;

            const myUid = this.cloudUid || 'p_local_player';
            const myName = (this.playerName || '• NEON •').trim().slice(0, 24);
            const peerUid = this.activeDmPeer.uid;
            const peerName = this.activeDmPeer.name || 'Spieler';
            const roomKey = makeDirectChatRoomKey(myUid, peerUid);
            if (!roomKey) return null;

            const msgId = 'dm_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
            const now = Date.now();
            const msg = {
                id: msgId,
                roomKey,
                fromUid: myUid,
                fromName: myName,
                toUid: peerUid,
                toName: peerName,
                text,
                createdAt: now
            };

            if (input && presetText === null) input.value = '';

            if (!Array.isArray(this.directChatMessagesByRoom[roomKey])) {
                this.directChatMessagesByRoom[roomKey] = [];
            }
            this.directChatMessagesByRoom[roomKey].push(msg);
            if (this.directChatMessagesByRoom[roomKey].length > MAX_DM_MESSAGES) {
                this.directChatMessagesByRoom[roomKey] = this.directChatMessagesByRoom[roomKey].slice(-MAX_DM_MESSAGES);
            }

            // Update local inbox preview for self
            this.directChatInbox[peerUid] = {
                peerUid,
                peerName,
                fromUid: myUid,
                fromName: myName,
                lastText: text,
                updatedAt: now,
                roomKey
            };

            this.savePlayerChatCache();
            this.markChatChannelRead(peerUid);
            this.renderDirectChatMessages(true);
            sfx.playChime?.('C6', '32n', -14);

            // Push message + update both players' inbox pointers in Firebase
            await Promise.all([
                chatFetchJson(`${FIREBASE_DB_URL}/directChats/${encodeURIComponent(roomKey)}/${encodeURIComponent(msgId)}.json`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(msg)
                }),
                chatFetchJson(`${FIREBASE_DB_URL}/directInbox/${encodeURIComponent(peerUid)}/${encodeURIComponent(myUid)}.json`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        peerUid: myUid,
                        peerName: myName,
                        fromUid: myUid,
                        fromName: myName,
                        lastText: text,
                        updatedAt: now,
                        roomKey
                    })
                }),
                chatFetchJson(`${FIREBASE_DB_URL}/directInbox/${encodeURIComponent(myUid)}/${encodeURIComponent(peerUid)}.json`, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        peerUid,
                        peerName,
                        fromUid: myUid,
                        fromName: myName,
                        lastText: text,
                        updatedAt: now,
                        roomKey
                    })
                })
            ]);

            return msg;
        },

        renderDirectChatView() {
            const listView = document.getElementById('dm-list-view');
            const threadView = document.getElementById('dm-thread-view');
            const hasActive = Boolean(this.activeDmPeer && this.activeDmPeer.uid);

            if (listView) listView.classList.toggle('hidden', hasActive);
            if (threadView) threadView.classList.toggle('hidden', !hasActive);

            if (hasActive) {
                const nameEl = document.getElementById('dm-thread-peer-name');
                const subEl = document.getElementById('dm-thread-peer-sub');
                if (nameEl) nameEl.textContent = this.activeDmPeer.name || 'Spieler';
                if (subEl) {
                    const tr = Number(this.activeDmPeer.trophies) || 0;
                    const cl = this.activeDmPeer.clanName || 'Kein Clan';
                    subEl.textContent = `🏆 ${tr} • 🛡️ ${cl}`;
                }
                this.renderDirectChatMessages(true);
            } else {
                this.renderPlayerChatDmList();
            }
        },

        renderPlayerChatDmList() {
            this.initPlayerChatState();
            const container = document.getElementById('dm-players-list');
            if (!container) return;

            const myUid = this.cloudUid || '';
            const query = (this.playerChatSearchQuery || '').toLowerCase();

            // Merge all real cloud players + any inbox threads
            const map = new Map();
            (this.cloudPlayers || []).forEach(p => {
                if (!p || !p.uid || p.uid === myUid) return;
                map.set(p.uid, {
                    uid: p.uid,
                    name: p.name || 'Spieler',
                    trophies: Number(p.trophies) || 0,
                    clanName: p.clanName || 'Kein Clan',
                    tag: p.tag || '',
                    lastText: '',
                    updatedAt: 0,
                    unread: false
                });
            });

            Object.entries(this.directChatInbox || {}).forEach(([peerUid, meta]) => {
                if (!peerUid || peerUid === myUid || !meta) return;
                const existing = map.get(peerUid) || {
                    uid: peerUid,
                    name: meta.peerName || meta.fromName || 'Spieler',
                    trophies: 0,
                    clanName: 'Kein Clan',
                    tag: '',
                    lastText: '',
                    updatedAt: 0,
                    unread: false
                };
                existing.lastText = meta.lastText || existing.lastText;
                existing.updatedAt = Number(meta.updatedAt) || existing.updatedAt;
                const lastRead = Number(this.chatReadTimestamps[peerUid] || 0);
                existing.unread = meta.fromUid !== myUid && existing.updatedAt > lastRead;
                map.set(peerUid, existing);
            });

            let players = Array.from(map.values());
            if (query) {
                players = players.filter(p =>
                    (p.name || '').toLowerCase().includes(query) ||
                    (p.clanName || '').toLowerCase().includes(query) ||
                    (p.tag || '').toLowerCase().includes(query)
                );
            }

            // Sort: unread first, then recent chats, then highest trophies
            players.sort((a, b) => {
                if (a.unread !== b.unread) return a.unread ? -1 : 1;
                if ((a.updatedAt || 0) !== (b.updatedAt || 0)) return (b.updatedAt || 0) - (a.updatedAt || 0);
                return (b.trophies || 0) - (a.trophies || 0);
            });

            if (!players.length) {
                container.innerHTML = `
                    <div class="text-center py-6 text-xs text-slate-400">
                        <div class="text-2xl mb-1">👥</div>
                        <div>Noch keine anderen echten Spieler gefunden.</div>
                        <div class="text-[10px] mt-1">Sobald Freunde Temu Royale öffnen, erscheinen sie automatisch hier!</div>
                    </div>
                `;
                return;
            }

            container.innerHTML = players.map(p => {
                const safeName = escapeChatHtml(p.name);
                const safeUid = escapeChatHtml(p.uid);
                const safeClan = escapeChatHtml(p.clanName || 'Kein Clan');
                const preview = p.lastText
                    ? `<div class="text-[11px] ${p.unread ? 'text-fuchsia-200 font-bold' : 'text-slate-400'} truncate mt-0.5">${escapeChatHtml(p.lastText)}</div>`
                    : `<div class="text-[10px] text-slate-400 mt-0.5">🏆 ${p.trophies} • 🛡️ ${safeClan}</div>`;
                const badge = p.unread
                    ? `<span class="px-1.5 py-0.5 rounded-full bg-fuchsia-500 text-white text-[9px] font-black animate-pulse">NEU</span>`
                    : `<span class="text-[10px] text-sky-300 font-bold">Chat →</span>`;

                return `
                    <button type="button" onclick="game.openDirectChatWithPlayer('${safeUid}', '${safeName.replace(/'/g, '')}', ${p.trophies}, '${safeClan.replace(/'/g, '')}')" class="w-full text-left flex items-center justify-between gap-2 p-2.5 rounded-2xl ${p.unread ? 'bg-fuchsia-950/60 border-fuchsia-400/60' : 'bg-slate-800/85 border-white/10 hover:bg-slate-700/85'} border cursor-pointer active:scale-[0.99] transition">
                        <div class="flex items-center gap-2.5 min-w-0">
                            <div class="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 border border-white/20 flex items-center justify-center text-base shrink-0">👤</div>
                            <div class="min-w-0">
                                <div class="flex items-center gap-1.5">
                                    <span class="font-clash text-xs text-white truncate">${safeName}</span>
                                    ${p.updatedAt ? `<span class="text-[9px] text-slate-400">${formatChatTime(p.updatedAt)}</span>` : ''}
                                </div>
                                ${preview}
                            </div>
                        </div>
                        <div class="shrink-0">${badge}</div>
                    </button>
                `;
            }).join('');
        },

        renderDirectChatMessages(scrollToBottom = false) {
            this.initPlayerChatState();
            const listEl = document.getElementById('dm-chat-messages');
            if (!listEl || !this.activeDmPeer) return;

            const myUid = this.cloudUid || 'p_local_player';
            const roomKey = makeDirectChatRoomKey(myUid, this.activeDmPeer.uid);
            const msgs = this.directChatMessagesByRoom[roomKey] || [];

            if (!msgs.length) {
                listEl.innerHTML = `
                    <div class="text-center py-8 text-xs text-slate-400">
                        <div class="text-3xl mb-1.5">💌</div>
                        <div class="font-bold text-slate-200">Privat-Chat mit ${escapeChatHtml(this.activeDmPeer.name)}</div>
                        <div class="text-[11px] mt-1">Schreib deine erste Nachricht!</div>
                    </div>
                `;
                return;
            }

            listEl.innerHTML = msgs.map(m => {
                const isMe = m.fromUid === myUid;
                const safeText = escapeChatHtml(m.text || '');
                const timeStr = formatChatTime(m.createdAt);
                return `
                    <div class="flex flex-col ${isMe ? 'items-end' : 'items-start'}">
                        <div class="max-w-[85%] rounded-2xl px-3 py-2 border shadow ${
                            isMe
                                ? 'bg-fuchsia-600/90 border-fuchsia-300/60 text-white rounded-br-sm'
                                : 'bg-slate-800/95 border-white/10 text-slate-100 rounded-bl-sm'
                        }">
                            <div class="text-xs leading-snug break-words whitespace-pre-wrap">${safeText}</div>
                            <div class="text-[9px] opacity-70 text-right mt-0.5">${timeStr}</div>
                        </div>
                    </div>
                `;
            }).join('');

            if (scrollToBottom) {
                listEl.scrollTop = listEl.scrollHeight;
            }
        }
    });
}
