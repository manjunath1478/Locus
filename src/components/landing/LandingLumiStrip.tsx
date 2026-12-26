import { useState } from 'react';
import { Sparkles, Volume2 } from 'lucide-react';
import { LumiAvatar } from '@/components/lumi/LumiAvatar';
import { AppleCard } from '@/components/ui/apple';
import { LiquidGlassSurface } from '@/components/ui/LiquidGlassSurface';
import {
  LUMI_ARCHETYPES,
  LUMI_AURA_PALETTES,
  LUMI_VOICE_LANGUAGES,
  type LumiArchetypeId,
  type LumiAuraId,
  type LumiVoiceLanguageId,
} from '@/stores/lumiPreferencesStore';
import { useThemeStore } from '@/stores/useThemeStore';
import type { RadiusPresetId } from '@/lib/themeGeometry';

const SAMPLE_VOICE_LINES: Record<LumiVoiceLanguageId, string> = {
  en: '“Ready to break Module 3 into 25-minute deep focus blocks and quiz your recall.”',
  hinglish: '“Chalo Module 3 ko 25-minute focus sprints mein todte hain aur flashcards save karte hain.”',
  kanglish: '“Module 3 na 25-minute sprint alli mugisona, aamele immediate active recall test maadona.”',
  hi: '“चलिए मॉड्यूल 3 को छोटे फ़ोकस स्प्रिंट में बाँटकर अभी रिविज़न पूरा करते हैं।”',
  kn: '“ಬನ್ನಿ ಮಾಡ್ಯೂಲ್ 3 ಅನ್ನು 25 ನಿಮಿಷಗಳ ಏಕಾಗ್ರತೆಯ ಅವಧಿಗಳಾಗಿ ವಿಂಗಡಿಸಿ ಅಭ್ಯಾಸ ಮಾಡೋಣ.”',
};

const AURA_FOR_ARCHETYPE: Record<LumiArchetypeId, LumiAuraId> = {
  'nova-core': 'nebula-violet',
  'mecha-visor': 'cyber-cyan',
  'kitsune-cyber': 'crimson-nova',
  'prism-sentinel': 'monochrome-frost',
  'pulse-waveform': 'emerald-pulse',
  'halo-drone': 'solar-amber',
};

const RADIUS_PREVIEW: Array<{ id: RadiusPresetId; label: string }> = [
  { id: 'sharp', label: 'Sharp' },
  { id: 'crisp', label: 'Crisp' },
  { id: 'apple', label: 'Apple' },
  { id: 'plush', label: 'Plush' },
  { id: 'max', label: 'Max' },
];

/**
 * Interactive Lumi AI & Apple Craft strip showing all 6 live Flagship Avatars,
 * 5 Indian Voice languages, and global corner-roundness craft.
 */
export function LandingLumiStrip() {
  const [selectedArchetype, setSelectedArchetype] = useState<LumiArchetypeId>('nova-core');
  const [selectedLang, setSelectedLang] = useState<LumiVoiceLanguageId>('hinglish');

  const cornerRadius = useThemeStore((s) => s.radiusPreset);
  const setCornerRadius = useThemeStore((s) => s.setRadiusPreset);

  const activeArchetype =
    LUMI_ARCHETYPES.find((a) => a.id === selectedArchetype) ?? LUMI_ARCHETYPES[0];
  const activeAura = AURA_FOR_ARCHETYPE[selectedArchetype];
  const activeAuraMeta =
    LUMI_AURA_PALETTES.find((p) => p.id === activeAura) ?? LUMI_AURA_PALETTES[0];
  const activeLang =
    LUMI_VOICE_LANGUAGES.find((l) => l.id === selectedLang) ?? LUMI_VOICE_LANGUAGES[0];

  return (
    <section
      id="lumi-ai"
      aria-labelledby="landing-lumi-heading"
      className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16"
    >
      <LiquidGlassSurface
        className="overflow-hidden rounded-locus-lg p-6 sm:p-8"
      >
        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
          {/* Left: 6 Flagship Avatars + Live Interactive Stage */}
          <div className="space-y-4 lg:col-span-6">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-primary)]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>6 Flagship Avatars · Apple Liquid Glass Craft</span>
            </div>

            <h2
              id="landing-lumi-heading"
              className="font-display text-2xl font-semibold tracking-tight text-[#1C1917] dark:text-white sm:text-3xl"
            >
              Meet Lumi. Built for how Indian students actually study.
            </h2>

            <AppleCard
              surface="inset"
              padding="md"
              className="flex items-center gap-4 rounded-locus-md"
            >
              <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-locus-md bg-[#FDFCF8] dark:bg-black/60">
                <LumiAvatar
                  archetype={selectedArchetype}
                  aura={activeAura}
                  pose="speaking"
                  size={68}
                />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-[#1C1917] dark:text-white">
                    {activeArchetype.label}
                  </span>
                  <span
                    className="rounded-full px-2 py-0.5 text-[10.5px] font-medium"
                    style={{
                      backgroundColor: activeAuraMeta.soft,
                      color: activeAuraMeta.primary,
                    }}
                  >
                    {activeAuraMeta.label}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#57534E] dark:text-slate-300">
                  {activeArchetype.tagline} · Interactive SVG optics + voice aura sync.
                </p>
              </div>
            </AppleCard>

            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {LUMI_ARCHETYPES.map((arch) => {
                const active = arch.id === selectedArchetype;
                return (
                  <button
                    key={arch.id}
                    type="button"
                    onClick={() => setSelectedArchetype(arch.id)}
                    aria-pressed={active}
                    className={`flex min-h-[44px] flex-col items-center gap-1.5 rounded-locus-sm border px-2 py-2.5 text-center transition outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)] ${
                      active
                        ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[#1C1917] dark:text-white'
                        : 'border-[rgba(28,25,23,0.09)] bg-[#FDFCF8] text-[#57534E] hover:border-[rgba(28,25,23,0.18)] dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-300'
                    }`}
                  >
                    <LumiAvatar
                      archetype={arch.id}
                      aura={AURA_FOR_ARCHETYPE[arch.id]}
                      pose="idle"
                      size={32}
                    />
                    <span className="truncate w-full text-[10px] font-medium">
                      {arch.label.split(' ')[0]}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: 5-Language Indian Voice Pills + Global Corner Roundness Live Preview */}
          <div className="space-y-5 lg:col-span-6">
            <AppleCard surface="solid" padding="md" className="space-y-3 rounded-locus-md">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1C1917] dark:text-white">
                  <Volume2 className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                  <span>5-Language Indian Voice</span>
                </span>
                <span className="font-mono text-[10.5px] text-[#78716C] dark:text-slate-400">
                  {activeLang.scriptLabel}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {LUMI_VOICE_LANGUAGES.map((lang) => {
                  const active = lang.id === selectedLang;
                  return (
                    <button
                      key={lang.id}
                      type="button"
                      onClick={() => setSelectedLang(lang.id)}
                      aria-pressed={active}
                      className={`min-h-[36px] rounded-full border px-3 py-1 text-xs font-medium transition outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)] ${
                        active
                          ? 'border-[var(--accent-border)] bg-[var(--accent-primary)] text-white'
                          : 'border-[rgba(28,25,23,0.09)] bg-[rgba(28,25,23,0.05)] text-[#57534E] hover:bg-[rgba(28,25,23,0.08)] dark:border-white/[0.08] dark:bg-white/[0.05] dark:text-slate-300'
                      }`}
                    >
                      {lang.shortLabel}
                    </button>
                  );
                })}
              </div>

              <p className="rounded-locus-sm border border-[rgba(28,25,23,0.09)] bg-[rgba(28,25,23,0.04)] px-3.5 py-2.5 text-xs leading-relaxed text-[#1C1917] dark:border-white/[0.07] dark:bg-white/[0.04] dark:text-slate-200">
                {SAMPLE_VOICE_LINES[selectedLang]}
              </p>
            </AppleCard>

            <AppleCard surface="solid" padding="md" className="space-y-2.5 rounded-locus-md">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#1C1917] dark:text-white">
                  Global Corner Roundness Engine
                </span>
                <span className="font-mono text-[10.5px] text-[#78716C] dark:text-slate-400">
                  --locus-r-* live
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {RADIUS_PREVIEW.map((preset) => {
                  const active = cornerRadius === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setCornerRadius(preset.id)}
                      aria-pressed={active}
                      className={`min-h-[36px] rounded-locus-sm border px-3 py-1.5 text-xs font-medium transition outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)] ${
                        active
                          ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                          : 'border-[rgba(28,25,23,0.09)] bg-[rgba(28,25,23,0.05)] text-[#57534E] hover:text-[#1C1917] dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-300'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </AppleCard>
          </div>
        </div>
      </LiquidGlassSurface>
    </section>
  );
}
