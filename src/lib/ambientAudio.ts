import {
  clampUnit,
  type AmbientChannelId,
  type FocusSoundscapeId,
} from '@/lib/musicUtils';

interface ChannelNodes {
  gainNode: GainNode;
  cleanup: () => void;
}

const RAMP_SECONDS = 0.14;

/**
 * Zero-dependency Web Audio API Procedural Ambient & Focus Soundscape Engine.
 * 100% offline, ₹0 bandwidth, zero audio file downloads.
 *
 * Synthesizes:
 * - 6 independently mixable ambient channels (rain, brown, pink, embers, breeze, café)
 * - 4 playable Focus Soundscape tracks (deep-work-drone, rain-thunder, binaural-alpha, temple-tanpura)
 */
class AmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private attachedMediaElements = new WeakMap<
    HTMLAudioElement,
    MediaElementAudioSourceNode
  >();
  private channels = new Map<AmbientChannelId, ChannelNodes>();
  private volumes: Record<AmbientChannelId, number> = {
    rain: 0,
    brown: 0,
    pink: 0,
    embers: 0,
    breeze: 0, cafe: 0,
  };
  private masterVolume = 0.75;
  private paused = false;

  // Dedicated playable Focus Soundscape track channel (for Unified Track Library)
  private soundscapeGain: GainNode | null = null;
  private activeSoundscapeId: FocusSoundscapeId | null = null;
  private activeSoundscapeCleanup: (() => void) | null = null;
  private soundscapeVolume = 0.7;
  private soundscapeMuted = false;
  private soundscapePlaying = false;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') {
      return null;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) {
      return null;
    }

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.76;
      this.analyser.connect(this.ctx.destination);

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(
        this.paused ? 0 : this.masterVolume,
        this.ctx.currentTime,
      );
      this.masterGain.connect(this.analyser);
    }

    if (this.ctx.state === 'suspended' && !this.paused) {
      void this.ctx.resume().catch(() => undefined);
    }

    return this.ctx;
  }

  private ensureChannel(channel: AmbientChannelId): ChannelNodes | null {
    const existing = this.channels.get(channel);
    if (existing) {
      return existing;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) {
      return null;
    }

    const created = this.buildChannelGraph(ctx, this.masterGain, channel);
    this.channels.set(channel, created);
    return created;
  }

  private buildChannelGraph(
    ctx: AudioContext,
    destination: GainNode,
    channel: AmbientChannelId,
  ): ChannelNodes {
    const sampleRate = ctx.sampleRate;
    const gainNode = ctx.createGain();
    gainNode.gain.setValueAtTime(0, ctx.currentTime);
    gainNode.connect(destination);

    switch (channel) {
      case 'rain': {
        // 4-second looping white noise buffer shaped into Monsoon Rain
        const bufferLen = sampleRate * 4;
        const buffer = ctx.createBuffer(2, bufferLen, sampleRate);
        for (let ch = 0; ch < 2; ch += 1) {
          const data = buffer.getChannelData(ch);
          for (let i = 0; i < bufferLen; i += 1) {
            data[i] = Math.random() * 2 - 1;
          }
        }

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;

        const highpass = ctx.createBiquadFilter();
        highpass.type = 'highpass';
        highpass.frequency.setValueAtTime(420, ctx.currentTime);

        const bandpass = ctx.createBiquadFilter();
        bandpass.type = 'bandpass';
        bandpass.frequency.setValueAtTime(1450, ctx.currentTime);
        bandpass.Q.setValueAtTime(0.65, ctx.currentTime);

        // Soft droplet swell LFO modulating filter frequency gently
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(0.18, ctx.currentTime);
        lfoGain.gain.setValueAtTime(340, ctx.currentTime);
        lfo.connect(lfoGain);
        lfoGain.connect(bandpass.frequency);

        // Secondary raindrop shimmer layer
        const dropletFilter = ctx.createBiquadFilter();
        dropletFilter.type = 'bandpass';
        dropletFilter.frequency.setValueAtTime(3800, ctx.currentTime);
        dropletFilter.Q.setValueAtTime(2.2, ctx.currentTime);

        const dropletGain = ctx.createGain();
        dropletGain.gain.setValueAtTime(0.18, ctx.currentTime);

        const trim = ctx.createGain();
        trim.gain.setValueAtTime(0.42, ctx.currentTime);

        source.connect(highpass);
        highpass.connect(bandpass);
        bandpass.connect(trim);

        source.connect(dropletFilter);
        dropletFilter.connect(dropletGain);
        dropletGain.connect(trim);

        trim.connect(gainNode);

        source.start();
        lfo.start();

        return {
          gainNode,
          cleanup: () => {
            try {
              source.stop();
              lfo.stop();
            } catch {
              // ignore already stopped
            }
            source.disconnect();
            lfo.disconnect();
            gainNode.disconnect();
          },
        };
      }

      case 'brown': {
        // Integrated Brownian noise buffer (deep warm rumble for intense focus)
        const bufferLen = sampleRate * 5;
        const buffer = ctx.createBuffer(2, bufferLen, sampleRate);
        for (let ch = 0; ch < 2; ch += 1) {
          const data = buffer.getChannelData(ch);
          let lastOut = 0;
          for (let i = 0; i < bufferLen; i += 1) {
            const white = Math.random() * 2 - 1;
            lastOut = (lastOut + 0.02 * white) / 1.02;
            data[i] = lastOut * 3.2;
          }
        }

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;

        const lowpass = ctx.createBiquadFilter();
        lowpass.type = 'lowpass';
        lowpass.frequency.setValueAtTime(360, ctx.currentTime);
        lowpass.Q.setValueAtTime(0.5, ctx.currentTime);

        const trim = ctx.createGain();
        trim.gain.setValueAtTime(0.6, ctx.currentTime);

        source.connect(lowpass);
        lowpass.connect(trim);
        trim.connect(gainNode);
        source.start();

        return {
          gainNode,
          cleanup: () => {
            try {
              source.stop();
            } catch {
              // ignore
            }
            source.disconnect();
            gainNode.disconnect();
          },
        };
      }

      case 'pink': {
        // Paul Kellet 7-pole Pink Noise filter (smooth 1/f roll-off)
        const bufferLen = sampleRate * 5;
        const buffer = ctx.createBuffer(2, bufferLen, sampleRate);
        for (let ch = 0; ch < 2; ch += 1) {
          const data = buffer.getChannelData(ch);
          let b0 = 0;
          let b1 = 0;
          let b2 = 0;
          let b3 = 0;
          let b4 = 0;
          let b5 = 0;
          let b6 = 0;
          for (let i = 0; i < bufferLen; i += 1) {
            const white = Math.random() * 2 - 1;
            b0 = 0.99886 * b0 + white * 0.0555179;
            b1 = 0.99332 * b1 + white * 0.0750759;
            b2 = 0.96900 * b2 + white * 0.1538520;
            b3 = 0.86650 * b3 + white * 0.3104856;
            b4 = 0.55000 * b4 + white * 0.5329522;
            b5 = -0.7616 * b5 - white * 0.0168980;
            data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
            b6 = white * 0.115926;
          }
        }

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;

        const gentleShelf = ctx.createBiquadFilter();
        gentleShelf.type = 'lowpass';
        gentleShelf.frequency.setValueAtTime(2400, ctx.currentTime);

        const trim = ctx.createGain();
        trim.gain.setValueAtTime(0.48, ctx.currentTime);

        source.connect(gentleShelf);
        gentleShelf.connect(trim);
        trim.connect(gainNode);
        source.start();

        return {
          gainNode,
          cleanup: () => {
            try {
              source.stop();
            } catch {
              // ignore
            }
            source.disconnect();
            gainNode.disconnect();
          },
        };
      }

      case 'embers': {
        // Warm low-pass hearth rumble + gentle randomized crackle impulses
        const bufferLen = sampleRate * 6;
        const rumbleBuffer = ctx.createBuffer(2, bufferLen, sampleRate);
        const crackleBuffer = ctx.createBuffer(2, bufferLen, sampleRate);

        for (let ch = 0; ch < 2; ch += 1) {
          const rumble = rumbleBuffer.getChannelData(ch);
          const crackle = crackleBuffer.getChannelData(ch);
          let last = 0;
          for (let i = 0; i < bufferLen; i += 1) {
            const white = Math.random() * 2 - 1;
            last = (last + 0.015 * white) / 1.015;
            rumble[i] = last * 3.6;

            // Sparse organic ember pop impulses
            if (Math.random() < 0.00055) {
              const amp = 0.35 + Math.random() * 0.65;
              const decay = Math.floor(sampleRate * (0.003 + Math.random() * 0.007));
              for (let k = 0; k < decay && i + k < bufferLen; k += 1) {
                crackle[i + k] +=
                  (Math.random() * 2 - 1) * amp * Math.exp(-k / (decay * 0.35));
              }
            }
          }
        }

        const rumbleSrc = ctx.createBufferSource();
        rumbleSrc.buffer = rumbleBuffer;
        rumbleSrc.loop = true;

        const rumbleFilter = ctx.createBiquadFilter();
        rumbleFilter.type = 'lowpass';
        rumbleFilter.frequency.setValueAtTime(160, ctx.currentTime);

        const crackleSrc = ctx.createBufferSource();
        crackleSrc.buffer = crackleBuffer;
        crackleSrc.loop = true;

        const crackleFilter = ctx.createBiquadFilter();
        crackleFilter.type = 'bandpass';
        crackleFilter.frequency.setValueAtTime(2400, ctx.currentTime);
        crackleFilter.Q.setValueAtTime(1.1, ctx.currentTime);

        const rumbleGain = ctx.createGain();
        rumbleGain.gain.setValueAtTime(0.55, ctx.currentTime);

        const crackleGain = ctx.createGain();
        crackleGain.gain.setValueAtTime(0.45, ctx.currentTime);

        rumbleSrc.connect(rumbleFilter);
        rumbleFilter.connect(rumbleGain);
        rumbleGain.connect(gainNode);

        crackleSrc.connect(crackleFilter);
        crackleFilter.connect(crackleGain);
        crackleGain.connect(gainNode);

        rumbleSrc.start();
        crackleSrc.start();

        return {
          gainNode,
          cleanup: () => {
            try {
              rumbleSrc.stop();
              crackleSrc.stop();
            } catch {
              // ignore
            }
            rumbleSrc.disconnect();
            crackleSrc.disconnect();
            gainNode.disconnect();
          },
        };
      }

      case 'cafe': {
        const source = ctx.createBufferSource();
        source.loop = true;
        source.connect(gainNode);
        const controller = new AbortController();
        void fetch(new URL('../assets/study/cafe.wav',import.meta.url), {signal:controller.signal})
          .then(response=>response.arrayBuffer())
          .then(bytes=>ctx.decodeAudioData(bytes))
          .then(buffer=>{
            if(controller.signal.aborted) return;
            source.buffer=buffer;
            source.start();
          }).catch(()=>{this.channels.delete('cafe');source.disconnect();gainNode.disconnect()});
        return {gainNode,cleanup:()=>{controller.abort();if(source.buffer) source.stop();source.disconnect();gainNode.disconnect()}};
      }
      case 'breeze':
      default: {
        // Slow LFO-swept lowpass wind
        const bufferLen = sampleRate * 5;
        const buffer = ctx.createBuffer(2, bufferLen, sampleRate);
        for (let ch = 0; ch < 2; ch += 1) {
          const data = buffer.getChannelData(ch);
          for (let i = 0; i < bufferLen; i += 1) {
            data[i] = Math.random() * 2 - 1;
          }
        }

        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.loop = true;

        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(520, ctx.currentTime);
        filter.Q.setValueAtTime(2.6, ctx.currentTime);

        // Slow 0.09Hz wind gust sweep
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(0.09, ctx.currentTime);
        lfoGain.gain.setValueAtTime(320, ctx.currentTime);
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);

        const trim = ctx.createGain();
        trim.gain.setValueAtTime(0.28, ctx.currentTime);

        source.connect(filter);
        filter.connect(trim);
        trim.connect(gainNode);

        source.start();
        lfo.start();

        return {
          gainNode,
          cleanup: () => {
            try {
              source.stop();
              lfo.stop();
            } catch {
              // ignore
            }
            source.disconnect();
            lfo.disconnect();
            gainNode.disconnect();
          },
        };
      }
    }
  }

  public setChannelVolume(channel: AmbientChannelId, volume: number): void {
    const clamped = clampUnit(volume);
    this.volumes[channel] = clamped;

    // Avoid creating an AudioContext if every channel is silent
    if (clamped <= 0.001 && !this.channels.has(channel)) {
      return;
    }

    const node = this.ensureChannel(channel);
    if (!node || !this.ctx) {
      return;
    }

    const now = this.ctx.currentTime;
    node.gainNode.gain.cancelScheduledValues(now);
    node.gainNode.gain.setValueAtTime(node.gainNode.gain.value, now);
    node.gainNode.gain.linearRampToValueAtTime(clamped, now + RAMP_SECONDS);

    if (clamped > 0.001 && !this.paused && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
  }

  public setMasterVolume(volume: number): void {
    const clamped = clampUnit(volume);
    this.masterVolume = clamped;

    if (!this.ctx || !this.masterGain) {
      return;
    }

    const now = this.ctx.currentTime;
    const target = this.paused ? 0 : clamped;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(target, now + RAMP_SECONDS);
  }

  public pauseAll(): void {
    this.paused = true;
    if (!this.ctx || !this.masterGain) {
      return;
    }
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(0, now + RAMP_SECONDS);
  }

  public resumeAll(): void {
    this.paused = false;
    const hasAnyActive = (Object.values(this.volumes) as number[]).some(
      (v) => v > 0.001,
    );
    if (!hasAnyActive) {
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) {
      return;
    }
    // Ensure any active channels initialized from restored state are built
    for (const [id, vol] of Object.entries(this.volumes) as [
      AmbientChannelId,
      number,
    ][]) {
      if (vol > 0.001) {
        const node = this.ensureChannel(id);
        if (node) {
          const now = ctx.currentTime;
          node.gainNode.gain.cancelScheduledValues(now);
          node.gainNode.gain.setValueAtTime(node.gainNode.gain.value, now);
          node.gainNode.gain.linearRampToValueAtTime(vol, now + RAMP_SECONDS);
        }
      }
    }

    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, now);
    this.masterGain.gain.linearRampToValueAtTime(
      this.masterVolume,
      now + RAMP_SECONDS,
    );
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
  }

  public getState(): {
    volumes: Record<AmbientChannelId, number>;
    masterVolume: number;
    paused: boolean;
  } {
    return {
      volumes: { ...this.volumes },
      masterVolume: this.masterVolume,
      paused: this.paused,
    };
  }

  /* ---------------------------------------------------------------------------
     4 Built-In Offline Focus Soundscapes (Playable as Tracks in Unified Queue)
     --------------------------------------------------------------------------- */

  private ensureSoundscapeBus(ctx: AudioContext): GainNode {
    if (!this.soundscapeGain) {
      this.soundscapeGain = ctx.createGain();
      this.soundscapeGain.gain.setValueAtTime(0, ctx.currentTime);
      this.soundscapeGain.connect(this.analyser ?? ctx.destination);
    }
    return this.soundscapeGain;
  }

  private buildSoundscapeGraph(
    ctx: AudioContext,
    destination: GainNode,
    id: FocusSoundscapeId,
  ): () => void {
    const now = ctx.currentTime;
    const stopFns: Array<() => void> = [];

    switch (id) {
      case 'deep-work-drone': {
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(340, now);
        filter.Q.setValueAtTime(1.1, now);

        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(0.08, now);
        lfoGain.gain.setValueAtTime(110, now);
        lfo.connect(lfoGain);
        lfoGain.connect(filter.frequency);
        lfo.start();
        stopFns.push(() => {
          try {
            lfo.stop();
          } catch {
            // ignore
          }
          lfo.disconnect();
        });

        const freqs = [55, 110, 110.6, 164.81];
        const gains = [0.22, 0.16, 0.14, 0.08];
        freqs.forEach((f, idx) => {
          const osc = ctx.createOscillator();
          osc.type = idx === 0 ? 'sine' : 'triangle';
          osc.frequency.setValueAtTime(f, now);
          const g = ctx.createGain();
          g.gain.setValueAtTime(gains[idx] ?? 0.1, now);
          osc.connect(g);
          g.connect(filter);
          osc.start();
          stopFns.push(() => {
            try {
              osc.stop();
            } catch {
              // ignore
            }
            osc.disconnect();
            g.disconnect();
          });
        });

        filter.connect(destination);
        stopFns.push(() => filter.disconnect());
        break;
      }

      case 'rain-thunder': {
        const sr = ctx.sampleRate;
        const len = sr * 5;
        const rainBuf = ctx.createBuffer(2, len, sr);
        const thunderBuf = ctx.createBuffer(2, len, sr);
        for (let ch = 0; ch < 2; ch += 1) {
          const r = rainBuf.getChannelData(ch);
          const t = thunderBuf.getChannelData(ch);
          let brown = 0;
          for (let i = 0; i < len; i += 1) {
            const w = Math.random() * 2 - 1;
            r[i] = w;
            brown = (brown + 0.014 * w) / 1.014;
            t[i] = brown * 4.2;
          }
        }

        const rainSrc = ctx.createBufferSource();
        rainSrc.buffer = rainBuf;
        rainSrc.loop = true;
        const rainBp = ctx.createBiquadFilter();
        rainBp.type = 'bandpass';
        rainBp.frequency.setValueAtTime(1600, now);
        rainBp.Q.setValueAtTime(0.6, now);
        const rainGain = ctx.createGain();
        rainGain.gain.setValueAtTime(0.32, now);
        rainSrc.connect(rainBp);
        rainBp.connect(rainGain);
        rainGain.connect(destination);
        rainSrc.start();

        const thunderSrc = ctx.createBufferSource();
        thunderSrc.buffer = thunderBuf;
        thunderSrc.loop = true;
        const thunderLp = ctx.createBiquadFilter();
        thunderLp.type = 'lowpass';
        thunderLp.frequency.setValueAtTime(110, now);
        const thunderGain = ctx.createGain();
        thunderGain.gain.setValueAtTime(0.36, now);

        const swell = ctx.createOscillator();
        const swellGain = ctx.createGain();
        swell.type = 'sine';
        swell.frequency.setValueAtTime(0.11, now);
        swellGain.gain.setValueAtTime(0.24, now);
        swell.connect(swellGain);
        swellGain.connect(thunderGain.gain);
        swell.start();

        thunderSrc.connect(thunderLp);
        thunderLp.connect(thunderGain);
        thunderGain.connect(destination);
        thunderSrc.start();

        stopFns.push(() => {
          try {
            rainSrc.stop();
            thunderSrc.stop();
            swell.stop();
          } catch {
            // ignore
          }
          rainSrc.disconnect();
          thunderSrc.disconnect();
          swell.disconnect();
          rainGain.disconnect();
          thunderGain.disconnect();
        });
        break;
      }

      case 'binaural-alpha': {
        // True stereo 10Hz Alpha binaural beat: 200Hz left ear, 210Hz right ear
        const merger = ctx.createChannelMerger(2);
        const leftOsc = ctx.createOscillator();
        const rightOsc = ctx.createOscillator();
        leftOsc.type = 'sine';
        rightOsc.type = 'sine';
        leftOsc.frequency.setValueAtTime(200, now);
        rightOsc.frequency.setValueAtTime(210, now);

        const leftGain = ctx.createGain();
        const rightGain = ctx.createGain();
        leftGain.gain.setValueAtTime(0.22, now);
        rightGain.gain.setValueAtTime(0.22, now);

        leftOsc.connect(leftGain);
        rightOsc.connect(rightGain);
        leftGain.connect(merger, 0, 0);
        rightGain.connect(merger, 0, 1);

        // Soft grounding warm pad at 100Hz
        const padOsc = ctx.createOscillator();
        padOsc.type = 'sine';
        padOsc.frequency.setValueAtTime(100, now);
        const padGain = ctx.createGain();
        padGain.gain.setValueAtTime(0.08, now);
        padOsc.connect(padGain);
        padGain.connect(destination);

        merger.connect(destination);
        leftOsc.start();
        rightOsc.start();
        padOsc.start();

        stopFns.push(() => {
          try {
            leftOsc.stop();
            rightOsc.stop();
            padOsc.stop();
          } catch {
            // ignore
          }
          leftOsc.disconnect();
          rightOsc.disconnect();
          padOsc.disconnect();
          merger.disconnect();
          padGain.disconnect();
        });
        break;
      }

      case 'temple-tanpura':
      default: {
        // Meditative Indian Tanpura Sa-Pa-Sa-Sa harmonic bed (C# / ~138.6Hz root)
        const formant = ctx.createBiquadFilter();
        formant.type = 'bandpass';
        formant.frequency.setValueAtTime(520, now);
        formant.Q.setValueAtTime(1.4, now);

        const lowBed = ctx.createBiquadFilter();
        lowBed.type = 'lowpass';
        lowBed.frequency.setValueAtTime(920, now);

        const strings = [
          { freq: 138.59, type: 'sawtooth' as OscillatorType, gain: 0.08, lfoHz: 0.21 },
          { freq: 207.65, type: 'triangle' as OscillatorType, gain: 0.12, lfoHz: 0.17 },
          { freq: 277.18, type: 'sawtooth' as OscillatorType, gain: 0.07, lfoHz: 0.25 },
          { freq: 69.3, type: 'sine' as OscillatorType, gain: 0.18, lfoHz: 0.13 },
        ];

        strings.forEach((s) => {
          const osc = ctx.createOscillator();
          osc.type = s.type;
          osc.frequency.setValueAtTime(s.freq, now);

          const g = ctx.createGain();
          g.gain.setValueAtTime(s.gain, now);

          const lfo = ctx.createOscillator();
          const lfoG = ctx.createGain();
          lfo.type = 'sine';
          lfo.frequency.setValueAtTime(s.lfoHz, now);
          lfoG.gain.setValueAtTime(s.gain * 0.32, now);
          lfo.connect(lfoG);
          lfoG.connect(g.gain);

          osc.connect(g);
          g.connect(formant);
          g.connect(lowBed);
          osc.start();
          lfo.start();

          stopFns.push(() => {
            try {
              osc.stop();
              lfo.stop();
            } catch {
              // ignore
            }
            osc.disconnect();
            lfo.disconnect();
            g.disconnect();
          });
        });

        const formantGain = ctx.createGain();
        formantGain.gain.setValueAtTime(0.42, now);
        formant.connect(formantGain);
        formantGain.connect(destination);

        const bedGain = ctx.createGain();
        bedGain.gain.setValueAtTime(0.58, now);
        lowBed.connect(bedGain);
        bedGain.connect(destination);

        stopFns.push(() => {
          formant.disconnect();
          lowBed.disconnect();
          formantGain.disconnect();
          bedGain.disconnect();
        });
        break;
      }
    }

    return () => {
      for (const fn of stopFns) {
        fn();
      }
    };
  }

  public playSoundscape(
    id: FocusSoundscapeId,
    volume?: number,
    muted?: boolean,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (volume !== undefined) this.soundscapeVolume = clampUnit(volume);
    if (muted !== undefined) this.soundscapeMuted = muted;

    const bus = this.ensureSoundscapeBus(ctx);

    if (this.activeSoundscapeId !== id) {
      this.activeSoundscapeCleanup?.();
      this.activeSoundscapeCleanup = this.buildSoundscapeGraph(ctx, bus, id);
      this.activeSoundscapeId = id;
    }

    this.soundscapePlaying = true;
    const targetGain = this.soundscapeMuted ? 0 : this.soundscapeVolume;
    const now = ctx.currentTime;
    bus.gain.cancelScheduledValues(now);
    bus.gain.setValueAtTime(bus.gain.value, now);
    bus.gain.linearRampToValueAtTime(targetGain, now + RAMP_SECONDS);

    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
  }

  public pauseSoundscape(): void {
    this.soundscapePlaying = false;
    if (!this.ctx || !this.soundscapeGain) return;
    const now = this.ctx.currentTime;
    this.soundscapeGain.gain.cancelScheduledValues(now);
    this.soundscapeGain.gain.setValueAtTime(this.soundscapeGain.gain.value, now);
    this.soundscapeGain.gain.linearRampToValueAtTime(0, now + RAMP_SECONDS);
  }

  public setSoundscapeVolume(volume: number): void {
    this.soundscapeVolume = clampUnit(volume);
    if (!this.ctx || !this.soundscapeGain || !this.soundscapePlaying) return;
    const target = this.soundscapeMuted ? 0 : this.soundscapeVolume;
    const now = this.ctx.currentTime;
    this.soundscapeGain.gain.cancelScheduledValues(now);
    this.soundscapeGain.gain.setValueAtTime(this.soundscapeGain.gain.value, now);
    this.soundscapeGain.gain.linearRampToValueAtTime(target, now + RAMP_SECONDS);
  }

  public setSoundscapeMuted(muted: boolean): void {
    this.soundscapeMuted = muted;
    if (!this.ctx || !this.soundscapeGain || !this.soundscapePlaying) return;
    const target = muted ? 0 : this.soundscapeVolume;
    const now = this.ctx.currentTime;
    this.soundscapeGain.gain.cancelScheduledValues(now);
    this.soundscapeGain.gain.setValueAtTime(this.soundscapeGain.gain.value, now);
    this.soundscapeGain.gain.linearRampToValueAtTime(target, now + RAMP_SECONDS);
  }

  /**
   * Connects a same-origin or blob HTMLAudioElement to the shared AnalyserNode
   * so uploaded local tracks drive live FFT waveform sync without interrupting playback.
   */
  public attachMediaElement(audioEl: HTMLAudioElement): void {
    if (!audioEl || this.attachedMediaElements.has(audioEl)) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.analyser) return;
    try {
      const source = ctx.createMediaElementSource(audioEl);
      source.connect(this.analyser);
      this.attachedMediaElements.set(audioEl, source);
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => undefined);
      }
    } catch {
      // Safely ignore if element is already tapped or browser restricts media source
    }
  }

  public getFrequencyBinCount(): number {
    return this.analyser?.frequencyBinCount ?? 64;
  }

  /**
   * Populates `target` with live FFT magnitude bins (0..255).
   * Returns `true` when the Web Audio graph is running and producing data.
   */
  public readFrequencyData(target: Uint8Array<ArrayBuffer>): boolean {
    if (!this.ctx || !this.analyser || this.ctx.state !== 'running') {
      return false;
    }
    this.analyser.getByteFrequencyData(target);
    return true;
  }
}

export const ambientAudio = new AmbientAudioEngine();
