import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useNavigate } from '@tanstack/react-router';
import {
  Camera,
  Check,
  Flame,
  LogOut,
  Pencil,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';
import {
  ConfirmDeleteDialog,
  useDeleteConfirmation,
} from '@/components/ui/ConfirmDeleteDialog';
import { computeGlobalStreak } from '@/lib/commandUtils';
import { formatSmartDuration } from '@/lib/durationFormat';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/useAuthStore';
import { useCommandStore } from '@/stores/useCommandStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useUniverseStore } from '@/stores/useUniverseStore';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'S';
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Resizes and compresses any uploaded photo client-side to a crisp 256×256 WebP data URL.
 */
async function resizeAvatarToWebpDataUrl(file: File): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image.'));
      el.src = objectUrl;
    });

    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable.');

    const minSide = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const sx = ((img.naturalWidth || img.width) - minSide) / 2;
    const sy = ((img.naturalHeight || img.height) - minSide) / 2;
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

    const webp = canvas.toDataURL('image/webp', 0.84);
    if (webp.startsWith('data:image/webp')) {
      return webp;
    }
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function ProfileHeroCard() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const profile = useAuthStore((s) => s.profile);
  const isAnonymous = useAuthStore((s) => s.isAnonymous);
  const isLoading = useAuthStore((s) => s.isLoading);
  const upgradeGuestWithGoogle = useAuthStore((s) => s.upgradeGuestWithGoogle);
  const signOut = useAuthStore((s) => s.signOut);

  const focusSessions = useCommandStore((s) => s.focusSessions);
  const activeUniverse = useUniverseStore((s) => s.activeUniverse);

  const avatarUrl = useThemeStore((s) => s.avatarUrl);
  const displayNameOverride = useThemeStore((s) => s.displayNameOverride);
  const studyBio = useThemeStore((s) => s.studyBio);
  const setAvatarUrl = useThemeStore((s) => s.setAvatarUrl);
  const setDisplayNameOverride = useThemeStore((s) => s.setDisplayNameOverride);
  const setStudyBio = useThemeStore((s) => s.setStudyBio);

  const resolvedAvatar = avatarUrl ?? profile?.avatar_url ?? null;
  const resolvedName =
    displayNameOverride ||
    profile?.display_name ||
    user?.displayName ||
    (isAnonymous ? 'Guest Scholar' : 'Scholar');
  const resolvedBio = studyBio || profile?.study_bio || '';

  const [editing, setEditing] = useState(false);
  const [nameDraft, setNameDraft] = useState(resolvedName);
  const [bioDraft, setBioDraft] = useState(resolvedBio);
  const [avatarStatus, setAvatarStatus] = useState<string | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const { requestDelete, dialogProps } = useDeleteConfirmation();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setAvatarFailed(false);
  }, [resolvedAvatar]);

  const stats = useMemo(() => {
    const streak = computeGlobalStreak(focusSessions);
    const totalMins = focusSessions.reduce(
      (sum, s) => sum + Math.max(0, s.duration_mins),
      0,
    );
    return {
      streakDays: streak.currentStreakDays,
      totalLabel: formatSmartDuration(totalMins),
      sessionsCount: focusSessions.length,
    };
  }, [focusSessions]);

  const handleAvatarUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setAvatarStatus('Please pick a PNG, JPG, or WebP image.');
      return;
    }
    try {
      const dataUrl = await resizeAvatarToWebpDataUrl(file);
      setAvatarUrl(dataUrl);
      setAvatarStatus('Profile photo updated.');
    } catch {
      setAvatarStatus('Could not process that image.');
    }
  };

  const handleSaveIdentity = () => {
    setDisplayNameOverride(nameDraft.trim() || resolvedName);
    setStudyBio(bioDraft.trim());
    setEditing(false);
  };

  const handleSignOut = async () => {
    await signOut();
    await navigate({ to: '/', replace: true });
  };

  return (
    <GlassCard
      padding="lg"
      data-testid="settings-profile-hero"
      className="relative overflow-hidden"
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        {/* Left: Avatar + Name + Study Bio */}
        <div className="flex min-w-0 items-center gap-4">
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Change profile photo"
              title="Upload profile photo"
              className="group relative flex h-18 w-18 items-center justify-center overflow-hidden rounded-full border-2 border-[var(--accent-border)] bg-[var(--accent-soft)] text-xl font-semibold text-[var(--accent-primary)] shadow-md transition hover:scale-[1.03] focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)] sm:h-20 sm:w-20"
            >
              {resolvedAvatar && !avatarFailed ? (
                <img
                  src={resolvedAvatar}
                  alt={resolvedName}
                  onError={() => setAvatarFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>{getInitials(resolvedName)}</span>
              )}
              <span className="absolute inset-0 flex items-center justify-center bg-black/45 opacity-100 sm:opacity-0 transition-opacity sm:group-hover:opacity-100 group-focus-visible:opacity-100">
                <Camera className="h-5 w-5 text-white" aria-hidden="true" />
              </span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) => void handleAvatarUpload(e)}
              className="sr-only"
              data-testid="settings-avatar-input"
            />

            {avatarUrl ? (
              <button
                type="button"
                aria-label="Remove custom photo"
                title="Remove custom photo"
                onClick={() =>
                  requestDelete({
                    title: 'Remove custom photo?',
                    description: 'Remove your custom profile photo and revert to your default avatar?',
                    confirmLabel: 'Remove Photo',
                    onConfirm: () => {
                      setAvatarUrl(null);
                      setAvatarStatus('Reverted to default avatar.');
                    },
                  })
                }
                className="absolute -right-1 -bottom-1 inline-flex h-6 w-6 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)] shadow hover:text-rose-400"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div className="min-w-0 flex-1">
            {editing ? (
              <div className="space-y-2">
                <input
                  type="text"
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  maxLength={48}
                  placeholder="Display name"
                  aria-label="Display name"
                  className="w-full max-w-xs rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--bg-canvas)] px-2.5 py-1 text-sm font-semibold text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
                <input
                  type="text"
                  value={bioDraft}
                  onChange={(e) => setBioDraft(e.target.value)}
                  maxLength={120}
                  placeholder="Study goal or target exam (e.g. JEE 2027 · Physics & Math)"
                  aria-label="Study goal or bio"
                  className="w-full max-w-md rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSaveIdentity}
                    className="locus-accent-btn inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Save</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Cancel</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display truncate text-2xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-3xl">
                    {resolvedName}
                  </h1>
                  <button
                    type="button"
                    onClick={() => {
                      setNameDraft(resolvedName);
                      setBioDraft(resolvedBio);
                      setEditing(true);
                    }}
                    aria-label="Edit display name and study goal"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-muted)] transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>

                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  {resolvedBio ||
                    'Add a study target or motto to keep your workspace focused.'}
                </p>

                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
                      isAnonymous
                        ? 'border-amber-500/30 bg-amber-500/10 text-amber-400'
                        : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400',
                    )}
                  >
                    <span
                      className={cn(
                        'h-1.5 w-1.5 rounded-full',
                        isAnonymous ? 'bg-amber-400' : 'bg-emerald-400',
                      )}
                    />
                    <span>
                      {isAnonymous
                        ? 'Guest Account'
                        : user?.email
                          ? `Google Connected · ${user.email}`
                          : 'Cloud Sync Active'}
                    </span>
                  </span>

                  {avatarStatus ? (
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {avatarStatus}
                    </span>
                  ) : null}
                </div>
              </>
            )}
          </div>
        </div>

        {/* Right: Account Actions */}
        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          {isAnonymous ? (
            <button
              type="button"
              onClick={() => void upgradeGuestWithGoogle()}
              disabled={isLoading}
              className="locus-accent-btn inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold whitespace-nowrap transition hover:brightness-110 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Link Google Account</span>
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => void handleSignOut()}
            disabled={isLoading}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3.5 text-xs font-medium text-[var(--text-secondary)] whitespace-nowrap transition hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:opacity-50"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Live Activity Summary Strip */}
      <div className="mt-5 grid grid-cols-3 gap-2.5 border-t border-[var(--border-subtle)] pt-4">
        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/75 px-3 py-2.5">
          <p className="text-[10.5px] font-medium text-[var(--text-muted)]">
            Current Streak
          </p>
          <p className="mt-0.5 flex items-center gap-1.5 font-mono text-base font-semibold tabular-nums text-[var(--text-primary)]">
            <Flame className="h-4 w-4 text-amber-400" aria-hidden="true" />
            <span>{stats.streakDays}d</span>
          </p>
        </div>

        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/75 px-3 py-2.5">
          <p className="text-[10.5px] font-medium text-[var(--text-muted)]">
            Total Focus
          </p>
          <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-[var(--text-primary)]">
            {stats.totalLabel}
          </p>
        </div>

        <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/75 px-3 py-2.5">
          <p className="text-[10.5px] font-medium text-[var(--text-muted)]">
            Active Universe
          </p>
          <p className="mt-0.5 text-base font-semibold text-[var(--accent-primary)]">
            {activeUniverse === 'batchify' ? 'Batchify' : 'StudyVibe'}
          </p>
        </div>
      </div>
      <ConfirmDeleteDialog {...dialogProps} />
    </GlassCard>
  );
}
