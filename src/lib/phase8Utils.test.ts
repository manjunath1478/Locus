import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  resolveKeepAliveConfig,
  runKeepAlivePing,
} from '../../api/keepalive';

const ROOT = process.cwd();

test('api/keepalive resolves env vars and handles 200 OK, 405 HEAD->GET fallback, and missing env', async () => {
  assert.equal(resolveKeepAliveConfig({}), null);

  const cfg = resolveKeepAliveConfig({
    SUPABASE_URL: 'https://demo.supabase.co/',
    SUPABASE_ANON_KEY: 'anon-key-123',
  });
  assert.deepEqual(cfg, {
    url: 'https://demo.supabase.co/rest/v1/workspaces?select=id&limit=1',
    anonKey: 'anon-key-123',
  });

  const missingResult = await runKeepAlivePing({});
  assert.equal(missingResult.ok, false);
  assert.equal(missingResult.status, 500);

  const calls: string[] = [];
  const okResult = await runKeepAlivePing(
    {
      VITE_SUPABASE_URL: 'https://demo.supabase.co',
      VITE_SUPABASE_ANON_KEY: 'anon-key-123',
    },
    (async (_url, init) => {
      calls.push(init?.method ?? 'GET');
      if (calls.length === 1) {
        return new Response(null, { status: 405 });
      }
      return new Response('[]', { status: 200 });
    }) as typeof fetch,
  );

  assert.equal(okResult.ok, true);
  assert.equal(okResult.status, 200);
  assert.deepEqual(calls, ['HEAD', 'GET']);
  assert.ok(Date.parse(okResult.timestamp) > 0);
});

test('vercel.json defines SPA rewrite preserving /api/* and daily 08:00 keepalive cron', () => {
  const raw = fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8');
  const parsed = JSON.parse(raw) as {
    rewrites: Array<{ source: string; destination: string }>;
    crons: Array<{ path: string; schedule: string }>;
  };

  assert.ok(Array.isArray(parsed.rewrites) && parsed.rewrites.length >= 1);
  assert.equal(parsed.rewrites[0]?.destination, '/index.html');
  assert.ok(parsed.rewrites[0]?.source.includes('api'));

  assert.deepEqual(parsed.crons, [
    { path: '/api/keepalive', schedule: '0 8 * * *' },
  ]);
});

test('PWA manifest and icon assets meet Chromium, Android maskable, and iOS Safari rules', () => {
  const manifestPath = path.join(ROOT, 'public/manifest.webmanifest');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
    id: string;
    name: string;
    short_name: string;
    start_url: string;
    scope: string;
    display: string;
    theme_color: string;
    background_color: string;
    icons: Array<{ src: string; sizes: string; type: string; purpose: string }>;
  };

  assert.equal(manifest.id, '/');
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.scope, '/');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.theme_color, '#050508');
  assert.equal(manifest.background_color, '#050508');
  assert.ok(manifest.short_name.length <= 12);

  const has192 = manifest.icons.some(
    (i) => i.sizes === '192x192' && i.purpose === 'any',
  );
  const has512Any = manifest.icons.some(
    (i) => i.sizes === '512x512' && i.purpose === 'any',
  );
  const has512Maskable = manifest.icons.some(
    (i) => i.sizes === '512x512' && i.purpose === 'maskable',
  );
  assert.ok(has192 && has512Any && has512Maskable);

  for (const icon of manifest.icons) {
    const filePath = path.join(ROOT, 'public', icon.src.replace(/^\//, ''));
    assert.ok(fs.existsSync(filePath), `Missing icon asset: ${icon.src}`);
  }
  assert.ok(
    fs.existsSync(path.join(ROOT, 'public/apple-touch-icon.png')),
    'Missing iOS apple-touch-icon.png',
  );
});

test('vite.config.ts defines all 6 manual vendor chunks, Workbox CacheFirst, and package.json has zero banned deps', () => {
  const viteConfig = fs.readFileSync(path.join(ROOT, 'vite.config.ts'), 'utf8');
  for (const chunkName of [
    'vendor-react',
    'vendor-supabase',
    'vendor-motion',
    'vendor-pdf',
    'vendor-charts',
    'vendor-dexie',
  ]) {
    assert.ok(
      viteConfig.includes(`'${chunkName}'`),
      `vite.config.ts missing manualChunk: ${chunkName}`,
    );
  }
  assert.ok(viteConfig.includes("registerType: 'prompt'"));
  const swSource = fs.readFileSync(path.join(ROOT, 'src/sw.ts'), 'utf8');
  assert.ok(swSource.includes('icons\\/themes'));
  assert.ok(swSource.includes("type === 'SKIP_WAITING'"));
  assert.ok(
    !swSource.includes('.then(() => self.skipWaiting())'),
    'src/sw.ts must not auto-skipWaiting during install',
  );

  const pkg = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'),
  ) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  const allDeps = {
    ...(pkg.dependencies ?? {}),
    ...(pkg.devDependencies ?? {}),
  };
  for (const banned of [
    'firebase',
    'firestore',
    'firebase-admin',
    'express',
    'ytdl-core',
    'ytpl',
    'youtube-dl-exec',
    'next-pwa',
  ]) {
    assert.equal(allDeps[banned], undefined, `Banned package found: ${banned}`);
  }
});
