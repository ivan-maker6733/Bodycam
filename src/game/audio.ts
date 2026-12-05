import { WeaponId } from './types';

export class ProceduralAudioEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private masterGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbSend: GainNode | null = null;
  private clipperNode: WaveShaperNode | null = null;
  private muted = false;
  private lastBreathAt = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.78;
        this.masterGain.connect(this.ctx.destination);

        // Bodycam microphone soft-clipping curve for authentic raw transient saturation
        this.clipperNode = this.ctx.createWaveShaper();
        const curve = new Float32Array(256);
        for (let i = 0; i < 256; i++) {
          const x = (i * 2) / 256 - 1;
          curve[i] = Math.tanh(x * 2.4);
        }
        this.clipperNode.curve = curve;
        this.clipperNode.connect(this.masterGain);

        // Dry concrete CQB room impulse response (1.15s early slapbacks + damped tail)
        const sr = this.ctx.sampleRate;
        const irLen = Math.floor(sr * 1.15);
        const irBuffer = this.ctx.createBuffer(2, irLen, sr);
        for (let ch = 0; ch < 2; ch++) {
          const chData = irBuffer.getChannelData(ch);
          for (let i = 0; i < irLen; i++) {
            const t = i / sr;
            const decay = Math.exp(-t * 5.2);
            chData[i] = (Math.random() * 2 - 1) * decay * 0.42;
          }
          // Distinct hard concrete early wall slapbacks
          for (const tapMs of [28, 62, 108, 174]) {
            const idx = Math.min(irLen - 1, Math.floor((tapMs / 1000) * sr) + ch * 19);
            chData[idx] += 0.65;
          }
        }
        this.reverbNode = this.ctx.createConvolver();
        this.reverbNode.buffer = irBuffer;
        this.reverbSend = this.ctx.createGain();
        this.reverbSend.gain.value = 0.44;
        this.reverbSend.connect(this.reverbNode);
        this.reverbNode.connect(this.masterGain);

        // 1.5s white noise buffer
        const len = Math.floor(sr * 1.5);
        this.noiseBuffer = this.ctx.createBuffer(1, len, sr);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < len; i++) {
          data[i] = Math.random() * 2 - 1;
        }
      }
      const state = this.ctx.state as string;
      if (state === 'suspended' || state === 'interrupted') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch {
      return null;
    }
  }

  public unlock() {
    this.ensureContext();
  }

  public setMuted(mute: boolean) {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.78, this.ctx.currentTime, 0.02);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public playGunshot(weaponId: WeaponId, distanceAttenuation = 1.0) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.clipperNode || !this.reverbSend || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const pitchJitter = 0.93 + Math.random() * 0.14;
    const vol = Math.max(0.08, Math.min(1.0, distanceAttenuation));

    // 1. Raw, clipped dry indoor gunshot crack
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime((weaponId === 'm4a1' ? 5200 : 3900) * pitchJitter, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + (weaponId === 'm4a1' ? 0.2 : 0.13));

    const blastGain = ctx.createGain();
    blastGain.gain.setValueAtTime(1.15 * vol, now);
    blastGain.gain.exponentialRampToValueAtTime(0.001, now + (weaponId === 'm4a1' ? 0.21 : 0.14));

    noise.connect(filter);
    filter.connect(blastGain);
    blastGain.connect(this.clipperNode);
    blastGain.connect(this.reverbSend);

    noise.start(now);
    noise.stop(now + 0.26);

    // 2. Chamber snap & chest sub-punch
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime((weaponId === 'm4a1' ? 190 : 225) * pitchJitter, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.085);

    const punchGain = ctx.createGain();
    punchGain.gain.setValueAtTime(0.75 * vol, now);
    punchGain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    osc.connect(punchGain);
    punchGain.connect(this.clipperNode);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playFootstep(sprinting: boolean, crouching: boolean, onGlass = false) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;

    const now = ctx.currentTime;
    const vol = crouching ? 0.09 : sprinting ? 0.34 : 0.2;
    const pitch = 0.9 + Math.random() * 0.2;

    // Concrete grit scuffle
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 760 * pitch;
    filter.Q.value = 1.5;

    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.085);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    if (this.reverbSend) g.connect(this.reverbSend);
    src.start(now);
    src.stop(now + 0.095);

    // Boot heel thud
    const thud = ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(102 * pitch, now);
    thud.frequency.exponentialRampToValueAtTime(36, now + 0.065);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(vol * 0.85, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.072);
    thud.connect(tg);
    tg.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.08);

    // Crunchy crystalline shards on broken glass floor zones
    if (onGlass) {
      const shardCount = sprinting ? 5 : 3;
      for (let i = 0; i < shardCount; i++) {
        const t = now + i * (0.016 + Math.random() * 0.018);
        const gSrc = ctx.createBufferSource();
        gSrc.buffer = this.noiseBuffer;
        const hp = ctx.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.value = 2800 + Math.random() * 3800;
        hp.Q.value = 3.2;

        const gg = ctx.createGain();
        gg.gain.setValueAtTime(vol * (0.55 + Math.random() * 0.45), t);
        gg.gain.exponentialRampToValueAtTime(0.001, t + 0.032);

        gSrc.connect(hp);
        hp.connect(gg);
        gg.connect(this.masterGain);
        if (this.reverbSend) gg.connect(this.reverbSend);
        gSrc.start(t);
        gSrc.stop(t + 0.04);
      }
    }

    // Subtle tactical gear & plate-carrier rattle on stride
    this.playGearRattle(sprinting ? 0.75 : crouching ? 0.25 : 0.45);
  }

  public playGearRattle(intensity = 0.5) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const amp = Math.max(0.03, Math.min(0.2, intensity * 0.14));

    // Cordura vest rub
    const rub = ctx.createBufferSource();
    rub.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1350 + Math.random() * 350;
    bp.Q.value = 2.0;
    const rg = ctx.createGain();
    rg.gain.setValueAtTime(amp * 0.7, now);
    rg.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    rub.connect(bp);
    bp.connect(rg);
    rg.connect(this.masterGain);
    rub.start(now);
    rub.stop(now + 0.1);

    // Metallic rifle sling / buckle clink
    const clink = ctx.createOscillator();
    clink.type = 'triangle';
    clink.frequency.setValueAtTime(3400 + Math.random() * 900, now + 0.015);
    clink.frequency.exponentialRampToValueAtTime(1600, now + 0.042);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(amp * 0.32, now + 0.015);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.048);
    clink.connect(cg);
    cg.connect(this.masterGain);
    clink.start(now + 0.015);
    clink.stop(now + 0.052);
  }

  public playDryClick() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(2900, now);
    osc.frequency.exponentialRampToValueAtTime(950, now + 0.022);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  public playReloadSequence(totalDurationSec: number) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const playClick = (
      offsetSec: number,
      freqStart: number,
      freqEnd: number,
      dur: number,
      gainAmt: number,
    ) => {
      const t = ctx.currentTime + offsetSec;
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freqStart, t);
      osc.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 1850;
      const g = ctx.createGain();
      g.gain.setValueAtTime(gainAmt, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(hp);
      hp.connect(g);
      g.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + dur + 0.01);
    };

    playClick(0.08, 1200, 480, 0.055, 0.28);
    playClick(totalDurationSec * 0.48, 720, 1550, 0.075, 0.34);
    playClick(totalDurationSec * 0.78, 1900, 760, 0.09, 0.42);
    this.playGearRattle(0.6);
  }

  public playToggleClick(high = true) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(high ? 2400 : 1700, now);
    osc.frequency.exponentialRampToValueAtTime(900, now + 0.025);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.028);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.03);
  }

  public playBreath(intensity: number) {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    if (now - this.lastBreathAt < 0.75) return;
    this.lastBreathAt = now;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(540, now);
    bp.frequency.linearRampToValueAtTime(320, now + 0.44);
    bp.Q.value = 2.4;

    const g = ctx.createGain();
    const peak = Math.min(0.26, 0.09 + intensity * 0.16);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.14);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.48);

    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.5);
  }

  public playHitMarker(isKill: boolean) {
    // Realistic muted kinetic thud rather than arcade beep
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = isKill ? 950 : 650;
    const g = ctx.createGain();
    g.gain.setValueAtTime(isKill ? 0.22 : 0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + 0.07);
  }

  public playIncomingImpact() {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(135, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.16);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.38, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }
}
