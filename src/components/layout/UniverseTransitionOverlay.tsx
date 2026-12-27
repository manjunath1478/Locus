import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  getUniverseWordmarkSpec,
  resolveUniversePalette,
  type UniverseId,
} from '@/features/universe/universeUtils';
import { useThemeStore } from '@/stores/useThemeStore';
import { useUniverseStore } from '@/stores/useUniverseStore';
import {
  getTransitionAssetSpec,
  type ThemeTransitionAssetSpec,
} from '@/theme/transitionAssets';

interface EmberParticle {
  id: number;
  leftPct: number;
  topPct: number;
  dx: number;
  dy: number;
  sizePx: number;
  delaySec: number;
  colorIdx: 0 | 1 | 2;
}

const EMBER_PARTICLES: readonly EmberParticle[] = [
  { id: 1, leftPct: 14, topPct: 72, dx: 54, dy: -68, sizePx: 4, delaySec: 0.14, colorIdx: 0 },
  { id: 2, leftPct: 22, topPct: 60, dx: -38, dy: -78, sizePx: 3, delaySec: 0.18, colorIdx: 1 },
  { id: 3, leftPct: 30, topPct: 76, dx: 32, dy: -88, sizePx: 5, delaySec: 0.16, colorIdx: 2 },
  { id: 4, leftPct: 38, topPct: 34, dx: -44, dy: -52, sizePx: 3, delaySec: 0.22, colorIdx: 0 },
  { id: 5, leftPct: 47, topPct: 68, dx: 58, dy: -94, sizePx: 4, delaySec: 0.17, colorIdx: 1 },
  { id: 6, leftPct: 55, topPct: 30, dx: 46, dy: -48, sizePx: 3, delaySec: 0.24, colorIdx: 2 },
  { id: 7, leftPct: 63, topPct: 70, dx: -40, dy: -82, sizePx: 5, delaySec: 0.15, colorIdx: 0 },
  { id: 8, leftPct: 72, topPct: 58, dx: 48, dy: -66, sizePx: 3, delaySec: 0.2, colorIdx: 1 },
  { id: 9, leftPct: 81, topPct: 74, dx: -54, dy: -76, sizePx: 4, delaySec: 0.14, colorIdx: 2 },
  { id: 10, leftPct: 88, topPct: 44, dx: -42, dy: -62, sizePx: 3, delaySec: 0.21, colorIdx: 0 },
  { id: 11, leftPct: 28, topPct: 28, dx: 36, dy: -46, sizePx: 3, delaySec: 0.19, colorIdx: 1 },
  { id: 12, leftPct: 58, topPct: 78, dx: -30, dy: -96, sizePx: 4, delaySec: 0.23, colorIdx: 0 },
  { id: 13, leftPct: 74, topPct: 26, dx: 38, dy: -54, sizePx: 3, delaySec: 0.25, colorIdx: 2 },
  { id: 14, leftPct: 44, topPct: 50, dx: 64, dy: -44, sizePx: 4, delaySec: 0.16, colorIdx: 1 },
];

interface ThemeTransitionBackdropArtProps {
  archetype: ThemeTransitionAssetSpec['archetype'];
  primaryHex: string;
  secondaryHex: string;
  baseHex: string;
  className?: string;
}

/**
 * Bespoke theme-matched cinematic backdrop artwork rendered locally as crisp
 * GPU-friendly SVG + atmospheric radial glows (zero broken image links, zero external URLs).
 */
export function ThemeTransitionBackdropArt({
  archetype,
  primaryHex,
  secondaryHex,
  baseHex,
  className = '',
}: ThemeTransitionBackdropArtProps) {
  return (
    <div
      aria-hidden="true"
      className={`relative h-full w-full overflow-hidden ${className}`}
      style={{ backgroundColor: baseHex }}
    >
      {/* Dual Atmospheric Volumetric Gradients */}
      <div
        className="absolute inset-0"
        style={{
          background:
            archetype === 'rrr'
              ? `radial-gradient(ellipse 68% 72% at 22% 52%, ${primaryHex}AA 0%, transparent 62%), radial-gradient(ellipse 68% 72% at 78% 48%, ${secondaryHex}A6 0%, transparent 62%), linear-gradient(115deg, #1b0702 0%, #050811 52%, #021520 100%)`
              : archetype === 'baahubali'
                ? `radial-gradient(ellipse 80% 60% at 50% 24%, ${primaryHex}99 0%, transparent 66%), radial-gradient(ellipse 70% 55% at 50% 92%, ${secondaryHex}55 0%, transparent 70%), linear-gradient(180deg, #1c1205 0%, #090603 100%)`
                : archetype === 'kgf'
                  ? `radial-gradient(ellipse 76% 52% at 50% 82%, ${primaryHex}95 0%, transparent 64%), radial-gradient(ellipse 56% 42% at 26% 74%, ${secondaryHex}66 0%, transparent 62%), linear-gradient(180deg, #060606 0%, #151008 100%)`
                  : archetype === 'ramayana'
                    ? `radial-gradient(ellipse 75% 65% at 50% 42%, ${primaryHex}8A 0%, transparent 64%), radial-gradient(ellipse 64% 60% at 82% 20%, ${secondaryHex}75 0%, transparent 65%), linear-gradient(160deg, #140b24 0%, #090612 60%, #1a0f04 100%)`
                    : archetype === 'cricket'
                      ? `radial-gradient(ellipse 55% 60% at 18% 12%, #ffffff80 0%, ${primaryHex}55 34%, transparent 68%), radial-gradient(ellipse 55% 60% at 82% 12%, #ffffff80 0%, ${secondaryHex}45 34%, transparent 68%), linear-gradient(180deg, #03130c 0%, #050a08 100%)`
                      : archetype === 'spiderman'
                        ? `radial-gradient(ellipse 65% 65% at 28% 35%, ${primaryHex}90 0%, transparent 62%), radial-gradient(ellipse 65% 65% at 74% 68%, ${secondaryHex}90 0%, transparent 62%), linear-gradient(135deg, #160409 0%, #060812 52%, #040d21 100%)`
                        : archetype === 'avengers'
                          ? `radial-gradient(circle at 50% 50%, ${primaryHex}88 0%, transparent 48%), radial-gradient(ellipse 72% 45% at 50% 100%, ${secondaryHex}75 0%, transparent 65%), linear-gradient(180deg, #040915 0%, #070a12 100%)`
                          : `radial-gradient(ellipse 68% 64% at 28% 40%, ${primaryHex}88 0%, transparent 64%), radial-gradient(ellipse 68% 64% at 74% 62%, ${secondaryHex}88 0%, transparent 64%), linear-gradient(135deg, #070614 0%, #05070e 100%)`,
        }}
      />

      {/* Bespoke Vector Cinematic Geometry Layer */}
      <svg
        viewBox="0 0 1600 900"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full opacity-75"
      >
        <defs>
          <linearGradient id={`beam-${archetype}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={primaryHex} stopOpacity="0.8" />
            <stop offset="50%" stopColor="#ffffff" stopOpacity="0.35" />
            <stop offset="100%" stopColor={secondaryHex} stopOpacity="0.8" />
          </linearGradient>
          <radialGradient id={`halo-${archetype}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={primaryHex} stopOpacity="0.55" />
            <stop offset="60%" stopColor={secondaryHex} stopOpacity="0.18" />
            <stop offset="100%" stopColor="transparent" stopOpacity="0" />
          </radialGradient>
        </defs>

        {archetype === 'rrr' ? (
          <>
            {/* Diagonal Fire vs Water Clash Shockwave */}
            <path
              d="M -60 940 Q 520 560 800 450 T 1660 -40"
              fill="none"
              stroke={`url(#beam-${archetype})`}
              strokeWidth="10"
              strokeOpacity="0.72"
            />
            <path
              d="M -60 880 Q 480 510 800 450 T 1660 40"
              fill="none"
              stroke={primaryHex}
              strokeWidth="3"
              strokeOpacity="0.6"
            />
            <path
              d="M -60 980 Q 560 610 800 450 T 1660 -110"
              fill="none"
              stroke={secondaryHex}
              strokeWidth="3"
              strokeOpacity="0.6"
            />
            <circle cx="800" cy="450" r="240" fill={`url(#halo-${archetype})`} />
            <circle
              cx="800"
              cy="450"
              r="310"
              fill="none"
              stroke="#ffffff"
              strokeOpacity="0.14"
              strokeWidth="1.5"
              strokeDasharray="10 18"
            />
          </>
        ) : archetype === 'baahubali' ? (
          <>
            {/* Mahishmati Golden Sunburst Rays & Waterfall Mist Arcs */}
            {[-40, -24, -12, 0, 12, 24, 40].map((deg) => (
              <polygon
                key={deg}
                points="800,190 740,920 860,920"
                fill={primaryHex}
                fillOpacity="0.11"
                transform={`rotate(${deg} 800 190)`}
              />
            ))}
            <circle
              cx="800"
              cy="290"
              r="220"
              fill="none"
              stroke={primaryHex}
              strokeWidth="3"
              strokeOpacity="0.45"
            />
            <path
              d="M 220 900 Q 800 540 1380 900"
              fill="none"
              stroke={secondaryHex}
              strokeWidth="4"
              strokeOpacity="0.42"
            />
          </>
        ) : archetype === 'kgf' ? (
          <>
            {/* Silhouetted Gold-Mine Pillars & Molten Horizon */}
            <rect x="0" y="640" width="1600" height="260" fill="#050403" fillOpacity="0.82" />
            <polygon points="110,900 220,380 340,900" fill="#070605" />
            <polygon points="1220,900 1360,340 1510,900" fill="#070605" />
            <line
              x1="0"
              y1="640"
              x2="1600"
              y2="640"
              stroke={primaryHex}
              strokeWidth="4"
              strokeOpacity="0.72"
            />
            <circle cx="800" cy="640" r="290" fill={`url(#halo-${archetype})`} />
          </>
        ) : archetype === 'ramayana' ? (
          <>
            {/* Celestial Bow Arc & Sacred Twilight Halo */}
            <path
              d="M 420 840 Q 220 450 420 60"
              fill="none"
              stroke={primaryHex}
              strokeWidth="6"
              strokeOpacity="0.58"
            />
            <line
              x1="420"
              y1="60"
              x2="420"
              y2="840"
              stroke="#FDE68A"
              strokeWidth="1.5"
              strokeOpacity="0.4"
            />
            <line
              x1="310"
              y1="450"
              x2="1320"
              y2="450"
              stroke={`url(#beam-${archetype})`}
              strokeWidth="3"
              strokeOpacity="0.65"
            />
            <circle
              cx="800"
              cy="450"
              r="260"
              fill="none"
              stroke={primaryHex}
              strokeWidth="2"
              strokeOpacity="0.32"
            />
          </>
        ) : archetype === 'cricket' ? (
          <>
            {/* Twin Stadium Floodlight Cones Over Emerald Pitch */}
            <polygon points="240,60 660,900 1120,900" fill="#ffffff" fillOpacity="0.1" />
            <polygon points="1360,60 480,900 940,900" fill="#ffffff" fillOpacity="0.1" />
            <ellipse
              cx="800"
              cy="840"
              rx="680"
              ry="140"
              fill="none"
              stroke={primaryHex}
              strokeWidth="3"
              strokeOpacity="0.55"
            />
            <circle cx="240" cy="80" r="36" fill="#ffffff" fillOpacity="0.5" />
            <circle cx="1360" cy="80" r="36" fill="#ffffff" fillOpacity="0.5" />
          </>
        ) : archetype === 'spiderman' ? (
          <>
            {/* Crisp Radial Web-Refraction Filaments */}
            {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
              <line
                key={deg}
                x1="800"
                y1="450"
                x2={800 + Math.cos((deg * Math.PI) / 180) * 900}
                y2={450 + Math.sin((deg * Math.PI) / 180) * 900}
                stroke="#ffffff"
                strokeWidth="1.2"
                strokeOpacity="0.14"
              />
            ))}
            {[140, 260, 400, 560].map((r) => (
              <circle
                key={r}
                cx="800"
                cy="450"
                r={r}
                fill="none"
                stroke={r % 280 === 0 ? primaryHex : secondaryHex}
                strokeWidth="1.5"
                strokeOpacity="0.28"
              />
            ))}
          </>
        ) : archetype === 'avengers' ? (
          <>
            {/* Stark Arc-Reactor Concentric Rings & Cosmic Bifrost Column */}
            <rect x="735" y="0" width="130" height="900" fill={secondaryHex} fillOpacity="0.12" />
            <circle
              cx="800"
              cy="450"
              r="210"
              fill="none"
              stroke={primaryHex}
              strokeWidth="6"
              strokeOpacity="0.5"
              strokeDasharray="34 14"
            />
            <circle
              cx="800"
              cy="450"
              r="145"
              fill="none"
              stroke="#E0F2FE"
              strokeWidth="2.5"
              strokeOpacity="0.45"
            />
            <circle cx="800" cy="450" r="280" fill={`url(#halo-${archetype})`} />
          </>
        ) : (
          <>
            {/* Volumetric Diagonal Prism Rays */}
            <polygon points="0,900 580,0 760,0 180,900" fill={primaryHex} fillOpacity="0.16" />
            <polygon points="840,900 1420,0 1600,0 1020,900" fill={secondaryHex} fillOpacity="0.16" />
            <line
              x1="0"
              y1="450"
              x2="1600"
              y2="450"
              stroke={`url(#beam-${archetype})`}
              strokeWidth="2"
              strokeOpacity="0.45"
            />
          </>
        )}
      </svg>
    </div>
  );
}

interface UniverseTransitionMiniPreviewProps {
  themeId: string;
  previewBlob?: Blob | null;
  customPrimary?: string;
  customSecondary?: string;
  className?: string;
}

/**
 * Live 16:9 mini-preview showing how the RRR title card looks over the active
 * uploaded transition image or theme-matched cinematic backdrop.
 * Uses StrictMode-safe useEffect + useState for blob URLs and graceful onError fallback.
 */
export function UniverseTransitionMiniPreview({
  themeId,
  previewBlob,
  customPrimary,
  customSecondary,
  className = '',
}: UniverseTransitionMiniPreviewProps) {
  const [target, setTarget] = useState<UniverseId>('batchify');
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [staticImgFailed, setStaticImgFailed] = useState(false);

  const assetSpec = useMemo(
    () => getTransitionAssetSpec(themeId, customPrimary, customSecondary),
    [themeId, customPrimary, customSecondary],
  );
  const palette = useMemo(
    () => resolveUniversePalette(themeId, customPrimary, customSecondary),
    [themeId, customPrimary, customSecondary],
  );
  const wordmark = useMemo(() => getUniverseWordmarkSpec(target), [target]);

  useEffect(() => {
    setStaticImgFailed(false);
  }, [assetSpec.imagePath]);

  useEffect(() => {
    if (!previewBlob) {
      setBlobUrl(null);
      return;
    }
    let cancelled = false;
    const url = URL.createObjectURL(previewBlob);
    if (!cancelled) {
      setBlobUrl(url);
    }
    return () => {
      cancelled = true;
      URL.revokeObjectURL(url);
    };
  }, [previewBlob]);

  const activeImageSrc =
    blobUrl ?? (!staticImgFailed && assetSpec.imagePath ? assetSpec.imagePath : null);
  const afterHasSpace = wordmark.after.startsWith(' ');
  const afterDisplay = afterHasSpace ? wordmark.after.trimStart() : wordmark.after;

  return (
    <div
      data-testid="transition-mini-preview"
      data-has-custom-blob={previewBlob ? 'true' : 'false'}
      className={`relative aspect-video w-full overflow-hidden rounded-locus-md border border-[var(--border-subtle)] bg-black select-none ${className}`}
    >
      {/* Layer 1: Bespoke Theme Art (built-in) OR Crisp Custom Uploaded Image */}
      {!blobUrl ? (
        <div className="absolute inset-0 opacity-80">
          <ThemeTransitionBackdropArt
            archetype={assetSpec.archetype}
            primaryHex={assetSpec.primaryHex}
            secondaryHex={assetSpec.secondaryHex}
            baseHex={assetSpec.baseHex}
          />
        </div>
      ) : null}

      {activeImageSrc ? (
        <img
          src={activeImageSrc}
          alt="Transition backdrop preview"
          data-testid="transition-mini-preview-img"
          onError={() => {
            if (!blobUrl) setStaticImgFailed(true);
          }}
          className={`absolute inset-0 h-full w-full object-cover ${
            blobUrl ? 'opacity-75' : 'opacity-55'
          }`}
        />
      ) : null}

      {/* Layer 2: Radial OLED Vignette */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle, rgba(0,0,0,0.26) 0%, rgba(0,0,0,0.88) 88%)',
        }}
      />

      {/* Horizontal Anamorphic Flare */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 h-[1.5px] w-[78%] -translate-x-1/2 -translate-y-1/2 opacity-80"
        style={{
          background: `linear-gradient(90deg, transparent 0%, ${palette.secondary} 32%, #ffffff 50%, ${palette.primary} 68%, transparent 100%)`,
          boxShadow: `0 0 14px ${palette.primary}`,
        }}
      />

      {/* Layer 3: Mini RRR Title Card */}
      <div className="relative z-10 flex h-full flex-col items-center justify-center px-4 text-center">
        <p
          className="font-mono text-[8px] font-semibold tracking-[0.42em] text-white/90 uppercase"
          style={{ textShadow: '0 1px 8px rgba(0,0,0,0.85)' }}
        >
          {wordmark.eyebrow}
        </p>
        <div
          className="mt-1 flex items-baseline justify-center font-display text-xl font-black tracking-[0.18em] text-white sm:text-2xl"
          style={{ textShadow: '0 2px 16px rgba(0,0,0,0.9)' }}
        >
          {wordmark.before ? <span>{wordmark.before}</span> : null}
          <span
            className="mx-[0.04em] bg-clip-text text-transparent"
            style={{
              backgroundImage: `linear-gradient(155deg, ${palette.primary} 0%, #ffffff 48%, ${palette.secondary} 100%)`,
              filter: `drop-shadow(0 0 12px ${palette.primary})`,
            }}
          >
            {wordmark.hero}
          </span>
          {afterDisplay ? (
            <span className={afterHasSpace ? 'ml-[0.32em]' : undefined}>
              {afterDisplay}
            </span>
          ) : null}
        </div>
        <p
          className="mt-1 font-mono text-[8px] font-semibold tracking-[0.26em] uppercase"
          style={{
            color: `color-mix(in srgb, ${palette.primary} 48%, #ffffff)`,
            textShadow: '0 1px 10px rgba(0,0,0,0.9)',
          }}
        >
          {wordmark.subtitle}
        </p>
      </div>

      {/* Preview Target Toggle */}
      <div className="absolute right-2 bottom-2 z-20 inline-flex items-center rounded-locus-sm border border-white/15 bg-black/70 p-0.5 backdrop-blur-md">
        {(['batchify', 'studyvibe'] as const).map((u) => (
          <button
            key={u}
            type="button"
            onClick={() => setTarget(u)}
            className={`rounded-locus-xs px-2 py-0.5 text-[10px] font-semibold transition ${
              target === u
                ? 'bg-white/20 text-white'
                : 'text-slate-300/75 hover:text-white'
            }`}
          >
            {u === 'batchify' ? 'Batchify' : 'StudyVibe'}
          </button>
        ))}
      </div>

      {/* Source Badge */}
      <span
        data-testid="transition-mini-preview-badge"
        className="absolute top-2 left-2 z-20 rounded-locus-xs border border-white/15 bg-black/70 px-2 py-0.5 font-mono text-[9px] text-white backdrop-blur-md"
      >
        {previewBlob ? 'Custom Image' : assetSpec.label}
      </span>
    </div>
  );
}

/**
 * SS Rajamouli *RRR*-style 950ms cinematic full-screen portal transition
 * triggered strictly on Top-Right Icon-Only StudyVibe <-> Batchify switch.
 *
 * Choreography (950ms Cinematic):
 * - 0–150ms: Backdrop image/artwork snaps in with radial OLED vignette + Ken Burns zoom 1.0 -> 1.09
 * - 150–700ms: Eyebrow + giant display wordmark ([B]ATCHIFY / STUD[Y] VIBE), hero letter slams 2.4x -> 1.0x
 * - 260ms: Horizontal anamorphic light-flare sweep + 14 theme-tinted GPU ember particles
 * - 480ms: Silent activeUniverse + route swap behind veil (handled in useUniverseStore)
 * - 700–950ms: Wordmark scales subtly to 1.08 and dissolves cleanly with the backdrop
 */
export function UniverseTransitionOverlay() {
  const transitioningTo = useUniverseStore((s) => s.transitioningTo);
  const activeTransitionStyle = useUniverseStore(
    (s) => s.activeTransitionStyle,
  );
  const transitionDurationMs = useUniverseStore((s) => s.transitionDurationMs);
  const transitionReducedMotion = useUniverseStore(
    (s) => s.transitionReducedMotion,
  );
  const transitionKey = useUniverseStore((s) => s.transitionKey);
  const skipTransition = useUniverseStore((s) => s.skipTransition);

  const effectiveTheme = useThemeStore((s) => s.themeOverride ?? s.themeId);
  const activeCustomThemeId = useThemeStore((s) => s.activeCustomThemeId);
  const customThemes = useThemeStore((s) => s.customThemes);
  const transitionOverrideBlobs = useThemeStore(
    (s) => s.transitionOverrideBlobs,
  );
  const primaryHex = useThemeStore((s) => s.primaryHex);
  const secondaryHex = useThemeStore((s) => s.secondaryHex);

  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [staticImgFailed, setStaticImgFailed] = useState(false);

  const overrideKey = activeCustomThemeId ?? effectiveTheme;
  const activeCustomTheme = useMemo(
    () =>
      activeCustomThemeId
        ? customThemes.find((t) => t.id === activeCustomThemeId) ?? null
        : null,
    [activeCustomThemeId, customThemes],
  );

  const activeBlob: Blob | null =
    transitionOverrideBlobs[overrideKey] ??
    activeCustomTheme?.transitionImageBlob ??
    null;

  const assetSpec = useMemo(
    () => getTransitionAssetSpec(effectiveTheme, primaryHex, secondaryHex),
    [effectiveTheme, primaryHex, secondaryHex],
  );

  const palette = useMemo(
    () => resolveUniversePalette(effectiveTheme, primaryHex, secondaryHex),
    [effectiveTheme, primaryHex, secondaryHex],
  );

  useEffect(() => {
    setStaticImgFailed(false);
  }, [assetSpec.imagePath, transitionKey]);

  useEffect(() => {
    if (!activeBlob) {
      setBlobUrl(null);
      return;
    }
    const url = URL.createObjectURL(activeBlob);
    setBlobUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [activeBlob]);

  useEffect(() => {
    if (!transitioningTo) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        skipTransition();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [transitioningTo, skipTransition]);

  if (typeof document === 'undefined') return null;

  const totalSec = Math.max(0.24, transitionDurationMs / 1000);
  const scaleRatio = totalSec / 0.95;
  const isSimpleFade =
    transitionReducedMotion || activeTransitionStyle === 'fast';

  const spec = transitioningTo
    ? getUniverseWordmarkSpec(transitioningTo)
    : null;

  const rasterBackdropSrc =
    blobUrl ??
    (!staticImgFailed && assetSpec.imagePath ? assetSpec.imagePath : null);
  const specAfterHasSpace = spec ? spec.after.startsWith(' ') : false;
  const specAfterDisplay = spec
    ? specAfterHasSpace
      ? spec.after.trimStart()
      : spec.after
    : '';

  const renderStyle = isSimpleFade ? 'fast' : activeTransitionStyle;

  return createPortal(
    <AnimatePresence>
      {transitioningTo && spec ? (
        renderStyle === 'curtain' ? (
          /* STYLE 1 (Default): Spatial Liquid Portal — directional frosted-glass aurora morph */
          <motion.div
            key={`universe-curtain-${transitionKey}`}
            role="dialog"
            aria-modal="true"
            aria-label={`Switching to ${spec.fullLabel}`}
            data-testid="universe-transition-overlay"
            data-transition-style="curtain"
            data-target-universe={transitioningTo}
            onClick={skipTransition}
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 1, 1, 0] }}
            exit={{ opacity: 0 }}
            transition={{
              duration: totalSec,
              times: [0, 0.22, 0.72, 1],
              ease: [0.22, 1, 0.36, 1],
            }}
            className="fixed inset-0 z-[99999] flex cursor-pointer items-center justify-center overflow-hidden select-none"
            style={{
              background: `radial-gradient(ellipse 85% 75% at 50% 46%, color-mix(in srgb, ${palette.primary} 14%, rgba(9, 10, 16, 0.88)) 0%, rgba(6, 7, 12, 0.94) 68%, rgba(4, 5, 9, 0.97) 100%)`,
              backdropFilter: 'blur(26px) saturate(165%)',
              WebkitBackdropFilter: 'blur(26px) saturate(165%)',
            }}
          >
            {/* Primary Directional Aurora Bloom */}
            <motion.div
              aria-hidden="true"
              initial={{
                x: transitioningTo === 'batchify' ? '-24%' : '24%',
                y: '-8%',
                scale: 0.72,
                opacity: 0,
              }}
              animate={{
                x:
                  transitioningTo === 'batchify'
                    ? ['-24%', '4%', '16%']
                    : ['24%', '-4%', '-16%'],
                y: ['-8%', '0%', '6%'],
                scale: [0.72, 1.12, 1.28],
                opacity: [0, 0.58, 0],
              }}
              transition={{
                duration: totalSec,
                times: [0, 0.45, 1],
                ease: [0.22, 1, 0.36, 1],
              }}
              style={{
                background: `radial-gradient(circle, ${palette.primary} 0%, transparent 66%)`,
                filter: 'blur(72px)',
              }}
              className="pointer-events-none absolute h-[58vmax] w-[58vmax] rounded-full will-change-transform"
            />

            {/* Secondary Counter-Glide Prism Bloom */}
            <motion.div
              aria-hidden="true"
              initial={{
                x: transitioningTo === 'batchify' ? '26%' : '-26%',
                y: '14%',
                scale: 0.68,
                opacity: 0,
              }}
              animate={{
                x:
                  transitioningTo === 'batchify'
                    ? ['26%', '-6%', '-18%']
                    : ['-26%', '6%', '18%'],
                y: ['14%', '2%', '-8%'],
                scale: [0.68, 1.06, 1.22],
                opacity: [0, 0.44, 0],
              }}
              transition={{
                duration: totalSec,
                times: [0, 0.5, 1],
                ease: [0.22, 1, 0.36, 1],
              }}
              style={{
                background: `radial-gradient(circle, ${palette.secondary} 0%, transparent 68%)`,
                filter: 'blur(80px)',
              }}
              className="pointer-events-none absolute h-[48vmax] w-[48vmax] rounded-full will-change-transform"
            />

            {/* Expanding Luminous Aperture Ring */}
            <motion.div
              aria-hidden="true"
              initial={{ scale: 0.62, opacity: 0 }}
              animate={{ scale: [0.62, 1.02, 1.48], opacity: [0, 0.55, 0] }}
              transition={{
                duration: totalSec,
                times: [0, 0.44, 1],
                ease: [0.16, 1, 0.3, 1],
              }}
              style={{
                border: `1px solid color-mix(in srgb, ${palette.primary} 55%, rgba(255,255,255,0.4))`,
                boxShadow: `0 0 60px color-mix(in srgb, ${palette.primary} 32%, transparent), inset 0 0 40px color-mix(in srgb, ${palette.secondary} 20%, transparent)`,
              }}
              className="pointer-events-none absolute h-[min(72vw,440px)] w-[min(72vw,440px)] rounded-full will-change-transform"
            />

            {/* Horizontal Directional Light Filament */}
            <motion.div
              aria-hidden="true"
              initial={{
                x: transitioningTo === 'batchify' ? '-45%' : '45%',
                scaleX: 0.25,
                opacity: 0,
              }}
              animate={{
                x:
                  transitioningTo === 'batchify'
                    ? ['-45%', '0%', '45%']
                    : ['45%', '0%', '-45%'],
                scaleX: [0.25, 1, 0.35],
                opacity: [0, 0.85, 0],
              }}
              transition={{
                duration: totalSec,
                times: [0, 0.46, 0.94],
                ease: [0.22, 1, 0.36, 1],
              }}
              style={{
                background: `linear-gradient(90deg, transparent 0%, ${palette.primary} 32%, rgba(255,255,255,0.92) 50%, ${palette.secondary} 68%, transparent 100%)`,
              }}
              className="pointer-events-none absolute h-[1.5px] w-[min(86vw,680px)] will-change-transform"
            />

            {/* Kinetic Spatial Wordmark Reveal */}
            <motion.div
              initial={{
                opacity: 0,
                scale: 0.94,
                x: transitioningTo === 'batchify' ? -20 : 20,
              }}
              animate={{
                opacity: [0, 1, 1, 0],
                scale: [0.94, 1, 1.02, 1.05],
                x:
                  transitioningTo === 'batchify'
                    ? [-20, 0, 2, 16]
                    : [20, 0, -2, -16],
              }}
              transition={{
                duration: totalSec,
                times: [0, 0.28, 0.68, 0.96],
                ease: [0.22, 1, 0.36, 1],
              }}
              className="relative z-10 flex flex-col items-center px-6 text-center will-change-transform"
            >
              <span
                className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-3.5 py-1 font-mono text-[10px] font-semibold tracking-[0.34em] text-white/85 uppercase backdrop-blur-md"
                style={{
                  boxShadow: `0 0 24px color-mix(in srgb, ${palette.primary} 28%, transparent)`,
                }}
              >
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor: palette.primary,
                    boxShadow: `0 0 10px ${palette.primary}`,
                  }}
                />
                {spec.eyebrow}
              </span>

              <div
                className="mt-3 font-display font-black tracking-[0.18em] text-white"
                style={{
                  fontSize: 'clamp(2.2rem, 6.8vw, 4.6rem)',
                  textShadow: `0 10px 36px rgba(0, 0, 0, 0.65), 0 0 32px ${palette.glow}`,
                }}
              >
                {spec.fullLabel}
              </div>

              <p
                className="mt-2 font-mono text-[10.5px] font-medium tracking-[0.28em] uppercase"
                style={{
                  color: `color-mix(in srgb, ${palette.secondary} 75%, #ffffff)`,
                }}
              >
                {spec.subtitle}
              </p>

              {/* Hairline progress filament */}
              <div className="mt-5 h-[2px] w-28 overflow-hidden rounded-full bg-white/10">
                <motion.div
                  aria-hidden="true"
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{
                    duration: totalSec * 0.72,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  style={{
                    transformOrigin:
                      transitioningTo === 'batchify' ? 'left center' : 'right center',
                    background: `linear-gradient(90deg, ${palette.primary}, ${palette.secondary})`,
                  }}
                  className="h-full w-full will-change-transform"
                />
              </div>
            </motion.div>
          </motion.div>
        ) : renderStyle === 'blade' ? (
          /* STYLE 2: Diagonal Blade Wipe (~850ms) */
          <motion.div
            key={`universe-blade-${transitionKey}`}
            role="dialog"
            aria-modal="true"
            aria-label={`Switching to ${spec.fullLabel}`}
            data-testid="universe-transition-overlay"
            data-transition-style="blade"
            data-target-universe={transitioningTo}
            onClick={skipTransition}
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[99999] flex cursor-pointer items-center justify-center overflow-hidden select-none"
          >
            <motion.div
              aria-hidden="true"
              initial={{
                clipPath: 'polygon(-25% 0%, -5% 0%, -25% 100%, -45% 100%)',
              }}
              animate={{
                clipPath: [
                  'polygon(-25% 0%, -5% 0%, -25% 100%, -45% 100%)',
                  'polygon(-15% 0%, 120% 0%, 105% 100%, -30% 100%)',
                  'polygon(-15% 0%, 120% 0%, 105% 100%, -30% 100%)',
                  'polygon(115% 0%, 135% 0%, 115% 100%, 95% 100%)',
                ],
              }}
              transition={{
                duration: totalSec,
                times: [0, 0.38, 0.64, 1],
                ease: [0.22, 1, 0.36, 1],
              }}
              style={{
                background: `linear-gradient(105deg, #050509 0%, #0d101b 55%, #050509 100%)`,
              }}
              className="pointer-events-none absolute inset-0"
            />
            <motion.div
              aria-hidden="true"
              initial={{ x: '-120%', rotate: -15 }}
              animate={{ x: '130%', rotate: -15 }}
              transition={{
                duration: totalSec * 0.78,
                ease: [0.22, 1, 0.36, 1],
              }}
              style={{
                background: `linear-gradient(90deg, transparent 0%, ${palette.primary} 45%, #ffffff 52%, ${palette.secondary} 62%, transparent 100%)`,
                boxShadow: `0 0 36px ${palette.primary}`,
              }}
              className="pointer-events-none absolute h-[160vh] w-24 opacity-80 blur-[2px] will-change-transform"
            />
            <motion.div
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: [0, 1, 1, 0], x: [-16, 0, 0, 18] }}
              transition={{
                duration: totalSec,
                times: [0, 0.32, 0.68, 0.94],
                ease: 'easeInOut',
              }}
              className="relative z-10 text-center will-change-transform"
            >
              <p className="font-mono text-[10px] font-semibold tracking-[0.42em] text-white/80 uppercase">
                {spec.eyebrow}
              </p>
              <div
                className="mt-2 font-display font-black tracking-[0.2em] text-white"
                style={{ fontSize: 'clamp(2.2rem, 7vw, 4.8rem)' }}
              >
                {spec.fullLabel}
              </div>
            </motion.div>
          </motion.div>
        ) : renderStyle === 'shutter' ? (
          /* STYLE 3: Cinematic Shutter (~900ms) */
          <motion.div
            key={`universe-shutter-${transitionKey}`}
            role="dialog"
            aria-modal="true"
            aria-label={`Switching to ${spec.fullLabel}`}
            data-testid="universe-transition-overlay"
            data-transition-style="shutter"
            data-target-universe={transitioningTo}
            onClick={skipTransition}
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[99999] flex cursor-pointer items-center justify-center overflow-hidden select-none"
          >
            {/* Top Shutter */}
            <motion.div
              aria-hidden="true"
              initial={{ y: '-100%' }}
              animate={{ y: ['-100%', '0%', '0%', '-100%'] }}
              transition={{
                duration: totalSec,
                times: [0, 0.35, 0.65, 1],
                ease: [0.22, 1, 0.36, 1],
              }}
              style={{
                background: 'linear-gradient(180deg, #040407 0%, #0d0e16 100%)',
                borderBottom: `1px solid ${palette.primary}`,
              }}
              className="pointer-events-none absolute inset-x-0 top-0 h-1/2 will-change-transform"
            />
            {/* Bottom Shutter */}
            <motion.div
              aria-hidden="true"
              initial={{ y: '100%' }}
              animate={{ y: ['100%', '0%', '0%', '100%'] }}
              transition={{
                duration: totalSec,
                times: [0, 0.35, 0.65, 1],
                ease: [0.22, 1, 0.36, 1],
              }}
              style={{
                background: 'linear-gradient(0deg, #040407 0%, #0d0e16 100%)',
                borderTop: `1px solid ${palette.secondary}`,
              }}
              className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 will-change-transform"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: [0, 0, 1, 1, 0], scale: [0.94, 0.96, 1, 1.02, 1.04] }}
              transition={{
                duration: totalSec,
                times: [0, 0.25, 0.38, 0.66, 0.9],
                ease: 'easeInOut',
              }}
              className="relative z-10 text-center will-change-transform"
            >
              <p className="font-mono text-[10px] font-semibold tracking-[0.42em] text-white/80 uppercase">
                {spec.eyebrow}
              </p>
              <div
                className="mt-2 font-display font-black tracking-[0.2em] text-white"
                style={{ fontSize: 'clamp(2.2rem, 7vw, 4.8rem)' }}
              >
                {spec.fullLabel}
              </div>
              <p
                className="mt-2 font-mono text-[10px] font-semibold tracking-[0.3em] uppercase"
                style={{ color: palette.primary }}
              >
                {spec.subtitle}
              </p>
            </motion.div>
          </motion.div>
        ) : (
          /* STYLE 4 & 5: RRR Anchor Portal (~950ms) & Minimal Cross-Fade (250ms) */
          <motion.div
            key={`universe-overlay-${transitionKey}`}
            role="dialog"
            aria-modal="true"
            aria-label={`Switching to ${spec.fullLabel}`}
            data-testid="universe-transition-overlay"
            data-transition-style={renderStyle}
            data-target-universe={transitioningTo}
            data-backdrop-source={blobUrl ? 'custom-blob' : 'theme-pack'}
            onClick={skipTransition}
            initial={{ opacity: 0 }}
            animate={{
              opacity: [0, 1, 1, 0],
            }}
            exit={{ opacity: 0 }}
            transition={{
              duration: totalSec,
              times: isSimpleFade ? [0, 0.2, 0.76, 1] : [0, 0.11, 0.76, 1],
              ease: 'easeInOut',
            }}
            className="fixed inset-0 z-[99999] flex cursor-pointer items-center justify-center overflow-hidden bg-black select-none"
          >
            {/* LAYER 1: Full-Bleed Theme Artwork / Uploaded Image with Ken Burns Zoom (1.0 -> 1.09) */}
            <motion.div
              aria-hidden="true"
              initial={{ scale: 1, opacity: 0.15 }}
              animate={
                isSimpleFade
                  ? { scale: 1, opacity: blobUrl ? 0.56 : 0.5 }
                  : { scale: 1.09, opacity: blobUrl ? 0.58 : 0.52 }
              }
              transition={{
                duration: totalSec,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="pointer-events-none absolute inset-0 will-change-transform"
            >
              {!blobUrl ? (
                <ThemeTransitionBackdropArt
                  archetype={assetSpec.archetype}
                  primaryHex={assetSpec.primaryHex}
                  secondaryHex={assetSpec.secondaryHex}
                  baseHex={assetSpec.baseHex}
                />
              ) : null}

              {rasterBackdropSrc ? (
                <img
                  src={rasterBackdropSrc}
                  alt=""
                  data-testid="universe-transition-backdrop-img"
                  onError={() => {
                    if (!blobUrl) setStaticImgFailed(true);
                  }}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              ) : null}
            </motion.div>

            {/* LAYER 2: Radial OLED Dark Vignette */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  'radial-gradient(circle, rgba(0,0,0,0.34) 0%, rgba(0,0,0,0.92) 86%)',
              }}
            />

            {!isSimpleFade ? (
              <motion.div
                aria-hidden="true"
                initial={{ opacity: 0, scale: 0.72 }}
                animate={{ opacity: [0, 0.72, 0.25], scale: [0.72, 1.18, 1.38] }}
                transition={{
                  duration: 0.68 * scaleRatio,
                  delay: 0.08 * scaleRatio,
                  ease: [0.16, 1, 0.3, 1],
                }}
                className="pointer-events-none absolute h-[420px] w-[420px] rounded-full blur-[100px]"
                style={{
                  background: `radial-gradient(circle, ${palette.primary}66 0%, ${palette.secondary}35 48%, transparent 74%)`,
                }}
              />
            ) : null}

            {/* LAYER 3: 14 GPU-Accelerated Theme-Tinted Ember Particles */}
            {!isSimpleFade ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-hidden"
              >
                {EMBER_PARTICLES.map((p) => (
                  <motion.span
                    key={p.id}
                    initial={{ opacity: 0, x: 0, y: 0, scale: 0.5 }}
                    animate={{
                      opacity: [0, 0.95, 0],
                      x: p.dx,
                      y: p.dy,
                      scale: [0.5, 1.3, 0.35],
                    }}
                    transition={{
                      duration: 0.58 * scaleRatio,
                      delay: p.delaySec * scaleRatio,
                      ease: 'easeOut',
                    }}
                    className="absolute rounded-full will-change-transform"
                    style={{
                      left: `${p.leftPct}%`,
                      top: `${p.topPct}%`,
                      width: `${p.sizePx}px`,
                      height: `${p.sizePx}px`,
                      backgroundColor: palette.emberColors[p.colorIdx],
                      boxShadow: `0 0 14px ${palette.emberColors[p.colorIdx]}`,
                    }}
                  />
                ))}
              </div>
            ) : null}

            {/* Horizontal Anamorphic Light-Flare Sweep */}
            {!isSimpleFade ? (
              <motion.div
                aria-hidden="true"
                initial={{ x: '-115%', opacity: 0 }}
                animate={{ x: '115%', opacity: [0, 1, 0] }}
                transition={{
                  duration: 0.44 * scaleRatio,
                  delay: 0.22 * scaleRatio,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="pointer-events-none absolute h-[2.5px] w-[82vw] max-w-4xl will-change-transform"
                style={{
                  background: `linear-gradient(90deg, transparent 0%, ${palette.secondary} 30%, #ffffff 50%, ${palette.primary} 70%, transparent 100%)`,
                  boxShadow: `0 0 28px ${palette.primary}, 0 0 12px ${palette.secondary}`,
                }}
              />
            ) : null}

            {/* LAYER 4: RRR Typography Stage */}
            <motion.div
              initial={{ scale: 0.96 }}
              animate={
                isSimpleFade
                  ? { scale: 1 }
                  : { scale: [0.96, 1, 1, 1.08] }
              }
              transition={{
                duration: totalSec,
                times: isSimpleFade ? [0, 1] : [0, 0.14, 0.78, 1],
                ease: 'easeInOut',
              }}
              className="relative z-10 flex flex-col items-center px-6 text-center will-change-transform"
            >
              <motion.p
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 0.92, y: 0 }}
                transition={{
                  duration: 0.18 * scaleRatio,
                  delay: 0.06 * scaleRatio,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="font-mono text-[11px] font-semibold tracking-[0.45em] text-white/90 uppercase"
                style={{ textShadow: '0 2px 12px rgba(0,0,0,0.9)' }}
              >
                {spec.eyebrow}
              </motion.p>

              <div
                className="mt-3 flex items-baseline justify-center font-display font-black tracking-[0.18em] text-white"
                style={{
                  fontSize: 'clamp(2.6rem, 9vw, 6.2rem)',
                  lineHeight: 1.05,
                  textShadow:
                    '0 4px 28px rgba(0,0,0,0.9), 0 0 18px rgba(255,255,255,0.2)',
                }}
              >
                {spec.before ? (
                  <motion.span
                    initial={
                      isSimpleFade
                        ? { opacity: 0 }
                        : { opacity: 0, x: -20, letterSpacing: '0.28em' }
                    }
                    animate={{ opacity: 1, x: 0, letterSpacing: '0.18em' }}
                    transition={{
                      duration: 0.22 * scaleRatio,
                      delay: 0.1 * scaleRatio,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className="inline-block will-change-transform"
                  >
                    {spec.before}
                  </motion.span>
                ) : null}

                <motion.span
                  data-testid="universe-hero-anchor-letter"
                  initial={
                    isSimpleFade ? { opacity: 0 } : { scale: 2.4, opacity: 0 }
                  }
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{
                    duration: 0.24 * scaleRatio,
                    delay: 0.06 * scaleRatio,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  className="relative mx-[0.04em] inline-block bg-clip-text text-transparent will-change-transform"
                  style={{
                    backgroundImage: `linear-gradient(155deg, ${palette.primary} 0%, #ffffff 45%, ${palette.secondary} 100%)`,
                    filter: `drop-shadow(0 0 32px ${palette.primary}) drop-shadow(0 0 12px ${palette.secondary})`,
                  }}
                >
                  {spec.hero}
                </motion.span>

                {specAfterDisplay ? (
                  <motion.span
                    initial={
                      isSimpleFade
                        ? { opacity: 0 }
                        : { opacity: 0, x: 20, letterSpacing: '0.28em' }
                    }
                    animate={{ opacity: 1, x: 0, letterSpacing: '0.18em' }}
                    transition={{
                      duration: 0.22 * scaleRatio,
                      delay: 0.1 * scaleRatio,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className={`inline-block will-change-transform ${
                      specAfterHasSpace ? 'ml-[0.32em]' : ''
                    }`}
                  >
                    {specAfterDisplay}
                  </motion.span>
                ) : null}
              </div>

              <motion.p
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 0.95, y: 0 }}
                transition={{
                  duration: 0.2 * scaleRatio,
                  delay: 0.14 * scaleRatio,
                  ease: 'easeOut',
                }}
                className="mt-3 font-mono text-[10px] font-semibold tracking-[0.32em] uppercase sm:text-xs"
                style={{
                  color: `color-mix(in srgb, ${palette.primary} 48%, #ffffff)`,
                  textShadow: '0 2px 14px rgba(0,0,0,0.92)',
                }}
              >
                {spec.subtitle}
              </motion.p>
            </motion.div>
          </motion.div>
        )
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
