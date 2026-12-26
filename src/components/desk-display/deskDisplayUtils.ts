import {
  doesScheduleBlockOccurOnDate,
  parseTimeToMinutes,
  toLocalIsoFromDate,
  type ScheduleBlock,
} from '@/lib/scheduleUtils';

export const SPLIT_FLAP_ROWS = 6;
export const SPLIT_FLAP_COLS = 22;

const BURN_IN_ORBIT: ReadonlyArray<{ x: number; y: number }> = [
  { x: 0, y: 0 },
  { x: 1, y: 0 },
  { x: 2, y: 1 },
  { x: 1, y: 2 },
  { x: 0, y: 2 },
  { x: -1, y: 2 },
  { x: -2, y: 1 },
  { x: -2, y: 0 },
  { x: -2, y: -1 },
  { x: -1, y: -2 },
  { x: 0, y: -2 },
  { x: 1, y: -2 },
  { x: 2, y: -1 },
  { x: 1, y: 0 },
];

export const DESK_STUDY_QUOTES: ReadonlyArray<{ text: string; author: string }> = [
  { text: 'DEPTH BEATS SPEED EVERY SINGLE DAY.', author: 'LOCUS STUDIO' },
  { text: 'ONE HOUR OF DEEP WORK OUTWEIGHS FIVE DISTRACTED.', author: 'CALM FOCUS' },
  { text: 'SHOW UP. OPEN THE PAGE. BEGIN AGAIN.', author: 'DAILY RITUAL' },
  { text: 'CONSISTENCY COMPOUNDS QUIETLY IN THE DARK.', author: 'STUDY CRAFT' },
  { text: 'PROTECT YOUR ATTENTION LIKE A RARE RESOURCE.', author: 'DEEP STUDY' },
];

const HOUR_WORDS = [
  'TWELVE',
  'ONE',
  'TWO',
  'THREE',
  'FOUR',
  'FIVE',
  'SIX',
  'SEVEN',
  'EIGHT',
  'NINE',
  'TEN',
  'ELEVEN',
] as const;

/**
 * Converts a Date into a calm architectural Word Clock phrase
 * e.g. "IT IS TEN PAST NINE", "IT IS QUARTER TO FIVE", "IT IS HALF PAST EIGHT".
 */
export function formatWordClockPhrase(now: Date): string {
  const rawHour = now.getHours();
  const rawMin = now.getMinutes();
  const rounded = Math.round(rawMin / 5) * 5;
  const hourOffset = rounded > 30 ? 1 : 0;
  const hourWord = HOUR_WORDS[(rawHour + hourOffset) % 12] ?? 'TWELVE';

  if (rounded === 0 || rounded === 60) {
    return `IT IS ${hourWord} O'CLOCK`;
  }
  if (rounded === 5) return `IT IS FIVE PAST ${hourWord}`;
  if (rounded === 10) return `IT IS TEN PAST ${hourWord}`;
  if (rounded === 15) return `IT IS QUARTER PAST ${hourWord}`;
  if (rounded === 20) return `IT IS TWENTY PAST ${hourWord}`;
  if (rounded === 25) return `IT IS TWENTY FIVE PAST ${hourWord}`;
  if (rounded === 30) return `IT IS HALF PAST ${hourWord}`;
  if (rounded === 35) return `IT IS TWENTY FIVE TO ${hourWord}`;
  if (rounded === 40) return `IT IS TWENTY TO ${hourWord}`;
  if (rounded === 45) return `IT IS QUARTER TO ${hourWord}`;
  if (rounded === 50) return `IT IS TEN TO ${hourWord}`;
  return `IT IS FIVE TO ${hourWord}`;
}

/**
 * Returns calm time-of-day atmospheric sky metadata (syncs with ambient rain).
 */
export function resolveTimeOfDayAtmosphere(
  now: Date,
  rainActive: boolean,
): {
  label: string;
  subtitle: string;
  solarAngleDeg: number;
  skyGradient: string;
} {
  const hour = now.getHours() + now.getMinutes() / 60;
  const solarAngleDeg = Math.max(0, Math.min(180, ((hour - 6) / 12) * 180));

  if (rainActive) {
    return {
      label: hour >= 19 || hour < 6 ? 'Rainy Night Study' : 'Monsoon Overcast',
      subtitle: 'Ambient rainfall active · Deep acoustics',
      solarAngleDeg,
      skyGradient: 'linear-gradient(135deg, #0F172A 0%, #1E293B 55%, #0B1320 100%)',
    };
  }
  if (hour >= 5 && hour < 9) {
    return {
      label: 'Quiet Dawn',
      subtitle: 'Cool crisp morning light',
      solarAngleDeg,
      skyGradient: 'linear-gradient(135deg, #1E293B 0%, #475569 50%, #B47B56 100%)',
    };
  }
  if (hour >= 9 && hour < 16.5) {
    return {
      label: 'Clear Studio Daylight',
      subtitle: 'Peak cognitive clarity window',
      solarAngleDeg,
      skyGradient: 'linear-gradient(135deg, #2B4C7E 0%, #567EBB 60%, #8FAFD9 100%)',
    };
  }
  if (hour >= 16.5 && hour < 20) {
    return {
      label: 'Golden Dusk',
      subtitle: 'Warm amber sunset synthesis',
      solarAngleDeg,
      skyGradient: 'linear-gradient(135deg, #27223B 0%, #6D435A 55%, #C07A52 100%)',
    };
  }
  return {
    label: 'Starry Night',
    subtitle: 'Low-glare midnight sanctuary',
    solarAngleDeg,
    skyGradient: 'linear-gradient(135deg, #060812 0%, #10162B 60%, #18223A 100%)',
  };
}

/**
 * Computes current phase of a 4-7-8 breathing cycle (19s total per breath).
 */
export function computeBreathing478Phase(elapsedSec: number): {
  phase: 'inhale' | 'hold' | 'exhale';
  label: string;
  phaseSecLeft: number;
  scale: number;
} {
  const safe = Math.max(0, elapsedSec);
  const cycle = safe % 19;
  if (cycle < 4) {
    return {
      phase: 'inhale',
      label: 'Inhale gently',
      phaseSecLeft: Math.ceil(4 - cycle),
      scale: 0.65 + (cycle / 4) * 0.35,
    };
  }
  if (cycle < 11) {
    return {
      phase: 'hold',
      label: 'Hold softly',
      phaseSecLeft: Math.ceil(11 - cycle),
      scale: 1.0,
    };
  }
  const ex = cycle - 11;
  return {
    phase: 'exhale',
    label: 'Exhale slowly',
    phaseSecLeft: Math.ceil(8 - ex),
    scale: 1.0 - (ex / 8) * 0.35,
  };
}

/**
 * Normalizes any character to a clean uppercase mechanical split-flap glyph.
 */
export function normalizeSplitFlapChar(ch: string): string {
  const upper = (ch || ' ').toUpperCase();
  if (/^[A-Z0-9 :.\-/!?+·']$/.test(upper)) {
    return upper;
  }
  if (upper === '—' || upper === '–') return '-';
  return ' ';
}

/**
 * Builds an exact 6 x 22 split-flap mechanical character grid.
 */
export function formatSplitFlapBoard(
  lines: readonly string[],
  centerLines = true,
): string[][] {
  const grid: string[][] = [];
  for (let r = 0; r < SPLIT_FLAP_ROWS; r += 1) {
    const raw = (lines[r] ?? '').trimEnd();
    const cleaned = Array.from(raw, (ch) => normalizeSplitFlapChar(ch)).slice(
      0,
      SPLIT_FLAP_COLS,
    );
    const padTotal = SPLIT_FLAP_COLS - cleaned.length;
    const padLeft = centerLines ? Math.floor(padTotal / 2) : 0;
    const padRight = padTotal - padLeft;
    const row = [
      ...Array<string>(padLeft).fill(' '),
      ...cleaned,
      ...Array<string>(padRight).fill(' '),
    ];
    grid.push(row);
  }
  return grid;
}

/**
 * Deterministic ±2px OLED burn-in protection shift pattern (advances every 60s in Night Dim mode).
 */
export function computeBurnInShift(tickIndex: number): { x: number; y: number } {
  const safeTick = Number.isFinite(tickIndex) ? Math.abs(Math.floor(tickIndex)) : 0;
  return BURN_IN_ORBIT[safeTick % BURN_IN_ORBIT.length] ?? { x: 0, y: 0 };
}

/**
 * Computes percentage (0..100) elapsed through the current local calendar day.
 */
export function computeDayProgressPercent(now: Date): number {
  const secondsToday =
    now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  return Math.max(0, Math.min(100, Math.round((secondsToday / 86400) * 1000) / 10));
}

/**
 * Computes whole days remaining until an ISO target date string.
 */
export function computeDaysUntilIso(targetIso: string, now: Date = new Date()): number {
  const targetMs = Date.parse(targetIso);
  if (!Number.isFinite(targetMs)) return 0;
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const targetDate = new Date(targetMs);
  const startOfTarget = new Date(
    targetDate.getFullYear(),
    targetDate.getMonth(),
    targetDate.getDate(),
  ).getTime();
  return Math.max(0, Math.round((startOfTarget - startOfToday) / 86_400_000));
}

/**
 * Returns today's currently running or next upcoming scheduled study block.
 */
export function pickNextScheduleBlock(
  blocks: readonly ScheduleBlock[],
  now: Date = new Date(),
): ScheduleBlock | null {
  const todayIso = toLocalIsoFromDate(now);
  const nowMins = now.getHours() * 60 + now.getMinutes();

  const todays = blocks
    .filter((b) => doesScheduleBlockOccurOnDate(b, todayIso))
    .sort((a, b) => parseTimeToMinutes(a.startTime) - parseTimeToMinutes(b.startTime));

  if (todays.length === 0) return null;
  const upcoming = todays.find((b) => parseTimeToMinutes(b.endTime) > nowMins);
  return upcoming ?? todays[0] ?? null;
}

/**
 * Reads today's daily intention from localStorage if the user has written one on the Dashboard.
 */
export function readTodayIntention(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const todayIso = toLocalIsoFromDate(new Date());
    const keys = [
      `locus_daily_intention_v1_${todayIso}`,
      'locus_daily_intention_v1',
    ];
    for (const k of keys) {
      const val = window.localStorage.getItem(k);
      if (val && val.trim()) return val.trim();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Computes percentage (0..100) elapsed through the current calendar year.
 */
export function computeYearProgressPercent(now: Date = new Date()): number {
  const year = now.getFullYear();
  const start = new Date(year, 0, 1).getTime();
  const end = new Date(year + 1, 0, 1).getTime();
  const elapsed = Math.max(0, now.getTime() - start);
  const total = Math.max(1, end - start);
  return Math.max(0, Math.min(100, Math.round((elapsed / total) * 1000) / 10));
}

/**
 * Computes current astronomical lunar phase (29.53-day synodic cycle) with 0 network cost.
 */
export function computeMoonPhaseMeta(now: Date = new Date()): {
  label: string;
  illuminationPct: number;
  phaseRatio: number;
} {
  // Known new moon reference: 2000-01-06 18:14 UTC
  const knownNewMoonMs = Date.UTC(2000, 0, 6, 18, 14, 0);
  const synodicDays = 29.53058867;
  const daysSince = (now.getTime() - knownNewMoonMs) / 86_400_000;
  const phaseRatio = ((daysSince % synodicDays) + synodicDays) % synodicDays / synodicDays;
  const illuminationPct = Math.round(((1 - Math.cos(phaseRatio * 2 * Math.PI)) / 2) * 100);

  let label = 'Waxing Crescent';
  if (phaseRatio < 0.04 || phaseRatio >= 0.96) label = 'New Moon';
  else if (phaseRatio < 0.22) label = 'Waxing Crescent';
  else if (phaseRatio < 0.28) label = 'First Quarter';
  else if (phaseRatio < 0.46) label = 'Waxing Gibbous';
  else if (phaseRatio < 0.54) label = 'Full Moon';
  else if (phaseRatio < 0.72) label = 'Waning Gibbous';
  else if (phaseRatio < 0.78) label = 'Last Quarter';
  else label = 'Waning Crescent';

  return { label, illuminationPct, phaseRatio: Math.round(phaseRatio * 1000) / 1000 };
}

const ROMAN_DIGITS: ReadonlyArray<[number, string]> = [
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];

export function toRomanNumeral(value: number): string {
  if (value <= 0) return 'N';
  let remaining = Math.min(99, Math.floor(value));
  let result = '';
  for (const [num, glyph] of ROMAN_DIGITS) {
    while (remaining >= num) {
      result += glyph;
      remaining -= num;
    }
  }
  return result;
}

export function formatRomanNumeralTime(
  now: Date,
  use24HourClock: boolean,
): { hourRoman: string; minuteRoman: string } {
  const rawH = now.getHours();
  const h = use24HourClock ? rawH : rawH % 12 || 12;
  return {
    hourRoman: toRomanNumeral(h),
    minuteRoman: toRomanNumeral(now.getMinutes()),
  };
}

export interface CityWeatherSnapshot {
  city: string;
  tempC: number;
  humidityPct: number;
  aqi: number;
  condition: string;
  sunrise: string;
  sunset: string;
  lat: number;
  lon: number;
}

export const COARSE_CITY_COORDS: ReadonlyArray<CityWeatherSnapshot> = [
  { city: 'Tokyo', tempC: 18, humidityPct: 62, aqi: 24, condition: 'Clear Breeze', sunrise: '06:08', sunset: '17:42', lat: 35.6762, lon: 139.6503 },
  { city: 'London', tempC: 14, humidityPct: 74, aqi: 19, condition: 'Soft Overcast', sunrise: '06:44', sunset: '18:12', lat: 51.5072, lon: -0.1276 },
  { city: 'New York', tempC: 16, humidityPct: 58, aqi: 28, condition: 'Crisp Sky', sunrise: '06:32', sunset: '18:20', lat: 40.7128, lon: -74.006 },
  { city: 'Bengaluru', tempC: 24, humidityPct: 64, aqi: 42, condition: 'Pleasant Dusk', sunrise: '06:14', sunset: '18:19', lat: 12.9716, lon: 77.5946 },
  { city: 'Mumbai', tempC: 28, humidityPct: 76, aqi: 54, condition: 'Coastal Breeze', sunrise: '06:31', sunset: '18:36', lat: 19.076, lon: 72.8777 },
  { city: 'Delhi', tempC: 25, humidityPct: 48, aqi: 68, condition: 'Warm Haze', sunrise: '06:22', sunset: '18:24', lat: 28.6139, lon: 77.209 },
  { city: 'Berlin', tempC: 13, humidityPct: 66, aqi: 21, condition: 'Calm Cloud', sunrise: '06:38', sunset: '18:08', lat: 52.52, lon: 13.405 },
  { city: 'Singapore', tempC: 29, humidityPct: 79, aqi: 31, condition: 'Tropical Calm', sunrise: '06:54', sunset: '19:02', lat: 1.3521, lon: 103.8198 },
  { city: 'Sydney', tempC: 21, humidityPct: 61, aqi: 18, condition: 'Harbor Sun', sunrise: '06:18', sunset: '18:45', lat: -33.8688, lon: 151.2093 },
];

export function resolveCityWeatherFallback(city: string): CityWeatherSnapshot {
  const norm = city.trim().toLowerCase();
  const match = COARSE_CITY_COORDS.find(
    (c) => c.city.toLowerCase() === norm || norm.includes(c.city.toLowerCase()),
  );
  if (match) return match;
  return {
    ...COARSE_CITY_COORDS[0]!,
    city: city.trim() || 'Tokyo',
  };
}

export interface DeskModuleCatalogItem {
  type:
    | 'flip-clock'
    | 'minimal-clock'
    | 'photo-frame'
    | 'study-heatmap'
    | 'web-shortcuts' | 'daily-concept' | 'smart-stack'
    | 'exam-countdown'
    | 'today-tasks'
    | 'next-schedule'
    | 'habit-rings'
    | 'cassette-lyrics'
    | 'weather-moon'
    | 'daily-quote'
    | 'focus-stats'
    | 'routine-macros'
    | 'tally-calculator'
    | 'scratchpad'
    | 'system-year';
  title: string;
  subtitle: string;
  defaultSize: '1x1' | '2x1' | '2x2' | 'full';
}

export const DESK_MODULE_CATALOG: readonly DeskModuleCatalogItem[] = [
  { type: 'flip-clock', title: 'Hinged Mechanical Flip Clock', subtitle: '0° → -180° split-flap gravity cards', defaultSize: '2x1' },
  { type: 'minimal-clock', title: 'Handcrafted Multi-Face Clock', subtitle: 'Digital, Analog, Nixie, Sand, Word, Solar & Matrix', defaultSize: '2x1' },
  { type: 'photo-frame', title: 'Multi-Photo Smart Frame', subtitle: '2/3/4 collage or Ken Burns slideshow', defaultSize: '2x2' },
  { type: 'study-heatmap', title: 'Study Consistency Heatmap', subtitle: '7-week focus intensity matrix', defaultSize: '2x1' },
  { type: 'daily-concept', title: 'Daily Concept', subtitle: 'Active recall', defaultSize: '1x1' },
  { type: 'web-shortcuts', title: 'Web Shortcuts', subtitle: 'Your study links', defaultSize: '1x1' },
  { type: 'smart-stack', title: 'Smart Stack', subtitle: 'Group two to four widgets', defaultSize: '1x1' },
  { type: 'exam-countdown', title: 'Exam Countdown', subtitle: 'Days remaining + milestone target', defaultSize: '1x1' },
  { type: 'today-tasks', title: "Today's Open Tasks", subtitle: 'Check off tasks live from the stand', defaultSize: '2x1' },
  { type: 'next-schedule', title: 'Today’s Timeline', subtitle: 'Upcoming scheduled study session', defaultSize: '1x1' },
  { type: 'habit-rings', title: 'Habit Stamp', subtitle: 'Daily ritual completion rings', defaultSize: '1x1' },
  { type: 'cassette-lyrics', title: 'Study Cassette', subtitle: 'Music and ambience', defaultSize: '2x1' },
  { type: 'weather-moon', title: 'Weather, AQI, Sun & Moon Phase', subtitle: 'Open-Meteo live temp, humidity & lunar cycle', defaultSize: '1x1' },
  { type: 'daily-quote', title: 'Daily Focus Quote', subtitle: 'Calm architectural typography card', defaultSize: '2x1' },
  { type: 'focus-stats', title: 'Detailed Session Focus Stats', subtitle: 'Daily, weekly & monthly deep work hours', defaultSize: '2x1' },
  { type: 'routine-macros', title: '1-Tap Stream-Deck Study Macros', subtitle: 'Deep Focus 50m · Night Revision · Rain + Lofi', defaultSize: '2x1' },
  { type: 'tally-calculator', title: 'Tally Counter & Quick Calculator', subtitle: 'Instant rep counter + inline expression pad', defaultSize: '1x1' },
  { type: 'scratchpad', title: 'Quick Scratchpad & Sticky Note', subtitle: 'Persistent desk memo synced to Sticky Walls', defaultSize: '1x1' },
  { type: 'system-year', title: 'System, Battery & Year Progress %', subtitle: 'Day/Year elapsed % + Web Battery readout', defaultSize: '1x1' },
] as const;

export const CLOCK_FACE_CATALOG: ReadonlyArray<{
  id: 'flip' | 'digital' | 'analog' | 'pomodoro';
  label: string;
  subtitle: string;
}> = [
  { id: 'flip', label: 'Mechanical 3D Flip', subtitle: 'Split-flap gravity leaves' },
  { id: 'digital', label: 'Minimal SF Digital', subtitle: 'Crisp flagship digital readout' },
  { id: 'analog', label: 'Precision Analog', subtitle: 'Studio dial with sweep hand' },
  { id: 'pomodoro', label: 'Focus Timer', subtitle: 'Live Pomodoro session readout' },
];

/**
 * Resolves LUMI's live emotional expression based on current study state, time, and interactions.
 */
export function resolveDeskBotEmotion(params: {
  isPomoRunning: boolean;
  isMusicPlaying: boolean;
  isRainActive: boolean;
  happyUntilMs: number;
  breathingUntilMs: number;
  eyeRestUntilMs: number;
  sessionStartedAtMs: number;
  nowMs: number;
  hourOfDay: number;
  streakAtRisk?: boolean;
}): import('@/stores/useDeskBotStore').DeskBotEmotion {
  if (params.breathingUntilMs > params.nowMs) return 'breathing';
  if (params.eyeRestUntilMs > params.nowMs) return 'eye-rest';
  if (params.happyUntilMs > params.nowMs) return 'happy-pat';
  if (params.nowMs - params.sessionStartedAtMs >= 90 * 60_000) return 'sleepy';
  if (params.isPomoRunning) return 'focus-glasses';
  if (params.isMusicPlaying) return 'music-nod';
  if (params.isRainActive) return 'cozy-scarf';
  if (params.streakAtRisk) return 'curious-tilt';
  if (params.hourOfDay >= 5 && params.hourOfDay < 10) return 'coffee-sip';
  return 'idle';
}


