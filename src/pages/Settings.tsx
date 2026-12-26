import {WorkspaceBackup} from '@/components/settings/WorkspaceBackup'
import {
  ConfirmDeleteDialog,
  useDeleteConfirmation,
} from '@/components/ui/ConfirmDeleteDialog';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import { motion } from 'motion/react';
import { Link } from '@tanstack/react-router';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Bell,
  BellOff,
  Check,
  Compass,
  Database,
  Download,
  ExternalLink,
  HardDrive,
  Image as ImageIcon,
  LayoutGrid,
  Monitor,
  Moon,
  Palette,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  UserCircle2,
  Wand2,
  X,
} from 'lucide-react';
import { UniverseTransitionMiniPreview } from '@/components/layout/UniverseTransitionOverlay';
import { CLOCK_FACE_CATALOG } from '@/components/desk-display/deskDisplayUtils';
import { ONBOARDING_REPLAY_EVENT } from '@/components/onboarding/onboardingUtils';
import { AppearanceSlidersPanel } from '@/components/settings/AppearanceSlidersPanel';
import { FontLibraryPanel } from '@/components/settings/FontLibraryPanel';
import { ProfileHeroCard } from '@/components/settings/ProfileHeroCard';
import {
  AiProvidersSettingsPanel,
  CountdownsManagerCard,
  NotificationsSettingsPanel,
} from '@/components/settings/SettingsExtraTabs';
import { FlowButton } from '@/components/ui/FlowButton';
import { GlassCard } from '@/components/ui/GlassCard';
import { LocusBrandMark } from '@/components/ui/LocusBrandMark';
import { LocusIcon } from '@/components/ui/LocusIcon';
import { AppleSegmentedControl, AppleSwitch } from '@/components/ui/apple';
import { PWAInstallButton } from '@/components/pwa/PWAInstallButton';
import { compressImageBlobToWebp } from '@/features/video-screenshots/captureEngine';
import {
  clearAiAndMediaCache,
  clearOfflineCache,
  getAiUsageSummary,
  getCacheStats,
  readAiUsageSnapshotSync,
  type AiUsageSummary,
  type OfflineCacheStats,
} from '@/lib/dexie';
import { exportAllStudyDataZip } from '@/lib/backup';
import { computeStorageQuota, formatBytesCompact } from '@/lib/phase7Utils';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { formatSmartDuration } from '@/lib/durationFormat';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/useAuthStore';
import { useDeskDisplayStore } from '@/stores/useDeskDisplayStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { PLAYBACK_SPEEDS, usePlayerStore } from '@/stores/usePlayerStore';
import { usePomodoroStore } from '@/stores/usePomodoroStore';
import { LocalAiSettings } from '@/components/settings/LocalAiSettings';
import { VideoPlayerSettingsCard } from '@/components/settings/VideoPlayerSettingsCard';
import { mixes,type Mix } from '@/lib/quoteContext';
import { useQuoteStore } from '@/stores/useQuoteStore';
import { playGentleScheduleChime } from '@/stores/useScheduleStore';
import { useThemeStore } from '@/stores/useThemeStore';
import { useUniverseStore } from '@/stores/useUniverseStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { UNIVERSE_ANIMATION_OPTIONS } from '@/features/universe/universeUtils';
import {
  exportCustomThemeZip,
  slugifyThemeFilename,
  triggerBlobDownload,
} from '@/theme/customThemeEngine';
import {
  ALL_THEME_PACKS,
  COLOR_MODES,
  STUDY_THEME_PACKS,
  THEME_PACKS,
  type LocusIconName,
} from '@/theme/iconRegistry';
import { getRitualCopy } from '@/theme/ritualCopy';
import type {
  MotionMode,
  ThemeId,
} from '@/types/database';

type SettingsSectionId =
  | 'appearance'
  | 'desk-display'
  | 'navigation'
  | 'study-sync'
  | 'data-account';

const SETTINGS_CATEGORIES: ReadonlyArray<{
  id: SettingsSectionId;
  label: string;
  hint: string;
  icon: typeof Palette;
}> = [
  {
    id: 'appearance',
    label: 'Appearance & Themes',
    hint: 'Study themes, liquidity & type',
    icon: Palette,
  },
  {
    id: 'desk-display',
    label: 'StandBy Mode',
    hint: 'Clocks, Photo Frame & Complications',
    icon: Monitor,
  },
  {
    id: 'navigation',
    label: 'Navigation & Layout',
    hint: 'Icons, motion & transitions',
    icon: LayoutGrid,
  },
  {
    id: 'study-sync',
    label: 'Study & Sync',
    hint: 'Local AI, goals & workspaces',
    icon: Sliders,
  },
  {
    id: 'data-account',
    label: 'Data & Account',
    hint: 'Profile, storage & AI providers',
    icon: UserCircle2,
  },
];

const CALM_STUDY_ACCENTS: ReadonlyArray<{
  id: string;
  label: string;
  hex: string;
}> = [
  { id: 'indigo', label: 'Studio Indigo', hex: '#5B6AD0' },
  { id: 'terracotta', label: 'Kyoto Clay', hex: '#C46D4E' },
  { id: 'sage', label: 'Matcha Sage', hex: '#4F8A6E' },
  { id: 'sapphire', label: 'Nordic Blue', hex: '#4B7BEC' },
  { id: 'brass', label: 'Library Brass', hex: '#C69749' },
  { id: 'plum', label: 'Muted Plum', hex: '#8A63A8' },
  { id: 'slate-teal', label: 'Harbor Teal', hex: '#4B8B94' },
];

const STUDY_THEME_PREVIEWS: Record<
  string,
  { lightCanvas: string; lightCard: string; darkCard: string }
> = {
  'studio-matte': {
    lightCanvas: '#F5F5F7',
    lightCard: '#FFFFFF',
    darkCard: '#0B0C10',
  },
  'warm-paper': {
    lightCanvas: '#F5F5F7',
    lightCard: '#FFFFFF',
    darkCard: '#0B0C10',
  },
  'botanical-sage': {
    lightCanvas: '#F5F5F7',
    lightCard: '#FFFFFF',
    darkCard: '#0B0C10',
  },
  'nordic-code': {
    lightCanvas: '#F5F5F7',
    lightCard: '#FFFFFF',
    darkCard: '#0B0C10',
  },
  'midnight-library': {
    lightCanvas: '#F5F5F7',
    lightCard: '#FFFFFF',
    darkCard: '#0B0C10',
  },
};

const STANDBY_CLOCK_FACES = CLOCK_FACE_CATALOG;

const PREVIEW_ICONS: Array<{ name: LocusIconName; label: string }> = [
  { name: 'dashboard', label: 'Home' },
  { name: 'batches', label: 'Batches' },
  { name: 'library', label: 'Library' },
  { name: 'revision', label: 'Revision' },
  { name: 'focus', label: 'Focus' },
  { name: 'tasks', label: 'Tasks' },
  { name: 'music', label: 'Music' },
  { name: 'analytics', label: 'Analytics' },
  { name: 'ai', label: 'AI Studio' },
  { name: 'tools', label: 'Tools' },
  { name: 'settings', label: 'Settings' },
  { name: 'workspace', label: 'Workspace' },
];

const MOTION_OPTIONS: Array<{ id: MotionMode; label: string; hint: string }> = [
  { id: 'full', label: 'Full Cinema', hint: 'Iris wipes, ambient canvas & springs' },
  { id: 'subtle', label: 'Subtle', hint: 'Faster transitions, fewer particles' },
  { id: 'minimal', label: 'Minimal', hint: 'Instant cuts, zero ambient canvas' },
];

const WORKSPACE_BADGE_SWATCHES = [
  '#5B6AD0',
  '#4F8A6E',
  '#C46D4E',
  '#4B7BEC',
  '#C69749',
  '#8A63A8',
] as const;

const MAX_WALLPAPER_BYTES = 50 * 1024 * 1024;

interface ToggleSwitchProps {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
  testId?: string;
}

function ToggleSwitch({
  label,
  description,
  checked,
  onChange,
  ariaLabel,
  testId,
}: ToggleSwitchProps) {
  return (
    <div className="border-b border-[var(--border-subtle)] pb-4 last:border-b-0 last:pb-0">
      <AppleSwitch
        checked={checked}
        onChange={onChange}
        ariaLabel={ariaLabel}
        label={label}
        description={description}
        testId={testId}
      />
    </div>
  );
}

export function SettingsPage() {
  const user = useAuthStore((s) => s.user);
  const isDemoMode = useAuthStore((s) => s.isDemoMode);

  // Theme Studio state
  const colorMode = useThemeStore((s) => s.colorMode);
  const themeId = useThemeStore((s) => s.themeId);
  const themeOverride = useThemeStore((s) => s.themeOverride);
  const activeCustomThemeId = useThemeStore((s) => s.activeCustomThemeId);
  const customThemes = useThemeStore((s) => s.customThemes);
  const customThemesLoaded = useThemeStore((s) => s.customThemesLoaded);
  const primaryHex = useThemeStore((s) => s.primaryHex);
  const secondaryHex = useThemeStore((s) => s.secondaryHex);
  const customAccentOverride = useThemeStore((s) => s.customAccentOverride);
  const ritualCopyOn = useThemeStore((s) => s.ritualCopyOn);
  const pomodoroAlertsEnabled = useThemeStore((s) => s.pomodoroAlertsEnabled);
  const use3dIcons = useThemeStore((s) => s.use3dIcons);
  const dailyGoalMins = useThemeStore((s) => s.dailyGoalMins);
  const motionMode = useThemeStore((s) => s.motionMode);
  const wallpaperUrl = useThemeStore((s) => s.wallpaperUrl);
  const wallpaperBlur = useThemeStore((s) => s.wallpaperBlur);
  const wallpaperDim = useThemeStore((s) => s.wallpaperDim);

  const setColorMode = useThemeStore((s) => s.setColorMode);
  const switchThemeWithIris = useThemeStore((s) => s.switchThemeWithIris);
  const loadCustomThemes = useThemeStore((s) => s.loadCustomThemes);
  const activateCustomTheme = useThemeStore((s) => s.activateCustomTheme);
  const deleteCustomThemeById = useThemeStore((s) => s.deleteCustomThemeById);
  const setStudyAccentHex = useThemeStore((s) => s.setStudyAccentHex);
  const clearStudyAccentOverride = useThemeStore(
    (s) => s.clearStudyAccentOverride,
  );
  const setRitualCopyOn = useThemeStore((s) => s.setRitualCopyOn);
  const setPomodoroAlertsEnabled = useThemeStore(
    (s) => s.setPomodoroAlertsEnabled,
  );
  const setUse3dIcons = useThemeStore((s) => s.setUse3dIcons);
  const setDailyGoalMins = useThemeStore((s) => s.setDailyGoalMins);
  const setMotionMode = useThemeStore((s) => s.setMotionMode);
  const setWallpaper = useThemeStore((s) => s.setWallpaper);
  const transitionOverrideBlobs = useThemeStore(
    (s) => s.transitionOverrideBlobs,
  );
  const setThemeTransitionImage = useThemeStore(
    (s) => s.setThemeTransitionImage,
  );
  const resetThemeTransitionImage = useThemeStore(
    (s) => s.resetThemeTransitionImage,
  );

  // Desk Display store
  const flipStyle = useDeskDisplayStore((s) => s.flipStyle);
  const standbyColorMode = useDeskDisplayStore((s) => s.standbyColorMode);
  const oledNightMode = useDeskDisplayStore((s) => s.oledNightMode);
  const nightBrightnessPct = useDeskDisplayStore((s) => s.nightBrightnessPct);
  const showMusicTicker = useDeskDisplayStore((s) => s.showMusicTicker);
  const use24HourClock = useDeskDisplayStore((s) => s.use24HourClock);
  const setFlipStyle = useDeskDisplayStore((s) => s.setFlipStyle);
  const setStandbyColorMode = useDeskDisplayStore((s) => s.setStandbyColorMode);
  const setOledNightMode = useDeskDisplayStore((s) => s.setOledNightMode);
  const setNightTint = useDeskDisplayStore((s) => s.setNightTint);
  const setNightBrightnessPct = useDeskDisplayStore(
    (s) => s.setNightBrightnessPct,
  );
  const setShowMusicTicker = useDeskDisplayStore((s) => s.setShowMusicTicker);
  const setUse24HourClock = useDeskDisplayStore((s) => s.setUse24HourClock);

  // Player & Pomodoro
  const playbackRate = usePlayerStore((s) => s.playbackRate);
  const setPlaybackRate = usePlayerStore((s) => s.setPlaybackRate);
  const autoPauseVideo = usePomodoroStore((s) => s.autoPauseVideo);
  const setAutoPauseVideo = usePomodoroStore((s) => s.setAutoPauseVideo);
  const universeAnimationMode = useUniverseStore((s) => s.animationMode);
  const setUniverseAnimationMode = useUniverseStore((s) => s.setAnimationMode);
  const previewTransition = useUniverseStore((s) => s.previewTransition);
  const mix = useQuoteStore((s) => s.sourceMix);
  const quotesEnabled = useQuoteStore((s) => s.enabled);
  const setQuotesEnabled = useQuoteStore((s) => s.setEnabled);
  const resetSeenQuotes = useQuoteStore((s) => s.resetSeenQuotes);
  const seenQuotesCount = useQuoteStore((s) => s.seenCount);
  const [quoteResetStatus, setQuoteResetStatus] = useState<string | null>(null);

  // Workspaces & Storage
  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const workspaceOrder = useWorkspaceStore((s) => s.workspaceOrder);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const createWorkspace = useWorkspaceStore((s) => s.createWorkspace);
  const updateWorkspace = useWorkspaceStore((s) => s.updateWorkspace);
  const reorderWorkspaces = useWorkspaceStore((s) => s.reorderWorkspaces);
  const archiveWorkspace = useWorkspaceStore((s) => s.archiveWorkspace);
  const materialsById = useLibraryStore((s) => s.materialsById);

  const [activeCategory, setActiveCategory] =
useState<SettingsSectionId>(location.hash==='#local-ai'?'study-sync':'appearance');
  const [themeCatalogTab, setThemeCatalogTab] = useState<
    'study' | 'cinematic'
  >(() =>
    STUDY_THEME_PACKS.some((p) => p.id === (themeOverride ?? themeId))
      ? 'study'
      : 'cinematic',
  );

  const [wallpaperStatus, setWallpaperStatus] = useState<string | null>(null);
  const [isUploadingWallpaper, setIsUploadingWallpaper] = useState(false);
  const [transitionImgStatus, setTransitionImgStatus] = useState<string | null>(
    null,
  );
  const [isSavingTransitionImg, setIsSavingTransitionImg] = useState(false);

  const [creatingWorkspace, setCreatingWorkspace] = useState(false);
  const [newWsName, setNewWsName] = useState('');
  const [newWsColor, setNewWsColor] = useState<string>(
    WORKSPACE_BADGE_SWATCHES[0],
  );
  const [newWsTheme, setNewWsTheme] = useState<string>('');
  const [wsError, setWsError] = useState<string | null>(null);
  const [editingWsId, setEditingWsId] = useState<string | null>(null);
  const [editingWsName, setEditingWsName] = useState('');

  const [cacheStats, setCacheStats] = useState<OfflineCacheStats>({
    count: 0,
    totalBytes: 0,
    oldestCachedAt: null,
    newestCachedAt: null,
  });
  const [cacheStatus, setCacheStatus] = useState<string | null>(null);
  const [isClearingCache, setIsClearingCache] = useState(false);
  const [isExportingZip, setIsExportingZip] = useState(false);
  const [aiUsage, setAiUsage] = useState<AiUsageSummary>(() =>
    readAiUsageSnapshotSync(),
  );
  const { requestDelete, dialogProps } = useDeleteConfirmation();

  const refreshCacheStats = useCallback(async () => {
    try {
      const [stats, usage] = await Promise.all([
        getCacheStats(),
        getAiUsageSummary(),
      ]);
      setCacheStats(stats);
      setAiUsage(usage);
    } catch {
      setCacheStats({
        count: 0,
        totalBytes: 0,
        oldestCachedAt: null,
        newestCachedAt: null,
      });
    }
  }, []);

  useEffect(() => {
    void refreshCacheStats();
  }, [refreshCacheStats]);

  useEffect(() => {
    if (!customThemesLoaded) {
      void loadCustomThemes();
    }
  }, [customThemesLoaded, loadCustomThemes]);

  const effectiveTheme = themeOverride ?? themeId;
  const activeCustomTheme = useMemo(
    () =>
      activeCustomThemeId
        ? customThemes.find((t) => t.id === activeCustomThemeId) ?? null
        : null,
    [activeCustomThemeId, customThemes],
  );
  const transitionThemeKey = activeCustomThemeId ?? effectiveTheme;
  const activeTransitionBlob =
    transitionOverrideBlobs[transitionThemeKey] ??
    activeCustomTheme?.transitionImageBlob ??
    null;
  const hasTransitionOverride = Boolean(
    transitionOverrideBlobs[transitionThemeKey],
  );
  const ritual = getRitualCopy(effectiveTheme, ritualCopyOn);

  const supabaseStorageQuota = useMemo(() => {
    const materialBytes = Object.values(materialsById).reduce(
      (sum, mat) => sum + Math.max(0, Number(mat.file_size_bytes) || 0),
      0,
    );
    return computeStorageQuota(materialBytes);
  }, [materialsById]);

  const handleWallpaperUpload = async (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setWallpaperStatus('Please choose an image file (JPG, PNG, or WebP).');
      return;
    }
    if (file.size > MAX_WALLPAPER_BYTES) {
      setWallpaperStatus('Wallpaper exceeds the 50 MB file size cap.');
      return;
    }

    setIsUploadingWallpaper(true);
    setWallpaperStatus(null);

    let resolvedUrl: string | null = null;
    let uploadedRemotely = false;

    if (
      isSupabaseConfigured &&
      user &&
      !isDemoMode &&
      !user.id.startsWith('local')
    ) {
      try {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]+/g, '-');
        const path = `${user.id}/wallpapers/${Date.now()}-${safeName}`;
        const { error: uploadError } = await supabase.storage
          .from('locus-media')
          .upload(path, file, { upsert: true });

        if (!uploadError) {
          const { data: signed } = await supabase.storage
            .from('locus-media')
            .createSignedUrl(path, 60 * 60 * 24 * 30);
          if (signed?.signedUrl) {
            resolvedUrl = signed.signedUrl;
            uploadedRemotely = true;
            void supabase
              .from('profiles')
              .update({ wallpaper_path: path })
              .eq('id', user.id);
          }
        }
      } catch {
        // Fall back cleanly to local DataURL
      }
    }

    if (!resolvedUrl) {
      resolvedUrl = await new Promise<string | null>((resolve) => {
        const reader = new FileReader();
        reader.onload = () =>
          resolve(typeof reader.result === 'string' ? reader.result : null);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(file);
      });
    }

    setIsUploadingWallpaper(false);

    if (!resolvedUrl) {
      setWallpaperStatus('Could not read the selected image file.');
      return;
    }

    setWallpaper(resolvedUrl, wallpaperBlur, wallpaperDim);
    setWallpaperStatus(
      uploadedRemotely
        ? 'Wallpaper saved to cloud and applied.'
        : 'Wallpaper applied on this device.',
    );
  };

  const handleTransitionImageUpload = async (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setTransitionImgStatus('Please choose a JPG, PNG, or WebP image.');
      return;
    }
    if (file.size > MAX_WALLPAPER_BYTES) {
      setTransitionImgStatus('Image exceeds the 50 MB file size cap.');
      return;
    }

    setIsSavingTransitionImg(true);
    setTransitionImgStatus(null);
    try {
      const compressed = await compressImageBlobToWebp(file, 1920, 0.85);
      await setThemeTransitionImage(transitionThemeKey, compressed);
      setTransitionImgStatus(
        `Transition image saved (${formatBytesCompact(compressed.size)}).`,
      );
    } catch {
      setTransitionImgStatus('Could not save transition image.');
    } finally {
      setIsSavingTransitionImg(false);
    }
  };

  const handleResetTransitionImage = async () => {
    setIsSavingTransitionImg(true);
    try {
      await resetThemeTransitionImage(transitionThemeKey);
      setTransitionImgStatus('Reset to theme default transition backdrop.');
    } finally {
      setIsSavingTransitionImg(false);
    }
  };

  const handleCreateWorkspace = async (event: FormEvent) => {
    event.preventDefault();
    if (creatingWorkspace) return;
    const trimmed = newWsName.trim();
    if (!trimmed) {
      setWsError('Enter a workspace name before creating.');
      return;
    }
    setWsError(null);
    setCreatingWorkspace(true);
    try {
      const created = await createWorkspace({
        name: trimmed,
        badgeColor: newWsColor,
        themeOverride: (newWsTheme || null) as ThemeId | null,
      });
      if (created) {
        setNewWsName('');
        setNewWsTheme('');
      }
    } catch {
      setWsError('Could not create the workspace. Try again.');
    } finally {
      setCreatingWorkspace(false);
    }
  };

  const handleStartRename = (id: string, currentName: string) => {
    setEditingWsId(id);
    setEditingWsName(currentName);
  };

  const handleCommitRename = async (id: string) => {
    const trimmed = editingWsName.trim();
    if (trimmed) {
      await updateWorkspace(id, { name: trimmed });
    }
    setEditingWsId(null);
    setEditingWsName('');
  };

  const handleClearOfflineCache = () => {
    requestDelete({
      title: 'Clear offline storage?',
      description: 'Remove all locally cached course media and offline files? Saved files can be re-downloaded later.',
      confirmLabel: 'Clear Storage',
      onConfirm: async () => {
        setIsClearingCache(true);
        setCacheStatus(null);
        try {
          await clearOfflineCache();
          await refreshCacheStats();
          setCacheStatus('Offline storage cleared (0 B stored).');
        } catch {
          setCacheStatus('Could not clear offline storage.');
        } finally {
          setIsClearingCache(false);
        }
      },
    });
  };

  const activeThemeLabel = useMemo(() => {
    if (activeCustomTheme) return activeCustomTheme.name;
    const found = ALL_THEME_PACKS.find((p) => p.id === effectiveTheme);
    return found?.label ?? effectiveTheme;
  }, [activeCustomTheme, effectiveTheme]);

  return (
    <div className="workspace-page space-y-6">
      {/* Unified Single-Row Page Header */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
            Workspace Preferences
          </p>
          <h1 className="font-display mt-0.5 text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Settings Studio
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 py-1 font-mono text-xs tabular-nums text-[var(--text-secondary)] sm:inline-flex">
            {colorMode === 'extra-dark' ? 'OLED' : 'Light'} · {activeThemeLabel}
          </span>
          <FlowButton
            variant="secondary"
            size="sm"
            data-testid="settings-lumi-studio-btn"
            onClick={() => window.dispatchEvent(new Event('locus:open-lumi-studio'))}
          >
            Lumi Studio (25)
          </FlowButton>
          <FlowButton
            variant="secondary"
            size="sm"
            data-testid="settings-spotlight-tour-btn"
            leadingIcon={<Compass className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() =>
              window.dispatchEvent(new Event('locus:open-spotlight-tour'))
            }
          >
            Spotlight Tour
          </FlowButton>
          <FlowButton
            variant="secondary"
            size="sm"
            data-testid="settings-replay-onboarding-btn"
            leadingIcon={<Compass className="h-3.5 w-3.5" aria-hidden="true" />}
            onClick={() =>
              window.dispatchEvent(new Event(ONBOARDING_REPLAY_EVENT))
            }
          >
            Replay Setup
          </FlowButton>
          <FlowButton
            variant="secondary"
            size="sm"
            data-testid="settings-test-chime-btn"
            leadingIcon={
              pomodoroAlertsEnabled ? (
                <Bell className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <BellOff className="h-3.5 w-3.5" aria-hidden="true" />
              )
            }
            onClick={() => playGentleScheduleChime()}
          >
            Test Timer Chime
          </FlowButton>
        </div>
      </header>
      <WorkspaceBackup/>

      {/* Mobile Wrapping Category Selector (zero edge clipping) */}
      <nav
        aria-label="Settings categories"
        className="flex flex-wrap gap-1.5 xl:hidden"
      >
        {SETTINGS_CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          const active = activeCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              data-testid={`settings-mobile-nav-${cat.id}`}
              aria-current={active ? 'page' : undefined}
              onClick={() => setActiveCategory(cat.id)}
              className={cn(
                'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition',
                active
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-glass)] text-[var(--text-secondary)]',
              )}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{cat.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Desktop / Tablet 2-Column macOS System Settings */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[210px_minmax(0,1fr)] md:items-start">
        <aside
          aria-label="Settings categories"
          data-testid="settings-category-nav"
          className="hidden xl:sticky xl:top-4 xl:block"
        >
          <div className="apple-grouped-surface space-y-1 rounded-locus-md p-2">
            {SETTINGS_CATEGORIES.map((cat) => {
              const Icon = cat.icon;
              const active = activeCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  data-testid={`settings-nav-${cat.id}`}
                  aria-current={active ? 'page' : undefined}
                  onClick={() => setActiveCategory(cat.id)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-locus-sm px-2.5 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]',
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-pill-track)] hover:text-[var(--text-primary)]',
                  )}
                >
                  <span
                    className={cn(
                      'flex h-7 w-7 shrink-0 items-center justify-center rounded-locus-sm transition-colors',
                      active
                        ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)]'
                        : 'bg-[var(--bg-pill-track)] text-[var(--text-muted)]',
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold">{cat.label}</p>
                    <p className="truncate text-[10.5px] text-[var(--text-muted)]">
                      {cat.hint}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Active Category Content Stage */}
        <div className="min-w-0 space-y-6">
          {/* ==============================================================
              CATEGORY 1: APPEARANCE & THEMES
             ============================================================== */}
          {activeCategory === 'appearance' ? (
            <div className="space-y-6" data-testid="settings-section-appearance">
              {/* Luminance Mode (Light + #000000 OLED) */}
              <GlassCard padding="lg">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                      Display Luminance
                    </p>
                    <h2 className="font-display mt-0.5 text-lg font-semibold text-[var(--text-primary)]">
                      Light &amp; Pure OLED Mode
                    </h2>
                  </div>
                  <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                    2 Modes
                  </span>
                </div>

                <div data-lumi-id="settings-theme-toggle" className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {COLOR_MODES.map((mode) => {
                    const isSelected = colorMode === mode.id;
                    const isDarkPreview = mode.id === 'extra-dark';
                    return (
                      <motion.button
                        key={mode.id}
                        type="button"
                        data-testid={`color-mode-${mode.id}`}
                        aria-pressed={isSelected}
                        whileHover={{ scale: 1.02, y: -2 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={(event) => setColorMode(mode.id, event)}
                        className={cn(
                          'flex flex-col items-start justify-between gap-3 rounded-locus-md border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]',
                          isSelected
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] shadow-[0_0_20px_color-mix(in_srgb,var(--accent-primary)_35%,transparent)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] hover:border-[var(--border-strong)]',
                        )}
                      >
                        <div
                          aria-hidden="true"
                          className={cn(
                            'flex h-11 w-full items-center gap-2.5 rounded-locus-sm border px-3',
                            isDarkPreview
                              ? 'border-white/10 bg-[#000000]'
                              : 'border-slate-900/10 bg-[#F5F5F7]',
                          )}
                        >
                          <div
                            className={cn(
                              'flex h-6 flex-1 items-center gap-2 rounded-locus-sm border px-2',
                              isDarkPreview
                                ? 'border-white/10 bg-[#0B0C10]'
                                : 'border-slate-900/10 bg-white',
                            )}
                          >
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: 'var(--accent-primary)' }}
                            />
                            <span
                              className={cn(
                                'h-1.5 w-14 rounded-full',
                                isDarkPreview
                                  ? 'bg-white/25'
                                  : 'bg-slate-900/20',
                              )}
                            />
                          </div>
                          <span
                            className="h-3.5 w-6 rounded-locus-xs"
                            style={{ backgroundColor: 'var(--accent-primary)' }}
                          />
                        </div>

                        <div className="w-full">
                          <div className="flex w-full items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                              {isDarkPreview ? (
                                <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                              {mode.label}
                            </span>
                            {isSelected ? (
                              <Check
                                className="h-4 w-4 shrink-0 text-[var(--accent-primary)]"
                                aria-hidden="true"
                              />
                            ) : null}
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                            {mode.description}
                          </p>
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              </GlassCard>

              {/* Unified Glass Liquidity + Corner Roundness Panel */}
              <AppearanceSlidersPanel />

              {/* Theme Studio: Study Atmospheres (Primary) + Cinematic Packs (Secondary) */}
              <GlassCard padding="lg" data-testid="theme-studio-card">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                      Theme Studio
                    </p>
                    <h2 className="font-display mt-0.5 text-lg font-semibold text-[var(--text-primary)]">
                      {themeCatalogTab === 'study'
                        ? 'Curated Study Atmospheres'
                        : 'Cinematic Packs & Custom Themes'}
                    </h2>
                  </div>

                  <AppleSegmentedControl<'study' | 'cinematic'>
                    layoutId="theme-studio-catalog-tab"
                    size="sm"
                    ariaLabel="Theme collection"
                    value={themeCatalogTab}
                    onChange={(id) => setThemeCatalogTab(id)}
                    items={[
                      {
                        id: 'study',
                        label: 'Study Atmospheres',
                        testId: 'theme-tab-study',
                      },
                      {
                        id: 'cinematic',
                        label: 'Cinematic Packs',
                        testId: 'theme-tab-cinematic',
                      },
                    ]}
                  />
                </div>

                {themeCatalogTab === 'study' ? (
                  <div className="mt-5 space-y-6">
                    {/* 5 Curated Study Atmospheres */}
                    <div
                      className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
                      data-testid="study-atmospheres-grid"
                    >
                      {STUDY_THEME_PACKS.map((pack) => {
                        const isSelected = effectiveTheme === pack.id;
                        const preview = STUDY_THEME_PREVIEWS[pack.id] ?? {
                          lightCanvas: '#F8F8FA',
                          lightCard: '#FFFFFF',
                          darkCard: '#0B0B0F',
                        };
                        return (
                          <motion.button
                            key={pack.id}
                            type="button"
                            data-testid={`study-theme-${pack.id}`}
                            aria-pressed={isSelected}
                            whileHover={{ scale: 1.02, y: -2 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={(event) =>
                              switchThemeWithIris(pack.id, event)
                            }
                            className={cn(
                              'group flex flex-col items-start gap-3 rounded-locus-md border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]',
                              isSelected
                                ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] shadow-[0_0_20px_color-mix(in_srgb,var(--accent-primary)_35%,transparent)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] hover:border-[var(--border-strong)]',
                            )}
                          >
                            {/* Dual Light/OLED miniature swatch bar */}
                            <div
                              aria-hidden="true"
                              className="grid h-10 w-full grid-cols-2 overflow-hidden rounded-locus-sm border border-[var(--border-subtle)]"
                            >
                              <div
                                className="flex items-center justify-between px-2.5"
                                style={{ backgroundColor: preview.lightCanvas }}
                              >
                                <span
                                  className="h-5 w-8 rounded-locus-xs border border-black/10"
                                  style={{ backgroundColor: preview.lightCard }}
                                />
                                <span
                                  className="h-3 w-3 rounded-full"
                                  style={{ backgroundColor: pack.swatchPrimary }}
                                />
                              </div>
                              <div
                                className="flex items-center justify-between bg-[#000000] px-2.5"
                              >
                                <span
                                  className="h-5 w-8 rounded-locus-xs border border-white/10"
                                  style={{ backgroundColor: preview.darkCard }}
                                />
                                <span
                                  className="h-3 w-3 rounded-full"
                                  style={{ backgroundColor: pack.swatchPrimary }}
                                />
                              </div>
                            </div>

                            <div className="w-full">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-semibold text-[var(--text-primary)]">
                                  {pack.label}
                                </span>
                                {isSelected ? (
                                  <Check
                                    className="h-4 w-4 shrink-0 text-[var(--accent-primary)]"
                                    aria-hidden="true"
                                  />
                                ) : null}
                              </div>
                              <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                                {pack.subtitle}
                              </p>
                            </div>
                          </motion.button>
                        );
                      })}
                    </div>

                    {/* Granular Study Personalization Controls */}
                    <div className="grid grid-cols-1 gap-6 border-t border-[var(--border-subtle)] pt-6 lg:grid-cols-2">
                      {/* Custom Accent Hue (Clamped <= 58% calm saturation) */}
                      <div className="space-y-3 lg:col-span-2">
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                              Custom Accent Hue
                            </h3>
                            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                              Automatically balanced to calm study saturation
                              (≤58%) for long reading comfort.
                            </p>
                          </div>
                          {customAccentOverride ? (
                            <button
                              type="button"
                              onClick={clearStudyAccentOverride}
                              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                            >
                              <RotateCcw className="h-3 w-3" aria-hidden="true" />
                              <span>Reset</span>
                            </button>
                          ) : null}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {CALM_STUDY_ACCENTS.map((swatch) => {
                            const active =
                              customAccentOverride &&
                              primaryHex.toUpperCase() ===
                                swatch.hex.toUpperCase();
                            return (
                              <motion.button
                                key={swatch.id}
                                type="button"
                                data-testid={`study-accent-${swatch.id}`}
                                title={swatch.label}
                                aria-label={`Accent ${swatch.label}`}
                                aria-pressed={active}
                                whileHover={{ scale: 1.1 }}
                                whileTap={{ scale: 0.9 }}
                                onClick={() => setStudyAccentHex(swatch.hex)}
                                className={cn(
                                  'inline-flex h-8 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition',
                                  active
                                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[0_0_12px_color-mix(in_srgb,var(--accent-primary)_40%,transparent)]'
                                    : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]',
                                )}
                              >
                                <span
                                  className="h-3.5 w-3.5 rounded-full"
                                  style={{ backgroundColor: swatch.hex }}
                                />
                                <span>{swatch.label.split(' ')[1]}</span>
                              </motion.button>
                            );
                          })}

                          <label className="inline-flex h-8 cursor-pointer items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-secondary)]">
                            <input
                              type="color"
                              data-testid="primary-hex-picker"
                              aria-label="Custom calm accent color"
                              value={primaryHex}
                              onChange={(e) => setStudyAccentHex(e.target.value)}
                              className="h-4 w-4 cursor-pointer rounded border-0 bg-transparent p-0"
                            />
                            <span className="font-mono text-[11px] tabular-nums text-[var(--text-primary)]">
                              {primaryHex.toUpperCase()}
                            </span>
                          </label>
                        </div>
                      </div>
                    </div>

                  </div>
                ) : (
                  /* Secondary Tab: Preserved Cinematic Packs + Glass Prism + Custom Theme Creator */
                  <div className="mt-5 space-y-6" data-testid="cinematic-packs-grid">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {THEME_PACKS.map((pack) => {
                        const isSelected =
                          effectiveTheme === pack.id &&
                          !(pack.id === 'custom' && activeCustomThemeId !== null);
                        const pHex =
                          pack.id === 'default' || pack.id === 'custom'
                            ? primaryHex
                            : pack.swatchPrimary;
                        const sHex =
                          pack.id === 'default' || pack.id === 'custom'
                            ? secondaryHex
                            : pack.swatchSecondary;

                        return (
                          <motion.button
                            key={pack.id}
                            type="button"
                            data-testid={`theme-pack-${pack.id}`}
                            aria-pressed={isSelected}
                            whileHover={{ scale: 1.02, y: -2 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={(event) =>
                              switchThemeWithIris(pack.id, event)
                            }
                            className={cn(
                              'group flex flex-col items-start rounded-locus-md border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent-primary)]',
                              isSelected
                                ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] shadow-[0_0_20px_color-mix(in_srgb,var(--accent-primary)_35%,transparent)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] hover:border-[var(--border-strong)]',
                            )}
                          >
                            <div className="flex w-full items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span
                                  className="inline-flex items-center gap-1"
                                  aria-hidden="true"
                                >
                                  <span
                                    className="h-4 w-4 rounded-full border border-white/20"
                                    style={{ backgroundColor: pHex }}
                                  />
                                  <span
                                    className="h-2 w-2 rounded-full border border-white/20"
                                    style={{ backgroundColor: sHex }}
                                  />
                                </span>
                                <span className="text-sm font-semibold text-[var(--text-primary)]">
                                  {pack.label}
                                </span>
                              </div>
                              {isSelected ? (
                                <Check
                                  className="h-4 w-4 shrink-0 text-[var(--accent-primary)]"
                                  aria-hidden="true"
                                />
                              ) : null}
                            </div>
                            <p className="mt-2 text-xs text-[var(--text-secondary)]">
                              {pack.subtitle}
                            </p>
                            <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                              {pack.atmosphereLabel}
                            </p>
                          </motion.button>
                        );
                      })}

                      {/* Saved User-Created Custom Themes */}
                      {customThemes.map((custom) => {
                        const isSelected =
                          effectiveTheme === 'custom' &&
                          activeCustomThemeId === custom.id;
                        const iconCount = Object.keys(custom.icons).length;
                        return (
                          <div
                            key={custom.id}
                            data-testid={`custom-theme-card-${custom.id}`}
                            className={cn(
                              'flex flex-col justify-between rounded-locus-md border p-4 text-left transition-colors',
                              isSelected
                                ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] hover:border-[var(--border-strong)]',
                            )}
                          >
                            <button
                              type="button"
                              aria-pressed={isSelected}
                              onClick={(event) =>
                                activateCustomTheme(custom.id, event)
                              }
                              className="flex w-full flex-col items-start text-left"
                            >
                              <div className="flex w-full items-center justify-between gap-2">
                                <div className="flex min-w-0 items-center gap-2">
                                  <span
                                    className="h-4 w-4 shrink-0 rounded-full border border-white/20"
                                    style={{ backgroundColor: custom.primaryHex }}
                                  />
                                  <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                                    {custom.name}
                                  </span>
                                </div>
                                {isSelected ? (
                                  <Check
                                    className="h-4 w-4 shrink-0 text-[var(--accent-primary)]"
                                    aria-hidden="true"
                                  />
                                ) : null}
                              </div>
                              <p className="mt-2 line-clamp-1 text-xs text-[var(--text-secondary)]">
                                {custom.greeting || 'Custom theme pack'}
                              </p>
                              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                                {iconCount}/12 custom icons · Saved offline
                              </p>
                            </button>

                            <div className="mt-3 flex items-center justify-end gap-1.5 border-t border-[var(--border-subtle)] pt-2.5">
                              <button
                                type="button"
                                aria-label={`Export ${custom.name} zip`}
                                onClick={() => {
                                  void exportCustomThemeZip(custom).then(
                                    (zipBlob) => {
                                      triggerBlobDownload(
                                        zipBlob,
                                        `${slugifyThemeFilename(custom.name)}-locus-theme.zip`,
                                      );
                                    },
                                  );
                                }}
                                className="inline-flex h-7 items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                              >
                                <Download className="h-3 w-3" aria-hidden="true" />
                                <span>.zip</span>
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete ${custom.name}`}
                                onClick={() =>
                                  requestDelete({
                                    title: 'Delete custom theme?',
                                    description: `Delete "${custom.name}" from this device?`,
                                    confirmLabel: 'Delete Theme',
                                    onConfirm: () => deleteCustomThemeById(custom.id),
                                  })
                                }
                                className="inline-flex h-7 w-7 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)] hover:border-rose-500/40 hover:text-rose-500"
                              >
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                        );
                      })}

                      {/* + Create Custom Theme Card */}
                      <Link
                        to="/themes/create"
                        data-testid="create-custom-theme-card"
                        className="group flex min-h-[116px] flex-col items-start justify-between rounded-locus-md border border-dashed border-[var(--border-strong)] bg-[var(--bg-pill-track)] p-4 text-left transition-colors hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)]"
                      >
                        <div className="flex items-center gap-2">
                          <span className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                          <span className="text-sm font-semibold text-[var(--text-primary)]">
                            Create Custom Theme
                          </span>
                        </div>
                        <p className="mt-2 text-xs text-[var(--text-secondary)]">
                          Upload custom icon sheets, wallpaper, and accent
                          tokens offline.
                        </p>
                        <p className="mt-1.5 text-[11px] font-medium text-[var(--accent-primary)]">
                          Open Theme Creator →
                        </p>
                      </Link>
                    </div>
                  </div>
                )}

                {/* Custom Wallpaper Controls (Preserved) */}
                <div className="mt-6 border-t border-[var(--border-subtle)] pt-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        Custom Wallpaper
                      </h3>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        Set a personal backdrop image with live blur and scrim
                        dim controls.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-2 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)]">
                        <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {isUploadingWallpaper
                            ? 'Uploading...'
                            : wallpaperUrl
                              ? 'Change Wallpaper'
                              : 'Upload Wallpaper'}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={isUploadingWallpaper}
                          onChange={(e) => void handleWallpaperUpload(e)}
                          className="sr-only"
                        />
                      </label>
                      {wallpaperUrl ? (
                        <FlowButton
                          size="sm"
                          variant="ghost"
                          data-testid="remove-wallpaper-btn"
                          onClick={() => {
                            setWallpaper(null);
                            setWallpaperStatus('Wallpaper removed.');
                          }}
                        >
                          Remove Wallpaper
                        </FlowButton>
                      ) : null}
                    </div>
                  </div>

                  {wallpaperStatus ? (
                    <p
                      role="status"
                      className="mt-2 text-xs text-[var(--text-secondary)]"
                    >
                      {wallpaperStatus}
                    </p>
                  ) : null}

                  <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <label className="text-xs text-[var(--text-muted)]">
                      <div className="flex items-center justify-between">
                        <span>Backdrop Blur</span>
                        <span className="font-mono tabular-nums text-[var(--text-primary)]">
                          {wallpaperBlur}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={36}
                        value={wallpaperBlur}
                        aria-label="Wallpaper blur amount"
                        onChange={(e) =>
                          setWallpaper(
                            wallpaperUrl,
                            Number(e.target.value),
                            wallpaperDim,
                          )
                        }
                        className="mt-1.5 w-full accent-[var(--accent-primary)]"
                      />
                    </label>

                    <label className="text-xs text-[var(--text-muted)]">
                      <div className="flex items-center justify-between">
                        <span>Scrim Dim</span>
                        <span className="font-mono tabular-nums text-[var(--text-primary)]">
                          {Math.round(wallpaperDim * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={20}
                        max={85}
                        value={Math.round(wallpaperDim * 100)}
                        aria-label="Wallpaper dim opacity"
                        onChange={(e) =>
                          setWallpaper(
                            wallpaperUrl,
                            wallpaperBlur,
                            Number(e.target.value) / 100,
                          )
                        }
                        className="mt-1.5 w-full accent-[var(--accent-primary)]"
                      />
                    </label>
                  </div>
                </div>
              </GlassCard>

              {/* Categorized 18-Font Library + Scope & Scale Controls */}
              <FontLibraryPanel />
            </div>
          ) : null}

          {/* ==============================================================
              CATEGORY 2: STANDBY MODE
             ============================================================== */}
          {activeCategory === 'desk-display' ? (
            <div className="space-y-6" data-testid="settings-section-desk-display">
              <GlassCard padding="lg">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                      Always-On Study Display
                    </p>
                    <h2 className="font-display mt-0.5 text-lg font-semibold text-[var(--text-primary)]">
                      StandBy Mode
                    </h2>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      Minimal pure OLED desk clock with flagship faces and essential live complications.
                    </p>
                  </div>

                  <Link
                    to="/standby"
                    data-testid="settings-launch-standby-btn"
                    className="locus-accent-btn inline-flex min-h-[38px] items-center gap-2 rounded-full px-4 text-xs font-semibold"
                  >
                    <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Open StandBy Mode</span>
                    <ExternalLink className="h-3 w-3 opacity-80" aria-hidden="true" />
                  </Link>
                </div>

                {/* Flagship Clock Face Selector */}
                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {STANDBY_CLOCK_FACES.map((face) => {
                    const active = flipStyle === face.id;
                    return (
                      <button
                        key={face.id}
                        type="button"
                        data-testid={`settings-desk-face-${face.id}`}
                        aria-pressed={active}
                        onClick={() => setFlipStyle(face.id)}
                        className={cn(
                          'flex flex-col items-start rounded-locus-md border p-4 text-left transition-colors',
                          active
                            ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] hover:border-[var(--border-strong)]',
                        )}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-[var(--text-primary)]">
                            {face.label}
                          </span>
                          {active ? (
                            <Check
                              className="h-4 w-4 text-[var(--accent-primary)]"
                              aria-hidden="true"
                            />
                          ) : null}
                        </div>
                        <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                          {face.subtitle}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* StandBy Minimal Settings */}
                <div className="mt-6 space-y-4 border-t border-[var(--border-subtle)] pt-5">
                  <ToggleSwitch
                    testId="desk-oled-night-toggle"
                    label="Night Red / Auto-Dim"
                    description="Switches StandBy to low-glare crimson ink on pure #000000 OLED with subtle 60-second burn-in pixel shift."
                    checked={oledNightMode}
                    onChange={(enabled) => {
                      setNightTint('red');
                      setOledNightMode(enabled);
                    }}
                    ariaLabel="Toggle Night Red Auto-Dim"
                  />

                  {oledNightMode ? (
                    <div className="border-b border-[var(--border-subtle)] pb-4">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[var(--text-secondary)]">
                          Auto-Dim Brightness
                        </span>
                        <span className="font-mono tabular-nums text-[var(--accent-primary)]">
                          {nightBrightnessPct}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={35}
                        max={100}
                        value={nightBrightnessPct}
                        aria-label="Night dim brightness"
                        onChange={(e) =>
                          setNightBrightnessPct(Number(e.target.value))
                        }
                        className="mt-2 w-full accent-[var(--accent-primary)]"
                      />
                    </div>
                  ) : null}

                  <ToggleSwitch
                    label="Monochrome OLED Palette"
                    description="Render numerals in pure white/neutral monochrome instead of active theme accents."
                    checked={standbyColorMode === 'monochrome'}
                    onChange={(mono) =>
                      setStandbyColorMode(mono ? 'monochrome' : 'accent')
                    }
                    ariaLabel="Toggle Monochrome OLED palette"
                  />

                  <ToggleSwitch
                    label="24-Hour Clock Format"
                    description="Display 24-hour time across all StandBy clock faces."
                    checked={use24HourClock}
                    onChange={setUse24HourClock}
                    ariaLabel="Toggle 24-hour clock format"
                  />

                  <ToggleSwitch
                    label="Now Playing Music Complication"
                    description="Show live track & quick play/pause control cleanly below the clock."
                    checked={showMusicTicker}
                    onChange={setShowMusicTicker}
                    ariaLabel="Toggle StandBy Now Playing Music"
                  />
                </div>
              </GlassCard>

              {/* Categorized 18-Font Library + Scope & Scale Controls */}
              <FontLibraryPanel />
            </div>
          ) : null}

          {/* ==============================================================
              CATEGORY 3: NAVIGATION & LAYOUT
             ============================================================== */}
          {activeCategory === 'navigation' ? (
            <div className="space-y-6" data-testid="settings-section-navigation">
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <GlassCard padding="lg" className="lg:col-span-7">
                  <p className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                    Visual Behavior
                  </p>
                  <h2 className="font-display mt-0.5 text-lg font-semibold text-[var(--text-primary)]">
                    Icons, Motion &amp; Transitions
                  </h2>

                  <div className="mt-5 space-y-4">
                    <ToggleSwitch
                      testId="toggle-3d-icons"
                      label="3D Theme Icons"
                      description="Use themed artwork for module icons."
                      checked={use3dIcons}
                      onChange={setUse3dIcons}
                      ariaLabel="Toggle 3D icons"
                    />

                    <ToggleSwitch
                      testId="toggle-ritual-copy"
                      label="Theme Phrases"
                      description={`Active Focus label: “${ritual.focusCta}”`}
                      checked={ritualCopyOn}
                      onChange={setRitualCopyOn}
                      ariaLabel="Toggle theme phrases"
                    />

                    {/* Motion Intensity */}
                    <div className="border-b border-[var(--border-subtle)] pb-4">
                      <p className="text-sm font-medium text-[var(--text-primary)]">
                        Motion Intensity
                      </p>
                      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
                        {MOTION_OPTIONS.map((option) => {
                          const active = motionMode === option.id;
                          return (
                            <button
                              key={option.id}
                              type="button"
                              data-testid={`motion-mode-${option.id}`}
                              aria-pressed={active}
                              onClick={() => setMotionMode(option.id)}
                              className={cn(
                                'rounded-locus-sm border p-3 text-left transition-colors',
                                active
                                  ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] hover:border-[var(--border-strong)]',
                              )}
                            >
                              <p className="text-xs font-semibold text-[var(--text-primary)]">
                                {option.label}
                              </p>
                              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                                {option.hint}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Universe Switch Animation */}
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-medium text-[var(--text-primary)]">
                            Universe Switch Animation
                          </p>
                          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                            Choose how StudyVibe and Batchify transition when
                            switching modes.
                          </p>
                        </div>
                        <button
                          type="button"
                          data-testid="universe-anim-preview-btn"
                          onClick={() => previewTransition()}
                          className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 text-xs font-semibold text-[var(--accent-primary)]"
                        >
                          <Play
                            className="h-3 w-3 fill-current"
                            aria-hidden="true"
                          />
                          <span>Preview</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        {UNIVERSE_ANIMATION_OPTIONS.map((option) => {
                          const active = universeAnimationMode === option.id;
                          return (
                            <button
                              key={option.id}
                              type="button"
                              data-testid={`universe-anim-${option.id}`}
                              aria-pressed={active}
                              onClick={() =>
                                setUniverseAnimationMode(option.id)
                              }
                              className={cn(
                                'rounded-locus-sm border p-3 text-left transition-colors',
                                active
                                  ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] hover:border-[var(--border-strong)]',
                              )}
                            >
                              <p className="text-xs font-semibold text-[var(--text-primary)]">
                                {option.label}
                              </p>
                              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                                {option.hint}
                              </p>
                            </button>
                          );
                        })}
                      </div>

                      {/* Transition Backdrop Image */}
                      <div className="mt-3 grid grid-cols-1 gap-4 rounded-locus-md bg-[var(--bg-pill-track)]/75 p-4 sm:grid-cols-12 sm:items-center">
                        <div className="space-y-2.5 sm:col-span-6">
                          <div>
                            <p className="text-xs font-semibold text-[var(--text-primary)]">
                              Transition Backdrop Image
                            </p>
                            <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--text-muted)]">
                              Optional backdrop for{' '}
                              <strong className="text-[var(--text-primary)]">
                                {activeThemeLabel}
                              </strong>
                              . Saved privately on this device.
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-glass)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)]">
                              <ImageIcon
                                className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                                aria-hidden="true"
                              />
                              <span>
                                {isSavingTransitionImg
                                  ? 'Saving...'
                                  : activeTransitionBlob
                                    ? 'Replace'
                                    : 'Upload'}
                              </span>
                              <input
                                type="file"
                                data-testid="settings-transition-image-input"
                                accept="image/png,image/jpeg,image/webp"
                                disabled={isSavingTransitionImg}
                                onChange={(e) =>
                                  void handleTransitionImageUpload(e)
                                }
                                className="sr-only"
                              />
                            </label>

                            {hasTransitionOverride ? (
                              <button
                                type="button"
                                data-testid="settings-reset-transition-image-btn"
                                disabled={isSavingTransitionImg}
                                onClick={() =>
                                  void handleResetTransitionImage()
                                }
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-locus-sm border border-[var(--border-subtle)] px-2.5 text-xs font-medium text-[var(--text-secondary)] hover:text-rose-500"
                              >
                                <RefreshCw
                                  className="h-3 w-3"
                                  aria-hidden="true"
                                />
                                <span>Reset</span>
                              </button>
                            ) : null}
                          </div>

                          {transitionImgStatus ? (
                            <p
                              role="status"
                              className="text-[11px] text-[var(--text-secondary)]"
                            >
                              {transitionImgStatus}
                            </p>
                          ) : null}
                        </div>

                        <div className="sm:col-span-6">
                          <UniverseTransitionMiniPreview
                            themeId={effectiveTheme}
                            previewBlob={activeTransitionBlob}
                            customPrimary={primaryHex}
                            customSecondary={secondaryHex}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </GlassCard>

                {/* Live Icon Pack Preview */}
                <GlassCard padding="lg" className="lg:col-span-5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                        Icon Pack Preview
                      </h2>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {use3dIcons
                          ? `3D icons for ${activeThemeLabel}`
                          : 'Minimal vector icons active'}
                      </p>
                    </div>
                    <Sparkles
                      className="h-4 w-4 text-[var(--accent-primary)]"
                      aria-hidden="true"
                    />
                  </div>

                  <div className="mt-5 grid grid-cols-3 gap-2.5">
                    {PREVIEW_ICONS.map((icon) => (
                      <div
                        key={icon.name}
                        className="flex flex-col items-center gap-1.5 rounded-locus-md bg-[var(--bg-pill-track)]/75 py-3"
                      >
                        <LocusIcon name={icon.name} size={34} />
                        <span className="text-[11px] font-medium text-[var(--text-secondary)]">
                          {icon.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </GlassCard>
              </div>
            </div>
          ) : null}

          {/* ==============================================================
              CATEGORY 4: STUDY & SYNC
             ============================================================== */}
          {activeCategory === 'study-sync' ? (
            <div className="space-y-6" data-testid="settings-section-study-sync">
<div id="local-ai"><LocalAiSettings /></div>
              <VideoPlayerSettingsCard />
              <GlassCard padding="md">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      Quote Source Mix
                    </p>
                    <p className="text-xs text-[var(--text-muted)]">
                      Choose which reflection sources rotate in your daily Whisper quote.
                    </p>
                  </div>
                  <select
                    aria-label="Quote Source Mix"
                    value={mix}
                    onChange={(e) => useQuoteStore.getState().changeMix(e.target.value as Mix)}
                    className="h-9 min-w-[160px] rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs font-medium text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                  >
                    {mixes.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </GlassCard>
              {/* Study Audio, Focus & Player Defaults */}
              <GlassCard padding="lg">
                <p className="text-[11px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                  Focus &amp; Audio
                </p>
                <h2 className="font-display mt-0.5 text-lg font-semibold text-[var(--text-primary)]">
                  Timers, Chimes &amp; Lecture Defaults
                </h2>

                <div className="mt-5 space-y-4">
                  <ToggleSwitch
                    testId="toggle-timer-chimes"
                    label="Timer & Schedule Chimes"
                    description="Play a gentle bell chime when a Pomodoro sprint ends or a scheduled focus block starts. All button and menu clicks remain 100% silent."
                    checked={pomodoroAlertsEnabled}
                    onChange={setPomodoroAlertsEnabled}
                    ariaLabel="Toggle Timer and Schedule Chimes"
                  />

                  <ToggleSwitch
                    testId="toggle-auto-pause-video"
                    label="Pomodoro Auto-Pause Video"
                    description="Automatically pause your active Batchify lecture when a focus sprint completes."
                    checked={autoPauseVideo}
                    onChange={setAutoPauseVideo}
                    ariaLabel="Toggle Pomodoro auto-pause video"
                  />

                  <ToggleSwitch
                    testId="toggle-daily-quotes"
                    label="Daily Focus Quotes"
                    description="Show quiet editorial quotes on Home and Focus during pre-start and breaks."
                    checked={quotesEnabled}
                    onChange={setQuotesEnabled}
                    ariaLabel="Toggle daily focus quotes"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--text-primary)]">
                        Reset Seen Quotes
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {quoteResetStatus
                          ? quoteResetStatus
                          : seenQuotesCount > 0
                            ? `${seenQuotesCount} quotes shown so far without repeats.`
                            : 'Clear shown quote history to revisit lines freshly.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      data-testid="reset-seen-quotes-btn"
                      onClick={() => {
                        const activeWs =
                          activeWorkspaceId === 'all'
                            ? 'All Workspaces'
                            : workspaces[activeWorkspaceId]?.name ?? 'Exam';
                        void resetSeenQuotes({
                          hour: new Date().getHours(),
                          colorMode,
                          workspaceName: activeWs,
                          themeId: themeOverride ?? themeId,
                          streakDays: 0,
                        }).then(() => {
                          setQuoteResetStatus(
                            'Quote history cleared — fresh quotes ready.',
                          );
                        });
                      }}
                      className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:border-[var(--accent-primary)]"
                    >
                      <RefreshCw
                        className="h-3.5 w-3.5 text-[var(--accent-primary)]"
                        aria-hidden="true"
                      />
                      <span>Reset Quotes</span>
                    </button>
                  </div>

                  {/* Playback Speed & Daily Study Goal */}
                  <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-2">
                    <div>
                      <p className="text-sm font-medium text-[var(--text-primary)]">
                        Default Lecture Speed
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {PLAYBACK_SPEEDS.map((speed) => {
                          const active = Math.abs(playbackRate - speed) < 0.01;
                          return (
                            <button
                              key={speed}
                              type="button"
                              data-testid={`speed-btn-${speed}`}
                              aria-pressed={active}
                              onClick={() => setPlaybackRate(speed)}
                              className={cn(
                                'min-h-[34px] rounded-locus-sm border px-2.5 font-mono text-xs tabular-nums transition',
                                active
                                  ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] font-semibold text-[var(--text-primary)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                              )}
                            >
                              {speed}x
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="daily-goal-mins-input"
                        className="block text-sm font-medium text-[var(--text-primary)]"
                      >
                        Daily Focus Goal (minutes)
                      </label>
                      <div className="mt-2.5 flex items-center gap-3">
                        <input
                          id="daily-goal-mins-input"
                          type="number"
                          min={15}
                          max={720}
                          step={15}
                          value={dailyGoalMins}
                          onChange={(e) =>
                            setDailyGoalMins(Number(e.target.value))
                          }
                          className="min-h-[38px] w-28 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 font-mono text-sm tabular-nums text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                        />
                        <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                          {formatSmartDuration(dailyGoalMins, { verbose: true })}{' '}
                          / day
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </GlassCard>

              {/* Notifications & Reminders */}
              <NotificationsSettingsPanel />

              {/* Exam & Milestone Countdowns */}
              <CountdownsManagerCard />

              {/* Workspace Manager */}
              <GlassCard padding="lg">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Wand2
                      className="h-4 w-4 text-[var(--accent-primary)]"
                      aria-hidden="true"
                    />
                    <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                      Workspace Manager
                    </h2>
                  </div>
                  <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                    {workspaceOrder.length} Active
                  </span>
                </div>

                <form
                  onSubmit={(e) => void handleCreateWorkspace(e)}
                  noValidate
                  className="mt-4 grid grid-cols-1 gap-3 rounded-locus-md bg-[var(--bg-pill-track)]/75 p-4 md:grid-cols-12 md:items-end"
                >
                  <div className="md:col-span-4">
                    <label
                      htmlFor="settings-new-ws-name"
                      className="block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      New Workspace Name
                    </label>
                    <input
                      id="settings-new-ws-name"
                      type="text"
                      value={newWsName}
                      onChange={(e) => {
                        setNewWsName(e.target.value);
                        if (wsError) setWsError(null);
                      }}
                      placeholder="e.g., GATE 2027 or Placements"
                      className="mt-1.5 min-h-[38px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                    />
                  </div>

                  <div className="md:col-span-3">
                    <span className="block text-xs font-medium text-[var(--text-secondary)]">
                      Badge Color
                    </span>
                    <div className="mt-2 flex items-center gap-2">
                      {WORKSPACE_BADGE_SWATCHES.map((hex) => (
                        <button
                          key={hex}
                          type="button"
                          aria-label={`Choose workspace color ${hex}`}
                          aria-pressed={newWsColor === hex}
                          onClick={() => setNewWsColor(hex)}
                          className={cn(
                            'h-6 w-6 rounded-full border-2 transition',
                            newWsColor === hex
                              ? 'scale-110 border-white'
                              : 'border-transparent opacity-75 hover:opacity-100',
                          )}
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="md:col-span-3">
                    <label
                      htmlFor="settings-new-ws-theme"
                      className="block text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Theme Override
                    </label>
                    <select
                      id="settings-new-ws-theme"
                      value={newWsTheme}
                      onChange={(e) => setNewWsTheme(e.target.value)}
                      className="mt-1.5 min-h-[38px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
                    >
                      <option value="">Follow Global Theme</option>
                      {ALL_THEME_PACKS.map((pack) => (
                        <option key={pack.id} value={pack.id}>
                          {pack.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-2">
                    <button
                      type="submit"
                      disabled={creatingWorkspace || !newWsName.trim()}
                      className="locus-accent-btn disabled:opacity-50 inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-locus-sm px-3.5 text-xs font-semibold whitespace-nowrap"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{creatingWorkspace ? 'Creating…' : 'Create'}</span>
                    </button>
                  </div>

                  {wsError ? (
                    <p
                      role="alert"
                      className="text-xs font-medium text-rose-500 md:col-span-12"
                    >
                      {wsError}
                    </p>
                  ) : null}
                </form>

                <div className="mt-4 divide-y divide-[var(--border-subtle)]">
                  {workspaceOrder.map((wsId, idx) => {
                    const ws = workspaces[wsId];
                    if (!ws) return null;
                    const isEditing = editingWsId === wsId;
                    const isActive = activeWorkspaceId === wsId;
                    const canArchive = workspaceOrder.length > 1;

                    return (
                      <div
                        key={wsId}
                        className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <span
                            aria-hidden="true"
                            className="h-3 w-3 shrink-0 rounded-full"
                            style={{ backgroundColor: ws.badge_color }}
                          />
                          {isEditing ? (
                            <div className="flex flex-1 items-center gap-2">
                              <input
                                type="text"
                                aria-label={`Rename workspace ${ws.name}`}
                                value={editingWsName}
                                onChange={(e) =>
                                  setEditingWsName(e.target.value)
                                }
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    void handleCommitRename(wsId);
                                  } else if (e.key === 'Escape') {
                                    setEditingWsId(null);
                                  }
                                }}
                                className="min-h-[34px] w-full max-w-xs rounded-locus-sm border border-[var(--accent-primary)] bg-[var(--bg-input)] px-2.5 text-xs text-[var(--text-primary)] focus:outline-none"
                              />
                              <button
                                type="button"
                                onClick={() => void handleCommitRename(wsId)}
                                aria-label={`Save name for ${ws.name}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm bg-[var(--accent-soft)] text-[var(--accent-primary)]"
                              >
                                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingWsId(null)}
                                aria-label="Cancel rename"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                              >
                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          ) : (
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="truncate text-sm font-semibold text-[var(--text-primary)]">
                                  {ws.name}
                                </span>
                                {isActive ? (
                                  <span className="text-[11px] font-medium text-[var(--accent-primary)]">
                                    · Active
                                  </span>
                                ) : null}
                              </div>
                              <p className="font-mono text-[11px] text-[var(--text-muted)]">
                                Alt+{idx + 1} · /{ws.slug}
                              </p>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <select
                            aria-label={`Theme override for ${ws.name}`}
                            value={ws.theme_override ?? ''}
                            onChange={(e) =>
                              void updateWorkspace(wsId, {
                                theme_override: (e.target.value || null) as
                                  | ThemeId
                                  | null,
                              })
                            }
                            className="h-8 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 text-xs text-[var(--text-primary)]"
                          >
                            <option value="">Global Theme</option>
                            {ALL_THEME_PACKS.map((pack) => (
                              <option key={pack.id} value={pack.id}>
                                {pack.label}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            onClick={() => handleStartRename(wsId, ws.name)}
                            aria-label={`Rename ${ws.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-glass)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                          >
                            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => void reorderWorkspaces(idx, idx - 1)}
                            aria-label={`Move ${ws.name} up`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-glass)] text-[var(--text-secondary)] disabled:opacity-35"
                          >
                            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === workspaceOrder.length - 1}
                            onClick={() => void reorderWorkspaces(idx, idx + 1)}
                            aria-label={`Move ${ws.name} down`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-glass)] text-[var(--text-secondary)] disabled:opacity-35"
                          >
                            <ArrowDown
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          </button>
                          <button
                            type="button"
                            disabled={!canArchive}
                            onClick={() => void archiveWorkspace(wsId)}
                            aria-label={`Archive ${ws.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-glass)] text-[var(--text-muted)] hover:border-rose-500/40 hover:text-rose-500 disabled:opacity-35"
                          >
                            <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </GlassCard>

              {/* Categorized 18-Font Library + Scope & Scale Controls */}
              <FontLibraryPanel />
            </div>
          ) : null}

          {/* ==============================================================
              CATEGORY 5: DATA & ACCOUNT
             ============================================================== */}
          {activeCategory === 'data-account' ? (
            <div className="space-y-6" data-testid="settings-section-data-account">
              <ProfileHeroCard />

              <GlassCard padding="lg">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <HardDrive
                      className="h-4 w-4 text-[var(--accent-primary)]"
                      aria-hidden="true"
                    />
                    <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                      Storage &amp; Offline Access
                    </h2>
                  </div>
                  <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                    Cloud Sync + Local Vault
                  </span>
                </div>

                <div className="mt-5 grid grid-cols-1 gap-6 border-t border-[var(--border-subtle)] pt-5 md:grid-cols-2">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Database
                          className="h-4 w-4 text-[var(--accent-primary)]"
                          aria-hidden="true"
                        />
                        <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                          Cloud Storage
                        </h3>
                      </div>
                      <span className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">
                        {supabaseStorageQuota.usedMb.toLocaleString()} MB /{' '}
                        {supabaseStorageQuota.limitMb.toLocaleString()} MB
                      </span>
                    </div>

                    <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-pill-track)]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(2, supabaseStorageQuota.percent)}%`,
                          backgroundColor: 'var(--accent-primary)',
                        }}
                      />
                    </div>

                    <p className="mt-2.5 text-xs text-[var(--text-muted)]">
                      Tracks uploaded PDFs, study notes, and media (50 MB
                      per-file limit, 1,024 MB total).
                    </p>
                  </div>

                  <div className="border-t border-[var(--border-subtle)] pt-5 md:border-t-0 md:border-l md:pt-0 md:pl-6">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                        Offline Storage
                      </h3>
                      <button
                        type="button"
                        onClick={() => void refreshCacheStats()}
                        aria-label="Refresh offline storage stats"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="mt-3">
                      <p className="font-mono text-2xl font-semibold tabular-nums text-[var(--text-primary)]">
                        {formatBytesCompact(cacheStats.totalBytes)}
                      </p>
                      <p className="text-xs text-[var(--text-muted)]">
                        {cacheStats.count}{' '}
                        {cacheStats.count === 1 ? 'saved file' : 'saved files'}{' '}
                        for offline access
                      </p>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        data-testid="clear-offline-cache-btn"
                        disabled={isClearingCache}
                        onClick={() => void handleClearOfflineCache()}
                        className="inline-flex min-h-[38px] items-center gap-2 rounded-locus-sm border border-rose-500/35 bg-rose-500/10 px-3.5 text-xs font-semibold text-rose-600 [[data-mode=extra-dark]_&]:text-rose-300 transition hover:bg-rose-500/20 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {isClearingCache
                            ? 'Clearing...'
                            : 'Clear Offline Storage'}
                        </span>
                      </button>

                      {cacheStatus ? (
                        <span
                          role="status"
                          className="text-xs text-[var(--text-secondary)]"
                        >
                          {cacheStatus}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-4">
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      Install App
                    </h3>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      Launch full-screen with instant offline access to your
                      themes, notes, and PDFs.
                    </p>
                  </div>
                  <PWAInstallButton variant="card" />
                </div>
              </GlassCard>

              <AiProvidersSettingsPanel />

              {/* AI Optimization & Transparency Center */}
              <GlassCard padding="lg" data-testid="settings-transparency-card">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles
                      className="h-4 w-4 text-[var(--accent-primary)]"
                      aria-hidden="true"
                    />
                    <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                      AI Usage &amp; Transparency
                    </h2>
                  </div>
                  <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
                    5-Layer Cost &amp; Cache Shield
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3">
                    <div className="text-[11px] text-[var(--text-muted)]">Last Model Tier</div>
                    <div className="mt-1 font-mono text-sm font-semibold capitalize text-[var(--text-primary)]">
                      {aiUsage.lastTier}
                    </div>
                  </div>
                  <div className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3">
                    <div className="text-[11px] text-[var(--text-muted)]">Today&apos;s Requests</div>
                    <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                      {aiUsage.todayRequests}
                    </div>
                  </div>
                  <div className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3">
                    <div className="text-[11px] text-[var(--text-muted)]">Est. Tokens</div>
                    <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--text-primary)]">
                      {aiUsage.totalTokensEst.toLocaleString()}
                    </div>
                  </div>
                  <div className="rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 p-3">
                    <div className="text-[11px] text-[var(--text-muted)]">Local Cache Hit</div>
                    <div className="mt-1 font-mono text-sm font-semibold tabular-nums text-[var(--accent-primary)]">
                      {aiUsage.hitRatePct}%
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-[var(--border-subtle)] pt-4">
                  <button
                    type="button"
                    data-testid="export-study-zip-btn"
                    disabled={isExportingZip}
                    onClick={() => {
                      setIsExportingZip(true);
                      void exportAllStudyDataZip()
                        .then((zipBlob) => {
                          const stamp = new Date().toISOString().slice(0, 10);
                          triggerBlobDownload(zipBlob, `locus-study-export-${stamp}.zip`);
                          setCacheStatus('Exported full study archive (.zip).');
                        })
                        .catch(() => setCacheStatus('Could not generate study export zip.'))
                        .finally(() => setIsExportingZip(false));
                    }}
                    className="locus-accent-btn inline-flex min-h-[38px] items-center gap-2 rounded-locus-sm px-3.5 text-xs font-semibold disabled:opacity-50"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{isExportingZip ? 'Packaging…' : 'Export All Study Data (.zip)'}</span>
                  </button>

                  <button
                    type="button"
                    data-testid="clear-ai-media-cache-btn"
                    disabled={isClearingCache}
                    onClick={() => {
                      setIsClearingCache(true);
                      void clearAiAndMediaCache()
                        .then(async () => {
                          await refreshCacheStats();
                          setCacheStatus('Cleared local AI & media cache.');
                        })
                        .catch(() => setCacheStatus('Failed to clear local AI/media cache.'))
                        .finally(() => setIsClearingCache(false));
                    }}
                    className="inline-flex min-h-[38px] items-center gap-2 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3.5 text-xs font-semibold text-[var(--text-primary)] transition hover:border-[var(--border-strong)] disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Clear Local AI/Media Cache</span>
                  </button>
                </div>
              </GlassCard>

              {/* About LOCUS Brand Identity Card */}
              <GlassCard padding="lg" data-testid="settings-about-locus">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <LocusBrandMark size={44} />
                    <div>
                      <h3 className="font-display text-base font-semibold text-[var(--text-primary)]">
                        LOCUS — Quiet Learning Workspace
                      </h3>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        Offline-first study architecture · Local Vault + Cloud Sync
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 py-1 font-mono text-[11px] text-[var(--text-secondary)]">
                    v2.0 Studio
                  </span>
                </div>
              </GlassCard>

              {/* Categorized 18-Font Library + Scope & Scale Controls */}
              <FontLibraryPanel />
            </div>
          ) : null}
        </div>
      </div>
      <ConfirmDeleteDialog {...dialogProps} />
    </div>
  );
}

export default SettingsPage;
