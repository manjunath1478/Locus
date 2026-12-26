import type { ThemeId } from '@/types/database';

export type SfxCue = 'switch' | 'complete' | 'tap' | 'milestone';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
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

  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
  }

  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => undefined);
  }

  return sharedAudioCtx;
}

function scheduleTone(
  ctx: AudioContext,
  options: {
    freq: number;
    endFreq?: number;
    type?: OscillatorType;
    startOffset?: number;
    duration: number;
    gain: number;
  },
): void {
  const now = ctx.currentTime + (options.startOffset ?? 0);
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();

  osc.type = options.type ?? 'sine';
  osc.frequency.setValueAtTime(options.freq, now);
  if (options.endFreq !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(
      Math.max(20, options.endFreq),
      now + options.duration,
    );
  }

  amp.gain.setValueAtTime(0.0001, now);
  amp.gain.exponentialRampToValueAtTime(options.gain, now + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + options.duration);

  osc.connect(amp);
  amp.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + options.duration + 0.02);
}

/**
 * Pure offline Web Audio API synthesizer (0 KB network downloads).
 * 100% Silent UI: all interaction clicks ('tap', 'switch', 'complete') are strict no-ops.
 * Intentional audio only plays for Pomodoro / study timer completion ('milestone').
 */
export function playThemeSfx(
  themeId: ThemeId,
  cue: SfxCue = 'switch',
  enabled = true,
): boolean {
  if (cue !== 'milestone') {
    return false;
  }
  if (!enabled) {
    return false;
  }

  const ctx = getAudioContext();
  if (!ctx) {
    return false;
  }

  const scale = 1.2;

  // Celebratory rising fifth + octave harmonic tail for Pomodoro milestones
  scheduleTone(ctx, {
    freq: 523.25,
    type: 'sine',
    startOffset: 0.12,
    duration: 0.45,
    gain: 0.055,
  });
  scheduleTone(ctx, {
    freq: 783.99,
    type: 'triangle',
    startOffset: 0.22,
    duration: 0.55,
    gain: 0.045,
  });
  scheduleTone(ctx, {
    freq: 1046.5,
    type: 'sine',
    startOffset: 0.34,
    duration: 0.7,
    gain: 0.035,
  });

  switch (themeId) {
    case 'baahubali': {
      // Deep resonant royal brass gong
      scheduleTone(ctx, {
        freq: 146.83,
        endFreq: 142,
        type: 'triangle',
        duration: 0.55,
        gain: 0.09 * scale,
      });
      scheduleTone(ctx, {
        freq: 293.66,
        endFreq: 288,
        type: 'sine',
        startOffset: 0.01,
        duration: 0.42,
        gain: 0.045 * scale,
      });
      scheduleTone(ctx, {
        freq: 440,
        type: 'sine',
        startOffset: 0.02,
        duration: 0.28,
        gain: 0.02 * scale,
      });
      break;
    }

    case 'rrr': {
      // Sharp dual-tone fire & water kinetic pulse
      scheduleTone(ctx, {
        freq: 330,
        endFreq: 494,
        type: 'sawtooth',
        duration: 0.14,
        gain: 0.032 * scale,
      });
      scheduleTone(ctx, {
        freq: 523.25,
        endFreq: 659.25,
        type: 'sine',
        startOffset: 0.075,
        duration: 0.22,
        gain: 0.06 * scale,
      });
      break;
    }

    case 'kgf': {
      // Metallic anvil-strike resonance
      scheduleTone(ctx, {
        freq: 880,
        endFreq: 860,
        type: 'square',
        duration: 0.09,
        gain: 0.026 * scale,
      });
      scheduleTone(ctx, {
        freq: 1318.5,
        endFreq: 1295,
        type: 'triangle',
        duration: 0.36,
        gain: 0.045 * scale,
      });
      scheduleTone(ctx, {
        freq: 220,
        endFreq: 196,
        type: 'sine',
        duration: 0.3,
        gain: 0.05 * scale,
      });
      break;
    }

    case 'ramayana': {
      // Soft harmonic temple bell
      scheduleTone(ctx, {
        freq: 528,
        type: 'sine',
        duration: 0.65,
        gain: 0.065 * scale,
      });
      scheduleTone(ctx, {
        freq: 1056,
        type: 'sine',
        startOffset: 0.005,
        duration: 0.48,
        gain: 0.03 * scale,
      });
      scheduleTone(ctx, {
        freq: 1584,
        type: 'sine',
        startOffset: 0.01,
        duration: 0.3,
        gain: 0.014 * scale,
      });
      break;
    }

    case 'cricket': {
      // Crisp willow-bat leather knock
      scheduleTone(ctx, {
        freq: 420,
        endFreq: 140,
        type: 'triangle',
        duration: 0.075,
        gain: 0.11 * scale,
      });
      scheduleTone(ctx, {
        freq: 920,
        endFreq: 310,
        type: 'sine',
        startOffset: 0.004,
        duration: 0.055,
        gain: 0.05 * scale,
      });
      break;
    }

    case 'spiderman': {
      // Crisp synthetic web-zip sweep (580Hz -> 1240Hz, 90ms)
      scheduleTone(ctx, {
        freq: 580,
        endFreq: 1240,
        type: 'triangle',
        duration: 0.09,
        gain: 0.085 * scale,
      });
      scheduleTone(ctx, {
        freq: 1160,
        endFreq: 1860,
        type: 'sine',
        startOffset: 0.015,
        duration: 0.075,
        gain: 0.032 * scale,
      });
      break;
    }

    case 'avengers': {
      // Clean Stark repulsor power-up harmonic (240Hz -> 680Hz, 140ms)
      scheduleTone(ctx, {
        freq: 240,
        endFreq: 680,
        type: 'sine',
        duration: 0.14,
        gain: 0.085 * scale,
      });
      scheduleTone(ctx, {
        freq: 480,
        endFreq: 1360,
        type: 'triangle',
        startOffset: 0.012,
        duration: 0.128,
        gain: 0.032 * scale,
      });
      break;
    }

    case 'custom':
    case 'default':
    default: {
      // Crisp frosted glass tap chime
      scheduleTone(ctx, {
        freq: 784,
        endFreq: 784,
        type: 'sine',
        duration: 0.24,
        gain: 0.055 * scale,
      });
      scheduleTone(ctx, {
        freq: 1174.66,
        type: 'triangle',
        startOffset: 0.025,
        duration: 0.2,
        gain: 0.025 * scale,
      });
      break;
    }
  }

  return true;
}
