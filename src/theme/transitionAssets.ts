import type { ThemeId } from '@/types/database';

export type BuiltInTransitionThemeId = Exclude<ThemeId, 'custom'>;

export interface ThemeTransitionAssetSpec {
  themeId: ThemeId;
  label: string;
  /** Optional local WebP path under /public/assets/transitions/<themeId>.webp */
  imagePath: string | null;
  /** Cinematic theme artwork archetype used when no custom/local WebP image is present */
  archetype:
    | 'rrr'
    | 'baahubali'
    | 'kgf'
    | 'ramayana'
    | 'cricket'
    | 'spiderman'
    | 'avengers'
    | 'default';
  tagline: string;
  primaryHex: string;
  secondaryHex: string;
  baseHex: string;
}

export const THEME_TRANSITION_ASSETS: Record<ThemeId, ThemeTransitionAssetSpec> = {
  rrr: {
    themeId: 'rrr',
    label: 'RRR — Fire & Water Clash',
    imagePath: '/assets/transitions/rrr.webp',
    archetype: 'rrr',
    tagline: 'Colliding fire-orange & electric monsoon-cyan energy',
    primaryHex: '#FF5A1F',
    secondaryHex: '#00D4FF',
    baseHex: '#06080E',
  },
  baahubali: {
    themeId: 'baahubali',
    label: 'Baahubali — Mahishmati Dawn',
    imagePath: '/assets/transitions/baahubali.webp',
    archetype: 'baahubali',
    tagline: 'Royal golden waterfall mist & sunburst crown rays',
    primaryHex: '#E5A93C',
    secondaryHex: '#F97316',
    baseHex: '#080604',
  },
  kgf: {
    themeId: 'kgf',
    label: 'KGF — Molten Gold Horizon',
    imagePath: '/assets/transitions/kgf.webp',
    archetype: 'kgf',
    tagline: 'Smoky dark coal silhouettes & rising molten gold sparks',
    primaryHex: '#D4AF37',
    secondaryHex: '#EA580C',
    baseHex: '#090806',
  },
  ramayana: {
    themeId: 'ramayana',
    label: 'Ramayana — Celestial Twilight',
    imagePath: '/assets/transitions/ramayana.webp',
    archetype: 'ramayana',
    tagline: 'Sacred golden bow arc & saffron diya twilight glow',
    primaryHex: '#F59E0B',
    secondaryHex: '#7C3AED',
    baseHex: '#090714',
  },
  cricket: {
    themeId: 'cricket',
    label: 'Cricket — Floodlit Stadium',
    imagePath: '/assets/transitions/cricket.webp',
    archetype: 'cricket',
    tagline: 'Night stadium floodlight beams cutting through emerald haze',
    primaryHex: '#10B981',
    secondaryHex: '#E11D48',
    baseHex: '#040B08',
  },
  spiderman: {
    themeId: 'spiderman',
    label: 'Spider-Man — Neon Skyline',
    imagePath: '/assets/transitions/spiderman.webp',
    archetype: 'spiderman',
    tagline: 'Rain-slick crimson & cobalt web refraction flare',
    primaryHex: '#DC2626',
    secondaryHex: '#2563EB',
    baseHex: '#06070C',
  },
  avengers: {
    themeId: 'avengers',
    label: 'Avengers — Bifrost & Arc Horizon',
    imagePath: '/assets/transitions/avengers.webp',
    archetype: 'avengers',
    tagline: 'Stark arc-reactor cyan & golden cosmic horizon',
    primaryHex: '#38BDF8',
    secondaryHex: '#D97706',
    baseHex: '#05080F',
  },
  default: {
    themeId: 'default',
    label: 'Default — Volumetric Prism',
    imagePath: '/assets/transitions/default.webp',
    archetype: 'default',
    tagline: 'Abstract volumetric light beams & prismatic refraction',
    primaryHex: '#8B5CF6',
    secondaryHex: '#00F0FF',
    baseHex: '#05050A',
  },
  'studio-matte': {
    themeId: 'studio-matte',
    label: 'Studio Matte — Calm Neutral Slate',
    imagePath: null,
    archetype: 'default',
    tagline: 'Pure neutral architectural calm with muted cobalt ink',
    primaryHex: '#3B63B8',
    secondaryHex: '#64748B',
    baseHex: '#050608',
  },
  'warm-paper': {
    themeId: 'warm-paper',
    label: 'Kyoto Terracotta — Quiet Ink',
    imagePath: null,
    archetype: 'default',
    tagline: 'Crisp neutral surfaces with quiet terracotta sepia',
    primaryHex: '#9A6345',
    secondaryHex: '#C28A5B',
    baseHex: '#070605',
  },
  'botanical-sage': {
    themeId: 'botanical-sage',
    label: 'Botanical Sage — Morning Dew',
    imagePath: null,
    archetype: 'default',
    tagline: 'Tranquil sage greenery for low-fatigue study marathons',
    primaryHex: '#437A65',
    secondaryHex: '#6C9A87',
    baseHex: '#040706',
  },
  'nordic-code': {
    themeId: 'nordic-code',
    label: 'Nordic Code — Precision Slate',
    imagePath: null,
    archetype: 'default',
    tagline: 'Crisp steel indigo engineered for technical focus',
    primaryHex: '#4F6FA8',
    secondaryHex: '#7A93BD',
    baseHex: '#04060A',
  },
  'midnight-library': {
    themeId: 'midnight-library',
    label: 'Midnight Library — Quiet Brass',
    imagePath: null,
    archetype: 'default',
    tagline: 'Warm antique lamp brass over calm library ink',
    primaryHex: '#9C7C46',
    secondaryHex: '#C1A169',
    baseHex: '#060504',
  },
  custom: {
    themeId: 'custom',
    label: 'Custom Pack — Adaptive Cinema',
    imagePath: null,
    archetype: 'default',
    tagline: 'Uses your uploaded transition image or custom hex beams',
    primaryHex: '#8B5CF6',
    secondaryHex: '#00F0FF',
    baseHex: '#05060A',
  },
};

export function getTransitionAssetSpec(
  themeId: string | null | undefined,
  customPrimary?: string,
  customSecondary?: string,
): ThemeTransitionAssetSpec {
  const key = (themeId || 'default').toLowerCase() as ThemeId;
  const spec = THEME_TRANSITION_ASSETS[key] ?? THEME_TRANSITION_ASSETS.default;
  if (key === 'custom' || key === 'default') {
    return {
      ...spec,
      primaryHex: customPrimary || spec.primaryHex,
      secondaryHex: customSecondary || spec.secondaryHex,
    };
  }
  return spec;
}
