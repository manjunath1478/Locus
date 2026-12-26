import assert from 'node:assert/strict';
import test from 'node:test';
import { filterAndRankCommands, parseCommandIntent } from './commandSearch';

test('parseCommandIntent parses focus durations, task creation, standby, play track, and library intents', () => {
  assert.deepEqual(parseCommandIntent('focus 45'), {
    type: 'start-focus',
    minutes: 45,
    label: 'Start 45m Focus Sprint',
  });

  assert.deepEqual(parseCommandIntent('timer 50m'), {
    type: 'start-focus',
    minutes: 50,
    label: 'Start 50m Focus Sprint',
  });

  assert.deepEqual(parseCommandIntent('focus 1h 30m'), {
    type: 'start-focus',
    minutes: 90,
    label: 'Start 90m Focus Sprint',
  });

  assert.deepEqual(parseCommandIntent('add task Finish Operating Systems Lab'), {
    type: 'create-task',
    title: 'Finish Operating Systems Lab',
    label: 'Add task: "Finish Operating Systems Lab"',
  });

  assert.deepEqual(parseCommandIntent('standby'), {
    type: 'open-standby',
    label: 'Open StandBy Mode',
  });

  assert.deepEqual(parseCommandIntent('play Rain'), {
    type: 'play-track',
    query: 'Rain',
    label: 'Play "Rain"',
  });

  assert.deepEqual(parseCommandIntent('pdf'), {
    type: 'open-library',
    filter: 'pdf',
    label: 'Open PDF Studio in Library',
  });

  assert.equal(parseCommandIntent('   '), null);
});

test('filterAndRankCommands ranks exact prefix label matches ahead of keyword matches', () => {
  const ranked = filterAndRankCommands(
    [
      {
        id: 'a',
        label: 'Settings',
        category: 'Navigation',
        keywords: ['standby', 'theme'],
        priority: 10,
      },
      {
        id: 'b',
        label: 'StandBy Mode',
        category: 'Navigation',
        keywords: ['clock'],
        priority: 10,
      },
    ],
    'standby',
  );
  assert.equal(ranked[0]?.id, 'b');
});
