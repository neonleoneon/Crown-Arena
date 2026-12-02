import { playCardSpawnAudio, getCardAttackSoundStyle } from './card-audio.js';

// Safe polyfill for CanvasRenderingContext2D.roundRect on older mobile browsers
if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
    CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
        const rad = typeof r === 'number' ? Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2) : 0;
        this.beginPath();
        this.moveTo(x + rad, y);
        this.arcTo(x + w, y, x + w, y + h, rad);
        this.arcTo(x + w, y + h, x, y + h, rad);
        this.arcTo(x, y + h, x, y, rad);
        this.arcTo(x, y, x + w, y, rad);
        this.closePath();
        return this;
    };
}


// --- WEB AUDIO SOUND, CARD VOICE & MUSIC ENGINE (Tone.js + Native Formant Synth + SpeechSynthesis) ---
export class SoundFX {
    constructor() {
        this.enabled = true;
        this.musicEnabled = true;
        this.voiceLinesEnabled = true;
        this.synthsReady = false;
        this.initialized = false;
        this.musicPlaying = false;
        this.musicInterval = null;
        this.stepIdx = 0;
        this.loadingFanfarePlaying = false;
        this.loadingJinglePlayed = false;
        this.loadingFanfareTimers = [];
        this.currentTrack = null; // 'loading_jingle' | 'lobby_theme' | null
        this._cooldowns = new Map();
        this._lastVoiceMs = 0;
        this._cachedDeVoice = null;
        this._iosBufferUnlocked = false;
    }

    isAudioUnlocked() {
        try {
            if (typeof Tone === 'undefined' || !Tone.context) return false;
            return Tone.context.state === 'running';
        } catch (e) {
            return false;
        }
    }

    // Must be called synchronously inside user gesture handlers (pointerdown/touchstart/touchend/click) for iOS Safari!
    unlockAudioSync() {
        if (typeof Tone === 'undefined') return;
        try {
            const p = Tone.start();
            if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch (e) {}
        try {
            const raw = Tone.context && Tone.context.rawContext;
            if (raw) {
                if (raw.state === 'suspended' && typeof raw.resume === 'function') {
                    const rp = raw.resume();
                    if (rp && typeof rp.catch === 'function') rp.catch(() => {});
                }
                if (!this._iosBufferUnlocked && typeof raw.createBuffer === 'function') {
                    const silentBuf = raw.createBuffer(1, 1, 22050);
                    const src = raw.createBufferSource();
                    src.buffer = silentBuf;
                    src.connect(raw.destination);
                    src.start(0);
                    this._iosBufferUnlocked = true;
                }
            }
        } catch (e) {}
    }

    _buildSynths() {
        if (this.synthsReady || typeof Tone === 'undefined') return;

        this.masterLimiter = new Tone.Limiter(-2).toDestination();

        this.synth = new Tone.PolySynth(Tone.Synth, {
            maxPolyphony: 16,
            oscillator: { type: 'triangle' },
            envelope: { attack: 0.008, decay: 0.14, sustain: 0.05, release: 0.18 }
        }).connect(this.masterLimiter);
        this.synth.volume.value = -9;

        this.brassFilter = new Tone.Filter(1950, 'lowpass').connect(this.masterLimiter);

        this.fanfareBrass = new Tone.PolySynth(Tone.Synth, {
            maxPolyphony: 12,
            oscillator: { type: 'sawtooth' },
            envelope: { attack: 0.025, decay: 0.18, sustain: 0.55, release: 0.42 }
        }).connect(this.brassFilter);
        this.fanfareBrass.volume.value = -10;

        // Main Menu Song dedicated instruments (distinct medieval royal lute + warm pad!)
        this.luteFilter = new Tone.Filter(2600, 'lowpass').connect(this.masterLimiter);
        this.menuLute = new Tone.PolySynth(Tone.Synth, {
            maxPolyphony: 8,
            oscillator: { type: 'triangle' },
            envelope: { attack: 0.005, decay: 0.24, sustain: 0.08, release: 0.35 }
        }).connect(this.luteFilter);
        this.menuLute.volume.value = -10;

        this.padFilter = new Tone.Filter(1200, 'lowpass').connect(this.masterLimiter);
        this.menuPad = new Tone.PolySynth(Tone.Synth, {
            maxPolyphony: 10,
            oscillator: { type: 'sine' },
            envelope: { attack: 0.1, decay: 0.3, sustain: 0.45, release: 0.65 }
        }).connect(this.padFilter);
        this.menuPad.volume.value = -16;

        this.musicBass = new Tone.Synth({
            oscillator: { type: 'triangle' },
            envelope: { attack: 0.02, decay: 0.22, sustain: 0.35, release: 0.4 }
        }).connect(this.masterLimiter);
        this.musicBass.volume.value = -13;

        this.timpani = new Tone.MembraneSynth({
            pitchDecay: 0.055,
            octaves: 3.2,
            oscillator: { type: 'sine' },
            envelope: { attack: 0.004, decay: 0.38, sustain: 0.03, release: 0.42 }
        }).connect(this.masterLimiter);
        this.timpani.volume.value = -7;

        this.snareFilter = new Tone.Filter(1750, 'bandpass').connect(this.masterLimiter);
        this.snare = new Tone.NoiseSynth({
            noise: { type: 'white' },
            envelope: { attack: 0.002, decay: 0.085, sustain: 0, release: 0.05 }
        }).connect(this.snareFilter);
        this.snare.volume.value = -16;

        this.chime = new Tone.PolySynth(Tone.Synth, {
            maxPolyphony: 12,
            oscillator: { type: 'sine' },
            envelope: { attack: 0.004, decay: 0.28, sustain: 0.02, release: 0.4 }
        }).connect(this.masterLimiter);
        this.chime.volume.value = -11;

        this.metalSynth = new Tone.PolySynth(Tone.FMSynth, {
            maxPolyphony: 8,
            harmonicity: 3.4,
            modulationIndex: 11,
            oscillator: { type: 'triangle' },
            modulation: { type: 'square' },
            envelope: { attack: 0.003, decay: 0.18, sustain: 0.02, release: 0.22 },
            modulationEnvelope: { attack: 0.002, decay: 0.12, sustain: 0, release: 0.1 }
        }).connect(this.masterLimiter);
        this.metalSynth.volume.value = -12;

        this.zapSynth = new Tone.PolySynth(Tone.FMSynth, {
            maxPolyphony: 8,
            harmonicity: 5.5,
            modulationIndex: 18,
            oscillator: { type: 'sawtooth' },
            modulation: { type: 'square' },
            envelope: { attack: 0.002, decay: 0.11, sustain: 0.01, release: 0.1 },
            modulationEnvelope: { attack: 0.001, decay: 0.08, sustain: 0, release: 0.06 }
        }).connect(this.masterLimiter);
        this.zapSynth.volume.value = -12;

        this.noise = new Tone.NoiseSynth({
            noise: { type: 'brown' },
            envelope: { attack: 0.008, decay: 0.26, sustain: 0, release: 0.2 }
        }).connect(this.masterLimiter);
        this.noise.volume.value = -10;

        this.whooshFilter = new Tone.Filter(1800, 'bandpass').connect(this.masterLimiter);
        this.whooshNoise = new Tone.NoiseSynth({
            noise: { type: 'white' },
            envelope: { attack: 0.015, decay: 0.18, sustain: 0.02, release: 0.14 }
        }).connect(this.whooshFilter);
        this.whooshNoise.volume.value = -12;

        this.synthsReady = true;
    }

    async init() {
        if (typeof Tone === 'undefined') return false;
        try {
            this.unlockAudioSync();
            this._buildSynths();
            if (!this.isAudioUnlocked()) {
                await Promise.race([
                    Tone.start(),
                    new Promise((resolve) => setTimeout(resolve, 180))
                ]);
            }
            this.initialized = this.synthsReady && this.isAudioUnlocked();
            return this.initialized;
        } catch (e) {
            console.warn('Audio init skipped:', e);
            return false;
        }
    }

    _canPlay(key, minGapMs = 55) {
        const now = performance.now();
        const prev = this._cooldowns.get(key) || 0;
        if (now - prev < minGapMs) return false;
        this._cooldowns.set(key, now);
        return true;
    }

    _ensureReady() {
        if (!this.enabled) return false;
        if (!this.initialized && this.synthsReady && this.isAudioUnlocked()) {
            this.initialized = true;
        }
        return this.initialized;
    }

    // --- LOW-LEVEL INSTRUMENT HELPERS (used by card-audio.js & battle SFX) ---
    playSynth(note, dur = '16n', vol = -9) {
        if (!this._ensureReady()) return;
        try {
            this.synth.volume.value = vol;
            this.synth.triggerAttackRelease(note, dur);
        } catch (e) {}
    }

    playBrass(note, dur = '8n', vol = -11) {
        if (!this._ensureReady()) return;
        try {
            this.fanfareBrass.volume.value = vol;
            this.fanfareBrass.triggerAttackRelease(note, dur);
        } catch (e) {}
    }

    playTimpani(note = 'C2', dur = '8n', vol = -7) {
        if (!this._ensureReady()) return;
        try {
            this.timpani.volume.value = vol;
            this.timpani.triggerAttackRelease(note, dur);
        } catch (e) {}
    }

    playSnare(dur = '32n', vol = -16) {
        if (!this._ensureReady()) return;
        try {
            this.snare.volume.value = vol;
            this.snare.triggerAttackRelease(dur);
        } catch (e) {}
    }

    playChime(note, dur = '8n', vol = -12) {
        if (!this._ensureReady()) return;
        try {
            this.chime.volume.value = vol;
            this.chime.triggerAttackRelease(note, dur);
        } catch (e) {}
    }

    playMetal(note = 'E4', dur = '16n', vol = -12) {
        if (!this._ensureReady()) return;
        try {
            this.metalSynth.volume.value = vol;
            this.metalSynth.triggerAttackRelease(note, dur);
        } catch (e) {}
    }

    playZapTone(note = ['E5', 'B5'], dur = '32n', vol = -11) {
        if (!this._ensureReady()) return;
        try {
            this.zapSynth.volume.value = vol;
            this.zapSynth.triggerAttackRelease(note, dur);
        } catch (e) {}
    }

    playBrownNoise(dur = '8n', vol = -10) {
        if (!this._ensureReady()) return;
        try {
            this.noise.volume.value = vol;
            this.noise.triggerAttackRelease(dur);
        } catch (e) {}
    }

    playWhoosh(dur = '8n', freq = 1800, vol = -12) {
        if (!this._ensureReady()) return;
        try {
            this.whooshFilter.frequency.value = freq;
            this.whooshNoise.volume.value = vol;
            this.whooshNoise.triggerAttackRelease(dur);
        } catch (e) {}
    }

    // Native Web Audio pitch-gliding synth (whistles, rockets, laser bows, cork pops, Sparky turbine)
    playPitchSlide(startFreq, endFreq, durSec = 0.2, oscType = 'sine', volDb = -12) {
        if (!this._ensureReady()) return;
        try {
            const raw = Tone.context && Tone.context.rawContext;
            if (!raw || raw.state !== 'running') return;
            const now = raw.currentTime;
            const osc = raw.createOscillator();
            const gain = raw.createGain();
            osc.type = oscType;
            osc.frequency.setValueAtTime(Math.max(30, startFreq), now);
            osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + durSec);

            const peakGain = Math.min(0.45, Math.pow(10, volDb / 20));
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.linearRampToValueAtTime(peakGain, now + Math.min(0.02, durSec * 0.2));
            gain.gain.exponentialRampToValueAtTime(0.0001, now + durSec);

            osc.connect(gain);
            gain.connect(raw.destination);
            osc.start(now);
            osc.stop(now + durSec + 0.02);
        } catch (e) {}
    }

    // Native Web Audio Dual-Formant Vocalizer (expressive Clash-style hero cries, roars, goblin cackles & robot barks!)
    playFormantGrunt({ f0 = 180, f1 = 600, f2 = 1400, dur = 0.22, pitchEnd = null, vol = 0.22 } = {}) {
        if (!this._ensureReady()) return;
        try {
            const raw = Tone.context && Tone.context.rawContext;
            if (!raw || raw.state !== 'running') return;
            const now = raw.currentTime;
            const osc = raw.createOscillator();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(Math.max(45, f0), now);
            if (pitchEnd) {
                osc.frequency.exponentialRampToValueAtTime(Math.max(45, pitchEnd), now + dur);
            }

            const bp1 = raw.createBiquadFilter();
            bp1.type = 'bandpass';
            bp1.frequency.setValueAtTime(f1, now);
            bp1.Q.value = 4.2;

            const bp2 = raw.createBiquadFilter();
            bp2.type = 'bandpass';
            bp2.frequency.setValueAtTime(f2, now);
            bp2.Q.value = 5.5;

            const gain = raw.createGain();
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.linearRampToValueAtTime(vol, now + Math.min(0.03, dur * 0.2));
            gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

            osc.connect(bp1);
            osc.connect(bp2);
            bp1.connect(gain);
            bp2.connect(gain);
            gain.connect(raw.destination);

            osc.start(now);
            osc.stop(now + dur + 0.02);
        } catch (e) {}
    }

    // Optional German character voice lines using Web Speech API (safe & non-blocking across browsers)
    speakVoiceLine(text, { pitch = 1.0, rate = 1.1, volume = 0.8, force = false } = {}) {
        if (!this.enabled || !this.voiceLinesEnabled || !text) return false;
        if (typeof window === 'undefined' || !('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
            return false;
        }
        const now = performance.now();
        if (!force && now - this._lastVoiceMs < 1150) return false;

        try {
            const synth = window.speechSynthesis;
            const voices = typeof synth.getVoices === 'function' ? synth.getVoices() : [];
            if (!voices || voices.length === 0) return false;

            if (!this._cachedDeVoice) {
                this._cachedDeVoice =
                    voices.find(v => /^de(-|_)?DE/i.test(v.lang)) ||
                    voices.find(v => /^de/i.test(v.lang)) ||
                    voices[0];
            }

            this._lastVoiceMs = now;
            if (synth.speaking || synth.pending) {
                synth.cancel();
            }
            const utt = new SpeechSynthesisUtterance(text);
            if (this._cachedDeVoice) {
                utt.voice = this._cachedDeVoice;
                utt.lang = this._cachedDeVoice.lang || 'de-DE';
            } else {
                utt.lang = 'de-DE';
            }
            utt.pitch = Math.max(0.4, Math.min(1.9, pitch));
            utt.rate = Math.max(0.7, Math.min(1.6, rate));
            utt.volume = Math.max(0.1, Math.min(1.0, volume));
            synth.speak(utt);
            return true;
        } catch (e) {
            return false;
        }
    }

    // ==================== 1. SHORT LOADING SCREEN JINGLE (C MAJOR ROYAL STING, ~2.1s) ====================
    stopLoadingJingle() {
        this.loadingFanfarePlaying = false;
        if (this.currentTrack === 'loading_jingle') this.currentTrack = null;
        if (Array.isArray(this.loadingFanfareTimers)) {
            this.loadingFanfareTimers.forEach(id => clearTimeout(id));
            this.loadingFanfareTimers = [];
        }
    }

    // Backwards-compatible alias
    stopLoadingFanfare() {
        this.stopLoadingJingle();
    }

    async playLoadingJingle(onComplete = null) {
        if (!this.enabled || !this.musicEnabled || this.loadingFanfarePlaying || this.loadingJinglePlayed) {
            return false;
        }
        const ok = await this.init();
        if (!ok || !this.isAudioUnlocked() || this.loadingFanfarePlaying || this.loadingJinglePlayed) {
            return false;
        }

        // Make sure main menu music isn't overlapping with the loading jingle
        this.stopLobbyMusic();
        this.loadingFanfarePlaying = true;
        this.loadingJinglePlayed = true;
        this.currentTrack = 'loading_jingle';
        this.loadingFanfareTimers = [];

        // Crisp ~2.1-second royal startup jingle (C Major — bright, iconic, NOT a long song!)
        const events = [
            // Sparkling crown chime intro
            { ms: 0, fn: () => this.playChime('G5', '32n', -11) },
            { ms: 70, fn: () => this.playChime('C6', '32n', -10) },
            { ms: 140, fn: () => this.playChime('E6', '16n', -10) },
            // Marching double-drum pickup
            { ms: 260, fn: () => { this.playTimpani('G2', '16n', -7); this.playSnare('32n', -14); } },
            { ms: 380, fn: () => { this.playTimpani('C2', '16n', -6); this.playSnare('32n', -14); } },
            // Short punchy 5-note royal brass horn jingle
            { ms: 490, fn: () => { this.playBrass(['G4', 'C5'], '16n', -9); } },
            { ms: 650, fn: () => { this.playBrass(['C5', 'E5'], '16n', -9); this.playSnare('32n', -15); } },
            { ms: 810, fn: () => { this.playBrass(['D5', 'F5'], '16n', -9); } },
            { ms: 970, fn: () => { this.playBrass(['E5', 'G5'], '8n', -8); this.playTimpani('G2', '8n', -7); } },
            // Triumphant final C-Major royal chord + golden bell shimmer!
            { ms: 1220, fn: () => {
                this.playBrass(['C4', 'E4', 'G4', 'C5', 'G5'], '2n', -8);
                this.musicBass.triggerAttackRelease('C2', '2n');
                this.playTimpani('C2', '4n', -5);
                this.playChime(['C6', 'E6', 'G6', 'C7'], '4n', -10);
            } }
        ];

        for (const ev of events) {
            const id = setTimeout(() => {
                if (!this.loadingFanfarePlaying || !this.enabled || !this.musicEnabled) return;
                try { ev.fn(); } catch (e) {}
            }, ev.ms);
            this.loadingFanfareTimers.push(id);
        }

        const doneId = setTimeout(() => {
            this.loadingFanfarePlaying = false;
            if (this.currentTrack === 'loading_jingle') this.currentTrack = null;
            if (typeof onComplete === 'function') onComplete();
        }, 2150);
        this.loadingFanfareTimers.push(doneId);

        return true;
    }

    // Backwards-compatible alias
    async playLoadingFanfare(onComplete = null) {
        return this.playLoadingJingle(onComplete);
    }

    // ==================== 2. DISTINCT MAIN MENU SONG (F MAJOR / D MINOR ROYAL CASTLE THEME) ====================
    async startLobbyMusic() {
        if (!this.enabled || !this.musicEnabled) return false;
        if (this.loadingFanfarePlaying) return false;
        const ok = await this.init();
        if (!ok || !this.isAudioUnlocked() || this.musicPlaying) return false;

        this.musicPlaying = true;
        this.currentTrack = 'lobby_theme';
        this.stepIdx = 0;

        // Completely distinct 32-step upbeat medieval royal lobby theme in F Major / D Minor (128 BPM)
        // Features plucked lute melody, warm harmony pads, bouncy walking bass, and light tavern drum pulse!
        const melody = [
            // Section A (Upbeat royal castle courtyard groove in F Major)
            { lute: 'F5', pad: ['F3', 'A3', 'C4'], bass: 'F2', drum: 'kick' },
            { lute: 'A5', pad: null, bass: null, drum: null },
            { lute: 'C6', pad: null, bass: 'C3', drum: 'tap' },
            { lute: 'A5', pad: null, bass: null, drum: null },
            { lute: 'Bb5', pad: ['Bb3', 'D4', 'F4'], bass: 'Bb2', drum: 'kick' },
            { lute: 'A5', pad: null, bass: null, drum: null },
            { lute: 'G5', pad: null, bass: 'G2', drum: 'tap' },
            { lute: 'F5', pad: null, bass: null, drum: null },

            { lute: 'E5', pad: ['C3', 'G3', 'Bb3'], bass: 'C2', drum: 'kick' },
            { lute: 'G5', pad: null, bass: null, drum: null },
            { lute: 'Bb5', pad: null, bass: 'G2', drum: 'tap' },
            { lute: 'G5', pad: null, bass: null, drum: null },
            { lute: 'A5', pad: ['F3', 'A3', 'C4'], bass: 'F2', drum: 'kick' },
            { lute: null, pad: null, bass: 'C3', drum: null },
            { lute: 'F5', pad: null, bass: 'A2', drum: 'tap' },
            { lute: 'G5', pad: null, bass: null, drum: null },

            // Section B (Heroic D-minor royal turn & joyful resolution back to F Major)
            { lute: 'A5', pad: ['D3', 'F3', 'A3'], bass: 'D2', drum: 'kick' },
            { lute: 'D6', pad: null, bass: null, drum: null },
            { lute: 'C6', pad: null, bass: 'A2', drum: 'tap' },
            { lute: 'Bb5', pad: null, bass: null, drum: null },
            { lute: 'A5', pad: ['Bb3', 'D4', 'F4'], bass: 'Bb2', drum: 'kick' },
            { lute: 'G5', pad: null, bass: null, drum: null },
            { lute: 'F5', pad: null, bass: 'F2', drum: 'tap' },
            { lute: 'D5', pad: null, bass: null, drum: null },

            { lute: 'G5', pad: ['G3', 'Bb3', 'D4'], bass: 'G2', drum: 'kick' },
            { lute: 'A5', pad: null, bass: null, drum: null },
            { lute: 'Bb5', pad: ['C3', 'E3', 'G3'], bass: 'C2', drum: 'tap' },
            { lute: 'G5', pad: null, bass: 'C3', drum: null },
            { lute: 'F5', pad: ['F3', 'A3', 'C4'], bass: 'F2', drum: 'kick' },
            { lute: 'C5', pad: null, bass: null, drum: null },
            { lute: 'A4', pad: null, bass: 'C2', drum: 'tap' },
            { lute: null, pad: null, bass: null, drum: null }
        ];

        const playStep = () => {
            if (!this.musicPlaying || !this.enabled || !this.musicEnabled || !this.isAudioUnlocked()) return;
            const step = melody[this.stepIdx % melody.length];
            try {
                if (step.lute) this.menuLute.triggerAttackRelease(step.lute, '8n');
                if (step.pad) this.menuPad.triggerAttackRelease(step.pad, '2n');
                if (step.bass) this.musicBass.triggerAttackRelease(step.bass, '8n');
                if (step.drum === 'kick') this.playTimpani('F1', '16n', -17);
                else if (step.drum === 'tap') this.playSnare('32n', -25);
            } catch (e) {}
            this.stepIdx++;
        };

        playStep();
        this.musicInterval = setInterval(playStep, 240);
        return true;
    }

    stopLobbyMusic() {
        this.musicPlaying = false;
        if (this.currentTrack === 'lobby_theme') this.currentTrack = null;
        if (this.musicInterval) {
            clearInterval(this.musicInterval);
            this.musicInterval = null;
        }
    }

    // ==================== 3. PER-CARD SPAWN AUDIO & VOICE LINES ====================
    playCardSpawn(cardId, options = {}) {
        return playCardSpawnAudio(this, cardId, options);
    }

    getAttackSoundStyle(cardId) {
        return getCardAttackSoundStyle(cardId);
    }

    // ==================== 4. UPGRADED BATTLE & MATCH FLOW SFX ====================
    playCardSelect() {
        if (!this._ensureReady() || !this._canPlay('card_select', 60)) return;
        this.playChime('E6', '32n', -17);
        this.playWhoosh('32n', 3400, -20);
    }

    playMatchStart() {
        if (!this._ensureReady()) return;
        // Exciting Arena Battle Horn + War Drum Roll!
        this.playTimpani('D2', '8n', -6);
        this.playSnare('32n', -14);
        setTimeout(() => {
            if (!this._ensureReady()) return;
            this.playBrass(['D4', 'A4'], '8n', -10);
            this.playSnare('32n', -14);
        }, 120);
        setTimeout(() => {
            if (!this._ensureReady()) return;
            this.playBrass(['D4', 'F#4', 'A4', 'D5'], '4n', -8);
            this.playTimpani('A1', '8n', -6);
            this.playChime(['D6', 'A6'], '8n', -12);
        }, 280);
    }

    playDoubleElixir() {
        if (!this._ensureReady()) return;
        this.playChime('A5', '16n', -10);
        setTimeout(() => this.playChime('D6', '16n', -10), 90);
        setTimeout(() => {
            this.playChime(['F#6', 'A6'], '4n', -9);
            this.playBrass(['D4', 'A4', 'D5'], '4n', -11);
        }, 180);
    }

    playOvertime() {
        if (!this._ensureReady()) return;
        this.playTimpani('C2', '4n', -5);
        this.playBrass(['C3', 'G3', 'C4', 'Eb4'], '2n', -8);
        setTimeout(() => {
            this.playTimpani('G1', '4n', -5);
            this.playBrass(['G3', 'B3', 'D4', 'G4'], '2n', -8);
        }, 320);
    }

    playCountdownTick(secsLeft) {
        if (!this._ensureReady() || !this._canPlay('countdown', 500)) return;
        const note = secsLeft <= 3 ? 'A5' : 'E5';
        this.playChime(note, '32n', secsLeft <= 3 ? -10 : -15);
        this.playSnare('32n', -21);
    }

    playCrownEarned(isPlayer = true) {
        if (!this._ensureReady()) return;
        if (isPlayer) {
            this.playChime('E6', '16n', -10);
            setTimeout(() => this.playChime('G#6', '16n', -10), 85);
            setTimeout(() => this.playChime(['B6', 'E7'], '4n', -9), 170);
        } else {
            this.playBrass(['E3', 'G3'], '8n', -11);
            setTimeout(() => this.playBrass(['C3', 'Eb3'], '4n', -11), 130);
        }
    }

    playVictory() {
        if (!this._ensureReady()) return;
        const notes = [
            { ms: 0, fn: () => { this.playBrass(['C4', 'G4'], '16n', -9); this.playTimpani('C2', '8n', -6); } },
            { ms: 130, fn: () => { this.playBrass(['E4', 'C5'], '16n', -9); this.playSnare('32n', -14); } },
            { ms: 260, fn: () => { this.playBrass(['G4', 'E5'], '8n', -8); this.playTimpani('G2', '8n', -6); } },
            { ms: 460, fn: () => {
                this.playBrass(['C4', 'E4', 'G4', 'C5', 'G5'], '2n', -7);
                this.playTimpani('C2', '4n', -5);
                this.playChime(['C6', 'E6', 'G6', 'C7'], '2n', -9);
            } }
        ];
        notes.forEach(n => setTimeout(() => { try { n.fn(); } catch (e) {} }, n.ms));
    }

    playDefeat() {
        if (!this._ensureReady()) return;
        const notes = [
            { ms: 0, fn: () => { this.playBrass(['G3', 'Bb3', 'D4'], '8n', -10); this.playTimpani('G2', '8n', -8); } },
            { ms: 240, fn: () => { this.playBrass(['F#3', 'A3', 'C#4'], '8n', -11); } },
            { ms: 480, fn: () => { this.playBrass(['F3', 'Ab3', 'C4'], '8n', -11); } },
            { ms: 720, fn: () => { this.playBrass(['D3', 'F3', 'A3'], '2n', -10); this.playTimpani('D2', '4n', -7); } }
        ];
        notes.forEach(n => setTimeout(() => { try { n.fn(); } catch (e) {} }, n.ms));
    }

    playDraw() {
        if (!this._ensureReady()) return;
        this.playBrass(['D4', 'A4'], '4n', -10);
        setTimeout(() => this.playBrass(['C4', 'G4'], '2n', -10), 220);
    }

    // Differentiated Melee Impact SFX
    playMeleeHit(style = 'sword') {
        if (!this._ensureReady() || !this._canPlay(`melee_${style}`, 65)) return;
        switch (style) {
            case 'heavy_blade':
                this.playMetal('C3', '16n', -11);
                this.playTimpani('E2', '16n', -9);
                break;
            case 'axe':
                this.playWhoosh('32n', 1400, -14);
                this.playMetal('A3', '32n', -14);
                break;
            case 'club':
                this.playTimpani('F2', '16n', -10);
                this.playBrownNoise('32n', -16);
                break;
            case 'lance':
                this.playMetal('E4', '16n', -12);
                this.playTimpani('A2', '16n', -11);
                break;
            case 'dash':
                this.playPitchSlide(980, 320, 0.14, 'triangle', -11);
                this.playMetal('G4', '32n', -12);
                break;
            case 'claws':
                this.playWhoosh('32n', 3000, -17);
                this.playSynth('E4', '32n', -18);
                break;
            case 'sword':
            default:
                this.playMetal('D4', '32n', -16);
                this.playSnare('32n', -20);
                break;
        }
    }

    // Differentiated Ranged Launch SFX
    playRangedShot(style = 'arrow') {
        if (!this._ensureReady() || !this._canPlay(`shot_${style}`, 65)) return;
        switch (style) {
            case 'arrow':
            case 'spear':
                this.playPitchSlide(520, 820, 0.07, 'triangle', -17);
                break;
            case 'princess':
                this.playWhoosh('16n', 2200, -14);
                this.playPitchSlide(480, 920, 0.11, 'sine', -15);
                break;
            case 'xbow_bolt':
                if (!this._canPlay('xbow_rapid', 120)) return;
                this.playSnare('32n', -20);
                this.playMetal('B4', '32n', -21);
                break;
            case 'bullet':
                this.playSnare('32n', -11);
                this.playTimpani('A2', '32n', -14);
                break;
            case 'shotgun':
                this.playBrownNoise('8n', -8);
                this.playSnare('16n', -10);
                this.playTimpani('E2', '16n', -9);
                break;
            case 'fireorb':
                this.playWhoosh('16n', 1200, -13);
                break;
            case 'magicorb':
                this.playChime(['F#5', 'C6'], '32n', -18);
                break;
            case 'iceshard':
                this.playChime('E6', '32n', -16);
                this.playWhoosh('32n', 4000, -18);
                break;
            case 'lightning':
                this.playZapTone(['E5', 'B5'], '32n', -13);
                break;
            case 'sparky':
                this.playZapTone(['C5', 'G5', 'C6'], '8n', -7);
                this.playTimpani('C2', '8n', -7);
                break;
            case 'boomerang':
                this.playWhoosh('8n', 1900, -12);
                this.playPitchSlide(320, 640, 0.14, 'triangle', -16);
                break;
            case 'boulder':
                this.playTimpani('E2', '16n', -9);
                this.playBrownNoise('16n', -13);
                break;
            case 'pierce_arrow':
                this.playPitchSlide(620, 1520, 0.11, 'sine', -14);
                this.playChime('B6', '32n', -17);
                break;
            case 'firecracker':
                this.playPitchSlide(540, 1360, 0.14, 'triangle', -13);
                this.playWhoosh('32n', 3200, -14);
                break;
            case 'mortar_shell':
                this.playTimpani('C2', '8n', -8);
                this.playWhoosh('16n', 900, -14);
                break;
            case 'cannon':
                this.playTimpani('E2', '16n', -9);
                this.playBrownNoise('32n', -14);
                break;
            case 'mega_leap':
                this.playPitchSlide(140, 420, 0.2, 'triangle', -11);
                this.playWhoosh('16n', 1100, -13);
                break;
            case 'king_tower':
                if (!this._canPlay('tower_shot', 140)) return;
                this.playTimpani('G2', '32n', -16);
                break;
            case 'tower':
            default:
                if (!this._canPlay('tower_shot', 150)) return;
                this.playPitchSlide(580, 820, 0.05, 'triangle', -21);
                break;
        }
    }

    // Differentiated Spell & Special Impact SFX
    playSpellImpact(kind = 'fireball') {
        if (!this._ensureReady() || !this._canPlay(`impact_${kind}`, 70)) return;
        switch (kind) {
            case 'rocket':
                this.playBrownNoise('4n', -5);
                this.playTimpani('C1', '4n', -4);
                this.playBrass(['C2', 'G2'], '8n', -10);
                break;
            case 'arrows':
                this.playWhoosh('8n', 2900, -10);
                setTimeout(() => this.playSnare('32n', -15), 55);
                setTimeout(() => this.playSnare('32n', -16), 115);
                break;
            case 'barrel':
                this.playTimpani('G2', '16n', -9);
                this.playMetal('D3', '32n', -14);
                setTimeout(() => this.playFormantGrunt({ f0: 470, f1: 790, f2: 2300, dur: 0.12, pitchEnd: 570 }), 65);
                break;
            case 'frost_nova':
                this.playChime(['B5', 'E6', 'G#6'], '8n', -11);
                this.playWhoosh('16n', 4200, -13);
                break;
            case 'mega_slam':
                this.playTimpani('C1', '4n', -5);
                this.playBrownNoise('8n', -7);
                this.playMetal('C2', '16n', -11);
                break;
            case 'sparky_hit':
                this.playBrownNoise('8n', -6);
                this.playZapTone(['G5', 'D6'], '16n', -8);
                this.playTimpani('D1', '4n', -6);
                break;
            case 'firecracker_split':
                this.playSnare('32n', -11);
                setTimeout(() => this.playSnare('32n', -13), 55);
                setTimeout(() => this.playChime('G6', '32n', -14), 95);
                break;
            case 'mortar_hit':
                this.playBrownNoise('8n', -9);
                this.playTimpani('D2', '8n', -8);
                break;
            case 'rage':
                this.playChime(['E5', 'G#5', 'B5', 'E6'], '8n', -11);
                this.playPitchSlide(380, 980, 0.2, 'sine', -13);
                break;
            case 'fireball':
            default:
                this.playBrownNoise('8n', -7);
                this.playTimpani('D2', '8n', -7);
                this.playWhoosh('8n', 1100, -11);
                break;
        }
    }

    playShieldBreak() {
        if (!this._ensureReady() || !this._canPlay('shield_break', 80)) return;
        this.playMetal(['E4', 'B4'], '16n', -11);
        this.playChime('E6', '32n', -15);
    }

    playInfernoBeam(stage = 1) {
        if (!this._ensureReady() || !this._canPlay('inferno_beam', 260)) return;
        const freqs = [240, 380, 560];
        const f = freqs[Math.max(0, Math.min(2, stage - 1))];
        this.playPitchSlide(f, f * 1.15, 0.14, 'sawtooth', -18 + stage * 2);
    }

    // Backwards-compatible general SFX (also used in lobby chests/upgrades/errors)
    playDeploy() {
        if (!this._ensureReady()) return;
        this.playSynth(['C4', 'G4'], '16n', -10);
        this.playChime('C5', '32n', -16);
    }

    playHit() {
        this.playMeleeHit('sword');
    }

    playExplosion() {
        this.playSpellImpact('fireball');
    }

    playZap() {
        if (!this._ensureReady() || !this._canPlay('zap', 60)) return;
        this.playZapTone(['E5', 'B5'], '32n', -10);
        this.playWhoosh('32n', 3800, -14);
    }

    playTowerDestroy(isKing = false) {
        if (!this._ensureReady()) return;
        this.playBrownNoise('4n', -5);
        this.playTimpani(isKing ? 'C1' : 'D1', '4n', -4);
        this.playBrass(isKing ? ['C3', 'G3', 'C4', 'E4'] : ['D3', 'A3', 'D4'], '4n', -9);
        setTimeout(() => {
            if (!this._ensureReady()) return;
            this.playBrownNoise('8n', -9);
            this.playChime(isKing ? ['C6', 'E6', 'G6', 'C7'] : ['D6', 'F#6', 'A6'], '4n', -10);
        }, 160);
    }

    playError() {
        if (!this._ensureReady() || !this._canPlay('error', 100)) return;
        this.playSynth(['F2', 'E2'], '16n', -9);
    }
}

export const sfx = new SoundFX();
