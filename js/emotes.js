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

let _fallbackEmoteCtx = null;

function getAudioContextSafe() {
    if (!sfx || !sfx.enabled) return null;
    try {
        sfx.unlockAudioSync();
        let raw = (window.Tone && Tone.context && Tone.context.rawContext) ? Tone.context.rawContext : null;
        if (!raw) {
            const Ctx = window.AudioContext || window.webkitAudioContext;
            if (Ctx) {
                if (!_fallbackEmoteCtx) _fallbackEmoteCtx = new Ctx();
                raw = _fallbackEmoteCtx;
            }
        }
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

    const now = ctx.currentTime + 0.008;

    // Loud, clear master bus with gentle limiter so emotes cut cleanly over battle SFX without clipping
    const master = ctx.createGain();
    const volScale = typeof sfx.sfxVolume === 'number' ? Math.max(0, Math.min(1, sfx.sfxVolume)) : 1.0;
    master.gain.setValueAtTime(0.92 * volScale, now);

    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.setValueAtTime(-4, now);
    limiter.knee.setValueAtTime(6, now);
    limiter.ratio.setValueAtTime(10, now);
    limiter.attack.setValueAtTime(0.003, now);
    limiter.release.setValueAtTime(0.12, now);

    master.connect(limiter);
    limiter.connect(ctx.destination);

    // Clear harmonic tone helper (blends dry body + optional bright resonant formant so it's never muffled)
    const toneNote = (type, fStart, fEnd, startOffset, dur, vol = 0.72, formantFreq = 0, vibratoHz = 0) => {
        const t0 = now + startOffset;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(Math.max(40, fStart), t0);
        if (fEnd && fEnd !== fStart) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(40, fEnd), t0 + dur);
        }

        if (vibratoHz > 0) {
            const lfo = ctx.createOscillator();
            const lfoGain = ctx.createGain();
            lfo.frequency.setValueAtTime(vibratoHz, t0);
            lfoGain.gain.setValueAtTime(Math.max(8, fStart * 0.04), t0);
            lfo.connect(lfoGain);
            lfoGain.connect(osc.frequency);
            lfo.start(t0);
            lfo.stop(t0 + dur + 0.03);
        }

        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.018, dur * 0.2));
        gain.gain.setValueAtTime(vol * 0.92, t0 + dur * 0.65);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

        if (formantFreq > 0) {
            // Peaking boost (not narrow bandpass!) so full volume & warmth remain crystal clear
            const peak = ctx.createBiquadFilter();
            peak.type = 'peaking';
            peak.frequency.setValueAtTime(formantFreq, t0);
            peak.Q.setValueAtTime(1.8, t0);
            peak.gain.setValueAtTime(10, t0);

            const lp = ctx.createBiquadFilter();
            lp.type = 'lowpass';
            lp.frequency.setValueAtTime(Math.min(4800, formantFreq * 3.0), t0);

            osc.connect(peak);
            peak.connect(lp);
            lp.connect(gain);
        } else {
            osc.connect(gain);
        }
        gain.connect(master);
        osc.start(t0);
        osc.stop(t0 + dur + 0.03);
    };

    const noiseBurst = (startOffset, dur, vol = 0.65, filterType = 'bandpass', freq = 2200) => {
        const t0 = now + startOffset;
        const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
        const buf = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.72));
        }
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const flt = ctx.createBiquadFilter();
        flt.type = filterType;
        flt.frequency.setValueAtTime(freq, t0);
        flt.Q.setValueAtTime(1.2, t0);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(vol, t0);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        src.connect(flt);
        flt.connect(gain);
        gain.connect(master);
        src.start(t0);
        src.stop(t0 + dur + 0.03);
    };

    if (isText) {
        // Snappy, loud Clash Royale speech-bubble double pop
        toneNote('triangle', 520, 980, 0.00, 0.09, 0.75);
        toneNote('sine', 780, 1280, 0.05, 0.11, 0.68);
        return true;
    }

    switch (emoteId) {
        case 'king_laugh':
            // Iconic loud 4-syllable "HE-HE-HE-HAAA!" royal laugh
            toneNote('sawtooth', 350, 315, 0.00, 0.11, 0.72, 1150);
            toneNote('triangle', 175, 160, 0.00, 0.11, 0.55);
            toneNote('sawtooth', 330, 295, 0.13, 0.11, 0.74, 1100);
            toneNote('triangle', 165, 150, 0.13, 0.11, 0.55);
            toneNote('sawtooth', 310, 275, 0.26, 0.11, 0.76, 1050);
            toneNote('triangle', 155, 140, 0.26, 0.11, 0.55);
            toneNote('sawtooth', 280, 200, 0.40, 0.30, 0.85, 920, 7);
            toneNote('triangle', 140, 105, 0.40, 0.30, 0.65);
            break;

        case 'king_cry':
            // Loud, expressive weeping "Buh-huu-huuu!" descending vibrato sobs
            toneNote('triangle', 620, 440, 0.00, 0.20, 0.78, 1200, 8);
            toneNote('sine', 620, 440, 0.00, 0.20, 0.45);
            toneNote('triangle', 520, 340, 0.22, 0.22, 0.80, 1050, 9);
            toneNote('triangle', 420, 225, 0.46, 0.34, 0.85, 900, 10);
            toneNote('sine', 210, 130, 0.46, 0.34, 0.48);
            break;

        case 'king_thumbs':
            // Big bright royal fanfare pop + chime
            toneNote('triangle', 523.25, 523.25, 0.00, 0.14, 0.72);
            toneNote('sawtooth', 523.25, 523.25, 0.00, 0.14, 0.32, 1600);
            toneNote('triangle', 659.25, 659.25, 0.09, 0.15, 0.75);
            toneNote('triangle', 783.99, 783.99, 0.18, 0.16, 0.78);
            toneNote('sine', 1046.5, 1046.5, 0.26, 0.34, 0.82);
            toneNote('triangle', 523.25, 523.25, 0.26, 0.32, 0.45);
            break;

        case 'king_angry':
            // Heavy furious growl + loud pressurized steam-kettle hiss
            toneNote('sawtooth', 165, 95, 0.00, 0.36, 0.88, 520, 18);
            toneNote('square', 120, 74, 0.03, 0.34, 0.58, 380);
            toneNote('sawtooth', 240, 140, 0.06, 0.24, 0.48, 880);
            noiseBurst(0.14, 0.36, 0.78, 'highpass', 1600);
            break;

        case 'princess_yawn':
            // Clear melodic rising-then-falling yawn sigh + soft breath
            toneNote('sine', 520, 720, 0.00, 0.18, 0.72);
            toneNote('triangle', 720, 260, 0.17, 0.48, 0.78, 1100, 5);
            toneNote('sine', 360, 180, 0.20, 0.44, 0.48);
            noiseBurst(0.12, 0.34, 0.32, 'bandpass', 1900);
            break;

        case 'goblin_eyeroll':
            // Super clear cartoonish rubbery "boing-meeeh!"
            toneNote('sawtooth', 280, 680, 0.00, 0.14, 0.72, 1400);
            toneNote('triangle', 680, 210, 0.15, 0.26, 0.82, 980);
            toneNote('sine', 340, 160, 0.15, 0.24, 0.48);
            break;

        case 'hog_scream':
            // Loud iconic rising Hog Rider war-yell + punchy thump
            toneNote('sine', 150, 55, 0.00, 0.12, 0.85);
            toneNote('sawtooth', 290, 820, 0.02, 0.26, 0.82, 1450);
            toneNote('sawtooth', 820, 620, 0.28, 0.30, 0.86, 1550, 9);
            toneNote('triangle', 410, 310, 0.28, 0.28, 0.58);
            break;

        case 'crown_gg':
            // Loud shimmering 5-note golden royal harp arpeggio
            toneNote('triangle', 523.25, 523.25, 0.00, 0.24, 0.70);
            toneNote('triangle', 659.25, 659.25, 0.07, 0.24, 0.72);
            toneNote('triangle', 783.99, 783.99, 0.14, 0.26, 0.75);
            toneNote('sine', 987.77, 987.77, 0.21, 0.28, 0.76);
            toneNote('sine', 1046.5, 1046.5, 0.28, 0.40, 0.85);
            break;

        default:
            toneNote('triangle', 520, 880, 0, 0.14, 0.72);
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
