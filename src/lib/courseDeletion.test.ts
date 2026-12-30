import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '../types/database';
import { deleteRemoteCourse } from './batchSync';
const owner = crypto.randomUUID(),
  course = crypto.randomUUID();
function client(status: number, body: unknown) {
  return createClient<Database>('https://test.invalid', 'local-test', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: async (url, init) => {
        const endpoint = new URL(String(url));
        assert.equal(endpoint.pathname, '/rest/v1/batches');
        assert.equal(init?.method, 'DELETE');
        assert.equal(endpoint.searchParams.get('id'), 'eq.' + course);
        assert.equal(endpoint.searchParams.get('user_id'), 'eq.' + owner);
        assert.equal(endpoint.searchParams.get('select'), 'id');
        assert.match(new Headers(init?.headers).get('prefer') ?? '', /return=representation/);
        return new Response(JSON.stringify(body), { status });
      },
    },
  });
}
test('deletes the selected course for its owner and checks the returned row', async () => {
  await deleteRemoteCourse(client(200, { id: course }), course, owner);
});
test('an empty, denied, or mismatched delete cannot be reported as a success', async () => {
  for (const c of [
    client(406, { code: 'PGRST116' }),
    client(403, { code: '42501' }),
    client(200, { id: 'other' }),
  ]) {
    await assert.rejects(deleteRemoteCourse(c, course, owner), /did not confirm/);
  }
});

test('confirms already absent courses by owner without requiring a single row', async () => {
  const methods: string[] = [];
  const db = createClient<Database>('https://test.invalid', 'local-test', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: async (url, init) => {
      methods.push(init?.method ?? '');
      const endpoint = new URL(String(url));
      assert.equal(endpoint.searchParams.get('user_id'), 'eq.' + owner);
      assert.equal(endpoint.searchParams.get('id'), 'eq.' + course);
      return new Response('[]', { status: 200 });
    } },
  });
  await deleteRemoteCourse(db, course, owner);
  assert.deepEqual(methods, ['DELETE', 'GET']);
});
