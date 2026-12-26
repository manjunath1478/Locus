import { Link } from '@tanstack/react-router';
import { ArrowRight } from 'lucide-react';
import { AppleButton, AppleCard } from '@/components/ui/apple';
import { LocusBrandMark } from '@/components/ui/LocusBrandMark';

export interface LandingFooterProps {
  isSignedIn: boolean;
  loading?: boolean;
  onLaunchApp: () => void;
}

/**
 * Minimal Apple-style closing CTA banner and quiet product footer.
 */
export function LandingFooter({
  isSignedIn,
  loading = false,
  onLaunchApp,
}: LandingFooterProps) {
  return (
    <footer className="mx-auto max-w-6xl px-4 pt-6 pb-14 sm:px-6 sm:pb-20">
      <AppleCard
        surface="solid"
        padding="lg"
        className="flex flex-col items-start justify-between gap-6 rounded-locus-lg sm:flex-row sm:items-center sm:px-8 sm:py-8"
      >
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-[#1C1917] dark:text-white sm:text-3xl">
            Built for students who ship and top exams.
          </h2>
          <p className="mt-1.5 text-sm text-[#57534E] dark:text-slate-300">
            Zero paywalls. Offline-first persistence. Ready in one click.
          </p>
        </div>

        <AppleButton
          variant="primary"
          size="lg"
          loading={loading}
          onClick={onLaunchApp}
          rightIcon={<ArrowRight className="h-4 w-4" aria-hidden="true" />}
        >
          {isSignedIn ? 'Open Workspace' : 'Launch LOCUS'}
        </AppleButton>
      </AppleCard>

      <div className="mt-8 flex flex-col items-center justify-between gap-4 border-t border-[rgba(28,25,23,0.09)] pt-6 text-xs text-[#78716C] dark:border-white/[0.08] dark:text-slate-400 sm:flex-row">
        <div className="flex items-center gap-2">
          <LocusBrandMark size={20} />
          <span className="font-medium text-[#57534E] dark:text-slate-300">
            LOCUS Learning Operating System
          </span>
        </div>

        <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-4">
          <a href="#features" className="hover:text-[#1C1917] dark:hover:text-white">
            Features
          </a>
          <a href="#lumi-ai" className="hover:text-[#1C1917] dark:hover:text-white">
            Lumi AI
          </a>
          <a href="#code-studio" className="hover:text-[#1C1917] dark:hover:text-white">
            Code Studio
          </a>
          <Link
            to={isSignedIn ? '/' : '/auth'}
            className="hover:text-[#1C1917] dark:hover:text-white"
          >
            {isSignedIn ? 'Dashboard' : 'Sign in'}
          </Link>
        </nav>
      </div>
    </footer>
  );
}
