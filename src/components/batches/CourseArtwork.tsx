import { useEffect, useState } from 'react';
import { BookOpen } from 'lucide-react';

function isSafeImageSrc(src: string): boolean {
  const s = src.trim();
  if (!s) return false;
  if (s.startsWith('/') || s.startsWith('blob:')) return true;
  if (/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(s)) return true;
  try {
    const parsed = new URL(s);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function buildThumbnailCandidates(url?: string | null): string[] {
  if (!url || !isSafeImageSrc(url)) return [];
  const list = [url.trim()];
  const ytMatch = url.match(/i\.ytimg\.com\/vi\/([a-zA-Z0-9_-]{6,15})\/([^/?#]+)/i);
  if (ytMatch?.[1]) {
    const vid = ytMatch[1];
    for (const q of ['hqdefault.jpg', 'mqdefault.jpg', 'default.jpg']) {
      const candidate = `https://i.ytimg.com/vi/${vid}/${q}`;
      if (!list.includes(candidate)) list.push(candidate);
    }
  }
  return list;
}

/** A local, title-specific cover remains visible until remote art loads, with multi-quality fallback. */
export function CourseArtwork({ title, url }: { title: string; url?: string | null }) {
  const candidates = buildThumbnailCandidates(url);
  const [attemptIdx, setAttemptIdx] = useState(0);

  useEffect(() => {
    setAttemptIdx(0);
  }, [url]);

  const activeUrl = attemptIdx < candidates.length ? candidates[attemptIdx] : undefined;
  const seed = Array.from(title).reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 360, 0);
  return (
    <div
      role="img"
      aria-label={title}
      className="absolute inset-0 isolate grid place-items-center overflow-hidden"
      style={{
        background: `linear-gradient(128deg,hsl(${seed} 40% 18%),hsl(${(seed + 48) % 360} 45% 39%))`,
      }}
    >
      <svg
        viewBox="0 0 400 225"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden
        className="absolute inset-0 size-full"
        fill="none"
        stroke="white"
        strokeOpacity=".19"
      >
        {Array.from({ length: 19 }, (_, i) => (
          <path
            key={i}
            d={`M -10 ${30 + i * 12} C 100 ${-70 + i * 13}, 280 ${240 - i * 9}, 420 ${32 + i * 10}`}
          />
        ))}
      </svg>
      <span className="relative grid size-14 place-items-center rounded-locus-md border border-white/30 bg-white/10 text-white shadow-sm backdrop-blur-md">
        <BookOpen size={26} strokeWidth={1.5} />
      </span>
      {activeUrl && (
        <img
          key={activeUrl}
          src={activeUrl}
          alt=""
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setAttemptIdx((i) => i + 1)}
          className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />
      )}
    </div>
  );
}
