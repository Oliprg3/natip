/**
 * Procedural Web Audio synthesizer for BreathLab 3D.
 * Produces real-time filtered airflow sound modulated by airflow rate,
 * tactile rubber/putty foley, cycle completion chimes, and victory/defeat stings.
 */
export class BreathAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private airflowGain: GainNode | null = null;
  private airflowFilter: BiquadFilterNode | null = null;
  private unlocked = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.airflowGain && this.ctx) {
      this.airflowGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    if (!this.unlocked && this.ctx) {
      this.setupAirflowLoop();
      this.unlocked = true;
    }
  }

  private setupAirflowLoop(): void {
    if (!this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    // Pink-ish noise for natural rushing air through a tube
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.11;
    }

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 520;
    filter.Q.value = 1.4;

    const gain = this.ctx.createGain();
    gain.gain.value = 0;

    source.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    source.start();

    this.airflowFilter = filter;
    this.airflowGain = gain;
  }

  public updateAirflow(airflowMlPerSec: number, sealLeakActive: boolean, active: boolean): void {
    if (!this.ctx || !this.airflowGain || !this.airflowFilter) return;
    const now = this.ctx.currentTime;

    if (this.muted || !active) {
      this.airflowGain.gain.setTargetAtTime(0, now, 0.05);
      return;
    }

    const speed = Math.min(1, Math.abs(airflowMlPerSec) / 650);
    const targetGain = speed > 0.03 ? (sealLeakActive ? speed * 0.14 : speed * 0.19) : 0;
    const targetFreq =
      airflowMlPerSec >= 0
        ? 420 + speed * 720 // Inhale: crisp higher pitch
        : 290 + speed * 420; // Exhale: warmer lower pitch

    this.airflowGain.gain.setTargetAtTime(targetGain, now, 0.06);
    this.airflowFilter.frequency.setTargetAtTime(
      sealLeakActive ? 1450 : targetFreq,
      now,
      0.08
    );
  }

  public silenceLoop(): void {
    if (!this.ctx || !this.airflowGain) return;
    this.airflowGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
  }

  public playCycleChime(stage: number): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const base = 523.25 * (1 + (stage - 1) * 0.12);
    this.playTone(base, now, 0.14, 'triangle', 0.12);
    this.playTone(base * 1.25, now + 0.08, 0.22, 'sine', 0.1);
  }

  public playResealPop(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.09);
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playLeakWarning(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.playTone(340, now, 0.12, 'sawtooth', 0.07);
    this.playTone(255, now + 0.13, 0.18, 'sawtooth', 0.07);
  }

  public playVictory(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this.playTone(freq, now + i * 0.09, 0.28, 'triangle', 0.13);
    });
  }

  public playDefeat(): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = [329.63, 277.18, 220.0];
    notes.forEach((freq, i) => {
      this.playTone(freq, now + i * 0.13, 0.3, 'sawtooth', 0.08);
    });
  }

  private playTone(
    freq: number,
    startTime: number,
    duration: number,
    type: OscillatorType,
    volume: number
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }

  public dispose(): void {
    this.silenceLoop();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
