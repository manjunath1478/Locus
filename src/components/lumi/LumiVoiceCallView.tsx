import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, MicOff, PhoneOff, SlidersHorizontal, Volume2 } from 'lucide-react';
import { MicVAD } from '@ricky0123/vad-web';
import { LumiAvatarStage } from '@/components/lumi/avatars/LumiAvatarStage';
import { isBrowserSpeechRecognitionAvailable } from '@/lib/lumi/voiceEngine';
import { cn } from '@/lib/utils';
import {
  useLumiPreferencesStore,
  type LumiVoiceSttEngine,
} from '@/stores/lumiPreferencesStore';
import type { LumiEventType } from '@/stores/useLumiPresenceStore';
import { type Pose } from './LumiAvatar';

type SpeechRecognitionCtor = new () => {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function peakAmplitude(samples: Float32Array): number {
  let max = 0;
  for (let i = 0; i < samples.length; i += 4) {
    const a = Math.abs(samples[i]);
    if (a > max) max = a;
  }
  return max;
}

function isLikelySelfEcho(heard: string, activeCaption: string): boolean {
  const normHeard = heard.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
  if (normHeard.length < 3) return true;
  const normCaption = activeCaption.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
  if (!normCaption) return false;
  if (normCaption.includes(normHeard)) return true;
  const heardWords = normHeard.split(/\s+/).filter(Boolean);
  if (heardWords.length <= 3) {
    const captionWords = new Set(normCaption.split(/\s+/).filter(Boolean));
    const overlap = heardWords.filter((w) => captionWords.has(w)).length;
    if (overlap >= heardWords.length) return true;
  }
  return false;
}

const VALID_PAUSE_OPTIONS = [600, 700, 900, 1200] as const;

export function LumiVoiceCallView(props: {
  state: string;
  pose: Pose;
  caption: string;
  engine: string;
  send: (text: string) => void;
  interrupt: () => void;
  end: () => void;
  listen: () => void;
}) {
  const p = useLumiPreferencesStore();
  const latest = useRef(props);
  latest.current = props;

  const [micActive, setMicActive] = useState(false);
  const [needsTapToStart, setNeedsTapToStart] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [hearingSpeech, setHearingSpeech] = useState(false);
  const [modelProgress, setModelProgress] = useState<number | null>(null);
  const [modelReady, setModelReady] = useState(false);
  const [error, setError] = useState('');
  const [muted, setMuted] = useState(false);
  const [captions, setCaptions] = useState(true);
  const [showAudioSettings, setShowAudioSettings] = useState(false);
  const [partial, setPartial] = useState('');
  const [level, setLevel] = useState(0);

  const vadRef = useRef<MicVAD | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const reqIdRef = useRef(0);
  const pcmFramesRef = useRef<Float32Array[]>([]);
  const recognitionRef = useRef<InstanceType<SpeechRecognitionCtor> | null>(null);
  const srSilenceTimerRef = useRef(0);
  const srRestartTimerRef = useRef(0);
  const srTranscriptRef = useRef('');
  const disposedRef = useRef(false);

  const rawPause = Math.min(Math.max(p.pause || 700, 600), 1200);
  const effectivePauseMs = VALID_PAUSE_OPTIONS.reduce((best, opt) =>
    Math.abs(opt - rawPause) < Math.abs(best - rawPause) ? opt : best,
  );
  const pauseMsRef = useRef<number>(effectivePauseMs);
  pauseMsRef.current = effectivePauseMs;

  const browserSrSupported = isBrowserSpeechRecognitionAvailable();
  const activeEngine: LumiVoiceSttEngine =
    browserSrSupported && p.voiceSttEngine !== 'moonshine' ? 'browser' : 'moonshine';

  const shouldListen =
    !muted &&
    !transcribing &&
    !needsTapToStart &&
    (props.state === 'listening' || props.state === 'speaking');

  const shouldListenRef = useRef(shouldListen);
  shouldListenRef.current = shouldListen;

  // Clear stale partial transcript once Lumi starts thinking or acting
  useEffect(() => {
    if (props.state === 'thinking' || props.state === 'acting') {
      setPartial('');
      setHearingSpeech(false);
    }
  }, [props.state]);

  const releaseAllMicHardware = useCallback(() => {
    window.clearTimeout(srSilenceTimerRef.current);
    window.clearTimeout(srRestartTimerRef.current);
    setMicActive(false);
    setHearingSpeech(false);
    setLevel(0);

    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }

    if (vadRef.current) {
      const vad = vadRef.current;
      vadRef.current = null;
      try {
        vad.pause();
        void vad.destroy();
      } catch {
        // ignore
      }
    }
    pcmFramesRef.current = [];
  }, []);

  // Lazily boot Moonshine Web Worker only when Moonshine Local is explicitly active
  useEffect(() => {
    if (activeEngine !== 'moonshine') return;
    if (!workerRef.current) {
      const worker = new Worker(
        new URL('../../workers/moonshineStt.worker.ts', import.meta.url),
        { type: 'module' },
      );
      worker.onmessage = (ev: MessageEvent) => {
        const msg = ev.data as {
          type?: string;
          progress?: number;
          text?: string;
          message?: string;
        };
        if (msg.type === 'progress' && typeof msg.progress === 'number') {
          setModelProgress(msg.progress);
        } else if (msg.type === 'ready') {
          setModelProgress(null);
          setModelReady(true);
        } else if (msg.type === 'result') {
          setTranscribing(false);
          const cleaned = (msg.text ?? '').trim();
          if (cleaned) {
            setPartial(cleaned);
            latest.current.send(cleaned);
          } else {
            latest.current.listen();
          }
        } else if (msg.type === 'error') {
          setTranscribing(false);
          setModelProgress(null);
          setError(msg.message || 'Local speech model error.');
        }
      };
      worker.postMessage({ type: 'init' });
      workerRef.current = worker;
    }
  }, [activeEngine]);

  const transcribePcm = useCallback((audio: Float32Array) => {
    if (audio.length < 4000 || peakAmplitude(audio) <= 0.01) {
      return;
    }
    if (!workerRef.current) return;
    setError('');
    setTranscribing(true);
    setHearingSpeech(false);
    const id = ++reqIdRef.current;
    const copy = new Float32Array(audio);
    workerRef.current.postMessage({ type: 'transcribe', id, audio: copy }, [
      copy.buffer,
    ]);
  }, []);

  // Manage Browser SpeechRecognition (with auto-restart + self-echo guard) or Silero VAD
  useEffect(() => {
    disposedRef.current = false;
    if (!shouldListen) {
      releaseAllMicHardware();
      return;
    }

    let cancelled = false;
    let permissionDenied = false;
    setError('');

    if (activeEngine === 'browser') {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setError('Browser speech recognition is unavailable here. Switch to Moonshine Local.');
        return;
      }

      const startRecognition = () => {
        if (cancelled || disposedRef.current || permissionDenied || !shouldListenRef.current) {
          return;
        }
        const sr = new Ctor();
        sr.lang = 'en-IN';
        sr.interimResults = true;
        sr.continuous = true;
        srTranscriptRef.current = '';
        recognitionRef.current = sr;
        setMicActive(true);

        sr.onresult = (event) => {
          let text = '';
          for (let i = 0; i < event.results.length; i += 1) {
            text += event.results[i][0]?.transcript ?? '';
          }
          const trimmed = text.trim();
          if (!trimmed) return;

          // Prevent laptop/phone speaker echo from interrupting Lumi with its own voice
          if (
            latest.current.state === 'speaking' &&
            isLikelySelfEcho(trimmed, latest.current.caption)
          ) {
            return;
          }

          srTranscriptRef.current = trimmed;
          setPartial(trimmed);
          setHearingSpeech(true);
          if (latest.current.state === 'speaking') {
            latest.current.interrupt();
          }
          window.clearTimeout(srSilenceTimerRef.current);
          srSilenceTimerRef.current = window.setTimeout(() => {
            const finalText = srTranscriptRef.current.trim();
            srTranscriptRef.current = '';
            setHearingSpeech(false);
            if (finalText) {
              try {
                sr.stop();
              } catch {
                // ignore
              }
              latest.current.send(finalText);
            }
          }, pauseMsRef.current);
        };

        sr.onerror = (ev) => {
          if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
            permissionDenied = true;
            setError('Microphone permission denied. Allow mic access in your browser.');
            setNeedsTapToStart(true);
          } else if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
            setError(`Speech recognition error: ${ev.error}`);
          }
        };

        sr.onend = () => {
          setHearingSpeech(false);
          if (recognitionRef.current === sr) {
            recognitionRef.current = null;
          }
          // Chrome automatically ends SpeechRecognition after ~10s of silence — restart cleanly
          if (!cancelled && !disposedRef.current && !permissionDenied && shouldListenRef.current) {
            window.clearTimeout(srRestartTimerRef.current);
            srRestartTimerRef.current = window.setTimeout(() => {
              startRecognition();
            }, 180);
          } else {
            setMicActive(false);
          }
        };

        try {
          sr.start();
        } catch {
          setMicActive(false);
          setNeedsTapToStart(true);
        }
      };

      startRecognition();

      return () => {
        cancelled = true;
        releaseAllMicHardware();
      };
    }

    // Moonshine + Silero VAD (@ricky0123/vad-web)
    void (async () => {
      try {
        const vad = await MicVAD.new({
          baseAssetPath: '/vad/',
          onnxWASMBasePath: '/vad/',
          redemptionMs: pauseMsRef.current,
          preSpeechPadMs: 300,
          minSpeechMs: 250,
          onSpeechStart: () => {
            if (cancelled || disposedRef.current) return;
            setHearingSpeech(true);
            pcmFramesRef.current = [];
            if (latest.current.state === 'speaking') {
              latest.current.interrupt();
            }
          },
          onFrameProcessed: (probs, frame) => {
            if (cancelled || disposedRef.current) return;
            const amp = peakAmplitude(frame);
            setLevel(Math.min(1, Math.max(probs.isSpeech * 0.7, amp * 3.5)));
            if (probs.isSpeech > 0.35 || pcmFramesRef.current.length > 0) {
              pcmFramesRef.current.push(new Float32Array(frame));
              if (pcmFramesRef.current.length > 400) {
                pcmFramesRef.current.shift();
              }
            }
          },
          onSpeechEnd: (audio) => {
            if (cancelled || disposedRef.current) return;
            setHearingSpeech(false);
            pcmFramesRef.current = [];
            transcribePcm(audio);
          },
        });

        if (cancelled || disposedRef.current) {
          vad.pause();
          void vad.destroy();
          return;
        }
        vadRef.current = vad;
        vad.start();
        setMicActive(true);
      } catch (err) {
        if (cancelled || disposedRef.current) return;
        const msg = err instanceof Error ? err.message : String(err);
        if (/notallowed|permission|denied/i.test(msg)) {
          setError('Microphone permission denied. Allow mic access and tap Start.');
          setNeedsTapToStart(true);
        } else {
          setError(`Mic / VAD unavailable: ${msg}`);
        }
      }
    })();

    return () => {
      cancelled = true;
      releaseAllMicHardware();
    };
  }, [activeEngine, effectivePauseMs, releaseAllMicHardware, shouldListen, transcribePcm]);

  useEffect(() => {
    return () => {
      disposedRef.current = true;
      releaseAllMicHardware();
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, [releaseAllMicHardware]);

  const eventOverride: LumiEventType | undefined =
    props.state === 'thinking' || props.state === 'acting' || transcribing
      ? 'ai_thinking'
      : props.state === 'speaking'
        ? 'ai_speaking'
        : undefined;

  const statusText = error
    ? error
    : modelProgress !== null && !modelReady && activeEngine === 'moonshine'
      ? `Loading local speech model… ${modelProgress}%`
      : transcribing
        ? 'Transcribing…'
        : props.state === 'thinking' || props.state === 'acting'
          ? 'Thinking…'
          : props.state === 'speaking'
            ? 'Speaking · tap orb or speak to interrupt'
            : muted
              ? 'Muted'
              : needsTapToStart
                ? 'Tap Start Listening to enable mic'
                : hearingSpeech
                  ? 'Hearing you…'
                  : micActive
                    ? 'Listening…'
                    : 'Tap orb to listen';

  const handleOrbTap = () => {
    if (props.state === 'speaking') {
      props.interrupt();
    } else if (needsTapToStart) {
      setNeedsTapToStart(false);
      setError('');
      props.listen();
    } else if (muted) {
      setMuted(false);
      props.listen();
    } else if (!micActive) {
      props.listen();
    }
  };

  return (
    <div
      data-testid="lumi-voice-call-view"
      className="flex flex-col items-center gap-3 py-2 text-center"
    >
      <div className="relative flex flex-col items-center">
        <button
          type="button"
          data-testid="lumi-voice-orb-btn"
          onClick={handleOrbTap}
          aria-label={props.state === 'speaking' ? 'Interrupt Lumi' : 'Activate Lumi listening'}
          className={cn(
            'rounded-full p-2 transition-transform duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-primary)] hover:scale-[1.03] active:scale-95',
            micActive && hearingSpeech && 'ring-2 ring-[var(--lumi-aura-primary)]',
          )}
          style={{
            transform: `scale(${1 + Math.min(0.14, level * 0.25)})`,
          }}
        >
          <LumiAvatarStage size="lg" eventOverride={eventOverride} />
        </button>
        <p
          data-testid="lumi-voice-status"
          className={cn(
            'mt-1 text-xs font-semibold',
            error ? 'text-rose-500' : 'text-[var(--text-primary)]',
          )}
        >
          {statusText}
        </p>
      </div>

      {needsTapToStart && (
        <button
          type="button"
          onClick={() => {
            setNeedsTapToStart(false);
            setError('');
            props.listen();
          }}
          className="rounded-full bg-[var(--accent-primary)] px-4 py-1.5 text-xs font-semibold text-white shadow-md hover:opacity-90"
        >
          Start Listening
        </button>
      )}

      {captions && (partial || props.caption) && (
        <div className="max-h-24 w-full overflow-y-auto rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-left text-xs text-[var(--text-secondary)]">
          {partial && (
            <p className="mb-1 font-medium text-[var(--accent-primary)]">You: {partial}</p>
          )}
          {props.caption && <p className="text-[var(--text-primary)]">{props.caption}</p>}
        </div>
      )}

      {/* Minimal Collapsible Voice Settings (only working controls) */}
      {showAudioSettings && (
        <div className="grid w-full grid-cols-2 gap-2 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/70 p-2.5 text-left text-[11px]">
          <label className="flex flex-col gap-0.5">
            <span className="text-[10px] text-[var(--text-muted)]">Speech Speed</span>
            <select
              aria-label="Speech speed"
              value={p.speechRate}
              onChange={(e) => p.setSpeechRate(Number(e.target.value))}
              className="h-7 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 text-[11px] text-[var(--text-primary)]"
            >
              <option value={1}>1.0x</option>
              <option value={1.1}>1.1x</option>
              <option value={1.25}>1.25x</option>
              <option value={1.5}>1.5x</option>
            </select>
          </label>

          <label className="flex flex-col gap-0.5">
            <span className="text-[10px] text-[var(--text-muted)]">Pause Delay</span>
            <select
              aria-label="Pause duration"
              value={effectivePauseMs}
              onChange={(e) => p.setPause(Number(e.target.value))}
              className="h-7 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 text-[11px] text-[var(--text-primary)]"
            >
              <option value={600}>0.6s (Snappy)</option>
              <option value={700}>0.7s (Default)</option>
              <option value={900}>0.9s (Balanced)</option>
              <option value={1200}>1.2s (Relaxed)</option>
            </select>
          </label>

          {browserSrSupported && (
            <label className="col-span-2 flex flex-col gap-0.5">
              <span className="text-[10px] text-[var(--text-muted)]">Speech Engine</span>
              <select
                aria-label="Voice Engine"
                value={activeEngine}
                onChange={(e) => p.setVoiceSttEngine(e.target.value as LumiVoiceSttEngine)}
                className="h-7 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 text-[11px] text-[var(--text-primary)]"
              >
                <option value="browser">Browser Instant (Fastest)</option>
                <option value="moonshine">Moonshine Local (Offline)</option>
              </select>
            </label>
          )}
        </div>
      )}

      {/* Clean Minimal Call Dock — uniform height, zero clutter */}
      <div className="flex w-full items-center justify-center gap-2 pt-1">
        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          aria-pressed={muted}
          className={cn(
            'inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-xs font-medium transition active:scale-95',
            muted
              ? 'border-rose-500/40 bg-rose-500/15 text-rose-500'
              : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-primary)]',
          )}
        >
          {muted ? <MicOff size={14} /> : <Mic size={14} />}
          {muted ? 'Unmute' : 'Mute'}
        </button>

        <button
          type="button"
          onClick={() => setCaptions((c) => !c)}
          aria-pressed={captions}
          aria-label={captions ? 'Hide captions' : 'Show captions'}
          className={cn(
            'inline-flex h-9 items-center gap-1 rounded-full border px-3 text-xs font-medium transition active:scale-95',
            captions
              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)]',
          )}
        >
          <Volume2 size={13} />
          CC
        </button>

        <button
          type="button"
          onClick={() => setShowAudioSettings((v) => !v)}
          aria-expanded={showAudioSettings}
          aria-label="Voice settings"
          title="Voice settings"
          className={cn(
            'inline-flex h-9 w-9 items-center justify-center rounded-full border transition active:scale-95',
            showAudioSettings
              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
          )}
        >
          <SlidersHorizontal size={14} />
        </button>

        <button
          type="button"
          onClick={() => {
            releaseAllMicHardware();
            props.end();
          }}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-rose-600 px-3.5 text-xs font-semibold text-white transition hover:bg-rose-700 active:scale-95"
        >
          <PhoneOff size={13} />
          End
        </button>
      </div>
    </div>
  );
}
