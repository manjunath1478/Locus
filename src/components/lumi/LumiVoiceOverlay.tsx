import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Mic, MicOff, PhoneOff } from 'lucide-react';
import { cancelVoice, listen, sentences, speak } from '@/lib/lumi/voiceEngine';
import { type Pose } from './LumiAvatar';
import { LumiAvatarStage } from '@/components/lumi/avatars/LumiAvatarStage';
import type { LumiEventType } from '@/stores/useLumiPresenceStore';
import { Bars } from '../ai/VoiceDictationButton';
export function LumiVoiceOverlay({
  close,
  send,
  abort,
}: {
  close: () => void;
  send: (text: string, token: (s: string) => void) => Promise<void>;
  abort: () => void;
}) {
  const [pose, set] = useState<Pose>('listening'),
    [caption, show] = useState(''),
    [level, meter] = useState(0);
  const [rate, speed] = useState(1),
    [voice, choose] = useState(''),
    [voices, list] = useState<SpeechSynthesisVoice[]>([]);
  const [dump, record] = useState(false);
  const [muted, mute] = useState(false);
  const latest = useRef({ send, abort, rate, voice });
  latest.current = { send, abort, rate, voice };
  const restart = useRef(() => {});
  useEffect(() => {
    const synth = window.speechSynthesis;
    function load() {
      list(synth?.getVoices().filter((v) => v.lang.startsWith('en')) ?? []);
    }
    load();
    synth?.addEventListener('voiceschanged', load);
    let generation = 0,
      stop = () => {},
      timer = 0;
    function reset() {
      generation++;
      stop();
      clearTimeout(timer);
      latest.current.abort();
      cancelVoice();
      meter(0);
    }
    function start() {
      reset();
      const id = generation;
      if (muted) {
        set('idle');
        show('Microphone muted');
        return;
      }
      set('listening');
      show(
        dump
          ? 'You have 30 seconds. What went well, and what needs work?'
          : 'What are we working on?',
      );
      stop = listen(
        'en-IN',
        show,
        async (text) => {
          if (!text) {
            set('idle');
            show('Tap Lumi to retry');
            return;
          }
          meter(0);
          set('thinking');
          let response = '';
          const queue = sentences((s) => {
            if (id === generation) {
              set('speaking');
              speak(s, latest.current.rate, latest.current.voice);
            }
          });
          await latest.current.send(dump ? 'Brain dump: ' + text : text, (t) => {
            if (id === generation) {
              response += t;
              show(response);
              queue(t);
            }
          });
          if (id !== generation) return;
          queue('', true);
          function resume() {
            if (id !== generation) return;
            if (synth?.speaking || synth?.pending) timer = window.setTimeout(resume, 160);
            else start();
          }
          timer = window.setTimeout(resume, 600);
        },
        (e) => {
          set('idle');
          show(e + ' · Tap Lumi to retry');
          meter(0);
        },
        meter,
        dump ? 30000 : undefined,
      );
    }
    restart.current = start;
    function key(e: KeyboardEvent) {
      if (
        e.code === 'Space' &&
        !e.altKey &&
        !e.repeat &&
        !(e.target instanceof HTMLSelectElement)
      ) {
        e.preventDefault();
        e.stopPropagation();
        start();
      }
    }
    window.addEventListener('keydown', key, true);
    timer = window.setTimeout(start, 60);
    return () => {
      reset();
      window.removeEventListener('keydown', key, true);
      synth?.removeEventListener('voiceschanged', load);
    };
  }, [muted, dump]);
  return (
    <motion.div
      initial={{ opacity: 0, y: 5 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
      role="group"
      aria-label="Lumi voice chat"
      onClick={(e) => e.stopPropagation()}
      className="flex flex-1 min-h-0 flex-col items-center justify-evenly overflow-y-auto text-center"
    >
      <div className="flex flex-col items-center gap-2">
        <button
          aria-label="Interrupt and listen"
          onClick={() => restart.current()}
          className="rounded-full"
        >
          <LumiAvatarStage
            size="lg"
            interactive={false}
            eventOverride={
              (pose === 'speaking'
                ? 'ai_speaking'
                : pose === 'thinking' || pose === 'acting'
                  ? 'ai_thinking'
                  : pose === 'listening'
                    ? 'tap_happy'
                    : 'idle') as LumiEventType
            }
          />
        </button>
        <div className="text-indigo-500">
          <Bars level={level} />
        </div>
        <strong className="text-xs uppercase tracking-[.2em]">
          {muted ? 'Muted' : pose === 'idle' ? 'Paused' : pose}
        </strong>
        <p aria-live="polite" className="max-h-20 max-w-xs overflow-auto text-sm leading-relaxed">
          {caption}
        </p>
      </div>
      <div className="space-y-2">
        <button className="text-xs font-medium" disabled={muted} onClick={() => record(!dump)}>
          {dump ? 'Cancel 30-second reflection' : '30-second brain dump'}
        </button>
        <div className="flex items-center justify-center gap-3 text-sm">
          <select
            aria-label="Voice"
            className="max-w-40 rounded-locus-sm bg-[var(--bg-elevated)] p-2"
            value={voice}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">Auto voice</option>
            {voices.map((v) => (
              <option key={v.voiceURI}>{v.name}</option>
            ))}
          </select>
          <select
            aria-label="Speed"
            className="rounded-locus-sm bg-[var(--bg-elevated)] p-2"
            value={rate}
            onChange={(e) => speed(+e.target.value)}
          >
            {[0.9, 1, 1.1, 1.2, 1.3].map((r) => (
              <option key={r} value={r}>
                {r}×
              </option>
            ))}
          </select>
        </div>
        <div className="flex justify-center gap-3 text-sm font-medium">
          <button
            className="flex items-center gap-2 rounded-full border border-current/20 px-4 py-3"
            onClick={() => mute(!muted)}
          >
            {muted ? <MicOff size={17} /> : <Mic size={17} />}
            {muted ? 'Unmute' : 'Mute'}
          </button>
          <button
            className="flex items-center gap-2 rounded-full bg-rose-600 px-5 py-3 text-white"
            onClick={close}
          >
            <PhoneOff size={17} />
            End
          </button>
        </div>
      </div>
    </motion.div>
  );
}
