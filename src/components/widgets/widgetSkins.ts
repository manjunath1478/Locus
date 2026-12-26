import type { CSSProperties } from 'react';
export const skins = {
  glass: 'Glass',
  terminal: 'Terminal',
  'dot-matrix': 'Dot Matrix',
  paper: 'Paper',
  'oled-minimal': 'OLED Minimal',
};
export type WidgetSkinId = keyof typeof skins;
export interface WidgetPrefs {
  widgetSkin: WidgetSkinId;
  widgetSurfaceOpacity: number;
  widgetBorderGlowOpacity: number;
  widgetRadiusPreset: 'sharp' | 'rounded' | 'pill';
  smartStackPeekCards: boolean;
  hourlyChimeEnabled: boolean;
}
export function widgetPrefs(p: Partial<WidgetPrefs> = {}): WidgetPrefs {
  const clamp = (n: number | undefined, min: number, fallback: number) =>
    typeof n === 'number' && Number.isFinite(n) ? Math.min(1, Math.max(min, n)) : fallback;
  return {
    widgetSkin: p.widgetSkin && Object.hasOwn(skins, p.widgetSkin) ? p.widgetSkin : 'glass',
    widgetSurfaceOpacity: clamp(p.widgetSurfaceOpacity, 0.2, 0.92),
    widgetBorderGlowOpacity: clamp(p.widgetBorderGlowOpacity, 0, 0.35),
    widgetRadiusPreset:
      p.widgetRadiusPreset === 'sharp' || p.widgetRadiusPreset === 'pill'
        ? p.widgetRadiusPreset
        : 'rounded',
    smartStackPeekCards: p.smartStackPeekCards === true,
    hourlyChimeEnabled: p.hourlyChimeEnabled === true,
  };
}
export function getWidgetSkinStyle(
  skin: WidgetSkinId,
  surfaceOpacity: number,
  borderGlowOpacity: number,
  radiusPreset: WidgetPrefs['widgetRadiusPreset'],
) {
  const style: CSSProperties & Record<string, string | number> = {
    '--surface-alpha': surfaceOpacity * 100 + '%',
    '--rim-alpha': borderGlowOpacity * 100 + '%',
    borderRadius: { sharp: 5, rounded: 20, pill: 32 }[radiusPreset],
  };
  return { style, className: 'study-skin skin-' + skin };
}
