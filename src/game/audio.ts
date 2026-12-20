/**
 * Authentic 1981 Namco WSG-style Web Audio synthesizer.
 * Synthesizes crisp square/triangle/noise melodies and effects with zero external audio files.
 */
export class ArcadeAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private beamOsc: OscillatorNode | null = null;
  private beamLfo: OscillatorNode | null = null;
  private beamGain: GainNode | null = null;
  private beatIndex = 0;

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.28, this.ctx.currentTime, 0.02);
    }
    if (this.muted) this.stopBeam();
    return this.muted;
  }

  unlock(): void {
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : 0.28;
        this.masterGain.connect(this.ctx.destination);
        this.createNoiseBuffer();
      }
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
    } catch {
      // Ignore blocked audio contexts safely
    }
  }

  private createNoiseBuffer(): void {
    if (!this.ctx) return;
    const len = this.ctx.sampleRate * 0.6;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    // Slightly stepped LFSR-like arcade white noise
    let hold = 0;
    for (let i = 0; i < len; i++) {
      if (i % 3 === 0) hold = Math.random() * 2 - 1;
      data[i] = hold;
    }
    this.noiseBuffer = buf;
  }

  private tone(
    freq: number,
    startOffset: number,
    duration: number,
    volume: number,
    type: OscillatorType = 'square',
    endFreq?: number
  ): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const t0 = this.ctx.currentTime + startOffset;
    const t1 = t0 + duration;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, endFreq), t1);
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(volume, t0 + 0.004);
    g.gain.setValueAtTime(volume * 0.9, Math.max(t0 + 0.005, t1 - 0.02));
    g.gain.exponentialRampToValueAtTime(0.0001, t1);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(t0);
    osc.stop(t1 + 0.01);
  }

  private noise(
    startOffset: number,
    duration: number,
    volume: number,
    cutoffStart: number,
    cutoffEnd: number
  ): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const t0 = this.ctx.currentTime + startOffset;
    const t1 = t0 + duration;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(cutoffStart, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(80, cutoffEnd), t1);

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t1);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(t0);
    src.stop(t1 + 0.02);
  }

  /** Classic arcade coin-insert chime */
  playCoin(): void {
    this.unlock();
    this.tone(987.77, 0, 0.075, 0.28, 'square'); // B5
    this.tone(1318.51, 0.075, 0.28, 0.28, 'square'); // E6
  }

  /** Iconic Galaga-inspired opening fanfare (returns duration ~2.4s) */
  playStartTheme(): void {
    this.unlock();
    const lead: [number, number, number][] = [
      // [freq, start, dur]
      [523.25, 0.0, 0.1],
      [659.25, 0.12, 0.1],
      [783.99, 0.24, 0.1],
      [659.25, 0.36, 0.1],
      [1046.5, 0.48, 0.2],
      [987.77, 0.72, 0.1],
      [880.0, 0.84, 0.1],
      [783.99, 0.96, 0.22],
      [659.25, 1.24, 0.1],
      [783.99, 1.36, 0.1],
      [880.0, 1.48, 0.1],
      [987.77, 1.6, 0.12],
      [1046.5, 1.76, 0.34],
      [783.99, 2.14, 0.2],
      [1046.5, 2.38, 0.45],
    ];
    const bass: [number, number, number][] = [
      [130.81, 0.0, 0.42],
      [164.81, 0.48, 0.42],
      [196.0, 0.96, 0.42],
      [174.61, 1.44, 0.28],
      [196.0, 1.76, 0.56],
      [130.81, 2.38, 0.46],
    ];
    for (const [f, s, d] of lead) this.tone(f, s, d, 0.2, 'square');
    for (const [f, s, d] of bass) this.tone(f, s, d, 0.22, 'triangle');
  }

  /** Challenging stage start jingle */
  playChallengeIntro(): void {
    this.unlock();
    const notes: [number, number, number][] = [
      [587.33, 0.0, 0.11],
      [739.99, 0.13, 0.11],
      [880.0, 0.26, 0.11],
      [1174.66, 0.39, 0.22],
      [987.77, 0.65, 0.11],
      [880.0, 0.78, 0.11],
      [1174.66, 0.92, 0.34],
    ];
    for (const [f, s, d] of notes) this.tone(f, s, d, 0.22, 'square');
  }

  /** Pulsing heartbeat formation background bass */
  playHeartbeat(intense = false): void {
    const seq = intense ? [110, 98, 123.47, 98] : [92.5, 82.41];
    const f = seq[this.beatIndex % seq.length];
    this.beatIndex++;
    this.tone(f, 0, intense ? 0.075 : 0.09, intense ? 0.16 : 0.12, 'triangle', f * 0.88);
  }

  playShot(): void {
    this.tone(1180, 0, 0.065, 0.16, 'square', 340);
  }

  /** Metallic clink when hitting armored Green Boss Galaga (2 HP -> 1 HP) */
  playBossHit(): void {
    this.tone(1480, 0, 0.045, 0.22, 'square', 920);
    this.tone(2200, 0.025, 0.055, 0.18, 'triangle', 1100);
  }

  playEnemyKill(isBoss = false): void {
    if (isBoss) {
      this.tone(360, 0, 0.2, 0.24, 'sawtooth', 55);
      this.noise(0, 0.28, 0.32, 2200, 220);
    } else {
      this.tone(540, 0, 0.11, 0.18, 'square', 110);
      this.noise(0, 0.16, 0.24, 2400, 320);
    }
  }

  playPlayerExplosion(): void {
    this.noise(0, 0.62, 0.42, 1800, 110);
    this.tone(180, 0, 0.45, 0.26, 'sawtooth', 32);
    this.tone(120, 0.08, 0.5, 0.22, 'square', 28);
  }

  /** Descending arcade dive swoosh siren */
  playDiveLaunch(): void {
    this.tone(760, 0, 0.24, 0.12, 'triangle', 260);
    this.tone(520, 0.04, 0.2, 0.08, 'sine', 190);
  }

  playStageFlag(): void {
    this.tone(880, 0, 0.06, 0.18, 'square');
    this.tone(1320, 0.06, 0.09, 0.16, 'square');
  }

  playExtraLife(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    notes.forEach((f, i) => {
      this.tone(f, i * 0.085, 0.08, 0.24, 'square');
    });
  }

  playPerfectBonus(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1046.5, 1318.51, 1567.98];
    notes.forEach((f, i) => {
      this.tone(f, i * 0.095, 0.14, 0.24, 'square');
      this.tone(f / 2, i * 0.095, 0.14, 0.16, 'triangle');
    });
  }

  playMorphAlert(): void {
    this.tone(620, 0, 0.09, 0.18, 'square', 1120);
    this.tone(1120, 0.09, 0.09, 0.18, 'square', 620);
  }

  playBonusSquad(): void {
    this.tone(659.25, 0, 0.08, 0.22, 'square');
    this.tone(987.77, 0.08, 0.08, 0.22, 'square');
    this.tone(1318.51, 0.16, 0.18, 0.24, 'square');
  }

  playCaptureMelody(): void {
    const notes = [659.25, 622.25, 587.33, 554.37, 493.88, 466.16, 440, 392];
    notes.forEach((f, i) => {
      this.tone(f, i * 0.11, 0.12, 0.22, 'square');
    });
  }

  playRescueFanfare(): void {
    const notes = [523.25, 659.25, 783.99, 659.25, 1046.5, 1318.51];
    notes.forEach((f, i) => {
      this.tone(f, i * 0.09, 0.12, 0.24, 'square');
      this.tone(f * 0.5, i * 0.09, 0.12, 0.18, 'triangle');
    });
  }

  startBeam(): void {
    if (!this.ctx || !this.masterGain || this.muted || this.beamOsc) return;
    const t0 = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const lfoGain = this.ctx.createGain();
    const g = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(290, t0);
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(11, t0);
    lfoGain.gain.setValueAtTime(130, t0);

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(620, t0);
    filter.Q.setValueAtTime(2.5, t0);

    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(0.18, t0 + 0.1);

    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    osc.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);

    osc.start(t0);
    lfo.start(t0);

    this.beamOsc = osc;
    this.beamLfo = lfo;
    this.beamGain = g;
  }

  stopBeam(): void {
    try {
      if (this.beamGain && this.ctx) {
        this.beamGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.03);
      }
      if (this.beamOsc) {
        this.beamOsc.stop(this.ctx ? this.ctx.currentTime + 0.08 : 0);
        this.beamOsc.disconnect();
      }
      if (this.beamLfo) {
        this.beamLfo.stop(this.ctx ? this.ctx.currentTime + 0.08 : 0);
        this.beamLfo.disconnect();
      }
    } catch {
      // Safe cleanup
    }
    this.beamOsc = null;
    this.beamLfo = null;
    this.beamGain = null;
  }
}
