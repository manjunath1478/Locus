/**
 * Configurable, conflict-safe keyboard shortcut registry for Batchify Code Studio.
 * Defaults explicitly avoid browser-reserved shortcuts (Ctrl/Cmd+P, W, T, N, R, Shift+P)
 * and Batchify player shortcuts (Shift+S Snap Frame, Space, J/K/L, F, M).
 */

export type StudioShortcutId =
  | 'command-palette'
  | 'quick-open'
  | 'search-files'
  | 'run-code'
  | 'split-vertical'
  | 'split-horizontal'
  | 'toggle-sidebar'
  | 'toggle-bottom-panel'
  | 'format-document'
  | 'new-terminal';

export interface StudioShortcutMeta {
  id: StudioShortcutId;
  label: string;
  description: string;
  defaultChord: string;
}

export type ShortcutConflictKind =
  | 'none'
  | 'browser-reserved'
  | 'player-reserved'
  | 'studio-duplicate'
  | 'invalid';

export interface ShortcutConflictCheck {
  kind: ShortcutConflictKind;
  message: string | null;
  conflictingCommandId?: StudioShortcutId;
}

export const STUDIO_SHORTCUTS_STORAGE_KEY = 'locus_code_studio_shortcuts_v1';

export const STUDIO_SHORTCUT_DEFINITIONS: readonly StudioShortcutMeta[] = [
  {
    id: 'command-palette',
    label: 'Command Palette',
    description: 'Search and run any Code Studio workbench action',
    defaultChord: 'Alt+Shift+P',
  },
  {
    id: 'quick-open',
    label: 'Quick Open File',
    description: 'Fuzzy jump to workspace files (supports :line)',
    defaultChord: 'Alt+P',
  },
  {
    id: 'search-files',
    label: 'Search Across Files',
    description: 'Focus genuine cross-file text & regex search',
    defaultChord: 'Alt+Shift+F',
  },
  {
    id: 'run-code',
    label: 'Run Active File',
    description: 'Execute the active editor file in its isolated runtime',
    defaultChord: 'Mod+Enter',
  },
  {
    id: 'split-vertical',
    label: 'Split Editor Vertically',
    description: 'Open or switch to side-by-side independent editor groups',
    defaultChord: 'Alt+\\',
  },
  {
    id: 'split-horizontal',
    label: 'Split Editor Horizontally',
    description: 'Open or switch to top-and-bottom independent editor groups',
    defaultChord: 'Alt+Shift+\\',
  },
  {
    id: 'toggle-sidebar',
    label: 'Toggle Sidebar',
    description: 'Show or hide Explorer, Search, Git, Snapshots, and Runtimes',
    defaultChord: 'Alt+B',
  },
  {
    id: 'toggle-bottom-panel',
    label: 'Toggle Bottom Panel',
    description: 'Show or hide Output, Terminal, Problems, Preview, and Stdin',
    defaultChord: 'Alt+J',
  },
  {
    id: 'format-document',
    label: 'Format Active Editor',
    description: 'Format the currently focused editor document',
    defaultChord: 'Alt+Shift+I',
  },
  {
    id: 'new-terminal',
    label: 'New Terminal Session',
    description: 'Create and focus a new local xterm.js terminal tab',
    defaultChord: 'Alt+Shift+T',
  },
] as const;

export type StudioShortcutMap = Record<StudioShortcutId, string>;

export function getDefaultStudioShortcuts(): StudioShortcutMap {
  const map = {} as StudioShortcutMap;
  for (const def of STUDIO_SHORTCUT_DEFINITIONS) {
    map[def.id] = def.defaultChord;
  }
  return map;
}

const BROWSER_RESERVED_CHORDS: Record<string, string> = {
  'Mod+P': 'Browser Print dialog',
  'Ctrl+P': 'Browser Print dialog',
  'Meta+P': 'Browser Print dialog',
  'Mod+Shift+P': 'Browser Private Window / Print',
  'Ctrl+Shift+P': 'Browser Private Window / Print',
  'Meta+Shift+P': 'Browser Private Window / Print',
  'Mod+W': 'Browser Close Tab',
  'Ctrl+W': 'Browser Close Tab',
  'Meta+W': 'Browser Close Tab',
  'Mod+T': 'Browser New Tab',
  'Ctrl+T': 'Browser New Tab',
  'Meta+T': 'Browser New Tab',
  'Mod+Shift+T': 'Browser Reopen Closed Tab',
  'Mod+N': 'Browser New Window',
  'Mod+Shift+N': 'Browser Incognito Window',
  'Mod+R': 'Browser Reload Page',
  'Mod+L': 'Browser Address Bar',
  'Mod+Q': 'Browser Quit',
  'Ctrl+F4': 'Browser Close Tab',
};

const PLAYER_RESERVED_CHORDS: Record<string, string> = {
  'Shift+S': 'Batchify Player Snap Frame shortcut',
  Space: 'Batchify Video Play/Pause',
  J: 'Batchify Video Rewind 10s',
  K: 'Batchify Video Play/Pause',
  L: 'Batchify Video Forward 10s',
  F: 'Batchify Video Fullscreen',
  M: 'Batchify Video Mute',
  ArrowLeft: 'Batchify Video Seek Backward',
  ArrowRight: 'Batchify Video Seek Forward',
  ArrowUp: 'Batchify Video Volume Up',
  ArrowDown: 'Batchify Video Volume Down',
};

const MODIFIER_KEYS = new Set(['Control', 'Meta', 'Alt', 'Shift']);

function normalizeKeyToken(key: string, code?: string): string {
  if (code === 'Backslash' || key === '\\' || key === '|') return '\\';
  if (code === 'Space' || key === ' ') return 'Space';
  if (key === 'Enter') return 'Enter';
  if (key === 'Escape') return 'Escape';
  if (key === 'Tab') return 'Tab';
  if (key.startsWith('Arrow')) return key;
  if (/^F\d{1,2}$/i.test(key)) return key.toUpperCase();
  if (code && /^Key([A-Z])$/.test(code)) {
    return code.slice(3);
  }
  if (code && /^Digit(\d)$/.test(code)) {
    return code.slice(5);
  }
  if (key.length === 1) return key.toUpperCase();
  return key;
}

/**
 * Normalizes a KeyboardEvent into a canonical chord string (e.g. "Alt+Shift+P", "Mod+Enter").
 * Returns null if only a modifier key was pressed.
 */
export function normalizeKeyEventToChord(event: {
  key: string;
  code?: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}): string | null {
  if (MODIFIER_KEYS.has(event.key)) return null;
  const parts: string[] = [];
  if (event.ctrlKey || event.metaKey) parts.push('Mod');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');
  const keyToken = normalizeKeyToken(event.key, event.code);
  parts.push(keyToken);
  return parts.join('+');
}

export function normalizeChordString(raw: string): string {
  const tokens = raw
    .split('+')
    .map((t) => t.trim())
    .filter(Boolean);
  if (tokens.length === 0) return '';

  let hasMod = false;
  let hasAlt = false;
  let hasShift = false;
  let mainKey = '';

  for (const token of tokens) {
    const lower = token.toLowerCase();
    if (lower === 'mod' || lower === 'ctrl' || lower === 'cmd' || lower === 'meta') {
      hasMod = true;
    } else if (lower === 'alt' || lower === 'option') {
      hasAlt = true;
    } else if (lower === 'shift') {
      hasShift = true;
    } else {
      mainKey = normalizeKeyToken(token);
    }
  }

  if (!mainKey) return '';
  const parts: string[] = [];
  if (hasMod) parts.push('Mod');
  if (hasAlt) parts.push('Alt');
  if (hasShift) parts.push('Shift');
  parts.push(mainKey);
  return parts.join('+');
}

export function detectShortcutConflict(
  commandId: StudioShortcutId,
  rawChord: string,
  currentBindings: StudioShortcutMap,
): ShortcutConflictCheck {
  const chord = normalizeChordString(rawChord);
  if (!chord) {
    return {
      kind: 'invalid',
      message: 'Press a key combination with Alt, Ctrl/Cmd, or a function key.',
    };
  }

  // Require at least one modifier or function key to avoid breaking typing & player single keys
  const hasModifier =
    chord.includes('Mod+') || chord.includes('Alt+') || chord.includes('Shift+');
  const isFunctionKey = /^F\d{1,2}$/.test(chord);

  if (PLAYER_RESERVED_CHORDS[chord]) {
    return {
      kind: 'player-reserved',
      message: `Conflicts with ${PLAYER_RESERVED_CHORDS[chord]}. Choose a different binding.`,
    };
  }

  if (!hasModifier && !isFunctionKey) {
    return {
      kind: 'invalid',
      message:
        'Single unmodified keys conflict with typing and video controls. Include Alt or Ctrl/Cmd.',
    };
  }

  if (BROWSER_RESERVED_CHORDS[chord]) {
    return {
      kind: 'browser-reserved',
      message: `Reserved by browser (${BROWSER_RESERVED_CHORDS[chord]}). Choose a non-conflicting chord.`,
    };
  }

  for (const [otherId, otherChord] of Object.entries(currentBindings) as Array<
    [StudioShortcutId, string]
  >) {
    if (otherId === commandId) continue;
    if (normalizeChordString(otherChord) === chord) {
      const meta = STUDIO_SHORTCUT_DEFINITIONS.find((d) => d.id === otherId);
      return {
        kind: 'studio-duplicate',
        message: `Already assigned to "${meta?.label ?? otherId}".`,
        conflictingCommandId: otherId,
      };
    }
  }

  return { kind: 'none', message: null };
}

export function matchesShortcutChord(
  event: {
    key: string;
    code?: string;
    ctrlKey: boolean;
    metaKey: boolean;
    altKey: boolean;
    shiftKey: boolean;
  },
  configuredChord: string,
): boolean {
  const eventChord = normalizeKeyEventToChord(event);
  if (!eventChord) return false;
  return eventChord === normalizeChordString(configuredChord);
}

export function formatChordForDisplay(chord: string): string {
  const isMac =
    typeof navigator !== 'undefined' &&
    /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
  return normalizeChordString(chord)
    .replace(/\bMod\b/g, isMac ? '⌘' : 'Ctrl')
    .replace(/\bAlt\b/g, isMac ? '⌥' : 'Alt')
    .replace(/\bShift\b/g, isMac ? '⇧' : 'Shift');
}

export function loadStudioShortcuts(): StudioShortcutMap {
  const defaults = getDefaultStudioShortcuts();
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = window.localStorage.getItem(STUDIO_SHORTCUTS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<Record<StudioShortcutId, string>>;
    const merged: StudioShortcutMap = { ...defaults };
    for (const def of STUDIO_SHORTCUT_DEFINITIONS) {
      const candidate = parsed[def.id];
      if (typeof candidate === 'string' && candidate.trim()) {
        const check = detectShortcutConflict(def.id, candidate, merged);
        if (check.kind === 'none') {
          merged[def.id] = normalizeChordString(candidate);
        }
      }
    }
    return merged;
  } catch {
    return defaults;
  }
}

export function saveStudioShortcuts(bindings: StudioShortcutMap): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      STUDIO_SHORTCUTS_STORAGE_KEY,
      JSON.stringify(bindings),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function resetStudioShortcuts(): StudioShortcutMap {
  const defaults = getDefaultStudioShortcuts();
  saveStudioShortcuts(defaults);
  return defaults;
}
