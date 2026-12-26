import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import {
  ArrowRight,
  CheckCircle2,
  Code2,
  Mic,
  Play,
  ShieldCheck,
  Sparkles,
  Terminal,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { LumiAvatar } from '@/components/lumi/LumiAvatar';
import {
  AppleButton,
  AppleCard,
  AppleSegmentedControl,
} from '@/components/ui/apple';

export interface LandingHeroProps {
  isSignedIn: boolean;
  loading?: boolean;
  error?: string | null;
  onLaunchApp: () => void;
}

type HeroPreviewTab = 'batchify' | 'lumi' | 'code';

const PREVIEW_TABS = [
  { id: 'batchify' as const, label: 'Batchify Cockpit', icon: <Play className="h-3.5 w-3.5" aria-hidden="true" /> },
  { id: 'lumi' as const, label: 'Lumi Voice Co-Pilot', icon: <Mic className="h-3.5 w-3.5" aria-hidden="true" /> },
  { id: 'code' as const, label: 'Code Studio', icon: <Code2 className="h-3.5 w-3.5" aria-hidden="true" /> },
];

const TRUST_PILLS = [
  '100% Offline-First (Dexie)',
  'True OLED Dark & Light',
  'Zero Subscriptions',
] as const;

/**
 * Apple Keynote hero section with monochrome/gradient headline contrast,
 * clear launch CTAs, and an interactive 3-tab macOS window preview.
 */
export function LandingHero({
  isSignedIn,
  loading = false,
  error,
  onLaunchApp,
}: LandingHeroProps) {
  const [previewTab, setPreviewTab] = useState<HeroPreviewTab>('batchify');
  const prefersReduced = useReducedMotion();

  return (
    <section
      id="top"
      className="relative mx-auto max-w-6xl px-4 pt-12 pb-16 sm:px-6 sm:pt-16 lg:pt-20"
    >
      <div className="mx-auto max-w-3xl text-center">
        <div className="inline-flex items-center gap-2 rounded-full border border-[rgba(28,25,23,0.09)] bg-[#FDFCF8] px-3.5 py-1 text-[11px] font-medium text-[#57534E] shadow-[0_2px_10px_rgba(28,25,23,0.04)] dark:border-white/[0.1] dark:bg-white/[0.06] dark:text-slate-300 dark:shadow-none">
          <Sparkles className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
          <span>Apple-Grade Study Architecture · Built for Students</span>
        </div>

        <h1 className="mt-5 font-display text-4xl font-semibold tracking-[-0.03em] text-[#1C1917] dark:text-white sm:text-6xl sm:leading-[1.04]">
          Your Offline-First{' '}
          <span className="bg-gradient-to-r from-[var(--accent-primary)] via-indigo-500 to-cyan-500 bg-clip-text text-transparent dark:from-white dark:via-slate-200 dark:to-[var(--accent-primary)]">
            Learning OS.
          </span>
        </h1>

        <p className="mx-auto mt-5 max-w-2xl text-base leading-relaxed text-[#57534E] dark:text-slate-300 sm:text-lg">
          Courses, AI co-pilot, offline code compiler, flashcards, and deep focus —
          unified in one fast workspace.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <AppleButton
            variant="primary"
            size="lg"
            loading={loading}
            onClick={onLaunchApp}
            rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
            data-testid="landing-guest-btn"
          >
            {isSignedIn ? 'Continue Studying' : 'Launch LOCUS'}
          </AppleButton>

          <a
            href="#features"
            className="inline-flex min-h-[46px] items-center justify-center rounded-locus-sm border border-[rgba(28,25,23,0.12)] bg-[#FDFCF8] px-5 text-sm font-semibold text-[#1C1917] shadow-[0_2px_10px_rgba(28,25,23,0.04)] transition hover:bg-[rgba(28,25,23,0.05)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)] dark:border-white/[0.12] dark:bg-white/[0.08] dark:text-white dark:hover:bg-white/[0.13]"
          >
            Explore Features
          </a>
        </div>

        {!isSignedIn ? (
          <div className="mt-3">
            <Link
              to="/auth"
              data-testid="landing-hero-cta"
              className="inline-flex items-center gap-1 rounded-locus-xs px-2 py-1 text-xs font-medium text-[#78716C] transition hover:text-[var(--accent-primary)] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)] dark:text-slate-400"
            >
              <span>Have a cloud workspace? Sign in or sync devices</span>
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>
        ) : (
          <Link to="/" data-testid="landing-hero-cta" className="sr-only">
            Continue Studying
          </Link>
        )}

        {error ? (
          <p className="mt-3 text-xs text-rose-600 dark:text-rose-400" role="alert">
            {error}
          </p>
        ) : null}

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          {TRUST_PILLS.map((pill) => (
            <span
              key={pill}
              className="inline-flex items-center gap-1.5 rounded-full border border-[rgba(28,25,23,0.09)] bg-[#FDFCF8] px-3 py-1 text-[11px] font-medium text-[#57534E] dark:border-white/[0.08] dark:bg-white/[0.04] dark:text-slate-300"
            >
              <CheckCircle2 className="h-3 w-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <span>{pill}</span>
            </span>
          ))}
        </div>
      </div>

      {/* Interactive Live-Styled Product Stage */}
      <div className="mt-10 sm:mt-12">
        <div className="mb-4 flex justify-center">
          <AppleSegmentedControl
            items={PREVIEW_TABS}
            value={previewTab}
            onChange={setPreviewTab}
            ariaLabel="Interactive LOCUS workspace preview"
            size="md"
          />
        </div>

        <AppleCard
          surface="solid"
          padding="none"
          className="overflow-hidden rounded-locus-lg border border-[rgba(28,25,23,0.09)] bg-[#FDFCF8] shadow-[0_18px_50px_-14px_rgba(28,25,23,0.12)] dark:border-white/[0.1] dark:bg-[#090A0D] dark:shadow-[0_28px_80px_-20px_rgba(0,0,0,0.85)]"
        >
          {/* macOS Window Titlebar */}
          <div className="flex items-center justify-between border-b border-[rgba(28,25,23,0.09)] bg-[rgba(28,25,23,0.04)] px-4 py-2.5 dark:border-white/[0.07] dark:bg-[#0F1014]">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-400/90" />
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400/90" />
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/90" />
            </div>
            <span className="font-mono text-[11px] font-medium text-[#57534E] dark:text-slate-400">
              {previewTab === 'batchify'
                ? 'locus://batches/cs-301 · 3-Region Locked Cockpit'
                : previewTab === 'lumi'
                  ? 'locus://lumi · Co-Pilot + Indian Voice'
                  : 'locus://code-studio · Offline Compiler & DSA Runner'}
            </span>
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
              Local First
            </span>
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={previewTab}
              initial={prefersReduced ? false : { opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              className="p-4 sm:p-6"
            >
              {previewTab === 'batchify' ? (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <div className="space-y-3 lg:col-span-8">
                    <div className="flex items-center justify-between rounded-locus-sm border border-[rgba(28,25,23,0.09)] bg-[rgba(28,25,23,0.04)] px-3 py-2 text-xs dark:border-white/[0.08] dark:bg-white/[0.04]">
                      <span className="truncate font-semibold text-[#1C1917] dark:text-white">
                        14 / 42 · Dynamic Programming: Optimal Substructure &amp; DAGs
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-[var(--accent-primary)]">
                        14m left
                      </span>
                    </div>
                    <div className="relative flex aspect-video items-center justify-center overflow-hidden rounded-locus-md bg-black text-white">
                      <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_30%,rgba(99,102,241,0.32),transparent_60%),linear-gradient(135deg,#0B0D14_0%,#050507_100%)]" />
                      <div className="relative z-10 flex flex-col items-center gap-3 px-6 text-center">
                        <div className="rounded-locus-sm border border-white/15 bg-white/10 px-4 py-2 font-mono text-xs sm:text-sm">
                          dp[i][w] = max(dp[i-1][w], val[i] + dp[i-1][w - wt[i]])
                        </div>
                        <span className="text-[11px] text-slate-300">
                          Locked 16:9 Stage · Click-Shield Shortcuts (`Space`, `J`, `L`, `C`) Active
                        </span>
                      </div>
                      <div className="absolute inset-x-3 bottom-2.5 flex items-center justify-between rounded-locus-xs bg-black/70 px-3 py-1.5 text-[11px] backdrop-blur-md">
                        <span>▶ 18:42 / 32:10</span>
                        <div className="h-1 flex-1 mx-3 overflow-hidden rounded-full bg-white/20">
                          <div className="h-full w-[58%] rounded-full bg-[var(--accent-primary)]" />
                        </div>
                        <span className="font-mono text-[10px]">1.25x · CC</span>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <div className="rounded-locus-sm border border-[rgba(28,25,23,0.09)] bg-[rgba(28,25,23,0.04)] p-3 dark:border-white/[0.08] dark:bg-white/[0.03]">
                        <div className="text-[11px] font-semibold text-[#1C1917] dark:text-slate-100">
                          Timestamped Note · [18:40]
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-[#57534E] dark:text-slate-400">
                          Always topological-sort states before iterative bottom-up transitions.
                        </p>
                      </div>
                      <div className="rounded-locus-sm border border-[rgba(28,25,23,0.09)] bg-[rgba(28,25,23,0.04)] p-3 dark:border-white/[0.08] dark:bg-white/[0.03]">
                        <div className="text-[11px] font-semibold text-[#1C1917] dark:text-slate-100">
                          Alive Pace Forecast
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-[#57534E] dark:text-slate-400">
                          45m/day finishes 4 days before GATE Prelims · High-Yield Exam Track.
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2.5 rounded-locus-md border border-[rgba(28,25,23,0.09)] bg-[rgba(28,25,23,0.04)] p-3 dark:border-white/[0.08] dark:bg-white/[0.03] lg:col-span-4">
                    <div className="grid grid-cols-3 gap-1 rounded-locus-sm bg-[rgba(28,25,23,0.06)] p-1 text-center text-[11px] font-medium dark:bg-white/[0.06]">
                      <span className="rounded-locus-xs bg-[#FDFCF8] py-1 text-[#1C1917] shadow-xs dark:bg-[#181920] dark:text-white">
                        Curriculum
                      </span>
                      <span className="py-1 text-[#78716C] dark:text-slate-400">AI Tutor</span>
                      <span className="py-1 text-[#78716C] dark:text-slate-400">Scratchpad</span>
                    </div>
                    {[
                      { mod: '01 · Asymptotics & Recurrences', status: '4/4 Mastered' },
                      { mod: '02 · Greedy & Divide-Conquer', status: '6/6 Mastered' },
                      { mod: '03 · Dynamic Programming', status: '3/7 Active' },
                      { mod: '04 · Graph Shortest Paths', status: '0/5 Up Next' },
                    ].map((row, idx) => (
                      <div
                        key={row.mod}
                        className={`rounded-locus-sm border px-3 py-2 text-xs ${
                          idx === 2
                            ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[#1C1917] dark:text-white'
                            : 'border-[rgba(28,25,23,0.08)] bg-[#FDFCF8] text-[#57534E] dark:border-white/[0.06] dark:bg-white/[0.03] dark:text-slate-300'
                        }`}
                      >
                        <div className="font-medium">{row.mod}</div>
                        <div className="mt-0.5 font-mono text-[10px] opacity-75">{row.status}</div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : previewTab === 'lumi' ? (
                <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-12">
                  <div className="flex flex-col items-center justify-center gap-3 rounded-locus-md border border-[rgba(28,25,23,0.09)] bg-[rgba(28,25,23,0.04)] py-6 dark:border-white/[0.08] dark:bg-white/[0.03] md:col-span-5">
                    <LumiAvatar
                      archetype="nova-core"
                      aura="cyber-cyan"
                      pose="speaking"
                      size={112}
                    />
                    <div className="text-center">
                      <div className="text-xs font-semibold text-[#1C1917] dark:text-white">
                        Nova Core · Cyber Cyan Aura
                      </div>
                      <div className="mt-1 flex flex-wrap justify-center gap-1.5 text-[10.5px]">
                        <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 font-medium text-[var(--accent-primary)]">
                          Hinglish Voice Active
                        </span>
                        <span className="rounded-full border border-[rgba(28,25,23,0.09)] px-2 py-0.5 text-[#57534E] dark:border-white/10 dark:text-slate-300">
                          Co-Pilot Mode
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-3 md:col-span-7">
                    <div className="rounded-locus-md border border-[rgba(28,25,23,0.09)] bg-[rgba(28,25,23,0.04)] p-3.5 text-xs dark:border-white/[0.08] dark:bg-white/[0.04]">
                      <div className="font-mono text-[10.5px] uppercase tracking-wider text-[#78716C]">
                        You (Voice)
                      </div>
                      <p className="mt-1 font-medium text-[#1C1917] dark:text-white">
                        “Lumi, lecture 14 ke Bellman-Ford traps se 6 flashcards banao aur revision queue mein daal do.”
                      </p>
                    </div>
                    <div className="rounded-locus-md border border-[var(--accent-border)] bg-[var(--accent-soft)] p-3.5 text-xs">
                      <div className="font-mono text-[10.5px] uppercase tracking-wider text-[var(--accent-primary)]">
                        Lumi AI Co-Pilot
                      </div>
                      <p className="mt-1 leading-relaxed text-[#1C1917] dark:text-slate-100">
                        Sorted! Created a 6-card deck covering negative-weight cycle detection ($O(VE)$) and saved your Day-3 spaced-repetition checkpoint in Revision Radar.
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FDFCF8] px-2.5 py-1 text-[10.5px] font-semibold text-emerald-700 dark:bg-black/60 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Saved 6 Flashcards · Verified
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FDFCF8] px-2.5 py-1 text-[10.5px] font-semibold text-emerald-700 dark:bg-black/60 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Revision Radar Scheduled
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <div className="rounded-locus-md border border-[rgba(28,25,23,0.09)] bg-[#0D1017] p-4 font-mono text-xs text-slate-200 lg:col-span-7">
                    <div className="mb-2.5 flex items-center justify-between border-b border-white/10 pb-2 text-[11px] text-slate-400">
                      <span>solution.cpp · C++17 Offline Runtime</span>
                      <span className="rounded-full bg-cyan-500/15 px-2 py-0.5 text-cyan-300">
                        Auto-Routed
                      </span>
                    </div>
                    <pre className="overflow-x-auto leading-relaxed">
{`int lowerBound(vector<int>& nums, int target) {
  int lo = 0, hi = (int)nums.size();
  while (lo < hi) {
    int mid = lo + (hi - lo) / 2;
    if (nums[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}`}
                    </pre>
                  </div>
                  <div className="flex flex-col justify-between gap-3 rounded-locus-md border border-[rgba(28,25,23,0.09)] bg-[rgba(28,25,23,0.04)] p-4 dark:border-white/[0.08] dark:bg-white/[0.03] lg:col-span-5">
                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1C1917] dark:text-white">
                        <Terminal className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                        <span>DSA Test-Case Runner</span>
                      </div>
                      {[
                        'Case 1 · Sorted array [1,3,5,6], target 5 -> idx 2 (0.01s)',
                        'Case 2 · Missing boundary target 7 -> idx 4 (0.01s)',
                        'Case 3 · Duplicate cluster lower bound -> PASSED',
                      ].map((tc) => (
                        <div
                          key={tc}
                          className="flex items-center gap-2 rounded-locus-xs border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1.5 font-mono text-[11px] text-emerald-800 dark:text-emerald-300"
                        >
                          <CheckCircle2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span className="truncate">{tc}</span>
                        </div>
                      ))}
                    </div>
                    <p className="text-[11px] text-[#78716C] dark:text-slate-400">
                      Zero server cost · Also supports Python, C, JS, TS, SQL &amp; invisible LiveCodes HTML/CSS/React preview.
                    </p>
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </AppleCard>
      </div>
    </section>
  );
}
