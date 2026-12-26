import { FileText, Folder as FolderIcon, Layers } from 'lucide-react';
import { motion } from 'motion/react';
import type { Folder, Material } from '@/types/database';
import { WorkspaceBranch } from '@/components/ui/WorkspaceBranch';
import { cn } from '@/lib/utils';
import { FlowButton } from '@/components/ui/FlowButton';

export function FolderBranch({
  folders,
  active,
  select,
  materials = [],
  onOpenMaterial,
}: {
  folders: Folder[];
  active: string | null;
  select: (id: string | null) => void;
  materials?: Material[];
  onOpenMaterial?: (mat: Material) => void;
}) {
  const children = new Map<string | null, Folder[]>();
  const ids = new Set(folders.map((f) => f.id));
  for (const f of folders) {
    const key = f.parent_id && ids.has(f.parent_id) ? f.parent_id : null;
    const list = children.get(key) ?? [];
    list.push(f);
    children.set(key, list);
  }

  const materialsByFolder = new Map<string, Material[]>();
  for (const mat of materials) {
    if (!mat.folder_id) continue;
    const bucket = materialsByFolder.get(mat.folder_id) ?? [];
    bucket.push(mat);
    materialsByFolder.set(mat.folder_id, bucket);
  }

  function renderMaterialLeaf(mat: Material) {
    return (
      <FlowButton
        variant="ghost"
        size="sm"
        key={`mat-${mat.id}`}
        onClick={() => onOpenMaterial?.(mat)}
        title={mat.title}
        className="flex min-w-full items-center gap-2 text-left px-2 py-1.5"
      >
        <span className="flex min-w-0 items-center gap-2">
          <FileText
            size={15}
            aria-hidden="true"
            className="shrink-0 text-[var(--text-muted)]"
          />
          <span className="truncate">{mat.title}</span>
        </span>
        <span className="shrink-0 font-mono text-[10px] uppercase text-[var(--text-muted)]">
          {mat.file_type}
        </span>
      </FlowButton>
    );
  }

  function entries(parent: string | null, visited = new Set<string>()): React.ReactNode {
    return (children.get(parent) ?? [])
      .filter((folder) => !visited.has(folder.id))
      .map((folder) => {
        const nextVisited = new Set(visited);
        nextVisited.add(folder.id);
        const subFolders = (children.get(folder.id) ?? []).filter(
          (child) => !nextVisited.has(child.id),
        );
        const folderMaterials = onOpenMaterial ? (materialsByFolder.get(folder.id) ?? []) : [];
        const hasChildren = subFolders.length > 0 || folderMaterials.length > 0;
        const isSelected = active === folder.id;

      if (!hasChildren) {
        return (
          <motion.button
            type="button"
            key={folder.id}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            aria-current={isSelected ? 'page' : undefined}
            onClick={() => select(folder.id)}
            title={folder.name}
            className={cn(
              'flex min-w-full items-center gap-2 px-2.5 py-1.5 text-left rounded-locus-sm border transition',
              isSelected
                ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[0_0_12px_color-mix(in_srgb,var(--accent-primary)_20%)]'
                : 'border-transparent bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
            )}
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <FolderIcon
                aria-hidden="true"
                size={16}
                className="shrink-0"
                style={{ color: folder.color }}
              />
              <span className="truncate">{folder.name}</span>
            </span>
          </motion.button>
        );
      }

      return (
        <motion.div
          key={folder.id}
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ type: 'spring', stiffness: 380, damping: 30 }}
        >
          <WorkspaceBranch
            key={`branch-${folder.id}`}
            title={folder.name}
            initiallyOpen={isSelected}
            icon={
              <FolderIcon
                aria-hidden="true"
                size={17}
                style={{ color: folder.color }}
              />
            }
            rightSlot={
              <span className="font-mono text-[10.5px] tabular-nums text-[var(--text-muted)]">
                {folderMaterials.length + subFolders.length}
              </span>
            }
          >
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              aria-current={isSelected ? 'page' : undefined}
              onClick={() => select(folder.id)}
              className={cn(
                'flex min-w-full items-center gap-2 px-2.5 py-1.5 text-left rounded-locus-sm border transition',
                isSelected
                  ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[0_0_12px_color-mix(in_srgb,var(--accent-primary)_20%)]'
                  : 'border-transparent bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
              )}
            >
              <span className="flex min-w-0 items-center gap-2">
                <FolderIcon
                  aria-hidden="true"
                  size={15}
                  style={{ color: folder.color }}
                />
                <span className="truncate">Open {folder.name}</span>
              </span>
            </motion.button>
            {entries(folder.id, nextVisited)}
            {folderMaterials.map(renderMaterialLeaf)}
          </WorkspaceBranch>
        </motion.div>
      );
    });
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 380, damping: 30 }}
      className="glass-card rounded-locus-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 shadow-sm"
    >
      <WorkspaceBranch
        title="Folder tree"
        icon={<Layers size={18} className="text-[var(--text-secondary)]" />}
        rightSlot={
          <span className="font-mono text-[10.5px] tabular-nums text-[var(--text-muted)]">
            {folders.length}
          </span>
        }
      >
        <motion.button
          type="button"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          aria-current={!active ? 'page' : undefined}
          className={cn(
            'flex min-w-full items-center gap-2 px-2.5 py-1.5 text-left rounded-locus-sm border transition',
            !active
              ? 'border-[var(--accent-border)] bg-[var(--accent-soft)] text-[var(--text-primary)] shadow-[0_0_12px_color-mix(in_srgb,var(--accent-primary)_20%)]'
              : 'border-transparent bg-[var(--bg-pill-track)] text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]',
          )}
          onClick={() => select(null)}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <FolderIcon
              aria-hidden="true"
              size={16}
              className={cn(!active ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]')}
            />
            <span className="truncate">All folders</span>
          </span>
        </motion.button>
        {entries(null)}
      </WorkspaceBranch>
    </motion.div>
  );
}
