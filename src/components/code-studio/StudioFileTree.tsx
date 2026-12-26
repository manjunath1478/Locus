import { useMemo, type ReactNode } from 'react';
import { FileCode2, Folder } from 'lucide-react';
import { WorkspaceBranch, treeBranchItemClass } from '@/components/ui/WorkspaceBranch';
import { cn } from '@/lib/utils';

interface Directory {
  folders: Map<string, Directory>;
  files: string[];
}

const directory = (): Directory => ({ folders: new Map(), files: [] });

export function StudioFileTree({
  paths,
  active,
  children,
}: {
  paths: string[];
  active: string;
  children: (path: string, name: string) => ReactNode;
}) {
  const root = useMemo(() => {
    const next = directory();
    for (const path of paths) {
      let parent = next;
      for (const part of path.split('/').slice(0, -1)) {
        let child = parent.folders.get(part);
        if (!child) {
          child = directory();
          parent.folders.set(part, child);
        }
        parent = child;
      }
      parent.files.push(path);
    }
    return next;
  }, [paths]);

  function entries(node: Directory): ReactNode {
    const folderNodes = Array.from(node.folders, ([name, sub]) => (
      <WorkspaceBranch
        key={'dir:' + name}
        title={name}
        icon={<Folder size={17} strokeWidth={1.75} />}
      >
        {entries(sub)}
      </WorkspaceBranch>
    ));

    const fileNodes = node.files.map((path) => {
      const isActive = active === path;
      const fileName = path.split('/').at(-1) ?? path;
      return (
        <div
          key={path}
          title={fileName}
          aria-current={isActive ? 'page' : undefined}
          className={cn(
            'branch-link min-w-0',
            treeBranchItemClass(isActive, 'px-2.5 py-0.5 min-h-[34px]'),
          )}
        >
          <FileCode2
            size={15}
            aria-hidden="true"
            className={cn(
              'shrink-0',
              isActive ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]',
            )}
          />
          {children(path, fileName)}
        </div>
      );
    });

    return [...folderNodes, ...fileNodes];
  }

  return (
    <div className="studio-file-tree">
      <WorkspaceBranch
        title="Workspace Files"
        icon={<Folder size={18} strokeWidth={1.75} />}
        rightSlot={
          <span className="font-mono text-[10.5px] tabular-nums text-[var(--text-muted)]">
            {paths.length}
          </span>
        }
      >
        {entries(root)}
      </WorkspaceBranch>
    </div>
  );
}
