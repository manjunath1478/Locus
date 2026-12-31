import type { ColorMode, SurfaceFinish, ThemeId } from '@/types/database';

export type CoreThemeIconFileName =
  | 'dashboard'
  | 'tasks'
  | 'planner'
  | 'habits'
  | 'library'
  | 'sticky-walls'
  | 'tools'
  | 'music'
  | 'ai'
  | 'analytics'
  | 'batches'
  | 'revision';

export type ExtendedThemeIconFileName =
  | 'focus'
  | 'workspace'
  | 'settings'
  | 'standby'
  | 'lumi'
  | 'code-studio'
  | 'flashcards'
  | 'formula-sheets'
  | 'whiteboard'
  | 'goals'
  | 'mind-maps'
  | 'quiz-builder';

export type ExtraThemeIconFileName =
  | 'study'
  | 'more'
  | 'streak'
  | 'notifications';

export type BuiltinDiskIconFileName =
  | CoreThemeIconFileName
  | ExtendedThemeIconFileName;

export type ThemeIconFileName =
  | CoreThemeIconFileName
  | ExtendedThemeIconFileName
  | ExtraThemeIconFileName;

export type LocusIconName =
  | ThemeIconFileName
  | 'upgrade-yourself'
  | 'cie'
  | 'exam'
  | 'all-workspaces';

export const THEME_ICON_FILES: readonly CoreThemeIconFileName[] = [
  'dashboard',
  'tasks',
  'planner',
  'habits',
  'library',
  'sticky-walls',
  'tools',
  'music',
  'ai',
  'analytics',
  'batches',
  'revision',
] as const;

export const EXTENDED_ICON_FILES: readonly ExtendedThemeIconFileName[] = [
  'focus',
  'workspace',
  'settings',
  'standby',
  'lumi',
  'code-studio',
  'flashcards',
  'formula-sheets',
  'whiteboard',
  'goals',
  'mind-maps',
  'quiz-builder',
] as const;

export const EXTRA_THEME_ICON_FILES: readonly ExtraThemeIconFileName[] = [
  'study',
  'more',
  'streak',
  'notifications',
] as const;

export const ALL_THEME_ICON_FILES: readonly ThemeIconFileName[] = [
  ...THEME_ICON_FILES,
  ...EXTENDED_ICON_FILES,
  ...EXTRA_THEME_ICON_FILES,
] as const;

export interface ColorModeMeta {
  id: ColorMode;
  label: string;
  shortLabel: string;
  description: string;
}

export interface SurfaceFinishMeta {
  id: SurfaceFinish;
  label: string;
  shortLabel: string;
  description: string;
}

export interface ThemePackMeta {
  id: ThemeId;
  label: string;
  subtitle: string;
  swatchPrimary: string;
  swatchSecondary: string;
  voidHex: string;
  atmosphereLabel: string;
  sfxLabel: string;
}

export const COLOR_MODES: readonly ColorModeMeta[] = [
  {
    id: 'extra-dark',
    label: 'OLED Dark',
    shortLabel: 'OLED Dark',
    description:
      'Pure #000000 OLED canvas with stepped charcoal cards and crisp specular hairlines.',
  },
  {
    id: 'light',
    label: 'Light',
    shortLabel: 'Light',
    description:
      'True Apple Light canvas (#F5F5F7) with crisp white surfaces and high-contrast slate ink.',
  },
] as const;

export const SURFACE_FINISHES: readonly SurfaceFinishMeta[] = [
  {
    id: 'liquid-glass',
    label: '100% Liquid Glass',
    shortLabel: 'Liquid Glass',
    description:
      'Ultra-translucent optical refraction, double specular rim, and cursor-follow sheen.',
  },
  {
    id: 'frosted-glass',
    label: 'Frosted Glass',
    shortLabel: 'Frosted',
    description:
      'Balanced iOS-grade frosted panes with crisp contrast for long multi-pane study sessions.',
  },
  {
    id: 'minimalist',
    label: 'Minimalist',
    shortLabel: 'Minimalist',
    description:
      'Flat matte surfaces, zero blur, and zero particles for maximum speed during exam crunch.',
  },
] as const;

export const STUDY_THEME_PACKS: readonly ThemePackMeta[] = [
  {
    id: 'studio-matte',
    label: 'Studio Matte',
    subtitle: 'Alabaster & OLED Indigo',
    swatchPrimary: '#5B6AD0',
    swatchSecondary: '#818CF8',
    voidHex: '#000000',
    atmosphereLabel: 'Quiet studio depth',
    sfxLabel: 'Silent interface',
  },
  {
    id: 'warm-paper',
    label: 'Kyoto Terracotta',
    subtitle: 'True Light & Terracotta Ink',
    swatchPrimary: '#C46D4E',
    swatchSecondary: '#D6986B',
    voidHex: '#000000',
    atmosphereLabel: 'Warm terracotta accent',
    sfxLabel: 'Silent interface',
  },
  {
    id: 'botanical-sage',
    label: 'Botanical Sage',
    subtitle: 'Matcha Stone & Eucalyptus',
    swatchPrimary: '#4F8A6E',
    swatchSecondary: '#76A98F',
    voidHex: '#000000',
    atmosphereLabel: 'Calm botanical air',
    sfxLabel: 'Silent interface',
  },
  {
    id: 'nordic-code',
    label: 'Nordic Code',
    subtitle: 'Arctic Slate & Sapphire',
    swatchPrimary: '#4B7BEC',
    swatchSecondary: '#7BA1F4',
    voidHex: '#000000',
    atmosphereLabel: 'Crisp deep-work focus',
    sfxLabel: 'Silent interface',
  },
  {
    id: 'midnight-library',
    label: 'Midnight Library',
    subtitle: 'Ivory & Candlelit Brass',
    swatchPrimary: '#C69749',
    swatchSecondary: '#DDB776',
    voidHex: '#000000',
    atmosphereLabel: 'Late-night brass glow',
    sfxLabel: 'Silent interface',
  },
] as const;

export const STUDY_THEME_IDS = new Set<ThemeId>(
  STUDY_THEME_PACKS.map((p) => p.id),
);

export const THEME_PACKS: readonly ThemePackMeta[] = [
  {
    id: 'default',
    label: 'Default',
    subtitle: 'Customizable Glass Prism',
    swatchPrimary: '#8B5CF6',
    swatchSecondary: '#00F0FF',
    voidHex: '#050508',
    atmosphereLabel: 'Optical prism dust',
    sfxLabel: 'Frosted glass tap chime',
  },
  {
    id: 'baahubali',
    label: 'Baahubali',
    subtitle: 'Mahishmati Royal Gold',
    swatchPrimary: '#E5A93C',
    swatchSecondary: '#F97316',
    voidHex: '#070606',
    atmosphereLabel: 'Rising torch embers',
    sfxLabel: 'Deep resonant royal gong',
  },
  {
    id: 'rrr',
    label: 'RRR',
    subtitle: 'Fire & Water Chiaroscuro',
    swatchPrimary: '#EF4444',
    swatchSecondary: '#0EA5E9',
    voidHex: '#06090F',
    atmosphereLabel: 'Monsoon mist & sparks',
    sfxLabel: 'Dual-tone kinetic pulse',
  },
  {
    id: 'kgf',
    label: 'KGF',
    subtitle: 'Kolar Molten Noir',
    swatchPrimary: '#D4AF37',
    swatchSecondary: '#FBBF24',
    voidHex: '#080807',
    atmosphereLabel: 'Smoky gold dust',
    sfxLabel: 'Metallic anvil resonance',
  },
  {
    id: 'ramayana',
    label: 'Ramayana',
    subtitle: 'Sacred Saffron & Diya',
    swatchPrimary: '#F59E0B',
    swatchSecondary: '#EA580C',
    voidHex: '#090812',
    atmosphereLabel: 'Warm diya bokeh',
    sfxLabel: 'Harmonic temple bell',
  },
  {
    id: 'cricket',
    label: 'Cricket',
    subtitle: 'Floodlit Stadium Turf',
    swatchPrimary: '#10B981',
    swatchSecondary: '#E11D48',
    voidHex: '#050C09',
    atmosphereLabel: 'Stadium floodlight cones',
    sfxLabel: 'Willow-bat leather knock',
  },
  {
    id: 'spiderman',
    label: 'Spider-Man',
    subtitle: 'PS5 Tactical Carbon, Scarlet & Cobalt',
    swatchPrimary: '#DC2626',
    swatchSecondary: '#2563EB',
    voidHex: '#07070A',
    atmosphereLabel: 'Tactical carbon embers',
    sfxLabel: 'Synthetic web-zip sweep',
  },
  {
    id: 'avengers',
    label: 'Avengers',
    subtitle: 'Stark Titanium, Arc-Reactor Cyan & Gold',
    swatchPrimary: '#38BDF8',
    swatchSecondary: '#D97706',
    voidHex: '#05080D',
    atmosphereLabel: 'Arc-reactor telemetry dust',
    sfxLabel: 'Stark repulsor harmonic',
  },
  {
    id: 'custom',
    label: 'Custom',
    subtitle: 'Personal Wallpaper & Accent',
    swatchPrimary: '#8B5CF6',
    swatchSecondary: '#00F0FF',
    voidHex: '#07080D',
    atmosphereLabel: 'Adaptive wallpaper veil',
    sfxLabel: 'Crystalline custom chime',
  },
] as const;

export const ALL_THEME_PACKS: readonly ThemePackMeta[] = [
  ...STUDY_THEME_PACKS,
  ...THEME_PACKS,
];

export const ICON_SLOTS: readonly LocusIconName[] = [
  'dashboard',
  'batches',
  'code-studio',
  'library',
  'revision',
  'focus',
  'study',
  'planner',
  'habits',
  'tasks',
  'sticky-walls',
  'music',
  'analytics',
  'ai',
  'tools',
  'settings',
  'workspace',
  'upgrade-yourself',
  'cie',
  'exam',
  'all-workspaces',
  'streak',
] as const;

export interface IconFallbackGradient {
  from: string;
  via: string;
  to: string;
  rim: string;
  glyphColor: string;
}

const THEME_FALLBACK_PALETTES: Record<
  Exclude<ThemeId, 'custom'>,
  Record<'primary' | 'secondary' | 'warm' | 'cool', IconFallbackGradient>
> = {
  'studio-matte': {
    primary: {
      from: '#8A96E4',
      via: '#5B6AD0',
      to: '#262F6B',
      rim: 'rgba(199,205,244,0.5)',
      glyphColor: '#FFFFFF',
    },
    secondary: {
      from: '#A5B4FC',
      via: '#6366F1',
      to: '#312E81',
      rim: 'rgba(224,231,255,0.48)',
      glyphColor: '#FFFFFF',
    },
    warm: {
      from: '#D4A383',
      via: '#A46D4E',
      to: '#4A2B1C',
      rim: 'rgba(244,225,210,0.45)',
      glyphColor: '#FFFFFF',
    },
    cool: {
      from: '#93B4E8',
      via: '#4F6FA8',
      to: '#1E2D4A',
      rim: 'rgba(209,224,247,0.48)',
      glyphColor: '#FFFFFF',
    },
  },
  'warm-paper': {
    primary: {
      from: '#DF9B82',
      via: '#C46D4E',
      to: '#5B2B1A',
      rim: 'rgba(248,225,214,0.52)',
      glyphColor: '#FFFDF9',
    },
    secondary: {
      from: '#E5B993',
      via: '#C28A5B',
      to: '#593A21',
      rim: 'rgba(250,234,218,0.48)',
      glyphColor: '#FFFDF9',
    },
    warm: {
      from: '#E6A77A',
      via: '#B86A3B',
      to: '#4E2A14',
      rim: 'rgba(252,232,216,0.48)',
      glyphColor: '#FFFDF9',
    },
    cool: {
      from: '#A7B8A8',
      via: '#6C846E',
      to: '#2D3A2E',
      rim: 'rgba(220,231,221,0.45)',
      glyphColor: '#FFFDF9',
    },
  },
  'botanical-sage': {
    primary: {
      from: '#8AC2A5',
      via: '#4F8A6E',
      to: '#1E3D2E',
      rim: 'rgba(206,236,220,0.5)',
      glyphColor: '#FFFFFF',
    },
    secondary: {
      from: '#A3CFBA',
      via: '#649B81',
      to: '#244234',
      rim: 'rgba(216,240,228,0.48)',
      glyphColor: '#FFFFFF',
    },
    warm: {
      from: '#D5C09A',
      via: '#9E8558',
      to: '#443722',
      rim: 'rgba(244,235,218,0.46)',
      glyphColor: '#FFFFFF',
    },
    cool: {
      from: '#8FB5B8',
      via: '#4F7B80',
      to: '#1F3538',
      rim: 'rgba(210,232,234,0.46)',
      glyphColor: '#FFFFFF',
    },
  },
  'nordic-code': {
    primary: {
      from: '#89ABF5',
      via: '#4B7BEC',
      to: '#1D356B',
      rim: 'rgba(206,222,252,0.52)',
      glyphColor: '#FFFFFF',
    },
    secondary: {
      from: '#9CC1F5',
      via: '#5C8BE0',
      to: '#213B6E',
      rim: 'rgba(218,232,252,0.5)',
      glyphColor: '#FFFFFF',
    },
    warm: {
      from: '#C5B097',
      via: '#8F785D',
      to: '#3E3326',
      rim: 'rgba(239,230,220,0.45)',
      glyphColor: '#FFFFFF',
    },
    cool: {
      from: '#98B4CE',
      via: '#577899',
      to: '#223447',
      rim: 'rgba(216,229,240,0.48)',
      glyphColor: '#FFFFFF',
    },
  },
  'midnight-library': {
    primary: {
      from: '#E4C285',
      via: '#C69749',
      to: '#543C15',
      rim: 'rgba(250,236,208,0.55)',
      glyphColor: '#FFFDF7',
    },
    secondary: {
      from: '#DFC69B',
      via: '#AE8B52',
      to: '#4A381D',
      rim: 'rgba(248,238,220,0.5)',
      glyphColor: '#FFFDF7',
    },
    warm: {
      from: '#D8A382',
      via: '#A66844',
      to: '#462817',
      rim: 'rgba(246,225,212,0.48)',
      glyphColor: '#FFFDF7',
    },
    cool: {
      from: '#B5B8C4',
      via: '#6B7082',
      to: '#2B2E38',
      rim: 'rgba(225,227,234,0.45)',
      glyphColor: '#FFFFFF',
    },
  },
  default: {
    primary: {
      from: '#A78BFA',
      via: '#7C3AED',
      to: '#3B0764',
      rim: 'rgba(221,214,254,0.55)',
      glyphColor: '#FFFFFF',
    },
    secondary: {
      from: '#67E8F9',
      via: '#06B6D4',
      to: '#164E63',
      rim: 'rgba(207,250,254,0.55)',
      glyphColor: '#FFFFFF',
    },
    warm: {
      from: '#F472B6',
      via: '#DB2777',
      to: '#500724',
      rim: 'rgba(251,207,232,0.5)',
      glyphColor: '#FFFFFF',
    },
    cool: {
      from: '#60A5FA',
      via: '#2563EB',
      to: '#172554',
      rim: 'rgba(191,219,254,0.5)',
      glyphColor: '#FFFFFF',
    },
  },
  baahubali: {
    primary: {
      from: '#FDE68A',
      via: '#E5A93C',
      to: '#78350F',
      rim: 'rgba(254,243,199,0.6)',
      glyphColor: '#FFFBEB',
    },
    secondary: {
      from: '#FDBA74',
      via: '#EA580C',
      to: '#7C2D12',
      rim: 'rgba(255,237,213,0.55)',
      glyphColor: '#FFF7ED',
    },
    warm: {
      from: '#FCD34D',
      via: '#B8731A',
      to: '#451A03',
      rim: 'rgba(253,230,138,0.55)',
      glyphColor: '#FFFBEB',
    },
    cool: {
      from: '#E5A93C',
      via: '#92400E',
      to: '#291206',
      rim: 'rgba(253,224,71,0.45)',
      glyphColor: '#FEF3C7',
    },
  },
  rrr: {
    primary: {
      from: '#FCA5A5',
      via: '#EF4444',
      to: '#7F1D1D',
      rim: 'rgba(254,202,202,0.55)',
      glyphColor: '#FFFFFF',
    },
    secondary: {
      from: '#7DD3FC',
      via: '#0EA5E9',
      to: '#0C4A6E',
      rim: 'rgba(186,230,253,0.58)',
      glyphColor: '#FFFFFF',
    },
    warm: {
      from: '#FDE047',
      via: '#F59E0B',
      to: '#78350F',
      rim: 'rgba(254,240,138,0.55)',
      glyphColor: '#FFFFFF',
    },
    cool: {
      from: '#38BDF8',
      via: '#0284C7',
      to: '#082F49',
      rim: 'rgba(186,230,253,0.55)',
      glyphColor: '#FFFFFF',
    },
  },
  kgf: {
    primary: {
      from: '#FEF08A',
      via: '#D4AF37',
      to: '#422006',
      rim: 'rgba(254,249,195,0.6)',
      glyphColor: '#FFFBEB',
    },
    secondary: {
      from: '#FDE68A',
      via: '#B45309',
      to: '#291504',
      rim: 'rgba(253,230,138,0.5)',
      glyphColor: '#FFFBEB',
    },
    warm: {
      from: '#FBBF24',
      via: '#8A6D1D',
      to: '#1C1917',
      rim: 'rgba(253,224,71,0.5)',
      glyphColor: '#FEFCE8',
    },
    cool: {
      from: '#D6D3D1',
      via: '#57534E',
      to: '#1C1917',
      rim: 'rgba(231,229,228,0.45)',
      glyphColor: '#FAFAF9',
    },
  },
  ramayana: {
    primary: {
      from: '#FDE68A',
      via: '#F59E0B',
      to: '#7C2D12',
      rim: 'rgba(254,243,199,0.6)',
      glyphColor: '#FFFBEB',
    },
    secondary: {
      from: '#FDBA74',
      via: '#EA580C',
      to: '#7C2D12',
      rim: 'rgba(255,237,213,0.55)',
      glyphColor: '#FFF7ED',
    },
    warm: {
      from: '#FCD34D',
      via: '#D97706',
      to: '#451A03',
      rim: 'rgba(253,230,138,0.55)',
      glyphColor: '#FFFBEB',
    },
    cool: {
      from: '#C4B5FD',
      via: '#6D28D9',
      to: '#2E1065',
      rim: 'rgba(221,214,254,0.5)',
      glyphColor: '#FFFFFF',
    },
  },
  cricket: {
    primary: {
      from: '#6EE7B7',
      via: '#10B981',
      to: '#064E3B',
      rim: 'rgba(167,243,208,0.58)',
      glyphColor: '#FFFFFF',
    },
    secondary: {
      from: '#FDA4AF',
      via: '#E11D48',
      to: '#881337',
      rim: 'rgba(254,205,211,0.55)',
      glyphColor: '#FFFFFF',
    },
    warm: {
      from: '#FDE047',
      via: '#D97706',
      to: '#713F12',
      rim: 'rgba(254,240,138,0.55)',
      glyphColor: '#FFFFFF',
    },
    cool: {
      from: '#34D399',
      via: '#059669',
      to: '#022C22',
      rim: 'rgba(167,243,208,0.52)',
      glyphColor: '#FFFFFF',
    },
  },
  spiderman: {
    primary: {
      from: '#F87171',
      via: '#DC2626',
      to: '#450A0A',
      rim: 'rgba(254,202,202,0.55)',
      glyphColor: '#FFFFFF',
    },
    secondary: {
      from: '#60A5FA',
      via: '#2563EB',
      to: '#172554',
      rim: 'rgba(191,219,254,0.55)',
      glyphColor: '#FFFFFF',
    },
    warm: {
      from: '#EF4444',
      via: '#991B1B',
      to: '#1C1917',
      rim: 'rgba(252,165,165,0.48)',
      glyphColor: '#FFFFFF',
    },
    cool: {
      from: '#3B82F6',
      via: '#1D4ED8',
      to: '#0F172A',
      rim: 'rgba(147,197,253,0.5)',
      glyphColor: '#FFFFFF',
    },
  },
  avengers: {
    primary: {
      from: '#BAE6FD',
      via: '#38BDF8',
      to: '#082F49',
      rim: 'rgba(224,242,254,0.62)',
      glyphColor: '#FFFFFF',
    },
    secondary: {
      from: '#FCD34D',
      via: '#D97706',
      to: '#451A03',
      rim: 'rgba(254,243,199,0.55)',
      glyphColor: '#FFFFFF',
    },
    warm: {
      from: '#F59E0B',
      via: '#B45309',
      to: '#1C1917',
      rim: 'rgba(253,230,138,0.5)',
      glyphColor: '#FFFFFF',
    },
    cool: {
      from: '#7DD3FC',
      via: '#0284C7',
      to: '#0F172A',
      rim: 'rgba(186,230,253,0.55)',
      glyphColor: '#FFFFFF',
    },
  },
};

const SLOT_TONE: Record<LocusIconName, 'primary' | 'secondary' | 'warm' | 'cool'> = {
  dashboard: 'primary',
  batches: 'secondary',
  'code-studio': 'primary',
  library: 'cool',
  revision: 'warm',
  focus: 'warm',
  study: 'primary',
  planner: 'cool',
  habits: 'warm',
  tasks: 'cool',
  'sticky-walls': 'warm',
  music: 'secondary',
  analytics: 'cool',
  ai: 'primary',
  tools: 'secondary',
  settings: 'cool',
  workspace: 'primary',
  standby: 'cool',
  lumi: 'primary',
  flashcards: 'warm',
  'formula-sheets': 'secondary',
  whiteboard: 'warm',
  goals: 'secondary',
  'mind-maps': 'primary',
  'quiz-builder': 'cool',
  more: 'secondary',
  notifications: 'warm',
  'upgrade-yourself': 'secondary',
  cie: 'primary',
  exam: 'warm',
  'all-workspaces': 'cool',
  streak: 'warm',
};

const ICON_FILE_MAP: Record<LocusIconName, CoreThemeIconFileName> = {
  dashboard: 'dashboard',
  tasks: 'tasks',
  planner: 'planner',
  habits: 'habits',
  library: 'library',
  'sticky-walls': 'sticky-walls',
  tools: 'tools',
  music: 'music',
  ai: 'ai',
  analytics: 'analytics',
  batches: 'batches',
  revision: 'revision',
  'code-studio': 'tools',
  focus: 'planner',
  study: 'planner',
  settings: 'tools',
  workspace: 'sticky-walls',
  standby: 'planner',
  lumi: 'ai',
  flashcards: 'sticky-walls',
  'formula-sheets': 'tools',
  whiteboard: 'sticky-walls',
  goals: 'tools',
  'mind-maps': 'tools',
  'quiz-builder': 'tools',
  more: 'tools',
  notifications: 'ai',
  'upgrade-yourself': 'dashboard',
  cie: 'library',
  exam: 'planner',
  'all-workspaces': 'dashboard',
  streak: 'habits',
};

/** Fallback slot chain for extended 28-icon slots when a theme omits them */
export const EXTENDED_ICON_FALLBACK_MAP: Partial<
  Record<LocusIconName, ThemeIconFileName>
> = {
  standby: 'focus',
  lumi: 'ai',
  'code-studio': 'tools',
  'formula-sheets': 'tools',
  goals: 'tools',
  'mind-maps': 'tools',
  'quiz-builder': 'tools',
  flashcards: 'sticky-walls',
  whiteboard: 'sticky-walls',
  study: 'focus',
  more: 'tools',
  notifications: 'ai',
  'upgrade-yourself': 'workspace',
  cie: 'workspace',
  exam: 'workspace',
  'all-workspaces': 'workspace',
  streak: 'habits',
};

const BUILTIN_DISK_ICON_MAP: Record<LocusIconName, BuiltinDiskIconFileName> = {
  dashboard: 'dashboard',
  batches: 'batches',
  'code-studio': 'code-studio',
  library: 'library',
  revision: 'revision',
  focus: 'focus',
  study: 'focus',
  planner: 'planner',
  habits: 'habits',
  tasks: 'tasks',
  'sticky-walls': 'sticky-walls',
  music: 'music',
  analytics: 'analytics',
  ai: 'ai',
  tools: 'tools',
  settings: 'settings',
  workspace: 'workspace',
  standby: 'standby',
  lumi: 'lumi',
  flashcards: 'flashcards',
  'formula-sheets': 'formula-sheets',
  whiteboard: 'whiteboard',
  goals: 'goals',
  'mind-maps': 'mind-maps',
  'quiz-builder': 'quiz-builder',
  more: 'tools',
  notifications: 'ai',
  'upgrade-yourself': 'workspace',
  cie: 'workspace',
  exam: 'workspace',
  'all-workspaces': 'workspace',
  streak: 'habits',
};

const BUILTIN_DEDICATED_WEBP_SLOTS = new Set<LocusIconName>([
  ...THEME_ICON_FILES,
  ...EXTENDED_ICON_FILES,
]);

/**
 * Returns true if the built-in theme directories on disk contain a dedicated
 * WebP icon specifically for this slot (including planner, habits, and sticky-walls
 * across all 9 built-in theme folders).
 */
export function hasDedicatedBuiltinWebp(name: LocusIconName): boolean {
  return BUILTIN_DEDICATED_WEBP_SLOTS.has(name);
}

/**
 * Strictly maps each theme to its own dedicated folder under /icons/themes/<themeId>/.
 * Icons from one theme folder are never borrowed by or leaked into another theme.
 */
export function resolveIconPackFolder(themeId: ThemeId): ThemeId {
  if (STUDY_THEME_IDS.has(themeId)) {
    return 'default';
  }
  if (themeId === 'custom' || themeId in THEME_FALLBACK_PALETTES) {
    return themeId;
  }
  return 'default';
}

export function resolveIconFileName(name: LocusIconName): CoreThemeIconFileName {
  return ICON_FILE_MAP[name] ?? 'dashboard';
}

export function resolveFallbackIconSlot(name: LocusIconName): ThemeIconFileName {
  return EXTENDED_ICON_FALLBACK_MAP[name] ?? ICON_FILE_MAP[name] ?? 'dashboard';
}

export function resolveBuiltinDiskIconFileName(
  name: LocusIconName,
): BuiltinDiskIconFileName {
  return BUILTIN_DISK_ICON_MAP[name] ?? 'dashboard';
}

export function getThemeIconPath(themeId: ThemeId, name: LocusIconName): string {
  const folder = resolveIconPackFolder(themeId);
  const file = resolveBuiltinDiskIconFileName(name);
  return `/icons/themes/${folder}/${file}.webp`;
}

export function getExactThemeIconPath(themeId: ThemeId, name: LocusIconName): string {
  const folder = resolveIconPackFolder(themeId);
  return `/icons/themes/${folder}/${name}.webp`;
}

export function getIconFallbackGradient(
  themeId: ThemeId,
  name: LocusIconName,
): IconFallbackGradient {
  const paletteKey: Exclude<ThemeId, 'custom'> =
    themeId === 'custom' ? 'default' : themeId;
  const tone = SLOT_TONE[name] ?? 'primary';
  const palette =
    THEME_FALLBACK_PALETTES[paletteKey] ?? THEME_FALLBACK_PALETTES.default;
  return palette[tone] ?? palette.primary;
}

const preloadedIconUrls = new Set<string>();

/**
 * Eagerly preloads and decodes theme WebP icons so docks, shelves,
 * and dashboard surfaces render instantaneously with zero pop-in.
 */
export function preloadThemeIcons(
  themeId: ThemeId,
  customUrls?: Partial<Record<ThemeIconFileName, string>>,
): void {
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return;
  }

  for (const file of THEME_ICON_FILES) {
    const isCustomUploaded = Boolean(themeId === 'custom' && customUrls?.[file]);
    if (!isCustomUploaded && !hasDedicatedBuiltinWebp(file)) {
      continue;
    }

    const url = isCustomUploaded
      ? customUrls![file]!
      : `/icons/themes/${resolveIconPackFolder(themeId)}/${resolveBuiltinDiskIconFileName(file)}.webp`;

    if (!url || preloadedIconUrls.has(url)) {
      continue;
    }
    preloadedIconUrls.add(url);

    const img = new Image();
    img.decoding = 'sync';
    img.src = url;
  }
}


