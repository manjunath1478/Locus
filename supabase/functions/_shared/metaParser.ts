export function timestamps(text: string) {
  return Array.from(
    text.matchAll(/(?<![\d:])(?:(\d{1,3}):([0-5]\d)|(\d{1,3})):([0-5]\d)(?![\d:])/g),
    (m) => ({
      label: m[0],
      index: m.index,
      seconds: Number(m[1] ?? 0) * 3600 + Number(m[2] ?? m[3]) * 60 + Number(m[4]),
    }),
  );
}

export function parseChapters(description: string) {
  const chapters = new Map<number, string>();
  for (const line of description.split('\n')) {
    const [time] = timestamps(line);
    if (!time) continue;
    const title = line
      .replace(time.label, '')
      .replace(/^[\s•|.:–—()[\]-]+|[\s•|.:–—()[\]-]+$/g, '');
    if (title && !chapters.has(time.seconds)) chapters.set(time.seconds, title);
  }
  return [...chapters].sort(([a], [b]) => a - b).map(([startSec, title]) => ({ startSec, title }));
}

const sites: Record<string, string> = {
  'leetcode.com': 'LeetCode',
  'geeksforgeeks.org': 'GeeksforGeeks',
  'codingninjas.com': 'CodeStudio',
  'naukri.com': 'CodeStudio',
  'hackerrank.com': 'HackerRank',
  'github.com': 'GitHub',
  'drive.google.com': 'Drive',
  'docs.google.com': 'Docs',
};
export function parseResources(description: string) {
  const links = new Map<string, string>();
  for (const match of description.matchAll(/https?:\/\/[^\s<>"']+/gi)) {
    try {
      const url = new URL(match[0].replace(/[.,;!?)\]]+$/, ''));
      if (url.username || url.password) continue;
      const host = url.hostname;
      const domain = Object.keys(sites).find((d) => host === d || host.endsWith('.' + d));
      const kind = domain
        ? sites[domain]
        : /\.pdf$/i.test(url.pathname)
          ? 'PDF'
          : host.startsWith('docs.') || /\/docs\//.test(url.pathname)
            ? 'Docs'
            : '';
      if (kind) links.set(url.href, kind);
    } catch {
      /* Skip malformed links. */
    }
  }
  return [...links].map(([url, kind]) => ({ url, kind }));
}
export function durationSeconds(iso: string) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(iso);
  return m
    ? Number(m[1] || 0) * 86400 +
        Number(m[2] || 0) * 3600 +
        Number(m[3] || 0) * 60 +
        Number(m[4] || 0)
    : 0;
}
