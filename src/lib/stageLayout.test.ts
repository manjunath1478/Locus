import { test } from 'node:test';
import assert from 'node:assert/strict';
import { useWindowManagerStore as manager } from '../stores/useWindowManagerStore';
import { buildAnnotationDigestMarkdown } from './pdfUtils';
test('responsive window limits, morph payloads, presets and bounds', () => {
  const s = manager.getState;
  const win = { innerWidth: 1440, innerHeight: 900 };
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: win,
  });
  try {
    s().openSidePanel('pdf', { page: 7 });
    s().panel({ width: 950 });
    assert.equal(s().sidePanel.width, 720);
    s().morphSidePanelToFloating();
    const [first] = s().floatingWindows;
    s().cycleWindowOpacity(first.id);
    assert.equal(s().floatingWindows[0].opacity, 0.8);
    s().morphFloatingToSplit(first.id);
    assert.equal(s().splitScreen.secondaryPayload?.page, 7);
    s().setSplitRatio(1);
    assert.equal(s().splitScreen.ratio, 0.72);
    s().swapSplitPanes();
    s().saveCustomPreset('test');
    const custom = s().savedPresets.at(-1)!;
    s().applyWorkspacePreset('revision-sprint');
    assert.equal(s().splitScreen.secondaryKind, 'flashcards');
    s().applyWorkspacePreset(custom.id);
    assert.equal(s().splitScreen.swapped, true);
    s().deleteCustomPreset(custom.id);
    for (const k of ['notes', 'video', 'pdf', 'lumi'] as const)
      s().openFloatingWindow(k);
    assert.equal(s().floatingWindows.length, 3);
    manager.setState(manager.getInitialState(), true);
    win.innerWidth = 850;
    s().openFloatingWindow('notes');
    s().openFloatingWindow('video');
    assert.equal(s().floatingWindows.length, 1);
    manager.setState(manager.getInitialState(), true);
    win.innerWidth = 390;
    s().openFloatingWindow('lumi');
    s().openSplitScreen('tasks');
    assert.equal(s().floatingWindows.length, 0);
    assert.equal(s().splitScreen.active, false);
    assert.equal(s().sidePanel.activeTab, 'tasks');
  } finally {
    Reflect.deleteProperty(globalThis, 'window');
    manager.setState(manager.getInitialState(), true);
  }
});
test('digest sorts pages, keeps bookmarks and links each page once', () => {
  const md = buildAnnotationDigestMarkdown(
    'Linear algebra',
    'm 1',
    {
      4: {
        strokes: [],
        highlights: [],
        comments: [],
        textHighlights: [
          {
            id: 'a',
            kind: 'text_highlight',
            color: 'red',
            text: 'basis',
            rects: [],
            createdAt: '',
          },
        ],
      },
    },
    [4, 1],
  );
  assert.ok(md.indexOf('## Page 1') < md.indexOf('## Page 4'));
  assert.equal(md.match(/## Page 4/g)?.length, 1);
  assert.match(md, /materialId=m%201&page=4/);
  assert.match(md, /> "basis"/);
});
