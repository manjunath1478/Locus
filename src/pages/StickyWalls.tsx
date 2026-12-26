import { StickyWallsBoard } from '@/features/sticky-walls/StickyWallsBoard';
import { useStudySidePanelBridge } from '@/features/study-mode/StudySidePanelContext';
import { cn } from '@/lib/utils';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';

export default function StickyWallsPage() {
  const { isEmbeddedInStudyPanel } = useStudySidePanelBridge();
  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);

  const activeWorkspaceName =
    activeWorkspaceId === 'all'
      ? 'All Workspaces'
      : workspaces[activeWorkspaceId]?.name ?? 'Active Workspace';

  return (
    <div
      className={cn(
        'mx-auto w-full',
        isEmbeddedInStudyPanel
          ? 'px-3.5 pt-4 pb-8'
          : 'workspace-page',
      )}
    >
      <StickyWallsBoard workspaceName={activeWorkspaceName} />
    </div>
  );
}
