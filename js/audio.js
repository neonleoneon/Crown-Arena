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


// --- WEB AUDIO SOUND & MAIN MENU MUSIC ENGINE (Tone.js) ---
export class SoundFX {
    constructor() {
        this.enabled = true;
        this.musicEnabled = true;
        this.initialized = false;
        this.musicPlaying = false;
        this.musicInterval = null;
        this.stepIdx = 0;
        this.loadingFanfarePlaying = false;
        this.loadingFanfareTimers = [];
    }

    async init() {
        if (this.initialized) return;
        if (typeof Tone === 'undefined') return;
        try {
            await Tone.start();
            this.synth = new Tone.PolySynth(Tone.Synth, {
                oscillator: { type: "triangle" },
                envelope: { attack: 0.01, decay: 0.15, sustain: 0.05, release: 0.2 }
            }).toDestination();
            this.synth.volume.value = -8;

            this.brassFilter = new Tone.Filter(1900, "lowpass").toDestination();

            this.musicBrass = new Tone.PolySynth(Tone.Synth, {
                oscillator: { type: "sawtooth" },
                envelope: { attack: 0.06, decay: 0.25, sustain: 0.35, release: 0.6 }
            }).connect(this.brassFilter);
            this.musicBrass.volume.value = -15;

            this.fanfareBrass = new Tone.PolySynth(Tone.Synth, {
                oscillator: { type: "sawtooth" },
                envelope: { attack: 0.03, decay: 0.18, sustain: 0.55, release: 0.45 }
            }).connect(this.brassFilter);
            this.fanfareBrass.volume.value = -10;

            this.musicBass = new Tone.Synth({
                oscillator: { type: "triangle" },
                envelope: { attack: 0.03, decay: 0.2, sustain: 0.4, release: 0.5 }
            }).toDestination();
            this.musicBass.volume.value = -13;

            this.timpani = new Tone.MembraneSynth({
                pitchDecay: 0.06,
                octaves: 3,
                oscillator: { type: "sine" },
                envelope: { attack: 0.005, decay: 0.45, sustain: 0.04, release: 0.5 }
            }).toDestination();
            this.timpani.volume.value = -7;

            this.snareFilter = new Tone.Filter(1600, "bandpass").toDestination();
            this.snare = new Tone.NoiseSynth({
                noise: { type: "white" },
                envelope: { attack: 0.002, decay: 0.09, sustain: 0, release: 0.06 }
            }).connect(this.snareFilter);
            this.snare.volume.value = -16;

            this.chime = new Tone.PolySynth(Tone.Synth, {
                oscillator: { type: "sine" },
                envelope: { attack: 0.004, decay: 0.28, sustain: 0.02, release: 0.4 }
            }).toDestination();
            this.chime.volume.value = -11;

            this.noise = new Tone.NoiseSynth({
                noise: { type: "brown" },
                envelope: { attack: 0.01, decay: 0.25, sustain: 0, release: 0.2 }
            }).toDestination();
            this.noise.volume.value = -10;

            this.initialized = true;
        } catch (e) {
            console.warn("Audio init skipped:", e);
        }
    }

    stopLoadingFanfare() {
        this.loadingFanfarePlaying = false;
        if (Array.isArray(this.loadingFanfareTimers)) {
            this.loadingFanfareTimers.forEach(id => clearTimeout(id));
            this.loadingFanfareTimers = [];
        }
    }

    async playLoadingFanfare(onComplete = null) {
        if (!this.enabled || !this.musicEnabled || this.loadingFanfarePlaying) return false;
        await this.init();
        if (!this.initialized || this.loadingFanfarePlaying) return false;

        this.loadingFanfarePlaying = true;
        this.loadingFanfareTimers = [];

        // Clash Royale-inspired royal startup chime + brass horn & timpani loading fanfare (D major)
        const events = [
            // 1. Sparkling startup bell chime
            { ms: 0, fn: () => this.chime.triggerAttackRelease("A5", "16n") },
            { ms: 75, fn: () => this.chime.triggerAttackRelease("D6", "16n") },
            { ms: 150, fn: () => this.chime.triggerAttackRelease("F#6", "16n") },
            { ms: 225, fn: () => this.chime.triggerAttackRelease("A6", "8n") },

            // 2. Heroic marching horn pickup & timpani
            { ms: 380, fn: () => { this.fanfareBrass.triggerAttackRelease(["D4", "A4"], "16n"); this.timpani.triggerAttackRelease("D2", "8n"); this.snare.triggerAttackRelease("32n"); } },
            { ms: 540, fn: () => { this.fanfareBrass.triggerAttackRelease(["F#4", "A4"], "16n"); this.snare.triggerAttackRelease("32n"); } },
            { ms: 700, fn: () => { this.fanfareBrass.triggerAttackRelease(["D4", "F#4", "A4", "D5"], "8n"); this.musicBass.triggerAttackRelease("D2", "4n"); this.timpani.triggerAttackRelease("A1", "8n"); } },

            // 3. Royal theme turn
            { ms: 1000, fn: () => { this.fanfareBrass.triggerAttackRelease(["G3", "B3", "D4", "G4", "B4"], "8n"); this.musicBass.triggerAttackRelease("G2", "4n"); this.timpani.triggerAttackRelease("G1", "8n"); } },
            { ms: 1280, fn: () => { this.fanfareBrass.triggerAttackRelease(["D4", "F#4", "A4"], "8n"); this.snare.triggerAttackRelease("32n"); } },

            // 4. Rising marching brass & snare roll into finale
            { ms: 1540, fn: () => { this.fanfareBrass.triggerAttackRelease(["F#4", "A4"], "16n"); this.snare.triggerAttackRelease("32n"); } },
            { ms: 1700, fn: () => { this.fanfareBrass.triggerAttackRelease(["G4", "B4"], "16n"); this.snare.triggerAttackRelease("32n"); } },
            { ms: 1860, fn: () => { this.fanfareBrass.triggerAttackRelease(["A3", "E4", "A4"], "8n"); this.timpani.triggerAttackRelease("A1", "8n"); } },
            { ms: 2120, fn: () => { this.fanfareBrass.triggerAttackRelease(["G3", "B3", "D4", "B4"], "8n"); this.snare.triggerAttackRelease("32n"); } },
            { ms: 2360, fn: () => { this.fanfareBrass.triggerAttackRelease(["A3", "C#4", "E4", "A4", "C#5"], "8n"); this.musicBass.triggerAttackRelease("A1", "4n"); this.snare.triggerAttackRelease("32n"); } },
            { ms: 2520, fn: () => { this.snare.triggerAttackRelease("32n"); this.timpani.triggerAttackRelease("A1", "16n"); } },
            { ms: 2640, fn: () => { this.snare.triggerAttackRelease("32n"); } },

            // 5. Triumphant final Clash Royale brass chord + crown chime!
            { ms: 2760, fn: () => {
                this.fanfareBrass.triggerAttackRelease(["D3", "A3", "D4", "F#4", "A4", "D5"], "2n");
                this.musicBass.triggerAttackRelease("D2", "2n");
                this.timpani.triggerAttackRelease("D2", "4n");
                this.chime.triggerAttackRelease(["D6", "F#6", "A6"], "4n");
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
            if (typeof onComplete === 'function') onComplete();
        }, 3350);
        this.loadingFanfareTimers.push(doneId);

        return true;
    }

    async startLobbyMusic() {
        if (!this.enabled || !this.musicEnabled) return;
        await this.init();
        if (!this.initialized || this.musicPlaying) return;

        this.musicPlaying = true;
        this.stepIdx = 0;

        const pattern = [
            { chord: ["D4", "F#4", "A4"], bass: "D2", dur: "8n" },
            { chord: ["A4", "D5"], bass: null, dur: "8n" },
            { chord: ["F#4", "A4", "D5"], bass: "A2", dur: "4n" },
            { chord: ["E4", "G4", "B4"], bass: "G2", dur: "4n" },
            { chord: ["F#4", "A4", "D5"], bass: "D2", dur: "4n" },
            { chord: ["D4", "G4", "B4"], bass: "G2", dur: "8n" },
            { chord: ["E4", "A4", "C#5"], bass: "A2", dur: "8n" },
            { chord: ["F#4", "A4", "D5"], bass: "D2", dur: "2n" },
            { chord: ["B3", "D4", "F#4"], bass: "B1", dur: "4n" },
            { chord: ["G3", "B3", "D4"], bass: "G1", dur: "4n" },
            { chord: ["A3", "C#4", "E4", "A4"], bass: "A1", dur: "2n" },
            { chord: null, bass: "A1", dur: "4n" }
        ];

        const playStep = () => {
            if (!this.musicPlaying || !this.enabled || !this.musicEnabled) return;
            const note = pattern[this.stepIdx % pattern.length];
            if (note.chord) this.musicBrass.triggerAttackRelease(note.chord, note.dur);
            if (note.bass) this.musicBass.triggerAttackRelease(note.bass, note.dur);
            this.stepIdx++;
        };

        playStep();
        this.musicInterval = setInterval(playStep, 480);
    }

    stopLobbyMusic() {
        this.musicPlaying = false;
        if (this.musicInterval) {
            clearInterval(this.musicInterval);
            this.musicInterval = null;
        }
    }

    playDeploy() {
        if (!this.enabled || !this.initialized) return;
        this.synth.triggerAttackRelease(["C4", "G4"], "16n");
    }

    playHit() {
        if (!this.enabled || !this.initialized) return;
        this.synth.triggerAttackRelease("A2", "32n");
    }

    playExplosion() {
        if (!this.enabled || !this.initialized) return;
        this.noise.triggerAttackRelease("8n");
        this.synth.triggerAttackRelease(["C2", "G1"], "8n");
    }

    playZap() {
        if (!this.enabled || !this.initialized) return;
        this.synth.triggerAttackRelease(["E5", "B5"], "32n");
    }

    playTowerDestroy() {
        if (!this.enabled || !this.initialized) return;
        this.noise.triggerAttackRelease("4n");
        this.synth.triggerAttackRelease(["C3", "E3", "G3", "C4"], "4n");
    }

    playError() {
        if (!this.enabled || !this.initialized) return;
        this.synth.triggerAttackRelease(["F2", "E2"], "16n");
    }
}

export const sfx = new SoundFX();

