import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  FileArchive,
  Grid2x2,
  Image as ImageIcon,
  Info,
  Layers,
  Loader2,
  Palette,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  UserSquare2,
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
  buildBackgroundAndIconsPrompt,
  buildCharacterCutoutPrompt,
  buildThemeBlueprintPrompt,
  CINEMA_FX_PRESETS,
  CINEMA_MOBILE_ANCHORS,
  CINEMA_PAGE_META,
  DEFAULT_CINEMA_SCENE_RECIPE,
  extractPaletteFromIconBlobs,
  normalizeCinemaSceneRecipe,
  parseCinemaSceneRecipeInput,
  parsePastedHexPalette,
  type CinemaMobileAnchor,
  type CinemaPageKey,
  type CinemaSceneRecipe,
} from '@/theme/cinemaScene';
import {
  ALL_CUSTOM_ICON_ORDER,
  CUSTOM_ICON_LABELS,
  CUSTOM_ICON_ORDER,
  exportCustomThemeZip,
  EXTENDED_CUSTOM_ICON_ORDER,
  EXTRA_CUSTOM_ICON_ORDER,
  extractIconsFromZip,
  sliceSpriteSheetToWebpBlobs,
  slugifyThemeFilename,
  stripWhiteBackgroundFromImageBlob,
  triggerBlobDownload,
} from '@/theme/customThemeEngine';
import type { ThemeIconFileName } from '@/theme/iconRegistry';
import { playThemeSfx } from '@/theme/sfx';

const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
const TOTAL_ICON_SLOTS = ALL_CUSTOM_ICON_ORDER.length; // 28 fixed Desktop + Mobile icons

export function ThemeCreatorPage() {
  const navigate = useNavigate();
  const { edit: editId } = useSearch({ from: '/themes/create' });
  const [mobilePreview, setMobilePreview] = useState(false);
  const [tiltNotice, setTiltNotice] = useState('');
  const orientation =
    typeof DeviceOrientationEvent === 'undefined'
      ? undefined
      : (DeviceOrientationEvent as typeof DeviceOrientationEvent & {
          requestPermission?: () => Promise<string>;
        });
  const requestTilt = async () => {
    try {
      const result = await orientation?.requestPermission?.();
      setTiltNotice(
        result === 'granted'
          ? 'Tilt enabled'
          : 'Tilt unavailable. Scroll parallax is active.',
      );
    } catch {
      setTiltNotice('Tilt unavailable. Scroll parallax is active.');
    }
  };
  const sfxOn = useThemeStore((s) => s.sfxOn);
  const customThemes = useThemeStore((s) => s.customThemes);
  const customThemesLoaded = useThemeStore((s) => s.customThemesLoaded);
  const loadCustomThemes = useThemeStore((s) => s.loadCustomThemes);
  const saveAndActivateCustomTheme = useThemeStore(
    (s) => s.saveAndActivateCustomTheme,
  );

  // Edit-existing-theme support
  const [editingThemeId, setEditingThemeId] = useState<string | null>(null);
  const [editingCreatedAt, setEditingCreatedAt] = useState<number | null>(null);

  // Step 1 — Identity Only (colors moved AFTER the AI Prompt!)
  const [themeName, setThemeName] = useState('');
  const [themeDescription, setThemeDescription] = useState('');
  const [greeting, setGreeting] = useState('');
  const [focusCta, setFocusCta] = useState('');

  // Step 2 — 3 Dedicated AI Prompts (NO seed HEX colors injected)
  const [promptTab, setPromptTab] = useState<'blueprint' | 'bg-icons' | 'character'>(
    'blueprint',
  );
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  // Step 3 — Palette & Colors (Chosen AFTER the AI Prompt)
  const [primaryHex, setPrimaryHex] = useState('#38BDF8');
  const [secondaryHex, setSecondaryHex] = useState('#F59E0B');
  const [pasteHexInput, setPasteHexInput] = useState('');
  const [paletteStatus, setPaletteStatus] = useState<string | null>(null);
  const [isExtractingColors, setIsExtractingColors] = useState(false);

  // Step 4 — Cinema Theme Engine (2-Layer Depth Parallax + JSON FX + Transition)
  const [wallpaperBlob, setWallpaperBlob] = useState<Blob | null>(null);
  const [wallpaperPreviewUrl, setWallpaperPreviewUrl] = useState<string | null>(
    null,
  );
  const [characterBlob, setCharacterBlob] = useState<Blob | null>(null);
  const [characterPreviewUrl, setCharacterPreviewUrl] = useState<string | null>(
    null,
  );
  const [autoStripCharacterWhiteBg, setAutoStripCharacterWhiteBg] = useState(true);
  const [isProcessingCharacter, setIsProcessingCharacter] = useState(false);
  const [sceneRecipe, setSceneRecipe] = useState<CinemaSceneRecipe>(() => ({
    ...DEFAULT_CINEMA_SCENE_RECIPE,
    pageVisibility: { ...DEFAULT_CINEMA_SCENE_RECIPE.pageVisibility },
  }));
  const [recipeJsonInput, setRecipeJsonInput] = useState('');
  const [recipeStatus, setRecipeStatus] = useState<string | null>(null);
  const [recipeError, setRecipeError] = useState<string | null>(null);

  const [transitionImageBlob, setTransitionImageBlob] = useState<Blob | null>(
    null,
  );
  const [isProcessingTransitionImg, setIsProcessingTransitionImg] =
    useState(false);

  // Step 5 — Smart 28-Icon & Bundle Uploader
  const [iconBlobs, setIconBlobs] = useState<
    Partial<Record<ThemeIconFileName, Blob>>
  >({});
  const [iconPreviewUrls, setIconPreviewUrls] = useState<
    Partial<Record<ThemeIconFileName, string>>
  >({});
  const [isProcessingIcons, setIsProcessingIcons] = useState(false);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Step 6 — Save / Export
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    if (!customThemesLoaded) {
      void loadCustomThemes();
    }
  }, [customThemesLoaded, loadCustomThemes]);

  const loadThemeIntoEditor = (record: CustomThemeRecord) => {
    setEditingThemeId(record.id);
    setEditingCreatedAt(record.createdAt);
    setThemeName(record.name);
    setThemeDescription(record.description ?? '');
    setPrimaryHex(record.primaryHex);
    setSecondaryHex(record.secondaryHex);
    setGreeting(record.greeting ?? '');
    setFocusCta(record.focusCta ?? '');
    setIconBlobs({ ...record.icons });
    setWallpaperBlob(record.wallpaperBlob ?? null);
    setCharacterBlob(record.characterBlob ?? null);
    setTransitionImageBlob(record.transitionImageBlob ?? null);
    const normalizedRecipe = normalizeCinemaSceneRecipe(
      record.sceneRecipe,
      record.primaryHex,
      record.secondaryHex,
    );
    setSceneRecipe(normalizedRecipe);
    setRecipeJsonInput(JSON.stringify(normalizedRecipe, null, 2));
    setFormError(null);
    setPaletteStatus(`Loaded "${record.name}" for editing.`);
  };

  const resetToNewTheme = () => {
    setEditingThemeId(null);
    setEditingCreatedAt(null);
    setThemeName('');
    setThemeDescription('');
    setPrimaryHex('#38BDF8');
    setSecondaryHex('#F59E0B');
    setGreeting('');
    setFocusCta('');
    setIconBlobs({});
    setWallpaperBlob(null);
    setCharacterBlob(null);
    setTransitionImageBlob(null);
    setSceneRecipe({
      ...DEFAULT_CINEMA_SCENE_RECIPE,
      pageVisibility: { ...DEFAULT_CINEMA_SCENE_RECIPE.pageVisibility },
    });
    setRecipeJsonInput('');
    setPaletteStatus(null);
    setRecipeStatus(null);
    setRecipeError(null);
    setUploadStatus(null);
    setFormError(null);
  };

  // Auto-load ?edit=<themeId> when navigated from Settings
  useEffect(() => {
    if (!customThemesLoaded || typeof window === 'undefined') return;
    if (!editId || editingThemeId === editId) return;
    const match = customThemes.find((t) => t.id === editId);
    if (match) {
      loadThemeIntoEditor(match);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customThemesLoaded, customThemes, editId]);

  // Manage preview object URLs cleanly across all 28 slots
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

  useEffect(() => {
    if (!characterBlob) {
      setCharacterPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(characterBlob);
    setCharacterPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [characterBlob]);

  // 3 Dedicated AI Prompts (NO primaryHex/secondaryHex dependency — AI picks freely)
  const blueprintPrompt = useMemo(
    () => buildThemeBlueprintPrompt(themeName, themeDescription),
    [themeName, themeDescription],
  );
  const bgAndIconsPrompt = useMemo(
    () => buildBackgroundAndIconsPrompt(themeName, themeDescription),
    [themeName, themeDescription],
  );
  const characterPrompt = useMemo(
    () => buildCharacterCutoutPrompt(themeName, themeDescription),
    [themeName, themeDescription],
  );
  const generatedPrompt =
    promptTab === 'blueprint'
      ? blueprintPrompt
      : promptTab === 'bg-icons'
        ? bgAndIconsPrompt
        : characterPrompt;

  const coreIconCount = useMemo(
    () => CUSTOM_ICON_ORDER.filter((slot) => Boolean(iconBlobs[slot])).length,
    [iconBlobs],
  );
  const extendedIconCount = useMemo(
    () =>
      EXTENDED_CUSTOM_ICON_ORDER.filter((slot) => Boolean(iconBlobs[slot])).length,
    [iconBlobs],
  );
  const extraIconCount = useMemo(
    () =>
      EXTRA_CUSTOM_ICON_ORDER.filter((slot) => Boolean(iconBlobs[slot])).length,
    [iconBlobs],
  );
  const readyIconCount = coreIconCount + extendedIconCount + extraIconCount;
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

  const handleApplyPastedHex = () => {
    const parsed = parsePastedHexPalette(pasteHexInput);
    if (!parsed || !parsed.primaryHex) {
      setPaletteStatus('No valid #RRGGBB hex codes found. Example: #38BDF8, #F59E0B');
      return;
    }
    setPrimaryHex(parsed.primaryHex);
    if (parsed.secondaryHex) setSecondaryHex(parsed.secondaryHex);
    setSceneRecipe((prev) => ({
      ...prev,
      fxColor: parsed.primaryHex!,
      fxSecondaryColor: parsed.secondaryHex ?? prev.fxSecondaryColor,
      tintHex: parsed.tintHex ?? prev.tintHex,
    }));
    setPaletteStatus(
      `Applied ${parsed.primaryHex}${parsed.secondaryHex ? ` & ${parsed.secondaryHex}` : ''}.`,
    );
    playThemeSfx('custom', 'tap', sfxOn);
  };

  const handleExtractColorsFromIcons = async () => {
    const blobs = Object.values(iconBlobs).filter((b): b is Blob => Boolean(b));
    if (blobs.length === 0) {
      setPaletteStatus('Upload at least one icon or sprite sheet in Step 5 first to extract colors.');
      return;
    }
    setIsExtractingColors(true);
    setPaletteStatus(null);
    try {
      const extracted = await extractPaletteFromIconBlobs(blobs);
      if (!extracted) {
        setPaletteStatus('Icons were too monochrome to extract vibrant accents.');
        return;
      }
      setPrimaryHex(extracted.primaryHex);
      setSecondaryHex(extracted.secondaryHex);
      setSceneRecipe((prev) => ({
        ...prev,
        fxColor: extracted.primaryHex,
        fxSecondaryColor: extracted.secondaryHex,
      }));
      setPaletteStatus(
        `Extracted ${extracted.primaryHex} & ${extracted.secondaryHex} locally from your icons.`,
      );
      playThemeSfx('custom', 'complete', sfxOn);
    } finally {
      setIsExtractingColors(false);
    }
  };

  const handleApplySceneRecipeJson = () => {
    const result = parseCinemaSceneRecipeInput(
      recipeJsonInput,
      primaryHex,
      secondaryHex,
    );
    if (!result.recipe) {
      setRecipeError(result.error ?? 'Invalid JSON scene recipe.');
      setRecipeStatus(null);
      return;
    }
    setSceneRecipe(result.recipe);
    if (result.primaryHex) setPrimaryHex(result.primaryHex);
    if (result.secondaryHex) setSecondaryHex(result.secondaryHex);
    if (result.ritualGreeting) setGreeting(result.ritualGreeting);
    if (result.focusCta) setFocusCta(result.focusCta);
    setRecipeError(null);
    const appliedExtras = [
      result.primaryHex ? 'palette' : null,
      result.ritualGreeting ? 'greeting' : null,
      result.focusCta ? 'CTA' : null,
    ].filter(Boolean);
    setRecipeStatus(
      `Applied Cinema Scene Recipe (${result.recipe.fx} FX · parallax ${result.recipe.parallaxStrength}px${appliedExtras.length > 0 ? ` · synced ${appliedExtras.join(', ')}` : ''}).`,
    );
    playThemeSfx('custom', 'complete', sfxOn);
  };

  const handleWallpaperChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Backdrop must be a PNG, JPG, or WebP image.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setFormError('Backdrop exceeds the 50 MB file size cap.');
      return;
    }
    setFormError(null);
    setWallpaperBlob(file);
  };

  const handleCharacterChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Character cutout must be a PNG, JPG, or WebP image.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setFormError('Character image exceeds the 50 MB file size cap.');
      return;
    }
    setFormError(null);
    if (!autoStripCharacterWhiteBg) {
      setCharacterBlob(file);
      return;
    }
    setIsProcessingCharacter(true);
    try {
      const cleaned = await stripWhiteBackgroundFromImageBlob(file);
      setCharacterBlob(cleaned);
      playThemeSfx('custom', 'tap', sfxOn);
    } catch {
      setCharacterBlob(file);
    } finally {
      setIsProcessingCharacter(false);
    }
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
      const hasAnyData =
        extracted.matchedCount > 0 ||
        Boolean(extracted.manifest) ||
        Boolean(extracted.wallpaperBlob) ||
        Boolean(extracted.transitionImageBlob) ||
        Boolean(extracted.characterBlob) ||
        Boolean(extracted.sceneRecipe);

      if (!hasAnyData) {
        setUploadError(
          'No matching LOCUS theme files found in the archive. Include .locus-theme manifest, scene.json, backdrop, character, or icons.',
        );
      } else {
        if (extracted.matchedCount > 0) {
          setIconBlobs((prev) => ({ ...prev, ...extracted.icons }));
        }
        if (extracted.manifest) {
          if (extracted.manifest.name) setThemeName(extracted.manifest.name);
          if (extracted.manifest.description) {
            setThemeDescription(extracted.manifest.description);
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
          if (extracted.manifest.greeting) {
            setGreeting(extracted.manifest.greeting);
          }
          if (extracted.manifest.focusCta) {
            setFocusCta(extracted.manifest.focusCta);
          }
        }
        if (extracted.wallpaperBlob) {
          setWallpaperBlob(extracted.wallpaperBlob);
        }
        if (extracted.transitionImageBlob) setTransitionImageBlob(extracted.transitionImageBlob);
        if (extracted.characterBlob) {
          setCharacterBlob(extracted.characterBlob);
        }
        if (extracted.sceneRecipe) {
          setSceneRecipe(extracted.sceneRecipe);
          setRecipeJsonInput(JSON.stringify(extracted.sceneRecipe, null, 2));
        }
        const parts: string[] = [];
        if (extracted.matchedCount > 0) parts.push(`${extracted.matchedCount} icons`);
        if (extracted.wallpaperBlob) parts.push('backdrop');
        if (extracted.characterBlob) parts.push('character cutout');
        if (extracted.sceneRecipe) parts.push(`${extracted.sceneRecipe.fx} FX scene`);
        setUploadStatus(
          `Imported ${parts.join(', ') || 'theme metadata'} from ${file.name}.`,
        );
        playThemeSfx('custom', 'complete', sfxOn);
      }
    } catch {
      setUploadError(
        'Could not read the uploaded .locus-theme / .zip file. Ensure it is a valid archive.',
      );
    } finally {
      setIsProcessingIcons(false);
    }
  };

  const handleSpriteSheetUpload = async (
    event: ChangeEvent<HTMLInputElement>,
    pack: 'core' | 'extended' | 'extra' = 'core',
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setUploadError('Please upload a PNG, JPG, or WebP sprite sheet.');
      return;
    }

    setIsProcessingIcons(true);
    setUploadError(null);
    setUploadStatus(null);

    try {
      const slotOrder =
        pack === 'extended'
          ? EXTENDED_CUSTOM_ICON_ORDER
          : pack === 'extra'
            ? EXTRA_CUSTOM_ICON_ORDER
            : CUSTOM_ICON_ORDER;
      const cols = pack === 'extra' ? 2 : 4;
      const rows = pack === 'extra' ? 2 : 3;
      const sliced = await sliceSpriteSheetToWebpBlobs(file, slotOrder, cols, rows);
      setIconBlobs((prev) => ({ ...prev, ...sliced }));
      const packLabel =
        pack === 'extended'
          ? '12 Pack 2 (Extended)'
          : pack === 'extra'
            ? '4 Pack 3 (Desktop/Mobile Extras)'
            : '12 Pack 1 (Core)';
      setUploadStatus(
        `Sliced ${file.name} into ${packLabel} transparent 128×128 WebP icons with white background stripped.`,
      );
      playThemeSfx('custom', 'complete', sfxOn);
    } catch {
      setUploadError(
        'Could not process the sprite sheet image. Try a standard PNG, JPG, or WebP.',
      );
    } finally {
      setIsProcessingIcons(false);
    }
  };

  const handleSingleSlotReplace = async (
    slot: ThemeIconFileName,
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    try {
      const cleaned = await stripWhiteBackgroundFromImageBlob(file, 256);
      setIconBlobs((prev) => ({ ...prev, [slot]: cleaned }));
    } catch {
      setIconBlobs((prev) => ({ ...prev, [slot]: file }));
    }
  };

  const togglePageVisibility = (key: CinemaPageKey) => {
    setSceneRecipe((prev) => ({
      ...prev,
      pageVisibility: {
        ...prev.pageVisibility,
        [key]: !prev.pageVisibility[key],
      },
    }));
  };

  const buildDraftRecord = (): CustomThemeRecord => {
    const now = Date.now();
    const id =
      editingThemeId ??
      (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `user-theme-${crypto.randomUUID()}`
        : `user-theme-${now.toString(36)}`);
    return {
      id,
      name: themeName.trim(),
      description: themeDescription.trim() || undefined,
      primaryHex: primaryHex.toUpperCase(),
      secondaryHex: secondaryHex.toUpperCase(),
      greeting: greeting.trim() || undefined,
      focusCta: focusCta.trim() || undefined,
      icons: { ...iconBlobs },
      wallpaperBlob: wallpaperBlob ?? null,
      characterBlob: characterBlob ?? null,
      sceneRecipe: normalizeCinemaSceneRecipe(sceneRecipe, primaryHex, secondaryHex),
      transitionImageBlob: transitionImageBlob ?? null,
      createdAt: editingCreatedAt ?? now,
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
    } catch (error) {
      setFormError(
        error instanceof Error
          ? 'Could not save theme. ' + error.message
          : 'Could not save theme. Check available device storage.',
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleExportBundle = async () => {
    if (!themeName.trim()) {
      setFormError('Enter a theme name before exporting a .locus-theme bundle.');
      return;
    }
    setFormError(null);
    setIsExporting(true);
    try {
      const record = buildDraftRecord();
      const zipBlob = await exportCustomThemeZip(record);
      triggerBlobDownload(
        zipBlob,
        `${slugifyThemeFilename(record.name)}.locus-theme`,
      );
      playThemeSfx('custom', 'tap', sfxOn);
    } catch {
      setFormError('Could not package theme into a .locus-theme bundle.');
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
              {editingThemeId ? `Edit "${themeName || 'Theme'}"` : 'Cinema Theme Studio'}
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-[var(--text-secondary)]">
              Build or edit custom LOCUS themes with 2-layer depth parallax,
              lightweight JSON FX, authentic palettes, and all {TOTAL_ICON_SLOTS} Desktop &amp; Mobile
              character icons saved offline.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {editingThemeId ? (
            <FlowButton
              type="button"
              variant="secondary"
              size="sm"
              leadingIcon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={resetToNewTheme}
            >
              New Theme
            </FlowButton>
          ) : null}
          <TelemetryBadge
            label="Icons ready"
            value={`${readyIconCount} / ${TOTAL_ICON_SLOTS}`}
            accent={readyIconCount === TOTAL_ICON_SLOTS || coreIconCount === 12}
          />
        </div>
      </header>

      {/* Edit Saved Themes Picker Strip */}
      {customThemes.length > 0 ? (
        <div
          data-testid="saved-themes-edit-strip"
          className="flex flex-wrap items-center gap-2 rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3"
        >
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-muted)]">
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
            Edit saved theme:
          </span>
          {customThemes.map((t) => {
            const active = editingThemeId === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => loadThemeIntoEditor(t)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition',
                  active
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                )}
              >
                <span
                  className="h-2.5 w-2.5 rounded-full border border-white/25"
                  style={{ backgroundColor: t.primaryHex }}
                />
                <span>{t.name}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      <form onSubmit={(e) => void handleSaveAndActivate(e)} className="space-y-8">
        {/* STEP 1 — Theme Identity Only (NO colors yet so AI chooses freely) */}
        <GlassCard padding="lg">
          <div>
            <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
              Step 1. Theme Identity &amp; Vibe
            </h2>
            <p className="mt-1 text-xs text-[var(--text-muted)]">
              Name your universe and describe its mood. These feed directly into the 3 AI prompts below — you&apos;ll choose or apply colors in Step 3 after the AI responds.
            </p>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                placeholder="e.g. Interstellar, Batman, Spider-Verse, Ghibli, One Piece"
                className="h-11 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="custom-theme-description"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Theme Vibe / Description (Feeds all 3 AI Prompts)
              </label>
              <input
                id="custom-theme-description"
                data-testid="custom-theme-description-input"
                type="text"
                value={themeDescription}
                onChange={(e) => setThemeDescription(e.target.value)}
                placeholder="e.g. Cosmic black hole horizon with warm amber dust and calm deep space"
                className="h-11 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="custom-theme-greeting"
                className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]"
              >
                Ritual Greeting (Optional — or auto-filled from JSON)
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
                Focus CTA (Optional — or auto-filled from JSON)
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
        </GlassCard>

        {/* STEP 2 — 3 Dedicated AI Prompts (NO hardcoded colors) */}
        <GlassCard padding="lg">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                Step 2. AI Prompts (3 Dedicated Sections)
              </h2>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Use these 3 focused prompts in Gemini, ChatGPT, or Claude for{' '}
                <strong className="text-[var(--text-primary)]">
                  {themeName.trim() || 'your theme'}
                </strong>
                . Every icon weaves in stylized characters with 28 unique silhouettes and lets the AI pick authentic colors.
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
                : promptTab === 'blueprint'
                  ? 'Copy Blueprint Prompt'
                  : promptTab === 'bg-icons'
                    ? 'Copy Background & Icons Prompt'
                    : 'Copy Character PNG Prompt'}
            </FlowButton>
          </div>

          <div
            role="tablist"
            aria-label="Dedicated AI theme prompts"
            className="mt-4 inline-flex flex-wrap gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] p-0.5 text-xs font-medium"
          >
            <button
              type="button"
              role="tab"
              aria-selected={promptTab === 'blueprint'}
              data-testid="prompt-tab-blueprint"
              onClick={() => setPromptTab('blueprint')}
              className={cn(
                'rounded-full px-3 py-1 transition-colors',
                promptTab === 'blueprint'
                  ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              1. Theme Blueprint (3 Sections)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={promptTab === 'bg-icons'}
              data-testid="prompt-tab-bg-icons"
              onClick={() => setPromptTab('bg-icons')}
              className={cn(
                'rounded-full px-3 py-1 transition-colors',
                promptTab === 'bg-icons'
                  ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              2. Background &amp; Icons Prompt
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={promptTab === 'character'}
              data-testid="prompt-tab-character"
              onClick={() => setPromptTab('character')}
              className={cn(
                'rounded-full px-3 py-1 transition-colors',
                promptTab === 'character'
                  ? 'bg-[var(--accent-soft)] font-semibold text-[var(--accent-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              )}
            >
              3. Character Cutout PNG Prompt
            </button>
          </div>

          <textarea
            readOnly
            rows={11}
            aria-label="Auto-generated AI theme prompt"
            data-testid="generated-icon-prompt"
            value={generatedPrompt}
            className="mt-3 w-full resize-y rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-input)] p-4 font-mono text-xs leading-relaxed text-[var(--text-secondary)] focus:border-[var(--accent-primary)] focus:outline-none"
          />
        </GlassCard>

        {/* STEP 3 — Palette & Colors (AFTER the AI Prompt) */}
        <GlassCard padding="lg">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                Step 3. Palette &amp; Colors
              </h2>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Paste the HEX colors your AI returned, pick them manually, or auto-extract them directly from your uploaded icons.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5" aria-hidden="true">
              <span
                className="h-5 w-10 rounded-full border border-white/20"
                style={{ backgroundColor: primaryHex }}
              />
              <span
                className="h-3.5 w-3.5 rounded-full border border-white/20"
                style={{ backgroundColor: secondaryHex }}
              />
            </span>
          </div>

          <div className="mt-5 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-3 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 py-2 text-xs text-[var(--text-secondary)]">
                <input
                  type="color"
                  data-testid="creator-primary-hex"
                  aria-label="Custom theme primary color"
                  value={primaryHex}
                  onChange={(e) => {
                    setPrimaryHex(e.target.value);
                    setSceneRecipe((prev) => ({
                      ...prev,
                      fxColor: e.target.value.toUpperCase(),
                    }));
                  }}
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
                  onChange={(e) => {
                    setSecondaryHex(e.target.value);
                    setSceneRecipe((prev) => ({
                      ...prev,
                      fxSecondaryColor: e.target.value.toUpperCase(),
                    }));
                  }}
                  className="h-7 w-7 cursor-pointer rounded border-0 bg-transparent p-0"
                />
                <span>
                  Secondary{' '}
                  <strong className="ml-1 font-mono text-[var(--text-primary)]">
                    {secondaryHex.toUpperCase()}
                  </strong>
                </span>
              </label>

              <FlowButton
                type="button"
                variant="secondary"
                size="sm"
                data-testid="extract-palette-from-icons-btn"
                disabled={isExtractingColors || readyIconCount === 0}
                leadingIcon={<Palette className="h-3.5 w-3.5" aria-hidden="true" />}
                onClick={() => void handleExtractColorsFromIcons()}
              >
                {isExtractingColors ? 'Extracting...' : 'Extract from Icons'}
              </FlowButton>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                data-testid="paste-hex-palette-input"
                value={pasteHexInput}
                onChange={(e) => setPasteHexInput(e.target.value)}
                placeholder="Paste HEX codes from AI (e.g. #E5A93C, #F97316, #070606)"
                className="h-9 min-w-[220px] flex-1 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
              <FlowButton
                type="button"
                variant="secondary"
                size="sm"
                data-testid="apply-pasted-hex-btn"
                onClick={handleApplyPastedHex}
              >
                Apply HEX
              </FlowButton>
            </div>

            {paletteStatus ? (
              <p className="text-xs font-medium text-[var(--accent-primary)]">
                {paletteStatus}
              </p>
            ) : null}
          </div>
        </GlassCard>

        {/* STEP 4 — Cinema Theme Engine (Scenery, Character Cutout, Transition & JSON FX) */}
        <GlassCard padding="lg">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="inline-flex items-center gap-2 font-display text-xl font-semibold text-[var(--text-primary)]">
                <Layers className="h-5 w-5 text-[var(--accent-primary)]" aria-hidden="true" />
                <span>Step 4. Cinema Scenery, Character Cutout &amp; JSON FX</span>
              </h2>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Upload your Base Scene Backdrop, optional Character Cutout PNG, Universe Switch Transition artwork, and paste your JSON Scene Recipe.
              </p>
            </div>
          </div>

          {/* Transparent Real-Asset & Character Upload Tip */}
          <div className="mt-4 flex items-start gap-2.5 rounded-locus-md border border-[var(--accent-border)] bg-[var(--accent-soft)]/50 px-3.5 py-2.5 text-xs text-[var(--text-secondary)]">
            <Info
              className="mt-0.5 h-4 w-4 shrink-0 text-[var(--accent-primary)]"
              aria-hidden="true"
            />
            <p className="leading-relaxed">
              <strong className="font-semibold text-[var(--text-primary)]">
                Pro Tip — Use Real Movie/Anime Assets Anytime:
              </strong>{' '}
              AI generators sometimes block real actors or copyrighted faces. For the exact authentic vibe, you can directly upload your own real movie/anime wallpaper as the Base Backdrop or Transition Image, upload real character PNG cutouts (or character stickers/emojis) into the Character Cutout slot below, and click any individual icon slot in Step 5 to assign a custom character cutout.
            </p>
          </div>

          {/* Uploads + Live 2-Layer Preview */}
          <div className="mt-5 grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="space-y-3 lg:col-span-5">
              {/* Layer 1: Backdrop */}
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]">
                  <ImageIcon className="h-3.5 w-3.5 text-[var(--accent-primary)]" aria-hidden="true" />
                  <span>
                    {wallpaperBlob ? 'Replace Base Backdrop' : 'Upload Base Scene Backdrop'}
                  </span>
                  <input
                    type="file"
                    data-testid="cinema-backdrop-input"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleWallpaperChange}
                    className="sr-only min-w-0 max-w-px"
                  />
                </label>
                {wallpaperBlob ? (
                  <button
                    type="button"
                    aria-label="Remove backdrop"
                    onClick={() => setWallpaperBlob(null)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>

              {/* Layer 2: Character Cutout PNG with Auto White-BG Strip */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3.5 py-2 text-xs font-medium text-[var(--text-primary)] transition hover:border-[var(--accent-primary)]">
                    {isProcessingCharacter ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--accent-secondary)]" aria-hidden="true" />
                    ) : (
                      <UserSquare2 className="h-3.5 w-3.5 text-[var(--accent-secondary)]" aria-hidden="true" />
                    )}
                    <span>
                      {isProcessingCharacter
                        ? 'Stripping white background...'
                        : characterBlob
                          ? 'Replace Character Cutout'
                          : 'Upload Character Cutout PNG (Optional)'}
                    </span>
                    <input
                      type="file"
                      data-testid="cinema-character-input"
                      accept="image/png,image/jpeg,image/webp"
                      disabled={isProcessingCharacter}
                      onChange={(e) => void handleCharacterChange(e)}
                      className="sr-only min-w-0 max-w-px"
                    />
                  </label>
                  {characterBlob ? (
                    <button
                      type="button"
                      aria-label="Remove character cutout"
                      onClick={() => setCharacterBlob(null)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : null}
                </div>

                <label className="flex cursor-pointer items-center gap-2 text-[11px] text-[var(--text-muted)]">
                  <input
                    type="checkbox"
                    checked={autoStripCharacterWhiteBg}
                    onChange={(e) => setAutoStripCharacterWhiteBg(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[var(--accent-primary)]"
                  />
                  <span>Auto-remove #FFFFFF white background on upload (recommended for AI PNGs)</span>
                </label>
              </div>

              {/* Desktop Cursor Companion Size & Mobile Corner Anchor */}
              <div className="grid grid-cols-1 gap-2.5 pt-1 sm:grid-cols-2">
                <div>
                  <div className="mb-1 flex items-center justify-between text-[11px] font-medium text-[var(--text-muted)]">
                    <span>Desktop Cursor Companion Size</span>
                    <span className="font-mono text-[var(--text-primary)]">
                      {Math.round(Math.max(32, Math.min(64, 44 * sceneRecipe.characterScale)))}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.73}
                    max={1.45}
                    step={0.05}
                    value={sceneRecipe.characterScale}
                    onChange={(e) =>
                      setSceneRecipe((prev) => ({
                        ...prev,
                        characterScale: Number(e.target.value),
                      }))
                    }
                    className="h-9 w-full cursor-pointer accent-[var(--accent-primary)]"
                    aria-label="Desktop cursor companion size"
                  />
                  <p className="text-[10px] leading-snug text-[var(--text-muted)]">
                    Follows your mouse on desktop and jumps with sparkles on wins.
                  </p>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]">
                    Mobile Corner Companion
                  </label>
                  <select
                    value={sceneRecipe.characterMobileAnchor}
                    onChange={(e) =>
                      setSceneRecipe((prev) => ({
                        ...prev,
                        characterMobileAnchor: e.target.value as CinemaMobileAnchor,
                      }))
                    }
                    className="h-9 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 text-xs text-[var(--text-primary)]"
                  >
                    {CINEMA_MOBILE_ANCHORS.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-[10px] leading-snug text-[var(--text-muted)]">
                    Compact corner buddy on touch devices (no cursor chase).
                  </p>
                </div>
              </div>

              {/* Mobile Tilt Toggle */}
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-pill-track)] px-3 py-2 text-xs">
                <span className="font-medium text-[var(--text-primary)]">
                  Mobile Tilt Parallax (Auto-off in Battery Saver)
                </span>
                <input
                  type="checkbox"
                  checked={sceneRecipe.mobileTiltEnabled}
                  onChange={(e) =>
                    setSceneRecipe((prev) => ({
                      ...prev,
                      mobileTiltEnabled: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-[var(--accent-primary)]"
                />
              </label>
            </div>

            {/* Live 2-Layer Mini Stage Preview */}
            <div className="min-w-0 lg:col-span-7">
              <div className="mb-2 flex flex-wrap items-center justify-end gap-2 text-xs">
                {sceneRecipe.mobileTiltEnabled && orientation?.requestPermission && (
                  <button
                    type="button"
                    onClick={() => void requestTilt()}
                    className="min-h-10 px-3 text-[var(--accent-primary)]"
                  >
                    Allow tilt
                  </button>
                )}
                <span role="status">{tiltNotice}</span>
                {['Desktop', 'Mobile'].map((label, i) => (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={mobilePreview === Boolean(i)}
                    onClick={() => setMobilePreview(Boolean(i))}
                    className="min-h-10 rounded-full border border-[var(--border-subtle)] px-4 font-medium aria-pressed:bg-[var(--accent-soft)] aria-pressed:text-[var(--accent-primary)]"
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div
                style={{ maxWidth: mobilePreview ? 220 : undefined, marginInline: 'auto' }}
                data-testid="cinema-live-stage-preview"
                className="relative h-48 w-full overflow-hidden rounded-locus-md border border-[var(--border-subtle)] bg-[#080A12] sm:h-56"
              >
                {wallpaperPreviewUrl ? (
                  <img
                    src={wallpaperPreviewUrl}
                    alt="Cinema backdrop preview"
                    className="absolute inset-0 h-full w-full object-cover"
                  />
                ) : (
                  <div
                    className="absolute inset-0"
                    style={{
                      background: `radial-gradient(80% 80% at 80% 20%, ${primaryHex}33, transparent 60%), linear-gradient(145deg, #070911, #101524)`,
                    }}
                  />
                )}
                <div
                  className="absolute inset-0"
                  style={{
                    backgroundColor: sceneRecipe.tintHex,
                    opacity: wallpaperPreviewUrl ? sceneRecipe.scrimOpacity : 0.25,
                  }}
                />
                {characterPreviewUrl ? (
                  <img
                    src={characterPreviewUrl}
                    alt="Character companion preview"
                    className={cn(
                      'absolute object-contain drop-shadow-2xl',
                      mobilePreview
                        ? {
                            hidden: 'hidden',
                            'bottom-right': 'bottom-1 right-2 w-auto',
                            'top-right': 'top-1 right-2 w-auto',
                            'bottom-center': 'bottom-1 left-1/2 -translate-x-1/2 w-auto',
                          }[sceneRecipe.characterMobileAnchor]
                        : 'right-8 top-1/2 -translate-y-1/2 z-20',
                    )}
                    style={
                      mobilePreview
                        ? {
                            height: `${Math.min(46, 36 * sceneRecipe.characterScale)}%`,
                            opacity: sceneRecipe.characterOpacity,
                          }
                        : {
                            width: `${Math.round(Math.max(32, Math.min(64, 44 * sceneRecipe.characterScale)))}px`,
                            height: `${Math.round(Math.max(32, Math.min(64, 44 * sceneRecipe.characterScale)))}px`,
                            opacity: sceneRecipe.characterOpacity,
                          }
                    }
                  />
                ) : null}
                <div className="relative z-10 flex h-full flex-col justify-between p-4">
                  <span className="inline-flex w-fit items-center gap-1.5 rounded-full border border-white/15 bg-black/45 px-2.5 py-1 text-[11px] font-medium text-white">
                    FX: <strong className="uppercase">{sceneRecipe.fx}</strong> · Parallax{' '}
                    {sceneRecipe.parallaxStrength}px
                  </span>
                  <div className="max-w-[65%] rounded-locus-sm border border-white/15 bg-black/45 px-3 py-2 text-white">
                    <p className="text-xs font-semibold">
                      {themeName.trim() || 'Live Cinema Preview'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-white/75">
                      {greeting.trim() || 'Calm contrast scrim keeps every card readable.'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Universe Switch Transition Image */}
          <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[var(--border-subtle)] pt-5 lg:grid-cols-12 lg:items-center">
            <div className="space-y-3 lg:col-span-6">
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                  Universe Switch Transition Image (Optional)
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                  Shown behind the StudyVibe ↔ Batchify switch transition. Upload an AI backdrop or your own movie still.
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
                        : 'Upload Transition Image'}
                  </span>
                  <input
                    type="file"
                    data-testid="creator-transition-image-input"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={isProcessingTransitionImg}
                    onChange={(e) => void handleTransitionImageChange(e)}
                    className="sr-only min-w-0 max-w-px"
                  />
                </label>

                {transitionImageBlob ? (
                  <button
                    type="button"
                    data-testid="creator-reset-transition-image-btn"
                    onClick={() =>
                      requestDelete({
                        title: 'Reset transition image?',
                        description:
                          'Remove your custom transition backdrop and restore the default theme backdrop?',
                        confirmLabel: 'Reset Image',
                        onConfirm: () => setTransitionImageBlob(null),
                      })
                    }
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-locus-sm border border-[var(--border-subtle)] px-3 text-xs font-medium text-[var(--text-secondary)] transition hover:border-rose-500/40 hover:text-rose-600 [[data-mode=extra-dark]_&]:hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reset</span>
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

          {/* Ambient FX Preset Pills */}
          <div className="mt-5 border-t border-[var(--border-subtle)] pt-4">
            <p className="mb-2 text-xs font-medium text-[var(--text-secondary)]">
              Ambient 2D Canvas FX Preset
            </p>
            <div className="flex flex-wrap gap-1.5">
              {CINEMA_FX_PRESETS.map((preset) => {
                const active = sceneRecipe.fx === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`cinema-fx-${preset.id}`}
                    onClick={() =>
                      setSceneRecipe((prev) => ({ ...prev, fx: preset.id }))
                    }
                    className={cn(
                      'rounded-full border px-3 py-1 text-xs font-medium transition',
                      active
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Paste JSON Scene Recipe */}
          <div className="mt-5 border-t border-[var(--border-subtle)] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="cinema-recipe-json"
                className="text-xs font-medium text-[var(--text-secondary)]"
              >
                Paste AI JSON Scene Recipe (~20 lines — also syncs HEX, Greeting &amp; CTA)
              </label>
              <FlowButton
                type="button"
                variant="secondary"
                size="sm"
                data-testid="apply-scene-recipe-btn"
                onClick={handleApplySceneRecipeJson}
              >
                Apply JSON Recipe
              </FlowButton>
            </div>
            <textarea
              id="cinema-recipe-json"
              data-testid="cinema-recipe-json-input"
              rows={5}
              value={recipeJsonInput}
              onChange={(e) => setRecipeJsonInput(e.target.value)}
              placeholder='Paste the JSON block from Section 3 of your AI response here (e.g. { "fx": "embers", "primaryHex": "#F59E0B", "ritualGreeting": "...", ... })'
              className="mt-2 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
            {recipeStatus ? (
              <p className="mt-1.5 text-xs font-medium text-emerald-600 [[data-mode=extra-dark]_&]:text-emerald-400">
                {recipeStatus}
              </p>
            ) : null}
            {recipeError ? (
              <p className="mt-1.5 text-xs font-medium text-rose-600 [[data-mode=extra-dark]_&]:text-rose-400">
                {recipeError}
              </p>
            ) : null}
          </div>

          {/* Per-Page Cinema Visibility Defaults */}
          <div className="mt-5 border-t border-[var(--border-subtle)] pt-4">
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              Show Cinema Backdrop On Pages (Distraction-free workspaces are OFF by default)
            </p>
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {CINEMA_PAGE_META.map((page) => {
                const enabled = Boolean(sceneRecipe.pageVisibility[page.key]);
                return (
                  <button
                    key={page.key}
                    type="button"
                    aria-pressed={enabled}
                    data-testid={`cinema-page-toggle-${page.key}`}
                    onClick={() => togglePageVisibility(page.key)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition',
                      enabled
                        ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    <span>{enabled ? '✓' : '○'}</span>
                    <span>{page.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </GlassCard>

        {/* STEP 5 — Smart 28-Icon & .locus-theme Bundle Uploader */}
        <GlassCard padding="lg">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                Step 5. Icons ({TOTAL_ICON_SLOTS} Desktop &amp; Mobile) &amp; Bundle Import
              </h2>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Import a <code className="font-mono">.locus-theme</code> /{' '}
                <code className="font-mono">.zip</code> bundle OR slice Pack 1 (4×3), Pack 2 (4×3), and Pack 3 (2×2). Click any tile below to upload a custom character sticker or cutout individually.
              </p>
            </div>
            <span className="font-mono text-xs tabular-nums text-[var(--text-muted)]">
              {readyIconCount} / {TOTAL_ICON_SLOTS} ready · P1 {coreIconCount}/12 · P2 {extendedIconCount}/12 · P3 {extraIconCount}/4
            </span>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {/* Option A: Import .locus-theme / .zip */}
            <label className="flex cursor-pointer flex-col items-start justify-between gap-3 rounded-locus-md border border-dashed border-[var(--border-strong)] bg-[var(--bg-pill-track)] p-4 transition hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)]">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent-primary)]">
                  <FileArchive className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    Import .locus-theme / .zip
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Full bundle, palette &amp; scene.json
                  </p>
                </div>
              </div>
              <span className="text-xs font-medium text-[var(--accent-primary)]">
                Choose bundle →
              </span>
              <input
                type="file"
                data-testid="upload-zip-input"
                accept=".locus-theme,.zip,application/zip,application/x-zip-compressed"
                onChange={(e) => void handleZipUpload(e)}
                disabled={isProcessingIcons}
                className="sr-only min-w-0 max-w-px"
              />
            </label>

            {/* Option B1: Upload Pack 1 (Core 12) 4x3 Sprite Sheet */}
            <label className="flex cursor-pointer flex-col items-start justify-between gap-3 rounded-locus-md border border-dashed border-[var(--border-strong)] bg-[var(--bg-pill-track)] p-4 transition hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)]">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent-secondary)]">
                  <Grid2x2 className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    Pack 1 — Core 12 (4×3)
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Home, Tasks, Planner, Library, Batches…
                  </p>
                </div>
              </div>
              <span className="text-xs font-medium text-[var(--accent-primary)]">
                Choose Pack 1 →
              </span>
              <input
                type="file"
                data-testid="upload-spritesheet-input"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleSpriteSheetUpload(e, 'core')}
                disabled={isProcessingIcons}
                className="sr-only min-w-0 max-w-px"
              />
            </label>

            {/* Option B2: Upload Pack 2 (Extended 12) 4x3 Sprite Sheet */}
            <label className="flex cursor-pointer flex-col items-start justify-between gap-3 rounded-locus-md border border-dashed border-[var(--border-strong)] bg-[var(--bg-pill-track)] p-4 transition hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)]">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent-primary)]">
                  <Grid2x2 className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    Pack 2 — Extended 12 (4×3)
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Focus, Workspace, Settings, LUMI, Tools…
                  </p>
                </div>
              </div>
              <span className="text-xs font-medium text-[var(--accent-primary)]">
                Choose Pack 2 →
              </span>
              <input
                type="file"
                data-testid="upload-extended-spritesheet-input"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleSpriteSheetUpload(e, 'extended')}
                disabled={isProcessingIcons}
                className="sr-only min-w-0 max-w-px"
              />
            </label>

            {/* Option B3: Upload Pack 3 (Desktop & Mobile Extras 4) 2x2 Sprite Sheet */}
            <label className="flex cursor-pointer flex-col items-start justify-between gap-3 rounded-locus-md border border-dashed border-[var(--border-strong)] bg-[var(--bg-pill-track)] p-4 transition hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)]">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent-secondary)]">
                  <Grid2x2 className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-[var(--text-primary)]">
                    Pack 3 — Extras 4 (2×2)
                  </p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    Study Group, More, Streak &amp; Alerts
                  </p>
                </div>
              </div>
              <span className="text-xs font-medium text-[var(--accent-primary)]">
                Choose Pack 3 →
              </span>
              <input
                type="file"
                data-testid="upload-extra-spritesheet-input"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleSpriteSheetUpload(e, 'extra')}
                disabled={isProcessingIcons}
                className="sr-only min-w-0 max-w-px"
              />
            </label>
          </div>

          {isProcessingIcons ? (
            <div className="mt-4 flex items-center gap-2 text-xs text-[var(--accent-primary)]">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Processing icons locally...</span>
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

          {/* Compact Live 28-Slot Preview Grid */}
          <div className="mt-6 border-t border-[var(--border-subtle)] pt-5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                Live {TOTAL_ICON_SLOTS}-Icon Preview (Click any tile to drop in a custom character sticker or cutout)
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
              className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-7"
            >
              {ALL_CUSTOM_ICON_ORDER.map((slot) => {
                const previewUrl = iconPreviewUrls[slot];
                return (
                  <label
                    key={slot}
                    data-testid={`preview-slot-${slot}`}
                    title="Click to upload or replace this icon (auto-strips #FFFFFF background)"
                    className={cn(
                      'relative flex min-w-0 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-locus-md border p-2 text-center transition focus-within:ring-2 focus-within:ring-[var(--accent-primary)] hover:border-[var(--accent-primary)]',
                      previewUrl
                        ? 'border-[var(--accent-border)] bg-[var(--bg-elevated)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] opacity-80',
                    )}
                  >
                    <div className="flex h-11 w-11 items-center justify-center">
                      {previewUrl ? (
                        <img
                          src={previewUrl}
                          alt={CUSTOM_ICON_LABELS[slot]}
                          width={40}
                          height={40}
                          className="locus-icon-3d"
                          style={{ ['--icon-size' as string]: '40px' }}
                        />
                      ) : (
                        <Sparkles
                          className="h-4 w-4 text-[var(--text-muted)]"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    <span className="max-w-full truncate text-[10.5px] font-medium text-[var(--text-secondary)]">
                      {CUSTOM_ICON_LABELS[slot]}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={(e) => void handleSingleSlotReplace(slot, e)}
                      className="sr-only min-w-0 max-w-px"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        </GlassCard>

        {/* STEP 6 — Save, Activate & Export .locus-theme */}
        <GlassCard padding="lg">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
                Step 6. Save, Activate &amp; Export Bundle
              </h2>
              <p className="mt-1 text-xs text-[var(--text-muted)]">
                Saves your Cinema Theme, all {TOTAL_ICON_SLOTS} icons, backdrop, character cutout, and scene recipe offline on this device and activates it immediately.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <FlowButton
                type="button"
                variant="secondary"
                data-testid="creator-export-zip-btn"
                disabled={isExporting || isProcessingIcons}
                leadingIcon={<Download className="h-4 w-4" aria-hidden="true" />}
                onClick={() => void handleExportBundle()}
              >
                {isExporting ? 'Exporting...' : 'Export .locus-theme'}
              </FlowButton>

              <FlowButton
                type="submit"
                variant="accent"
                data-testid="creator-save-activate-btn"
                disabled={isSaving || isProcessingIcons}
                leadingIcon={<Wand2 className="h-4 w-4" aria-hidden="true" />}
              >
                {isSaving
                  ? 'Saving...'
                  : editingThemeId
                    ? 'Update & Activate Theme'
                    : 'Save & Activate Theme'}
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
