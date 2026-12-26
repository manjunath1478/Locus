import { useEffect, useState, useRef } from 'react';
import {
  getVoiceLanguageMeta,
  LUMI_VOICE_LANGUAGES,
  useLumiPreferencesStore,
} from '@/stores/lumiPreferencesStore';
import { LumiAvatar, type Pose } from './LumiAvatar';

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
  const [stream, setStream] = useState<MediaStream>();
  const [error, setError] = useState('');
  const [muted, mute] = useState(false),
    [ptt, toggle] = useState(false),
    [held, hold] = useState(false);
  const [captions, show] = useState(true),
    [partial, hear] = useState(''),
    [level, meter] = useState(0);
  const listening = props.state === 'listening' && !muted && (!ptt || held);
  const transcript = useRef('');
  function submit() {
    const value = transcript.current.trim();
    transcript.current = '';
    hear('');
    if (value) latest.current.send(value);
  }
  useEffect(() => {
    let disposed = false,
      frame = 0,
      source: MediaStream | undefined,
      ctx: AudioContext | undefined;
    async function open() {
      if (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) {
        function mobileTick(now: number) {
          if (disposed) return;
          meter(latest.current.state === 'listening' ? 0.25 + 0.22 * Math.abs(Math.sin(now / 220)) : 0);
          frame = requestAnimationFrame(mobileTick);
        }
        frame = requestAnimationFrame(mobileTick);
        return;
      }
      source = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      if (disposed) {
        source.getTracks().forEach((t) => t.stop());
        return;
      }
      ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      ctx.createMediaStreamSource(source).connect(analyser);
      setStream(source);
      const samples = new Float32Array(analyser.fftSize);
      let since = 0,
        floor = 0.008;
      function tick(now: number) {
        analyser.getFloatTimeDomainData(samples);
        const rms = Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length);
        meter(Math.min(1, rms * 7));
        if (rms < 0.03) floor = 0.96 * floor + 0.04 * rms;
        if (latest.current.state === 'speaking' && rms > Math.max(0.045, floor * 4)) {
          since ||= now;
          if (now - since >= 180) {
            since = 0;
            latest.current.interrupt();
          }
        } else since = 0;
        frame = requestAnimationFrame(tick);
      }
      frame = requestAnimationFrame(tick);
    }
    // Skip the discarded development mount before requesting permission.
    queueMicrotask(() => {
      if (disposed) return;
      void open().catch((e) => {
        source?.getTracks().forEach((track) => track.stop());
        if (!disposed) setError('Microphone unavailable. ' + e.message);
      });
    });
    const key = (e: KeyboardEvent) => {
      if (
        e.code === 'Space' &&
        latest.current.state === 'speaking' &&
        !(e.target instanceof HTMLSelectElement)
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
        latest.current.interrupt();
      }
    };
    window.addEventListener('keydown', key, true);
    return () => {
      disposed = true;
      window.removeEventListener('keydown', key, true);
      cancelAnimationFrame(frame);
      void ctx?.close();
      source?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  useEffect(() => {
    stream?.getAudioTracks().forEach((t) => (t.enabled = !muted && (!ptt || held)));
  }, [stream, muted, ptt, held]);
  useEffect(() => {
    if (props.state !== 'ready' && props.state !== 'offline') return;
    const timer = setTimeout(() => latest.current.listen(), 250);
    return () => clearTimeout(timer);
  }, [props.state]);
  useEffect(() => {
    if (!stream || !listening) return;
    const api = window as any;
    const Recognition = api.SpeechRecognition || api.webkitSpeechRecognition;
    if (!Recognition) {
      setError('Speech recognition unavailable. Try Chrome or Edge.');
      return;
    }
    const rec = new Recognition();
    rec.lang = getVoiceLanguageMeta(p.voiceLanguage).sttLang;
    rec.interimResults = true;
    rec.continuous = true;
    let stopped = false,
      restart = 0,
      endpoint = 0,
      prefix = '';
    function start() {
      if (stopped) return;
      prefix = transcript.current;
      try {
        rec.start(stream!.getAudioTracks()[0]);
      } catch {
        try {
          rec.start();
        } catch {
          setError('Could not start recognition.');
        }
      }
    }
    rec.onresult = (event: any) => {
      if (stopped) return;
      const text = Array.from(event.results, (result: any) => result[0].transcript).join(' ');
      transcript.current = (prefix + ' ' + text).trim();
      hear(transcript.current);
      clearTimeout(endpoint);
      if (!ptt)
        endpoint = window.setTimeout(() => {
          if (transcript.current) {
            stopped = true;
            submit();
          }
        }, p.pause);
    };
    rec.onerror = (event: any) => {
      if (!stopped && event.error !== 'no-speech' && event.error !== 'aborted') {
        stopped = true;
        setError('Recognition stopped · ' + event.error);
      }
    };
    rec.onend = () => {
      if (!stopped) restart = window.setTimeout(start, 150);
    };
    setError('');
    start();
    return () => {
      stopped = true;
      clearTimeout(restart);
      clearTimeout(endpoint);
      rec.abort();
      transcript.current = '';
      hear('');
    };
  }, [listening, stream, p.voiceLanguage, p.pause, ptt]);
  return (
    <section data-testid="lumi-voice-stage" className="overflow-y-auto text-center space-y-3 py-2">
      <button
        aria-label="Interrupt or send"
        onClick={() => (props.state === 'listening' ? submit() : props.interrupt())}
      >
        <LumiAvatar size="lg" pose={props.pose} level={level} />
      </button>
      <div className="flex h-7 justify-center items-center gap-1">
        {Array.from({ length: 28 }, (_, i) => (
          <i
            key={i}
            className="w-1 rounded-full bg-[var(--lumi-aura-primary)]"
            style={{ height: 4 + level * 22 * Math.abs(Math.sin(i * 4 + level)) }}
          />
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      {captions && (
        <p
          className="max-h-24 overflow-auto text-sm"
          ref={(el) => {
            if (el) el.scrollTop = el.scrollHeight;
          }}
        >
          {partial || props.caption || (muted ? 'Microphone muted' : ptt ? 'Hold to talk' : 'Speak when ready')}
        </p>
      )}
      <div className="rounded-locus-md bg-[var(--tone)] p-3 space-y-3">
        <div className="flex justify-between items-center">
          <select
            aria-label="Language"
            value={p.voiceLanguage}
            onChange={(e) => p.setVoiceLanguage(e.target.value as typeof p.voiceLanguage)}
          >
            {LUMI_VOICE_LANGUAGES.map((v) => (
              <option key={v.id} value={v.id}>
                {v.shortLabel}
              </option>
            ))}
          </select>
          <span>{props.engine || p.engine}</span>
          <label>
            {p.speechRate}×{' '}
            <input
              aria-label="Speech speed"
              className="w-16"
              type="range"
              min=".9"
              max="1.35"
              step=".05"
              value={p.speechRate}
              onChange={(e) => p.setSpeechRate(+e.target.value)}
            />
          </label>
        </div>
        <div className="flex flex-wrap gap-2 justify-center">
          <button className="lumi-tool" onClick={() => mute(!muted)}>
            {muted ? 'Unmute' : 'Mute'}
          </button>
          <button
            className="lumi-tool"
            onClick={() => {
              hold(false);
              toggle(!ptt);
            }}
          >
            {ptt ? 'Push to talk' : 'Hands-free'}
          </button>
          <button className="lumi-tool" onClick={() => show(!captions)}>
            CC {captions ? 'on' : 'off'}
          </button>
          {ptt && (
            <button
              disabled={muted}
              className="lumi-tool touch-none"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                props.interrupt();
                hold(true);
              }}
              onLostPointerCapture={() => {
                submit();
                hold(false);
              }}
            >
              Hold to talk
            </button>
          )}
          <button className="rounded-full bg-red-700 px-4 py-2 text-white" onClick={props.end}>
            End call
          </button>
        </div>
      </div>
    </section>
  );
}
