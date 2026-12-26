import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildLectureShareUrl,
  buildYouTubeCommandMessage,
  CLEAN_EMBED_MODE,
  createPlayerCommandQueue,
  formatQualityLevelLabel,
  isAllowedYouTubeOrigin,
  isHlsStreamUrl,
  parseYouTubePostMessage,
} from './playerReliability';
import {
  buildYouTubeWatchUrl,
  parseYouTubeInput,
  shouldAutoCompleteWithWatchTime,
  shouldInterceptEndScreen,
} from './youtube';

test('CLEAN_EMBED_MODE defaults to true for distraction-free framing', () => {
  assert.equal(CLEAN_EMBED_MODE, true);
});

test('isAllowedYouTubeOrigin validates only official YouTube embed origins', () => {
  assert.equal(isAllowedYouTubeOrigin('https://www.youtube.com'), true);
  assert.equal(isAllowedYouTubeOrigin('https://www.youtube-nocookie.com'), true);
  assert.equal(isAllowedYouTubeOrigin('https://youtube.com'), false);
  assert.equal(isAllowedYouTubeOrigin('https://www.youtube.com.evil.example'), false);
  assert.equal(isAllowedYouTubeOrigin('http://www.youtube.com'), false);
  assert.equal(isAllowedYouTubeOrigin(''), false);
});

test('parseYouTubePostMessage parses valid events and rejects untrusted origins', () => {
  assert.equal(
    parseYouTubePostMessage({
      origin: 'https://evil.example',
      data: JSON.stringify({ event: 'onReady' }),
    }),
    null,
  );

  assert.deepEqual(
    parseYouTubePostMessage({
      origin: 'https://www.youtube.com',
      data: JSON.stringify({ event: 'onReady' }),
    }),
    { type: 'onReady' },
  );

  assert.deepEqual(
    parseYouTubePostMessage({
      origin: 'https://www.youtube-nocookie.com',
      data: JSON.stringify({
        event: 'infoDelivery',
        info: {
          currentTime: 42.5,
          duration: 300,
          playerState: 1,
          volume: 80,
          muted: false,
          playbackRate: 1.5,
        },
      }),
    }),
    {
      type: 'infoDelivery',
      currentTime: 42.5,
      duration: 300,
      playerState: 1,
      volume: 80,
      muted: false,
      playbackRate: 1.5,
    },
  );

  assert.deepEqual(
    parseYouTubePostMessage({
      origin: 'https://www.youtube.com',
      data: { event: 'onStateChange', info: 2 },
    }),
    { type: 'onStateChange', state: 2 },
  );

  assert.equal(
    parseYouTubePostMessage({
      origin: 'https://www.youtube.com',
      data: 'not-json-payload',
    }),
    null,
  );
});

test('buildYouTubeCommandMessage serializes YouTube iframe commands', () => {
  assert.equal(
    buildYouTubeCommandMessage('seekTo', [95, true]),
    JSON.stringify({ event: 'command', func: 'seekTo', args: [95, true] }),
  );
});

test('isHlsStreamUrl accurately detects HLS manifests vs progressive MP4 URLs', () => {
  assert.equal(
    isHlsStreamUrl('https://cdn.example.com/lectures/lec1/master.m3u8'),
    true,
  );
  assert.equal(
    isHlsStreamUrl('https://cdn.example.com/lectures/lec1/master.m3u8?token=abc#t=10'),
    true,
  );
  assert.equal(
    isHlsStreamUrl('https://cdn.example.com/stream?format=m3u8'),
    true,
  );
  assert.equal(
    isHlsStreamUrl('https://cdn.example.com/lectures/lec1.mp4'),
    false,
  );
  assert.equal(
    isHlsStreamUrl('https://cdn.example.com/lectures/lec1.mp4?next=foo.m3u8'),
    false,
  );
  assert.equal(isHlsStreamUrl(''), false);
  assert.equal(isHlsStreamUrl(null), false);
});

test('createPlayerCommandQueue queues until ready, coalesces duplicates, and respects transport precedence', () => {
  const queue = createPlayerCommandQueue();
  const log: string[] = [];

  assert.equal(queue.isReady(), false);
  assert.equal(queue.enqueue('play', () => log.push('play')), false);
  assert.equal(queue.enqueue('seek', () => log.push('seek:10')), false);
  assert.equal(queue.enqueue('seek', () => log.push('seek:45')), false);
  assert.equal(queue.enqueue('playbackRate', () => log.push('rate:1.5')), false);
  assert.equal(queue.enqueue('pause', () => log.push('pause')), false);

  assert.equal(queue.size(), 3);
  const flushed = queue.markReady();
  assert.equal(flushed, 3);
  assert.deepEqual(log, ['rate:1.5', 'seek:45', 'pause']);
  assert.equal(queue.isReady(), true);

  // Subsequent commands run synchronously
  assert.equal(queue.enqueue('seek', () => log.push('seek:90')), true);
  assert.deepEqual(log, ['rate:1.5', 'seek:45', 'pause', 'seek:90']);

  // Resetting clears ready state for next lecture switch
  queue.reset();
  assert.equal(queue.isReady(), false);
  assert.equal(queue.size(), 0);
});

test('formatQualityLevelLabel and buildLectureShareUrl produce clean outputs', () => {
  assert.equal(formatQualityLevelLabel(1080, 4_500_000, 0), '1080p');
  assert.equal(formatQualityLevelLabel(undefined, 2_500_000, 0), '2.5 Mbps');
  assert.equal(formatQualityLevelLabel(undefined, 640_000, 0), '640 kbps');
  assert.equal(formatQualityLevelLabel(undefined, undefined, 2), 'Level 3');

  assert.equal(
    buildLectureShareUrl('https://locus.app/', 'batch 1', 'vid-42', 127.8),
    'https://locus.app/batches/batch%201?v=vid-42&t=127',
  );
  assert.equal(
    buildLectureShareUrl('https://locus.app', 'b1', 'vid-42', 0),
    'https://locus.app/batches/b1?v=vid-42',
  );
});

test('YouTube URL parser, watch attribution link, end-screen interception, and genuine watch-time 90% completion', () => {
  const id = 'aqz-KE-bpKQ';
  assert.equal(parseYouTubeInput(`https://www.youtube.com/watch?v=${id}`).videoId, id);
  assert.equal(parseYouTubeInput(`https://youtu.be/${id}`).videoId, id);
  assert.equal(parseYouTubeInput(`https://www.youtube.com/shorts/${id}`).videoId, id);
  assert.equal(parseYouTubeInput(`https://www.youtube.com/embed/${id}`).videoId, id);

  assert.equal(buildYouTubeWatchUrl(id), `https://www.youtube.com/watch?v=${id}`);
  assert.equal(shouldInterceptEndScreen(99.5, 100), true);
  assert.equal(shouldInterceptEndScreen(95, 100), false);

  // Scrubbing to 95% without genuine watch-time coverage must NOT auto-complete
  assert.equal(
    shouldAutoCompleteWithWatchTime({
      currentSec: 95,
      durationSec: 100,
      watchedSec: 5,
    }),
    false,
  );
  // Genuine viewing reaching >= 90% position with >= 80% coverage completes
  assert.equal(
    shouldAutoCompleteWithWatchTime({
      currentSec: 91,
      durationSec: 100,
      watchedSec: 84,
    }),
    true,
  );
});
