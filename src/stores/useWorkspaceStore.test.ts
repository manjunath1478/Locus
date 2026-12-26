import assert from 'node:assert/strict';
import test from 'node:test';
import { useThemeStore } from './useThemeStore';
import {
  computeNextWorkspaceId,
  computeWorkspaceSwitchDirection,
  createStarterWorkspaces,
  normalizeWorkspaces,
  resolveActiveWorkspaceId,
  slugifyWorkspaceName,
  useWorkspaceStore,
} from './useWorkspaceStore';

test('resolveActiveWorkspaceId respects preferred IDs, exam fallback, and empty safety', () => {
  const { workspaces, workspaceOrder } = normalizeWorkspaces(
    createStarterWorkspaces('user-1'),
  );

  assert.equal(
    resolveActiveWorkspaceId(workspaces, workspaceOrder, ['ws-cie', 'ws-exam']),
    'ws-cie',
  );
  assert.equal(
    resolveActiveWorkspaceId(workspaces, workspaceOrder, ['all']),
    'all',
  );
  assert.equal(
    resolveActiveWorkspaceId(workspaces, workspaceOrder, ['non-existent']),
    'ws-exam',
  );
  assert.equal(resolveActiveWorkspaceId({}, [], ['missing']), 'all');
});

test('computeNextWorkspaceId cycles forward and backward across workspaces and all', () => {
  const order = ['ws-upgrade-yourself', 'ws-cie', 'ws-exam'];

  assert.equal(computeNextWorkspaceId(order, 'ws-upgrade-yourself', 1), 'ws-cie');
  assert.equal(computeNextWorkspaceId(order, 'ws-exam', 1), 'all');
  assert.equal(computeNextWorkspaceId(order, 'all', 1), 'ws-upgrade-yourself');
  assert.equal(computeNextWorkspaceId(order, 'ws-upgrade-yourself', -1), 'all');
  assert.equal(computeNextWorkspaceId(order, 'all', -1), 'ws-exam');
  assert.equal(
    computeNextWorkspaceId(order, 'ws-exam', 1, false),
    'ws-upgrade-yourself',
  );
});

test('useWorkspaceStore manages activeWorkspaceId and switching lifecycle accurately', async () => {
  useWorkspaceStore.getState().resetWorkspaces();
  await useWorkspaceStore.getState().loadWorkspaces('guest-test', true);

  let state = useWorkspaceStore.getState();
  assert.equal(state.isLoaded, true);
  assert.equal(state.isLoading, false);
  assert.equal(state.activeWorkspaceId, 'ws-exam');
  assert.equal(state.previousWorkspaceId, null);
  assert.equal(state.isSwitching, false);
  assert.equal(state.switchCount, 0);

  // Switch backward from Exam -> CIE
  state.setActiveWorkspace('ws-cie');
  state = useWorkspaceStore.getState();
  assert.equal(state.activeWorkspaceId, 'ws-cie');
  assert.equal(state.previousWorkspaceId, 'ws-exam');
  assert.equal(state.switchDirection, -1);
  assert.equal(state.isSwitching, true);
  assert.equal(state.switchCount, 1);
  assert.ok(typeof state.lastSwitchedAt === 'number');

  // Settle transition explicitly
  state.completeWorkspaceSwitch();
  assert.equal(useWorkspaceStore.getState().isSwitching, false);

  // Redundant or invalid switches must be no-ops
  state.setActiveWorkspace('ws-cie');
  state.setActiveWorkspace('ws-does-not-exist');
  assert.equal(useWorkspaceStore.getState().switchCount, 1);
  assert.equal(useWorkspaceStore.getState().activeWorkspaceId, 'ws-cie');

  // Switch to previous workspace toggles back to Exam with forward direction
  useWorkspaceStore.getState().switchToPreviousWorkspace();
  state = useWorkspaceStore.getState();
  assert.equal(state.activeWorkspaceId, 'ws-exam');
  assert.equal(state.previousWorkspaceId, 'ws-cie');
  assert.equal(state.switchDirection, 1);
  assert.equal(state.switchCount, 2);

  // Cycle forward from Exam -> 'all'
  useWorkspaceStore.getState().cycleWorkspace(1);
  assert.equal(useWorkspaceStore.getState().activeWorkspaceId, 'all');
  assert.equal(useWorkspaceStore.getState().getActiveWorkspace(), null);

  // Index selection maps 0 -> Upgrade Yourself, order.length -> 'all'
  useWorkspaceStore.getState().selectWorkspaceByIndex(0);
  assert.equal(
    useWorkspaceStore.getState().activeWorkspaceId,
    'ws-upgrade-yourself',
  );
  assert.equal(
    useWorkspaceStore.getState().getActiveWorkspace()?.name,
    'Upgrade Yourself',
  );

  useWorkspaceStore.getState().completeWorkspaceSwitch();
});

test('useWorkspaceStore honors preferredWorkspaceId, theme_override, CRUD, and safe archiving', async () => {
  useWorkspaceStore.getState().resetWorkspaces();
  await useWorkspaceStore
    .getState()
    .loadWorkspaces('user-alpha', true, 'ws-cie');
  assert.equal(useWorkspaceStore.getState().activeWorkspaceId, 'ws-cie');

  // Create custom workspace with theme override
  const created = await useWorkspaceStore.getState().createWorkspace({
    name: 'GATE 2027',
    badgeColor: '#10B981',
    themeOverride: 'kgf',
  });
  assert.ok(created);
  assert.equal(created.slug, slugifyWorkspaceName('GATE 2027'));
  assert.equal(useWorkspaceStore.getState().activeWorkspaceId, created.id);
  assert.equal(useThemeStore.getState().themeOverride, 'kgf');

  // Update active workspace theme_override updates theme store immediately
  await useWorkspaceStore.getState().updateWorkspace(created.id, {
    theme_override: 'rrr',
    name: 'GATE CS 2027',
  });
  assert.equal(useThemeStore.getState().themeOverride, 'rrr');
  assert.equal(
    useWorkspaceStore.getState().workspaces[created.id]?.name,
    'GATE CS 2027',
  );

  // Reorder moves custom workspace from index 3 -> index 0
  await useWorkspaceStore.getState().reorderWorkspaces(3, 0);
  assert.equal(useWorkspaceStore.getState().workspaceOrder[0], created.id);
  assert.equal(
    computeWorkspaceSwitchDirection(
      useWorkspaceStore.getState().workspaceOrder,
      created.id,
      'ws-exam',
    ),
    1,
  );

  // Archiving active workspace transitions cleanly to next remaining workspace & clears override
  const archived = await useWorkspaceStore
    .getState()
    .archiveWorkspace(created.id);
  assert.equal(archived, true);
  assert.notEqual(useWorkspaceStore.getState().activeWorkspaceId, created.id);
  assert.equal(useThemeStore.getState().themeOverride, null);

  // Clean up timers & state
  useWorkspaceStore.getState().resetWorkspaces();
});
