import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, Mic, MicOff, PhoneOff, RotateCcw, SlidersHorizontal, Volume2, XCircle } from 'lucide-react';
import { LumiAvatarStage } from '@/components/lumi/avatars/LumiAvatarStage';
import type { ActionFeedStep } from '@/lib/lumi/actionRegistry';
import {
  isBrowserSpeechRecognitionAvailable,
  transcribeWithSarvam,
} from '@/lib/lumi/voiceEngine';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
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

function pickUniversalRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return '';
  }
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4;codecs=mp4a.40.2',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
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
  liveSteps?: ActionFeedStep[];
  onUndoLast?: () => void;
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
  const [hearingSpeech, setHearingSpeech] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [forceUniversalStt, setForceUniversalStt] = useState(false);
  const [livekitNotice, setLivekitNotice] = useState('');
  const [error, setError] = useState('');
  const [muted, setMuted] = useState(false);
  const [captions, setCaptions] = useState(true);
  const [showAudioSettings, setShowAudioSettings] = useState(false);
  const [partial, setPartial] = useState('');

  const recognitionRef = useRef<InstanceType<SpeechRecognitionCtor> | null>(null);
  const srSilenceTimerRef = useRef(0);
  const srRestartTimerRef = useRef(0);
  const srTranscriptRef = useRef('');
  const fallbackCleanupRef = useRef<(() => void) | null>(null);
  const disposedRef = useRef(false);

  const rawPause = Math.min(Math.max(p.pause || 700, 600), 1200);
  const effectivePauseMs = VALID_PAUSE_OPTIONS.reduce((best, opt) =>
    Math.abs(opt - rawPause) < Math.abs(best - rawPause) ? opt : best,
  );
  const pauseMsRef = useRef<number>(effectivePauseMs);
  pauseMsRef.current = effectivePauseMs;

  const browserSrSupported = isBrowserSpeechRecognitionAvailable();
  const activeEngine: LumiVoiceSttEngine =
    p.voiceSttEngine === 'livekit' ? 'livekit' : 'browser';

  const shouldListen =
    !muted &&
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
    setTranscribing(false);

    if (fallbackCleanupRef.current) {
      try {
        fallbackCleanupRef.current();
      } catch {
        // ignore
      }
      fallbackCleanupRef.current = null;
    }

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
  }, []);

  // Verify LiveKit WebRTC token availability when LiveKit mode is selected;
  // automatically falls back to Browser Instant if LiveKit secrets aren't configured yet.
  useEffect(() => {
    if (activeEngine !== 'livekit') {
      setLivekitNotice('');
      return;
    }
    let cancelled = false;
    void (async () => {
      if (!isSupabaseConfigured || !supabase) {
        if (!cancelled) {
          setLivekitNotice('LiveKit needs Supabase + LIVEKIT_* secrets. Using Browser Instant.');
          p.setVoiceSttEngine('browser');
        }
        return;
      }
      try {
        const { data, error: fnErr } = await supabase.functions.invoke('livekit-token', {
          body: { room: 'locus-lumi' },
        });
        if (cancelled) return;
        if (fnErr || !data?.ok || !data?.url || !data?.token) {
          setLivekitNotice(
            'LiveKit Cloud secrets not set yet — running Browser Instant + Sarvam.',
          );
          p.setVoiceSttEngine('browser');
        } else {
          setLivekitNotice(`LiveKit room ready (${data.room})`);
        }
      } catch {
        if (!cancelled) {
          setLivekitNotice('LiveKit unreachable — running Browser Instant + Sarvam.');
          p.setVoiceSttEngine('browser');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeEngine, p]);

  // Universal All-Browser Voice STT:
  // Tier 1: Native SpeechRecognition / webkitSpeechRecognition (Chrome/Edge/Safari)
  // Tier 2: W3C MediaRecorder + RMS silence endpointing -> stt-proxy (Firefox/Brave/WebViews/fallback)
  useEffect(() => {
    disposedRef.current = false;
    if (!shouldListen) {
      releaseAllMicHardware();
      return;
    }

    let cancelled = false;
    let permissionDenied = false;
    setError('');

    const startUniversalMediaRecorder = () => {
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === 'undefined'
      ) {
        setError('Microphone recording is unavailable in this browser.');
        return;
      }

      let stopped = false;
      let stream: MediaStream | null = null;
      let audioCtx: AudioContext | null = null;
      let recorder: MediaRecorder | null = null;
      let rafId = 0;
      let maxClipTimer = 0;
      const abortCtrl = new AbortController();
      let chunks: BlobPart[] = [];
      let speechStartedAt = 0;
      let lastVoiceAt = 0;

      const cleanupFallback = () => {
        stopped = true;
        window.clearTimeout(maxClipTimer);
        cancelAnimationFrame(rafId);
        abortCtrl.abort();
        if (recorder && recorder.state !== 'inactive') {
          try {
            recorder.ondataavailable = null;
            recorder.onstop = null;
            recorder.stop();
          } catch {
            // ignore
          }
        }
        stream?.getTracks().forEach((t) => t.stop());
        void audioCtx?.close();
      };

      fallbackCleanupRef.current = cleanupFallback;

      const langKey: 'en' | 'hi' | 'kn' =
        p.voiceLanguage === 'hi' || p.voiceLanguage === 'kn' ? p.voiceLanguage : 'en';

      void navigator.mediaDevices
        .getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        })
        .then((mediaStream) => {
          if (stopped || cancelled || disposedRef.current) {
            mediaStream.getTracks().forEach((t) => t.stop());
            return;
          }
          stream = mediaStream;
          audioCtx = new AudioContext();
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 1024;
          audioCtx.createMediaStreamSource(mediaStream).connect(analyser);
          const samples = new Float32Array(analyser.fftSize);
          const mimeType = pickUniversalRecorderMime();
          setMicActive(true);

          const beginUtteranceCapture = () => {
            if (stopped || cancelled || disposedRef.current || !stream) return;
            chunks = [];
            speechStartedAt = 0;
            lastVoiceAt = 0;
            const rec = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
            recorder = rec;

            rec.ondataavailable = (ev) => {
              if (ev.data && ev.data.size > 0) chunks.push(ev.data);
            };

            rec.onstop = () => {
              window.clearTimeout(maxClipTimer);
              setHearingSpeech(false);
              if (stopped || cancelled || disposedRef.current) return;
              const blob = new Blob(chunks, {
                type: mimeType || rec.mimeType || 'audio/webm',
              });
              if (blob.size < 1200 || speechStartedAt === 0) {
                if (shouldListenRef.current) beginUtteranceCapture();
                return;
              }
              setTranscribing(true);
              void transcribeWithSarvam(blob, langKey, abortCtrl.signal).then((res) => {
                if (stopped || cancelled || disposedRef.current) return;
                setTranscribing(false);
                if (res.ok && res.transcript) {
                  if (
                    latest.current.state === 'speaking' &&
                    isLikelySelfEcho(res.transcript, latest.current.caption)
                  ) {
                    if (shouldListenRef.current) beginUtteranceCapture();
                    return;
                  }
                  setPartial(res.transcript);
                  latest.current.send(res.transcript);
                } else {
                  if (res.error) setError(res.error);
                  if (shouldListenRef.current) {
                    window.setTimeout(() => beginUtteranceCapture(), 400);
                  }
                }
              });
            };

            rec.start(250);
            maxClipTimer = window.setTimeout(() => {
              if (rec.state === 'recording') rec.stop();
            }, 14_000);
          };

          beginUtteranceCapture();

          const monitorRms = () => {
            if (stopped || cancelled || disposedRef.current) return;
            analyser.getFloatTimeDomainData(samples);
            let sumSq = 0;
            for (let i = 0; i < samples.length; i += 1) {
              const v = samples[i] ?? 0;
              sumSq += v * v;
            }
            const rms = Math.sqrt(sumSq / samples.length);
            const now = performance.now();
            if (rms > 0.022) {
              if (speechStartedAt === 0) {
                speechStartedAt = now;
                setHearingSpeech(true);
                if (latest.current.state === 'speaking') {
                  latest.current.interrupt();
                }
              }
              lastVoiceAt = now;
            } else if (
              speechStartedAt > 0 &&
              now - lastVoiceAt >= pauseMsRef.current &&
              recorder &&
              recorder.state === 'recording'
            ) {
              recorder.stop();
            }
            rafId = requestAnimationFrame(monitorRms);
          };
          rafId = requestAnimationFrame(monitorRms);
        })
        .catch((err) => {
          if (stopped || cancelled) return;
          const name = err instanceof Error ? err.name : '';
          if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
            setError('Microphone permission denied. Allow mic access in your browser.');
            setNeedsTapToStart(true);
          } else {
            setError('Could not access microphone.');
          }
          setMicActive(false);
        });
    };

    const Ctor = forceUniversalStt ? null : getSpeechRecognitionCtor();
    if (!Ctor) {
      startUniversalMediaRecorder();
      return () => {
        cancelled = true;
        releaseAllMicHardware();
      };
    }

    const startRecognition = () => {
      if (cancelled || disposedRef.current || permissionDenied || !shouldListenRef.current) {
        return;
      }
      const sr = new Ctor();
      sr.lang = p.voiceLanguage === 'hi' ? 'hi-IN' : p.voiceLanguage === 'kn' ? 'kn-IN' : 'en-IN';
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
        if (ev.error === 'not-allowed') {
          permissionDenied = true;
          setError('Microphone permission denied. Allow mic access in your browser.');
          setNeedsTapToStart(true);
        } else if (
          ev.error === 'service-not-allowed' ||
          ev.error === 'network' ||
          ev.error === 'language-not-supported'
        ) {
          // Brave / restricted WebViews block Google Web Speech — auto-upgrade to Universal MediaRecorder STT
          setForceUniversalStt(true);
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
  }, [effectivePauseMs, forceUniversalStt, p.voiceLanguage, releaseAllMicHardware, shouldListen]);

  useEffect(() => {
    return () => {
      disposedRef.current = true;
      releaseAllMicHardware();
    };
  }, [releaseAllMicHardware]);

  const eventOverride: LumiEventType | undefined =
    props.state === 'thinking' || props.state === 'acting'
      ? 'ai_thinking'
      : props.state === 'speaking'
        ? 'ai_speaking'
        : undefined;

  const usingUniversalFallback = !browserSrSupported || forceUniversalStt;

  const statusText = error
    ? error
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
                  ? usingUniversalFallback
                    ? 'Listening (Universal Mic)…'
                    : 'Listening…'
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
            micActive && hearingSpeech && 'scale-105 ring-2 ring-[var(--lumi-aura-primary)]',
          )}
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
        {livekitNotice && (
          <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">{livekitNotice}</p>
        )}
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

      {props.liveSteps && props.liveSteps.length > 0 && (
        <div
          data-testid="lumi-voice-action-proof"
          className="flex w-full flex-col gap-1.5 rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)]/50 px-3 py-2 text-left text-[11px]"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-semibold tracking-wider text-[var(--accent-primary)] uppercase">
              Automation
            </span>
            {props.onUndoLast && props.liveSteps.some((s) => s.status === 'verified') && (
              <button
                type="button"
                onClick={props.onUndoLast}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10px] font-medium text-[var(--text-primary)] hover:border-[var(--accent-border)]"
              >
                <RotateCcw size={10} />
                Undo
              </button>
            )}
          </div>
          {props.liveSteps.map((step) => (
            <div key={step.id} className="flex items-center gap-1.5 text-[var(--text-primary)]">
              {step.status === 'verified' ? (
                <CheckCircle2 size={13} className="shrink-0 text-emerald-500" />
              ) : step.status === 'failed' ? (
                <XCircle size={13} className="shrink-0 text-rose-500" />
              ) : (
                <Loader2 size={13} className="shrink-0 animate-spin text-[var(--accent-primary)]" />
              )}
              <span className="truncate font-medium">{step.label}</span>
              {step.detail && (
                <span className="truncate text-[10px] text-[var(--text-muted)]">
                  · {step.detail}
                </span>
              )}
            </div>
          ))}
        </div>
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
              <span className="text-[10px] text-[var(--text-muted)]">Voice Transport</span>
              <select
                aria-label="Voice Transport"
                value={activeEngine}
                onChange={(e) => p.setVoiceSttEngine(e.target.value as LumiVoiceSttEngine)}
                className="h-7 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 text-[11px] text-[var(--text-primary)]"
              >
                <option value="browser">Browser Instant + Sarvam (Default)</option>
                <option value="livekit">LiveKit WebRTC (Cloud Agent)</option>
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
          <Volume2 size={14} />
          CC
        </button>

        <button
          type="button"
          onClick={() => setShowAudioSettings((s) => !s)}
          aria-pressed={showAudioSettings}
          aria-label="Voice settings"
          className={cn(
            'inline-flex h-9 w-9 items-center justify-center rounded-full border transition active:scale-95',
            showAudioSettings
              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)]',
          )}
        >
          <SlidersHorizontal size={14} />
        </button>

        <button
          type="button"
          onClick={props.end}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-rose-600 px-3.5 text-xs font-semibold text-white transition hover:bg-rose-500 active:scale-95"
        >
          <PhoneOff size={14} />
          End
        </button>
      </div>
    </div>
  );
}
