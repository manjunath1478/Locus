import {youtubeMeta} from './supabase/functions/_shared/youtubeMeta.ts';
import {lane, requestLane} from './supabase/functions/_shared/lanes.ts';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function devAiProxyPlugin(): Plugin {
  let apiKey = '';
  let models: Record<string,string> = {};
  return {
    name: 'locus-dev-ai-proxy',
    apply: 'serve',
    configResolved(config) {
      const env = loadEnv(config.mode, process.cwd(), '');
      apiKey = env.NVIDIA_API_KEY?.trim() ?? '';
      models = env;
    },
    configureServer(server) {
      server.middlewares.use('/api/dev-youtube-meta', async (req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        if (req.method !== 'POST') { res.statusCode = 405; res.end(JSON.stringify({ ok: false, reason: 'METHOD_NOT_ALLOWED' })); return; }
        let parsed: unknown;
        try {
          let raw = '';
          for await (const chunk of req) {
            raw += chunk;
            if (raw.length > 2048) { res.statusCode = 413; res.end(JSON.stringify({ ok: false, reason: 'PAYLOAD_TOO_LARGE' })); return; }
          }
          parsed = JSON.parse(raw);
        } catch {
          res.statusCode = 400;
          res.end(JSON.stringify({ ok: false, reason: 'INVALID_REQUEST' }));
          return;
        }
        const payload = parsed && typeof parsed === 'object' && !Array.isArray(parsed)
          ? (parsed as Record<string, unknown>)
          : null;
        const validVideoMeta =
          payload?.action === 'video-meta' &&
          typeof payload.videoId === 'string' &&
          /^[\w-]{11}$/.test(payload.videoId);
        const validPlaylistDiff =
          payload?.action === 'playlist-diff' &&
          typeof payload.playlistId === 'string' &&
          /^[\w-]{10,64}$/.test(payload.playlistId);
        if (!payload || (!validVideoMeta && !validPlaylistDiff)) {
          res.statusCode = 400;
          res.end(JSON.stringify({ ok: false, reason: 'INVALID_REQUEST' }));
          return;
        }
        try {
          res.end(JSON.stringify(await youtubeMeta(payload, models.YOUTUBE_API_KEY)));
        } catch {
          res.statusCode = 502;
          res.end(JSON.stringify({ ok: false, reason: 'YOUTUBE_UNAVAILABLE' }));
        }
      });
      server.middlewares.use('/api/dev-ai-proxy', async (req, res) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        if (req.method === 'OPTIONS') { res.statusCode = 200; res.end('{}'); return; }
        if (req.method !== 'POST') { res.statusCode = 405; res.end('{"error":"Method not allowed."}'); return; }
        const MAX_DEV_AI_BYTES = 256 * 1024;
        let body: {
          messages?: Array<{ role: string; content: unknown }>;
          temperature?: number;
          max_tokens?: number;
          stream?: boolean;
          mode?: string; voice?: boolean; voiceLang?: 'en' | 'hinglish' | 'kanglish' | 'hi' | 'kn';
        };
        try {
          const chunks: Buffer[] = [];
          let totalBytes = 0;
          for await (const chunk of req) {
            const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
            totalBytes += buf.byteLength;
            if (totalBytes > MAX_DEV_AI_BYTES) {
              res.statusCode = 413;
              res.end('{"error":"Request body too large."}');
              return;
            }
            chunks.push(buf);
          }
          const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            res.statusCode = 400;
            res.end('{"error":"Invalid request."}');
            return;
          }
          body = parsed as typeof body;
        } catch {
          res.statusCode = 400;
          res.end('{"error":"Invalid JSON request body."}');
          return;
        }
        if (!Array.isArray(body.messages) || !body.messages.length) {
          res.statusCode = 400;
          res.end('{"error":"At least one message is required."}');
          return;
        }
        const invalidMsg = body.messages.some((m) => {
          if (!m || typeof m !== 'object' || !['user', 'system', 'assistant'].includes(m.role)) return true;
          if (typeof m.content === 'string') return false;
          if (!Array.isArray(m.content)) return true;
          return m.content.some((part) => {
            if (!part || typeof part !== 'object') return true;
            const p = part as { type?: string; text?: unknown; image_url?: { url?: unknown } };
            return p.type === 'text'
              ? typeof p.text !== 'string'
              : p.type !== 'image_url' || typeof p.image_url?.url !== 'string';
          });
        });
        if (invalidMsg) {
          res.statusCode = 400;
          res.end('{"error":"Invalid message."}');
          return;
        }
        if (!apiKey) { res.statusCode = 503; res.end('{"error":"NVIDIA AI is not configured for local development."}'); return; }
        try {
          const route = lane(body, key=>models[key]);
  const system = body.messages.filter((m) => m.role === 'system')
            .map((m) => typeof m.content === 'string' ? m.content : '')
            .filter(Boolean).join('\n\n');
          const messages = [ ...(system ? [{ role: 'system', content: system }] : []), ...body.messages.filter((m) => m.role !== 'system') ];
          const controller = new AbortController();
          res.on('close', () => controller.abort());
          const call = (modelId: string) => fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
            method: 'POST', signal: controller.signal,
            headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ model: modelId, ...((!body.stream || route.fast) && modelId.includes("nemotron") ? {chat_template_kwargs:{enable_thinking:false}} : {}), messages, temperature: body.temperature ?? 0.7, max_tokens: route.tokens, stream: body.stream === true }),
          });
          const {upstream,usedModel} = await requestLane(route.models,call);
          res.statusCode = upstream.status;
          if (upstream.ok && body.stream === true && upstream.body) {
            res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, no-transform');
            res.setHeader('Connection', 'keep-alive');
            res.setHeader('X-Accel-Buffering', 'no');
            res.setHeader('X-NVIDIA-Model', usedModel);
            res.flushHeaders?.();
            const reader = upstream.body.getReader();
            req.on('close', () => {
              void reader.cancel().catch(() => {});
            });
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              if (value && value.byteLength > 0) {
                res.write(value);
              }
            }
          } else {
            upstream.headers.forEach((value, name) => {
              const lower = name.toLowerCase();
              if (lower !== 'content-encoding' && lower !== 'content-length') {
                res.setHeader(name, value);
              }
            });
            res.setHeader('X-NVIDIA-Model', usedModel);
            if (upstream.body) {
              const reader = upstream.body.getReader();
              while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                res.write(value);
              }
            }
          }
          if (!res.writableEnded) res.end();
        } catch {
          if (!res.headersSent) res.statusCode = 502;
          res.end(JSON.stringify({ error: 'Could not reach NVIDIA AI.' }));
        }
      });
    },
  };
}
function resolveManualChunk(id: string): string | undefined {
  // Keep the shared dynamic import helper out of lazy editor chunks.
  if (id.includes('/node_modules/w3c-keyname/')) return 'vendor-keynames';
  if (id.includes('commonjsHelpers.js')) return 'commonjs-helpers';
  if (id.includes('/node_modules/dompurify/') || id.includes('/node_modules/marked/')) return 'vendor-markup';
  if (id.includes('vite/preload-helper')) return 'vite-preload';
  if (!id.includes('node_modules')) {
    return undefined;
  }

  if (
    id.includes('/node_modules/react/') ||
    id.includes('/node_modules/react-dom/') ||
    id.includes('/node_modules/scheduler/') ||
    id.includes('/node_modules/@tanstack/react-router/') ||
    id.includes('/node_modules/@tanstack/router-core/') ||
    id.includes('/node_modules/@tanstack/history/') ||
    id.includes('/node_modules/@tanstack/react-query/') ||
    id.includes('/node_modules/@tanstack/query-core/') ||
    id.includes('/node_modules/zustand/')
  ) {
    return 'vendor-react';
  }

  if (id.includes('/node_modules/tesseract.js/')) return 'vendor-ocr';
  if (id.includes('/node_modules/@excalidraw/')) return 'vendor-excalidraw';
  if (id.includes('/node_modules/jszip/')) return 'vendor-jszip';
  if (id.includes('/node_modules/livecodes/')) return 'vendor-livecodes';
  if (id.includes('/node_modules/mammoth/') || id.includes('/node_modules/pdf-lib/')) return 'vendor-docs';
  if (id.includes('/node_modules/onnxruntime-web/') || id.includes('/node_modules/espeak-phonemizer/')) return 'vendor-tts';
  if (id.includes('/node_modules/@tiptap/') || id.includes('/node_modules/prosemirror')) return 'vendor-tiptap';
  if (id.includes('/node_modules/@videojs/')) return 'vendor-videojs';
  if (id.includes('/node_modules/@mermaid-js/')) return 'vendor-mermaid-core';
  if (id.includes('/node_modules/mermaid/dist/chunks/')) return 'vendor-mermaid-diagrams';
  if (id.includes('/node_modules/mermaid/')) return 'vendor-mermaid';
  if (id.includes('/node_modules/@xyflow/')) return 'vendor-xyflow';
  if (id.includes('/node_modules/@supabase/')) {
    return 'vendor-supabase';
  }

  if (
    id.includes('/node_modules/motion/') ||
    id.includes('/node_modules/framer-motion/') ||
    id.includes('/node_modules/motion-dom/') ||
    id.includes('/node_modules/motion-utils/')
  ) {
    return 'vendor-motion';
  }

  if (id.includes('/node_modules/pdfjs-dist/')) {
    return 'vendor-pdf';
  }

  if (
    id.includes('/node_modules/recharts/') ||
    id.includes('/node_modules/d3-') ||
    id.includes('/node_modules/victory-vendor/')
  ) {
    return 'vendor-charts';
  }

  if (id.includes('/node_modules/dexie/')) {
    return 'vendor-dexie';
  }

  if (id.includes('/node_modules/typescript/')) {
    return 'vendor-typescript';
  }

  if (id.includes('/node_modules/@codemirror/') || id.includes('/node_modules/@lezer/')) return 'vendor-codemirror';
  if (id.includes('/node_modules/monaco-editor/esm/vs/basic-languages/')) {
    return 'vendor-monaco-langs';
  }
  if (id.includes('/node_modules/monaco-editor/esm/vs/language/')) {
    return 'vendor-monaco-langsvc';
  }
  if (id.includes('/node_modules/monaco-editor/')) {
    return 'vendor-monaco';
  }

  if (id.includes('/node_modules/@xterm/')) {
    return 'vendor-xterm';
  }

  if (id.includes('/node_modules/isomorphic-git/') || id.includes('/node_modules/buffer/')) {
    return 'vendor-git';
  }

  return undefined;
}

export default defineConfig({
  plugins: [
    devAiProxyPlugin(),
    react(),
    tailwindcss(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'prompt',
      manifestFilename: 'manifest.webmanifest',
      includeAssets: [
        'favicon.ico',
        'favicon.svg',
        'favicon-16x16.png',
        'favicon-32x32.png',
        'favicon-48x48.png',
        'apple-touch-icon.png',
        'pwa-192x192.png',
      ],
      manifest: {
        id: '/',
        name: 'LOCUS — Learning Operating System',
        short_name: 'LOCUS',
        description:
          'Unified, distraction-free Learning Operating System for deep focus, courses, notes, and revision.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait-primary',
        theme_color: '#000000',
        background_color: '#000000',
        categories: ['education', 'productivity'],
        icons: [
          {
            src: '/pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      injectManifest: {
        maximumFileSizeToCacheInBytes: 2500 * 1024,
        globPatterns: [
          'index.html',
          'assets/index-*.{js,css}',
          'assets/vendor-react-*.js',
          'assets/vendor-motion-*.js',
          'assets/vendor-dexie-*.js',
          'assets/commonjs-helpers-*.js',
          'assets/vite-preload-*.js',
        ],
        globIgnores: [
          '**/vendor-xyflow*.js',
          '**/vendor-excalidraw*.js',
          '**/vendor-jszip*.js',
          '**/vendor-livecodes*.js',
          '**/vendor-docs*.js',
          '**/vendor-tts*.js',
          '**/vendor-tiptap*.js',
          '**/vendor-videojs*.js',
          '**/vendor-typescript*.js',
          '**/typescript-*.js',
          '**/vendor-ocr*.js',
          '**/vendor-mermaid*.js',
          '**/vendor-codemirror*.js',
          '**/MobileCodeMirrorEditor*.js',
          '**/MonacoCodeEditor*.js',
          '**/vendor-monaco*.js',
          '**/vendor-monaco*.css',
          '**/vendor-pdf*.js',
          '**/vendor-charts*.js',
          '**/PdfStudio*.js',
          '**/NoteEditor*.js',
          '**/*.worker-*.js',
          '**/vendor-xterm*.js',
          '**/vendor-git*.js',
          '**/KaTeX_*',
          '**/Assistant-*',
          '**/icons/**',
          '**/audio/**',
          '**/vad/**',
        ],
      },
      devOptions: {
        enabled: false,
        type: 'module',
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      'kokoro-js': path.resolve(__dirname, 'node_modules/kokoro-js/dist/kokoro.web.js'),
    },
    dedupe: ['react', 'react-dom'],
  },
  worker: { format: 'es' },
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'react-dom/client',
      'react/jsx-runtime',
      'react/jsx-dev-runtime',
      'motion/react',
      'lucide-react',
      '@tanstack/react-router',
      '@tanstack/react-query',
      '@tanstack/react-virtual',
      '@supabase/supabase-js',
      '@videojs/react',
      '@videojs/youtube-video',
      '@videojs/hlsjs-video',
      'zustand',
      'dexie',
      'clsx',
      'tailwind-merge',
    ],
    exclude: ['pdfjs-dist', 'monaco-editor'],
  },
  build: {
    chunkSizeWarningLimit: 4000,
    rollupOptions: {
      maxParallelFileOps: 3,
      output: {
        manualChunks: resolveManualChunk,
      },
    },
  },
  server: {
    port: 3000,
    host: '0.0.0.0',
    allowedHosts: true,
    hmr: process.env.DISABLE_HMR !== 'true',
  },
  preview: {
    port: 3000,
    host: '0.0.0.0',
    allowedHosts: true,
  },
});
