import { sfx } from './audio.js';
import { APP_VERSION } from './version.js';
import { FIREBASE_DB_URL } from './cloud-sync.js';

const FEEDBACK_LOCAL_KEY = 'crown_arena_feedback_local_v1';
const ADMIN_CODE_HASH = '891f5cac';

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
            if (typeof this.adminUnlocked !== 'boolean') this.adminUnlocked = false;
            if (!Array.isArray(this.adminFeedbackItems)) this.adminFeedbackItems = [];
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
                this.refreshAdminFeedbackInbox();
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
            sfx.playTowerDestroy();
            this.showToast('Admin-Postfach entsperrt! 🔓👑');
            await this.refreshAdminFeedbackInbox();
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
        }
    });
}
