import type { LumiAvatar25Id } from '@/stores/useLumiPresenceStore';

interface BodyShapeProps {
  uid: string;
  avatarId: LumiAvatar25Id;
  primaryHex: string;
  secondaryHex: string;
}

/**
 * Pure procedural SVG silhouettes for all 25 Lumi avatars across 5 collections.
 * Designed around a 100x100 viewBox with center optics anchored around (50, 50).
 */
export function LumiBodyShape({
  uid,
  avatarId,
  primaryHex,
  secondaryHex,
}: BodyShapeProps) {
  const gradId = `${uid}-body-grad`;
  const rimId = `${uid}-rim-grad`;

  return (
    <>
      <defs>
        <radialGradient id={gradId} cx="32%" cy="25%" r="78%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
          <stop offset="28%" stopColor={secondaryHex} stopOpacity="0.95" />
          <stop offset="76%" stopColor={primaryHex} stopOpacity="0.96" />
          <stop offset="100%" stopColor="#0F172A" stopOpacity="0.88" />
        </radialGradient>
        <linearGradient id={rimId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.72" />
          <stop offset="100%" stopColor={secondaryHex} stopOpacity="0.35" />
        </linearGradient>
      </defs>

      {(() => {
        switch (avatarId) {
          case 'nebula-pulse':
            return (
              <g>
                <circle cx="50" cy="50" r="30" fill={`url(#${gradId})`} stroke={`url(#${rimId})`} strokeWidth="1.8" />
                <ellipse cx="50" cy="52" rx="43" ry="13" transform="rotate(-24 50 52)" fill="none" stroke={secondaryHex} strokeWidth="1.8" strokeOpacity="0.75" />
                <circle cx="84" cy="36" r="2.8" fill="#FFFFFF" opacity="0.9" />
                <circle cx="19" cy="67" r="2" fill={secondaryHex} opacity="0.9" />
              </g>
            );

          case 'prism-cube':
            return (
              <g>
                <rect x="20" y="20" width="60" height="60" rx="18" fill={`url(#${gradId})`} stroke={`url(#${rimId})`} strokeWidth="2" />
                <path d="M50 20 L80 38 L50 80 L20 38 Z" fill="#FFFFFF" fillOpacity="0.12" />
                <path d="M22 36 L50 22 L78 36" fill="none" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1.3" />
              </g>
            );

          case 'solar-flare':
            return (
              <g>
                {[0, 45, 90, 135].map((deg) => (
                  <path
                    key={deg}
                    d="M50 11 C55 17 55 21 50 24 C45 21 45 17 50 11 Z"
                    transform={`rotate(${deg} 50 50)`}
                    fill={secondaryHex}
                    opacity="0.7"
                  />
                ))}
                <circle cx="50" cy="50" r="31" fill={`url(#${gradId})`} stroke="#FEF3C7" strokeWidth="1.8" />
              </g>
            );

          case 'eclipse-core':
            return (
              <g>
                <circle cx="50" cy="50" r="34" fill="none" stroke={secondaryHex} strokeWidth="2.4" strokeOpacity="0.55" />
                <circle cx="50" cy="50" r="28" fill="#0B0F19" stroke="#E2E8F0" strokeWidth="1.5" />
                <path d="M28 32 A26 26 0 0 1 70 28" fill="none" stroke="#FFFFFF" strokeOpacity="0.65" strokeWidth="1.8" strokeLinecap="round" />
              </g>
            );

          case 'byte-bot':
            return (
              <g>
                <line x1="50" y1="12" x2="50" y2="21" stroke={secondaryHex} strokeWidth="2.5" strokeLinecap="round" />
                <circle cx="50" cy="11" r="3.2" fill={secondaryHex} />
                <rect x="19" y="21" width="62" height="58" rx="18" fill={`url(#${gradId})`} stroke={`url(#${rimId})`} strokeWidth="2" />
                <rect x="26" y="34" width="48" height="32" rx="11" fill="#09111E" stroke={secondaryHex} strokeOpacity="0.5" strokeWidth="1.3" />
              </g>
            );

          case 'circuit-sprite':
            return (
              <g>
                {[32, 50, 68].map((pos) => (
                  <g key={pos} stroke={secondaryHex} strokeWidth="2" strokeLinecap="round" opacity="0.85">
                    <line x1={pos} y1="14" x2={pos} y2="22" />
                    <line x1={pos} y1="78" x2={pos} y2="86" />
                    <line x1="14" y1={pos} x2="22" y2={pos} />
                    <line x1="78" y1={pos} x2="86" y2={pos} />
                  </g>
                ))}
                <rect x="22" y="22" width="56" height="56" rx="15" fill={`url(#${gradId})`} stroke={secondaryHex} strokeWidth="1.8" />
                <path d="M28 70 L38 70 L44 64" fill="none" stroke={secondaryHex} strokeOpacity="0.6" strokeWidth="1.4" />
              </g>
            );

          case 'kernel-cat':
            return (
              <g>
                <path d="M26 36 L20 15 L41 25 Z" fill={primaryHex} stroke={`url(#${rimId})`} strokeWidth="1.6" />
                <path d="M74 36 L80 15 L59 25 Z" fill={primaryHex} stroke={`url(#${rimId})`} strokeWidth="1.6" />
                <path d="M27 32 L24 21 L36 27 Z" fill={secondaryHex} opacity="0.7" />
                <path d="M73 32 L76 21 L64 27 Z" fill={secondaryHex} opacity="0.7" />
                <ellipse cx="50" cy="54" rx="31" ry="27" fill={`url(#${gradId})`} stroke={`url(#${rimId})`} strokeWidth="1.8" />
                <line x1="18" y1="53" x2="27" y2="55" stroke="#FFFFFF" strokeOpacity="0.65" strokeWidth="1.4" strokeLinecap="round" />
                <line x1="17" y1="59" x2="27" y2="59" stroke="#FFFFFF" strokeOpacity="0.65" strokeWidth="1.4" strokeLinecap="round" />
                <line x1="82" y1="53" x2="73" y2="55" stroke="#FFFFFF" strokeOpacity="0.65" strokeWidth="1.4" strokeLinecap="round" />
                <line x1="83" y1="59" x2="73" y2="59" stroke="#FFFFFF" strokeOpacity="0.65" strokeWidth="1.4" strokeLinecap="round" />
              </g>
            );

          case 'quantum-fox':
            return (
              <g>
                <polygon points="22,40 16,13 43,27" fill={primaryHex} stroke={`url(#${rimId})`} strokeWidth="1.5" />
                <polygon points="78,40 84,13 57,27" fill={primaryHex} stroke={`url(#${rimId})`} strokeWidth="1.5" />
                <polygon points="18,17 26,25 19,29" fill={secondaryHex} />
                <polygon points="82,17 74,25 81,29" fill={secondaryHex} />
                <polygon points="20,44 50,24 80,44 68,78 50,84 32,78" fill={`url(#${gradId})`} stroke={`url(#${rimId})`} strokeWidth="1.8" strokeLinejoin="round" />
              </g>
            );

          case 'algo-owl':
          case 'scholar-owl':
            return (
              <g>
                <path d="M25 32 L18 18 L36 25 Z" fill={secondaryHex} opacity="0.88" />
                <path d="M75 32 L82 18 L64 25 Z" fill={secondaryHex} opacity="0.88" />
                <ellipse cx="50" cy="53" rx="31" ry="29" fill={`url(#${gradId})`} stroke={`url(#${rimId})`} strokeWidth="1.8" />
                <circle cx="39" cy="49" r="10.5" fill="#0F172A" fillOpacity="0.22" stroke="#FFFFFF" strokeOpacity="0.4" strokeWidth="1.2" />
                <circle cx="61" cy="49" r="10.5" fill="#0F172A" fillOpacity="0.22" stroke="#FFFFFF" strokeOpacity="0.4" strokeWidth="1.2" />
                <polygon points="47,57 53,57 50,63" fill="#FBBF24" />
                {avatarId === 'algo-owl' && (
                  <text x="50" y="75" textAnchor="middle" fontSize="7" fontFamily="monospace" fill="#FFFFFF" opacity="0.7">
                    01 10
                  </text>
                )}
              </g>
            );

          case 'inkwell-spirit':
            return (
              <g>
                <path
                  d="M50 14 L67 42 L61 78 L39 78 L33 42 Z"
                  fill={`url(#${gradId})`}
                  stroke={`url(#${rimId})`}
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
                <line x1="50" y1="14" x2="50" y2="35" stroke="#FFFFFF" strokeOpacity="0.65" strokeWidth="1.5" />
                <circle cx="50" cy="37" r="2.6" fill="#FFFFFF" opacity="0.85" />
              </g>
            );

          case 'origami-crane':
            return (
              <g>
                <polygon points="14,50 42,35 34,64" fill={primaryHex} stroke="#D6D3D1" strokeWidth="1.4" />
                <polygon points="86,50 58,35 66,64" fill={primaryHex} stroke="#D6D3D1" strokeWidth="1.4" />
                <polygon points="50,20 71,52 50,80 29,52" fill={`url(#${gradId})`} stroke={secondaryHex} strokeWidth="1.6" strokeLinejoin="round" />
                <path d="M50 20 L50 80" stroke={secondaryHex} strokeOpacity="0.45" strokeWidth="1.2" />
              </g>
            );

          case 'espresso-cloud':
            return (
              <g>
                <path d="M36 22 Q39 16 36 11" fill="none" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="1.8" strokeLinecap="round" />
                <path d="M50 20 Q53 13 50 8" fill="none" stroke="#FFFFFF" strokeOpacity="0.7" strokeWidth="1.8" strokeLinecap="round" />
                <path d="M64 22 Q67 16 64 11" fill="none" stroke="#FFFFFF" strokeOpacity="0.6" strokeWidth="1.8" strokeLinecap="round" />
                <path d="M72 44 C82 44 82 62 72 62" fill="none" stroke={secondaryHex} strokeWidth="4" strokeLinecap="round" />
                <path d="M24 36 H74 V61 C74 74 63 82 49 82 C35 82 24 74 24 61 Z" fill={`url(#${gradId})`} stroke={`url(#${rimId})`} strokeWidth="1.8" />
                <ellipse cx="49" cy="36" rx="25" ry="6" fill={secondaryHex} opacity="0.8" />
              </g>
            );

          case 'bookworm-firefly':
            return (
              <g>
                <ellipse cx="32" cy="40" rx="14" ry="8" transform="rotate(-28 32 40)" fill="#FEF08A" fillOpacity="0.35" stroke="#FEF08A" strokeWidth="1.2" />
                <ellipse cx="68" cy="40" rx="14" ry="8" transform="rotate(28 68 40)" fill="#FEF08A" fillOpacity="0.35" stroke="#FEF08A" strokeWidth="1.2" />
                <circle cx="50" cy="48" r="24" fill={`url(#${gradId})`} stroke="#FEF08A" strokeWidth="1.6" />
                <path d="M27 72 Q39 67 50 74 Q61 67 73 72 L73 83 Q61 78 50 84 Q39 78 27 83 Z" fill="#FDFCF8" fillOpacity="0.92" stroke={primaryHex} strokeWidth="1.4" />
              </g>
            );

          case 'bonsai-spirit':
            return (
              <g>
                <circle cx="38" cy="30" r="14" fill={primaryHex} opacity="0.86" />
                <circle cx="60" cy="27" r="15" fill={secondaryHex} opacity="0.82" />
                <circle cx="50" cy="37" r="13" fill={primaryHex} opacity="0.92" />
                <path d="M47 44 Q43 56 48 64 L54 64 Q51 54 53 44 Z" fill="#78350F" />
                <polygon points="30,64 70,64 63,81 37,81" fill={`url(#${gradId})`} stroke={`url(#${rimId})`} strokeWidth="1.6" strokeLinejoin="round" />
              </g>
            );

          case 'zen-koi':
            return (
              <g>
                <circle cx="50" cy="50" r="35" fill="none" stroke="#E0F2FE" strokeOpacity="0.45" strokeWidth="1.6" />
                <path d="M77 62 C85 57 86 68 76 72 C68 76 69 65 77 62 Z" fill={secondaryHex} opacity="0.9" />
                <circle cx="50" cy="50" r="29" fill={`url(#${gradId})`} stroke={`url(#${rimId})`} strokeWidth="1.8" />
                <circle cx="56" cy="33" r="4" fill="#FFFFFF" opacity="0.45" />
              </g>
            );

          case 'lantern-kitsune':
            return (
              <g>
                <polygon points="27,32 23,13 42,24" fill={primaryHex} stroke={secondaryHex} strokeWidth="1.4" />
                <polygon points="73,32 77,13 58,24" fill={primaryHex} stroke={secondaryHex} strokeWidth="1.4" />
                <rect x="23" y="23" width="54" height="54" rx="22" fill={`url(#${gradId})`} stroke={secondaryHex} strokeWidth="1.8" />
                <path d="M50 23 V77 M28 38 H72 M28 62 H72" fill="none" stroke="#FFFFFF" strokeOpacity="0.22" strokeWidth="1.2" />
              </g>
            );

          case 'hourglass-keeper':
            return (
              <g>
                <rect x="25" y="17" width="50" height="6" rx="3" fill={primaryHex} />
                <rect x="25" y="77" width="50" height="6" rx="3" fill={primaryHex} />
                <path d="M29 23 L71 23 L54 50 L71 77 L29 77 L46 50 Z" fill={`url(#${gradId})`} stroke={`url(#${rimId})`} strokeWidth="1.8" strokeLinejoin="round" />
              </g>
            );

          case 'cloud-panda':
            return (
              <g>
                <circle cx="28" cy="28" r="10" fill="#1E293B" />
                <circle cx="72" cy="28" r="10" fill="#1E293B" />
                <ellipse cx="50" cy="50" rx="29" ry="26" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="1.8" />
                <ellipse cx="38" cy="50" rx="7.5" ry="9" transform="rotate(-18 38 50)" fill="#1E293B" />
                <ellipse cx="62" cy="50" rx="7.5" ry="9" transform="rotate(18 62 50)" fill="#1E293B" />
                <path d="M21 75 C17 69 25 63 32 67 C37 62 49 62 54 67 C61 62 72 64 76 70 C81 73 79 81 72 81 H27 C21 81 19 78 21 75 Z" fill="#FFFFFF" fillOpacity="0.9" stroke="#CBD5E1" strokeWidth="1.2" />
              </g>
            );

          case 'phoenix-ember':
            return (
              <g>
                <path d="M10 42 C18 24 31 28 36 42 C27 46 21 56 26 67 C15 62 12 52 10 42 Z" fill={secondaryHex} opacity="0.88" />
                <path d="M90 42 C82 24 69 28 64 42 C73 46 79 56 74 67 C85 62 88 52 90 42 Z" fill={secondaryHex} opacity="0.88" />
                <path d="M50 11 L56 24 L44 24 Z" fill={secondaryHex} />
                <circle cx="50" cy="50" r="29" fill={`url(#${gradId})`} stroke="#FEF08A" strokeWidth="1.8" />
              </g>
            );

          case 'astral-dragon':
            return (
              <g>
                <path d="M24 34 L17 18 L34 26 Z" fill={secondaryHex} />
                <path d="M76 34 L83 18 L66 26 Z" fill={secondaryHex} />
                <circle cx="50" cy="50" r="35" fill="none" stroke={secondaryHex} strokeWidth="3" strokeDasharray="10 5" opacity="0.7" />
                <circle cx="50" cy="50" r="28" fill={`url(#${gradId})`} stroke="#E0F2FE" strokeWidth="1.8" />
              </g>
            );

          case 'crown-sovereign':
            return (
              <g>
                <path d="M31 22 L38 11 L50 19 L62 11 L69 22 Z" fill={secondaryHex} stroke="#F59E0B" strokeWidth="1.4" strokeLinejoin="round" />
                <polygon points="50,23 76,38 76,65 50,82 24,65 24,38" fill={`url(#${gradId})`} stroke="#FEF08A" strokeWidth="1.8" strokeLinejoin="round" />
              </g>
            );

          case 'polymath-prism':
            return (
              <g>
                <polygon points="50,15 83,50 50,85 17,50" fill={`url(#${gradId})`} stroke="#FFFFFF" strokeOpacity="0.85" strokeWidth="1.8" />
                <polygon points="50,15 67,50 50,85 33,50" fill="#FFFFFF" fillOpacity="0.16" />
                <line x1="17" y1="50" x2="83" y2="50" stroke="#FFFFFF" strokeOpacity="0.4" strokeWidth="1.2" />
              </g>
            );

          case 'grandmaster-lumi':
            return (
              <g>
                <ellipse cx="50" cy="50" rx="43" ry="18" transform="rotate(-28 50 50)" fill="none" stroke="#FBBF24" strokeWidth="2.2" />
                <ellipse cx="50" cy="50" rx="43" ry="18" transform="rotate(28 50 50)" fill="none" stroke="#E2E8F0" strokeWidth="1.8" strokeOpacity="0.85" />
                <circle cx="50" cy="50" r="29" fill={`url(#${gradId})`} stroke="#FEF08A" strokeWidth="2" />
              </g>
            );

          case 'lumi-prime':
          default:
            return (
              <g>
                <circle cx="50" cy="50" r="32" fill={`url(#${gradId})`} stroke={`url(#${rimId})`} strokeWidth="2" />
                <ellipse cx="40" cy="34" rx="11" ry="6" transform="rotate(-22 40 34)" fill="#FFFFFF" fillOpacity="0.42" />
              </g>
            );
        }
      })()}
    </>
  );
}
