import {
  BookOpen,
  Calendar,
  Flame,
  GraduationCap,
  Rocket,
  Star,
  Target,
  Trophy,
  type LucideIcon,
} from 'lucide-react';
import type { CountdownStickerIcon } from '@/lib/countdownUtils';

export const STICKER_ICON_MAP: Record<CountdownStickerIcon, LucideIcon> = {
  GraduationCap,
  Trophy,
  Flame,
  Rocket,
  BookOpen,
  Calendar,
  Star,
  Target,
};

export function CountdownStickerGlyph({
  icon,
  className,
}: {
  icon: CountdownStickerIcon;
  className?: string;
}) {
  const Icon = STICKER_ICON_MAP[icon] ?? GraduationCap;
  return <Icon className={className} aria-hidden="true" />;
}
