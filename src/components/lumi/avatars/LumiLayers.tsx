import { motion } from 'motion/react';
import {
  LUMI_6_AURAS,
  getLumi25Avatar,
  type LumiEventType,
} from '@/stores/useLumiPresenceStore';
import type { LumiFaceExpression, LumiLayerProps } from './types';

function resolveExpression(
  event: LumiEventType,
  avatarId: string,
  blinking: boolean,
): LumiFaceExpression {
  if (blinking) return 'sleepy';
  if (avatarId === 'byte-bot') {
    if (event === 'code_passed' || event === 'trifecta_done' || event === 'crown_salute') {
      return 'byte_pass';
    }
    if (event === 'music_vibe') return 'vibing';
    if (event === 'tap_dizzy') return 'dizzy';
    if (event === 'sleepy' || event === 'late_night') return 'sleepy';
    if (event === 'code_error') return 'error';
    if (event === 'tap_happy' || event === 'habit_complete' || event === 'flashcard_combo_5') {
      return 'happy';
    }
    return 'byte_idle';
  }

  switch (event) {
    case 'music_vibe':
      return 'vibing';
    case 'tap_dizzy':
      return 'dizzy';
    case 'code_passed':
    case 'flashcard_combo_5':
    case 'trifecta_done':
    case 'crown_salute':
      return 'starry';
    case 'tap_happy':
    case 'habit_complete':
    case 'flashcard_combo_3':
    case 'morning_greet':
    case 'focus_break':
    case 'ignition_launch':
    case 'sticky_nod':
    case 'lecture_note_spark':
    case 'shield_recharge':
      return 'happy';
    case 'tab_nudge':
      return 'startled';
    case 'code_error':
    case 'flashcard_miss':
      return 'error';
    case 'deep_focus':
    case 'exam_lockin':
    case 'habit_charging':
    case 'code_running':
      return 'focus';
    case 'ai_thinking':
      return 'thinking';
    case 'ai_speaking':
      return 'speaking';
    case 'sleepy':
    case 'late_night':
      return 'sleepy';
    default:
      return 'calm';
  }
}

export function AuraLayer({
  uid,
  auraId,
  isMusicPlaying,
  audioEnergy,
  reduceMotion,
  hidden,
}: LumiLayerProps) {
  const auraMeta = LUMI_6_AURAS.find((a) => a.id === auraId) ?? LUMI_6_AURAS[0]!;
  const pulseScale = isMusicPlaying && !reduceMotion ? 1 + audioEnergy * 0.08 : 1;

  return (
    <g>
      <defs>
        <radialGradient id={`${uid}-aura`} cx="50%" cy="50%" r="50%">
          <stop offset="55%" stopColor={auraMeta.primary} stopOpacity="0.18" />
          <stop offset="100%" stopColor={auraMeta.secondary} stopOpacity="0" />
        </radialGradient>
      </defs>

      <circle cx="50" cy="50" r="46" fill={`url(#${uid}-aura)`} />

      {auraId === 'frosted-minimal' && (
        <circle cx="50" cy="50" r="42" fill="none" stroke={auraMeta.secondary} strokeOpacity="0.45" strokeWidth="1.2" />
      )}

      {auraId === 'golden-rim' && (
        <circle cx="50" cy="50" r="42" fill="none" stroke="#FBBF24" strokeOpacity="0.72" strokeWidth="1.8" />
      )}

      {auraId === 'aurora-glow' && (
        <motion.circle
          cx="50"
          cy="50"
          r="43"
          fill="none"
          stroke={auraMeta.secondary}
          strokeWidth="2"
          strokeDasharray="18 8 10 8"
          animate={reduceMotion || hidden ? {} : { rotate: 360 }}
          transition={{ duration: 14, ease: 'linear', repeat: Infinity }}
          style={{ originX: '50px', originY: '50px' }}
        />
      )}

      {auraId === 'orbital-dots' && (
        <motion.g
          animate={reduceMotion || hidden ? {} : { rotate: 360 }}
          transition={{ duration: 10, ease: 'linear', repeat: Infinity }}
          style={{ originX: '50px', originY: '50px' }}
        >
          <circle cx="50" cy="7" r="2.2" fill={auraMeta.secondary} />
          <circle cx="93" cy="50" r="1.8" fill={auraMeta.primary} />
          <circle cx="50" cy="93" r="2.2" fill={auraMeta.secondary} />
        </motion.g>
      )}

      {auraId === 'circuit-pulse' && (
        <g stroke={auraMeta.primary} strokeOpacity="0.6" strokeWidth="1.3">
          <circle cx="50" cy="50" r="42" fill="none" strokeDasharray="4 4" />
          <circle cx="14" cy="24" r="1.7" fill={auraMeta.secondary} />
          <circle cx="86" cy="76" r="1.7" fill={auraMeta.secondary} />
        </g>
      )}

      {auraId === 'zen-ripple' && (
        <motion.circle
          cx="50"
          cy="50"
          r="40"
          fill="none"
          stroke={auraMeta.secondary}
          strokeWidth="1.3"
          animate={reduceMotion || hidden ? {} : { scale: [0.96, 1.07, 0.96], opacity: [0.6, 0.2, 0.6] }}
          transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
          style={{ originX: '50px', originY: '50px' }}
        />
      )}

      {/* Live Circular Equalizer Bars when Music is playing */}
      {isMusicPlaying && (
        <g transform={`scale(${pulseScale})`} style={{ transformOrigin: '50px 50px' }}>
          {Array.from({ length: 16 }, (_, idx) => {
            const angle = idx * 22.5;
            const amp = 2.4 + ((idx % 3 === 0 ? 1 : 0.6) * audioEnergy * 5.2);
            return (
              <line
                key={idx}
                x1="50"
                y1="6"
                x2="50"
                y2={Math.max(1.5, 6 - amp)}
                transform={`rotate(${angle} 50 50)`}
                stroke={auraMeta.secondary}
                strokeWidth="1.8"
                strokeLinecap="round"
                opacity="0.82"
              />
            );
          })}
        </g>
      )}
    </g>
  );
}

export function FaceExpressionLayer({
  avatarId,
  event,
  blinking,
  pupilX,
  pupilY,
  audioEnergy,
}: LumiLayerProps) {
  const avatar = getLumi25Avatar(avatarId);
  const eyeY = avatar.eyeAnchorY ?? 50;
  const expr = resolveExpression(event, avatarId, blinking);

  if (expr === 'byte_idle') {
    return (
      <text x="50" y="54" textAnchor="middle" fontSize="13" fontWeight="700" fontFamily="monospace" fill="#67E8F9">
        &gt;_
      </text>
    );
  }
  if (expr === 'byte_pass') {
    return (
      <text x="50" y="54" textAnchor="middle" fontSize="13" fontWeight="700" fontFamily="monospace" fill="#FDE047">
        ✦ ✦
      </text>
    );
  }

  return (
    <motion.g style={{ x: pupilX, y: pupilY }}>
      {expr === 'vibing' && (
        <g stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" fill="none">
          <path d={`M34 ${eyeY} Q39 ${eyeY + 5} 44 ${eyeY}`} />
          <path d={`M56 ${eyeY} Q61 ${eyeY + 5} 66 ${eyeY}`} />
          <path d={`M44 ${eyeY + 9} Q50 ${eyeY + 13} 56 ${eyeY + 9}`} strokeWidth="1.8" />
        </g>
      )}

      {expr === 'happy' && (
        <g stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" fill="none">
          <path d={`M34 ${eyeY + 2} Q39 ${eyeY - 5} 44 ${eyeY + 2}`} />
          <path d={`M56 ${eyeY + 2} Q61 ${eyeY - 5} 66 ${eyeY + 2}`} />
          <path d={`M45 ${eyeY + 8} Q50 ${eyeY + 12} 55 ${eyeY + 8}`} strokeWidth="1.7" />
        </g>
      )}

      {expr === 'starry' && (
        <g fill="#FEF08A">
          <path d={`M39 ${eyeY - 6} L41 ${eyeY - 1} L46 ${eyeY + 1} L41 ${eyeY + 3} L39 ${eyeY + 8} L37 ${eyeY + 3} L32 ${eyeY + 1} L37 ${eyeY - 1} Z`} />
          <path d={`M61 ${eyeY - 6} L63 ${eyeY - 1} L68 ${eyeY + 1} L63 ${eyeY + 3} L61 ${eyeY + 8} L59 ${eyeY + 3} L54 ${eyeY + 1} L59 ${eyeY - 1} Z`} />
          <path d={`M44 ${eyeY + 10} Q50 ${eyeY + 14} 56 ${eyeY + 10}`} stroke="#FFFFFF" strokeWidth="1.8" fill="none" strokeLinecap="round" />
        </g>
      )}

      {expr === 'dizzy' && (
        <g stroke="#FFFFFF" strokeWidth="2" fill="none" strokeLinecap="round">
          <circle cx="39" cy={eyeY} r="4.5" strokeDasharray="6 3" />
          <circle cx="61" cy={eyeY} r="4.5" strokeDasharray="6 3" />
          <path d={`M45 ${eyeY + 10} Q50 ${eyeY + 7} 55 ${eyeY + 10}`} />
        </g>
      )}

      {expr === 'sleepy' && (
        <g stroke="#FFFFFF" strokeOpacity="0.88" strokeWidth="2.2" strokeLinecap="round" fill="none">
          <path d={`M34 ${eyeY + 1} Q39 ${eyeY + 3} 44 ${eyeY + 1}`} />
          <path d={`M56 ${eyeY + 1} Q61 ${eyeY + 3} 66 ${eyeY + 1}`} />
        </g>
      )}

      {expr === 'focus' && (
        <g>
          <rect x="34" y={eyeY - 2} width="10" height="4.5" rx="2.2" fill="#FFFFFF" />
          <rect x="56" y={eyeY - 2} width="10" height="4.5" rx="2.2" fill="#FFFFFF" />
          <line x1="46" y1={eyeY + 8} x2="54" y2={eyeY + 8} stroke="#FFFFFF" strokeOpacity="0.8" strokeWidth="1.7" strokeLinecap="round" />
        </g>
      )}

      {expr === 'startled' && (
        <g fill="#FFFFFF">
          <circle cx="39" cy={eyeY} r="4.8" />
          <circle cx="61" cy={eyeY} r="4.8" />
          <circle cx="39" cy={eyeY} r="2" fill="#0F172A" />
          <circle cx="61" cy={eyeY} r="2" fill="#0F172A" />
          <circle cx="50" cy={eyeY + 10} r="2.2" />
        </g>
      )}

      {expr === 'error' && (
        <g stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" fill="none">
          <circle cx="39" cy={eyeY} r="3.4" fill="#FFFFFF" />
          <circle cx="61" cy={eyeY} r="3.4" fill="#FFFFFF" />
          <path d={`M46 ${eyeY + 11} Q50 ${eyeY + 8} 54 ${eyeY + 11}`} />
        </g>
      )}

      {expr === 'thinking' && (
        <g fill="#FFFFFF">
          <circle cx="40.5" cy={eyeY - 2.5} r="3.3" />
          <circle cx="62.5" cy={eyeY - 2.5} r="3.3" />
          <ellipse cx="50" cy={eyeY + 9} rx="2.6" ry="1.8" opacity="0.85" />
        </g>
      )}

      {expr === 'speaking' && (
        <g fill="#FFFFFF">
          <ellipse cx="39" cy={eyeY} rx="3.4" ry="4" />
          <ellipse cx="61" cy={eyeY} rx="3.4" ry="4" />
          <ellipse cx="50" cy={eyeY + 9.5} rx="4.2" ry={2.2 + audioEnergy * 2.5} fill="#FEF08A" />
        </g>
      )}

      {expr === 'calm' && (
        <g fill="#FFFFFF">
          <ellipse cx="39" cy={eyeY} rx="3.4" ry="4.4" />
          <ellipse cx="61" cy={eyeY} rx="3.4" ry="4.4" />
          <circle cx="37.8" cy={eyeY - 1.5} r="1.1" fill="#FFFFFF" opacity="0.95" />
          <circle cx="59.8" cy={eyeY - 1.5} r="1.1" fill="#FFFFFF" opacity="0.95" />
          <path d={`M46 ${eyeY + 8.5} Q50 ${eyeY + 11.2} 54 ${eyeY + 8.5}`} fill="none" stroke="#FFFFFF" strokeOpacity="0.78" strokeWidth="1.5" strokeLinecap="round" />
        </g>
      )}
    </motion.g>
  );
}

export function AccessoryLayer({ accessoryId, isMusicPlaying }: LumiLayerProps) {
  if (accessoryId === 'none') return null;

  switch (accessoryId) {
    case 'round-glasses':
      return (
        <g stroke="#E2E8F0" strokeWidth="1.7" fill="none">
          <circle cx="39" cy="50" r="8" fill="#FFFFFF" fillOpacity="0.1" />
          <circle cx="61" cy="50" r="8" fill="#FFFFFF" fillOpacity="0.1" />
          <line x1="47" y1="50" x2="53" y2="50" />
        </g>
      );

    case 'lofi-headphones':
      // Rendered dynamically via AutoPropLayer when music is playing so never duplicated
      if (isMusicPlaying) return null;
      return (
        <g>
          <path d="M21 50 A29 29 0 0 1 79 50" fill="none" stroke="#38BDF8" strokeWidth="3.5" strokeLinecap="round" />
          <rect x="15" y="42" width="8" height="17" rx="4" fill="#1E293B" stroke="#38BDF8" strokeWidth="1.5" />
          <rect x="77" y="42" width="8" height="17" rx="4" fill="#1E293B" stroke="#38BDF8" strokeWidth="1.5" />
        </g>
      );

    case 'grad-cap':
      return (
        <g>
          <polygon points="50,7 79,17 50,26 21,17" fill="#1E293B" stroke="#94A3B8" strokeWidth="1.4" />
          <rect x="37" y="21" width="26" height="6" rx="2" fill="#0F172A" />
          <line x1="72" y1="18" x2="72" y2="30" stroke="#FBBF24" strokeWidth="1.8" strokeLinecap="round" />
          <circle cx="72" cy="31" r="2" fill="#FBBF24" />
        </g>
      );

    case 'coffee-mug':
      return (
        <g transform="translate(68 62)">
          <rect x="0" y="3" width="15" height="14" rx="3" fill="#FDFCF8" stroke="#D97706" strokeWidth="1.5" />
          <path d="M15 6 C19 6 19 13 15 13" fill="none" stroke="#D97706" strokeWidth="1.5" />
          <line x1="3" y1="5" x2="12" y2="5" stroke="#92400E" strokeWidth="2" />
        </g>
      );

    case 'code-visor':
      return (
        <g>
          <rect x="27" y="43" width="46" height="13" rx="6" fill="#06B6D4" fillOpacity="0.28" stroke="#22D3EE" strokeWidth="1.6" />
          <line x1="33" y1="47" x2="45" y2="47" stroke="#E0F2FE" strokeWidth="1.4" strokeLinecap="round" />
        </g>
      );

    case 'streak-halo':
      return (
        <ellipse cx="50" cy="14" rx="18" ry="5" fill="none" stroke="#FBBF24" strokeWidth="2.4" />
      );

    case 'night-crescent':
      return (
        <path
          d="M78 14 A8 8 0 1 0 88 26 A6.5 6.5 0 1 1 78 14 Z"
          fill="#FDE68A"
          stroke="#F59E0B"
          strokeWidth="1"
        />
      );
  }
}

export function AutoPropLayer({ event, isMusicPlaying, reduceMotion }: LumiLayerProps) {
  return (
    <g>
      {/* Auto-equipped Studio Headphones during Music Playback */}
      {isMusicPlaying && (
        <motion.g
          initial={reduceMotion ? false : { y: -12, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 420, damping: 22 }}
        >
          <path d="M19 50 A31 31 0 0 1 81 50" fill="none" stroke="#38BDF8" strokeWidth="3.8" strokeLinecap="round" />
          <rect x="13" y="41" width="9" height="19" rx="4.5" fill="#0F172A" stroke="#38BDF8" strokeWidth="1.6" />
          <rect x="78" y="41" width="9" height="19" rx="4.5" fill="#0F172A" stroke="#38BDF8" strokeWidth="1.6" />
        </motion.g>
      )}

      {/* Streak Freeze Protective Frosted Shield Dome */}
      {(event === 'shielded' || event === 'shield_recharge') && (
        <circle
          cx="50"
          cy="50"
          r="46"
          fill="#38BDF8"
          fillOpacity="0.1"
          stroke="#7DD3FC"
          strokeWidth="1.8"
          strokeDasharray="6 4"
        />
      )}

      {/* Temporary Golden Crown on Module Crown / Trifecta Salute */}
      {(event === 'crown_salute' || event === 'trifecta_done') && (
        <path
          d="M36 20 L41 10 L50 17 L59 10 L64 20 Z"
          fill="#FBBF24"
          stroke="#FEF08A"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
      )}

      {/* Warm Tea/Coffee Cup during Focus Break */}
      {event === 'focus_break' && (
        <g transform="translate(68 62)">
          <rect x="0" y="3" width="15" height="14" rx="3" fill="#FDFCF8" stroke="#F59E0B" strokeWidth="1.4" />
          <path d="M15 6 C19 6 19 13 15 13" fill="none" stroke="#F59E0B" strokeWidth="1.4" />
        </g>
      )}

      {/* Crescent Moon during Late Night */}
      {event === 'late_night' && (
        <path d="M16 18 A7 7 0 1 0 25 28 A5.8 5.8 0 1 1 16 18 Z" fill="#FDE68A" opacity="0.88" />
      )}
    </g>
  );
}

export function ParticleLayer({ event, isMusicPlaying, reduceMotion, hidden, streakDays }: LumiLayerProps) {
  if (reduceMotion || hidden) return null;

  return (
    <g pointerEvents="none">
      {isMusicPlaying && (
        <>
          <motion.text
            x="83"
            y="22"
            fontSize="11"
            fill="#67E8F9"
            animate={{ y: [24, 10, 24], opacity: [0.35, 1, 0.35] }}
            transition={{ duration: 2.4, repeat: Infinity }}
          >
            ♪
          </motion.text>
          <motion.text
            x="10"
            y="26"
            fontSize="10"
            fill="#C084FC"
            animate={{ y: [28, 14, 28], opacity: [0.3, 0.9, 0.3] }}
            transition={{ duration: 2.9, delay: 0.7, repeat: Infinity }}
          >
            ♫
          </motion.text>
        </>
      )}

      {event === 'sleepy' && (
        <motion.text
          x="74"
          y="22"
          fontSize="9"
          fontFamily="monospace"
          fill="#94A3B8"
          animate={{ y: [24, 12], opacity: [0.9, 0] }}
          transition={{ duration: 2.2, repeat: Infinity }}
        >
          zZz
        </motion.text>
      )}

      {(event === 'tap_happy' ||
        event === 'code_passed' ||
        event === 'trifecta_done' ||
        event === 'crown_salute' ||
        event === 'flashcard_combo_5' ||
        event === 'ignition_launch') && (
        <motion.text
          x="80"
          y="19"
          fontSize="12"
          fill="#FBBF24"
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: [0.7, 1.2, 0.8], opacity: [0, 1, 0] }}
          transition={{ duration: 1.2, repeat: Infinity }}
        >
          ✦
        </motion.text>
      )}

      {streakDays >= 7 && !isMusicPlaying && event !== 'sleepy' && (
        <motion.circle
          cx="18"
          cy="78"
          r="2"
          fill="#FBBF24"
          animate={{ cy: [82, 64], opacity: [0.7, 0] }}
          transition={{ duration: 3, repeat: Infinity }}
        />
      )}
    </g>
  );
}
