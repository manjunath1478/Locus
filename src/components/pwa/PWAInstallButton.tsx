import { useState } from 'react';
import { CheckCircle2, Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '@/hooks/usePWAInstall';
import { cn } from '@/lib/utils';

export interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
  className?: string;
}

export function PWAInstallButton({
  variant = 'compact',
  className,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  // Compact header variant suppresses itself when already running standalone
  if (variant === 'compact') {
    if (isInstalled) {
      return null;
    }

    if (!isInstallable && !isIOS) {
      return null;
    }

    return (
      <>
        <button
          type="button"
          data-testid="pwa-install-btn"
          onClick={() => {
            if (isInstallable) {
              void install();
            } else {
              setShowGuide(true);
            }
          }}
          aria-label="Install LOCUS app"
          className={cn(
            'hidden min-h-[38px] items-center gap-1.5 rounded-locus-sm border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] whitespace-nowrap transition hover:brightness-110 focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] md:inline-flex',
            className,
          )}
        >
          <Download className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" aria-hidden="true" />
          <span>Install App</span>
        </button>

        {showGuide ? (
          <InstallGuideDialog isIOS={isIOS} onClose={() => setShowGuide(false)} />
        ) : null}
      </>
    );
  }

  // Settings card variant shows install action, standalone confirmation, or browser instructions
  if (isInstalled) {
    return (
      <div
        className={cn(
          'inline-flex items-center gap-2 text-xs font-medium text-emerald-700 [[data-mode=extra-dark]_&]:text-emerald-400',
          className,
        )}
      >
        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>Installed as a standalone app</span>
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        data-testid="pwa-install-settings-btn"
        onClick={() => {
          if (isInstallable) {
            void install();
          } else {
            setShowGuide(true);
          }
        }}
        className={cn(
          'locus-accent-btn inline-flex min-h-[38px] items-center gap-2 rounded-locus-sm px-4 text-xs font-semibold whitespace-nowrap',
          className,
        )}
      >
        <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>
          {isInstallable
            ? 'Install LOCUS App'
            : isIOS
              ? 'Install on iOS Safari'
              : 'Install App Guide'}
        </span>
      </button>

      {showGuide ? (
        <InstallGuideDialog isIOS={isIOS} onClose={() => setShowGuide(false)} />
      ) : null}
    </>
  );
}

function InstallGuideDialog({
  isIOS,
  onClose,
}: {
  isIOS: boolean;
  onClose: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-guide-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
    >
      <div className="glass-card max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-locus-lg p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            {isIOS ? (
              <Share className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
            ) : (
              <Download className="h-4 w-4 text-[var(--accent-primary)]" aria-hidden="true" />
            )}
            <h3
              id="pwa-install-guide-title"
              className="font-display text-lg font-semibold text-[var(--text-primary)]"
            >
              {isIOS ? 'Install LOCUS on iPhone / iPad' : 'Install LOCUS App'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install instructions"
            className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {isIOS ? (
          <ol className="mt-4 list-decimal space-y-2 pl-5 text-xs leading-relaxed text-[var(--text-secondary)]">
            <li>
              Tap the <strong className="text-[var(--text-primary)]">Share</strong> button in Safari&apos;s toolbar.
            </li>
            <li>
              Scroll down and tap{' '}
              <strong className="text-[var(--text-primary)]">Add to Home Screen</strong>.
            </li>
            <li>
              Tap <strong className="text-[var(--text-primary)]">Add</strong> to launch LOCUS in standalone full-screen mode.
            </li>
          </ol>
        ) : (
          <ol className="mt-4 list-decimal space-y-2 pl-5 text-xs leading-relaxed text-[var(--text-secondary)]">
            <li>
              Open the browser menu or look for the{' '}
              <strong className="text-[var(--text-primary)]">Install LOCUS</strong> icon in the address bar.
            </li>
            <li>
              Confirm installation to pin LOCUS to your desktop dock or mobile home screen with offline caching enabled.
            </li>
          </ol>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-5 inline-flex min-h-[40px] w-full items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-xs font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)]"
        >
          Got it
        </button>
      </div>
    </div>
  );
}
