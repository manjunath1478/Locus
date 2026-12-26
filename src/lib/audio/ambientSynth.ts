export const sounds = ['Brown Noise', 'Soft Rain', 'Deep Focus Hum'] as const;
export function ambientSynth(sound: (typeof sounds)[number], enabled = false) {
  if (!enabled) return null;
  const ctx = new AudioContext();
  const gain = ctx.createGain();
  gain.gain.value = 0;
  gain.connect(ctx.destination);
  if (sound === 'Deep Focus Hum') {
    for (const hz of [108, 109.2, 216]) {
      const osc = ctx.createOscillator();
      osc.frequency.value = hz;
      osc.connect(gain);
      osc.start();
    }
  } else {
    const buffer = ctx.createBuffer(2, ctx.sampleRate * 8, ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      let last = 0;
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < data.length; i++) {
        const noise = Math.random() * 2 - 1;
        last = (last + 0.02 * noise) / 1.02;
        data[i] =
          sound === 'Brown Noise'
            ? last * 3.5
            : noise * (0.55 + 0.07 * Math.sin((4 * Math.PI * i) / data.length)) +
              (Math.random() < 0.0007 ? 0.33 : 0);
      }
    }
    const source = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter();
    source.buffer = buffer;
    source.loop = true;
    filter.type = 'lowpass';
    filter.frequency.value = sound === 'Soft Rain' ? 2600 : 740;
    source.connect(filter).connect(gain);
    source.start();
  }
  void ctx.resume();
  return {
    volume(v: number) {
      gain.gain.setTargetAtTime(
        Math.min(1, Math.max(0, v)) * (sound === 'Deep Focus Hum' ? 0.045 : 0.32),
        ctx.currentTime,
        0.025,
      );
    },
    close() {
      gain.disconnect();
      void ctx.close();
    },
  };
}
