import { sfx } from './audio.js';

export const EMOTE_DEFS = [
    {
        id: 'king_laugh',
        label: 'Heheheha!',
        icon: '😂',
        badge: '👑',
        bg: 'from-amber-400 via-yellow-500 to-orange-500',
        border: 'border-yellow-200',
        animClass: 'emote-anim-laugh',
        fxIcon: '😆',
        caption: 'HEHEHEHA!'
    },
    {
        id: 'king_cry',
        label: 'Weinen',
        icon: '😭',
        badge: '👑',
        bg: 'from-sky-400 via-blue-500 to-indigo-600',
        border: 'border-sky-200',
        animClass: 'emote-anim-cry',
        fxIcon: '💧',
        caption: 'Buhuhu...'
    },
    {
        id: 'king_thumbs',
        label: 'Top!',
        icon: '👍',
        badge: '👑',
        bg: 'from-emerald-400 via-green-500 to-teal-600',
        border: 'border-emerald-200',
        animClass: 'emote-anim-thumbs',
        fxIcon: '✨',
        caption: 'Stark!'
    },
    {
        id: 'king_angry',
        label: 'Wütend',
        icon: '😡',
        badge: '👑',
        bg: 'from-rose-500 via-red-600 to-red-800',
        border: 'border-rose-300',
        animClass: 'emote-anim-angry',
        fxIcon: '💢',
        caption: 'GRRR!'
    },
    {
        id: 'princess_yawn',
        label: 'Gähnen',
        icon: '🥱',
        badge: '👸',
        bg: 'from-pink-400 via-fuchsia-500 to-purple-600',
        border: 'border-pink-200',
        animClass: 'emote-anim-yawn',
        fxIcon: '💤',
        caption: 'Gääähn...'
    },
    {
        id: 'goblin_eyeroll',
        label: 'Augenrollen',
        icon: '🙄',
        badge: '👺',
        bg: 'from-lime-400 via-green-600 to-emerald-800',
        border: 'border-lime-200',
        animClass: 'emote-anim-eyeroll',
        fxIcon: '⚡',
        caption: 'Echt jetzt?'
    },
    {
        id: 'hog_scream',
        label: 'Hog-Schrei',
        icon: '🐗',
        badge: '🔥',
        bg: 'from-orange-400 via-amber-600 to-red-700',
        border: 'border-orange-200',
        animClass: 'emote-anim-hog',
        fxIcon: '💥',
        caption: 'HOOG RIDAAA!'
    },
    {
        id: 'crown_gg',
        label: 'Gutes Spiel',
        icon: '🤝',
        badge: '✨',
        bg: 'from-violet-400 via-indigo-500 to-blue-700',
        border: 'border-violet-200',
        animClass: 'emote-anim-gg',
        fxIcon: '👑',
        caption: 'Gutes Spiel!'
    }
];

export const EMOTE_QUICK_TEXTS = [
    'Viel Glück!',
    'Gutes Spiel!',
    'Wow!',
    'Hoppla!'
];

function getAudioContextSafe() {
    if (!sfx || !sfx.enabled) return null;
    try {
        sfx.unlockAudioSync();
        const raw = typeof sfx._getRawCtx === 'function'
            ? sfx._getRawCtx()
            : (window.Tone && Tone.context && Tone.context.rawContext ? Tone.context.rawContext : null);
        if (raw && raw.state === 'suspended' && typeof raw.resume === 'function') {
            raw.resume().catch(() => {});
        }
        return raw || null;
    } catch (e) {
        return null;
    }
}

export function playEmoteSound(emoteId, isText = false) {
    const ctx = getAudioContextSafe();
    if (!ctx) return false;

    const now = ctx.currentTime + 0.01;
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.32, now);
    master.connect(ctx.destination);

    const toneNote = (type, fStart, fEnd, startOffset, dur, vol = 0.45, filterFreq = 0) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(fStart, now + startOffset);
        if (fEnd && fEnd !== fStart) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(40, fEnd), now + startOffset + dur);
        }
        gain.gain.setValueAtTime(0.0001, now + startOffset);
        gain.gain.linearRampToValueAtTime(vol, now + startOffset + Math.min(0.025, dur * 0.25));
        gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + dur);

        if (filterFreq > 0) {
            const flt = ctx.createBiquadFilter();
            flt.type = 'bandpass';
            flt.frequency.setValueAtTime(filterFreq, now + startOffset);
            flt.Q.setValueAtTime(3.2, now + startOffset);
            osc.connect(flt);
            flt.connect(gain);
        } else {
            osc.connect(gain);
        }
        gain.connect(master);
        osc.start(now + startOffset);
        osc.stop(now + startOffset + dur + 0.02);
    };

    const noiseBurst = (startOffset, dur, vol = 0.28, highpass = 1200) => {
        const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.6));
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const flt = ctx.createBiquadFilter();
        flt.type = 'highpass';
        flt.frequency.setValueAtTime(highpass, now + startOffset);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(vol, now + startOffset);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + startOffset + dur);
        src.connect(flt);
        flt.connect(gain);
        gain.connect(master);
        src.start(now + startOffset);
        src.stop(now + startOffset + dur + 0.02);
    };

    if (isText) {
        // Crisp speech-bubble pop
        toneNote('sine', 420, 760, 0, 0.08, 0.4);
        toneNote('triangle', 680, 920, 0.04, 0.09, 0.28);
        return true;
    }

    switch (emoteId) {
        case 'king_laugh':
            // Iconic 4-syllable "He-he-he-HA!" bouncy brassy laugh
            toneNote('sawtooth', 330, 305, 0.00, 0.10, 0.42, 950);
            toneNote('sawtooth', 310, 285, 0.12, 0.10, 0.44, 900);
            toneNote('sawtooth', 290, 260, 0.24, 0.10, 0.46, 850);
            toneNote('sawtooth', 250, 195, 0.37, 0.24, 0.55, 760);
            toneNote('triangle', 165, 130, 0.37, 0.24, 0.35);
            break;

        case 'king_cry':
            // Descending whimpering "Boo-hoo-hoo" sobs
            toneNote('triangle', 540, 390, 0.00, 0.18, 0.42);
            toneNote('sine', 460, 310, 0.20, 0.20, 0.42);
            toneNote('triangle', 380, 220, 0.42, 0.28, 0.45);
            break;

        case 'king_thumbs':
            // Cheerful major fanfare pop + sparkly chime
            toneNote('triangle', 523.25, 523.25, 0.00, 0.12, 0.42);
            toneNote('triangle', 659.25, 659.25, 0.08, 0.14, 0.44);
            toneNote('sine', 783.99, 1046.5, 0.16, 0.26, 0.48);
            break;

        case 'king_angry':
            // Low furious growl + sizzling steam hiss
            toneNote('sawtooth', 145, 92, 0.00, 0.32, 0.52, 420);
            toneNote('square', 110, 78, 0.04, 0.28, 0.30, 340);
            noiseBurst(0.14, 0.28, 0.42, 1800);
            break;

        case 'princess_yawn':
            // Smooth dreamy descending yawn sigh
            toneNote('sine', 660, 480, 0.00, 0.22, 0.36);
            toneNote('sine', 480, 250, 0.20, 0.42, 0.38);
            toneNote('triangle', 330, 190, 0.24, 0.34, 0.18);
            break;

        case 'goblin_eyeroll':
            // Sassy rubbery upward-downward synth quirk
            toneNote('sawtooth', 260, 560, 0.00, 0.13, 0.36, 1100);
            toneNote('triangle', 540, 210, 0.14, 0.20, 0.42);
            break;

        case 'hog_scream':
            // Energetic rising Hog Rider battle yell
            toneNote('sawtooth', 250, 690, 0.00, 0.24, 0.44, 1200);
            toneNote('sawtooth', 690, 540, 0.24, 0.26, 0.48, 1350);
            toneNote('triangle', 340, 260, 0.24, 0.24, 0.30);
            break;

        case 'crown_gg':
            // Sparkly golden royal harp arpeggio
            toneNote('sine', 523.25, 523.25, 0.00, 0.20, 0.35);
            toneNote('sine', 659.25, 659.25, 0.07, 0.22, 0.36);
            toneNote('sine', 783.99, 783.99, 0.14, 0.24, 0.38);
            toneNote('triangle', 1046.5, 1046.5, 0.21, 0.32, 0.40);
            break;

        default:
            toneNote('sine', 480, 720, 0, 0.12, 0.35);
            break;
    }
    return true;
}

function escapeHtml(str) {
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

export function attachEmoteMethods(ClashGame) {
    Object.assign(ClashGame.prototype, {
        getEmoteDefs() {
            return EMOTE_DEFS;
        },

        renderEmotePicker() {
            const grid = document.getElementById('emote-picker-grid');
            const texts = document.getElementById('emote-picker-texts');
            const muteBtn = document.getElementById('emote-mute-btn');
            if (grid) {
                grid.innerHTML = EMOTE_DEFS.map(em => `
                    <button onclick="game.sendPlayerEmote('${em.id}')" title="${escapeHtml(em.label)}" class="h-12 rounded-xl bg-gradient-to-br ${em.bg} border-2 ${em.border} shadow-md flex flex-col items-center justify-center relative cursor-pointer active:scale-90 hover:brightness-110 transition">
                        <span class="text-2xl leading-none drop-shadow">${em.icon}</span>
                        <span class="absolute -top-1.5 -right-1.5 text-xs drop-shadow">${em.badge}</span>
                    </button>
                `).join('');
            }
            if (texts) {
                texts.innerHTML = EMOTE_QUICK_TEXTS.map(txt => `
                    <button onclick="game.sendPlayerQuickText('${escapeHtml(txt)}')" class="py-1 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/20 text-[10px] font-clash text-white cursor-pointer active:scale-95 transition truncate">
                        ${escapeHtml(txt)}
                    </button>
                `).join('');
            }
            if (muteBtn) {
                muteBtn.textContent = this.emotesMuted ? '🔇 Gegner stumm' : '🔊 Gegner aktiv';
                muteBtn.className = this.emotesMuted
                    ? 'px-2 py-1 rounded-lg bg-rose-600/90 border border-rose-300 font-clash text-[10px] text-white cursor-pointer'
                    : 'px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/20 font-clash text-[10px] text-slate-200 cursor-pointer';
            }
        },

        toggleEmotePicker(forceOpen = null) {
            const picker = document.getElementById('emote-picker');
            if (!picker) return;
            const shouldOpen = forceOpen === null ? picker.classList.contains('hidden') : Boolean(forceOpen);
            if (shouldOpen) {
                this.renderEmotePicker();
                picker.classList.remove('hidden');
            } else {
                picker.classList.add('hidden');
            }
        },

        toggleEmotesMute() {
            this.emotesMuted = !this.emotesMuted;
            this.renderEmotePicker();
            if (this.emotesMuted) {
                const enemyBubble = document.getElementById('emote-bubble-enemy');
                if (enemyBubble) enemyBubble.classList.add('hidden');
            }
            return this.emotesMuted;
        },

        showEmoteBubble(side, { emoteId = null, text = null } = {}) {
            const isEnemy = side === 'enemy';
            if (isEnemy && this.emotesMuted) return false;

            const el = document.getElementById(isEnemy ? 'emote-bubble-enemy' : 'emote-bubble-player');
            if (!el) return false;

            const timerKey = isEnemy ? '_enemyEmoteTimer' : '_playerEmoteTimer';
            if (this[timerKey]) {
                clearTimeout(this[timerKey]);
                this[timerKey] = null;
            }

            if (emoteId) {
                const em = EMOTE_DEFS.find(e => e.id === emoteId) || EMOTE_DEFS[0];
                el.innerHTML = `
                    <div class="emote-bubble-pop relative rounded-2xl bg-white border-3 border-slate-900 px-3 py-2 shadow-2xl flex items-center gap-2">
                        <div class="w-12 h-12 rounded-xl bg-gradient-to-br ${em.bg} border-2 ${em.border} flex items-center justify-center relative shadow-inner">
                            <span class="text-3xl leading-none ${em.animClass}">${em.icon}</span>
                            <span class="absolute -top-2 -right-2 text-sm emote-fx-float">${em.badge}</span>
                            <span class="absolute -bottom-1.5 -left-1.5 text-xs emote-fx-float">${em.fxIcon}</span>
                        </div>
                        <div class="pr-1 text-left">
                            <div class="font-clash text-xs text-slate-900 leading-tight" style="text-shadow:none;">${escapeHtml(em.caption)}</div>
                            <div class="text-[9px] font-black text-slate-500 uppercase">${isEnemy ? escapeHtml(this.enemyDisplayName || 'Gegner') : escapeHtml(this.playerName || 'Du')}</div>
                        </div>
                    </div>
                `;
                playEmoteSound(em.id, false);
            } else if (text) {
                el.innerHTML = `
                    <div class="emote-bubble-pop rounded-2xl bg-white border-3 border-slate-900 px-3.5 py-2 shadow-2xl">
                        <div class="font-clash text-sm text-slate-900 leading-none" style="text-shadow:none;">${escapeHtml(text)}</div>
                    </div>
                `;
                playEmoteSound(null, true);
            } else {
                return false;
            }

            el.classList.remove('hidden');
            this[timerKey] = setTimeout(() => {
                el.classList.add('hidden');
                this[timerKey] = null;
            }, 2600);
            return true;
        },

        sendPlayerEmote(emoteId) {
            const now = Date.now();
            if (this._lastPlayerEmoteAt && now - this._lastPlayerEmoteAt < 700) {
                return false;
            }
            this._lastPlayerEmoteAt = now;
            this.toggleEmotePicker(false);
            const shown = this.showEmoteBubble('player', { emoteId });

            if (this.matchMode === 'online_mp' && typeof this.mpState.onSendEmote === 'function') {
                this.mpState.onSendEmote(emoteId, null);
            } else if (this.running) {
                this.triggerBotEmote('reply', emoteId);
            }
            return shown;
        },

        sendPlayerQuickText(text) {
            const now = Date.now();
            if (this._lastPlayerEmoteAt && now - this._lastPlayerEmoteAt < 700) {
                return false;
            }
            this._lastPlayerEmoteAt = now;
            this.toggleEmotePicker(false);
            const shown = this.showEmoteBubble('player', { text });

            if (this.matchMode === 'online_mp' && typeof this.mpState.onSendEmote === 'function') {
                this.mpState.onSendEmote(null, text);
            } else if (this.running) {
                this.triggerBotEmote('reply_text', text);
            }
            return shown;
        },

        receiveRemoteEmote(emoteId, text) {
            if (emoteId) {
                return this.showEmoteBubble('enemy', { emoteId });
            }
            if (text) {
                return this.showEmoteBubble('enemy', { text });
            }
            return false;
        },

        triggerBotEmote(eventType, playerRef = null) {
            if (this.matchMode === 'online_mp' || this.emotesMuted) return;
            const now = Date.now();
            if (eventType !== 'match_start' && this._lastBotEmoteAt && now - this._lastBotEmoteAt < 4500) {
                return;
            }

            let delayMs = 700 + Math.floor(Math.random() * 650);
            let payload = null;

            if (eventType === 'match_start') {
                delayMs = 1100;
                payload = Math.random() < 0.65 ? { text: 'Viel Glück!' } : { emoteId: 'king_thumbs' };
            } else if (eventType === 'bot_took_tower') {
                const pool = ['king_laugh', 'hog_scream', 'king_thumbs'];
                payload = { emoteId: pool[Math.floor(Math.random() * pool.length)] };
            } else if (eventType === 'player_took_tower') {
                const pool = ['king_angry', 'king_cry', 'goblin_eyeroll'];
                payload = { emoteId: pool[Math.floor(Math.random() * pool.length)] };
            } else if (eventType === 'reply') {
                if (Math.random() > 0.65) return;
                const counterMap = {
                    king_laugh: 'king_angry',
                    king_cry: 'king_thumbs',
                    king_angry: 'princess_yawn',
                    king_thumbs: 'crown_gg',
                    princess_yawn: 'goblin_eyeroll',
                    goblin_eyeroll: 'king_laugh',
                    hog_scream: 'hog_scream',
                    crown_gg: 'crown_gg'
                };
                payload = { emoteId: counterMap[playerRef] || 'king_thumbs' };
            } else if (eventType === 'reply_text') {
                if (Math.random() > 0.7) return;
                if (playerRef === 'Viel Glück!') payload = { text: 'Viel Glück!' };
                else if (playerRef === 'Gutes Spiel!') payload = { text: 'Gutes Spiel!' };
                else payload = { emoteId: 'king_thumbs' };
            } else if (eventType === 'end_win') {
                payload = { text: 'Gutes Spiel!' };
                delayMs = 450;
            } else if (eventType === 'end_loss') {
                payload = { emoteId: 'king_laugh' };
                delayMs = 450;
            }

            if (!payload) return;
            this._lastBotEmoteAt = now;
            setTimeout(() => {
                if (this.matchMode === 'online_mp') return;
                this.showEmoteBubble('enemy', payload);
            }, delayMs);
        },

        clearEmoteBubbles() {
            const p = document.getElementById('emote-bubble-player');
            const e = document.getElementById('emote-bubble-enemy');
            const picker = document.getElementById('emote-picker');
            if (p) p.classList.add('hidden');
            if (e) e.classList.add('hidden');
            if (picker) picker.classList.add('hidden');
            if (this._playerEmoteTimer) clearTimeout(this._playerEmoteTimer);
            if (this._enemyEmoteTimer) clearTimeout(this._enemyEmoteTimer);
            this._playerEmoteTimer = null;
            this._enemyEmoteTimer = null;
        }
    });
}
