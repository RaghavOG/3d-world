/**
 * Web Audio API Procedural Sound Synthesizer
 * Zero audio files to download. Synthesizes physical, combat, and vehicle engine sounds on the fly.
 */

class SoundEngine {
  private ctx: AudioContext | null = null;
  public enabled: boolean = true;

  // Car Engine Oscillator & Filter (Graceful fallback)
  private engineOsc: OscillatorNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  public isCarMuted: boolean = false;
  private isEngineRunning: boolean = false;

  // Decoded Audio Buffers & Looping Nodes
  private accelAudioBuffer: AudioBuffer | null = null;
  private brakeAudioBuffer: AudioBuffer | null = null;
  private tehelkaKickBuffer: AudioBuffer | null = null;
  private isLoadingAudio: boolean = false;
  private audioBuffersLoaded: boolean = false;
  private audioLoadAttempted: boolean = false;
  private engineSourceNode: AudioBufferSourceNode | null = null;
  private engineBufferGain: GainNode | null = null;
  private lastBrakePlayTime: number = 0;
  public recentSfx: string[] = [];

  private recordSfx(name: string) {
    this.recentSfx.push(name);
    if (this.recentSfx.length > 30) this.recentSfx.shift();
  }

  constructor() {
    if (typeof window !== 'undefined') {
      (window as unknown as { __irayaSoundEngine?: SoundEngine }).__irayaSoundEngine = this;
      const unlockAudio = () => {
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        if (!this.audioBuffersLoaded && !this.isLoadingAudio) {
          this.loadAudioAssets();
        }
      };
      window.addEventListener('pointerdown', unlockAudio, { passive: true, once: true });
      window.addEventListener('keydown', unlockAudio, { passive: true, once: true });
    }
  }

  private async loadAudioAssets() {
    if (this.isLoadingAudio || this.audioBuffersLoaded || this.audioLoadAttempted) return;
    this.isLoadingAudio = true;
    this.audioLoadAttempted = true;
    this.ensureAudioContext();
    if (!this.ctx) {
      this.isLoadingAudio = false;
      return;
    }

    const loadBuffer = async (url: string): Promise<AudioBuffer | null> => {
      try {
        const res = await fetch(url);
        if (!res.ok) return null;
        const arrayBuf = await res.arrayBuffer();
        if (!this.ctx) return null;

        return await new Promise<AudioBuffer>((resolve, reject) => {
          const promise = this.ctx!.decodeAudioData(
            arrayBuf,
            (buf) => resolve(buf),
            (err) => reject(err)
          );
          if (promise && typeof promise.then === 'function') {
            promise.then(resolve).catch(reject);
          }
        });
      } catch (err) {
        console.warn(`[SoundEngine] Could not load audio from ${url}:`, err);
        return null;
      }
    };

    try {
      const [accelBuf, brakeBuf, tehelkaBuf] = await Promise.all([
        loadBuffer('/assets/audio/veh_accel.mp3'),
        loadBuffer('/assets/audio/veh_brake.mp3'),
        loadBuffer('/assets/audio/tehelka-omlette.mp3'),
      ]);

      this.accelAudioBuffer = accelBuf;
      this.brakeAudioBuffer = brakeBuf;
      this.tehelkaKickBuffer = tehelkaBuf;
      this.audioBuffersLoaded = true;

      // If car engine was already started before audio assets finished decoding, spin up audio buffer source
      if (this.isEngineRunning && !this.engineSourceNode && this.accelAudioBuffer) {
        this.startBufferEngine();
      }
    } catch (e) {
      console.warn('[SoundEngine] Error decoding vehicle audio assets:', e);
    } finally {
      this.isLoadingAudio = false;
    }
  }

  public toggleCarMute(): boolean {
    this.isCarMuted = !this.isCarMuted;
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.isCarMuted) {
        if (this.engineGain) this.engineGain.gain.setValueAtTime(0, now);
        if (this.engineBufferGain) this.engineBufferGain.gain.setValueAtTime(0, now);
        if (this.screechGain) this.screechGain.gain.setValueAtTime(0, now);
      } else {
        if (this.engineBufferGain) {
          this.engineBufferGain.gain.setValueAtTime(0.12, now);
        } else if (this.engineGain) {
          this.engineGain.gain.setValueAtTime(0.07, now);
        }
      }
    }
    return this.isCarMuted;
  }

  public setCarMuted(muted: boolean) {
    this.isCarMuted = muted;
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.isCarMuted) {
        if (this.engineGain) this.engineGain.gain.setValueAtTime(0, now);
        if (this.engineBufferGain) this.engineBufferGain.gain.setValueAtTime(0, now);
        if (this.screechGain) this.screechGain.gain.setValueAtTime(0, now);
      } else {
        if (this.engineBufferGain) {
          this.engineBufferGain.gain.setValueAtTime(0.12, now);
        } else if (this.engineGain) {
          this.engineGain.gain.setValueAtTime(0.07, now);
        }
      }
    }
  }

  private ensureAudioContext() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private initContext() {
    this.ensureAudioContext();
    if (!this.audioBuffersLoaded && !this.isLoadingAudio && !this.audioLoadAttempted) {
      this.loadAudioAssets();
    }
  }

  public playPlace(symbol: 'X' | 'O') {
    if (!this.enabled) return;
    this.initContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = symbol === 'X' ? 'triangle' : 'sine';
    const freq = symbol === 'X' ? 440 : 587.33;

    osc.frequency.setValueAtTime(freq * 1.5, now);
    osc.frequency.exponentialRampToValueAtTime(freq, now + 0.08);

    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.12);
    this.playThud(0.05, 120);
  }

  public playThud(volume: number = 0.15, frequency: number = 100) {
    if (!this.enabled) return;
    this.initContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(frequency, now);
    osc.frequency.exponentialRampToValueAtTime(30, now + 0.08);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playHover() {
    if (!this.enabled) return;
    this.initContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(1100, now + 0.03);

    gain.gain.setValueAtTime(0.04, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.03);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.03);
  }

  public playWin() {
    if (!this.enabled) return;
    this.initContext();
    if (!this.ctx) return;

    const notes = [523.25, 659.25, 783.99, 1046.50];
    notes.forEach((freq, i) => {
      if (!this.ctx) return;
      const now = this.ctx.currentTime + i * 0.09;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.2, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.35);
    });
  }

  public playDraw() {
    if (!this.enabled) return;
    this.initContext();
    if (!this.ctx) return;

    const notes = [392.00, 369.99, 349.23];
    notes.forEach((freq, i) => {
      if (!this.ctx) return;
      const now = this.ctx.currentTime + i * 0.12;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.25);
    });
  }

  // --- COMBAT SFX ---
  public playWhoosh() {
    this.playPunchWhoosh();
  }

  public playPunchWhoosh() {
    if (!this.enabled) return;
    this.initContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(80, now + 0.08);

    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playPunchHit() {
    if (!this.enabled) return;
    this.initContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.12);

    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playTehelkaKick() {
    this.recordSfx('tehelka-kick');
    if (!this.enabled) return;
    this.initContext();
    if (!this.ctx) return;

    if (this.tehelkaKickBuffer) {
      try {
        const now = this.ctx.currentTime;
        // Play only the opening "Yeh le!" phrase (0.00s -> 0.72s) of tehelka-omlette.mp3
        const clipDuration = Math.min(0.72, this.tehelkaKickBuffer.duration);
        const source = this.ctx.createBufferSource();
        source.buffer = this.tehelkaKickBuffer;

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.85, now);
        if (clipDuration > 0.1) {
          gain.gain.setValueAtTime(0.85, now + clipDuration - 0.08);
          gain.gain.exponentialRampToValueAtTime(0.001, now + clipDuration);
        }

        source.connect(gain);
        gain.connect(this.ctx.destination);
        source.start(now, 0, clipDuration);
        return;
      } catch (err) {
        console.warn('[SoundEngine] playTehelkaKick error:', err);
      }
    }

    // Fallback kick whoosh if buffer is still decoding
    this.playPunchWhoosh();
  }

  public playKickHit() {
    this.recordSfx('kick-hit');
    if (!this.enabled) return;
    this.initContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(30, now + 0.16);

    gain.gain.setValueAtTime(0.4, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.18);
  }

  public playBlockHit() {
    if (!this.enabled) return;
    this.initContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'square';
    osc.frequency.setValueAtTime(120, now);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.08);

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playFinisherSlam() {
    if (!this.enabled) return;
    this.initContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(20, now + 0.4);

    gain.gain.setValueAtTime(0.6, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.45);
  }

  public playRingBell() {
    if (!this.enabled) return;
    this.initContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    [1200, 2400].forEach((freq) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.3, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now);
      osc.stop(now + 0.8);
    });
  }

  // --- VEHICLE & ENGINE SFX ---

  private startBufferEngine() {
    if (!this.ctx || !this.accelAudioBuffer || this.engineSourceNode) return;
    try {
      const now = this.ctx.currentTime;
      const source = this.ctx.createBufferSource();
      source.buffer = this.accelAudioBuffer;
      source.loop = true;
      source.playbackRate.setValueAtTime(0.7, now);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(this.isCarMuted ? 0 : 0.1, now);

      source.connect(gain);
      gain.connect(this.ctx.destination);
      source.start(now);

      this.engineSourceNode = source;
      this.engineBufferGain = gain;

      // When audio buffer is active, silence the oscillator fallback
      if (this.engineGain) {
        this.engineGain.gain.setTargetAtTime(0, now, 0.05);
      }
    } catch (err) {
      console.warn('[SoundEngine] startBufferEngine error:', err);
    }
  }

  public startCarEngine() {
    this.isEngineRunning = true;
    if (!this.enabled || this.isCarMuted) return;
    this.initContext();
    if (!this.ctx) return;

    // 1. If high-fidelity audio buffer is already loaded, start looping buffer
    if (this.accelAudioBuffer && !this.engineSourceNode) {
      this.startBufferEngine();
    }

    // 2. Synthesizer oscillator setup (graceful fallback when audio not yet loaded)
    if (!this.engineOsc) {
      const now = this.ctx.currentTime;
      this.engineOsc = this.ctx.createOscillator();
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineGain = this.ctx.createGain();

      // Warm deep rumble using triangle wave + lowpass filter
      this.engineOsc.type = 'triangle';
      this.engineOsc.frequency.setValueAtTime(36, now);

      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.setValueAtTime(160, now);

      // If buffer is playing, keep oscillator gain at 0; otherwise use 0.065
      const initialOscGain = this.engineSourceNode ? 0 : (this.isCarMuted ? 0 : 0.065);
      this.engineGain.gain.setValueAtTime(initialOscGain, now);

      this.engineOsc.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);

      this.engineOsc.start(now);
    }
  }

  public updateCarEngine(throttleRatio: number, speedRatio?: number) {
    let throttle = throttleRatio;
    let speed = speedRatio;
    if (speed === undefined) {
      // Backwards-compatibility when called with single arg (speedRatio)
      speed = throttleRatio;
      throttle = speed > 0.05 ? 1.0 : 0.0;
    }

    throttle = Math.max(0, Math.min(1.0, throttle));
    speed = Math.max(0, Math.min(1.5, speed));

    if (!this.enabled || this.isCarMuted) {
      if (this.engineGain && this.ctx) {
        this.engineGain.gain.setValueAtTime(0, this.ctx.currentTime);
      }
      if (this.engineBufferGain && this.ctx) {
        this.engineBufferGain.gain.setValueAtTime(0, this.ctx.currentTime);
      }
      return;
    }
    if (!this.ctx) return;

    // Lazily spin up buffer engine once asset finishes decoding
    if (this.isEngineRunning && this.accelAudioBuffer && !this.engineSourceNode) {
      this.startBufferEngine();
    }

    // High-fidelity audio sample playback:
    if (this.engineSourceNode && this.engineBufferGain) {
      // Dynamic playback rate modulated by vehicle speed/acceleration (0.6x idle to 1.8x pitch at top speed)
      const targetRate = 0.6 + speed * 0.95 + throttle * 0.25;
      const clampedRate = Math.max(0.6, Math.min(1.8, targetRate));
      this.engineSourceNode.playbackRate.setTargetAtTime(clampedRate, this.ctx.currentTime, 0.06);

      // Smooth gain scaled with speed and throttle (idle 0.08, up to 0.26)
      const targetGain = 0.08 + speed * 0.12 + throttle * 0.06;
      this.engineBufferGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.06);

      // Silence synthesizer oscillator fallback
      if (this.engineGain) {
        this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.06);
      }
    } else if (this.engineOsc && this.engineFilter && this.engineGain) {
      // Procedural synthesizer fallback
      const targetFreq = 36 + speed * 85;
      const targetFilterFreq = 160 + speed * 280;
      this.engineOsc.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.08);
      this.engineFilter.frequency.setTargetAtTime(targetFilterFreq, this.ctx.currentTime, 0.08);
      this.engineGain.gain.setTargetAtTime(0.035 + speed * 0.035, this.ctx.currentTime, 0.08);
    }
  }

  public stopCarEngine() {
    this.isEngineRunning = false;
    if (this.ctx) {
      const now = this.ctx.currentTime;
      if (this.engineBufferGain) {
        this.engineBufferGain.gain.setTargetAtTime(0.001, now, 0.08);
      }
      if (this.engineGain) {
        this.engineGain.gain.setTargetAtTime(0.001, now, 0.08);
      }

      const sourceToStop = this.engineSourceNode;
      const bufferGainToDisconnect = this.engineBufferGain;
      const oscToStop = this.engineOsc;
      const filterToDisconnect = this.engineFilter;
      const oscGainToDisconnect = this.engineGain;

      this.engineSourceNode = null;
      this.engineBufferGain = null;
      this.engineOsc = null;
      this.engineFilter = null;
      this.engineGain = null;

      setTimeout(() => {
        try {
          sourceToStop?.stop();
          sourceToStop?.disconnect();
          bufferGainToDisconnect?.disconnect();
        } catch {}
        try {
          oscToStop?.stop();
          oscToStop?.disconnect();
          filterToDisconnect?.disconnect();
          oscGainToDisconnect?.disconnect();
        } catch {}
      }, 120);
    }
  }

  // --- TIRE BRAKE SOUND ---
  public playTireBrakeSound(volume: number = 0.3) {
    if (!this.enabled || this.isCarMuted) return;
    this.initContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    // Debounce rapid frame calls
    if (now - this.lastBrakePlayTime < 0.22) return;
    this.lastBrakePlayTime = now;

    if (this.brakeAudioBuffer) {
      try {
        const source = this.ctx.createBufferSource();
        source.buffer = this.brakeAudioBuffer;
        source.playbackRate.setValueAtTime(0.95 + Math.random() * 0.1, now);

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(volume, now);

        const duration = Math.min(1.2, this.brakeAudioBuffer.duration);
        gain.gain.setValueAtTime(volume, now + duration * 0.65);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

        source.connect(gain);
        gain.connect(this.ctx.destination);
        source.start(now);
        source.stop(now + duration);
      } catch (err) {
        console.warn('[SoundEngine] playTireBrakeSound error:', err);
      }
    } else {
      // Fallback procedural screech if audio buffer not loaded yet
      this.setTireScreech(true);
      setTimeout(() => this.setTireScreech(false), 200);
    }
  }

  // --- DRIFT TIRE SCREECH ---
  private screechOsc: OscillatorNode | null = null;
  private screechGain: GainNode | null = null;

  public setTireScreech(active: boolean) {
    if (!this.enabled || this.isCarMuted) {
      if (this.screechGain && this.ctx) {
        this.screechGain.gain.setValueAtTime(0, this.ctx.currentTime);
      }
      return;
    }
    this.initContext();
    if (!this.ctx) return;

    if (active) {
      if (!this.screechOsc) {
        const now = this.ctx.currentTime;
        this.screechOsc = this.ctx.createOscillator();
        const filter = this.ctx.createBiquadFilter();
        this.screechGain = this.ctx.createGain();

        this.screechOsc.type = 'sawtooth';
        this.screechOsc.frequency.setValueAtTime(740, now);

        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(820, now);
        filter.Q.setValueAtTime(3.5, now);

        this.screechGain.gain.setValueAtTime(0.04, now);

        this.screechOsc.connect(filter);
        filter.connect(this.screechGain);
        this.screechGain.connect(this.ctx.destination);
        this.screechOsc.start(now);
      }
    } else {
      if (this.screechOsc && this.ctx) {
        this.screechGain?.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.05);
        setTimeout(() => {
          this.screechOsc?.stop();
          this.screechOsc?.disconnect();
          this.screechOsc = null;
          this.screechGain = null;
        }, 60);
      }
    }
  }

  public playCarHonk(style: 'classic' | 'cyber' | 'siren' = 'classic') {
    if (!this.enabled) return;
    this.initContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const freqs =
      style === 'siren' ? [680, 920] : style === 'cyber' ? [440, 660, 880] : [340, 420];
    freqs.forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = style === 'cyber' ? 'sawtooth' : style === 'siren' ? 'square' : 'triangle';
      const startAt = style === 'siren' ? now + idx * 0.14 : now;
      const dur = style === 'siren' ? 0.14 : 0.32;
      osc.frequency.setValueAtTime(freq, startAt);
      gain.gain.setValueAtTime(style === 'siren' ? 0.12 : 0.18, startAt);
      gain.gain.exponentialRampToValueAtTime(0.001, startAt + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(startAt);
      osc.stop(startAt + dur);
    });
  }

  public playOrbCollect() {
    if (!this.enabled) return;
    this.initContext();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    [587.33, 880, 1174.66].forEach((freq, idx) => {
      if (!this.ctx) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);
      gain.gain.setValueAtTime(0.14, now + idx * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + 0.18);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.18);
    });
  }
}

export const soundEngine = new SoundEngine();
