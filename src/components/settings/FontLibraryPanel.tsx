import { useState } from 'react';
import { Check, Sparkles, Type } from 'lucide-react';
import { AppleSegmentedControl } from '@/components/ui/apple';
import { GlassCard } from '@/components/ui/GlassCard';
import {
  CURATED_FONTS,
  FONT_CATEGORIES,
  FONT_SCOPE_OPTIONS,
  getFontById,
  loadFontFamily,
  resolveTextScaleFactor,
  TEXT_SCALE_OPTIONS,
  type FontCategoryId,
} from '@/lib/theme/fontLibrary';
import { cn } from '@/lib/utils';
import { useThemeStore } from '@/stores/useThemeStore';
import type { FontApplyScope, TextScalePreset, UiDensity } from '@/types/database';

export function FontLibraryPanel() {
  const fontId = useThemeStore((s) => s.fontId);
  const fontScope = useThemeStore((s) => s.fontScope);
  const textScale = useThemeStore((s) => s.textScale);
  const uiDensity = useThemeStore((s) => s.uiDensity);

  const setFontId = useThemeStore((s) => s.setFontId);
  const setFontScope = useThemeStore((s) => s.setFontScope);
  const setTextScale = useThemeStore((s) => s.setTextScale);
  const setUiDensity = useThemeStore((s) => s.setUiDensity);

  const [hoveredFontId, setHoveredFontId] = useState<string | null>(null);
  const [activeCategory, setActiveCategory] = useState<'all' | FontCategoryId>('all');

  const previewFont = getFontById(hoveredFontId ?? fontId);
  const selectedFont = getFontById(fontId);
  const scaleFactor = resolveTextScaleFactor(textScale);

  const visibleCategories =
    activeCategory === 'all'
      ? FONT_CATEGORIES
      : FONT_CATEGORIES.filter((c) => c.id === activeCategory);

  const handlePreviewFont = (id: string) => {
    loadFontFamily(id);
    setHoveredFontId(id);
  };

  return (
    <GlassCard padding="lg" data-testid="settings-font-library-panel">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <div className="flex items-center gap-2">
            <Type
              className="h-4 w-4 text-[var(--accent-primary)]"
              aria-hidden="true"
            />
            <h2 className="font-display text-lg font-semibold text-[var(--text-primary)]">
              Typography &amp; 18-Font Library
            </h2>
          </div>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Zero initial load bloat — fonts download lazily only when previewed or
            selected.
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--accent-border)] bg-[var(--accent-soft)] px-3 py-1 text-[11px] font-medium text-[var(--accent-primary)]">
          <span>Active:</span>
          <strong className="font-semibold">{selectedFont.name}</strong>
        </span>
      </div>

      {/* Smart Scope Controls + Text Size Scale + Live Preview */}
      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Controls */}
        <div className="space-y-4 lg:col-span-7">
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-primary)]">
                Apply Scope
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">
                {FONT_SCOPE_OPTIONS.find((o) => o.id === fontScope)?.description}
              </span>
            </div>
            <AppleSegmentedControl<FontApplyScope>
              layoutId="settings-font-scope"
              size="sm"
              fullWidth
              testId="settings-font-scope"
              ariaLabel="Font apply scope"
              value={fontScope}
              onChange={(scope) => setFontScope(scope)}
              items={FONT_SCOPE_OPTIONS.map((opt) => ({
                id: opt.id,
                label: opt.label,
                testId: `font-scope-${opt.id}`,
              }))}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]">
                Text Size Scale
              </span>
              <AppleSegmentedControl<TextScalePreset>
                layoutId="settings-text-scale"
                size="sm"
                fullWidth
                testId="settings-text-scale"
                ariaLabel="Text size scale"
                value={textScale}
                onChange={(scale) => setTextScale(scale)}
                items={TEXT_SCALE_OPTIONS.map((opt) => ({
                  id: opt.id,
                  label: `${opt.shortLabel} (${opt.pctLabel})`,
                  testId: `text-scale-${opt.id}`,
                }))}
              />
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-semibold text-[var(--text-primary)]">
                Interface Density
              </span>
              <AppleSegmentedControl<UiDensity>
                layoutId="settings-ui-density"
                size="sm"
                fullWidth
                ariaLabel="Interface density"
                value={uiDensity}
                onChange={(id) => setUiDensity(id)}
                items={[
                  {
                    id: 'spacious',
                    label: 'Spacious',
                    testId: 'density-spacious',
                  },
                  {
                    id: 'compact',
                    label: 'Compact',
                    testId: 'density-compact',
                  },
                ]}
              />
            </div>
          </div>
        </div>

        {/* Right: Live Inline Study Preview Card */}
        <div className="lg:col-span-5">
          <div
            data-testid="font-live-preview-card"
            onMouseLeave={() => setHoveredFontId(null)}
            className="flex h-full flex-col justify-between rounded-locus-md border border-[var(--border-subtle)] bg-[rgba(28,25,23,0.03)] p-4 dark:bg-white/[0.04]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--text-muted)]">
                <Sparkles className="h-3 w-3 text-[var(--accent-primary)]" aria-hidden="true" />
                <span>
                  {hoveredFontId && hoveredFontId !== fontId
                    ? `Previewing: ${previewFont.name}`
                    : `Live Preview · ${previewFont.name}`}
                </span>
              </span>
              <span className="rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-[var(--accent-primary)]">
                {Math.round(scaleFactor * 100)}%
              </span>
            </div>

            <div
              className="mt-3 rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5"
              style={{
                fontFamily: previewFont.cssFamily,
              }}
            >
              <p
                className="font-semibold text-[var(--text-primary)] tabular-nums"
                style={{ fontSize: `${(15 * scaleFactor).toFixed(2)}px` }}
              >
                Digital Logic · Lec 3:{' '}
                <span className="italic">
                  Y ={' '}
                  <span style={{ textDecoration: 'overline' }}>
                    A ⊕ B
                  </span>
                </span>{' '}
                · 45 min
              </p>
              <p
                className="mt-1.5 leading-relaxed text-[var(--text-secondary)]"
                style={{ fontSize: `${(13.5 * scaleFactor).toFixed(2)}px` }}
              >
                De Morgan&apos;s duality preserves gate symmetry across NAND and NOR
                cascades.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Category Filter Pills */}
      <div className="mt-6 flex flex-wrap items-center gap-1.5 border-t border-[var(--border-subtle)] pt-5">
        <button
          type="button"
          onClick={() => setActiveCategory('all')}
          className={cn(
            'rounded-full border px-3 py-1 text-xs font-medium transition outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
            activeCategory === 'all'
              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
              : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
          )}
        >
          All 18 Fonts
        </button>
        {FONT_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setActiveCategory(cat.id)}
            className={cn(
              'rounded-full border px-3 py-1 text-xs font-medium transition outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
              activeCategory === cat.id
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--accent-primary)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            )}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Categorized 18-Font Grid */}
      <div
        className="mt-5 space-y-5"
        onMouseLeave={() => setHoveredFontId(null)}
      >
        {visibleCategories.map((cat) => {
          const fonts = CURATED_FONTS.filter((f) => f.category === cat.id);
          return (
            <section key={cat.id} aria-label={cat.label} className="space-y-2.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-[15px] font-medium text-[var(--text-primary)]">
                  {cat.label}
                </h3>
                <span className="text-xs text-[var(--text-muted)]">
                  {cat.description}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {fonts.map((font) => {
                  const isSelected = fontId === font.id;
                  return (
                    <button
                      key={font.id}
                      type="button"
                      data-testid={`font-option-${font.id}`}
                      aria-pressed={isSelected}
                      onMouseEnter={() => handlePreviewFont(font.id)}
                      onFocus={() => handlePreviewFont(font.id)}
                      onClick={() => {
                        setHoveredFontId(null);
                        setFontId(font.id);
                      }}
                      className={cn(
                        'group flex min-h-[82px] flex-col justify-between rounded-locus-sm border p-3 text-left transition-all duration-150 active:scale-[0.98]',
                        'outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent-primary)]',
                        isSelected
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)] shadow-[0_0_0_1px_color-mix(in_srgb,var(--accent-primary)_35%,transparent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-pill-track)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface)]',
                      )}
                    >
                      <div className="flex w-full items-start justify-between gap-2">
                        <span
                          className="truncate text-[15px] font-semibold text-[var(--text-primary)]"
                          style={{ fontFamily: font.cssFamily }}
                        >
                          {font.name}
                        </span>
                        {isSelected ? (
                          <Check
                            className="h-4 w-4 shrink-0 text-[var(--accent-primary)]"
                            aria-hidden="true"
                          />
                        ) : font.badge ? (
                          <span className="shrink-0 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-muted)]">
                            {font.badge}
                          </span>
                        ) : null}
                      </div>

                      <p className="mt-1.5 line-clamp-1 text-[12px] text-[var(--text-muted)]">
                        {font.note}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </GlassCard>
  );
}
