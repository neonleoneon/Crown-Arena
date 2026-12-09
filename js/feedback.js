import { sfx } from './audio.js';
import { APP_VERSION } from './version.js';
import { FIREBASE_DB_URL } from './cloud-sync.js';
import { CHEST_DEFS, renderChestSvg } from './chests.js';
import { CARD_DEFS } from './cards.js';

const FEEDBACK_LOCAL_KEY = 'crown_arena_feedback_local_v1';
const ADMIN_SENT_GIFTS_KEY = 'crown_arena_admin_sent_v1';
const CLAIMED_ADMIN_GIFTS_KEY = 'crown_arena_claimed_gifts_v1';
const ADMIN_CODE_HASH = 'f0054a29'; // 3.162277 (sqrt(10))

function hashAdminCode(raw) {
    const s = String(raw || '').trim().toLowerCase();
    let h = 2166136261 >>> 0;
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619) >>> 0;
    }
    return h.toString(16);
}

function isAutomatedBrowser() {
    return typeof navigator !== 'undefined' && Boolean(navigator.webdriver);
}

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function formatFeedbackTime(ts) {
    const diffSec = Math.max(0, Math.floor((Date.now() - (ts || Date.now())) / 1000));
    if (diffSec < 45) return 'Gerade eben';
    const mins = Math.floor(diffSec / 60);
    if (mins < 60) return `vor ${mins} Min.`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `vor ${hours} Std.`;
    const days = Math.floor(hours / 24);
    return `vor ${days} ${days === 1 ? 'Tag' : 'Tagen'}`;
}

async function feedbackFetchJson(url, options = {}, timeoutMs = 6000) {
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

const CATEGORY_META = {
    idea: { label: '💡 Idee', cls: 'bg-amber-500/25 border-amber-300 text-amber-200' },
    bug: { label: '🐞 Bug', cls: 'bg-rose-500/25 border-rose-300 text-rose-200' },
    card: { label: '🃏 Neue Karte', cls: 'bg-fuchsia-500/25 border-fuchsia-300 text-fuchsia-200' },
    balance: { label: '⚖️ Balance', cls: 'bg-sky-500/25 border-sky-300 text-sky-200' }
};

export function attachFeedbackMethods(ClashGame) {
    Object.assign(ClashGame.prototype, {
        ensureFeedbackState() {
            if (!this.feedbackCategory) this.feedbackCategory = 'idea';
            if (!this.adminInboxFilter) this.adminInboxFilter = 'all';
            if (!this.adminPanelTab) this.adminPanelTab = 'inbox';
            if (typeof this.adminUnlocked !== 'boolean') this.adminUnlocked = false;
            if (!Array.isArray(this.adminFeedbackItems)) this.adminFeedbackItems = [];
            if (!Array.isArray(this.adminPlayersList)) this.adminPlayersList = [];
            if (!Array.isArray(this.pendingAdminGifts)) this.pendingAdminGifts = [];
        },

        loadLocalFeedbackItems() {
            try {
                const raw = localStorage.getItem(FEEDBACK_LOCAL_KEY);
                if (!raw) return [];
                const parsed = JSON.parse(raw);
                return Array.isArray(parsed) ? parsed : [];
            } catch (e) {
                return [];
            }
        },

        saveLocalFeedbackItems(items) {
            try {
                localStorage.setItem(FEEDBACK_LOCAL_KEY, JSON.stringify((items || []).slice(0, 100)));
            } catch (e) {}
        },

        openFeedbackModal(showAdminPrompt = false) {
            this.ensureFeedbackState();
            const modal = document.getElementById('feedback-modal');
            if (!modal) return;
            this.selectFeedbackCategory(this.feedbackCategory || 'idea');
            this.updateFeedbackCharCount();

            const adminGate = document.getElementById('feedback-admin-gate');
            const adminInbox = document.getElementById('feedback-admin-inbox');
            if (this.adminUnlocked) {
                if (adminGate) adminGate.classList.add('hidden');
                if (adminInbox) adminInbox.classList.remove('hidden');
                this.switchAdminPanelTab(this.adminPanelTab || 'inbox');
                this.refreshAdminFeedbackInbox();
                this.refreshAdminPlayersList();
                this.renderAdminSentGifts();
            } else {
                if (adminInbox) adminInbox.classList.add('hidden');
                if (adminGate) {
                    if (showAdminPrompt) adminGate.classList.remove('hidden');
                    else adminGate.classList.add('hidden');
                }
            }
            this.refreshMyFeedbackReplies();
            modal.classList.remove('hidden');
        },

        closeFeedbackModal() {
            const modal = document.getElementById('feedback-modal');
            if (modal) modal.classList.add('hidden');
        },

        toggleAdminCodeGate() {
            this.ensureFeedbackState();
            if (this.adminUnlocked) {
                const inbox = document.getElementById('feedback-admin-inbox');
                if (inbox) inbox.classList.toggle('hidden');
                return;
            }
            const gate = document.getElementById('feedback-admin-gate');
            if (!gate) return;
            gate.classList.toggle('hidden');
            if (!gate.classList.contains('hidden')) {
                const input = document.getElementById('admin-code-input');
                if (input) {
                    input.value = '';
                    setTimeout(() => { try { input.focus(); } catch (e) {} }, 50);
                }
            }
        },

        selectFeedbackCategory(cat) {
            this.feedbackCategory = CATEGORY_META[cat] ? cat : 'idea';
            for (const key of Object.keys(CATEGORY_META)) {
                const btn = document.getElementById(`fb-cat-${key}`);
                if (!btn) continue;
                const active = key === this.feedbackCategory;
                btn.className = active
                    ? 'py-1.5 px-2 rounded-xl bg-amber-400 text-amber-950 font-clash text-[10px] border border-yellow-200 cursor-pointer shadow'
                    : 'py-1.5 px-2 rounded-xl bg-slate-800 text-slate-300 font-bold text-[10px] border border-white/10 cursor-pointer';
            }
        },

        updateFeedbackCharCount() {
            const ta = document.getElementById('feedback-message-input');
            const counter = document.getElementById('feedback-char-count');
            if (ta && counter) {
                counter.textContent = `${ta.value.length}/400`;
            }
        },

        async submitPlayerFeedback() {
            this.ensureFeedbackState();
            const ta = document.getElementById('feedback-message-input');
            const raw = ta ? ta.value.trim() : '';
            if (raw.length < 4) {
                sfx.playError();
                this.showToast('Bitte schreib mindestens 4 Zeichen für deine Idee! ✍️');
                return false;
            }
            const now = Date.now();
            if (this._lastFeedbackSentAt && now - this._lastFeedbackSentAt < 10000 && !isAutomatedBrowser()) {
                sfx.playError();
                this.showToast('Bitte warte kurz bevor du die nächste Nachricht sendest.');
                return false;
            }
            this._lastFeedbackSentAt = now;

            const item = {
                id: 'fb_' + now.toString(36) + '_' + Math.random().toString(36).slice(2, 7),
                uid: this.cloudUid || 'local_player',
                playerName: (this.playerName || '• NEON •').trim().slice(0, 24),
                trophies: Math.max(0, Number(this.trophies) || 0),
                clanName: this.clanName || 'Kein Clan',
                appVersion: APP_VERSION,
                category: this.feedbackCategory || 'idea',
                message: raw.slice(0, 400),
                timestamp: now,
                status: 'new',
                adminReply: null,
                adminReplyAt: null
            };

            // Save locally first so it never gets lost & works offline / in tests
            const localList = this.loadLocalFeedbackItems();
            localList.unshift(item);
            this.saveLocalFeedbackItems(localList);
            this.myFeedbackItems = localList;

            // Upload live to Firebase Realtime Database so the admin sees messages from ALL real players
            const url = `${FIREBASE_DB_URL}/feedback/${encodeURIComponent(item.id)}.json`;
            await feedbackFetchJson(url, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(item)
            });

            if (ta) ta.value = '';
            this.updateFeedbackCharCount();
            sfx.playTowerDestroy();
            this.showToast('Danke! Deine Idee wurde gesendet! 💡👑');

            this.renderMyFeedbackList();
            if (this.adminUnlocked) {
                await this.refreshAdminFeedbackInbox();
            }
            return item;
        },

        async refreshMyFeedbackReplies() {
            this.ensureFeedbackState();
            const myUid = this.cloudUid || 'local_player';
            const remoteData = await feedbackFetchJson(`${FIREBASE_DB_URL}/feedback.json`, { method: 'GET' });

            // Re-read local list AFTER async fetch so newly submitted items are never lost!
            const localList = this.loadLocalFeedbackItems();
            const byId = new Map();
            for (const it of localList) {
                if (it && it.id) byId.set(it.id, it);
            }

            if (remoteData && typeof remoteData === 'object') {
                for (const [key, val] of Object.entries(remoteData)) {
                    if (!val || typeof val !== 'object' || !val.message) continue;
                    const id = val.id || key;
                    if (val.uid === myUid || byId.has(id)) {
                        byId.set(id, { ...val, id });
                    }
                }
            }

            const myItems = Array.from(byId.values())
                .filter(it => it.uid === myUid || localList.some(l => l.id === it.id))
                .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
            this.myFeedbackItems = myItems;
            this.saveLocalFeedbackItems(myItems);
            this.renderMyFeedbackList();
            return myItems;
        },

        renderMyFeedbackList() {
            const el = document.getElementById('my-feedback-list');
            const badgeEl = document.getElementById('my-feedback-replies-badge');
            if (!el) return;

            const items = Array.isArray(this.myFeedbackItems) ? this.myFeedbackItems : this.loadLocalFeedbackItems();
            const replyCount = items.filter(it => it && it.adminReply).length;
            if (badgeEl) {
                if (replyCount > 0) {
                    badgeEl.textContent = `${replyCount} Antwort${replyCount === 1 ? '' : 'en'}`;
                    badgeEl.classList.remove('hidden');
                } else {
                    badgeEl.classList.add('hidden');
                }
            }

            if (items.length === 0) {
                el.innerHTML = `<div class="text-[11px] text-slate-400 italic text-center py-2">Du hast noch keine Ideen gesendet.</div>`;
                return;
            }

            el.innerHTML = items.slice(0, 10).map(item => {
                const meta = CATEGORY_META[item.category] || CATEGORY_META.idea;
                const hasReply = Boolean(item.adminReply);
                return `
                    <div class="rounded-xl bg-slate-950/80 border ${hasReply ? 'border-emerald-400/60' : 'border-white/10'} p-2.5 flex flex-col gap-1.5">
                        <div class="flex items-center justify-between gap-1.5">
                            <span class="px-1.5 py-0.5 rounded-md border text-[9px] font-black ${meta.cls}">${meta.label}</span>
                            <span class="text-[9px] font-bold ${hasReply ? 'text-emerald-300' : 'text-slate-400'}">
                                ${hasReply ? '✅ Beantwortet' : (item.status === 'done' ? '✅ Umgesetzt' : '⏳ Gesendet')} • ${formatFeedbackTime(item.timestamp)}
                            </span>
                        </div>
                        <div class="text-xs text-slate-100 leading-snug break-words">${escapeHtml(item.message)}</div>
                        ${hasReply ? `
                            <div class="rounded-lg bg-emerald-950/75 border border-emerald-400/50 p-2 mt-0.5">
                                <div class="flex items-center justify-between text-[9px] font-black text-emerald-300 mb-0.5">
                                    <span>👑 ADMIN-ANTWORT</span>
                                    <span class="text-emerald-200/75">${formatFeedbackTime(item.adminReplyAt || item.timestamp)}</span>
                                </div>
                                <div class="text-xs text-white font-bold leading-snug break-words">${escapeHtml(item.adminReply)}</div>
                            </div>
                        ` : ''}
                    </div>
                `;
            }).join('');
        },

        async unlockAdminFeedbackInbox(explicitCode = null) {
            this.ensureFeedbackState();
            const input = document.getElementById('admin-code-input');
            const code = explicitCode !== null ? String(explicitCode) : (input ? input.value : '');
            if (hashAdminCode(code) !== ADMIN_CODE_HASH) {
                sfx.playError();
                this.showToast('Falscher Admin-Code! 🔒');
                return false;
            }
            this.adminUnlocked = true;
            if (input) input.value = '';
            const gate = document.getElementById('feedback-admin-gate');
            const inbox = document.getElementById('feedback-admin-inbox');
            if (gate) gate.classList.add('hidden');
            if (inbox) inbox.classList.remove('hidden');
            this.switchAdminPanelTab(this.adminPanelTab || 'inbox');
            sfx.playTowerDestroy();
            this.showToast('Admin-Zentrale entsperrt! 🔓👑');
            await Promise.all([
                this.refreshAdminFeedbackInbox(),
                this.refreshAdminPlayersList()
            ]);
            this.renderAdminSentGifts();
            return true;
        },

        setAdminInboxFilter(filter) {
            this.adminInboxFilter = filter || 'all';
            this.renderAdminFeedbackInbox();
        },

        async refreshAdminFeedbackInbox() {
            this.ensureFeedbackState();
            const byId = new Map();

            // Load local cached items first
            for (const it of this.loadLocalFeedbackItems()) {
                if (it && it.id) byId.set(it.id, it);
            }

            // Fetch all live items from Firebase Realtime Database
            const remoteData = await feedbackFetchJson(`${FIREBASE_DB_URL}/feedback.json`, { method: 'GET' });
            if (remoteData && typeof remoteData === 'object') {
                for (const [key, val] of Object.entries(remoteData)) {
                    if (!val || typeof val !== 'object' || !val.message) continue;
                    const id = val.id || key;
                    byId.set(id, { ...val, id });
                }
            }

            this.adminFeedbackItems = Array.from(byId.values())
                .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
            this.renderAdminFeedbackInbox();
            return this.adminFeedbackItems;
        },

        openAdminReplyBox(id) {
            const box = document.getElementById(`admin-reply-box-${id}`);
            if (!box) return;
            box.classList.toggle('hidden');
            if (!box.classList.contains('hidden')) {
                const input = document.getElementById(`admin-reply-input-${id}`);
                if (input) setTimeout(() => { try { input.focus(); } catch (e) {} }, 40);
            }
        },

        async sendAdminReply(id, explicitReply = null) {
            this.ensureFeedbackState();
            const item = this.adminFeedbackItems.find(f => f.id === id);
            if (!item) return false;
            const input = document.getElementById(`admin-reply-input-${id}`);
            const text = (explicitReply !== null ? String(explicitReply) : (input ? input.value : '')).trim();
            if (text.length < 2) {
                sfx.playError();
                this.showToast('Bitte gib eine Antwort ein! ✍️');
                return false;
            }
            const now = Date.now();
            item.adminReply = text.slice(0, 350);
            item.adminReplyAt = now;
            item.status = 'done';

            const localList = this.loadLocalFeedbackItems();
            const localItem = localList.find(f => f.id === id);
            if (localItem) {
                localItem.adminReply = item.adminReply;
                localItem.adminReplyAt = item.adminReplyAt;
                localItem.status = 'done';
                this.saveLocalFeedbackItems(localList);
            }

            const url = `${FIREBASE_DB_URL}/feedback/${encodeURIComponent(id)}.json`;
            await feedbackFetchJson(url, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    adminReply: item.adminReply,
                    adminReplyAt: item.adminReplyAt,
                    status: 'done'
                })
            });

            if (Array.isArray(this.myFeedbackItems)) {
                const mine = this.myFeedbackItems.find(f => f.id === id);
                if (mine) {
                    mine.adminReply = item.adminReply;
                    mine.adminReplyAt = item.adminReplyAt;
                    mine.status = 'done';
                }
            }

            this.renderAdminFeedbackInbox();
            this.renderMyFeedbackList();
            sfx.playTowerDestroy();
            this.showToast(`Antwort an ${item.playerName} gesendet! ✉️👑`);
            return true;
        },

        async toggleFeedbackStatus(id) {
            this.ensureFeedbackState();
            const item = this.adminFeedbackItems.find(f => f.id === id);
            if (!item) return false;
            item.status = item.status === 'done' ? 'new' : 'done';

            const localList = this.loadLocalFeedbackItems();
            const localItem = localList.find(f => f.id === id);
            if (localItem) {
                localItem.status = item.status;
                this.saveLocalFeedbackItems(localList);
            }

            const url = `${FIREBASE_DB_URL}/feedback/${encodeURIComponent(id)}.json`;
            await feedbackFetchJson(url, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ status: item.status })
            });

            this.renderAdminFeedbackInbox();
            return true;
        },

        async deleteFeedbackMessage(id) {
            this.ensureFeedbackState();
            this.adminFeedbackItems = this.adminFeedbackItems.filter(f => f.id !== id);
            const localList = this.loadLocalFeedbackItems().filter(f => f.id !== id);
            this.saveLocalFeedbackItems(localList);
            if (Array.isArray(this.myFeedbackItems)) {
                this.myFeedbackItems = this.myFeedbackItems.filter(f => f.id !== id);
            }

            const url = `${FIREBASE_DB_URL}/feedback/${encodeURIComponent(id)}.json`;
            await feedbackFetchJson(url, { method: 'DELETE' });

            this.renderAdminFeedbackInbox();
            this.renderMyFeedbackList();
            this.showToast('Nachricht gelöscht! 🗑️');
            return true;
        },

        copyFeedbackText(id) {
            const item = (this.adminFeedbackItems || []).find(f => f.id === id);
            if (!item) return false;
            const summary = `[${(CATEGORY_META[item.category]?.label || item.category)}] ${item.playerName} (${item.trophies} 🏆): ${item.message}`;
            if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                navigator.clipboard.writeText(summary).catch(() => {});
            }
            this.showToast('Idee kopiert! 📋');
            return true;
        },

        renderAdminFeedbackInbox() {
            const listEl = document.getElementById('admin-feedback-list');
            const countEl = document.getElementById('admin-feedback-count');
            if (!listEl) return;

            const all = Array.isArray(this.adminFeedbackItems) ? this.adminFeedbackItems : [];
            const newCount = all.filter(f => f.status !== 'done').length;
            if (countEl) {
                countEl.textContent = `${all.length} gesamt • ${newCount} neu`;
            }

            for (const f of ['all', 'new', 'done']) {
                const btn = document.getElementById(`admin-fb-filter-${f}`);
                if (!btn) continue;
                const active = this.adminInboxFilter === f;
                btn.className = active
                    ? 'px-2.5 py-1 rounded-full bg-amber-400 text-amber-950 font-clash text-[10px] border border-yellow-200 cursor-pointer'
                    : 'px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 font-bold text-[10px] border border-white/10 cursor-pointer';
            }

            const filtered = all.filter(item => {
                if (this.adminInboxFilter === 'new') return item.status !== 'done';
                if (this.adminInboxFilter === 'done') return item.status === 'done';
                return true;
            });

            if (filtered.length === 0) {
                listEl.innerHTML = `
                    <div class="rounded-xl bg-slate-950/70 border border-white/10 p-4 text-center text-xs text-slate-400">
                        Noch keine Spieler-Nachrichten in diesem Filter.
                    </div>
                `;
                return;
            }

            listEl.innerHTML = filtered.map(item => {
                const meta = CATEGORY_META[item.category] || CATEGORY_META.idea;
                const isDone = item.status === 'done';
                const hasReply = Boolean(item.adminReply);
                return `
                    <div class="rounded-xl bg-slate-950/85 border ${isDone ? 'border-emerald-500/40' : 'border-amber-400/40'} p-2.5 flex flex-col gap-1.5">
                        <div class="flex items-center justify-between gap-1.5">
                            <div class="flex items-center gap-1.5 min-w-0">
                                <span class="px-1.5 py-0.5 rounded-md border text-[9px] font-black shrink-0 ${meta.cls}">${meta.label}</span>
                                <span class="font-clash text-xs text-sky-300 truncate">${escapeHtml(item.playerName)}</span>
                                <span class="text-[9px] font-bold text-amber-300 shrink-0">${item.trophies || 0} 🏆</span>
                            </div>
                            <span class="text-[9px] font-bold text-slate-400 shrink-0">${formatFeedbackTime(item.timestamp)}</span>
                        </div>
                        <div class="text-xs text-white leading-snug break-words bg-slate-900/90 rounded-lg p-2 border border-white/10">
                            ${escapeHtml(item.message)}
                        </div>
                        ${hasReply ? `
                            <div class="rounded-lg bg-emerald-950/70 border border-emerald-400/40 px-2 py-1.5 text-[11px] text-emerald-100">
                                <span class="font-clash text-[9px] text-emerald-300">👑 Deine Antwort:</span> ${escapeHtml(item.adminReply)}
                            </div>
                        ` : ''}
                        <div class="flex items-center justify-between gap-1.5">
                            <span class="text-[9px] text-slate-400 truncate">${escapeHtml(item.clanName || 'Kein Clan')} • ${escapeHtml(item.appVersion || '')}</span>
                            <div class="flex items-center gap-1 shrink-0">
                                <button type="button" onclick="game.openAdminReplyBox('${item.id}')" class="px-2 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-[9px] font-clash text-amber-950 cursor-pointer" style="text-shadow:none;">💬 Antworten</button>
                                <button type="button" onclick="game.copyFeedbackText('${item.id}')" class="px-2 py-1 rounded-lg bg-sky-700 hover:bg-sky-600 text-[9px] font-clash text-white cursor-pointer">📋</button>
                                <button type="button" onclick="game.toggleFeedbackStatus('${item.id}')" class="px-2 py-1 rounded-lg ${isDone ? 'bg-slate-700 text-slate-200' : 'bg-emerald-600 hover:bg-emerald-500 text-white'} text-[9px] font-clash cursor-pointer">${isDone ? '↩️' : '✅'}</button>
                                <button type="button" onclick="game.deleteFeedbackMessage('${item.id}')" class="px-2 py-1 rounded-lg bg-rose-700 hover:bg-rose-600 text-[9px] font-clash text-white cursor-pointer">🗑️</button>
                            </div>
                        </div>
                        <!-- Inline Admin Reply Box -->
                        <div id="admin-reply-box-${item.id}" class="hidden flex gap-1.5 pt-1 border-t border-white/10">
                            <input id="admin-reply-input-${item.id}" type="text" maxlength="350" value="${escapeHtml(item.adminReply || '')}" placeholder="Antwort an ${escapeHtml(item.playerName)} schreiben (z.B. Wir haben es eingebaut!)..." onkeydown="if(event.key==='Enter') game.sendAdminReply('${item.id}')" class="flex-1 bg-slate-900 border border-amber-400/50 rounded-lg px-2.5 py-1.5 text-[11px] text-white font-bold focus:outline-none focus:border-emerald-400">
                            <button type="button" onclick="game.sendAdminReply('${item.id}')" class="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 font-clash text-[10px] text-white cursor-pointer shrink-0">SENDEN ✉️</button>
                        </div>
                    </div>
                `;
            }).join('');
        },

        // ==================== ADMIN POWER TOOLS (GIVE RESOURCES & DIRECT MESSAGES) ====================
        switchAdminPanelTab(tab) {
            this.ensureFeedbackState();
            this.adminPanelTab = tab === 'tools' ? 'tools' : 'inbox';
            const inboxPane = document.getElementById('admin-pane-inbox');
            const toolsPane = document.getElementById('admin-pane-tools');
            const inboxBtn = document.getElementById('admin-tab-inbox-btn');
            const toolsBtn = document.getElementById('admin-tab-tools-btn');

            if (inboxPane) inboxPane.classList.toggle('hidden', this.adminPanelTab !== 'inbox');
            if (toolsPane) toolsPane.classList.toggle('hidden', this.adminPanelTab !== 'tools');

            if (inboxBtn) {
                inboxBtn.className = this.adminPanelTab === 'inbox'
                    ? 'flex-1 py-1.5 px-2 rounded-xl bg-emerald-500 text-white font-clash text-[11px] border-b-2 border-emerald-700 cursor-pointer shadow'
                    : 'flex-1 py-1.5 px-2 rounded-xl bg-slate-800 text-slate-300 font-bold text-[11px] border border-white/10 cursor-pointer';
            }
            if (toolsBtn) {
                toolsBtn.className = this.adminPanelTab === 'tools'
                    ? 'flex-1 py-1.5 px-2 rounded-xl bg-amber-400 text-amber-950 font-clash text-[11px] border-b-2 border-amber-600 cursor-pointer shadow'
                    : 'flex-1 py-1.5 px-2 rounded-xl bg-slate-800 text-slate-300 font-bold text-[11px] border border-white/10 cursor-pointer';
            }
            if (this.adminPanelTab === 'tools') {
                this.populateAdminCardSelect();
                this.refreshAdminPlayersList();
                this.renderAdminSentGifts();
            }
        },

        populateAdminCardSelect() {
            const sel = document.getElementById('admin-gift-card-id');
            if (!sel || sel.options.length > 5) return;
            const sorted = [...CARD_DEFS].sort((a, b) => a.name.localeCompare(b.name, 'de'));
            const opts = ['<option value="">— Bestimmte Karte —</option>'];
            for (const c of sorted) {
                opts.push(`<option value="${escapeHtml(c.id)}">${c.icon} ${escapeHtml(c.name)}</option>`);
            }
            sel.innerHTML = opts.join('');
        },

        async refreshAdminPlayersList() {
            this.ensureFeedbackState();
            const myUid = this.cloudUid || 'local_player';
            const byUid = new Map();

            // Include cached real players from cloudSync
            if (Array.isArray(this.cloudPlayers)) {
                for (const p of this.cloudPlayers) {
                    if (p && p.uid && p.uid !== myUid) {
                        byUid.set(p.uid, p);
                    }
                }
            }

            // Fetch live real players from Firebase
            const remote = await feedbackFetchJson(`${FIREBASE_DB_URL}/players.json`, { method: 'GET' });
            if (remote && typeof remote === 'object') {
                for (const [key, val] of Object.entries(remote)) {
                    if (!val || typeof val !== 'object' || !val.name) continue;
                    const uid = val.uid || key;
                    if (uid === myUid) continue;
                    byUid.set(uid, {
                        uid,
                        name: String(val.name).slice(0, 24),
                        trophies: Number(val.trophies) || 0,
                        clanName: val.clanName || 'Kein Clan',
                        updatedAt: Number(val.updatedAt) || 0
                    });
                }
            }

            this.adminPlayersList = Array.from(byUid.values())
                .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));

            const select = document.getElementById('admin-target-player');
            if (!select) return this.adminPlayersList;
            const prevVal = select.value || '__self__';

            const options = [
                `<option value="__self__">👤 Ich selbst (${escapeHtml(this.playerName || '• NEON •')})</option>`
            ];
            for (const p of this.adminPlayersList) {
                options.push(
                    `<option value="${escapeHtml(p.uid)}">🟢 ${escapeHtml(p.name)} (${p.trophies} 🏆 • ${escapeHtml(p.clanName || 'Kein Clan')})</option>`
                );
            }
            select.innerHTML = options.join('');
            if (Array.from(select.options).some(o => o.value === prevVal)) {
                select.value = prevVal;
            }
            const countBadge = document.getElementById('admin-real-players-count');
            if (countBadge) {
                countBadge.textContent = `${this.adminPlayersList.length + 1} echte Spieler`;
            }
            return this.adminPlayersList;
        },

        addAdminGiftPreset(field, delta) {
            const idMap = {
                gold: 'admin-gift-gold',
                gems: 'admin-gift-gems',
                trophies: 'admin-gift-trophies',
                jokers: 'admin-gift-jokers',
                cardQty: 'admin-gift-card-qty'
            };
            const el = document.getElementById(idMap[field]);
            if (!el) return;
            const cur = parseInt(el.value || '0', 10) || 0;
            el.value = String(Math.max(0, cur + delta));
        },

        loadAdminSentGifts() {
            try {
                const raw = localStorage.getItem(ADMIN_SENT_GIFTS_KEY);
                const parsed = raw ? JSON.parse(raw) : [];
                return Array.isArray(parsed) ? parsed : [];
            } catch (e) {
                return [];
            }
        },

        saveAdminSentGifts(list) {
            try {
                localStorage.setItem(ADMIN_SENT_GIFTS_KEY, JSON.stringify((list || []).slice(0, 30)));
            } catch (e) {}
        },

        loadClaimedAdminGiftIds() {
            try {
                const raw = localStorage.getItem(CLAIMED_ADMIN_GIFTS_KEY);
                const parsed = raw ? JSON.parse(raw) : [];
                return new Set(Array.isArray(parsed) ? parsed : []);
            } catch (e) {
                return new Set();
            }
        },

        saveClaimedAdminGiftIds(set) {
            try {
                localStorage.setItem(CLAIMED_ADMIN_GIFTS_KEY, JSON.stringify(Array.from(set).slice(-120)));
            } catch (e) {}
        },

        async sendAdminGiftOrMessage(overrideOpts = null) {
            this.ensureFeedbackState();
            if (!this.adminUnlocked) {
                sfx.playError();
                this.showToast('Bitte zuerst mit Admin-Code entsperren! 🔒');
                return null;
            }

            const select = document.getElementById('admin-target-player');
            const goldEl = document.getElementById('admin-gift-gold');
            const gemsEl = document.getElementById('admin-gift-gems');
            const trophiesEl = document.getElementById('admin-gift-trophies');
            const jokersEl = document.getElementById('admin-gift-jokers');
            const cardIdEl = document.getElementById('admin-gift-card-id');
            const cardQtyEl = document.getElementById('admin-gift-card-qty');
            const chestEl = document.getElementById('admin-gift-chest');
            const msgEl = document.getElementById('admin-gift-message');

            const targetUid = overrideOpts?.targetUid ?? (select ? select.value : '__self__');
            const gold = Math.max(0, Math.min(9999999, parseInt(overrideOpts?.gold ?? (goldEl ? goldEl.value : '0'), 10) || 0));
            const gems = Math.max(0, Math.min(999999, parseInt(overrideOpts?.gems ?? (gemsEl ? gemsEl.value : '0'), 10) || 0));
            const trophies = Math.max(0, Math.min(50000, parseInt(overrideOpts?.trophies ?? (trophiesEl ? trophiesEl.value : '0'), 10) || 0));
            const jokers = Math.max(0, Math.min(99999, parseInt(overrideOpts?.jokers ?? (jokersEl ? jokersEl.value : '0'), 10) || 0));
            const rawCardId = String((overrideOpts?.cardId ?? (cardIdEl ? cardIdEl.value : '')) || '');
            const validCard = rawCardId ? CARD_DEFS.find(c => c.id === rawCardId) : null;
            const rawCardQty = parseInt(overrideOpts?.cardQty ?? (cardQtyEl ? cardQtyEl.value : '0'), 10) || 0;
            const cardQty = validCard ? Math.max(1, Math.min(99999, rawCardQty > 0 ? rawCardQty : 10)) : 0;
            const chestTier = String((overrideOpts?.chestTier ?? (chestEl ? chestEl.value : '')) || '');
            const validChest = chestTier && CHEST_DEFS[chestTier] ? chestTier : '';
            const message = String(overrideOpts?.message ?? (msgEl ? msgEl.value : '')).trim().slice(0, 350);

            if (gold <= 0 && gems <= 0 && trophies <= 0 && jokers <= 0 && !validCard && !validChest && message.length < 2) {
                sfx.playError();
                this.showToast('Gib mindestens Ressourcen, Karten, Joker, eine Truhe oder eine Nachricht an! 🎁');
                return null;
            }

            const myUid = this.cloudUid || 'local_player';
            const isSelf = targetUid === '__self__' || targetUid === myUid;
            const targetPlayer = isSelf
                ? { uid: myUid, name: this.playerName || '• NEON •' }
                : (this.adminPlayersList.find(p => p.uid === targetUid) || { uid: targetUid, name: overrideOpts?.targetName || targetUid });

            const now = Date.now();
            const gift = {
                id: 'gift_' + now.toString(36) + '_' + Math.random().toString(36).slice(2, 7),
                targetUid: targetPlayer.uid,
                targetName: targetPlayer.name,
                gold,
                gems,
                trophies,
                jokers,
                cardId: validCard ? validCard.id : '',
                cardQty,
                chestTier: validChest,
                message,
                fromName: (this.playerName || 'Admin').trim().slice(0, 24),
                timestamp: now,
                claimed: false
            };

            // Save to Admin sent history
            const sentList = this.loadAdminSentGifts();
            sentList.unshift(gift);
            this.saveAdminSentGifts(sentList);

            if (isSelf) {
                // Deliver immediately to self via the celebratory Admin Gift Popup
                this.pendingAdminGifts.push(gift);
                this.showNextAdminGiftPopup();
            } else {
                // Deliver live to target real player via Firebase Realtime Database
                const url = `${FIREBASE_DB_URL}/adminGifts/${encodeURIComponent(gift.targetUid)}/${encodeURIComponent(gift.id)}.json`;
                await feedbackFetchJson(url, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(gift)
                });
                sfx.playTowerDestroy();
                this.showToast(`Geschenk & Nachricht an ${gift.targetName} gesendet! 🎁✉️`);
            }

            // Reset inputs
            if (!overrideOpts) {
                if (goldEl) goldEl.value = '';
                if (gemsEl) gemsEl.value = '';
                if (trophiesEl) trophiesEl.value = '';
                if (jokersEl) jokersEl.value = '';
                if (cardIdEl) cardIdEl.value = '';
                if (cardQtyEl) cardQtyEl.value = '';
                if (chestEl) chestEl.value = '';
                if (msgEl) msgEl.value = '';
            }
            this.renderAdminSentGifts();
            return gift;
        },

        renderAdminSentGifts() {
            const el = document.getElementById('admin-sent-gifts-list');
            if (!el) return;
            const list = this.loadAdminSentGifts();
            if (list.length === 0) {
                el.innerHTML = `<div class="text-[10px] text-slate-400 italic text-center py-1.5">Noch keine Admin-Geschenke gesendet.</div>`;
                return;
            }
            el.innerHTML = list.slice(0, 8).map(g => {
                const parts = [];
                if (g.gold > 0) parts.push(`+${g.gold.toLocaleString('de-DE')} 🪙`);
                if (g.gems > 0) parts.push(`+${g.gems.toLocaleString('de-DE')} 💎`);
                if (g.trophies > 0) parts.push(`+${g.trophies} 🏆`);
                if (g.jokers > 0) parts.push(`+${g.jokers} 🃏 Joker`);
                if (g.cardId && g.cardQty > 0) {
                    const c = CARD_DEFS.find(x => x.id === g.cardId);
                    if (c) parts.push(`+${g.cardQty}× ${c.icon} ${c.name}`);
                }
                if (g.chestTier && CHEST_DEFS[g.chestTier]) parts.push(`🎁 ${CHEST_DEFS[g.chestTier].name}`);
                return `
                    <div class="rounded-lg bg-slate-950/80 border border-white/10 p-2 text-[10px]">
                        <div class="flex items-center justify-between gap-1">
                            <span class="font-clash text-amber-300 truncate">→ ${escapeHtml(g.targetName)}</span>
                            <span class="text-slate-400 shrink-0">${formatFeedbackTime(g.timestamp)}</span>
                        </div>
                        ${parts.length ? `<div class="text-emerald-300 font-bold mt-0.5">${parts.join(' • ')}</div>` : ''}
                        ${g.message ? `<div class="text-slate-200 mt-0.5 break-words">„${escapeHtml(g.message)}“</div>` : ''}
                    </div>
                `;
            }).join('');
        },

        async checkIncomingAdminGifts() {
            this.ensureFeedbackState();
            const myUid = this.cloudUid;
            if (!myUid || isAutomatedBrowser()) return [];

            const data = await feedbackFetchJson(`${FIREBASE_DB_URL}/adminGifts/${encodeURIComponent(myUid)}.json`, { method: 'GET' });
            if (!data || typeof data !== 'object') return [];

            const claimedSet = this.loadClaimedAdminGiftIds();
            const existingIds = new Set(this.pendingAdminGifts.map(g => g.id));
            if (this.activeAdminGift && this.activeAdminGift.id) existingIds.add(this.activeAdminGift.id);

            const newlyFound = [];
            for (const [key, val] of Object.entries(data)) {
                if (!val || typeof val !== 'object') continue;
                const id = val.id || key;
                if (val.claimed || claimedSet.has(id) || existingIds.has(id)) continue;
                const gift = { ...val, id };
                this.pendingAdminGifts.push(gift);
                newlyFound.push(gift);
            }

            if (this.pendingAdminGifts.length > 0 && !this.running) {
                const loadEl = document.getElementById('loading-screen');
                const loadingVisible = loadEl && !loadEl.classList.contains('hidden');
                if (!loadingVisible) {
                    this.showNextAdminGiftPopup();
                }
            }
            return newlyFound;
        },

        showNextAdminGiftPopup() {
            this.ensureFeedbackState();
            if (this.activeAdminGift) return;
            const next = this.pendingAdminGifts.shift();
            if (!next) return;
            this.activeAdminGift = next;

            const modal = document.getElementById('admin-gift-popup');
            const msgBox = document.getElementById('admin-gift-popup-message');
            const rewardsBox = document.getElementById('admin-gift-popup-rewards');
            const fromEl = document.getElementById('admin-gift-popup-from');
            const btnEl = document.getElementById('admin-gift-popup-claim-btn');
            if (!modal) return;

            if (fromEl) fromEl.textContent = `Von Admin • ${next.fromName || 'Temu Royale Team'}`;
            if (msgBox) {
                if (next.message) {
                    msgBox.textContent = next.message;
                    msgBox.classList.remove('hidden');
                } else {
                    msgBox.classList.add('hidden');
                }
            }

            const cards = [];
            if (next.gold > 0) {
                cards.push(`<div class="rounded-xl bg-slate-900/90 border border-amber-400/60 p-2 flex flex-col items-center"><span class="text-2xl">🪙</span><span class="font-clash text-sm text-amber-300">+${next.gold.toLocaleString('de-DE')}</span><span class="text-[9px] text-slate-300 font-bold">Gold</span></div>`);
            }
            if (next.gems > 0) {
                cards.push(`<div class="rounded-xl bg-slate-900/90 border border-emerald-400/60 p-2 flex flex-col items-center"><span class="text-2xl">💎</span><span class="font-clash text-sm text-emerald-300">+${next.gems.toLocaleString('de-DE')}</span><span class="text-[9px] text-slate-300 font-bold">Juwelen</span></div>`);
            }
            if (next.trophies > 0) {
                cards.push(`<div class="rounded-xl bg-slate-900/90 border border-yellow-300/60 p-2 flex flex-col items-center"><span class="text-2xl">🏆</span><span class="font-clash text-sm text-yellow-300">+${next.trophies.toLocaleString('de-DE')}</span><span class="text-[9px] text-slate-300 font-bold">Trophäen</span></div>`);
            }
            if (next.jokers > 0) {
                cards.push(`<div class="rounded-xl bg-slate-900/90 border border-fuchsia-400/70 p-2 flex flex-col items-center"><span class="text-2xl">🃏</span><span class="font-clash text-sm text-fuchsia-300">+${next.jokers.toLocaleString('de-DE')}</span><span class="text-[9px] text-slate-300 font-bold">Karten-Joker</span></div>`);
            }
            if (next.cardId && next.cardQty > 0) {
                const c = CARD_DEFS.find(x => x.id === next.cardId);
                if (c) {
                    cards.push(`<div class="rounded-xl bg-slate-900/90 border border-indigo-400/70 p-2 flex flex-col items-center"><span class="text-2xl">${c.icon}</span><span class="font-clash text-sm text-sky-300">+${next.cardQty.toLocaleString('de-DE')}×</span><span class="text-[9px] text-slate-200 font-bold truncate max-w-full">${escapeHtml(c.name)}</span></div>`);
                }
            }
            if (next.chestTier && CHEST_DEFS[next.chestTier]) {
                cards.push(`<div class="rounded-xl bg-slate-900/90 border border-purple-400/70 p-2 flex flex-col items-center">${renderChestSvg(next.chestTier, 'w-9 h-9')}<span class="font-clash text-[10px] text-purple-200 leading-tight mt-0.5">${escapeHtml(CHEST_DEFS[next.chestTier].name)}</span></div>`);
            }

            if (rewardsBox) {
                if (cards.length > 0) {
                    rewardsBox.innerHTML = cards.join('');
                    rewardsBox.classList.remove('hidden');
                } else {
                    rewardsBox.innerHTML = '';
                    rewardsBox.classList.add('hidden');
                }
            }
            if (btnEl) {
                btnEl.textContent = cards.length > 0 ? 'EINSAMMELN 🎁' : 'VERSTANDEN ✓';
            }

            sfx.playTowerDestroy();
            modal.classList.remove('hidden');
        },

        async claimCurrentAdminGift() {
            const gift = this.activeAdminGift;
            const modal = document.getElementById('admin-gift-popup');
            if (modal) modal.classList.add('hidden');
            this.activeAdminGift = null;
            if (!gift) return false;

            const claimedSet = this.loadClaimedAdminGiftIds();
            claimedSet.add(gift.id);
            this.saveClaimedAdminGiftIds(claimedSet);

            if (gift.gold > 0) this.gold = (this.gold || 0) + gift.gold;
            if (gift.gems > 0) this.gems = (this.gems || 0) + gift.gems;
            if (gift.trophies > 0) {
                this.trophies = (this.trophies || 0) + gift.trophies;
                this.bestTrophies = Math.max(this.bestTrophies || 0, this.trophies);
            }
            if (gift.cardId && gift.cardQty > 0 && typeof this.getCardProg === 'function') {
                const prog = this.getCardProg(gift.cardId);
                prog.count = (prog.count || 0) + gift.cardQty;
                if (typeof this.renderLobbyDeckBuilder === 'function') this.renderLobbyDeckBuilder();
            }

            // Mark claimed in Firebase so it never pops up twice
            if (this.cloudUid && gift.targetUid === this.cloudUid) {
                const url = `${FIREBASE_DB_URL}/adminGifts/${encodeURIComponent(this.cloudUid)}/${encodeURIComponent(gift.id)}.json`;
                feedbackFetchJson(url, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ claimed: true, claimedAt: Date.now() })
                });
            }

            this.updateLobbyUI();
            if (typeof window.saveGameData === 'function') window.saveGameData();
            if (typeof this.syncMyProfileToCloud === 'function') this.syncMyProfileToCloud(true);

            sfx.playTowerDestroy();
            if (gift.gold > 0 || gift.gems > 0 || gift.trophies > 0 || gift.jokers > 0 || (gift.cardId && gift.cardQty > 0)) {
                this.showToast('Admin-Geschenk eingesammelt! 🎁👑');
            }

            if (gift.jokers > 0 && typeof this.openJokerPicker === 'function') {
                this.openJokerPicker(gift.jokers);
            }

            if (gift.chestTier && CHEST_DEFS[gift.chestTier]) {
                this.triggerChestModal({
                    name: CHEST_DEFS[gift.chestTier].name,
                    tier: gift.chestTier
                });
            } else if (!gift.jokers && this.pendingAdminGifts.length > 0) {
                setTimeout(() => this.showNextAdminGiftPopup(), 250);
            }
            return true;
        },

        // ==================== ACCOUNT DELETION (SELF & ADMIN, WITH SECOND CONFIRM MODAL) ====================
        requestDeleteMyAccount() {
            const name = this.playerName || '• NEON •';
            const uid = this.cloudUid || 'local_player';
            this.pendingDeleteTarget = { mode: 'self', uid, name };
            this._openDeleteAccountConfirmModal(
                'DEINEN ACCOUNT LÖSCHEN?',
                `Möchtest du deinen Account „${name}“ wirklich endgültig löschen? Alle Karten, Trophäen, Gold, Juwelen, dein Clan und dein Bestenlisten-Eintrag werden überall gelöscht!`
            );
        },

        requestAdminDeleteSelectedAccount(explicitUid = null, explicitName = null) {
            this.ensureFeedbackState();
            if (!this.adminUnlocked) {
                sfx.playError();
                this.showToast('Bitte zuerst mit Admin-Code entsperren! 🔒');
                return false;
            }
            const select = document.getElementById('admin-target-player');
            const targetUid = explicitUid !== null ? String(explicitUid) : (select ? select.value : '__self__');
            const myUid = this.cloudUid || 'local_player';
            const isSelf = targetUid === '__self__' || targetUid === myUid;

            if (isSelf) {
                this.requestDeleteMyAccount();
                return true;
            }

            const found = this.adminPlayersList.find(p => p.uid === targetUid);
            const targetName = explicitName || (found && found.name) || targetUid;
            const trophiesTxt = found ? ` (${found.trophies} 🏆)` : '';
            this.pendingDeleteTarget = { mode: 'other', uid: targetUid, name: targetName };
            this._openDeleteAccountConfirmModal(
                'SPIELER-ACCOUNT LÖSCHEN?',
                `Möchtest du den Account von „${targetName}“${trophiesTxt} wirklich überall löschen? Der Spieler verschwindet sofort aus allen Bestenlisten und sein Cloud-Konto wird endgültig gelöscht!`
            );
            return true;
        },

        _openDeleteAccountConfirmModal(title, bodyText) {
            const modal = document.getElementById('delete-account-confirm-modal');
            const titleEl = document.getElementById('delete-account-confirm-title');
            const bodyEl = document.getElementById('delete-account-confirm-body');
            if (titleEl) titleEl.textContent = title;
            if (bodyEl) bodyEl.textContent = bodyText;
            if (modal) modal.classList.remove('hidden');
            sfx.playError();
        },

        closeDeleteAccountConfirmModal() {
            this.pendingDeleteTarget = null;
            const modal = document.getElementById('delete-account-confirm-modal');
            if (modal) modal.classList.add('hidden');
        },

        async confirmDeleteAccount() {
            const target = this.pendingDeleteTarget;
            this.closeDeleteAccountConfirmModal();
            if (!target) return false;

            if (target.mode === 'self') {
                await this.executeSelfAccountDeletion({ fromAdminRemote: false });
                return true;
            }
            if (target.mode === 'other') {
                await this.executeAdminDeleteOtherAccount(target.uid, target.name);
                return true;
            }
            return false;
        },

        async executeAdminDeleteOtherAccount(targetUid, targetName) {
            if (!targetUid) return false;
            // 1. Delete from Firebase (/players/<uid>, /adminGifts/<uid>, and mark in /deletedAccounts/<uid>)
            if (typeof this.deleteCloudPlayerAccount === 'function') {
                await this.deleteCloudPlayerAccount(targetUid, true);
            }
            // 2. Remove from Admin Players list, Leaderboards, Friends, and Local caches everywhere
            this.adminPlayersList = (this.adminPlayersList || []).filter(p => p && p.uid !== targetUid);
            if (typeof this.removePlayerFromLocalLeaderboards === 'function') {
                this.removePlayerFromLocalLeaderboards(targetUid, targetName);
            }

            // Refresh dropdown & UI
            const select = document.getElementById('admin-target-player');
            if (select) {
                const options = [
                    `<option value="__self__">👤 Ich selbst (${escapeHtml(this.playerName || '• NEON •')})</option>`
                ];
                for (const p of this.adminPlayersList) {
                    options.push(
                        `<option value="${escapeHtml(p.uid)}">🟢 ${escapeHtml(p.name)} (${p.trophies} 🏆 • ${escapeHtml(p.clanName || 'Kein Clan')})</option>`
                    );
                }
                select.innerHTML = options.join('');
            }
            const countBadge = document.getElementById('admin-real-players-count');
            if (countBadge) {
                countBadge.textContent = `${this.adminPlayersList.length + 1} echte Spieler`;
            }

            sfx.playTowerDestroy();
            this.showToast(`Account „${targetName}“ überall & aus allen Bestenlisten gelöscht! 🗑️`);
            return true;
        },

        async executeSelfAccountDeletion({ fromAdminRemote = false } = {}) {
            const oldUid = this.cloudUid;
            const oldName = this.playerName;
            this._accountDeleted = true;

            // 1. Delete from Firebase cloud (/players/<oldUid> & /adminGifts/<oldUid>)
            if (oldUid && typeof this.deleteCloudPlayerAccount === 'function') {
                await this.deleteCloudPlayerAccount(oldUid, false);
            }
            if (typeof this.removePlayerFromLocalLeaderboards === 'function') {
                this.removePlayerFromLocalLeaderboards(oldUid, oldName);
            }

            // 2. Wipe all local persistence layers (localStorage, sessionStorage, window.name, IndexedDB)
            if (typeof window.wipeAllLocalSaveData === 'function') {
                window.wipeAllLocalSaveData();
            }

            // 3. Reset in-memory player state cleanly to a blank slate
            this.playerName = '• NEON •';
            this.hasCompletedNameSetup = false;
            this.gold = 0;
            this.gems = 0;
            this.trophies = 0;
            this.bestTrophies = 0;
            this.totalWins = 0;
            this.kingXp = 0;
            this.passCrowns = 0;
            this.claimedPassTiers = [];
            this.claimedTrophyMilestones = [];
            this.freeChestClaimed = false;
            this.chestSlots = [null, null, null, null];
            this.cardProgress = {};
            this.cardMastery = {};
            this.dailyShopState = null;
            this.eventState = null;
            this.battleLog = [];
            this.clanName = null;
            this.clanDesc = '';
            this.clanMembers = [];
            this.clanFeed = [];
            this.friendsList = [];
            this.adminUnlocked = false;
            this.cloudUid = 'p_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);

            // Close open modals
            ['profile-modal', 'settings-modal', 'feedback-modal', 'leaderboard-modal', 'friends-modal', 'delete-account-confirm-modal'].forEach(id => {
                const el = document.getElementById(id);
                if (el) el.classList.add('hidden');
            });

            this.updateLobbyUI();
            if (typeof this.renderLobbyDeckBuilder === 'function') this.renderLobbyDeckBuilder();
            sfx.playTowerDestroy();
            this.showToast(
                fromAdminRemote
                    ? 'Dein Account wurde vom Admin gelöscht. 🗑️'
                    : 'Dein Account wurde überall endgültig gelöscht! 🗑️'
            );

            // Prompt Welcome Name Setup so they can create a fresh new account if desired
            if (typeof this.maybeShowWelcomeNameModal === 'function') {
                this.maybeShowWelcomeNameModal();
            }
            return true;
        },

        // ==================== ADMIN ACCOUNT RECOVERY CODE GENERATOR ====================
        async fetchAdminPlayerRecoveryCode(explicitUid = null) {
            this.ensureFeedbackState();
            if (!this.adminUnlocked) {
                sfx.playError();
                this.showToast('Bitte zuerst mit Admin-Code entsperren! 🔒');
                return null;
            }

            const select = document.getElementById('admin-target-player');
            const targetUid = explicitUid !== null ? String(explicitUid) : (select ? select.value : '__self__');
            const myUid = this.cloudUid || 'local_player';
            const isSelf = targetUid === '__self__' || targetUid === myUid;

            let saveCode = '';
            let source = 'full_backup';
            let targetName = this.playerName || '• NEON •';

            if (isSelf) {
                saveCode = typeof window.__getSerializedSave === 'function' ? window.__getSerializedSave() : '';
                source = 'full_backup';
            } else {
                // 1. First try full cloud backup (/playerBackups/<uid>.json)
                const backup = await feedbackFetchJson(`${FIREBASE_DB_URL}/playerBackups/${encodeURIComponent(targetUid)}.json`, { method: 'GET' });
                if (backup && typeof backup.saveCode === 'string' && backup.saveCode.length > 20) {
                    saveCode = backup.saveCode;
                    targetName = backup.name || targetUid;
                    source = 'full_backup';
                } else {
                    // 2. Fallback for older accounts: reconstruct a valid Save Code from Firebase /players/<uid>.json
                    const remoteProfile = await feedbackFetchJson(`${FIREBASE_DB_URL}/players/${encodeURIComponent(targetUid)}.json`, { method: 'GET' });
                    const localMatch = (this.adminPlayersList || []).find(p => p && p.uid === targetUid)
                        || (Array.isArray(this.cloudPlayers) ? this.cloudPlayers.find(p => p && p.uid === targetUid) : null);
                    const prof = (remoteProfile && typeof remoteProfile === 'object' && remoteProfile.name)
                        ? remoteProfile
                        : localMatch;

                    if (!prof || !prof.name) {
                        sfx.playError();
                        this.showToast('Kein Cloud-Profil für diesen Spieler gefunden! ❌');
                        return null;
                    }

                    targetName = String(prof.name).slice(0, 24);
                    const trophies = Math.max(0, Number(prof.trophies) || 0);
                    const kingLvl = Math.max(1, Number(prof.kingLevel) || 1);
                    const deckIds = Array.isArray(prof.deckIds) && prof.deckIds.length === 8
                        ? prof.deckIds
                        : ['hogrider', 'valkyrie', 'wizard', 'thelog', 'zap', 'minionhorde', 'knight', 'cannon'];

                    const reconstructed = {
                        playerName: targetName,
                        hasCompletedNameSetup: true,
                        gold: Math.max(1000, trophies * 4),
                        gems: Math.max(100, Math.round(trophies * 0.25)),
                        trophies,
                        kingXp: (kingLvl - 1) * 100,
                        selectedDeckIds: deckIds,
                        clanName: (prof.clanName && prof.clanName !== 'Kein Clan') ? prof.clanName : null,
                        cardProgress: {}
                    };
                    saveCode = btoa(unescape(encodeURIComponent(JSON.stringify(reconstructed))));
                    source = 'cloud_profile';
                }
            }

            if (!saveCode) return null;

            const box = document.getElementById('admin-recovery-code-box');
            const out = document.getElementById('admin-recovery-code-output');
            const status = document.getElementById('admin-recovery-code-status');
            if (out) out.value = saveCode;
            if (status) {
                status.textContent = source === 'full_backup'
                    ? `✅ 100% Voll-Backup für „${targetName}“`
                    : `☁️ Aus Cloud-Profil wiederhergestellt für „${targetName}“`;
            }
            if (box) box.classList.remove('hidden');

            if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                navigator.clipboard.writeText(saveCode).catch(() => {});
            }
            sfx.playTowerDestroy();
            this.showToast(`Speicher-Code für „${targetName}“ erstellt & kopiert! 🔑📋`);
            return { saveCode, source, targetName };
        },

        copyAdminRecoveryCode() {
            const out = document.getElementById('admin-recovery-code-output');
            if (!out || !out.value) return false;
            out.select();
            if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
                navigator.clipboard.writeText(out.value).catch(() => {});
            }
            this.showToast('Recovery-Code kopiert! 📋');
            return true;
        }
    });
}
