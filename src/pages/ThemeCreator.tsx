import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  FileArchive,
  Grid2x2,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { UniverseTransitionMiniPreview } from '@/components/layout/UniverseTransitionOverlay';
import { FlowButton } from '@/components/ui/FlowButton';
import {
  ConfirmDeleteDialog,
  useDeleteConfirmation,
} from '@/components/ui/ConfirmDeleteDialog';
import { GlassCard } from '@/components/ui/GlassCard';
import { LocusIcon } from '@/components/ui/LocusIcon';
import { TelemetryBadge } from '@/components/ui/TelemetryBadge';
import { compressImageBlobToWebp } from '@/features/video-screenshots/captureEngine';
import type { CustomThemeRecord } from '@/lib/dexie';
import { cn } from '@/lib/utils';
import { useThemeStore } from '@/stores/useThemeStore';
import {
  ALL_CUSTOM_ICON_ORDER,
  buildCustomIconPrompt,
  buildExtendedIconPrompt,
  CUSTOM_ICON_LABELS,
  CUSTOM_ICON_ORDER,
  exportCustomThemeZip,
  EXTENDED_CUSTOM_ICON_ORDER,
  extractIconsFromZip,
  sliceSpriteSheetToWebpBlobs,
  slugifyThemeFilename,
  triggerBlobDownload,
} from '@/theme/customThemeEngine';
import type { ThemeIconFileName } from '@/theme/iconRegistry';
import { playThemeSfx } from '@/theme/sfx';

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

export function ThemeCreatorPage() {
  const navigate = useNavigate();
  const sfxOn = useThemeStore((s) => s.sfxOn);
  const saveAndActivateCustomTheme = useThemeStore(
    (s) => s.saveAndActivateCustomTheme,
  );

  // Step 1 — Identity, Colors & Ritual Copy
  const [themeName, setThemeName] = useState('');
  const [primaryHex, setPrimaryHex] = useState('#38BDF8');
  const [secondaryHex, setSecondaryHex] = useState('#F59E0B');
  const [greeting, setGreeting] = useState('');
  const [focusCta, setFocusCta] = useState('');
  const [wallpaperBlob, setWallpaperBlob] = useState<Blob | null>(null);
  const [wallpaperPreviewUrl, setWallpaperPreviewUrl] = useState<string | null>(
    null,
  );
  const [transitionImageBlob, setTransitionImageBlob] = useState<Blob | null>(
    null,
  );
  const [isProcessingTransitionImg, setIsProcessingTransitionImg] =
    useState(false);

  // Step 2 — Copyable Prompt (Pack 1 Core vs Pack 2 Extended)
  const [promptTab, setPromptTab] = useState<'core' | 'extended'>('core');
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  // Step 3 — Smart Icon Uploader
  const [iconBlobs, setIconBlobs] = useState<
    Partial<Record<ThemeIconFileName, Blob>>
  >({});
  const [iconPreviewUrls, setIconPreviewUrls] = useState<
    Partial<Record<ThemeIconFileName, string>>
  >({});
  const [isProcessingIcons, setIsProcessingIcons] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Step 4 — Save / Export
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // Manage preview object URLs cleanly across all 24 slots
  useEffect(() => {
    const nextUrls: Partial<Record<ThemeIconFileName, string>> = {};
    for (const slot of ALL_CUSTOM_ICON_ORDER) {
      const blob = iconBlobs[slot];
      if (blob) {
        nextUrls[slot] = URL.createObjectURL(blob);
      }
    }
    setIconPreviewUrls(nextUrls);

    return () => {
      for (const url of Object.values(nextUrls)) {
        if (url) {
          URL.revokeObjectURL(url);
        }
      }
    };
  }, [iconBlobs]);

  useEffect(() => {
    if (!wallpaperBlob) {
      setWallpaperPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(wallpaperBlob);
    setWallpaperPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [wallpaperBlob]);

  const corePrompt = useMemo(
    () => buildCustomIconPrompt(themeName, primaryHex, secondaryHex),
    [themeName, primaryHex, secondaryHex],
  );
  const extendedPrompt = useMemo(
    () => buildExtendedIconPrompt(themeName, primaryHex, secondaryHex),
    [themeName, primaryHex, secondaryHex],
  );
  const generatedPrompt = promptTab === 'core' ? corePrompt : extendedPrompt;

  const coreIconCount = useMemo(
    () => CUSTOM_ICON_ORDER.filter((slot) => Boolean(iconBlobs[slot])).length,
    [iconBlobs],
  );
  const extendedIconCount = useMemo(
    () =>
      EXTENDED_CUSTOM_ICON_ORDER.filter((slot) => Boolean(iconBlobs[slot])).length,
    [iconBlobs],
  );
  const readyIconCount = coreIconCount + extendedIconCount;
  const { requestDelete, dialogProps } = useDeleteConfirmation();

  const handleCopyPrompt = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(generatedPrompt);
      } else {
        const area = document.createElement('textarea');
        area.value = generatedPrompt;
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        document.body.removeChild(area);
      }
      setCopiedPrompt(true);
      playThemeSfx('custom', 'tap', sfxOn);
      window.setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      setCopiedPrompt(false);
    }
  };

  const handleWallpaperChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Wallpaper must be a PNG, JPG, or WebP image.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setFormError('Wallpaper exceeds the 50 MB file size cap.');
      return;
    }
    setFormError(null);
    setWallpaperBlob(file);
  };

  const handleTransitionImageChange = async (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Transition image must be a JPG, PNG, or WebP file.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setFormError('Transition image exceeds the 50 MB file size cap.');
      return;
    }
    setFormError(null);
    setIsProcessingTransitionImg(true);
    try {
      const compressed = await compressImageBlobToWebp(file, 1920, 0.85);
      setTransitionImageBlob(compressed);
      playThemeSfx('custom', 'tap', sfxOn);
    } catch {
      setTransitionImageBlob(file);
    } finally {
      setIsProcessingTransitionImg(false);
    }
  };

  const handleZipUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setIsProcessingIcons(true);
    setUploadError(null);
    setUploadStatus(null);

    try {
      const extracted = await extractIconsFromZip(file);
      if (extracted.matchedCount === 0) {
        setUploadError(
          'No matching icon files found in the .zip archive. Include dashboard, tasks, planner, habits, library, sticky-walls, tools, music, ai, analytics, batches, and revision (.webp/.png).',
        );
      } else {
        setIconBlobs((prev) => ({ ...prev, ...extracted.icons }));
        if (extracted.manifest) {
          if (!themeName.trim() && extracted.manifest.name) {
            setThemeName(extracted.manifest.name);
          }
          if (
            extracted.manifest.primaryHex &&
            /^#[0-9a-fA-F]{6}$/.test(extracted.manifest.primaryHex)
          ) {
            setPrimaryHex(extracted.manifest.primaryHex);
          }
          if (
            extracted.manifest.secondaryHex &&
            /^#[0-9a-fA-F]{6}$/.test(extracted.manifest.secondaryHex)
          ) {
            setSecondaryHex(extracted.manifest.secondaryHex);
          }
          if (!greeting.trim() && extracted.manifest.greeting) {
            setGreeting(extracted.manifest.greeting);
          }
          if (!focusCta.trim() && extracted.manifest.focusCta) {
            setFocusCta(extracted.manifest.focusCta);
          }
        }
        if (extracted.wallpaperBlob) {
          setWallpaperBlob(extracted.wallpaperBlob);
        }
        setUploadStatus(
          `Extracted ${extracted.matchedCount} / 24 icons from ${file.name}.`,
        );
        playThemeSfx('custom', 'complete', sfxOn);
      }
    } catch {
      setUploadError(
        'Could not read the uploaded .zip file. Ensure it is a valid ZIP archive.',
      );
    } finally {
      setIsProcessingIcons(false);
    }
  };

  const handleSpriteSheetUpload = async (
    event: ChangeEvent<HTMLInputElement>,
    pack: 'core' | 'extended' = 'core',
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setUploadError('Please upload a PNG, JPG, or WebP 4×3 sprite sheet.');
      return;
    }

    setIsProcessingIcons(true);
    setUploadError(null);
    setUploadStatus(null);

    try {
      const slotOrder =
        pack === 'extended' ? EXTENDED_CUSTOM_ICON_ORDER : CUSTOM_ICON_ORDER;
      const sliced = await sliceSpriteSheetToWebpBlobs(file, slotOrder);
      setIconBlobs((prev) => ({ ...prev, ...sliced }));
      setUploadStatus(
        `Sliced ${file.name} into 12 transparent 128×128 WebP ${pack === 'extended' ? 'Pack 2 (Extended)' : 'Pack 1 (Core)'} icons with white background stripped.`,
      );
      playThemeSfx('custom', 'complete', sfxOn);
    } catch {
      setUploadError(
        'Could not process the 4×3 sprite sheet image. Try a standard PNG, JPG, or WebP.',
      );
    } finally {
      setIsProcessingIcons(false);
    }
  };

  const handleSingleSlotReplace = (
    slot: ThemeIconFileName,
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    setIconBlobs((prev) => ({ ...prev, [slot]: file }));
  };

  const buildDraftRecord = (): CustomThemeRecord => {
    const now = Date.now();
    const id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `user-theme-${crypto.randomUUID()}`
        : `user-theme-${now.toString(36)}`;
    return {
      id,
      name: themeName.trim(),
      primaryHex: primaryHex.toUpperCase(),
      secondaryHex: secondaryHex.toUpperCase(),
      greeting: greeting.trim() || undefined,
      focusCta: focusCta.trim() || undefined,
      icons: { ...iconBlobs },
      wallpaperBlob: wallpaperBlob ?? null,
      transitionImageBlob: transitionImageBlob ?? null,
      createdAt: now,
      updatedAt: now,
    };
  };

  const handleSaveAndActivate = async (event: FormEvent) => {
    event.preventDefault();
    if (!themeName.trim()) {
      setFormError('Enter a theme name before saving.');
      return;
    }

    setFormError(null);
    setIsSaving(true);
    try {
      const record = buildDraftRecord();
      await saveAndActivateCustomTheme(record);
      void navigate({ to: '/settings' });
    } catch {
      setFormError('Could not save theme on this device.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportZip = async () => {
    if (!themeName.trim()) {
      setFormError('Enter a theme name before exporting a .zip pack.');
      return;
    }
    setFormError(null);
    setIsExporting(true);
    try {
      const record = buildDraftRecord();
      const zipBlob = await exportCustomThemeZip(record);
      triggerBlobDownload(
        zipBlob,
        `${slugifyThemeFilename(record.name)}-locus-theme.zip`,
      );
      playThemeSfx('custom', 'tap', sfxOn);
    } catch {
      setFormError('Could not package theme into a .zip archive.');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="workspace-page space-y-8">
      {/* Header */}
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="flex items-start gap-3.5">
          <LocusIcon
            name="settings"
            size={44}
            className="mt-0.5 hidden sm:inline-flex"
          />
          <div>
            <Link
              to="/settings"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--accent-primary)] hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to settings</span>
            </Link>
            <h1 className="mt-1.5 font-display text-3xl font-semibold tracking-tight text-balance text-[var(--text-primary)] sm:text-4xl">
              Create a theme
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-[var(--text-secondary)]">
              Design a personalized LOCUS pack with custom accents, wallpaper,
              and up to 24 transparent 3D icons saved offline.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <TelemetryBadge
            label="Icons ready"
            value={`${readyIconCount} / 24`}
            accent={readyIconCount === 24 || coreIconCount === 12}
          />
        </div>
      </header>

      <form onSubmit={(e) => void handleSaveAndActivate(e)} className="space-y-8">
        {/* STEP 1 — Theme Identity, Colors & Ritual Copy */}
        <GlassCard padding="lg">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                Step 1. Theme Identity, Colors &amp; Ritual Copy
              </h2>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Define your theme name, primary &amp; secondary hex palette,
                optional focus ritual text, and optional background wallpaper.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5" aria-hidden="true">
              <span
                className="h-5 w-10 rounded-full border border-white/20"
                style={{ backgroundColor: primaryHex }}
              />
              <span
                className="h-3 w-3 rounded-full border border-white/20"
                style={{ backgroundColor: secondaryHex }}
              />
            </span>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label
                htmlFor="custom-theme-name"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Theme Name *
              </label>
              <input
                id="custom-theme-name"
                data-testid="custom-theme-name-input"
                type="text"
                value={themeName}
                onChange={(e) => {
                  setThemeName(e.target.value);
                  setFormError(null);
                }}
                placeholder="e.g. Interstellar, Batman, Naruto"
                className="h-11 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="custom-theme-greeting"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Ritual Greeting (Optional)
              </label>
              <input
                id="custom-theme-greeting"
                data-testid="custom-theme-greeting-input"
                type="text"
                value={greeting}
                onChange={(e) => setGreeting(e.target.value)}
                placeholder="e.g. Do not go gentle into distraction."
                className="h-11 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="custom-theme-cta"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Focus CTA (Optional)
              </label>
              <input
                id="custom-theme-cta"
                data-testid="custom-theme-cta-input"
                type="text"
                value={focusCta}
                onChange={(e) => setFocusCta(e.target.value)}
                placeholder="e.g. Enter Gargantua Focus"
                className="h-11 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-4 border-t border-[var(--border-subtle)] pt-5">
            <label className="flex items-center gap-3 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 py-2 text-xs text-[var(--text-secondary)]">
              <input
                type="color"
                data-testid="creator-primary-hex"
                aria-label="Custom theme primary color"
                value={primaryHex}
                onChange={(e) => setPrimaryHex(e.target.value)}
                className="h-7 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
              />
              <span>
                Primary{' '}
                <strong className="ml-1 font-mono text-[var(--text-primary)]">
                  {primaryHex.toUpperCase()}
                </strong>
              </span>
            </label>

            <label className="flex items-center gap-3 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 py-2 text-xs text-[var(--text-secondary)]">
              <input
                type="color"
                data-testid="creator-secondary-hex"
                aria-label="Custom theme secondary color"
                value={secondaryHex}
                onChange={(e) => setSecondaryHex(e.target.value)}
                className="h-7 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
              />
              <span>
                Secondary{' '}
                <strong className="ml-1 font-mono text-[var(--text-primary)]">
                  {secondaryHex.toUpperCase()}
                </strong>
              </span>
            </label>

            <div className="flex flex-wrap items-center gap-2.5">
              <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--border-strong)]">
                <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {wallpaperBlob ? 'Replace Wallpaper' : 'Upload Wallpaper (Optional)'}
                </span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleWallpaperChange}
                  className="sr-only"
                />
              </label>

              {wallpaperPreviewUrl ? (
                <div className="flex items-center gap-2 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-2.5 py-1.5">
                  <img
                    src={wallpaperPreviewUrl}
                    alt="Wallpaper preview"
                    className="h-7 w-12 rounded-locus-xs object-cover"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      requestDelete({
                        title: 'Remove theme wallpaper?',
                        description: 'Remove the uploaded custom wallpaper image from this theme draft?',
                        confirmLabel: 'Remove Wallpaper',
                        onConfirm: () => setWallpaperBlob(null),
                      })
                    }
                    aria-label="Remove wallpaper"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-locus-sm text-[var(--text-muted)] hover:text-rose-600 [[data-mode=extra-dark]_&]:hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              ) : null}
            </div>
          </div>

          {/* Universe Switch Transition Image (RRR Title-Card Backdrop) */}
          <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[var(--border-subtle)] pt-5 lg:grid-cols-12 lg:items-center">
            <div className="space-y-3 lg:col-span-6">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Universe Switch Transition Image (Optional)
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                  Shown behind the StudyVibe ↔ Batchify cinematic switch
                  transition. Saved privately on this device.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]">
                  <ImageIcon className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                  <span>
                    {isProcessingTransitionImg
                      ? 'Compressing WebP...'
                      : transitionImageBlob
                        ? 'Replace Transition Image'
                        : 'Upload Transition Image (.jpg / .png / .webp)'}
                  </span>
                  <input
                    type="file"
                    data-testid="creator-transition-image-input"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={isProcessingTransitionImg}
                    onChange={(e) => void handleTransitionImageChange(e)}
                    className="sr-only"
                  />
                </label>

                {transitionImageBlob ? (
                  <button
                    type="button"
                    data-testid="creator-reset-transition-image-btn"
                    onClick={() =>
                      requestDelete({
                        title: 'Reset transition image?',
                        description: 'Remove your custom transition backdrop and restore the default theme backdrop?',
                        confirmLabel: 'Reset Image',
                        onConfirm: () => setTransitionImageBlob(null),
                      })
                    }
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] px-3 text-xs font-medium text-[var(--text-secondary)] transition hover:border-rose-500/40 hover:text-rose-600 [[data-mode=extra-dark]_&]:hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reset to Theme Default</span>
                  </button>
                ) : null}
              </div>
            </div>

            <div className="lg:col-span-6">
              <UniverseTransitionMiniPreview
                themeId="custom"
                previewBlob={transitionImageBlob}
                customPrimary={primaryHex}
                customSecondary={secondaryHex}
              />
            </div>
          </div>
        </GlassCard>

        {/* STEP 2 — Auto-Generated Copyable AI Icon Prompt (Pack 1 & Pack 2 Tabs) */}
        <GlassCard padding="lg">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                Step 2. Auto-Generated AI Icon Prompts
              </h2>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Copy Pack 1 (Core 12) and optionally Pack 2 (Extended 12) into
                your AI image generator to produce matching 4×3 sheets for{' '}
                <strong className="text-[var(--text-primary)]">
                  {themeName.trim() || 'your theme'}
                </strong>
                .
              </p>
            </div>

            <FlowButton
              type="button"
              variant="secondary"
              size="sm"
              data-testid="copy-icon-prompt-btn"
              leadingIcon={
                copiedPrompt ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600 [[data-mode=extra-dark]_&]:text-emerald-400" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )
              }
              onClick={() => void handleCopyPrompt()}
            >
              {copiedPrompt
                ? 'Copied Prompt!'
                : promptTab === 'core'
                  ? 'Copy Pack 1 Prompt'
                  : 'Copy Pack 2 Prompt'}
            </FlowButton>
          </div>

          <div
            role="tablist"
            aria-label="AI icon prompt packs"
            className="mt-4 inline-flex rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-0.5 text-xs font-medium"
          >
            <button
              type="button"
              role="tab"
              aria-selected={promptTab === 'core'}
              data-testid="prompt-tab-core"
              onClick={() => setPromptTab('core')}
              className={cn(
                'rounded-full px-3 py-1 transition-colors',
                promptTab === 'core'
                  ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              Pack 1: Core (12 Icons · 4×3)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={promptTab === 'extended'}
              data-testid="prompt-tab-extended"
              onClick={() => setPromptTab('extended')}
              className={cn(
                'rounded-full px-3 py-1 transition-colors',
                promptTab === 'extended'
                  ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              Pack 2: Extended Tools &amp; Studio (12 Icons · 4×3)
            </button>
          </div>

          <textarea
            readOnly
            rows={5}
            aria-label="Auto-generated AI icon prompt"
            data-testid="generated-icon-prompt"
            value={generatedPrompt}
            className="mt-3 w-full resize-none rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-input)] p-4 font-mono text-xs leading-relaxed text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </GlassCard>

        {/* STEP 3 — Smart Icon Uploader (.zip OR Dual 4x3 Sprite Sheets) */}
        <GlassCard padding="lg">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                Step 3. Smart Icon Uploader
              </h2>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Upload a <code className="font-mono">.zip</code> archive (up to
                24 icons) OR slice Pack 1 (Core 12) and optional Pack 2
                (Extended 12) 4×3 sheets — LOCUS strips white backgrounds
                automatically.
              </p>
            </div>
            <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
              {readyIconCount} / 24 icons ready · Core {coreIconCount}/12 + Extended {extendedIconCount}/12
            </span>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-3">
            {/* Option A: Upload .zip */}
            <label className="flex cursor-pointer flex-col items-start justify-between gap-3 rounded-locus-md border border-dashed border-[var(--border-strong)] bg-[var(--bg-pill-track)] p-5 transition hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)]">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent-primary)]">
                  <FileArchive className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    Option A — .zip Pack (Up to 24)
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    Extracts any of the 24 Core &amp; Extended icon filenames
                    (.webp / .png)
                  </p>
                </div>
              </div>
              <span className="text-xs font-medium text-[var(--accent-primary)]">
                Choose .zip archive →
              </span>
              <input
                type="file"
                data-testid="upload-zip-input"
                accept=".zip,application/zip,application/x-zip-compressed"
                onChange={(e) => void handleZipUpload(e)}
                disabled={isProcessingIcons}
                className="sr-only"
              />
            </label>

            {/* Option B1: Upload Pack 1 (Core 12) 4x3 Sprite Sheet */}
            <label className="flex cursor-pointer flex-col items-start justify-between gap-3 rounded-locus-md border border-dashed border-[var(--border-strong)] bg-[var(--bg-pill-track)] p-5 transition hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)]">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent-secondary)]">
                  <Grid2x2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    Option B1 — Pack 1 (Core 12 · 4×3)
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    Slices into the 12 Core slots with automatic white-bg
                    removal.
                  </p>
                </div>
              </div>
              <span className="text-xs font-medium text-[var(--accent-primary)]">
                Choose Pack 1 image →
              </span>
              <input
                type="file"
                data-testid="upload-spritesheet-input"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleSpriteSheetUpload(e, 'core')}
                disabled={isProcessingIcons}
                className="sr-only"
              />
            </label>

            {/* Option B2: Upload Pack 2 (Extended 12) 4x3 Sprite Sheet */}
            <label className="flex cursor-pointer flex-col items-start justify-between gap-3 rounded-locus-md border border-dashed border-[var(--border-strong)] bg-[var(--bg-pill-track)] p-5 transition hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)]">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent-primary)]">
                  <Grid2x2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    Option B2 — Pack 2 (Extended 12 · Optional)
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">
                    Slices Focus, Workspaces, Settings, StandBy, LUMI &amp;
                    Tools.
                  </p>
                </div>
              </div>
              <span className="text-xs font-medium text-[var(--accent-primary)]">
                Choose Pack 2 image →
              </span>
              <input
                type="file"
                data-testid="upload-extended-spritesheet-input"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleSpriteSheetUpload(e, 'extended')}
                disabled={isProcessingIcons}
                className="sr-only"
              />
            </label>
          </div>

          {isProcessingIcons ? (
            <div className="mt-4 flex items-center gap-2 text-xs text-[var(--accent-primary)]">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Processing icon pack locally...</span>
            </div>
          ) : null}

          {uploadStatus ? (
            <p
              role="status"
              data-testid="icon-upload-status"
              className="mt-4 text-xs font-medium text-emerald-700 [[data-mode=extra-dark]_&]:text-emerald-400"
            >
              {uploadStatus}
            </p>
          ) : null}

          {uploadError ? (
            <p role="alert" className="mt-4 text-xs font-medium text-rose-600 [[data-mode=extra-dark]_&]:text-rose-400">
              {uploadError}
            </p>
          ) : null}

          {/* Live 24-Slot Sliced Preview Grid (Core 12 + Extended 12) */}
          <div className="mt-6 border-t border-[var(--border-subtle)] pt-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                Live 24-Icon Preview (Click any slot to replace individually)
              </p>
              {readyIconCount > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setIconBlobs({});
                    setUploadStatus(null);
                  }}
                  className="text-xs text-[var(--text-muted)] hover:text-rose-600 [[data-mode=extra-dark]_&]:hover:text-rose-400"
                >
                  Clear Icons
                </button>
              ) : null}
            </div>

            <div
              data-testid="sliced-icons-preview-grid"
              className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4"
            >
              {ALL_CUSTOM_ICON_ORDER.map((slot) => {
                const previewUrl = iconPreviewUrls[slot];
                return (
                  <label
                    key={slot}
                    data-testid={`preview-slot-${slot}`}
                    title="Click to upload or replace this icon"
                    className={cn(
                      'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-locus-md border p-3.5 text-center transition hover:border-[var(--accent-primary)]',
                      previewUrl
                        ? 'border-[var(--accent-border)] bg-[var(--bg-elevated)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] opacity-75',
                    )}
                  >
                    <div className="flex h-14 w-14 items-center justify-center">
                      {previewUrl ? (
                        <img
                          src={previewUrl}
                          alt={CUSTOM_ICON_LABELS[slot]}
                          width={48}
                          height={48}
                          className="locus-icon-3d"
                          style={{ ['--icon-size' as string]: '48px' }}
                        />
                      ) : (
                        <Sparkles
                          className="h-5 w-5 text-[var(--text-muted)]"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                      {CUSTOM_ICON_LABELS[slot]}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => handleSingleSlotReplace(slot, e)}
                      className="sr-only"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        </GlassCard>

        {/* STEP 4 — Save, Activate & Share */}
        <GlassCard padding="lg">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                Step 4. Save, Activate &amp; Share
              </h2>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Saves your theme, icons, and wallpaper offline on this device
                and activates it immediately.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <FlowButton
                type="button"
                variant="secondary"
                data-testid="creator-export-zip-btn"
                disabled={isExporting || isProcessingIcons}
                leadingIcon={<Download className="h-4 w-4" aria-hidden="true" />}
                onClick={() => void handleExportZip()}
              >
                {isExporting ? 'Exporting...' : 'Export .zip'}
              </FlowButton>

              <FlowButton
                type="submit"
                variant="accent"
                data-testid="creator-save-activate-btn"
                disabled={isSaving || isProcessingIcons}
                leadingIcon={<Wand2 className="h-4 w-4" aria-hidden="true" />}
              >
                {isSaving ? 'Saving...' : 'Save & Activate Theme'}
              </FlowButton>
            </div>
          </div>

          {formError ? (
            <p role="alert" className="mt-3 text-xs font-medium text-rose-600 [[data-mode=extra-dark]_&]:text-rose-400">
              {formError}
            </p>
          ) : null}
        </GlassCard>
      </form>
      <ConfirmDeleteDialog {...dialogProps} />
    </div>
  );
}

export default ThemeCreatorPage;
