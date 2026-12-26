import type { MotionValue } from 'motion/react';
import type {
  Lumi6AuraId,
  Lumi7AccessoryId,
  LumiAvatar25Id,
  LumiEventType,
} from '@/stores/useLumiPresenceStore';

export type LumiStageSize = 'hud' | 'sm' | 'md' | 'lg' | 'hero';

export type LumiFaceExpression =
  | 'calm'
  | 'vibing'
  | 'focus'
  | 'happy'
  | 'starry'
  | 'dizzy'
  | 'sleepy'
  | 'startled'
  | 'thinking'
  | 'speaking'
  | 'error'
  | 'byte_idle'
  | 'byte_pass';

export interface LumiLayerProps {
  uid: string;
  avatarId: LumiAvatar25Id;
  primaryHex: string;
  secondaryHex: string;
  event: LumiEventType;
  auraId: Lumi6AuraId;
  accessoryId: Lumi7AccessoryId;
  isMusicPlaying: boolean;
  audioEnergy: number;
  pupilX: MotionValue<number>;
  pupilY: MotionValue<number>;
  blinking: boolean;
  reduceMotion: boolean;
  hidden: boolean;
  streakDays: number;
}
