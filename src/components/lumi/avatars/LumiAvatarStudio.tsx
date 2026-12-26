import { useMemo, useState } from 'react';
import { Check, Lock, Sparkles } from 'lucide-react';
import { AppleSegmentedControl, AppleSheetModal } from '@/components/ui/apple';
import { cn } from '@/lib/utils';
import { useRetentionStore } from '@/stores/retentionStore';
import {
  LUMI_25_AVATARS,
  LUMI_6_AURAS,
  LUMI_7_ACCESSORIES,
  getLegendaryUnlockStatus,
  getLumi25Avatar,
  resolveEvolutionStage,
  useLumiPresenceStore,
  type LumiCollectionId,
  type LumiEventType,
} from '@/stores/useLumiPresenceStore';
import { LumiAvatarStage } from './LumiAvatarStage';

type StudioSection = 'avatars' | 'accessories' | 'auras';
type CollectionFilter = 'all' | LumiCollectionId;

const EXPRESSION_PLAYGROUND: ReadonlyArray<{
  id: string;
  label: string;
  event: LumiEventType;
  music?: boolean;
}> = [
  { id: 'idle', label: 'Idle', event: 'idle' },
  { id: 'music', label: 'Music Vibe', event: 'music_vibe', music: true },
  { id: 'focus', label: 'Focus', event: 'deep_focus' },
  { id: 'break', label: 'Break', event: 'focus_break' },
  { id: 'hype', label: 'Hype', event: 'crown_salute' },
  { id: 'night', label: 'Night', event: 'late_night' },
  { id: 'shield', label: 'Shield', event: 'shielded' },
];

export interface LumiAvatarStudioProps {
  open: boolean;
  onClose: () => void;
}

export function LumiAvatarStudio({ open, onClose }: LumiAvatarStudioProps) {
  const equippedAvatarId = useLumiPresenceStore((s) => s.equippedAvatarId);
  const equippedAccessoryId = useLumiPresenceStore((s) => s.equippedAccessoryId);
  const equippedAuraId = useLumiPresenceStore((s) => s.equippedAuraId);
  const moduleCrownsCount = useLumiPresenceStore((s) => s.moduleCrownsCount);
  const setEquippedAvatar = useLumiPresenceStore((s) => s.setEquippedAvatar);
  const setEquippedAccessory = useLumiPresenceStore((s) => s.setEquippedAccessory);
  const setEquippedAura = useLumiPresenceStore((s) => s.setEquippedAura);

  const streak = useRetentionStore((s) => s.currentStreak);
  const focusMinutes = useRetentionStore((s) => s.stats.focusMinutes);
  const xpTotal = useRetentionStore((s) => s.xpTotal);

  const [section, setSection] = useState<StudioSection>('avatars');
  const [collectionFilter, setCollectionFilter] = useState<CollectionFilter>('all');
  const [previewExpIdx, setPreviewExpIdx] = useState(0);

  const activeExp = EXPRESSION_PLAYGROUND[previewExpIdx] ?? EXPRESSION_PLAYGROUND[0]!;
  const equippedMeta = getLumi25Avatar(equippedAvatarId);
  const stageInfo = resolveEvolutionStage(xpTotal);

  const filteredAvatars = useMemo(
    () =>
      collectionFilter === 'all'
        ? LUMI_25_AVATARS
        : LUMI_25_AVATARS.filter((a) => a.collection === collectionFilter),
    [collectionFilter],
  );

  return (
    <AppleSheetModal
      open={open}
      onClose={onClose}
      size="xl"
      testId="lumi-avatar-studio"
      title="Lumi Avatar Studio"
      subtitle={`${stageInfo.stage} Stage · ${xpTotal} XP · 25 Procedural Companions`}
      headerAction={
        <AppleSegmentedControl<StudioSection>
          size="sm"
          fullWidth
          className="sm:w-auto"
          layoutId="lumi-studio-sections"
          ariaLabel="Studio category"
          value={section}
          onChange={setSection}
          items={[
            { id: 'avatars', label: 'Avatars (25)' },
            { id: 'accessories', label: 'Accessories (7)' },
            { id: 'auras', label: 'Auras (6)' },
          ]}
        />
      }
    >
      <div className="space-y-5">
        {/* Live Interactive Preview Stage + Expression Playground */}
        <div className="flex flex-col items-center gap-4 rounded-locus-lg border border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/75 p-5 sm:flex-row sm:justify-between">
          <div className="flex items-center gap-5">
            <div className="flex h-36 w-36 shrink-0 items-center justify-center rounded-locus-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-inner">
              <LumiAvatarStage
                size="hero"
                interactive={false}
                eventOverride={activeExp.event}
                musicPlayingOverride={Boolean(activeExp.music)}
              />
            </div>
            <div>
              <span className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--accent-primary)]">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                {equippedMeta.collectionLabel}
              </span>
              <h3 className="mt-1.5 font-display text-xl font-semibold text-[var(--text-primary)]">
                {equippedMeta.name}
              </h3>
              <p className="mt-0.5 max-w-sm text-xs text-[var(--text-secondary)]">
                {equippedMeta.description}
              </p>
              <div className="mt-2.5 flex items-center gap-2 text-[11px] font-mono text-[var(--text-muted)]">
                <span>Stage: {stageInfo.stage}</span>
                <span aria-hidden="true">·</span>
                <span>{stageInfo.progressPct}% to next</span>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-1.5 sm:items-end">
            <span className="text-[11px] font-medium text-[var(--text-muted)]">
              Expression Playground
            </span>
            <div className="flex flex-wrap gap-1.5 sm:justify-end">
              {EXPRESSION_PLAYGROUND.map((exp, idx) => (
                <button
                  key={exp.id}
                  type="button"
                  data-testid={`lumi-exp-pill-${exp.id}`}
                  onClick={() => setPreviewExpIdx(idx)}
                  className={cn(
                    'rounded-full border px-2.5 py-1 text-[11px] font-medium transition',
                    previewExpIdx === idx
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                  )}
                >
                  {exp.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Section 1: 25 Avatars */}
        {section === 'avatars' && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: 'All (25)' },
                  { id: 'cosmic', label: 'Cosmic Core' },
                  { id: 'coding', label: 'Coding Squad' },
                  { id: 'scholar', label: 'Scholar' },
                  { id: 'zen', label: 'Zen Guardians' },
                  { id: 'legendary', label: 'Legendary' },
                ] as const
              ).map((col) => (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => setCollectionFilter(col.id)}
                  className={cn(
                    'rounded-full border px-3 py-1 text-xs font-medium transition',
                    collectionFilter === col.id
                      ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                      : 'border-[var(--border-subtle)] bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                  )}
                >
                  {col.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
              {filteredAvatars.map((avatar) => {
                const unlock = getLegendaryUnlockStatus(avatar, {
                  streak,
                  focusMinutes,
                  moduleCrownsCount,
                  xpTotal,
                });
                const selected = equippedAvatarId === avatar.id;

                return (
                  <button
                    key={avatar.id}
                    type="button"
                    data-testid={`lumi-avatar-card-${avatar.id}`}
                    disabled={!unlock.unlocked}
                    onClick={() => setEquippedAvatar(avatar.id)}
                    className={cn(
                      'group relative flex flex-col items-center rounded-locus-md border p-3 text-center transition',
                      selected
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] shadow-sm'
                        : unlock.unlocked
                          ? 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                          : 'cursor-not-allowed border-[var(--border-subtle)] bg-[var(--bg-pill-track)]/60 opacity-75',
                    )}
                  >
                    <div className={cn('relative flex h-16 w-16 items-center justify-center', !unlock.unlocked && 'blur-[1.5px] opacity-60')}>
                      <LumiAvatarStage
                        size="md"
                        interactive={false}
                        avatarId={avatar.id}
                        accessoryId="none"
                        auraId={equippedAuraId}
                        eventOverride={activeExp.event}
                        musicPlayingOverride={Boolean(activeExp.music)}
                      />
                    </div>

                    {!unlock.unlocked && (
                      <div className="absolute top-2.5 right-2.5 rounded-full bg-[var(--bg-surface)] p-1 text-[var(--text-muted)] shadow-sm">
                        <Lock className="h-3 w-3" aria-hidden="true" />
                      </div>
                    )}
                    {selected && (
                      <div className="absolute top-2.5 right-2.5 rounded-full bg-[var(--accent-primary)] p-0.5 text-white">
                        <Check className="h-3 w-3" aria-hidden="true" />
                      </div>
                    )}

                    <span className="mt-2 truncate w-full text-xs font-semibold text-[var(--text-primary)]">
                      {avatar.name}
                    </span>

                    {!unlock.unlocked && avatar.legendaryRequirement ? (
                      <div className="mt-1.5 w-full space-y-1">
                        <p className="text-[10px] font-medium text-[var(--text-muted)]">
                          {avatar.legendaryRequirement.label} ({unlock.current}/{unlock.target})
                        </p>
                        <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--border-subtle)]">
                          <div
                            className="h-full rounded-full bg-[var(--accent-primary)]"
                            style={{ width: `${unlock.progressPct}%` }}
                          />
                        </div>
                      </div>
                    ) : (
                      <span className="mt-0.5 truncate w-full text-[10px] text-[var(--text-muted)]">
                        {avatar.collectionLabel}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Section 2: 7 Accessories */}
        {section === 'accessories' && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {LUMI_7_ACCESSORIES.map((acc) => {
              const selected = equippedAccessoryId === acc.id;
              return (
                <button
                  key={acc.id}
                  type="button"
                  data-testid={`lumi-accessory-card-${acc.id}`}
                  onClick={() => setEquippedAccessory(acc.id)}
                  className={cn(
                    'flex flex-col items-center rounded-locus-md border p-4 text-center transition',
                    selected
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]',
                  )}
                >
                  <LumiAvatarStage
                    size="md"
                    interactive={false}
                    avatarId={equippedAvatarId}
                    accessoryId={acc.id}
                    auraId={equippedAuraId}
                  />
                  <span className="mt-2 text-xs font-semibold text-[var(--text-primary)]">
                    {acc.label}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* Section 3: 6 Aura Frames */}
        {section === 'auras' && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {LUMI_6_AURAS.map((aura) => {
              const selected = equippedAuraId === aura.id;
              return (
                <button
                  key={aura.id}
                  type="button"
                  data-testid={`lumi-aura-card-${aura.id}`}
                  onClick={() => setEquippedAura(aura.id)}
                  className={cn(
                    'flex flex-col items-center rounded-locus-md border p-4 text-center transition',
                    selected
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]',
                  )}
                >
                  <LumiAvatarStage
                    size="md"
                    interactive={false}
                    avatarId={equippedAvatarId}
                    accessoryId={equippedAccessoryId}
                    auraId={aura.id}
                  />
                  <span className="mt-2 text-xs font-semibold text-[var(--text-primary)]">
                    {aura.label}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </AppleSheetModal>
  );
}
