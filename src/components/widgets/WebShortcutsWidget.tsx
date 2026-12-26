import { useState } from 'react';
import { create } from 'zustand';
type Link = { label: string; url: string };
const key = 'locus_web_shortcuts_v1';
const defaults = [
  'github.com',
  'leetcode.com',
  'developer.mozilla.org',
  'scholar.google.com',
  'excalidraw.com',
].map((domain, i) => ({
  label: ['GitHub', 'LeetCode', 'MDN Docs', 'Google Scholar', 'Excalidraw'][i],
  url: 'https://' + domain,
}));
function valid(url: string) {
  try {
    const u = new URL(url);
    return ['https:', 'http:'].includes(u.protocol) && !u.username && !u.password;
  } catch {
    return false;
  }
}
function initial() {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? 'null');
    if (Array.isArray(data))
      return data
        .filter(
          (v: Link) =>
            typeof v?.label === 'string' && typeof v.url === 'string' && valid(v.url),
        )
        .slice(0, 8);
  } catch {}
  return defaults;
}
const useLinks = create<{ links: Link[]; save: (links: Link[]) => void }>((set) => ({
  links: initial(),
  save: (links) => {
    set({ links });
    try {
      localStorage.setItem(key, JSON.stringify(links));
    } catch {
      /* Session only */
    }
  },
}));
function Icon({ link }: { link: Link }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <span className="relative grid size-8 place-items-center rounded-locus-sm bg-[var(--accent-soft)] font-bold">
      {!loaded && link.label.slice(0, 1).toUpperCase()}
      {navigator.onLine && (
        <img
          alt=""
          width="28"
          height="28"
          referrerPolicy="no-referrer"
          className={'absolute ' + (loaded ? '' : 'invisible')}
          onLoad={() => setLoaded(true)}
          onError={() => setLoaded(false)}
          src={
            'https://www.google.com/s2/favicons?domain=' +
            encodeURIComponent(new URL(link.url).hostname) +
            '&sz=64'
          }
        />
      )}
    </span>
  );
}
export function WebShortcutsWidget() {
  const { links, save } = useLinks();
  const [editing, setEditing] = useState(false);
  const [index, setIndex] = useState<number | null>(null);
  const [error, setError] = useState(false);
  const close = () => {
    setIndex(null);
    setError(false);
  };
  const link = index === null ? null : links[index];
  const tile = (v: Link) => (
    <>
      <Icon key={v.url} link={v} />
      <span className="text-xs">{v.label}</span>
    </>
  );
  const cls = 'flex flex-col items-center gap-1 text-center';
  return (
    <section className="study-ui space-y-2">
      <div className="study-head">
        <h3>Web shortcuts</h3>
        {index === null && (
          <button onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Edit'}</button>
        )}
      </div>
      {index !== null ? (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const label = String(data.get('label')).trim(),
              url = String(data.get('url')).trim();
            if (!label || !valid(url)) {
              setError(true);
              return;
            }
            const next = links.slice();
            next.splice(index, 1, { label, url });
            save(next.slice(0, 8));
            close();
          }}
        >
          <input
            className="w-full"
            name="label"
            placeholder="Label"
            aria-label="Label"
            required
            maxLength={36}
            defaultValue={link?.label}
          />
          <input
            className="w-full"
            name="url"
            placeholder="https://"
            aria-label="URL"
            type="url"
            required
            defaultValue={link?.url}
          />
          {error && <p role="alert">Add a label and an HTTP or HTTPS URL.</p>}
          <div className="flex flex-wrap gap-1">
            <button>Save</button>
            <button type="button" onClick={close}>
              Cancel
            </button>
            {link && (
              <button
                type="button"
                onClick={() => {
                  save(links.filter((_, i) => index !== i));
                  close();
                }}
              >
                Delete
              </button>
            )}
          </div>
        </form>
      ) : (
        <>
          <div className="grid gap-1 [grid-template-columns:repeat(auto-fit,minmax(72px,1fr))]">
            {links.map((v, i) =>
              editing ? (
                <button
                  aria-label={v.label}
                  className={cls}
                  key={i}
                  onClick={() => setIndex(i)}
                >
                  {tile(v)}
                </button>
              ) : (
                <a
                  className={cls}
                  aria-label={v.label}
                  href={v.url}
                  key={i}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {tile(v)}
                </a>
              ),
            )}
          </div>
          {links.length < 8 && (
            <button onClick={() => setIndex(links.length)}>+ Add Shortcut</button>
          )}
        </>
      )}
    </section>
  );
}
