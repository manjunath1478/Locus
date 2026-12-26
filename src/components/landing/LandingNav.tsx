import type { MouseEvent } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowUpRight, Moon, Sun } from 'lucide-react';
import { AppleButton } from '@/components/ui/apple';
import { LiquidGlassSurface } from '@/components/ui/LiquidGlassSurface';
import { LocusBrandMark } from '@/components/ui/LocusBrandMark';
import { useThemeStore } from '@/stores/useThemeStore';

export interface LandingNavProps {
  isSignedIn: boolean;
  onLaunchApp: () => void;
  loading?: boolean;
}

const NAV_LINKS = [
  { href: '#features', label: 'Features' },
  { href: '#lumi-ai', label: 'Lumi AI' },
  { href: '#code-studio', label: 'Code Studio' },
] as const;

/**
 * Sticky translucent Apple Liquid Glass top bar for the public LOCUS landing page.
 */
export function LandingNav({
  isSignedIn,
  onLaunchApp,
  loading = false,
}: LandingNavProps) {
  const colorMode = useThemeStore((s) => s.colorMode);
  const setColorMode = useThemeStore((s) => s.setColorMode);
  const isLight = colorMode === 'light';

  const handleToggleTheme = (e: MouseEvent<HTMLButtonElement>) => {
    setColorMode(isLight ? 'extra-dark' : 'light', e.nativeEvent);
  };

  return (
    <header className="sticky top-0 z-40 px-3 pt-3 sm:px-6">
      <LiquidGlassSurface
        className="mx-auto flex max-w-6xl items-center justify-between gap-3 rounded-locus-lg px-3.5 py-2.5 sm:px-5"
        data-testid="landing-nav"
      >
        <a
          href="#top"
          className="flex items-center gap-2.5 rounded-locus-xs outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]"
        >
          <LocusBrandMark size={30} />
          <span className="font-display text-sm font-semibold tracking-tight text-[#1C1917] dark:text-white">
            LOCUS
          </span>
        </a>

        <nav
          aria-label="Landing sections"
          className="hidden items-center gap-1 md:flex"
        >
          {NAV_LINKS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="rounded-locus-xs px-3 py-1.5 text-xs font-medium text-[#57534E] transition hover:bg-[rgba(28,25,23,0.05)] hover:text-[#1C1917] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)] dark:text-slate-300 dark:hover:bg-white/[0.07] dark:hover:text-white"
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleTheme}
            data-testid="landing-theme-toggle"
            aria-label={isLight ? 'Switch to OLED Dark mode' : 'Switch to Warm-Alabaster Light mode'}
            title={isLight ? 'Switch to OLED Dark (#000000)' : 'Switch to Warm-Alabaster Light (#F7F5EE)'}
            className="inline-flex h-10 w-10 md:h-9 md:w-9 items-center justify-center rounded-locus-sm border border-[rgba(28,25,23,0.09)] bg-[rgba(28,25,23,0.05)] text-[#57534E] transition hover:bg-[rgba(28,25,23,0.08)] hover:text-[#1C1917] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)] dark:border-white/[0.09] dark:bg-white/[0.06] dark:text-slate-200 dark:hover:bg-white/[0.11]"
          >
            {isLight ? (
              <Moon className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Sun className="h-4 w-4" aria-hidden="true" />
            )}
          </button>

          {!isSignedIn ? (
            <Link
              to="/auth"
              data-testid="landing-nav-signin"
              className="hidden sm:inline-flex h-9 items-center gap-1 rounded-locus-sm px-3 text-xs font-medium text-[#57534E] transition hover:bg-[rgba(28,25,23,0.05)] hover:text-[#1C1917] outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)] dark:text-slate-300 dark:hover:bg-white/[0.07] dark:hover:text-white"
            >
              <span>Sign in</span>
              <ArrowUpRight className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
            </Link>
          ) : (
            <Link
              to="/"
              data-testid="landing-nav-signin"
              className="sr-only"
            >
              Open App
            </Link>
          )}

          <AppleButton
            variant="primary"
            size="sm"
            loading={loading}
            onClick={onLaunchApp}
            data-testid="landing-nav-open-app"
          >
            Open App
          </AppleButton>
        </div>
      </LiquidGlassSurface>
    </header>
  );
}
