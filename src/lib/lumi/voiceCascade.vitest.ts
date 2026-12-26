import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useLumiPreferencesStore } from '@/stores/lumiPreferencesStore';
import { cancelVoice, speakCascade } from './voiceEngine';
import { speakWithPiperPack } from './piperVoiceEngine';
import { speakWithSarvam } from './sarvamTts';

vi.mock('./piperVoiceEngine', () => ({
  speakWithPiperPack: vi.fn(),
  stopPiperAudio: vi.fn(),
}));
vi.mock('./sarvamTts', () => ({
  speakWithSarvam: vi.fn(),
  stopSarvamAudio: vi.fn(),
}));

const native = { cancel: vi.fn(), speak: vi.fn(), getVoices: () => [] };
const options = {
  displayText: 'One step.',
  langKey: 'en' as const,
  onEnd: vi.fn(),
  onEngine: vi.fn(),
  onNotice: vi.fn(),
};

beforeEach(() => {
  vi.stubGlobal('window', { speechSynthesis: native });
  vi.stubGlobal('SpeechSynthesisUtterance', class {});
  vi.mocked(speakWithSarvam).mockResolvedValue(false);
});
afterEach(() => {
  cancelVoice();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
  useLumiPreferencesStore.setState({ engine: 'Auto' });
});

it('waits for offline playback to end after Sarvam declines a turn', async () => {
  let finish = () => {};
  vi.mocked(speakWithPiperPack).mockImplementation(async (_text, _lang, _rate, _signal, start) => {
    start();
    await new Promise<void>((resolve) => { finish = resolve });
  });
  const turn = speakCascade(options);
  await vi.waitFor(() => expect(options.onEngine).toHaveBeenCalledWith('Offline'));
  expect(options.onEnd).not.toHaveBeenCalled();
  finish();
  expect(await turn).toBe('piper');
  expect(options.onEnd).toHaveBeenCalledTimes(1);
  expect(native.speak).not.toHaveBeenCalled();
});

it('reports an offline failure without using another engine in explicit mode', async () => {
  useLumiPreferencesStore.setState({ engine: 'Offline' });
  vi.mocked(speakWithPiperPack).mockRejectedValue(new Error('WASM unavailable'));
  expect(await speakCascade(options)).toBe('none');
  expect(options.onNotice).toHaveBeenCalledWith(expect.stringContaining('WASM unavailable'));
  expect(speakWithSarvam).not.toHaveBeenCalled();
  expect(native.speak).not.toHaveBeenCalled();
});

it('does not fall through to Piper after an interrupted cloud request', async () => {
  const turn = speakCascade(options);
  cancelVoice();
  expect(await turn).toBe('none');
  expect(speakWithPiperPack).not.toHaveBeenCalled();
  expect(options.onEnd).not.toHaveBeenCalled();
});

it('can finish three native turns and interrupt the fourth without a stale callback', async () => {
  useLumiPreferencesStore.setState({ engine: 'Browser' });
  for (let i = 0; i < 3; i++) {
    const turn = speakCascade(options);
    const utterance = native.speak.mock.calls[i][0];
    utterance.onstart();
    utterance.onend();
    expect(await turn).toBe('native');
  }
  const last = speakCascade(options);
  cancelVoice();
  await last;
  expect(options.onEnd).toHaveBeenCalledTimes(3);
  expect(speakWithSarvam).not.toHaveBeenCalled();
  expect(speakWithPiperPack).not.toHaveBeenCalled();
});
