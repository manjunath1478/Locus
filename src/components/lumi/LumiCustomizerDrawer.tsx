import { companionModes, LUMI_VOICE_LANGUAGES as languages } from '@/stores/lumiPreferencesStore';
import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Download,
  HardDrive,
  Play,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { LumiAvatar } from '@/components/lumi/LumiAvatar';
import {
  ConfirmDeleteDialog,
  useDeleteConfirmation,
} from '@/components/ui/ConfirmDeleteDialog';
import {
  PIPER_VOICE_PACKS,
  deletePiperPackCache,
  downloadPiperPack,
  getAllCachedPiperPacks,
  type PiperPackId,
} from '@/lib/lumi/piperVoiceEngine';
import {
  ensureTinyAsrPackReady,
  markTinyAsrPackEvicted,
} from '@/lib/lumi/tinyAsrEngine';
import {
  TINYASR_LANGUAGE_PACKS,
  deleteTinyAsrPack,
  getAllCachedTinyAsrPacks,
  isTinyAsrSupportedInBrowser,
  type TinyAsrDownloadProgress,
  type TinyAsrPackId,
} from '@/lib/lumi/tinyAsrPacks';
import { checkTtsVoiceAvailability, getRankedVoicesForLanguage } from '@/lib/lumi/voiceEngine';
import { cn } from '@/lib/utils';
import {
  LUMI_ACCESSORIES,
  LUMI_ARCHETYPES,
  LUMI_AURA_PALETTES,
  LUMI_PERSONALITIES,
  getAuraMeta,
  getVoiceLanguageMeta,
  useLumiPreferencesStore,
} from '@/stores/lumiPreferencesStore';

export interface LumiCustomizerDrawerProps {
  onBack: () => void;
  onTestVoice?: () => void;
}

export function LumiCustomizerDrawer({ onBack, onTestVoice }: LumiCustomizerDrawerProps) {
  const [tab, setTab] = useState(0);
  const p = useLumiPreferencesStore(),
    update = useLumiPreferencesStore.setState;
  const displayName = useLumiPreferencesStore((s) => s.displayName);
  const archetype = useLumiPreferencesStore((s) => s.archetype);
  const aura = useLumiPreferencesStore((s) => s.aura);
  const accessory = useLumiPreferencesStore((s) => s.accessory);
  const personality = useLumiPreferencesStore((s) => s.personality);
  const voiceLanguage = useLumiPreferencesStore((s) => s.voiceLanguage);
  const speechRate = useLumiPreferencesStore((s) => s.speechRate);
  const autoSpeakReplies = useLumiPreferencesStore((s) => s.autoSpeakReplies);
  const preferredVoicesByLang = useLumiPreferencesStore((s) => s.preferredVoicesByLang);

  const setDisplayName = useLumiPreferencesStore((s) => s.setDisplayName);
  const setArchetype = useLumiPreferencesStore((s) => s.setArchetype);
  const setAura = useLumiPreferencesStore((s) => s.setAura);
  const setAccessory = useLumiPreferencesStore((s) => s.setAccessory);
  const setPersonality = useLumiPreferencesStore((s) => s.setPersonality);
  const setSpeechRate = useLumiPreferencesStore((s) => s.setSpeechRate);
  const setAutoSpeakReplies = useLumiPreferencesStore((s) => s.setAutoSpeakReplies);
  const setPreferredVoiceForLang = useLumiPreferencesStore((s) => s.setPreferredVoiceForLang);
  const resetDefaults = useLumiPreferencesStore((s) => s.resetDefaults);

  const [installedVoices, setInstalledVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [packStatus, setPackStatus] = useState<Record<PiperPackId, boolean>>({
    hi: false,
    kn: false,
    en: false,
  });
  const [downloadingPack, setDownloadingPack] = useState<PiperPackId | null>(null);
  const [downloadPct, setDownloadPct] = useState<number>(0);
  const [packError, setPackError] = useState<string | null>(null);
  const [tinyAsrPacks, setTinyAsrPacks] = useState<Record<TinyAsrPackId, boolean>>({
    'en-ru-uk': false,
    'hi-mr-ur': false,
    'ta-te-kn-ml': false,
    'gu-bn-pa-si-or-as': false,
  });
  const [downloadingAsrPack, setDownloadingAsrPack] = useState<TinyAsrPackId | null>(null);
  const [asrProgress, setAsrProgress] = useState<TinyAsrDownloadProgress | null>(null);
  const [asrError, setAsrError] = useState<string | null>(null);
  const [showMoreAsrPacks, setShowMoreAsrPacks] = useState(false);
  const tinyAsrSupported = isTinyAsrSupportedInBrowser();
  const { requestDelete, dialogProps } = useDeleteConfirmation();

  const auraMeta = getAuraMeta(aura);
  const langMeta = getVoiceLanguageMeta(voiceLanguage);
  const pinnedVoiceUri = preferredVoicesByLang[voiceLanguage] ?? '';
  const voiceAvailability = checkTtsVoiceAvailability(voiceLanguage);

  useEffect(() => {
    const refreshVoices = () => {
      setInstalledVoices(getRankedVoicesForLanguage(voiceLanguage));
    };
    refreshVoices();
    const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
    synth?.addEventListener?.('voiceschanged', refreshVoices);
    return () => {
      synth?.removeEventListener?.('voiceschanged', refreshVoices);
    };
  }, [voiceLanguage]);

  useEffect(() => {
    void getAllCachedPiperPacks().then(setPackStatus);
    void getAllCachedTinyAsrPacks().then(setTinyAsrPacks);
  }, []);

  const handleDownloadAsrPack = async (id: TinyAsrPackId) => {
    if (downloadingAsrPack) return;
    setDownloadingAsrPack(id);
    setAsrProgress({ percent: 2, stage: 'runtime', label: 'Starting TinyASR download…' });
    setAsrError(null);
    try {
      await ensureTinyAsrPackReady(id, (prog) => setAsrProgress(prog));
      const updated = await getAllCachedTinyAsrPacks();
      setTinyAsrPacks(updated);
    } catch (err) {
      setAsrError(err instanceof Error ? err.message : 'TinyASR download failed');
    } finally {
      setDownloadingAsrPack(null);
    }
  };

  const handleDeleteAsrPack = (id: TinyAsrPackId) => {
    const label = TINYASR_LANGUAGE_PACKS.find((pk) => pk.id === id)?.label ?? id;
    requestDelete({
      title: 'Delete TinyASR offline speech pack?',
      description: `Remove the cached "${label}" offline speech recognition pack from this device?`,
      confirmLabel: 'Delete Cache',
      onConfirm: async () => {
        await deleteTinyAsrPack(id);
        markTinyAsrPackEvicted(id);
        const updated = await getAllCachedTinyAsrPacks();
        setTinyAsrPacks(updated);
      },
    });
  };

  const handleDownloadPack = async (id: PiperPackId) => {
    if (downloadingPack) return;
    setDownloadingPack(id);
    setDownloadPct(0);
    setPackError(null);
    try {
      await downloadPiperPack(id, (pct) => setDownloadPct(pct));
      const updated = await getAllCachedPiperPacks();
      setPackStatus(updated);
    } catch (err) {
      setPackError(err instanceof Error ? err.message : 'Download failed');
    } finally {
      setDownloadingPack(null);
    }
  };

  const handleDeletePack = (id: PiperPackId) => {
    const label = PIPER_VOICE_PACKS.find((p) => p.id === id)?.label ?? id;
    requestDelete({
      title: 'Delete downloaded voice pack?',
      description: `Remove the offline "${label}" voice pack from this device?`,
      confirmLabel: 'Delete Cache',
      onConfirm: async () => {
        await deletePiperPackCache(id);
        const updated = await getAllCachedPiperPacks();
        setPackStatus(updated);
      },
    });
  };

  return (
    <div
      data-testid="lumi-customizer-drawer"
      className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto pr-0.5 text-xs"
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to chat</span>
        </button>

        <button
          type="button"
          onClick={resetDefaults}
          className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium text-[var(--text-muted)] transition hover:text-[var(--text-primary)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          <span>Reset</span>
        </button>
      </div>
      <nav className="lumi-tabs">
        {['Appearance', 'Voice & Audio', 'Companion'].map((label, i) => (
          <button key={label} aria-pressed={tab === i} onClick={() => setTab(i)}>
            {label}
          </button>
        ))}
      </nav>
      <div className="min-h-0 overflow-y-auto space-y-3 pb-2">
        {tab === 0 ? (
          <>
            {' '}
            {/* Display Name */}
            <label className="block space-y-1">
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Display Name
              </span>
              <input
                type="text"
                maxLength={18}
                data-testid="lumi-customizer-name-input"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Lumi"
                className="w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
              />
            </label>
            {/* 5 Archetypes */}
            <div className="space-y-1.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Avatar Archetype
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                {LUMI_ARCHETYPES.map((item) => {
                  const active = archetype === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`lumi-archetype-${item.id}`}
                      onClick={() => setArchetype(item.id)}
                      className={cn(
                        'flex items-center gap-2 rounded-locus-sm border p-2 text-left transition outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
                        active
                          ? 'border-[var(--lumi-aura-primary)] bg-[var(--lumi-aura-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]',
                      )}
                    >
                      <LumiAvatar archetype={item.id} aura={aura} accessory={accessory} size={46} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[11.5px] font-semibold text-[var(--text-primary)]">
                          {item.label}
                        </div>
                        <div className="truncate text-[10px] text-[var(--text-muted)]">
                          {item.tagline}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
            {/* 6 Aura Color Palettes */}
            <div className="space-y-1.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Aura Palette
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {LUMI_AURA_PALETTES.map((pal) => {
                  const active = aura === pal.id;
                  return (
                    <button
                      key={pal.id}
                      type="button"
                      data-testid={`lumi-aura-${pal.id}`}
                      onClick={() => setAura(pal.id)}
                      className={cn(
                        'flex items-center gap-1.5 rounded-locus-sm border px-2 py-1.5 text-[11px] font-medium transition outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
                        active
                          ? 'border-[var(--lumi-aura-primary)] bg-[var(--lumi-aura-soft)] text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      <span
                        className="h-3 w-3 shrink-0 rounded-full ring-1 ring-white/25"
                        style={{
                          background: `linear-gradient(135deg, ${pal.primary}, ${pal.secondary})`,
                        }}
                      />
                      <span className="truncate">{pal.label.split(' ')[0]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            {/* 6 Accessories / Flair */}
            <div className="space-y-1.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Accessory &amp; Flair
              </p>
              <div className="flex flex-wrap gap-1.5">
                {LUMI_ACCESSORIES.map((acc) => {
                  const active = accessory === acc.id;
                  return (
                    <button
                      key={acc.id}
                      type="button"
                      data-testid={`lumi-accessory-${acc.id}`}
                      onClick={() => setAccessory(acc.id)}
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
                        active
                          ? 'border-[var(--lumi-aura-primary)] bg-[var(--lumi-aura-soft)] text-[var(--text-primary)]'
                          : 'border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                      )}
                    >
                      {active && <Check className="h-3 w-3" aria-hidden="true" />}
                      <span>{acc.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
            <label className="flex justify-between">
              Glow intensity
              <input
                type="range"
                min="0"
                max="2"
                step=".1"
                value={p.glow}
                onChange={(e) => update({ glow: +e.target.value })}
              />
            </label>
          </>
        ) : tab === 2 ? (
          <>
            {' '}
            {/* 3 Personality Presets */}
            <div className="space-y-1.5">
              <p className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                Personality
              </p>
              <div className="grid grid-cols-3 gap-1.5">
                {LUMI_PERSONALITIES.map((pers) => {
                  const active = personality === pers.id;
                  return (
                    <button
                      key={pers.id}
                      type="button"
                      data-testid={`lumi-personality-${pers.id}`}
                      onClick={() => setPersonality(pers.id)}
                      className={cn(
                        'rounded-locus-sm border p-2 text-left transition outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
                        active
                          ? 'border-[var(--lumi-aura-primary)] bg-[var(--lumi-aura-soft)]'
                          : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
                      )}
                    >
                      <div className="flex items-start gap-1 text-[10.5px] font-semibold leading-tight text-[var(--text-primary)]">
                        <Sparkles
                          className="mt-0.5 h-3 w-3 shrink-0"
                          style={{ color: auraMeta.primary }}
                          aria-hidden="true"
                        />
                        <span>{pers.label}</span>
                      </div>
                      <div className="mt-0.5 line-clamp-2 text-[10px] text-[var(--text-muted)]">
                        {pers.description}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
            <label className="flex justify-between">
              Default mode
              <select
                value={p.defaultMode}
                onChange={(e) => update({ defaultMode: e.target.value as typeof p.defaultMode })}
              >
                {companionModes.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <input
                type="checkbox"
                checked={p.nudges}
                onChange={() => update({ nudges: !p.nudges })}
              />{' '}
              Fatigue and late-night nudges
            </label>
            <label className="block">
              <input
                type="checkbox"
                checked={p.privateVent}
                onChange={() => update({ privateVent: !p.privateVent })}
              />{' '}
              Private vent by default
            </label>
          </>
        ) : (
          <>
            <div className="space-y-3">
              <label className="flex justify-between">
                Language
                <select
                  value={p.voiceLanguage}
                  onChange={(e) => p.setVoiceLanguage(e.target.value as typeof p.voiceLanguage)}
                >
                  {languages.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex justify-between">
                Voice engine
                <select
                  value={p.engine}
                  onChange={(e) => update({ engine: e.target.value as typeof p.engine })}
                >
                  <option value="Auto">Auto Cascade</option>
                  <option value="Sarvam">Studio Sarvam</option>
                  <option value="Offline">Offline Downloaded</option>
                  <option value="Browser">Browser Native</option>
                </select>
              </label>
              <label className="flex justify-between">
                Pause sensitivity
                <select value={p.pause} onChange={(e) => update({ pause: +e.target.value })}>
                  <option value="1000">Fast · 1s</option>
                  <option value="1500">Normal · 1.5s</option>
                  <option value="2200">Patient · 2.2s</option>
                </select>
              </label>
              {/* Installed Voice Picker for Active Language */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10.5px] font-medium text-[var(--text-secondary)]">
                    Installed Voice ({langMeta.label})
                  </span>
                  {onTestVoice && (
                    <button
                      type="button"
                      data-testid="lumi-test-voice-btn"
                      onClick={onTestVoice}
                      className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--text-primary)] transition hover:bg-[var(--bg-elevated)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
                    >
                      <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                      <span>Test Voice</span>
                    </button>
                  )}
                </div>
                <select
                  aria-label="Installed browser voice"
                  data-testid="lumi-installed-voice-select"
                  value={pinnedVoiceUri}
                  onChange={(e) => setPreferredVoiceForLang(voiceLanguage, e.target.value)}
                  className="w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-1.5 text-[11px] text-[var(--text-primary)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
                >
                  <option value="">Auto (Best Indian voice)</option>
                  {installedVoices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
                {voiceAvailability.notice && (
                  <p className="text-[10px] leading-snug text-amber-600 dark:text-amber-300">
                    {voiceAvailability.notice}
                  </p>
                )}
              </div>

              {/* Speech Speed Slider */}
              <div className="space-y-1 pt-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[var(--text-primary)]">
                    Speech Speed
                  </span>
                  <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--text-secondary)]">
                    {speechRate.toFixed(2)}×
                  </span>
                </div>
                <input
                  type="range"
                  min={0.9}
                  max={1.35}
                  step={0.05}
                  aria-label="Speech speed"
                  value={speechRate}
                  onChange={(e) => setSpeechRate(Number(e.target.value))}
                  className="h-1.5 w-full cursor-pointer accent-[var(--lumi-aura-primary)]"
                />
              </div>

              {/* Auto-Speak Toggle */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <div>
                  <p className="text-[11px] font-medium text-[var(--text-primary)]">
                    Auto-speak text replies
                  </p>
                  <p className="text-[10px] text-[var(--text-muted)]">
                    Opt-in TTS for typed messages (Voice mode always speaks)
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-label="Auto-speak text replies"
                  aria-checked={autoSpeakReplies}
                  data-testid="lumi-autospeak-toggle"
                  onClick={() => setAutoSpeakReplies(!autoSpeakReplies)}
                  className={cn(
                    'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
                    autoSpeakReplies ? 'bg-[var(--lumi-aura-primary)]' : 'bg-slate-500',
                  )}
                >
                  <span
                    className={cn(
                      'inline-block h-3.5 w-3.5 rounded-full bg-white shadow transition-transform',
                      autoSpeakReplies ? 'translate-x-4.5' : 'translate-x-1',
                    )}
                  />
                </button>
              </div>
            </div>

            {/* Primary Offline Speech Recognition (TinyASR · ~32 MB) */}
            <div
              data-testid="lumi-tinyasr-packs-section"
              className="space-y-2 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <HardDrive className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                  <span className="text-[11px] font-semibold text-[var(--text-primary)]">
                    Offline Speech Recognition (TinyASR)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    p.setVoiceSttEngine(p.voiceSttEngine === 'tinyasr' ? 'browser' : 'tinyasr')
                  }
                  className="rounded-full border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  {p.voiceSttEngine === 'tinyasr' ? 'Primary: TinyASR' : 'Mode: Browser'}
                </button>
              </div>
              <p className="text-[10px] leading-relaxed text-[var(--text-muted)]">
                32 MB on-device speech-to-text (WASM SIMD). Powers Lumi voice, Notes dictation &amp; Lecture Transcriber offline.
              </p>
              {!tinyAsrSupported ? (
                <p className="text-[10px] text-amber-600 dark:text-amber-400">
                  WebAssembly SIMD is unavailable in this browser — using standard browser speech recognition.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {TINYASR_LANGUAGE_PACKS.filter((pk) => pk.pinned || showMoreAsrPacks).map((pack) => {
                    const isCached = tinyAsrPacks[pack.id];
                    const isBusy = downloadingAsrPack === pack.id;
                    return (
                      <div
                        key={pack.id}
                        className="flex items-center justify-between gap-2 rounded-locus-sm border border-[var(--border-subtle)] px-2.5 py-1.5"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[11px] font-medium text-[var(--text-primary)]">
                            {pack.label}
                          </div>
                          <div className="text-[10px] text-[var(--text-muted)]">
                            {isBusy && asrProgress
                              ? `${asrProgress.label}`
                              : isCached
                                ? 'Ready · Offline primary'
                                : `${pack.sizeHint} · ${pack.languagesLabel}`}
                          </div>
                          {isBusy && asrProgress && (
                            <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[var(--bg-pill-track)]">
                              <div
                                className="h-full transition-all duration-150"
                                style={{
                                  width: `${Math.max(4, asrProgress.percent)}%`,
                                  backgroundColor: auraMeta.primary,
                                }}
                              />
                            </div>
                          )}
                        </div>
                        {isCached ? (
                          <button
                            type="button"
                            data-testid={`tinyasr-delete-${pack.id}`}
                            onClick={() => handleDeleteAsrPack(pack.id)}
                            className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 px-2 py-0.5 text-[10px] font-semibold text-rose-500 hover:bg-rose-500/10"
                          >
                            <Trash2 className="h-2.5 w-2.5" aria-hidden="true" />
                            <span>Delete</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={Boolean(downloadingAsrPack)}
                            data-testid={`tinyasr-download-${pack.id}`}
                            onClick={() => void handleDownloadAsrPack(pack.id)}
                            className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--border-strong)] disabled:opacity-45"
                          >
                            <Download className="h-2.5 w-2.5" aria-hidden="true" />
                            <span>Install</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setShowMoreAsrPacks((v) => !v)}
                    className="text-[10px] font-medium text-[var(--accent-primary)] hover:underline"
                  >
                    {showMoreAsrPacks
                      ? 'Hide extra Indian languages'
                      : '+ More Indian languages (Bengali, Punjabi, Gujarati, Odia, Assamese)'}
                  </button>
                </div>
              )}
              {asrError && <p className="text-xs text-rose-700 dark:text-rose-300">{asrError}</p>}
            </div>

            {/* Offline Piper Voice Packs (On-Demand Browser Cache Only) */}
            <div
              data-testid="lumi-offline-packs-section"
              className="space-y-2 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <HardDrive className="h-3.5 w-3.5 text-[var(--text-muted)]" aria-hidden="true" />
                  <span className="text-[11px] font-semibold text-[var(--text-primary)]">
                    Offline Voice Packs (Piper ONNX)
                  </span>
                </div>
                <span className="text-[10px] text-[var(--text-muted)]">Cached in browser</span>
              </div>

              <div className="space-y-1.5">
                {PIPER_VOICE_PACKS.map((pack) => {
                  const isCached = packStatus[pack.id];
                  const isBusy = downloadingPack === pack.id;
                  return (
                    <div
                      key={pack.id}
                      className="flex items-center justify-between gap-2 rounded-locus-sm border border-[var(--border-subtle)] px-2.5 py-1.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[11px] font-medium text-[var(--text-primary)]">
                          {pack.label}
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)]">
                          {isBusy
                            ? downloadPct===99 ? 'Checking voice…' : `Downloading ${downloadPct}%…`
                            : isCached
                              ? 'Ready · Cached'
                              : `${pack.sizeHint} one-time download`}
                        </div>
                        {isBusy && (
                          <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[var(--bg-pill-track)]">
                            <div
                              className="h-full transition-all duration-150"
                              style={{
                                width: `${downloadPct}%`,
                                backgroundColor: auraMeta.primary,
                              }}
                            />
                          </div>
                        )}
                      </div>

                      {isCached ? (
                        <button
                          type="button"
                          data-testid={`piper-delete-${pack.id}`}
                          onClick={() => void handleDeletePack(pack.id)}
                          className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 px-2 py-0.5 text-[10px] font-semibold text-rose-500 hover:bg-rose-500/10 outline-none focus-visible:ring-1 focus-visible:ring-rose-500"
                        >
                          <Trash2 className="h-2.5 w-2.5" aria-hidden="true" />
                          <span>Delete Cache</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={Boolean(downloadingPack)}
                          data-testid={`piper-download-${pack.id}`}
                          onClick={() => void handleDownloadPack(pack.id)}
                          className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--text-primary)] transition hover:border-[var(--border-strong)] disabled:opacity-45 outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
                        >
                          <Download className="h-2.5 w-2.5" aria-hidden="true" />
                          <span>Download</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              {packError && <p className="text-xs text-rose-700 dark:text-rose-300">{packError}</p>}
            </div>
          </>
        )}{' '}
      </div>
      <ConfirmDeleteDialog {...dialogProps} />
    </div>
  );
}
