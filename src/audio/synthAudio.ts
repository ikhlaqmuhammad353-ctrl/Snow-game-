// Procedural Web Audio API synthesizer for cozy snow-plowing SFX + lo-fi ambient winter synth music.
// Zero external audio files — 100% Web Audio oscillators and filtered noise.

const PENTATONIC_HZ = [
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0,  // A5
  1046.5, // C6
  1174.66,// D6
  1318.51,// E6
  1567.98,// G6
  1760.0, // A6
];

// Cozy winter lo-fi progression: Cmaj9 -> Am9 -> Fmaj9 -> G6
const WINTER_CHORDS_HZ: number[][] = [
  [261.63, 329.63, 392.0, 493.88, 587.33], // Cmaj9
  [220.0, 261.63, 329.63, 392.0, 493.88],  // Am9
  [174.61, 220.0, 261.63, 329.63, 392.0],  // Fmaj9
  [196.0, 246.94, 293.66, 329.63, 440.0],  // G6
];

const WINTER_BELL_NOTES_HZ = [523.25, 659.25, 783.99, 987.77, 1046.5, 1174.66];

class SynthAudioEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private musicFilter: BiquadFilterNode | null = null;

  private engineOsc: OscillatorNode | null = null;
  private engineSubOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;

  private scrapeSource: AudioBufferSourceNode | null = null;
  private scrapeFilter: BiquadFilterNode | null = null;
  private scrapeGain: GainNode | null = null;

  private noiseBuffer: AudioBuffer | null = null;
  private sfxMuted = false;
  private musicMuted = false;
  private initialized = false;
  private lastChimeTime = 0;

  private musicIntervalId = 0;
  private chordStep = 0;
  private lastBarTimestamp = 0;
  private gestureBound = false;
  private visibilityBound = false;
  private unlockedOnce = false;

  public isMuted(): boolean {
    return this.sfxMuted;
  }

  public isMusicMuted(): boolean {
    return this.musicMuted;
  }

  public setMuted(mute: boolean): void {
    this.sfxMuted = mute;
    if (this.sfxGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.sfxGain.gain.setTargetAtTime(mute ? 0 : 0.44, now, 0.04);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.sfxMuted);
    return this.sfxMuted;
  }

  public setMusicMuted(mute: boolean): void {
    this.musicMuted = mute;
    if (this.musicGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.musicGain.gain.setTargetAtTime(mute ? 0 : 0.24, now, 0.14);
    }
  }

  public toggleMusicMute(): boolean {
    this.setMusicMuted(!this.musicMuted);
    return this.musicMuted;
  }

  public bindGestureUnlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.gestureBound) {
      this.gestureBound = true;
      window.addEventListener('pointerdown', this.handleUserGesture, { passive: true, capture: true });
      window.addEventListener('touchstart', this.handleUserGesture, { passive: true, capture: true });
      window.addEventListener('touchend', this.handleUserGesture, { passive: true, capture: true });
      window.addEventListener('keydown', this.handleUserGesture, { passive: true, capture: true });
    }
    if (!this.visibilityBound && typeof document !== 'undefined') {
      this.visibilityBound = true;
      document.addEventListener('visibilitychange', this.handleVisibility);
    }
  }

  private handleUserGesture = (): void => {
    this.unlock();
  };

  private handleVisibility = (): void => {
    if (typeof document === 'undefined' || !this.ctx) return;
    if (document.hidden) {
      const now = this.ctx.currentTime;
      this.engineGain?.gain.setTargetAtTime(0, now, 0.02);
      this.scrapeGain?.gain.setTargetAtTime(0, now, 0.02);
    } else if (this.unlockedOnce && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
  };

  public unlock(): void {
    if (typeof window === 'undefined') return;
    this.bindGestureUnlock();
    this.unlockedOnce = true;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.setupNodes();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().then(() => {
        this.ensureAmbientLoop();
      }).catch(() => {});
    } else {
      this.ensureAmbientLoop();
    }
  }

  private setupNodes(): void {
    if (!this.ctx || this.initialized) return;
    this.initialized = true;

    const ctx = this.ctx;
    this.sfxGain = ctx.createGain();
    this.sfxGain.gain.value = this.sfxMuted ? 0 : 0.44;
    this.sfxGain.connect(ctx.destination);

    // Warm low-pass lo-fi music bus
    this.musicFilter = ctx.createBiquadFilter();
    this.musicFilter.type = 'lowpass';
    this.musicFilter.frequency.value = 920;
    this.musicFilter.Q.value = 0.7;

    this.musicGain = ctx.createGain();
    this.musicGain.gain.value = this.musicMuted ? 0 : 0.24;
    this.musicFilter.connect(this.musicGain);
    this.musicGain.connect(ctx.destination);

    // Pre-generate 2 seconds of warm pink-ish noise for snow scraping & whooshes
    const length = ctx.sampleRate * 2;
    this.noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = this.noiseBuffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.950 * b2 + white * 0.048;
      data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.14) * 1.4));
    }

    // Continuous cozy engine purr (low-passed sawtooth + sub triangle)
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 130;
    this.engineFilter.Q.value = 1.6;

    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;

    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 46;

    this.engineSubOsc = ctx.createOscillator();
    this.engineSubOsc.type = 'triangle';
    this.engineSubOsc.frequency.value = 23;

    const subGain = ctx.createGain();
    subGain.gain.value = 0.65;

    this.engineOsc.connect(this.engineFilter);
    this.engineSubOsc.connect(subGain);
    subGain.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.sfxGain);

    this.engineOsc.start();
    this.engineSubOsc.start();

    // Continuous snow-scraping loop modulated by carved tiles
    this.scrapeFilter = ctx.createBiquadFilter();
    this.scrapeFilter.type = 'bandpass';
    this.scrapeFilter.frequency.value = 950;
    this.scrapeFilter.Q.value = 0.9;

    this.scrapeGain = ctx.createGain();
    this.scrapeGain.gain.value = 0;

    this.scrapeSource = ctx.createBufferSource();
    this.scrapeSource.buffer = this.noiseBuffer;
    this.scrapeSource.loop = true;
    this.scrapeSource.connect(this.scrapeFilter);
    this.scrapeFilter.connect(this.scrapeGain);
    this.scrapeGain.connect(this.sfxGain);
    this.scrapeSource.start();
  }

  private ensureAmbientLoop(): void {
    if (this.musicIntervalId || typeof window === 'undefined') return;
    this.triggerWinterChordBar();
    this.musicIntervalId = window.setInterval(() => {
      this.triggerWinterChordBar();
    }, 3400);
  }

  private triggerWinterChordBar(): void {
    if (typeof document !== 'undefined' && document.hidden) return;
    if (!this.ctx || !this.musicFilter || this.musicMuted || this.ctx.state !== 'running') {
      return;
    }
    const nowMs = performance.now();
    if (nowMs - this.lastBarTimestamp < 2800) {
      return;
    }
    this.lastBarTimestamp = nowMs;

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const chord = WINTER_CHORDS_HZ[this.chordStep % WINTER_CHORDS_HZ.length];
    this.chordStep++;

    // Warm lo-fi pad voices (soft attack + long cozy tail)
    chord.forEach((freq, i) => {
      if (!this.musicFilter) return;
      const osc = ctx.createOscillator();
      const voiceGain = ctx.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq * (i === 0 ? 0.5 : 1), now);
      // Subtle lo-fi analog pitch drift
      osc.detune.setValueAtTime((i % 2 === 0 ? 1 : -1) * 4.5, now);

      const peak = i === 0 ? 0.14 : 0.085;
      voiceGain.gain.setValueAtTime(0.0005, now);
      voiceGain.gain.linearRampToValueAtTime(peak, now + 0.85);
      voiceGain.gain.exponentialRampToValueAtTime(0.0008, now + 3.65);

      osc.connect(voiceGain);
      voiceGain.connect(this.musicFilter);
      osc.start(now);
      osc.stop(now + 3.7);
    });

    // Delicate winter celesta / snowbell notes (2 per bar)
    const bellTimes = [0.45, 2.05];
    bellTimes.forEach((offset, idx) => {
      if (!this.musicFilter) return;
      const noteFreq =
        WINTER_BELL_NOTES_HZ[(this.chordStep * 2 + idx) % WINTER_BELL_NOTES_HZ.length];
      const t = now + offset;
      const bell = ctx.createOscillator();
      const bellGain = ctx.createGain();
      bell.type = 'sine';
      bell.frequency.setValueAtTime(noteFreq, t);

      bellGain.gain.setValueAtTime(0.0005, t);
      bellGain.gain.linearRampToValueAtTime(0.055, t + 0.025);
      bellGain.gain.exponentialRampToValueAtTime(0.0006, t + 1.45);

      bell.connect(bellGain);
      bellGain.connect(this.musicFilter);
      bell.start(t);
      bell.stop(t + 1.5);
    });
  }

  public updateContinuous(
    active: boolean,
    speedRatio: number,
    carveIntensity: number,
    boosting: boolean,
  ): void {
    if (
      !this.ctx ||
      !this.engineGain ||
      !this.engineOsc ||
      !this.engineSubOsc ||
      !this.engineFilter ||
      !this.scrapeGain ||
      !this.scrapeFilter
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!active || this.sfxMuted) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.scrapeGain.gain.setTargetAtTime(0, now, 0.06);
      return;
    }

    const clampedSpeed = Math.max(0, Math.min(1.5, speedRatio));
    const baseFreq = 42 + clampedSpeed * 34 + (boosting ? 16 : 0);
    this.engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.07);
    this.engineSubOsc.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.07);
    this.engineFilter.frequency.setTargetAtTime(
      115 + clampedSpeed * 180 + (boosting ? 140 : 0),
      now,
      0.08,
    );
    this.engineGain.gain.setTargetAtTime(
      0.055 + clampedSpeed * 0.06 + (boosting ? 0.03 : 0),
      now,
      0.08,
    );

    const carve = Math.max(0, Math.min(1, carveIntensity));
    this.scrapeFilter.frequency.setTargetAtTime(700 + clampedSpeed * 700 + carve * 450, now, 0.05);
    this.scrapeGain.gain.setTargetAtTime(carve * (0.14 + clampedSpeed * 0.08), now, 0.045);
  }

  public playComboChime(comboLevel: number): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastChimeTime < 0.085) return;
    this.lastChimeTime = now;

    const noteIdx = Math.min(PENTATONIC_HZ.length - 1, Math.max(0, comboLevel - 1));
    const freq = PENTATONIC_HZ[noteIdx];

    const osc = this.ctx.createOscillator();
    const harm = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    harm.type = 'triangle';
    harm.frequency.setValueAtTime(freq * 2, now);

    const harmGain = this.ctx.createGain();
    harmGain.gain.value = 0.22;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.16, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.28);

    osc.connect(gain);
    harm.connect(harmGain);
    harmGain.connect(gain);
    gain.connect(this.sfxGain);

    osc.start(now);
    harm.start(now);
    osc.stop(now + 0.3);
    harm.stop(now + 0.3);
  }

  public playDeepBankPop(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.14);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.24, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  public playStarCollect(combo: number): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const now = this.ctx.currentTime;
    const base = PENTATONIC_HZ[Math.min(5, Math.max(0, combo - 1))];
    const notes = [base, base * 1.25, base * 1.5];

    notes.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.048;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.16, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.34);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playBoost(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.sfxMuted) return;
    const now = this.ctx.currentTime;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(320, now);
    filter.frequency.exponentialRampToValueAtTime(1400, now + 0.18);
    filter.frequency.exponentialRampToValueAtTime(480, now + 0.45);
    filter.Q.value = 1.4;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.24, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.5);
  }

  public playBump(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.12);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.22, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playUpgrade(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const now = this.ctx.currentTime;
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.055;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.18, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.36);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  public playWaveComplete(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const now = this.ctx.currentTime;
    const notes = [392.0, 493.88, 587.33, 659.25, 783.99, 987.77];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.075;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.19, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.55);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }

  public playGoldenDriftBurst(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.042;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.2, t + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.42);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  public playFairyLightsOn(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const now = this.ctx.currentTime;
    const sparkle = [880.0, 1174.66, 1318.51, 1567.98];
    sparkle.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.06;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.14, t + 0.016);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.36);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  public playLavaFrenzyRiff(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const now = this.ctx.currentTime;
    const riff = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5];
    riff.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.055;
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();
      osc.type = idx % 2 === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(f, t);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1600 + idx * 240, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.16, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.34);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playIceCrateShatter(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const now = this.ctx.currentTime;

    // Crisp icy noise burst
    if (this.noiseBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(1900, now);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.001, now);
      nGain.gain.exponentialRampToValueAtTime(0.2, now + 0.012);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      src.connect(hp);
      hp.connect(nGain);
      nGain.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.24);
    }

    // Sparkling crystal arpeggio
    const sparkle = [1046.5, 1318.51, 1567.98, 2093.0];
    sparkle.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.038;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.14, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.28);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.3);
    });
  }

  public playCocoaHappyHour(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const now = this.ctx.currentTime;
    const notes = [392.0, 493.88, 587.33, 739.99, 987.77];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.085;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.17, t + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.55);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.58);
    });
  }

  public playVipUnlock(): void {
    if (!this.ctx || !this.sfxGain || this.sfxMuted) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const t = now + idx * 0.07;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.exponentialRampToValueAtTime(0.19, t + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.52);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.55);
    });
  }

  public dispose(): void {
    clearInterval(this.musicIntervalId);
    this.musicIntervalId = 0;
    if (typeof window !== 'undefined' && this.gestureBound) {
      window.removeEventListener('pointerdown', this.handleUserGesture, { capture: true });
      window.removeEventListener('touchend', this.handleUserGesture, { capture: true });
      window.removeEventListener('keydown', this.handleUserGesture, { capture: true });
      this.gestureBound = false;
    }
    if (typeof document !== 'undefined' && this.visibilityBound) {
      document.removeEventListener('visibilitychange', this.handleVisibility);
      this.visibilityBound = false;
    }
    try {
      this.engineOsc?.stop();
      this.engineSubOsc?.stop();
      this.scrapeSource?.stop();
    } catch {
      // Ignore already-stopped nodes
    }
    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close();
    }
    this.ctx = null;
    this.initialized = false;
    this.unlockedOnce = false;
  }
}

export const synthAudio = new SynthAudioEngine();
