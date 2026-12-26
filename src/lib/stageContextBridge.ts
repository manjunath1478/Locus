import { create } from 'zustand';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { usePlayerStore } from '@/stores/usePlayerStore';
import { useWorkspaceStore } from '@/stores/useWorkspaceStore';
import { useWindowManagerStore } from '@/stores/useWindowManagerStore';
import {
  injectNoteMetaHeader,
  parseNoteMeta,
  stripNoteMetaHeader,
} from '@/lib/noteStudioUtils';
import { pushSmartToast } from '@/components/ui/SmartToast';
import type { Material } from '@/types/database';

export const useStageDraft = create<{
  pdf?: { id: string; page: number; zoom: number };
  noteId?: string;
  body?: string;
  chat: { role: string; text: string }[];
  question: string;
  context: string;
  busy: boolean;
  language: string;
  sources: Record<string, string>;
  output: string;
  running: boolean;
}>(() => ({
  chat: [],
  question: '',
  context: '',
  busy: false,
  language: 'python',
  sources: {},
  output: '',
  running: false,
}));
export function usableNote(m?: Material): m is Material {
  if (m?.file_type !== 'note') return false;
  const meta = parseNoteMeta(m.content_md);
  return !meta.isLocked && !meta.trashedAt;
}
export function clock(sec: number) {
  return (
    String(Math.floor(sec / 60)).padStart(2, '0') +
    ':' +
    String(Math.floor(sec % 60)).padStart(2, '0')
  );
}
let timer: ReturnType<typeof setTimeout>;
export function flushStageNote() {
  clearTimeout(timer);
  const { noteId, body } = useStageDraft.getState();
  const lib = useLibraryStore.getState();
  if (!noteId || body === undefined) return;
  const m = lib.materialsById[noteId];
  if (usableNote(m) && stripNoteMetaHeader(m.content_md) !== body)
    void lib.updateMarkdownNote(noteId, {
      contentMd: injectNoteMetaHeader(parseNoteMeta(m.content_md), body),
    });
  useStageDraft.setState({ body: undefined });
}
export function selectStageNote(noteId?: string) {
  if (useStageDraft.getState().noteId !== noteId) {
    flushStageNote();
    useStageDraft.setState({ noteId });
  }
}
export function editStageNote(noteId: string, body: string) {
  selectStageNote(noteId);
  useStageDraft.setState({ body });
  clearTimeout(timer);
  timer = setTimeout(flushStageNote, 400);
}
if (typeof window !== 'undefined')
  window.addEventListener('pagehide', flushStageNote);
export async function quickNote() {
  const ws = useWorkspaceStore.getState().activeWorkspaceId;
  const m = await useLibraryStore
    .getState()
    .createMarkdownNote({
      title: 'Quick Study Note',
      contentMd: '',
      workspaceIds: ws === 'all' ? [] : [ws],
      folderId: null,
      openImmediately: false,
    });
  selectStageNote(m.id);
  return m;
}
export function seekVideoFromNote(timestampSec: number) {
  usePlayerStore.getState().seekTo(timestampSec);
}
export async function sendSnippetToNote({
  text,
  sourceTitle,
  pageNumber,
  timestampSec,
  materialId,
}: {
  text: string;
  sourceTitle?: string;
  pageNumber?: number;
  timestampSec?: number;
  materialId?: string;
}) {
  if (!text.trim()) return;
  const lib = useLibraryStore.getState();
  const target =
    [materialId, useStageDraft.getState().noteId, lib.activeMaterialId]
      .map((id) => lib.materialsById[id ?? ''])
      .find(usableNote) ?? (await quickNote());
  selectStageNote(target.id);
  const before =
    useStageDraft.getState().body ?? stripNoteMetaHeader(target.content_md);
  const cite =
    (sourceTitle ? ' — *' + sourceTitle + '*' : '') +
    (pageNumber ? ' [p.' + pageNumber + ']' : '') +
    (timestampSec !== undefined ? ' [' + clock(timestampSec) + ']' : '');
  editStageNote(
    target.id,
    (before ? before + '\n\n' : '') +
      '> "' +
      text.trim().replace(/\n/g, '\n> ') +
      '"' +
      cite,
  );
  flushStageNote();
  pushSmartToast('Inserted into Note');
}
export function askLumiWithContext(p: {
  prompt: string;
  code?: string;
  language?: string;
  sourceLabel?: string;
}) {
  const seedPrompt = [p.sourceLabel, p.language, p.code]
    .filter(Boolean)
    .join('\n');
  useStageDraft.setState({ context: seedPrompt, question: p.prompt });
  useWindowManagerStore.getState().openSidePanel('lumi', { seedPrompt });
}
useLibraryStore.subscribe((s, old) => {
  if (s.ownerUserId !== old.ownerUserId) {
    clearTimeout(timer);
    useStageDraft.setState(useStageDraft.getInitialState(), true);
    if (old.ownerUserId) {
      const stage = useWindowManagerStore.getState();
      stage.panel({ payloadByTab: {}, open: false, visitedTabs: [] });
      useWindowManagerStore.setState({
        floatingWindows: [],
        splitScreen: {
          ...stage.splitScreen,
          active: false,
          secondaryPayload: undefined,
        },
      });
    }
  }
});
