import { useEffect, useRef, useState } from 'react';
import { Eraser, Loader2, Plus, Terminal as TerminalIcon, Trash2, X } from 'lucide-react';
import type {
  CodeStudioTerminalDockState,
  TerminalSessionState,
} from '@/lib/codeStudioWorkbench';
import { cn } from '@/lib/utils';

export interface StudioTerminalProps {
  sessionId: string;
  sessionTitle?: string;
  initialLines?: readonly string[];
  initialHistory?: readonly string[];
  onCommand: (command: string) => Promise<{ lines: string[]; clear?: boolean }>;
  onRecordHistory?: (command: string) => void;
  onAppendLines?: (lines: string[]) => void;
  onCleared?: () => void;
  streamEvent?: { id: number; text: string; isError?: boolean } | null;
  className?: string;
}

function getXtermTheme() {
  const isDark =
    typeof document !== 'undefined' &&
    document.documentElement.getAttribute('data-mode') === 'extra-dark';
  if (isDark) {
    return {
      background: '#000000',
      foreground: '#e5e7eb',
      cursor: '#38bdf8',
      selectionBackground: 'rgba(56, 189, 248, 0.25)',
    };
  }
  return {
    background: '#f8fafc',
    foreground: '#0f172a',
    cursor: '#2563eb',
    selectionBackground: 'rgba(37, 99, 235, 0.2)',
  };
}

export function StudioTerminal({
  sessionId,
  sessionTitle = 'Terminal 1',
  initialLines = [],
  initialHistory = [],
  onCommand,
  onRecordHistory,
  onAppendLines,
  onCleared,
  streamEvent,
  className,
}: StudioTerminalProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<import('@xterm/xterm').Terminal | null>(null);
  const onCommandRef = useRef(onCommand);
  const onRecordHistoryRef = useRef(onRecordHistory);
  const onAppendLinesRef = useRef(onAppendLines);
  const onClearedRef = useRef(onCleared);
  const lastStreamIdRef = useRef<number>(streamEvent?.id ?? 0);

  const [ready, setReady] = useState(false);

  onCommandRef.current = onCommand;
  onRecordHistoryRef.current = onRecordHistory;
  onAppendLinesRef.current = onAppendLines;
  onClearedRef.current = onCleared;

  useEffect(() => {
    let disposed = false;
    let resizeObserver: ResizeObserver | null = null;
    let modeObserver: MutationObserver | null = null;
    let buffer = '';
    const history: string[] = [...initialHistory];
    let historyCursor = history.length;

    void Promise.all([
      import('@xterm/xterm'),
      import('@xterm/addon-fit'),
      import('@xterm/xterm/css/xterm.css'),
    ]).then(([xtermMod, fitMod]) => {
      if (disposed || !containerRef.current) return;

      const TerminalCtor = xtermMod.Terminal;
      const FitAddonCtor = fitMod.FitAddon;
      const term = new TerminalCtor({
        cursorBlink: true,
        fontSize: 12,
        lineHeight: 1.35,
        fontFamily:
          'JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        theme: getXtermTheme(),
        convertEol: true,
      });
      const fitAddon = new FitAddonCtor();
      term.loadAddon(fitAddon);
      term.open(containerRef.current);
      try {
        fitAddon.fit();
      } catch {
        // Fit retries on ResizeObserver
      }
      termRef.current = term;

      const promptPrefix = `\x1b[36mlocus:${sessionTitle.toLowerCase().replace(/\s+/g, '-')}\x1b[0m $ `;

      const writePrompt = () => {
        term.write(`\r\n${promptPrefix}`);
      };

      if (initialLines.length > 0) {
        for (const line of initialLines) {
          term.writeln(line);
        }
      } else {
        term.writeln(
          `LOCUS Code Studio · ${sessionTitle} (Local Workspace & Git). Type "help" for commands.`,
        );
      }
      term.write(promptPrefix);

      term.onData((data) => {
        if (data === '\r') {
          const cmd = buffer;
          buffer = '';
          if (cmd.trim()) {
            history.push(cmd);
            historyCursor = history.length;
            onRecordHistoryRef.current?.(cmd);
          }
          term.write('\r\n');
          if (cmd.trim() === 'history') {
            const histLines =
              history.length > 0
                ? history.map((h, i) => `  ${String(i + 1).padStart(3)}  ${h}`)
                : ['(empty history)'];
            for (const line of histLines) term.writeln(line);
            onAppendLinesRef.current?.([`$ ${cmd}`, ...histLines]);
            term.write(promptPrefix);
            return;
          }
          void onCommandRef
            .current(cmd)
            .then((res) => {
              if (res.clear) {
                term.clear();
                onClearedRef.current?.();
              } else {
                for (const line of res.lines) {
                  term.writeln(line);
                }
                if (cmd.trim() || res.lines.length > 0) {
                  onAppendLinesRef.current?.([
                    ...(cmd.trim() ? [`$ ${cmd}`] : []),
                    ...res.lines,
                  ]);
                }
              }
              term.write(promptPrefix);
            })
            .catch((err) => {
              const errMsg = err instanceof Error ? err.message : String(err);
              term.writeln(`\x1b[31m${errMsg}\x1b[0m`);
              onAppendLinesRef.current?.([`$ ${cmd}`, errMsg]);
              writePrompt();
            });
          return;
        }

        // Ctrl+C cancels current input buffer
        if (data === '\u0003') {
          buffer = '';
          term.write('^C');
          writePrompt();
          return;
        }

        // Backspace
        if (data === '\u007f') {
          if (buffer.length > 0) {
            buffer = buffer.slice(0, -1);
            term.write('\b \b');
          }
          return;
        }

        // Arrow Up (history)
        if (data === '\x1b[A') {
          if (history.length > 0 && historyCursor > 0) {
            historyCursor -= 1;
            const prev = history[historyCursor] ?? '';
            term.write(`\r\x1b[K${promptPrefix}${prev}`);
            buffer = prev;
          }
          return;
        }

        // Arrow Down (history)
        if (data === '\x1b[B') {
          if (historyCursor < history.length - 1) {
            historyCursor += 1;
            const next = history[historyCursor] ?? '';
            term.write(`\r\x1b[K${promptPrefix}${next}`);
            buffer = next;
          } else {
            historyCursor = history.length;
            term.write(`\r\x1b[K${promptPrefix}`);
            buffer = '';
          }
          return;
        }

        // Ignore other escape sequences
        if (data.startsWith('\x1b')) return;

        buffer += data;
        term.write(data);
      });

      if (typeof ResizeObserver !== 'undefined') {
        resizeObserver = new ResizeObserver(() => {
          try {
            fitAddon.fit();
          } catch {
            // Ignore zero-height transition
          }
        });
        resizeObserver.observe(containerRef.current);
      }

      if (typeof document !== 'undefined') {
        modeObserver = new MutationObserver(() => {
          term.options.theme = getXtermTheme();
        });
        modeObserver.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ['data-mode'],
        });
      }

      setReady(true);
    });

    return () => {
      disposed = true;
      resizeObserver?.disconnect();
      modeObserver?.disconnect();
      termRef.current?.dispose();
      termRef.current = null;
    };
    // Remount cleanly per sessionId so switching terminal tabs restores that session's transcript
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId]);

  // Stream runtime execution stdout/stderr into xterm cleanly
  useEffect(() => {
    const term = termRef.current;
    if (!term || !streamEvent || streamEvent.id === lastStreamIdRef.current) {
      return;
    }
    lastStreamIdRef.current = streamEvent.id;
    term.write('\r\n');
    const lines = streamEvent.text.split('\n');
    for (const line of lines) {
      term.writeln(streamEvent.isError ? `\x1b[31m${line}\x1b[0m` : line);
    }
    const promptPrefix = `\x1b[36mlocus:${sessionTitle.toLowerCase().replace(/\s+/g, '-')}\x1b[0m $ `;
    term.write(promptPrefix);
  }, [streamEvent, sessionTitle]);

  return (
    <div
      data-testid="studio-xterm-terminal"
      onKeyDown={(e) => {
        if (!e.altKey && e.key !== 'F1') {
          e.stopPropagation();
        }
      }}
      className={cn('relative h-full w-full overflow-hidden p-2', className)}
    >
      {!ready ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
          <Loader2
            className="h-3.5 w-3.5 animate-spin text-[var(--accent-primary)]"
            aria-hidden="true"
          />
          <span>Initializing xterm.js terminal...</span>
        </div>
      ) : null}
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}

export interface StudioTerminalDockProps {
  dock: CodeStudioTerminalDockState;
  onSelectSession: (sessionId: string) => void;
  onCreateSession: () => void;
  onCloseSession: (sessionId: string) => void;
  onClearSession: (sessionId: string) => void;
  onRecordHistory: (sessionId: string, command: string) => void;
  onAppendLines: (sessionId: string, lines: string[]) => void;
  onCommand: (command: string) => Promise<{ lines: string[]; clear?: boolean }>;
  streamEvent?: { id: number; text: string; isError?: boolean } | null;
}

export function StudioTerminalDock({
  dock,
  onSelectSession,
  onCreateSession,
  onCloseSession,
  onClearSession,
  onRecordHistory,
  onAppendLines,
  onCommand,
  streamEvent,
}: StudioTerminalDockProps) {
  const [clearEpoch, setClearEpoch] = useState(0);
  const activeSession: TerminalSessionState =
    dock.sessions.find((s) => s.id === dock.activeSessionId) ?? dock.sessions[0]!;

  return (
    <div
      data-testid="studio-terminal-dock"
      className="flex h-full min-h-0 flex-col overflow-hidden"
    >
      {/* Multi-Session Terminal Tab Strip */}
      <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1">
        <div className="flex min-w-0 items-center gap-1 overflow-x-auto">
          {dock.sessions.map((session) => {
            const isActive = session.id === activeSession.id;
            return (
              <div
                key={session.id}
                data-testid={`studio-terminal-session-${session.id}`}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1 rounded-locus-xs border px-2 py-0.5 font-mono text-[10px] transition whitespace-nowrap',
                  isActive
                    ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] font-semibold text-[var(--accent-primary)]'
                    : 'border-transparent text-[var(--text-muted)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
                )}
              >
                <button
                  type="button"
                  onClick={() => onSelectSession(session.id)}
                  className="inline-flex items-center gap-1"
                >
                  <TerminalIcon className="h-2.5 w-2.5" aria-hidden="true" />
                  <span>{session.title}</span>
                </button>
                {dock.sessions.length > 1 ? (
                  <button
                    type="button"
                    aria-label={`Kill ${session.title}`}
                    onClick={() => onCloseSession(session.id)}
                    className="rounded p-0.5 hover:bg-[var(--bg-pill-track)]"
                  >
                    <X className="h-2.5 w-2.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            data-testid="studio-new-terminal-btn"
            onClick={onCreateSession}
            title="New terminal session"
            className="inline-flex h-6 items-center gap-1 rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 font-mono text-[10px] font-medium text-[var(--text-secondary)] whitespace-nowrap transition hover:text-[var(--text-primary)]"
          >
            <Plus className="h-2.5 w-2.5" aria-hidden="true" />
            <span>New</span>
          </button>
          <button
            type="button"
            data-testid="studio-clear-terminal-btn"
            onClick={() => {
              onClearSession(activeSession.id);
              setClearEpoch((n) => n + 1);
            }}
            title="Clear active terminal"
            aria-label="Clear active terminal"
            className="inline-flex h-6 w-6 items-center justify-center rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
          >
            <Eraser className="h-3 w-3" aria-hidden="true" />
          </button>
          {dock.sessions.length > 1 ? (
            <button
              type="button"
              data-testid="studio-kill-terminal-btn"
              onClick={() => onCloseSession(activeSession.id)}
              title="Kill active terminal session"
              aria-label="Kill active terminal session"
              className="inline-flex h-6 w-6 items-center justify-center rounded-locus-xs border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] transition hover:text-rose-500"
            >
              <Trash2 className="h-3 w-3" aria-hidden="true" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-hidden">
        <StudioTerminal
          key={`${activeSession.id}:${clearEpoch}`}
          sessionId={activeSession.id}
          sessionTitle={activeSession.title}
          initialLines={activeSession.lines}
          initialHistory={activeSession.history}
          onCommand={onCommand}
          onRecordHistory={(cmd) => onRecordHistory(activeSession.id, cmd)}
          onAppendLines={(lines) => onAppendLines(activeSession.id, lines)}
          onCleared={() => onClearSession(activeSession.id)}
          streamEvent={streamEvent}
        />
      </div>
    </div>
  );
}
