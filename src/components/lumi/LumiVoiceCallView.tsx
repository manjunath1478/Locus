import { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, MicOff, PhoneOff, Send, Volume2 } from 'lucide-react';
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
  const [ptt, setPtt] = useState(false);
  const [held, setHeld] = useState(false);
  const [captions, setCaptions] = useState(true);
  const [partial, setPartial] = useState('');
  const [level, setLevel] = useState(0);

  const vadRef = useRef<MicVAD | null>(null);
  const workerRef = useRef<Worker | null>(null);
  const reqIdRef = useRef(0);
  const pcmFramesRef = useRef<Float32Array[]>([]);
  const recognitionRef = useRef<InstanceType<SpeechRecognitionCtor> | null>(null);
  const srSilenceTimerRef = useRef(0);
  const srTranscriptRef = useRef('');
  const disposedRef = useRef(false);
  const pauseMsRef = useRef(p.pause || 1500);
  pauseMsRef.current = p.pause || 1500;

  const browserSrSupported = isBrowserSpeechRecognitionAvailable();
  const activeEngine: LumiVoiceSttEngine =
    p.voiceSttEngine === 'browser' && browserSrSupported ? 'browser' : 'moonshine';

  const shouldListen =
    !muted &&
    !transcribing &&
    !needsTapToStart &&
    ((props.state === 'listening' && (!ptt || held)) ||
      (props.state === 'speaking' && !ptt));

  const releaseAllMicHardware = useCallback(() => {
    window.clearTimeout(srSilenceTimerRef.current);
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

  // Lazily boot Moonshine Web Worker when Moonshine Local is selected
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
          } else if (latest.current.state === 'listening') {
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

  // Manage Silero VAD or Browser SpeechRecognition lifecycle strictly
  useEffect(() => {
    disposedRef.current = false;
    if (!shouldListen) {
      releaseAllMicHardware();
      return;
    }

    let cancelled = false;
    setError('');

    if (activeEngine === 'browser') {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        setError('Browser SpeechRecognition is unavailable here. Switch to Moonshine Local.');
        return;
      }
      const sr = new Ctor();
      sr.lang = 'en-US';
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
        srTranscriptRef.current = trimmed;
        setPartial(trimmed);
        setHearingSpeech(Boolean(trimmed));
        if (trimmed && latest.current.state === 'speaking') {
          latest.current.interrupt();
        }
        window.clearTimeout(srSilenceTimerRef.current);
        if (trimmed) {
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
        }
      };

      sr.onerror = (ev) => {
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setError('Microphone permission denied. Allow mic access in your browser.');
          setNeedsTapToStart(true);
        } else if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
          setError(`Speech recognition error: ${ev.error}`);
        }
      };

      sr.onend = () => {
        setMicActive(false);
        setHearingSpeech(false);
      };

      try {
        sr.start();
      } catch {
        setNeedsTapToStart(true);
      }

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
  }, [activeEngine, p.pause, releaseAllMicHardware, shouldListen, transcribePcm]);

  useEffect(() => {
    return () => {
      disposedRef.current = true;
      releaseAllMicHardware();
      workerRef.current?.terminate();
      workerRef.current = null;
    };
  }, [releaseAllMicHardware]);

  const handleManualSend = () => {
    if (activeEngine === 'browser') {
      const txt = (srTranscriptRef.current || partial).trim();
      if (txt) {
        srTranscriptRef.current = '';
        setPartial('');
        releaseAllMicHardware();
        latest.current.send(txt);
      }
      return;
    }

    const frames = pcmFramesRef.current;
    if (!frames.length) return;
    const total = frames.reduce((acc, f) => acc + f.length, 0);
    const merged = new Float32Array(total);
    let offset = 0;
    for (const f of frames) {
      merged.set(f, offset);
      offset += f.length;
    }
    pcmFramesRef.current = [];
    transcribePcm(merged);
  };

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
            ? 'Speaking · speak to interrupt'
            : muted
              ? 'Muted'
              : needsTapToStart
                ? 'Tap Start Listening to enable mic'
                : hearingSpeech
                  ? 'Hearing you…'
                  : micActive
                    ? 'Listening…'
                    : 'Mic standby';

  return (
    <div
      data-testid="lumi-voice-call-view"
      className="flex flex-col items-center gap-3 py-2 text-center"
    >
      <div className="relative flex flex-col items-center">
        <div
          className={cn(
            'rounded-full p-2 transition-transform duration-150',
            micActive && hearingSpeech && 'ring-2 ring-[var(--lumi-aura-primary)]',
          )}
          style={{
            transform: `scale(${1 + Math.min(0.14, level * 0.25)})`,
          }}
        >
          <LumiAvatarStage
            size="lg"
            eventOverride={eventOverride}
            auraId={props.pose === 'speaking' ? undefined : undefined}
          />
        </div>
        <p
          data-testid="lumi-voice-status"
          className={cn(
            'mt-1 text-xs font-semibold',
            error ? 'text-rose-500' : 'text-[var(--text-primary)]',
          )}
        >
          {statusText}
        </p>
        <p className="text-[10px] text-[var(--text-muted)]">
          {activeEngine === 'moonshine' ? 'Moonshine Local (Free)' : 'Browser Instant'}
          {p.kokoroEnabled ? ' · Kokoro AI' : props.engine ? ` · ${props.engine}` : ''}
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

      {/* English-Only Voice Controls */}
      <div className="grid w-full grid-cols-2 gap-1.5 text-left text-[11px]">
        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] text-[var(--text-muted)]">Voice Engine</span>
          <select
            aria-label="Voice Engine"
            value={activeEngine}
            onChange={(e) => p.setVoiceSttEngine(e.target.value as LumiVoiceSttEngine)}
            className="h-7 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 text-[11px] text-[var(--text-primary)]"
          >
            <option value="moonshine">Moonshine Local (Free)</option>
            {browserSrSupported && <option value="browser">Browser Instant</option>}
          </select>
        </label>

        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] text-[var(--text-muted)]">Pause</span>
          <select
            aria-label="Pause duration"
            value={p.pause}
            onChange={(e) => p.setPause(Number(e.target.value))}
            className="h-7 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 text-[11px] text-[var(--text-primary)]"
          >
            <option value={1000}>1.0s</option>
            <option value={1500}>1.5s</option>
            <option value={2000}>2.0s</option>
          </select>
        </label>

        <label className="flex flex-col gap-0.5">
          <span className="text-[10px] text-[var(--text-muted)]">Speed</span>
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

        <div className="flex flex-col gap-0.5">
          <span className="text-[10px] text-[var(--text-muted)]">Speaker</span>
          <button
            type="button"
            aria-pressed={p.kokoroEnabled}
            onClick={() => p.setKokoroEnabled(!p.kokoroEnabled)}
            className={cn(
              'h-7 rounded-locus-xs border px-2 text-[11px] font-medium transition',
              p.kokoroEnabled
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-input)] text-[var(--text-secondary)]',
            )}
          >
            {p.kokoroEnabled ? 'Kokoro AI (On)' : 'Kokoro AI (Off)'}
          </button>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex w-full flex-wrap items-center justify-center gap-1.5 pt-1">
        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          aria-pressed={muted}
          className={cn(
            'inline-flex h-8 items-center gap-1 rounded-full border px-3 text-xs font-medium transition',
            muted
              ? 'border-rose-500/40 bg-rose-500/15 text-rose-500'
              : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-primary)]',
          )}
        >
          {muted ? <MicOff size={13} /> : <Mic size={13} />}
          {muted ? 'Unmute' : 'Mute'}
        </button>

        <button
          type="button"
          onClick={() => setPtt((v) => !v)}
          className="inline-flex h-8 items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          {ptt ? 'Push-to-talk' : 'Hands-free'}
        </button>

        {ptt && (
          <button
            type="button"
            onPointerDown={() => setHeld(true)}
            onPointerUp={() => setHeld(false)}
            onPointerLeave={() => setHeld(false)}
            className="inline-flex h-8 items-center rounded-full bg-[var(--accent-primary)] px-3 text-xs font-semibold text-white"
          >
            Hold to Speak
          </button>
        )}

        <button
          type="button"
          onClick={() => setCaptions((c) => !c)}
          aria-pressed={captions}
          className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 text-xs font-medium text-[var(--text-secondary)]"
        >
          <Volume2 size={12} />
          {captions ? 'CC On' : 'CC Off'}
        </button>

        <button
          type="button"
          onClick={handleManualSend}
          disabled={transcribing}
          className="inline-flex h-8 items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 text-xs font-semibold text-[var(--accent-primary)] disabled:opacity-40"
        >
          <Send size={12} />
          Send
        </button>

        <button
          type="button"
          onClick={() => {
            releaseAllMicHardware();
            props.end();
          }}
          className="inline-flex h-8 items-center gap-1 rounded-full bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700"
        >
          <PhoneOff size={12} />
          End
        </button>
      </div>
    </div>
  );
}
