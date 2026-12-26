import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Check, Copy, FolderPlus, Plus, Search, Sigma, Trash2 } from 'lucide-react';
import { AIMathMarkdown } from '@/components/ai-studio/AIMathMarkdown';
import { sanitizeAIText } from '@/lib/ai/saveToLocusTools';
import { ToolCollectionBar } from '@/components/tools/ToolCollectionBar';
import {
  UniverseScopePill,
  UniverseScopeSelector,
} from '@/components/tools/UniverseScopeControl';
import {
  ImportExportActions,
  SmartModuleEmptyState,
} from '@/components/ui/ImportExportActions';
import type { SmartImportCommitPayload } from '@/components/ui/SmartAiImportModal';
import {
  isItemVisibleInUniverse,
  type UniverseScope,
} from '@/features/universe/universeUtils';
import { useToolCollections } from '@/hooks/useToolCollections';
import {
  resolveToolWorkspaceId,
  TOOL_COLLECTION_META,
  updateTargetWorkspaceCollectionPayload,
} from '@/lib/toolCollections';
import { cn } from '@/lib/utils';
import { useUniverseStore } from '@/stores/useUniverseStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { pushSmartToast } from '@/components/ui/SmartToast';
import {
  ConfirmDeleteDialog,
  useDeleteConfirmation,
} from '@/components/ui/ConfirmDeleteDialog';
import { exportJsonBackup } from '@/utils/smartImportParser';

interface FormulaEntry {
  id: string;
  subject: string;
  title: string;
  expression: string;
  note: string;
  universeScope?: UniverseScope;
}

interface FormulasPayload {
  formulas: FormulaEntry[];
}

const STARTER_FORMULAS: FormulasPayload = {
  formulas: [
    {
      id: 'fm-1',
      subject: 'Linear Algebra',
      title: 'Eigenvalue Equation',
      expression: 'A · v = λ · v   ⟺   det(A − λI) = 0',
      note: 'Roots of the characteristic polynomial give eigenvalues λ.',
    },
    {
      id: 'fm-2',
      subject: 'Linear Algebra',
      title: 'Orthogonal Projection',
      expression: 'proj_u(v) = ((v · u) / (u · u)) · u',
      note: 'Used in Gram-Schmidt orthogonalization and least squares.',
    },
    {
      id: 'fm-3',
      subject: 'Calculus',
      title: 'Integration by Parts',
      expression: '∫ u dv = u·v − ∫ v du',
      note: 'Choose u via LIATE priority (Log, Inverse trig, Algebraic, Trig, Exp).',
    },
    {
      id: 'fm-4',
      subject: 'Probability',
      title: "Bayes' Theorem",
      expression: 'P(A | B) = [ P(B | A) · P(A) ] / P(B)',
      note: 'Posterior = (Likelihood × Prior) / Evidence.',
    },
    {
      id: 'fm-5',
      subject: 'Algorithms',
      title: 'Master Theorem',
      expression: 'T(n) = a·T(n/b) + f(n),   c_crit = log_b(a)',
      note: 'Compare f(n) polynomially against n^(log_b a).',
    },
  ],
};

const EMPTY_FORMULAS: FormulasPayload = { formulas: [] };

export default function FormulaSheetsTool() {
  const activeWorkspaceId = useWorkspaceStore((s) => s.activeWorkspaceId);
  const workspaces = useWorkspaceStore((s) => s.workspaces);
  const activeUniverse = useUniverseStore((s) => s.activeUniverse);

  const {
    collections,
    activeCollection,
    activePayload,
    isLoading,
    selectCollection,
    createCollection,
    renameCollection,
    duplicateCollection,
    deleteCollection,
    updateCollectionScope,
    saveActivePayload,
    hiddenCount,
    showOtherUniverse,
    setShowOtherUniverse,
  } = useToolCollections<FormulasPayload>({
    toolType: 'formulas',
    starterPayload: STARTER_FORMULAS,
    emptyPayload: EMPTY_FORMULAS,
  });

  const formulas = Array.isArray(activePayload?.formulas)
    ? activePayload.formulas
    : [];
  const universeFormulas = formulas.filter((f) =>
    isItemVisibleInUniverse(f.universeScope, activeUniverse),
  );

  const subjects = Array.from(new Set(universeFormulas.map((f) => f.subject)));
  const [selectedSubject, setSelectedSubject] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  const [newSubject, setNewSubject] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newExpression, setNewExpression] = useState('');
  const [newNote, setNewNote] = useState('');
  const [newScope, setNewScope] = useState<UniverseScope>(activeUniverse);
  const { requestDelete, dialogProps } = useDeleteConfirmation();
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setNewScope(activeUniverse);
  }, [activeUniverse]);

  useEffect(() => {
    setSelectedSubject('All');
  }, [activeCollection?.id]);

  const workspaceLabel =
    activeWorkspaceId === 'all'
      ? 'all-workspaces'
      : workspaces[activeWorkspaceId]?.name ?? activeWorkspaceId;

  const persist = (nextFormulas: FormulaEntry[]) => {
    void saveActivePayload({ formulas: nextFormulas });
  };

  const handleCommitImport = async ({
    data: parsed,
    selectedIndices,
    targetWorkspaceId,
    mode,
    collectionTarget,
    newCollectionName,
  }: SmartImportCommitPayload) => {
    if (parsed.moduleId !== 'formulas') return;
    const picked: FormulaEntry[] = selectedIndices
      .map((i) => parsed.items[i])
      .filter((f): f is NonNullable<typeof f> => Boolean(f))
      .map((f) => ({ ...f, universeScope: activeUniverse }));
    if (picked.length === 0) return;

    if (collectionTarget === 'new') {
      const name =
        newCollectionName?.trim() ||
        picked[0]?.subject ||
        'Imported Formula Sheet';
      await createCollection(name, { formulas: picked }, activeUniverse, targetWorkspaceId);
    } else if (
      resolveToolWorkspaceId(targetWorkspaceId) ===
      (activeCollection?.workspaceId ?? resolveToolWorkspaceId(activeWorkspaceId))
    ) {
      const base = mode === 'replace' ? [] : formulas;
      await saveActivePayload({ formulas: [...picked, ...base] });
    } else {
      await updateTargetWorkspaceCollectionPayload<FormulasPayload>(
        'formulas',
        targetWorkspaceId,
        STARTER_FORMULAS,
        (existing) => ({
          formulas:
            mode === 'replace'
              ? picked
              : [...picked, ...(Array.isArray(existing?.formulas) ? existing.formulas : [])],
        }),
      );
    }
    setSelectedSubject('All');
  };

  const handleExport = () =>
    exportJsonBackup('formulas', activeCollection?.name ?? workspaceLabel, {
      formulas: universeFormulas,
    });

  const handleCopy = async (entry: FormulaEntry) => {
    try {
      await navigator.clipboard.writeText(entry.expression);
      setCopiedId(entry.id);
      pushSmartToast(`Copied "${entry.title}"`, 'success');
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === entry.id ? null : prev));
      }, 1800);
    } catch {
      pushSmartToast('Could not copy to clipboard', 'info');
    }
  };

  const handleAddFormula = (event: FormEvent) => {
    event.preventDefault();
    if (!newTitle.trim() || !newExpression.trim()) {
      setFormError('Enter both a formula title and mathematical expression.');
      return;
    }
    setFormError(null);
    const created: FormulaEntry = {
      id: `fm-${Date.now().toString(36)}`,
      subject: newSubject.trim() || 'General',
      title: newTitle.trim(),
      expression: newExpression.trim(),
      note: newNote.trim(),
      universeScope: newScope,
    };
    persist([created, ...formulas]);
    setNewTitle('');
    setNewExpression('');
    setNewNote('');
  };

  const handleScopeChange = (id: string, nextScope: UniverseScope) => {
    persist(
      formulas.map((f) => (f.id === id ? { ...f, universeScope: nextScope } : f)),
    );
  };

  const handleDeleteFormula = (id: string) => {
    const target = formulas.find((f) => f.id === id);
    requestDelete({
      title: 'Delete formula?',
      description: target
        ? `Remove "${target.title}" from your formula sheet?`
        : 'Remove this formula from your sheet?',
      confirmLabel: 'Delete Formula',
      onConfirm: () => {
        persist(formulas.filter((f) => f.id !== id));
      },
    });
  };

  const q = searchQuery.trim().toLowerCase();
  const filteredFormulas = universeFormulas.filter((f) => {
    const matchesSubject =
      selectedSubject === 'All' || f.subject === selectedSubject;
    const matchesQuery =
      !q ||
      f.title.toLowerCase().includes(q) ||
      f.expression.toLowerCase().includes(q) ||
      f.subject.toLowerCase().includes(q) ||
      f.note.toLowerCase().includes(q);
    return matchesSubject && matchesQuery;
  });

  return (
    <div className="space-y-4">
      <ToolCollectionBar
        toolType="formulas"
        collections={collections}
        activeCollection={activeCollection}
        activePayload={activePayload}
        onSelect={selectCollection}
        onCreate={(name) => createCollection(name, EMPTY_FORMULAS, activeUniverse)}
        onRename={renameCollection}
        onDuplicate={duplicateCollection}
        onDelete={deleteCollection}
        onScopeChange={updateCollectionScope}
        hiddenCount={hiddenCount}
        showOtherUniverse={showOtherUniverse}
        onToggleShowOtherUniverse={() => setShowOtherUniverse((v) => !v)}
      />

      {!isLoading && !activeCollection ? (
        <div className="glass-card flex flex-col items-center justify-center rounded-locus-lg p-8 text-center">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            No formula sheets in this view yet
          </p>
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Create a new sheet to organize equations by subject or exam unit.
          </p>
          <button
            type="button"
            onClick={() => void createCollection('New Formula Sheet', EMPTY_FORMULAS, activeUniverse)}
            className="locus-accent-btn mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-locus-sm px-4 text-xs font-semibold whitespace-nowrap"
          >
            <FolderPlus className="h-4 w-4" aria-hidden="true" />
            <span>Create Sheet</span>
          </button>
        </div>
      ) : (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* LEFT: Formula Cards Catalog */}
      <section
        aria-label="Formula reference sheets"
        className="glass-card rounded-locus-lg p-5 sm:p-6 lg:col-span-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold text-[var(--text-primary)]">
              {activeCollection?.name ?? 'Quick-Reference Formula Vault'}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              Monospace &amp; Unicode equations with 1-click copy for exams and derivations.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative block w-full sm:w-48">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search formulas"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter formulas..."
                className="min-h-[38px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] pr-3 pl-9 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </label>
            <ImportExportActions
              moduleId="formulas"
              open={importOpen}
              onOpenChange={setImportOpen}
              onCommitImport={handleCommitImport}
              onExport={handleExport}
              activeCollectionName={activeCollection?.name}
              collectionUnitLabel={TOOL_COLLECTION_META.formulas.singular}
            />
          </div>
        </div>

        {/* Subject filter tabs */}
        <div className="mt-4 flex flex-wrap gap-1.5 border-b border-[var(--border-subtle)] pb-3">
          {['All', ...subjects].map((subj) => (
            <button
              key={subj}
              type="button"
              onClick={() => setSelectedSubject(subj)}
              className={cn(
                'rounded-locus-sm px-3 py-1.5 text-xs font-medium whitespace-nowrap transition',
                selectedSubject === subj
                  ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
              )}
            >
              {subj}
            </button>
          ))}
        </div>

        {/* Formula Grid */}
        <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {universeFormulas.length === 0 ? (
            <div className="col-span-full">
              <SmartModuleEmptyState
                title="No formulas saved in this workspace yet"
                description="Add equations manually or generate a clean Unicode formula sheet from any AI in seconds."
                manualLabel="Create Manually"
                onCreateManual={() => titleInputRef.current?.focus()}
                onOpenAiImport={() => setImportOpen(true)}
              />
            </div>
          ) : filteredFormulas.length === 0 ? (
            <div className="col-span-full rounded-locus-md border border-dashed border-[var(--border-subtle)] py-10 text-center text-xs text-[var(--text-muted)]">
              No matching formulas found.
            </div>
          ) : (
            filteredFormulas.map((entry) => {
              const isCopied = copiedId === entry.id;
              return (
                <article
                  key={entry.id}
                  className="flex flex-col justify-between rounded-locus-md bg-[var(--bg-pill-track)]/75 p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-[var(--text-muted)]">
                          {entry.subject}
                        </p>
                        <h3 className="mt-0.5 text-sm font-semibold text-[var(--text-primary)]">
                          {entry.title}
                        </h3>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => void handleCopy(entry)}
                          aria-label={`Copy formula '${entry.title}'`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-glass)] text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
                        >
                          {isCopied ? (
                            <Check
                              className="h-3.5 w-3.5 text-emerald-600 [[data-mode=extra-dark]_&]:text-emerald-400"
                              aria-hidden="true"
                            />
                          ) : (
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteFormula(entry.id)}
                          aria-label={`Delete formula '${entry.title}'`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-locus-sm text-[var(--text-muted)] transition hover:text-rose-600 [[data-mode=extra-dark]_&]:hover:text-rose-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <div className="mt-3 overflow-x-auto rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3 py-2.5 text-sm text-[var(--text-primary)]">
                      {(() => {
                        const cleanExpr = sanitizeAIText(entry.expression);
                        const hasLatex =
                          /\\(?:frac|sum|int|sqrt|alpha|beta|gamma|theta|lambda|sigma|pi|infty|cdot|times|pm|leq|geq|neq|approx|partial|nabla|vec|hat|bar|overline|left|right|binom|lim|log|ln|sin|cos|tan)\b|\$|\^{|_{/.test(
                            cleanExpr,
                          );
                        if (!hasLatex) {
                          return (
                            <code className="whitespace-pre-wrap font-mono text-xs text-[var(--accent-primary)]">
                              {cleanExpr}
                            </code>
                          );
                        }
                        const normalized =
                          cleanExpr.includes('$') ? cleanExpr : `$$\n${cleanExpr}\n$$`;
                        return <AIMathMarkdown content={normalized} />;
                      })()}
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    {entry.note ? (
                      <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                        {entry.note}
                      </p>
                    ) : (
                      <span />
                    )}
                    <UniverseScopePill
                      scope={entry.universeScope}
                      onChange={(nextScope) => handleScopeChange(entry.id, nextScope)}
                    />
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>

      {/* RIGHT: Add Custom Formula */}
      <section
        aria-labelledby="add-formula-heading"
        className="glass-card rounded-locus-lg p-5 sm:p-6 lg:col-span-4"
      >
        <div className="flex items-center gap-2">
          <Sigma
            className="h-4 w-4 text-[var(--accent-primary)]"
            aria-hidden="true"
          />
          <h2
            id="add-formula-heading"
            className="font-display text-xl font-semibold text-[var(--text-primary)]"
          >
            Add Formula
          </h2>
        </div>

        <form onSubmit={handleAddFormula} noValidate className="mt-4 space-y-3.5">
          <div>
            <label
              htmlFor="formula-subject-input"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Subject
            </label>
            <input
              id="formula-subject-input"
              type="text"
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value)}
              placeholder="e.g., Signal Processing"
              className="mt-1.5 min-h-[42px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="formula-title-input"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Formula Name
            </label>
            <input
              ref={titleInputRef}
              id="formula-title-input"
              type="text"
              value={newTitle}
              onChange={(e) => {
                setNewTitle(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="e.g., Euler's Identity"
              className="mt-1.5 min-h-[42px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="formula-expr-input"
              className="block text-xs font-medium text-[var(--text-secondary)]"
            >
              Expression (Monospace / Unicode)
            </label>
            <input
              id="formula-expr-input"
              type="text"
              value={newExpression}
              onChange={(e) => {
                setNewExpression(e.target.value);
                if (formError) setFormError(null);
              }}
              placeholder="e.g., e^(iπ) + 1 = 0"
              className="mt-1.5 min-h-[42px] w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] px-3.5 font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <div>
            <button
              type="button"
              aria-expanded={showAdvanced}
              onClick={() => setShowAdvanced((v) => !v)}
              className="text-xs font-medium text-[var(--text-secondary)] underline-offset-4 transition hover:text-[var(--text-primary)] hover:underline"
            >
              {showAdvanced ? 'Hide more options' : 'More options (Exam Note & Scope)'}
            </button>

            {showAdvanced ? (
              <div className="mt-3 space-y-3.5 border-t border-[var(--border-subtle)] pt-3">
                <div>
                  <label
                    htmlFor="formula-note-input"
                    className="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Exam Note (optional)
                  </label>
                  <textarea
                    id="formula-note-input"
                    rows={2}
                    value={newNote}
                    onChange={(e) => setNewNote(e.target.value)}
                    placeholder="When to apply or edge-case reminder..."
                    className="mt-1.5 w-full rounded-locus-sm border border-[var(--border-subtle)] bg-[var(--bg-input)] p-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>

                <UniverseScopeSelector
                  value={newScope}
                  onChange={setNewScope}
                  compact
                  label="Visible in Universe"
                />
              </div>
            ) : null}
          </div>

          {formError ? (
            <p role="alert" className="text-xs font-medium text-rose-600 [[data-mode=extra-dark]_&]:text-rose-400">
              {formError}
            </p>
          ) : null}

          <button
            type="submit"
            className="locus-accent-btn inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-locus-md px-4 text-sm font-semibold"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Save Formula Card</span>
          </button>
        </form>
      </section>
    </div>
      )}
      <ConfirmDeleteDialog {...dialogProps} />
    </div>
  );
}
