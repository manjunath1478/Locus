import test from 'node:test';
import { untilCancelled } from './studyControls';
import assert from 'node:assert/strict';
import { lessonNumbers, playbackSnapshot, stoppedReply, connectionTest } from './studyControls';
import { createDefaultCodeStudioWorkspace, createWorkspaceFile } from './codeStudioWorkspace';
test('canonical number survives filtering', () => {
  const all = [{ id: 'a' }, { id: 'b' }];
  assert.equal(lessonNumbers(all).get(all.slice(1)[0].id), 2);
});
test('paused mini expansion', () =>
  assert.deepEqual(playbackSnapshot({ currentTime: 4, isPlaying: false }, 4.25), {
    currentTime: 4.25,
    pendingSeekSec: 4.25,
    isPlaying: false,
  }));
test('preserves partial response', () =>
  assert.deepEqual(stoppedReply('first chunk'), { content: 'first chunk', stopped: true }));
test('NVIDIA gateway timeout aborts and HTTP failures propagate', async () => {
  let aborted = false;
  await assert.rejects(
    connectionTest(
      (signal) =>
        new Promise(() =>
          signal.addEventListener('abort', () => {
            aborted = true;
          }),
        ),
      5,
    ),
    /timed out/,
  );
  assert.ok(aborted);
  await assert.rejects(
    connectionTest(async () => {
      throw Error('HTTP 401');
    }),
    /HTTP 401/,
  );
});
test('txt creates empty plaintext', () => {
  const { workspace, path } = createWorkspaceFile(
    createDefaultCodeStudioWorkspace('course'),
    'notes.txt',
  );
  assert.equal(workspace.files[path].language, 'plaintext');
  assert.equal(workspace.files[path].content, '');
});

test('stop releases the bubble even if the worker never responds', async () => {
  const controller = new AbortController();
  const turn = untilCancelled(new Promise(() => {}), controller.signal);
  controller.abort();
  await assert.rejects(turn, { name: 'AbortError' });
});
