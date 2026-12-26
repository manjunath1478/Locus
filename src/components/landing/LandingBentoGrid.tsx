import {
  Bot,
  CalendarRange,
  Code2,
  Compass,
  Layers,
  MonitorPlay,
  Sparkles,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { AppleCard } from '@/components/ui/apple';

const BENTO_CARDS = [
  {
    id: 'batchify',
    span: 'md:col-span-2 lg:col-span-4',
    eyebrow: 'Batchify Study Cockpit',
    title: 'Locked 3-region video cockpit built for hours of real deep work.',
    description:
      'Locked YouTube-style player with zero scroll jumps, side-by-side Code Along split view, timestamped Markdown notes, alive pace predictions, comment gems, and course Mind Maps.',
    icon: MonitorPlay,
    tags: ['3-Region Locked Player', 'Code Along Split', 'Timestamped Notes', 'Pace Forecast', 'Mind Maps'],
  },
  {
    id: 'lumi',
    span: 'md:col-span-1 lg:col-span-2',
    eyebrow: 'Lumi AI Co-Pilot',
    title: 'Voice companion with full-site action control.',
    description:
      'Runs real actions across LOCUS with 5-language Indian voice (EN, Hinglish, Kanglish, Hindi, Kannada), 6 flagship avatars, and 4 companion modes (Co-Pilot, Motivate, Wellbeing, Support).',
    icon: Bot,
    tags: ['Site Automation', '5-Lang Voice', '6 Avatars'],
  },
  {
    id: 'ai-drawer',
    span: 'md:col-span-1 lg:col-span-3',
    eyebrow: 'In-Page AI Tools & Modular Studio',
    title: 'Slide-over AI drawer from any route — zero lost context.',
    description:
      'Summon page-scoped AI inside lectures, PDFs, or notes. Renders KaTeX formulas, opens Study Canvas, and commits directly into Flashcards, Library Notes, and Tasks with verified saves.',
    icon: Sparkles,
    tags: ['Page-Scoped Drawer', 'KaTeX Math', 'Study Canvas', 'Verified Save Bridge'],
  },
  {
    id: 'code-studio',
    span: 'md:col-span-2 lg:col-span-3',
    eyebrow: 'Auto-Routing Code Studio',
    sectionId: 'code-studio',
    title: 'Offline browser runtime for C, C++, Python, JS, TS & SQL.',
    description:
      'Write, dry-run, and validate against multi-case DSA test suites locally inside the browser, plus an invisible LiveCodes sandbox for HTML, CSS, and React experiments.',
    icon: Code2,
    tags: ['6 Offline Languages', 'DSA Test Runner', 'LiveCodes Sandbox'],
  },
  {
    id: 'daily-os',
    span: 'md:col-span-2 lg:col-span-6',
    eyebrow: 'Complete Daily Study OS',
    title: 'Everything after the lecture — unified in Dexie local storage.',
    description:
      'Tasks, Time-Block Planner, Habits, Pomodoro & Zen Soundscapes, Spaced-Repetition Revision Radar, Feynman Mode active recall, and Sticky Walls — synced seamlessly without clutter.',
    icon: CalendarRange,
    tags: [
      'Tasks & Kanban',
      'Time-Block Planner',
      'Habits Tracker',
      'Pomodoro & Zen Audio',
      'Revision Radar',
      'Feynman Mode',
      'Sticky Walls',
      'PDF Sanctuary',
    ],
  },
] as const;

/**
 * Asymmetric Apple Bento Grid showcasing ONLY verified real features inside LOCUS.
 */
export function LandingBentoGrid() {
  const prefersReduced = useReducedMotion();

  return (
    <section
      id="features"
      aria-labelledby="landing-bento-heading"
      className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20"
    >
      <div className="mb-8 max-w-2xl">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[var(--accent-primary)] uppercase">
          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Real Architecture · Zero Fluff</span>
        </div>
        <h2
          id="landing-bento-heading"
          className="mt-2 font-display text-3xl font-semibold tracking-[-0.025em] text-[#1C1917] dark:text-white sm:text-4xl"
        >
          Every study workflow engineered into one quiet surface.
        </h2>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-6">
        {BENTO_CARDS.map((card, index) => {
          const Icon = card.icon;
          return (
            <motion.div
              key={card.id}
              id={'sectionId' in card ? card.sectionId : undefined}
              initial={prefersReduced ? false : { opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{ duration: 0.28, delay: index * 0.04 }}
              className={card.span}
            >
              <AppleCard
                surface="solid"
                padding="lg"
                className="flex h-full flex-col justify-between gap-5 rounded-locus-lg"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--accent-primary)]">
                      <span className="flex h-8 w-8 items-center justify-center rounded-locus-sm bg-[var(--accent-soft)]">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span>{card.eyebrow}</span>
                    </span>
                    <Compass className="h-3.5 w-3.5 text-[#78716C]/70" aria-hidden="true" />
                  </div>

                  <h3 className="mt-4 font-display text-xl font-semibold tracking-tight text-[#1C1917] dark:text-white">
                    {card.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#57534E] dark:text-slate-300">
                    {card.description}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {card.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full border border-[rgba(28,25,23,0.09)] bg-[rgba(28,25,23,0.05)] px-2.5 py-1 text-[11px] font-medium text-[#57534E] dark:border-white/[0.08] dark:bg-white/[0.05] dark:text-slate-300"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </AppleCard>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
