import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface AIStudioShellProps {
  embedded?: boolean;
  sidebarOpen: boolean;
  onCloseSidebar: () => void;
  sidebar: ReactNode;
  header: ReactNode;
  mainContent: ReactNode;
  canvasPane?: ReactNode;
}

export function AIStudioShell({
  embedded = false,
  sidebarOpen,
  onCloseSidebar,
  sidebar,
  header,
  mainContent,
  canvasPane,
}: AIStudioShellProps) {
  return (
    <div
      data-testid="ai-studio-shell"
      className={cn(
        'relative isolate flex h-full min-h-0 overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]',
        !embedded && 'playground-workspace',
      )}
    >
      {sidebarOpen && (
        <button
          type="button"
          className="absolute inset-0 z-30 bg-black/50 lg:hidden"
          aria-label="Close chat history"
          onClick={onCloseSidebar}
        />
      )}

      <aside
        data-testid="ai-studio-sidebar"
        className={cn(
          'absolute inset-y-0 left-0 z-40 flex w-[268px] shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] transition-transform lg:relative lg:inset-auto lg:z-auto lg:translate-x-0',
          sidebarOpen ? 'translate-x-0' : 'hidden',
        )}
      >
        {sidebar}
      </aside>

      <main className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-[var(--bg-canvas)]">
        {header}
        {mainContent}
      </main>

      {canvasPane}
    </div>
  );
}
