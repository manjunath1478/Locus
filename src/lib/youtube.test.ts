import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  accumulateWatchedDelta,
  buildRevisionDeepLink,
  buildYouTubeWatchUrl,
  extractVideoIdFromMixOrUrl,
  formatDurationLabel,
  formatTimestamp,
  isPersonalizedYouTubeMixId,
  parseDurationText,
  parseIso8601Duration,
  parseYouTubeInput,
  resolveAbLoopTarget,
  shouldAutoComplete,
  shouldAutoCompleteWithWatchTime,
  shouldInterceptEndScreen,
} from './youtube';

test('parseYouTubeInput extracts playlist and video IDs safely and rejects untrusted hosts', () => {
  const pl = parseYouTubeInput(
    'https://www.youtube.com/playlist?list=PLu0W_9lII9agq5TrH9XLIKQvv0iaF2X3w',
  );
  assert.equal(pl.isValid, true);
  assert.equal(pl.playlistId, 'PLu0W_9lII9agq5TrH9XLIKQvv0iaF2X3w');
  assert.equal(pl.videoId, null);

  const watchWithList = parseYouTubeInput(
    'https://www.youtube.com/watch?v=Ke90Tje7VS0&list=PLTjRvDozrdlxj5wgH4qkvwSOdHLOCx10f&index=2',
  );
  assert.equal(watchWithList.isValid, true);
  assert.equal(watchWithList.videoId, 'Ke90Tje7VS0');
  assert.equal(watchWithList.playlistId, 'PLTjRvDozrdlxj5wgH4qkvwSOdHLOCx10f');

  const shortLink = parseYouTubeInput('https://youtu.be/Ke90Tje7VS0?t=120');
  assert.equal(shortLink.isValid, true);
  assert.equal(shortLink.videoId, 'Ke90Tje7VS0');
  assert.equal(shortLink.playlistId, null);

  const rawId = parseYouTubeInput('Ke90Tje7VS0');
  assert.equal(rawId.isValid, true);
  assert.equal(rawId.videoId, 'Ke90Tje7VS0');

  // Security: reject SSRF / non-YouTube domains
  const blocked = parseYouTubeInput('http://169.254.169.254/latest/meta-data');
  assert.equal(blocked.isValid, false);

  const evilHost = parseYouTubeInput('https://evil.example.com/watch?v=Ke90Tje7VS0');
  assert.equal(evilHost.isValid, false);
});

test('ISO-8601 and colon duration parsers convert accurately to seconds', () => {
  assert.equal(parseIso8601Duration('PT1H2M3S'), 3723);
  assert.equal(parseIso8601Duration('PT15M'), 900);
  assert.equal(parseIso8601Duration('PT48S'), 48);
  assert.equal(parseIso8601Duration('invalid'), 0);

  assert.equal(parseDurationText('1:05:12'), 3912);
  assert.equal(parseDurationText('14:30'), 870);
  assert.equal(parseDurationText('0:45'), 45);

  assert.equal(formatTimestamp(120), '2:00');
  assert.equal(formatTimestamp(3665), '1:01:05');
  assert.equal(formatDurationLabel(0), 'Duration pending');
  assert.equal(formatDurationLabel(0, '—'), '—');
  assert.equal(formatDurationLabel(120), '2:00');
});

test('player math handles 90% auto-complete, A-B loop wrap, 0.5s end-screen interception, and deep links', () => {
  assert.equal(shouldAutoComplete(89, 100), false);
  assert.equal(shouldAutoComplete(90, 100), true);
  assert.equal(shouldAutoComplete(0, 0), false);

  // B-09: scrubbing straight to 95% with only 5s watched must NOT auto-complete
  assert.equal(shouldAutoComplete(95, 100, 5), false);
  assert.equal(shouldAutoComplete(95, 100, 80), true);
  assert.equal(
    shouldAutoCompleteWithWatchTime({ currentSec: 95, durationSec: 100, watchedSec: 5 }),
    false,
  );
  assert.equal(
    shouldAutoCompleteWithWatchTime({ currentSec: 95, durationSec: 100, watchedSec: 75 }),
    false,
  );
  assert.equal(
    shouldAutoCompleteWithWatchTime({ currentSec: 95, durationSec: 100, watchedSec: 80 }),
    true,
  );
  assert.equal(
    shouldAutoCompleteWithWatchTime({ currentSec: 600, durationSec: 600, watchedSec: 30, ended: true }),
    false,
  );
  assert.equal(
    shouldAutoCompleteWithWatchTime({ currentSec: 600, durationSec: 600, watchedSec: 460, ended: true }),
    true,
  );

  // Continuous delta ignores scrub jumps (>4s) and backward seeks
  assert.equal(accumulateWatchedDelta(10, 11.5), 1.5);
  assert.equal(accumulateWatchedDelta(10, 95), 0);
  assert.equal(accumulateWatchedDelta(50, 20), 0);

  assert.equal(resolveAbLoopTarget(15, 10, 20), null);
  assert.equal(resolveAbLoopTarget(19.9, 10, 20), 10);
  assert.equal(resolveAbLoopTarget(22, 20, 10), 10);
  assert.equal(resolveAbLoopTarget(15, 10, null), null);

  assert.equal(shouldInterceptEndScreen(58, 60), false);
  assert.equal(shouldInterceptEndScreen(59.4, 60), true);

  assert.equal(
    buildRevisionDeepLink('batch-1', 'vid-2', 120.8),
    '/batches/batch-1?v=vid-2&t=120',
  );
  assert.equal(
    buildYouTubeWatchUrl('Ke90Tje7VS0', 120),
    'https://www.youtube.com/watch?v=Ke90Tje7VS0&t=120s',
  );
});

test('youtube-playlist Edge Function implements 3 real tiers with CORS, partial metadata, and strictly omits fake AI fallback', () => {
  const edgePath = join(
    process.cwd(),
    'supabase',
    'functions',
    'youtube-playlist',
    'index.ts',
  );
  const src =
    readFileSync(edgePath, 'utf-8') +
    readFileSync(join(process.cwd(), 'supabase', 'functions', '_shared', 'cors.ts'), 'utf-8');

  assert.ok(src.includes('Access-Control-Allow-Origin'), 'Missing CORS headers');
  assert.ok(src.includes('YOUTUBE_API_KEY'), 'Missing Tier 1 YouTube Data API v3 secret lookup');
  assert.ok(src.includes('part=contentDetails'), 'Missing videos.list contentDetails duration call');
  assert.ok(src.includes('ytInitialData'), 'Missing Tier 2 ytInitialData HTML extraction');
  assert.ok(src.includes('youtubei/v1/browse'), 'Missing Tier 2 InnerTube continuation loop');
  assert.ok(src.includes('api.invidious.io/instances.json'), 'Missing Tier 3 dynamic Invidious mirrors');
  assert.ok(src.includes('isPartial'), 'Missing B-16 partial import status field');
  assert.ok(src.includes('totalExpected'), 'Missing B-16 totalExpected count field');
  assert.ok(!src.includes('@google/genai'), 'Tier 4 fake AI syllabus must be strictly omitted');
  assert.ok(!src.includes('getPlaylistFallbackViaAI'), 'Tier 4 fake AI syllabus must be strictly omitted');
});

test('Fix Prompt B: detects YouTube RD*/LL/WL mix URLs and extracts single video fallback ID', () => {
  assert.equal(isPersonalizedYouTubeMixId('RDscRQR-FRfIo'), true);
  assert.equal(isPersonalizedYouTubeMixId('LL'), true);
  assert.equal(isPersonalizedYouTubeMixId('WL'), true);
  assert.equal(isPersonalizedYouTubeMixId('PLu0W_9lII9agq5TrH9XLIKQvv0iaF2X3w'), false);

  assert.equal(
    extractVideoIdFromMixOrUrl('https://youtube.com/playlist?list=RDscRQR-FRfIo'),
    'scRQR-FRfIo',
  );
  assert.equal(
    extractVideoIdFromMixOrUrl('https://www.youtube.com/watch?v=Ke90Tje7VS0&list=RDKe90Tje7VS0'),
    'Ke90Tje7VS0',
  );
});
