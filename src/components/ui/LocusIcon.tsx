import { useEffect, useState, type CSSProperties } from 'react';
import { cn } from '@/lib/utils';
import { useThemeStore } from '@/stores/useThemeStore';
import {
  ALL_THEME_ICON_FILES,
  getExactThemeIconPath,
  getThemeIconPath,
  resolveFallbackIconSlot,
  resolveIconFileName,
  type LocusIconName,
  type ThemeIconFileName,
} from '@/theme/iconRegistry';
import type { ThemeId } from '@/types/database';

// Track missing WebP assets per session so fallback activates instantly with zero repeat network misses
const missingWebpCache = new Set<string>();

export interface LocusIconProps {
  name: LocusIconName;
  size?: number;
  themeOverride?: ThemeId;
  muted?: boolean;
  className?: string;
  alt?: string;
}

/**
 * Bespoke Minimal Geometric SVG Icon System (Linear / Raycast / Arc inspired).
 * Strict 24×24 grid, 1.75px stroke weight, rounded caps/joins, and subtle dual-tone fill (16% opacity).
 */
export function MinimalGeometricGlyph({
  name,
  size,
  className,
}: {
  name: LocusIconName;
  size: number;
  className?: string;
}) {
  switch (name) {
    case 'dashboard':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <rect
            x="3.5"
            y="3.5"
            width="7.25"
            height="7.25"
            rx="2"
            fill="currentColor"
            fillOpacity={0.18}
          />
          <rect x="13.25" y="3.5" width="7.25" height="7.25" rx="2" />
          <rect x="3.5" y="13.25" width="7.25" height="7.25" rx="2" />
          <rect
            x="13.25"
            y="13.25"
            width="7.25"
            height="7.25"
            rx="2"
            fill="currentColor"
            fillOpacity={0.08}
          />
        </svg>
      );

    case 'batches':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <rect
            x="2.75"
            y="4.25"
            width="18.5"
            height="13"
            rx="2.75"
            fill="currentColor"
            fillOpacity={0.14}
          />
          <path
            d="M10.25 8.35L15 10.75L10.25 13.15V8.35Z"
            fill="currentColor"
            fillOpacity={0.28}
          />
          <path d="M5.5 20H18.5" />
          <circle cx="11" cy="20" r="1.25" fill="currentColor" />
        </svg>
      );

    case 'code-studio':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <rect
            x="2.75"
            y="4"
            width="18.5"
            height="16"
            rx="3"
            fill="currentColor"
            fillOpacity={0.14}
          />
          <path d="M8.5 9.25L6 12L8.5 14.75" />
          <path d="M15.5 9.25L18 12L15.5 14.75" />
          <path d="M13 8.5L11 15.5" />
        </svg>
      );

    case 'library':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <path
            d="M12 6.25C10.2 4.9 7.4 4.5 4.25 4.9C3.65 4.98 3.25 5.48 3.25 6.08V17.8C3.25 18.45 3.82 18.93 4.46 18.84C7.45 18.43 10.15 18.85 12 20.15"
            fill="currentColor"
            fillOpacity={0.15}
          />
          <path d="M12 6.25C13.8 4.9 16.6 4.5 19.75 4.9C20.35 4.98 20.75 5.48 20.75 6.08V17.8C20.75 18.45 20.18 18.93 19.54 18.84C16.55 18.43 13.85 18.85 12 20.15" />
          <path d="M12 6.25V20.15" />
        </svg>
      );

    case 'planner':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <rect
            x="3.5"
            y="4.75"
            width="17"
            height="15.75"
            rx="2.75"
            fill="currentColor"
            fillOpacity={0.14}
          />
          <path d="M8 3V6.25M16 3V6.25M3.5 9.5H20.5" />
          <rect
            x="7"
            y="12.5"
            width="4.5"
            height="4.5"
            rx="1"
            fill="currentColor"
            fillOpacity={0.25}
          />
          <path d="M14.25 13.25H17M14.25 16.25H16" />
        </svg>
      );

    case 'habits':
    case 'streak':
    case 'exam':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <path
            d="M12.5 3.25C13.3 6.2 16.2 7.9 17.4 10.9C18.55 13.78 16.95 17.85 13.75 19.7C11.15 21.18 7.55 20.12 6.18 17.25C4.88 14.52 6.1 11.35 8.15 9.6C8.15 11.2 9.25 12.15 10.1 12.15C11.15 12.15 11.1 9.5 11.1 7.25C11.1 5.55 11.7 4.2 12.5 3.25Z"
            fill="currentColor"
            fillOpacity={0.17}
          />
          <path d="M12 14.25C13.1 15.1 13.45 16.75 12.5 17.85C11.65 18.8 10.05 18.5 9.65 17.2" />
        </svg>
      );

    case 'tasks':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <rect
            x="3.75"
            y="3.75"
            width="16.5"
            height="16.5"
            rx="4.25"
            fill="currentColor"
            fillOpacity={0.15}
          />
          <path d="M8.5 12.25L11 14.75L15.75 9.5" />
        </svg>
      );

    case 'sticky-walls':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <path
            d="M4.25 6.25C4.25 4.87 5.37 3.75 6.75 3.75H17.25C18.63 3.75 19.75 4.87 19.75 6.25V14.5L14.5 19.75H6.75C5.37 19.75 4.25 18.63 4.25 17.25V6.25Z"
            fill="currentColor"
            fillOpacity={0.15}
          />
          <path d="M14.25 19.5V15.5C14.25 14.81 14.81 14.25 15.5 14.25H19.5" />
          <path d="M8 8.75H15.5M8 12.25H12.25" />
        </svg>
      );

    case 'tools':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <circle
            cx="12"
            cy="6.25"
            r="2.25"
            fill="currentColor"
            fillOpacity={0.2}
          />
          <path d="M12 3V4M10.4 8.1L5.75 19.75M13.6 8.1L18.25 19.75" />
          <path d="M7.25 15.25H16.75" />
          <circle cx="12" cy="15.25" r="1.25" fill="currentColor" />
        </svg>
      );

    case 'music':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <rect
            x="2.75"
            y="5.25"
            width="18.5"
            height="13.5"
            rx="2.75"
            fill="currentColor"
            fillOpacity={0.14}
          />
          <circle cx="8.25" cy="11.25" r="2.25" />
          <circle cx="15.75" cy="11.25" r="2.25" />
          <path d="M8.25 9H15.75" />
          <path d="M6.75 18.75L8.25 15.75H15.75L17.25 18.75" />
        </svg>
      );

    case 'ai':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <path
            d="M12 3.25L14.3 9.7L20.75 12L14.3 14.3L12 20.75L9.7 14.3L3.25 12L9.7 9.7L12 3.25Z"
            fill="currentColor"
            fillOpacity={0.18}
          />
          <circle cx="18.5" cy="5.5" r="1.15" fill="currentColor" />
          <circle cx="5.5" cy="18.5" r="0.95" fill="currentColor" />
        </svg>
      );

    case 'analytics':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <rect
            x="4"
            y="12.5"
            width="3.75"
            height="7"
            rx="1.25"
            fill="currentColor"
            fillOpacity={0.12}
          />
          <rect
            x="10.125"
            y="8.5"
            width="3.75"
            height="11"
            rx="1.25"
            fill="currentColor"
            fillOpacity={0.18}
          />
          <rect
            x="16.25"
            y="4.5"
            width="3.75"
            height="15"
            rx="1.25"
            fill="currentColor"
            fillOpacity={0.26}
          />
        </svg>
      );

    case 'revision':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <circle
            cx="12"
            cy="12"
            r="8.25"
            fill="currentColor"
            fillOpacity={0.13}
          />
          <circle cx="12" cy="12" r="4.5" />
          <circle cx="12" cy="12" r="1.4" fill="currentColor" />
        </svg>
      );

    case 'settings':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <path d="M4 7H10M14 7H20" />
          <circle
            cx="12"
            cy="7"
            r="2.1"
            fill="currentColor"
            fillOpacity={0.22}
          />
          <path d="M4 12H14M18 12H20" />
          <circle
            cx="16"
            cy="12"
            r="2.1"
            fill="currentColor"
            fillOpacity={0.22}
          />
          <path d="M4 17H6M10 17H20" />
          <circle
            cx="8"
            cy="17"
            r="2.1"
            fill="currentColor"
            fillOpacity={0.22}
          />
        </svg>
      );

    case 'standby':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <rect
            x="2.75"
            y="4.5"
            width="18.5"
            height="12.5"
            rx="2.75"
            fill="currentColor"
            fillOpacity={0.15}
          />
          <path d="M12 7.25V14.25" />
          <path d="M6.5 10.75H9.5M14.5 10.75H17.5" />
          <path d="M8.5 20H15.5M12 17V20" />
        </svg>
      );

    case 'lumi':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <circle
            cx="12"
            cy="12"
            r="7.75"
            fill="currentColor"
            fillOpacity={0.16}
          />
          <circle cx="12" cy="12" r="3.25" fill="currentColor" fillOpacity={0.28} />
          <path d="M12 2.5V4.25M12 19.75V21.5M2.5 12H4.25M19.75 12H21.5" />
        </svg>
      );

    case 'flashcards':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <rect
            x="5.5"
            y="4"
            width="14.5"
            height="12"
            rx="2.5"
            fill="currentColor"
            fillOpacity={0.12}
          />
          <rect
            x="3.5"
            y="7.5"
            width="14.5"
            height="12"
            rx="2.5"
            fill="currentColor"
            fillOpacity={0.2}
          />
          <path d="M7 12.5H14.5M7 15.5H11.5" />
        </svg>
      );

    case 'formula-sheets':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <rect
            x="4"
            y="3.5"
            width="16"
            height="17"
            rx="3"
            fill="currentColor"
            fillOpacity={0.14}
          />
          <path d="M15.5 8H9L13 12L9 16H15.5" />
        </svg>
      );

    case 'whiteboard':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <rect
            x="3.25"
            y="4.25"
            width="17.5"
            height="13.5"
            rx="2.75"
            fill="currentColor"
            fillOpacity={0.14}
          />
          <path d="M7.5 13.5C9.5 10.5 11.5 13.5 14 9.5L16.5 12" />
          <path d="M8 20.25H16" />
        </svg>
      );

    case 'goals':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <circle cx="12" cy="12" r="8.25" fill="currentColor" fillOpacity={0.12} />
          <circle cx="12" cy="12" r="4.5" />
          <circle cx="12" cy="12" r="1.4" fill="currentColor" />
        </svg>
      );

    case 'mind-maps':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <circle cx="6" cy="12" r="2.25" fill="currentColor" fillOpacity={0.2} />
          <circle cx="18" cy="6.5" r="2.25" fill="currentColor" fillOpacity={0.2} />
          <circle cx="18" cy="17.5" r="2.25" fill="currentColor" fillOpacity={0.2} />
          <path d="M8.1 11L15.9 7.5M8.1 13L15.9 16.5" />
        </svg>
      );

    case 'quiz-builder':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <rect
            x="4"
            y="3.5"
            width="16"
            height="17"
            rx="3"
            fill="currentColor"
            fillOpacity={0.14}
          />
          <path d="M8 9L9.5 10.5L12.25 7.75M14.5 9.25H16.5" />
          <path d="M8 14.5L9.5 16L12.25 13.25M14.5 14.75H16.5" />
        </svg>
      );

    case 'focus':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <circle
            cx="12"
            cy="13"
            r="7.75"
            fill="currentColor"
            fillOpacity={0.15}
          />
          <path d="M9.5 2.75H14.5M12 2.75V5.25" />
          <path d="M12 9.25V13L14.5 14.5" />
        </svg>
      );

    case 'study':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <path
            d="M2.5 9.5L12 4.75L21.5 9.5L12 14.25L2.5 9.5Z"
            fill="currentColor"
            fillOpacity={0.16}
          />
          <path d="M6 11.25V16.25C6 17.75 8.7 19.25 12 19.25C15.3 19.25 18 17.75 18 16.25V11.25" />
          <path d="M21.5 9.5V15" />
        </svg>
      );

    case 'more':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <rect x="4" y="4" width="6.5" height="6.5" rx="1.75" fill="currentColor" fillOpacity={0.16} />
          <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.75" fill="currentColor" fillOpacity={0.16} />
          <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.75" fill="currentColor" fillOpacity={0.16} />
          <circle cx="16.75" cy="16.75" r="3.25" fill="currentColor" fillOpacity={0.22} />
        </svg>
      );

    case 'notifications':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <path
            d="M18 9.25A6 6 0 0 0 6 9.25C6 14.5 3.75 16.25 3.75 16.25H20.25C20.25 16.25 18 14.5 18 9.25Z"
            fill="currentColor"
            fillOpacity={0.16}
          />
          <path d="M10.25 19.5A2 2 0 0 0 13.75 19.5" />
        </svg>
      );

    case 'upgrade-yourself':
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <path
            d="M12 3.5L19 9.5L12 20.5L5 9.5L12 3.5Z"
            fill="currentColor"
            fillOpacity={0.16}
          />
          <path d="M5 9.5H19" />
          <path d="M12 3.5L9.5 9.5L12 20.5L14.5 9.5L12 3.5Z" />
        </svg>
      );

    case 'cie':
    case 'workspace':
    case 'all-workspaces':
    default:
      return (
        <svg
          width={size}
          height={size}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.75}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className={className}
        >
          <path
            d="M12 3.75L20 8L12 12.25L4 8L12 3.75Z"
            fill="currentColor"
            fillOpacity={0.18}
          />
          <path d="M4 12.25L12 16.5L20 12.25" />
          <path d="M4 16.25L12 20.5L20 16.25" />
        </svg>
      );
  }
}

export function LocusIcon({
  name,
  size = 36,
  themeOverride,
  muted = false,
  className,
  alt = '',
}: LocusIconProps) {
  const effectiveTheme = useThemeStore(
    (s) => themeOverride ?? s.themeOverride ?? s.themeId,
  );
  const use3dIcons = useThemeStore((s) => s.use3dIcons);
  const activeCustomThemeId = useThemeStore((s) => s.activeCustomThemeId);
  const customIconUrl = useThemeStore((s) => {
    if (themeOverride || effectiveTheme !== 'custom' || !s.activeCustomThemeId) {
      return undefined;
    }
    const map = s.customIconUrls[s.activeCustomThemeId];
    if (!map) return undefined;
    if ((ALL_THEME_ICON_FILES as readonly string[]).includes(name)) {
      const exact = map[name as ThemeIconFileName];
      if (exact) return exact;
    }
    const fallbackSlot = resolveFallbackIconSlot(name);
    if (map[fallbackSlot]) return map[fallbackSlot];
    const coreSlot = resolveIconFileName(name);
    return map[coreSlot];
  });

  const hasCustomSlotIcon = Boolean(
    !themeOverride &&
      effectiveTheme === 'custom' &&
      activeCustomThemeId &&
      customIconUrl,
  );

  const primaryBuiltinPath = getThemeIconPath(effectiveTheme, name);
  const fallbackSlot = resolveFallbackIconSlot(name);
  const fallbackBuiltinPath = getExactThemeIconPath(effectiveTheme, fallbackSlot);
  const [primaryFailed, setPrimaryFailed] = useState(() =>
    missingWebpCache.has(primaryBuiltinPath),
  );
  const [fallbackFailed, setFallbackFailed] = useState(() =>
    missingWebpCache.has(fallbackBuiltinPath),
  );

  useEffect(() => {
    setPrimaryFailed(missingWebpCache.has(primaryBuiltinPath));
    setFallbackFailed(missingWebpCache.has(fallbackBuiltinPath));
  }, [primaryBuiltinPath, fallbackBuiltinPath]);

  const resolvedSrc = hasCustomSlotIcon
    ? customIconUrl!
    : !primaryFailed
      ? primaryBuiltinPath
      : !fallbackFailed && fallbackBuiltinPath !== primaryBuiltinPath
        ? fallbackBuiltinPath
        : null;

  // Render .webp theme icons from /icons/themes/<theme>/*.webp (or custom uploaded slot icon) with onError fallback chain
  if (use3dIcons && resolvedSrc) {
    return (
      <img
        data-testid={`locus-icon-${name}`}
        data-icon-system="webp-theme-icon"
        src={resolvedSrc}
        alt={alt}
        width={size}
        height={size}
        loading="eager"
        decoding="sync"
        fetchPriority="high"
        draggable={false}
        onError={() => {
          missingWebpCache.add(resolvedSrc);
          if (!hasCustomSlotIcon) {
            if (resolvedSrc === primaryBuiltinPath) {
              setPrimaryFailed(true);
            } else {
              setFallbackFailed(true);
            }
          }
        }}
        style={{ '--icon-size': `${size}px` } as CSSProperties}
        className={cn(
          'locus-icon-3d shrink-0 transition-[filter,opacity] duration-150',
          muted && 'opacity-65 grayscale',
          className,
        )}
      />
    );
  }

  // Unified Minimal Geometric SVG Icon System across all surfaces (Dock, TopBar, Sidebar, Dashboard, Study Mode, Settings)
  const glyphPx = Math.max(13, Math.round(size * 0.56));
  const isCompactGlyph = size <= 24;

  return (
    <span
      data-testid={`locus-icon-${name}`}
      data-icon-system="minimal-geometric-svg"
      aria-hidden={alt === '' ? true : undefined}
      aria-label={alt || undefined}
      style={{ width: size, height: size }}
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center transition-colors duration-150 select-none',
        isCompactGlyph
          ? 'rounded-locus-sm bg-transparent'
          : 'rounded-[28%] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]',
        muted ? 'text-[var(--text-muted)] opacity-75' : 'text-[var(--accent-primary)]',
        className,
      )}
    >
      <MinimalGeometricGlyph name={name} size={glyphPx} />
    </span>
  );
}
