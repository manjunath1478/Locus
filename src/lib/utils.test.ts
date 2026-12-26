import assert from 'node:assert/strict';
import test from 'node:test';
import {
  cn,
  formatDuration,
  formatRelativeTime,
  safeJsonParse,
  validateEmail,
} from './utils';

test('cn merges conditional and conflicting Tailwind classes cleanly', () => {
  assert.equal(cn('px-2 py-1', 'px-4', false && 'hidden'), 'py-1 px-4');
});

test('safeJsonParse parses valid JSON and returns fallback on invalid or empty input', () => {
  assert.deepEqual(safeJsonParse('{"a":1,"b":"ok"}', { a: 0, b: '' }), {
    a: 1,
    b: 'ok',
  });
  assert.deepEqual(safeJsonParse('{broken json', { fallback: true }), {
    fallback: true,
  });
  assert.equal(safeJsonParse(null, 42), 42);
  assert.equal(safeJsonParse(undefined, 'none'), 'none');
});

test('formatDuration handles seconds, minutes, hours, and invalid numbers', () => {
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatDuration(-15), '0:00');
  assert.equal(formatDuration(Number.NaN), '0:00');
  assert.equal(formatDuration(9), '0:09');
  assert.equal(formatDuration(125), '2:05');
  assert.equal(formatDuration(3661), '1:01:01');
});

test('formatRelativeTime returns accurate relative labels deterministically', () => {
  const now = new Date('2026-11-22T12:00:00.000Z');
  assert.equal(
    formatRelativeTime('2026-11-22T11:59:40.000Z', now),
    'Just now',
  );
  assert.equal(
    formatRelativeTime('2026-11-22T11:55:00.000Z', now),
    '5m ago',
  );
  assert.equal(
    formatRelativeTime('2026-11-22T09:00:00.000Z', now),
    '3h ago',
  );
  assert.equal(
    formatRelativeTime('2026-11-20T12:00:00.000Z', now),
    '2d ago',
  );
  assert.equal(
    formatRelativeTime('2026-11-08T12:00:00.000Z', now),
    '2w ago',
  );
  assert.equal(formatRelativeTime('not-a-date', now), 'Unknown time');
});

test('validateEmail validates standard email addresses and rejects invalid ones', () => {
  assert.equal(validateEmail('scholar@university.edu'), true);
  assert.equal(validateEmail('  user+tag@sub.domain.org  '), true);
  assert.equal(validateEmail('invalid-email'), false);
  assert.equal(validateEmail('missing@tld'), false);
  assert.equal(validateEmail(''), false);
});
