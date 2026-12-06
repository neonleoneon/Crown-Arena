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


// --- WEB AUDIO SOUND, FOLEY DSP, CARD VOICE & ORCHESTRAL MUSIC ENGINE ---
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
        this.lobbyThemeStyle = 'royal_orchestral_g_major';
        this._cooldowns = new Map();
        this._lastVoiceMs = 0;
        this._cachedDeVoice = null;
        this._iosBufferUnlocked = false;
        this._noiseBuffers = null;
        this.sfxVolume = 1.0;
        this.musicVolume = 0.85;
        this._rawFxBus = null;
        this._rawFxMasterGain = null;
        this._rawReverbSend = null;
    }

    setSfxVolume(vol) {
        const clamped = Math.max(0, Math.min(1, Number(vol)));
        this.sfxVolume = Number.isFinite(clamped) ? clamped : 1.0;
        try {
            if (this._rawFxMasterGain) this._rawFxMasterGain.gain.value = this.sfxVolume;
            if (this.sfxBus && this.sfxBus.gain) this.sfxBus.gain.value = this.sfxVolume;
        } catch (e) {}
        return this.sfxVolume;
    }

    setMusicVolume(vol) {
        const clamped = Math.max(0, Math.min(1, Number(vol)));
        this.musicVolume = Number.isFinite(clamped) ? clamped : 0.85;
        try {
            if (this.musicBus && this.musicBus.gain) this.musicBus.gain.value = this.musicVolume;
        } catch (e) {}
        return this.musicVolume;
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

    _buildRawFoleyEngine() {
        if (this._rawFxBus) return;
        try {
            const raw = Tone.context && Tone.context.rawContext;
            if (!raw || typeof raw.createBuffer !== 'function') return;

            // Pre-generate high-quality white, pink, and brown noise buffers (1.5s) once for crisp low-CPU foley
            const sr = raw.sampleRate || 44100;
            const len = Math.floor(sr * 1.5);
            const whiteBuf = raw.createBuffer(1, len, sr);
            const pinkBuf = raw.createBuffer(1, len, sr);
            const brownBuf = raw.createBuffer(1, len, sr);
            const wd = whiteBuf.getChannelData(0);
            const pd = pinkBuf.getChannelData(0);
            const bd = brownBuf.getChannelData(0);

            let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
            let lastOut = 0;
            for (let i = 0; i < len; i++) {
                const w = Math.random() * 2 - 1;
                wd[i] = w;
                b0 = 0.99886 * b0 + w * 0.0555179;
                b1 = 0.99332 * b1 + w * 0.0750759;
                b2 = 0.96900 * b2 + w * 0.1538520;
                b3 = 0.86650 * b3 + w * 0.3104856;
                b4 = 0.55000 * b4 + w * 0.5329522;
                b5 = -0.7616 * b5 - w * 0.0168980;
                pd[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
                b6 = w * 0.115926;

                lastOut = (lastOut + 0.025 * w) / 1.025;
                bd[i] = Math.max(-1, Math.min(1, lastOut * 3.4));
            }
            this._noiseBuffers = { white: whiteBuf, pink: pinkBuf, brown: brownBuf };

            // Master arena dynamics compressor so big pushes feel huge and punchy without clipping
            const comp = raw.createDynamicsCompressor();
            comp.threshold.value = -10;
            comp.knee.value = 12;
            comp.ratio.value = 6;
            comp.attack.value = 0.003;
            comp.release.value = 0.14;
            const fxMaster = raw.createGain();
            fxMaster.gain.value = this.sfxVolume;
            comp.connect(fxMaster);
            fxMaster.connect(raw.destination);
            this._rawFxMasterGain = fxMaster;
            this._rawFxBus = comp;

            // Procedural warm stadium/castle room impulse response for subtle spatial depth
            if (typeof raw.createConvolver === 'function') {
                const irLen = Math.floor(sr * 0.95);
                const irBuf = raw.createBuffer(2, irLen, sr);
                for (let ch = 0; ch < 2; ch++) {
                    const data = irBuf.getChannelData(ch);
                    let lp = 0;
                    for (let i = 0; i < irLen; i++) {
                        const env = Math.pow(1 - i / irLen, 2.7);
                        const n = (Math.random() * 2 - 1) * env;
                        lp = lp * 0.55 + n * 0.45;
                        data[i] = lp * 0.65;
                    }
                }
                const conv = raw.createConvolver();
                conv.buffer = irBuf;
                const wetGain = raw.createGain();
                wetGain.gain.value = 0.22;
                conv.connect(wetGain);
                wetGain.connect(comp);
                this._rawReverbSend = conv;
            }
        } catch (e) {}
    }

    _buildSynths() {
        if (this.synthsReady || typeof Tone === 'undefined') return;

        this.masterLimiter = new Tone.Limiter(-1.5).toDestination();

        // Warm concert-hall ambience send for orchestral menu theme & royal fanfares
        try {
            this.hallReverb = new Tone.Freeverb({
                roomSize: 0.48,
                dampening: 2400,
                wet: 0.28
            }).connect(this.masterLimiter);
        } catch (e) {
            this.hallReverb = this.masterLimiter;
        }

        this.sfxBus = new Tone.Gain(this.sfxVolume).connect(this.masterLimiter);
        this.musicBus = new Tone.Gain(this.musicVolume).connect(this.hallReverb);

        this.synth = new Tone.PolySynth(Tone.Synth, {
            maxPolyphony: 16,
            oscillator: { type: 'triangle' },
            envelope: { attack: 0.008, decay: 0.14, sustain: 0.05, release: 0.18 }
        }).connect(this.sfxBus);
        this.synth.volume.value = -9;

        this.brassFilter = new Tone.Filter(1850, 'lowpass').connect(this.hallReverb);

        this.fanfareBrass = new Tone.PolySynth(Tone.Synth, {
            maxPolyphony: 12,
            oscillator: { type: 'sawtooth' },
            envelope: { attack: 0.025, decay: 0.18, sustain: 0.55, release: 0.42 }
        }).connect(this.brassFilter);
        this.fanfareBrass.volume.value = -10;

        // === REAL-GAME-STYLE ORCHESTRAL MAIN MENU INSTRUMENTS ===
        // 1. Warm expressive flute/clarinet woodwind lead
        this.woodwindFilter = new Tone.Filter(2150, 'lowpass').connect(this.musicBus);
        this.menuWoodwind = new Tone.PolySynth(Tone.Synth, {
            maxPolyphony: 6,
            oscillator: { type: 'triangle' },
            envelope: { attack: 0.028, decay: 0.18, sustain: 0.42, release: 0.34 }
        }).connect(this.woodwindFilter);
        this.menuWoodwind.volume.value = -9;

        // 2. Bouncy orchestral pizzicato strings (classic Clash Royale menu groove!)
        this.pizzFilter = new Tone.Filter(1650, 'lowpass').connect(this.musicBus);
        this.menuPizz = new Tone.PolySynth(Tone.Synth, {
            maxPolyphony: 10,
            oscillator: { type: 'triangle' },
            envelope: { attack: 0.004, decay: 0.16, sustain: 0.01, release: 0.18 }
        }).connect(this.pizzFilter);
        this.menuPizz.volume.value = -11;

        // 3. Lush warm French Horn harmony & counter-melody
        this.hornFilter = new Tone.Filter(980, 'lowpass').connect(this.musicBus);
        this.menuHorn = new Tone.PolySynth(Tone.Synth, {
            maxPolyphony: 8,
            oscillator: { type: 'sawtooth' },
            envelope: { attack: 0.075, decay: 0.25, sustain: 0.52, release: 0.55 }
        }).connect(this.hornFilter);
        this.menuHorn.volume.value = -14;

        // 4. Sparkling Celesta / Glockenspiel royal twinkles
        this.menuCelesta = new Tone.PolySynth(Tone.Synth, {
            maxPolyphony: 6,
            oscillator: { type: 'sine' },
            envelope: { attack: 0.004, decay: 0.32, sustain: 0.02, release: 0.45 }
        }).connect(this.musicBus);
        this.menuCelesta.volume.value = -17;

        // 5. Warm orchestral contrabass / cello pizzicato bass
        this.musicBass = new Tone.Synth({
            oscillator: { type: 'triangle' },
            envelope: { attack: 0.014, decay: 0.22, sustain: 0.2, release: 0.32 }
        }).connect(this.musicBus);
        this.musicBass.volume.value = -11;

        this.timpani = new Tone.MembraneSynth({
            pitchDecay: 0.055,
            octaves: 3.2,
            oscillator: { type: 'sine' },
            envelope: { attack: 0.004, decay: 0.38, sustain: 0.03, release: 0.42 }
        }).connect(this.hallReverb);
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
        }).connect(this.hallReverb);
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

        this._buildRawFoleyEngine();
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

    _jitter(base, spread = 0.07) {
        return base * (1 + (Math.random() * 2 - 1) * spread);
    }

    _connectRawDest(node, gx = null, reverbSend = 0) {
        const raw = Tone.context && Tone.context.rawContext;
        if (!raw) return;
        const targetBus = this._rawFxBus || raw.destination;
        let out = node;
        if (typeof gx === 'number' && typeof raw.createStereoPanner === 'function') {
            const pan = raw.createStereoPanner();
            pan.pan.value = Math.max(-0.55, Math.min(0.55, ((gx - 9) / 9) * 0.55));
            node.connect(pan);
            out = pan;
        }
        out.connect(targetBus);
        if (reverbSend > 0 && this._rawReverbSend) {
            const send = raw.createGain();
            send.gain.value = reverbSend;
            out.connect(send);
            send.connect(this._rawReverbSend);
        }
    }

    // --- NATIVE WEB AUDIO FOLEY DSP PRIMITIVES (REAL GAME IMPACT & WEIGHT) ---
    _playSubPunch({ fStart = 150, fEnd = 40, dur = 0.14, vol = 0.42, gx = null, reverb = 0.12 } = {}) {
        if (!this._ensureReady()) return;
        try {
            const raw = Tone.context && Tone.context.rawContext;
            if (!raw || raw.state !== 'running') return;
            const now = raw.currentTime;
            const osc = raw.createOscillator();
            const gain = raw.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(Math.max(28, this._jitter(fStart, 0.05)), now);
            osc.frequency.exponentialRampToValueAtTime(Math.max(24, fEnd), now + dur);

            gain.gain.setValueAtTime(0.001, now);
            gain.gain.linearRampToValueAtTime(vol, now + 0.006);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

            osc.connect(gain);
            this._connectRawDest(gain, gx, reverb);
            osc.start(now);
            osc.stop(now + dur + 0.02);
        } catch (e) {}
    }

    _playFilteredNoise({
        noiseType = 'white',
        filterType = 'bandpass',
        fStart = 2000,
        fEnd = 600,
        q = 1.4,
        dur = 0.16,
        attack = 0.005,
        vol = 0.26,
        gx = null,
        reverb = 0.15,
        delay = 0
    } = {}) {
        if (!this._ensureReady() || !this._noiseBuffers) return;
        try {
            const raw = Tone.context && Tone.context.rawContext;
            if (!raw || raw.state !== 'running') return;
            const now = raw.currentTime + delay;
            const buf = this._noiseBuffers[noiseType] || this._noiseBuffers.white;
            const src = raw.createBufferSource();
            src.buffer = buf;
            const offset = Math.random() * Math.max(0.05, buf.duration - dur - 0.05);

            const filter = raw.createBiquadFilter();
            filter.type = filterType;
            filter.Q.value = q;
            filter.frequency.setValueAtTime(Math.max(40, this._jitter(fStart, 0.06)), now);
            if (fEnd && fEnd !== fStart) {
                filter.frequency.exponentialRampToValueAtTime(Math.max(40, fEnd), now + dur);
            }

            const gain = raw.createGain();
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.linearRampToValueAtTime(vol, now + Math.max(0.002, attack));
            gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

            src.connect(filter);
            filter.connect(gain);
            this._connectRawDest(gain, gx, reverb);
            src.start(now, offset, dur + 0.03);
        } catch (e) {}
    }

    _playMetalClang({ baseFreq = 920, dur = 0.16, vol = 0.16, gx = null, reverb = 0.18 } = {}) {
        if (!this._ensureReady()) return;
        try {
            const raw = Tone.context && Tone.context.rawContext;
            if (!raw || raw.state !== 'running') return;
            const now = raw.currentTime;
            const ratios = [1.0, 1.53, 2.39, 3.17];
            const mix = raw.createGain();
            mix.gain.setValueAtTime(0.001, now);
            mix.gain.linearRampToValueAtTime(vol, now + 0.003);
            mix.gain.exponentialRampToValueAtTime(0.0001, now + dur);

            const hp = raw.createBiquadFilter();
            hp.type = 'highpass';
            hp.frequency.value = baseFreq * 0.75;

            const root = this._jitter(baseFreq, 0.08);
            ratios.forEach((r, idx) => {
                const osc = raw.createOscillator();
                osc.type = idx % 2 === 0 ? 'triangle' : 'square';
                osc.frequency.setValueAtTime(root * r, now);
                osc.frequency.exponentialRampToValueAtTime(root * r * 0.96, now + dur);
                const g = raw.createGain();
                g.gain.value = 1 / (idx + 1.15);
                osc.connect(g);
                g.connect(hp);
                osc.start(now);
                osc.stop(now + dur + 0.02);
            });

            hp.connect(mix);
            this._connectRawDest(mix, gx, reverb);
        } catch (e) {}
    }

    _playElectricArc({ dur = 0.14, vol = 0.24, gx = null, pitch = 1.0 } = {}) {
        if (!this._ensureReady()) return;
        try {
            const raw = Tone.context && Tone.context.rawContext;
            if (!raw || raw.state !== 'running') return;
            const now = raw.currentTime;

            // High-voltage FM crackle burst
            const carrier = raw.createOscillator();
            const mod = raw.createOscillator();
            const modGain = raw.createGain();
            const gain = raw.createGain();
            carrier.type = 'sawtooth';
            mod.type = 'square';
            carrier.frequency.setValueAtTime(this._jitter(1280 * pitch, 0.1), now);
            carrier.frequency.exponentialRampToValueAtTime(240 * pitch, now + dur);
            mod.frequency.setValueAtTime(95, now);
            modGain.gain.setValueAtTime(860 * pitch, now);
            modGain.gain.exponentialRampToValueAtTime(90, now + dur);

            gain.gain.setValueAtTime(0.001, now);
            gain.gain.linearRampToValueAtTime(vol, now + 0.004);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

            mod.connect(modGain);
            modGain.connect(carrier.frequency);
            carrier.connect(gain);
            this._connectRawDest(gain, gx, 0.2);

            carrier.start(now);
            mod.start(now);
            carrier.stop(now + dur + 0.02);
            mod.stop(now + dur + 0.02);

            // Sharp electrostatic snap transient
            this._playFilteredNoise({
                noiseType: 'white',
                filterType: 'highpass',
                fStart: 3800,
                fEnd: 2200,
                q: 1.2,
                dur: Math.min(0.07, dur * 0.6),
                attack: 0.002,
                vol: vol * 0.9,
                gx,
                reverb: 0.15
            });
        } catch (e) {}
    }

    _playWoodblock(freq = 680, vol = 0.085) {
        if (!this._ensureReady()) return;
        try {
            const raw = Tone.context && Tone.context.rawContext;
            if (!raw || raw.state !== 'running') return;
            const now = raw.currentTime;
            const osc = raw.createOscillator();
            const gain = raw.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(this._jitter(freq, 0.02), now);
            osc.frequency.exponentialRampToValueAtTime(freq * 0.72, now + 0.055);

            gain.gain.setValueAtTime(0.001, now);
            gain.gain.linearRampToValueAtTime(vol, now + 0.003);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

            osc.connect(gain);
            this._connectRawDest(gain, null, 0.18);
            osc.start(now);
            osc.stop(now + 0.075);
        } catch (e) {}
    }

    _playCrowdCheer({ dur = 1.05, vol = 0.22 } = {}) {
        if (!this._ensureReady() || !this._noiseBuffers) return;
        try {
            const raw = Tone.context && Tone.context.rawContext;
            if (!raw || raw.state !== 'running') return;
            const now = raw.currentTime;
            const src = raw.createBufferSource();
            src.buffer = this._noiseBuffers.pink;

            const f1 = raw.createBiquadFilter();
            f1.type = 'bandpass';
            f1.frequency.setValueAtTime(580, now);
            f1.frequency.linearRampToValueAtTime(840, now + dur * 0.45);
            f1.Q.value = 1.6;

            const f2 = raw.createBiquadFilter();
            f2.type = 'bandpass';
            f2.frequency.setValueAtTime(1450, now);
            f2.frequency.linearRampToValueAtTime(1950, now + dur * 0.45);
            f2.Q.value = 2.0;

            const gain = raw.createGain();
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.linearRampToValueAtTime(vol, now + dur * 0.22);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

            src.connect(f1);
            src.connect(f2);
            f1.connect(gain);
            f2.connect(gain);
            this._connectRawDest(gain, null, 0.45);
            src.start(now, 0, dur + 0.05);
        } catch (e) {}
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
    playPitchSlide(startFreq, endFreq, durSec = 0.2, oscType = 'sine', volDb = -12, gx = null) {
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
            this._connectRawDest(gain, gx, 0.14);
            osc.start(now);
            osc.stop(now + durSec + 0.02);
        } catch (e) {}
    }

    // Native Web Audio Dual-Formant Vocalizer (expressive Clash-style hero cries, roars, goblin cackles & robot barks!)
    playFormantGrunt({ f0 = 180, f1 = 600, f2 = 1400, dur = 0.22, pitchEnd = null, vol = 0.22, gx = null } = {}) {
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
            this._connectRawDest(gain, gx, 0.18);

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
            { ms: 0, fn: () => this.playChime('G5', '32n', -11) },
            { ms: 70, fn: () => this.playChime('C6', '32n', -10) },
            { ms: 140, fn: () => this.playChime('E6', '16n', -10) },
            { ms: 260, fn: () => { this.playTimpani('G2', '16n', -7); this.playSnare('32n', -14); } },
            { ms: 380, fn: () => { this.playTimpani('C2', '16n', -6); this.playSnare('32n', -14); } },
            { ms: 490, fn: () => { this.playBrass(['G4', 'C5'], '16n', -9); } },
            { ms: 650, fn: () => { this.playBrass(['C5', 'E5'], '16n', -9); this.playSnare('32n', -15); } },
            { ms: 810, fn: () => { this.playBrass(['D5', 'F5'], '16n', -9); } },
            { ms: 970, fn: () => { this.playBrass(['E5', 'G5'], '8n', -8); this.playTimpani('G2', '8n', -7); } },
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

    // ==================== 2. AUTHENTIC CLASH-STYLE ORCHESTRAL MAIN MENU SONG (G MAJOR / E MINOR) ====================
    async startLobbyMusic() {
        if (!this.enabled || !this.musicEnabled) return false;
        if (this.loadingFanfarePlaying) return false;
        const ok = await this.init();
        if (!ok || !this.isAudioUnlocked() || this.musicPlaying) return false;

        this.musicPlaying = true;
        this.currentTrack = 'lobby_theme';
        this.stepIdx = 0;

        // Warm, jaunty Clash Royale–inspired orchestral royal lobby theme (64 eighth-note steps, 112 BPM, G Major / E Minor):
        // Bouncy pizzicato strings ("bum – pluck, bum – pluck"), playful woodwind/flute lead,
        // regal French horn call-and-response, sparkling celesta peaks, and gentle timpani/woodblock pulse!
        const score = [
            // --- PHRASE 1: Sunny Royal Courtyard Theme (Bars 1-4: G -> C -> D -> G) ---
            { bass: 'G2', pizz: null, wood: 'D5', wd: '8n', horn: ['G3', 'B3', 'D4'], cel: 'G6', perc: 'timp' },
            { bass: null, pizz: null, wood: 'G5', wd: '8n', horn: null, cel: null, perc: null },
            { bass: null, pizz: ['B3', 'D4'], wood: 'B5', wd: '4n', horn: null, cel: null, perc: 'wood' },
            { bass: null, pizz: null, wood: null, wd: null, horn: null, cel: null, perc: null },
            { bass: 'D2', pizz: null, wood: 'A5', wd: '8n', horn: null, cel: null, perc: 'timp' },
            { bass: null, pizz: null, wood: 'G5', wd: '8n', horn: null, cel: null, perc: null },
            { bass: null, pizz: ['B3', 'D4'], wood: 'E5', wd: '8n', horn: null, cel: null, perc: 'wood' },
            { bass: null, pizz: null, wood: 'D5', wd: '8n', horn: null, cel: null, perc: null },

            { bass: 'C2', pizz: null, wood: 'E5', wd: '4n', horn: ['C3', 'E3', 'G3'], cel: 'E6', perc: 'timp' },
            { bass: null, pizz: null, wood: null, wd: null, horn: null, cel: null, perc: null },
            { bass: null, pizz: ['E4', 'G4'], wood: 'G5', wd: '8n', horn: null, cel: null, perc: 'wood' },
            { bass: null, pizz: null, wood: 'A5', wd: '8n', horn: null, cel: null, perc: null },
            { bass: 'D2', pizz: null, wood: 'F#5', wd: '4n', horn: ['D3', 'F#3', 'A3'], cel: 'D6', perc: 'timp' },
            { bass: null, pizz: null, wood: null, wd: null, horn: null, cel: null, perc: null },
            { bass: 'A2', pizz: ['F#4', 'A4'], wood: 'D5', wd: '4n', horn: null, cel: null, perc: 'wood' },
            { bass: null, pizz: null, wood: null, wd: null, horn: null, cel: null, perc: null },

            // --- PHRASE 2: Playful Hopping Answer + Warm French Horn Echo (Bars 5-8: G -> Em -> Am -> D) ---
            { bass: 'G2', pizz: null, wood: 'B5', wd: '8n', horn: ['G3', 'D4'], cel: 'B6', perc: 'timp' },
            { bass: null, pizz: null, wood: 'A5', wd: '8n', horn: null, cel: null, perc: null },
            { bass: null, pizz: ['B3', 'D4', 'G4'], wood: 'G5', wd: '8n', horn: null, cel: null, perc: 'wood' },
            { bass: null, pizz: null, wood: 'F#5', wd: '8n', horn: null, cel: null, perc: null },
            { bass: 'E2', pizz: null, wood: 'G5', wd: '4n', horn: ['E3', 'G3', 'B3'], cel: null, perc: 'timp' },
            { bass: null, pizz: null, wood: null, wd: null, horn: null, cel: null, perc: null },
            { bass: 'B2', pizz: ['G4', 'B4'], wood: 'E5', wd: '8n', horn: null, cel: null, perc: 'wood' },
            { bass: null, pizz: null, wood: 'G5', wd: '8n', horn: null, cel: null, perc: null },

            { bass: 'A2', pizz: null, wood: 'A5', wd: '8n', horn: ['A3', 'C4', 'E4'], cel: 'A6', perc: 'timp' },
            { bass: null, pizz: null, wood: 'B5', wd: '8n', horn: null, cel: null, perc: null },
            { bass: null, pizz: ['C4', 'E4'], wood: 'C6', wd: '4n', horn: null, cel: 'C7', perc: 'wood' },
            { bass: null, pizz: null, wood: null, wd: null, horn: null, cel: null, perc: null },
            { bass: 'D2', pizz: null, wood: 'A5', wd: '4n', horn: ['D3', 'F#3', 'A3', 'D4'], cel: null, perc: 'timp' },
            { bass: null, pizz: null, wood: null, wd: null, horn: null, cel: null, perc: null },
            { bass: 'D3', pizz: ['A3', 'D4'], wood: 'F#5', wd: '8n', horn: null, cel: null, perc: 'wood' },
            { bass: null, pizz: null, wood: 'A5', wd: '8n', horn: null, cel: null, perc: null },

            // --- PHRASE 3: Heroic Castle Bridge in E Minor & C Major (Bars 9-12) ---
            { bass: 'E2', pizz: null, wood: 'B5', wd: '4n', horn: ['E3', 'B3', 'E4'], cel: 'E6', perc: 'timp' },
            { bass: null, pizz: null, wood: null, wd: null, horn: null, cel: null, perc: null },
            { bass: null, pizz: ['G4', 'B4'], wood: 'A5', wd: '8n', horn: null, cel: null, perc: 'wood' },
            { bass: null, pizz: null, wood: 'G5', wd: '8n', horn: null, cel: null, perc: null },
            { bass: 'C2', pizz: null, wood: 'E5', wd: '4n', horn: ['C3', 'G3', 'C4'], cel: 'G6', perc: 'timp' },
            { bass: null, pizz: null, wood: null, wd: null, horn: null, cel: null, perc: null },
            { bass: 'G2', pizz: ['E4', 'G4'], wood: 'G5', wd: '8n', horn: null, cel: null, perc: 'wood' },
            { bass: null, pizz: null, wood: 'C6', wd: '8n', horn: null, cel: null, perc: null },

            { bass: 'D2', pizz: null, wood: 'A5', wd: '4n', horn: ['D3', 'A3', 'D4'], cel: 'F#6', perc: 'timp' },
            { bass: null, pizz: null, wood: null, wd: null, horn: null, cel: null, perc: null },
            { bass: null, pizz: ['F#4', 'A4'], wood: 'F#5', wd: '8n', horn: null, cel: null, perc: 'wood' },
            { bass: null, pizz: null, wood: 'A5', wd: '8n', horn: null, cel: null, perc: null },
            { bass: 'B1', pizz: null, wood: 'B5', wd: '4n', horn: ['B2', 'F#3', 'B3'], cel: null, perc: 'timp' },
            { bass: null, pizz: null, wood: null, wd: null, horn: null, cel: null, perc: null },
            { bass: 'D2', pizz: ['F#4', 'A4'], wood: 'A5', wd: '8n', horn: ['D3', 'F#3', 'A3'], cel: null, perc: 'wood' },
            { bass: null, pizz: null, wood: 'F#5', wd: '8n', horn: null, cel: null, perc: null },

            // --- PHRASE 4: Grand Joyful Royal Cadence back to G Major (Bars 13-16) ---
            { bass: 'G2', pizz: null, wood: 'G5', wd: '8n', horn: ['G3', 'B3', 'D4'], cel: 'G6', perc: 'timp' },
            { bass: null, pizz: null, wood: 'A5', wd: '8n', horn: null, cel: null, perc: null },
            { bass: null, pizz: ['B3', 'D4'], wood: 'B5', wd: '8n', horn: null, cel: 'B6', perc: 'wood' },
            { bass: null, pizz: null, wood: 'D6', wd: '8n', horn: null, cel: 'D7', perc: null },
            { bass: 'C2', pizz: null, wood: 'C6', wd: '8n', horn: ['C3', 'E3', 'G3'], cel: null, perc: 'timp' },
            { bass: null, pizz: null, wood: 'B5', wd: '8n', horn: null, cel: null, perc: null },
            { bass: null, pizz: ['E4', 'G4'], wood: 'A5', wd: '8n', horn: null, cel: null, perc: 'wood' },
            { bass: null, pizz: null, wood: 'G5', wd: '8n', horn: null, cel: null, perc: null },

            { bass: 'D2', pizz: null, wood: 'A5', wd: '8n', horn: ['D3', 'F#3', 'A3'], cel: 'A6', perc: 'timp' },
            { bass: null, pizz: null, wood: 'F#5', wd: '8n', horn: null, cel: null, perc: null },
            { bass: 'D3', pizz: ['F#4', 'A4'], wood: 'D5', wd: '8n', horn: null, cel: null, perc: 'wood' },
            { bass: null, pizz: null, wood: 'F#5', wd: '8n', horn: null, cel: null, perc: null },
            { bass: 'G2', pizz: null, wood: 'G5', wd: '2n', horn: ['G3', 'B3', 'D4', 'G4'], cel: 'G6', perc: 'timp' },
            { bass: null, pizz: ['B3', 'D4'], wood: null, wd: null, horn: null, cel: null, perc: null },
            { bass: 'D2', pizz: ['G3', 'B3'], wood: null, wd: null, horn: null, cel: 'D6', perc: 'wood' },
            { bass: null, pizz: null, wood: null, wd: null, horn: null, cel: null, perc: null }
        ];

        const playStep = () => {
            if (!this.musicPlaying || !this.enabled || !this.musicEnabled || !this.isAudioUnlocked()) return;
            const s = score[this.stepIdx % score.length];
            try {
                if (s.bass) this.musicBass.triggerAttackRelease(s.bass, '4n');
                if (s.pizz) this.menuPizz.triggerAttackRelease(s.pizz, '16n');
                if (s.wood) this.menuWoodwind.triggerAttackRelease(s.wood, s.wd || '8n');
                if (s.horn) this.menuHorn.triggerAttackRelease(s.horn, '2n');
                if (s.cel) this.menuCelesta.triggerAttackRelease(s.cel, '8n');
                if (s.perc === 'timp') this.playTimpani('G1', '16n', -18);
                else if (s.perc === 'wood') this._playWoodblock(720, 0.065);
            } catch (e) {}
            this.stepIdx++;
        };

        playStep();
        this.musicInterval = setInterval(playStep, 268);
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

    // ==================== 4. REAL-GAME-GRADE MATCH & COMBAT FOLEY SFX ====================
    playCardSelect() {
        if (!this._ensureReady() || !this._canPlay('card_select', 55)) return;
        // Crisp tactile Clash Royale card-lift snap + subtle sparkle
        this._playWoodblock(960, 0.11);
        this._playFilteredNoise({
            noiseType: 'white',
            filterType: 'bandpass',
            fStart: 3600,
            fEnd: 5200,
            q: 2.2,
            dur: 0.045,
            attack: 0.002,
            vol: 0.09,
            reverb: 0.08
        });
    }

    playElixirDrop(gx = 9) {
        if (!this._ensureReady() || !this._canPlay('elixir_drop', 70)) return;
        // Iconic Clash Royale liquid-crystal Elixir spend *bloop!*
        this.playPitchSlide(310, 690, 0.095, 'sine', -12, gx);
        setTimeout(() => {
            if (!this._ensureReady()) return;
            this.playChime('G6', '32n', -18);
        }, 42);
    }

    playKingActivate(isPlayer = true, gx = 9) {
        if (!this._ensureReady() || !this._canPlay(`king_act_${isPlayer}`, 500)) return;
        // Iron cannon hatch pop + dramatic royal horn wake-up!
        this._playSubPunch({ fStart: 165, fEnd: 46, dur: 0.16, vol: 0.44, gx, reverb: 0.25 });
        this._playMetalClang({ baseFreq: 680, dur: 0.18, vol: 0.2, gx, reverb: 0.22 });
        setTimeout(() => {
            if (!this._ensureReady()) return;
            this.playBrass(isPlayer ? ['G3', 'D4', 'G4'] : ['E3', 'B3', 'E4'], '4n', -10);
        }, 90);
    }

    playMatchStart() {
        if (!this._ensureReady()) return;
        // Stadium crowd cheer swell + war drums + bold Clash arena horn fanfare!
        this._playCrowdCheer({ dur: 1.15, vol: 0.19 });
        this._playSubPunch({ fStart: 120, fEnd: 36, dur: 0.2, vol: 0.48, reverb: 0.3 });
        this.playTimpani('D2', '8n', -6);
        this.playSnare('32n', -14);
        setTimeout(() => {
            if (!this._ensureReady()) return;
            this.playBrass(['D4', 'A4'], '8n', -9);
            this.playSnare('32n', -14);
        }, 125);
        setTimeout(() => {
            if (!this._ensureReady()) return;
            this.playBrass(['D4', 'F#4', 'A4', 'D5'], '4n', -7);
            this.playTimpani('A1', '8n', -5);
            this.playChime(['D6', 'A6'], '8n', -11);
        }, 280);
    }

    playDoubleElixir() {
        if (!this._ensureReady()) return;
        this._playCrowdCheer({ dur: 0.75, vol: 0.14 });
        this.playChime('A5', '16n', -10);
        setTimeout(() => this.playChime('D6', '16n', -10), 90);
        setTimeout(() => {
            this.playChime(['F#6', 'A6'], '4n', -8);
            this.playBrass(['D4', 'A4', 'D5'], '4n', -10);
        }, 180);
    }

    playOvertime() {
        if (!this._ensureReady()) return;
        this._playCrowdCheer({ dur: 1.1, vol: 0.2 });
        this._playSubPunch({ fStart: 105, fEnd: 32, dur: 0.32, vol: 0.55, reverb: 0.35 });
        this.playTimpani('C2', '4n', -5);
        this.playBrass(['C3', 'G3', 'C4', 'Eb4'], '2n', -7);
        setTimeout(() => {
            this._playSubPunch({ fStart: 95, fEnd: 30, dur: 0.35, vol: 0.5, reverb: 0.35 });
            this.playTimpani('G1', '4n', -5);
            this.playBrass(['G3', 'B3', 'D4', 'G4'], '2n', -7);
        }, 320);
    }

    playCountdownTick(secsLeft) {
        if (!this._ensureReady() || !this._canPlay('countdown', 500)) return;
        const urgent = secsLeft <= 3;
        this._playWoodblock(urgent ? 1050 : 780, urgent ? 0.17 : 0.11);
        this.playChime(urgent ? 'A5' : 'E5', '32n', urgent ? -10 : -16);
    }

    playCrownEarned(isPlayer = true) {
        if (!this._ensureReady()) return;
        if (isPlayer) {
            this._playCrowdCheer({ dur: 0.95, vol: 0.22 });
            this.playChime('E6', '16n', -9);
            setTimeout(() => this.playChime('G#6', '16n', -9), 85);
            setTimeout(() => this.playChime(['B6', 'E7'], '4n', -8), 170);
        } else {
            this.playBrass(['E3', 'G3'], '8n', -10);
            setTimeout(() => this.playBrass(['C3', 'Eb3'], '4n', -10), 130);
        }
    }

    playVictory() {
        if (!this._ensureReady()) return;
        this._playCrowdCheer({ dur: 1.45, vol: 0.26 });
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

    // === VISCERAL FOLEY MELEE IMPACTS (with lane panning + organic pitch jitter) ===
    playMeleeHit(style = 'sword', gx = 9) {
        if (!this._ensureReady() || !this._canPlay(`melee_${style}`, 65)) return;
        switch (style) {
            case 'heavy_blade':
                // Colossal P.E.K.K.A / Mini-P.E.K.K.A forged-steel cleave + heavy sub punch!
                this._playSubPunch({ fStart: 155, fEnd: 38, dur: 0.16, vol: 0.42, gx, reverb: 0.22 });
                this._playMetalClang({ baseFreq: 620, dur: 0.22, vol: 0.22, gx, reverb: 0.25 });
                this._playFilteredNoise({ noiseType: 'white', filterType: 'bandpass', fStart: 2400, fEnd: 900, q: 1.5, dur: 0.08, vol: 0.16, gx });
                break;
            case 'axe':
                // Valkyrie / Lumberjack spinning air-whoosh + heavy steel-into-wood chop!
                this._playFilteredNoise({ noiseType: 'pink', filterType: 'bandpass', fStart: 1450, fEnd: 480, q: 1.3, dur: 0.13, vol: 0.24, gx });
                this._playSubPunch({ fStart: 170, fEnd: 55, dur: 0.1, vol: 0.26, gx });
                this._playMetalClang({ baseFreq: 860, dur: 0.11, vol: 0.13, gx });
                break;
            case 'club':
                // Giant / Golem / Hog Rider / Mega Knight weighty bone-shaking blunt thud!
                this._playSubPunch({ fStart: 135, fEnd: 36, dur: 0.15, vol: 0.44, gx, reverb: 0.2 });
                this._playFilteredNoise({ noiseType: 'brown', filterType: 'lowpass', fStart: 750, fEnd: 160, q: 1.0, dur: 0.12, vol: 0.24, gx });
                break;
            case 'lance':
                // Prince high-impact cavalry lance strike!
                this._playSubPunch({ fStart: 185, fEnd: 48, dur: 0.14, vol: 0.36, gx, reverb: 0.2 });
                this._playMetalClang({ baseFreq: 1120, dur: 0.18, vol: 0.18, gx, reverb: 0.22 });
                break;
            case 'dash':
                // Bandit supersonic dash zip + sharp strike!
                this.playPitchSlide(1120, 290, 0.13, 'triangle', -10, gx);
                this._playFilteredNoise({ noiseType: 'white', filterType: 'highpass', fStart: 3200, fEnd: 1400, q: 1.5, dur: 0.09, vol: 0.18, gx });
                this._playMetalClang({ baseFreq: 1380, dur: 0.11, vol: 0.15, gx });
                break;
            case 'claws':
                // Minions / Goblins fast sharp swipe!
                this._playFilteredNoise({ noiseType: 'white', filterType: 'bandpass', fStart: 3400, fEnd: 1600, q: 2.2, dur: 0.06, vol: 0.14, gx });
                this._playWoodblock(880, 0.07);
                break;
            case 'sword':
            default:
                // Knight / Guards / Skeletons crisp forged-steel clash!
                this._playMetalClang({ baseFreq: 1080, dur: 0.12, vol: 0.14, gx, reverb: 0.16 });
                this._playFilteredNoise({ noiseType: 'white', filterType: 'highpass', fStart: 2900, fEnd: 1800, q: 1.4, dur: 0.045, vol: 0.1, gx });
                break;
        }
    }

    // === VISCERAL FOLEY RANGED LAUNCHES ===
    playRangedShot(style = 'arrow', gx = 9) {
        if (!this._ensureReady() || !this._canPlay(`shot_${style}`, 65)) return;
        switch (style) {
            case 'arrow':
            case 'spear':
                // Crisp taut bowstring twang + high air swish
                this.playPitchSlide(this._jitter(480, 0.08), 860, 0.065, 'triangle', -16, gx);
                this._playFilteredNoise({ noiseType: 'white', filterType: 'bandpass', fStart: 3600, fEnd: 1900, q: 2.4, dur: 0.055, vol: 0.1, gx });
                break;
            case 'princess':
                // Flaming arrow volley release
                this._playFilteredNoise({ noiseType: 'pink', filterType: 'bandpass', fStart: 2400, fEnd: 900, q: 1.4, dur: 0.14, vol: 0.2, gx, reverb: 0.2 });
                this.playPitchSlide(460, 960, 0.1, 'sine', -15, gx);
                break;
            case 'xbow_bolt':
                if (!this._canPlay('xbow_rapid', 120)) return;
                this._playWoodblock(1180, 0.075);
                this._playFilteredNoise({ noiseType: 'white', filterType: 'highpass', fStart: 3200, fEnd: 2000, q: 1.5, dur: 0.035, vol: 0.09, gx });
                break;
            case 'bullet':
                // Musketeer crisp black-powder musket CRACK!
                this._playSubPunch({ fStart: 220, fEnd: 58, dur: 0.08, vol: 0.3, gx, reverb: 0.22 });
                this._playFilteredNoise({ noiseType: 'white', filterType: 'bandpass', fStart: 3400, fEnd: 950, q: 1.1, dur: 0.095, vol: 0.32, gx, reverb: 0.25 });
                break;
            case 'shotgun':
                // Hunter booming 10-pellet scattergun KA-BOOM!
                this._playSubPunch({ fStart: 175, fEnd: 38, dur: 0.18, vol: 0.48, gx, reverb: 0.28 });
                this._playFilteredNoise({ noiseType: 'pink', filterType: 'lowpass', fStart: 3800, fEnd: 360, q: 0.9, dur: 0.22, vol: 0.38, gx, reverb: 0.3 });
                break;
            case 'fireorb':
                // Wizard / Baby Dragon fiery breath puff!
                this._playFilteredNoise({ noiseType: 'pink', filterType: 'bandpass', fStart: 1400, fEnd: 380, q: 1.2, dur: 0.15, vol: 0.24, gx, reverb: 0.18 });
                this._playSubPunch({ fStart: 140, fEnd: 60, dur: 0.09, vol: 0.18, gx });
                break;
            case 'magicorb':
                this.playChime(['F#5', 'C6'], '32n', -18);
                this._playFilteredNoise({ noiseType: 'white', filterType: 'bandpass', fStart: 2800, fEnd: 1400, q: 3.0, dur: 0.08, vol: 0.09, gx });
                break;
            case 'iceshard':
                this.playChime('E6', '32n', -15);
                this._playFilteredNoise({ noiseType: 'white', filterType: 'highpass', fStart: 4600, fEnd: 3200, q: 1.5, dur: 0.075, vol: 0.12, gx, reverb: 0.2 });
                break;
            case 'lightning':
                this._playElectricArc({ dur: 0.11, vol: 0.2, gx, pitch: 1.05 });
                break;
            case 'sparky':
                // Massive high-voltage plasma cannon discharge!
                this._playSubPunch({ fStart: 160, fEnd: 32, dur: 0.28, vol: 0.52, gx, reverb: 0.35 });
                this._playElectricArc({ dur: 0.26, vol: 0.32, gx, pitch: 0.8 });
                break;
            case 'boomerang':
                this._playFilteredNoise({ noiseType: 'pink', filterType: 'bandpass', fStart: 1200, fEnd: 2400, q: 2.0, dur: 0.16, vol: 0.22, gx });
                this.playPitchSlide(310, 620, 0.14, 'triangle', -15, gx);
                break;
            case 'boulder':
                this._playSubPunch({ fStart: 115, fEnd: 36, dur: 0.18, vol: 0.36, gx, reverb: 0.2 });
                this._playFilteredNoise({ noiseType: 'brown', filterType: 'lowpass', fStart: 580, fEnd: 180, q: 1.0, dur: 0.2, vol: 0.26, gx });
                break;
            case 'pierce_arrow':
                this.playPitchSlide(660, 1680, 0.12, 'sine', -13, gx);
                this.playChime('B6', '32n', -16);
                break;
            case 'firecracker':
                this.playPitchSlide(520, 1480, 0.16, 'triangle', -12, gx);
                this._playFilteredNoise({ noiseType: 'white', filterType: 'highpass', fStart: 3200, fEnd: 4600, q: 1.4, dur: 0.14, vol: 0.16, gx });
                break;
            case 'mortar_shell':
                // Deep hollow cast-iron mortar *THOOMP!*
                this._playSubPunch({ fStart: 145, fEnd: 34, dur: 0.24, vol: 0.46, gx, reverb: 0.3 });
                this._playFilteredNoise({ noiseType: 'brown', filterType: 'lowpass', fStart: 700, fEnd: 160, q: 1.2, dur: 0.18, vol: 0.28, gx, reverb: 0.25 });
                break;
            case 'cannon':
                // Authentic punchy iron cannon *BOOM!*
                this._playSubPunch({ fStart: 165, fEnd: 40, dur: 0.18, vol: 0.42, gx, reverb: 0.26 });
                this._playFilteredNoise({ noiseType: 'pink', filterType: 'lowpass', fStart: 1900, fEnd: 240, q: 1.0, dur: 0.16, vol: 0.3, gx, reverb: 0.22 });
                break;
            case 'mega_leap':
                this._playSubPunch({ fStart: 110, fEnd: 220, dur: 0.16, vol: 0.32, gx });
                this._playFilteredNoise({ noiseType: 'pink', filterType: 'bandpass', fStart: 700, fEnd: 1800, q: 1.4, dur: 0.18, vol: 0.22, gx });
                break;
            case 'king_tower':
                if (!this._canPlay('tower_shot', 150)) return;
                this._playSubPunch({ fStart: 155, fEnd: 48, dur: 0.11, vol: 0.2, gx, reverb: 0.15 });
                break;
            case 'tower':
            default:
                if (!this._canPlay('tower_shot', 160)) return;
                this.playPitchSlide(this._jitter(560, 0.07), 820, 0.048, 'triangle', -21, gx);
                break;
        }
    }

    // === CINEMA-GRADE SPELL & SPECIAL IMPACTS ===
    playSpellImpact(kind = 'fireball', gx = 9) {
        if (!this._ensureReady() || !this._canPlay(`impact_${kind}`, 70)) return;
        switch (kind) {
            case 'rocket':
                // Massive two-stage earth-shaking supersonic detonation!
                this._playSubPunch({ fStart: 130, fEnd: 24, dur: 0.48, vol: 0.65, gx, reverb: 0.45 });
                this._playFilteredNoise({ noiseType: 'brown', filterType: 'lowpass', fStart: 2200, fEnd: 110, q: 0.8, dur: 0.52, vol: 0.48, gx, reverb: 0.42 });
                this._playFilteredNoise({ noiseType: 'white', filterType: 'bandpass', fStart: 3400, fEnd: 650, q: 1.2, dur: 0.28, vol: 0.28, gx, delay: 0.04 });
                this._playMetalClang({ baseFreq: 420, dur: 0.26, vol: 0.18, gx, reverb: 0.35 });
                break;
            case 'arrows':
                // Sweeping multi-arrow wooden impact volley!
                for (let i = 0; i < 4; i++) {
                    this._playFilteredNoise({
                        noiseType: 'white',
                        filterType: 'bandpass',
                        fStart: 3600 - i * 300,
                        fEnd: 1400,
                        q: 2.0,
                        dur: 0.065,
                        vol: 0.18,
                        gx,
                        delay: i * 0.048
                    });
                }
                this._playSubPunch({ fStart: 170, fEnd: 70, dur: 0.09, vol: 0.2, gx });
                break;
            case 'barrel':
                // Hollow wooden barrel smash + mischievous goblin pops!
                this._playSubPunch({ fStart: 175, fEnd: 52, dur: 0.14, vol: 0.34, gx, reverb: 0.2 });
                this._playWoodblock(420, 0.2);
                this._playFilteredNoise({ noiseType: 'pink', filterType: 'bandpass', fStart: 1600, fEnd: 550, q: 1.4, dur: 0.12, vol: 0.24, gx });
                setTimeout(() => this.playFormantGrunt({ f0: 470, f1: 790, f2: 2300, dur: 0.12, pitchEnd: 580, gx }), 60);
                break;
            case 'frost_nova':
                // Crystalline glass-ice shatter!
                this._playFilteredNoise({ noiseType: 'white', filterType: 'highpass', fStart: 4800, fEnd: 2600, q: 1.5, dur: 0.18, vol: 0.22, gx, reverb: 0.3 });
                ['C6', 'E6', 'G6', 'B6'].forEach((n, idx) => {
                    setTimeout(() => this.playChime(n, '16n', -13 - idx), idx * 24);
                });
                break;
            case 'mega_slam':
                // Seismic armored meteoric ground-pound!
                this._playSubPunch({ fStart: 120, fEnd: 28, dur: 0.34, vol: 0.6, gx, reverb: 0.38 });
                this._playFilteredNoise({ noiseType: 'brown', filterType: 'lowpass', fStart: 1400, fEnd: 130, q: 1.0, dur: 0.3, vol: 0.4, gx, reverb: 0.35 });
                this._playMetalClang({ baseFreq: 520, dur: 0.24, vol: 0.22, gx, reverb: 0.3 });
                break;
            case 'sparky_hit':
                this._playSubPunch({ fStart: 140, fEnd: 28, dur: 0.32, vol: 0.55, gx, reverb: 0.38 });
                this._playElectricArc({ dur: 0.22, vol: 0.32, gx, pitch: 0.9 });
                this._playFilteredNoise({ noiseType: 'brown', filterType: 'lowpass', fStart: 1800, fEnd: 160, q: 0.9, dur: 0.28, vol: 0.34, gx });
                break;
            case 'firecracker_split':
                for (let i = 0; i < 3; i++) {
                    this._playFilteredNoise({ noiseType: 'white', filterType: 'highpass', fStart: 3200, fEnd: 1600, q: 1.4, dur: 0.055, vol: 0.2, gx, delay: i * 0.042 });
                }
                this.playChime('G6', '32n', -14);
                break;
            case 'mortar_hit':
                this._playSubPunch({ fStart: 135, fEnd: 34, dur: 0.26, vol: 0.45, gx, reverb: 0.3 });
                this._playFilteredNoise({ noiseType: 'brown', filterType: 'lowpass', fStart: 1600, fEnd: 160, q: 1.0, dur: 0.25, vol: 0.34, gx, reverb: 0.28 });
                break;
            case 'rage':
                // Magical purple elixir glass shatter + ascending shimmer!
                this._playFilteredNoise({ noiseType: 'white', filterType: 'highpass', fStart: 4200, fEnd: 2200, q: 1.6, dur: 0.12, vol: 0.18, gx });
                this.playChime(['E5', 'G#5', 'B5', 'E6'], '8n', -10);
                this.playPitchSlide(360, 1020, 0.22, 'sine', -12, gx);
                break;
            case 'log_hit':
                this._playSubPunch({ fStart: 155, fEnd: 52, dur: 0.1, vol: 0.28, gx });
                this._playWoodblock(360, 0.16);
                break;
            case 'boulder_hit':
                this._playSubPunch({ fStart: 130, fEnd: 42, dur: 0.12, vol: 0.32, gx });
                this._playFilteredNoise({ noiseType: 'brown', filterType: 'lowpass', fStart: 700, fEnd: 200, q: 1.0, dur: 0.09, vol: 0.2, gx });
                break;
            case 'poison_tick':
                if (!this._canPlay('poison_bubble', 480)) return;
                this.playPitchSlide(this._jitter(280, 0.15), this._jitter(620, 0.15), 0.07, 'sine', -21, gx);
                break;
            case 'fireball':
            default:
                // Iconic Clash Royale Fireball WHOOSH-BOOM + crackling embers!
                this._playSubPunch({ fStart: 145, fEnd: 32, dur: 0.32, vol: 0.54, gx, reverb: 0.35 });
                this._playFilteredNoise({ noiseType: 'pink', filterType: 'lowpass', fStart: 2600, fEnd: 180, q: 0.9, dur: 0.34, vol: 0.4, gx, reverb: 0.32 });
                this._playFilteredNoise({ noiseType: 'white', filterType: 'bandpass', fStart: 3800, fEnd: 1500, q: 2.2, dur: 0.18, vol: 0.16, gx, delay: 0.06 });
                break;
        }
    }

    playTowerHit(gx = 9) {
        if (!this._ensureReady() || !this._canPlay('tower_hit', 140)) return;
        this._playSubPunch({ fStart: 115, fEnd: 45, dur: 0.085, vol: 0.2, gx, reverb: 0.15 });
        this._playFilteredNoise({ noiseType: 'brown', filterType: 'lowpass', fStart: 620, fEnd: 180, q: 1.0, dur: 0.07, vol: 0.12, gx });
    }

    playUnitDeath(cardId = '', gx = 9) {
        if (!this._ensureReady() || !this._canPlay('unit_death', 95)) return;
        if (cardId === 'skeleton_token' || cardId === 'skarmy' || cardId === 'guards' || cardId === 'giantskeleton') {
            this._playWoodblock(1280, 0.08);
            return;
        }
        if (cardId === 'pekka' || cardId === 'minipekka' || cardId === 'megaknight' || cardId === 'golem') {
            this._playSubPunch({ fStart: 105, fEnd: 32, dur: 0.22, vol: 0.36, gx, reverb: 0.25 });
            this._playMetalClang({ baseFreq: 480, dur: 0.2, vol: 0.15, gx, reverb: 0.22 });
            return;
        }
        // Subtle Clash-style elixir puff pop!
        this.playPitchSlide(this._jitter(520, 0.12), 210, 0.075, 'sine', -19, gx);
    }

    playShieldBreak(gx = 9) {
        if (!this._ensureReady() || !this._canPlay('shield_break', 80)) return;
        this._playMetalClang({ baseFreq: 1220, dur: 0.22, vol: 0.24, gx, reverb: 0.25 });
        this.playChime('E6', '32n', -14);
    }

    playInfernoBeam(stage = 1, gx = 9) {
        if (!this._ensureReady() || !this._canPlay('inferno_beam', 260)) return;
        const freqs = [240, 390, 580];
        const f = freqs[Math.max(0, Math.min(2, stage - 1))];
        this.playPitchSlide(f, f * 1.16, 0.15, 'sawtooth', -18 + stage * 2, gx);
        this._playFilteredNoise({ noiseType: 'pink', filterType: 'bandpass', fStart: 900 + stage * 650, fEnd: 1200 + stage * 700, q: 2.0, dur: 0.14, vol: 0.08 + stage * 0.03, gx });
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

    playZap(gx = 9) {
        if (!this._ensureReady() || !this._canPlay('zap', 60)) return;
        this._playElectricArc({ dur: 0.14, vol: 0.28, gx, pitch: 1.0 });
    }

    playTowerDestroy(isKing = false, gx = 9) {
        if (!this._ensureReady()) return;
        // Epic 3-stage stone-tower collapse + fiery blast + crowd roar!
        this._playSubPunch({ fStart: isKing ? 115 : 130, fEnd: 22, dur: 0.55, vol: 0.68, gx, reverb: 0.5 });
        this._playFilteredNoise({ noiseType: 'brown', filterType: 'lowpass', fStart: 1900, fEnd: 110, q: 0.8, dur: 0.65, vol: 0.48, gx, reverb: 0.45 });
        this._playFilteredNoise({ noiseType: 'pink', filterType: 'bandpass', fStart: 1400, fEnd: 350, q: 1.1, dur: 0.45, vol: 0.3, gx, delay: 0.12, reverb: 0.4 });
        this._playMetalClang({ baseFreq: isKing ? 380 : 480, dur: 0.35, vol: 0.22, gx, reverb: 0.38 });
        this.playBrass(isKing ? ['C3', 'G3', 'C4', 'E4'] : ['D3', 'A3', 'D4'], '4n', -8);
        setTimeout(() => {
            if (!this._ensureReady()) return;
            this.playChime(isKing ? ['C6', 'E6', 'G6', 'C7'] : ['D6', 'F#6', 'A6'], '4n', -9);
        }, 160);
    }

    playError() {
        if (!this._ensureReady() || !this._canPlay('error', 100)) return;
        this.playSynth(['F2', 'E2'], '16n', -9);
        this._playWoodblock(260, 0.14);
    }
}

export const sfx = new SoundFX();
