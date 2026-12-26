import type { ThemeId } from '@/types/database';

export interface RitualCopySet {
  greeting: string;
  focusCta: string;
  batchCta: string;
  streakLabel: string;
  milestoneMessage: string;
  workspaceSubtitle: string;
}

const STANDARD_COPY: RitualCopySet = {
  greeting: 'Ready for a focused session.',
  focusCta: 'Start Focus Session',
  batchCta: 'Resume Lecture Batch',
  streakLabel: 'Active Streak',
  milestoneMessage: 'Session complete. Progress saved to your workspace.',
  workspaceSubtitle: 'Switch workspaces without losing music, timer, or focus.',
};

const RITUAL_COPY_BY_THEME: Record<ThemeId, RitualCopySet> = {
  'studio-matte': {
    greeting: 'Ready when you are',
    focusCta: 'Start Focus Session',
    batchCta: 'Resume Lecture',
    streakLabel: 'Study Streak',
    milestoneMessage: 'Session complete. Progress saved.',
    workspaceSubtitle: 'Calm matte workspace built for uninterrupted study.',
  },
  'warm-paper': {
    greeting: 'Open desk, calm focus',
    focusCta: 'Begin Study Block',
    batchCta: 'Return to Lectures',
    streakLabel: 'Paper Desk Streak',
    milestoneMessage: 'Another thoughtful hour logged.',
    workspaceSubtitle: 'Warm parchment daylight and gentle evening focus.',
  },
  'botanical-sage': {
    greeting: 'Settle in and focus deeply',
    focusCta: 'Enter Calm Focus',
    batchCta: 'Continue Coursework',
    streakLabel: 'Growth Streak',
    milestoneMessage: 'Steady focus logged.',
    workspaceSubtitle: 'Eucalyptus-calm workspace for long study sessions.',
  },
  'nordic-code': {
    greeting: 'Clear head, clean work',
    focusCta: 'Start Deep Work',
    batchCta: 'Resume Technical Track',
    streakLabel: 'Deep Work Streak',
    milestoneMessage: 'Sprint complete. Momentum preserved.',
    workspaceSubtitle: 'High-clarity arctic slate for problem solving and code.',
  },
  'midnight-library': {
    greeting: 'Quiet hours ahead',
    focusCta: 'Begin Reading Block',
    batchCta: 'Resume Study Archive',
    streakLabel: 'Night Study Streak',
    milestoneMessage: 'Quiet session logged.',
    workspaceSubtitle: 'Candlelit late-night study with zero harsh glare.',
  },
  default: {
    greeting: 'Precision focus, zero clutter.',
    focusCta: 'Enter Deep Focus',
    batchCta: 'Continue Study Stream',
    streakLabel: 'Focus Streak',
    milestoneMessage: 'Deep focus locked in. Momentum preserved.',
    workspaceSubtitle: 'Your unified learning operating system across every goal.',
  },
  baahubali: {
    greeting: 'Stand tall. Conquer today’s syllabus.',
    focusCta: 'Command the Session',
    batchCta: 'March Into Lectures',
    streakLabel: 'Imperial Streak',
    milestoneMessage: 'Victory sealed. Another fortress of mastery claimed.',
    workspaceSubtitle: 'Lead Upgrade Yourself, CIE, and Exam with royal discipline.',
  },
  rrr: {
    greeting: 'Channel fire for speed, water for clarity.',
    focusCta: 'Ignite Sprint',
    batchCta: 'Launch Course Surge',
    streakLabel: 'Twin-Spark Streak',
    milestoneMessage: 'Sprint ignited. Unstoppable kinetic rhythm unlocked.',
    workspaceSubtitle: 'Dual-force momentum across technical skills and exams.',
  },
  kgf: {
    greeting: 'Every hour forged in silence builds an empire.',
    focusCta: 'Forge Mastery',
    batchCta: 'Mine Next Lecture',
    streakLabel: 'Gold Ingot Streak',
    milestoneMessage: 'Forged in gold. Your discipline just raised the standard.',
    workspaceSubtitle: 'High-stakes grit across every workspace and deadline.',
  },
  ramayana: {
    greeting: 'Still the mind. Devote this hour to wisdom.',
    focusCta: 'Begin Tapasya',
    batchCta: 'Enter Sacred Study',
    streakLabel: 'Diya Flame Streak',
    milestoneMessage: 'Tapasya fulfilled. Clarity deepens with every lamp lit.',
    workspaceSubtitle: 'Steady, luminous devotion across study and revision.',
  },
  cricket: {
    greeting: 'Eyes set on the ball. Build a match-winning innings.',
    focusCta: 'Start Innings',
    batchCta: 'Open Next Over',
    streakLabel: 'Century Streak',
    milestoneMessage: 'Well played! Clean boundary logged on the scoreboard.',
    workspaceSubtitle: 'Pace your preparation from nets practice to final exam.',
  },
  spiderman: {
    greeting: 'With Great Focus...',
    focusCta: 'Swing Into Focus',
    batchCta: 'Swing Into Lectures',
    streakLabel: 'Web-Slinger Streak',
    milestoneMessage: 'Clean landing. Another study objective locked in.',
    workspaceSubtitle: 'Tactical precision across Upgrade Yourself, CIE, and Exam.',
  },
  avengers: {
    greeting: 'Suit Up, Avenger',
    focusCta: 'Assemble Focus',
    batchCta: 'Launch Briefing Stream',
    streakLabel: "Earth's Mightiest Streak",
    milestoneMessage: 'Arc reactor at 100%. Mission milestone secured.',
    workspaceSubtitle: 'Stark-grade clarity across every study workspace.',
  },
  custom: {
    greeting: 'Your personal sanctuary is ready.',
    focusCta: 'Enter Deep Focus',
    batchCta: 'Resume Batch Study',
    streakLabel: 'Personal Streak',
    milestoneMessage: 'Milestone captured in your personal learning vault.',
    workspaceSubtitle: 'Tailored visuals, uninterrupted workflow across spaces.',
  },
};

export interface CustomRitualOverride {
  name?: string;
  greeting?: string;
  focusCta?: string;
}

let activeCustomRitualOverride: CustomRitualOverride | null = null;

export function setActiveCustomRitualCopy(
  override: CustomRitualOverride | null,
): void {
  activeCustomRitualOverride = override;
}

export function getRitualCopy(
  themeId: ThemeId,
  ritualCopyOn: boolean,
  customOverride?: CustomRitualOverride | null,
): RitualCopySet {
  if (!ritualCopyOn) {
    return STANDARD_COPY;
  }
  const base = RITUAL_COPY_BY_THEME[themeId] ?? STANDARD_COPY;
  const resolvedCustom =
    customOverride !== undefined
      ? customOverride
      : themeId === 'custom'
        ? activeCustomRitualOverride
        : null;

  if (!resolvedCustom) {
    return base;
  }

  return {
    ...base,
    greeting: resolvedCustom.greeting?.trim() || base.greeting,
    focusCta: resolvedCustom.focusCta?.trim() || base.focusCta,
    streakLabel: resolvedCustom.name?.trim()
      ? `${resolvedCustom.name.trim()} Streak`
      : base.streakLabel,
  };
}
