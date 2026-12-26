import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AMBIENT_CHANNELS,
  AMBIENT_PRESETS,
  BUILTIN_FOCUS_SOUNDSCAPES,
  clampCustomTimerMins,
  clampUnit,
  clampWidgetPosition,
  computeRemainingSeconds,
  countActiveAmbientChannels,
  formatClockTime,
  formatTrackTime,
  getEffectiveModeMeta,
  MAX_AUDIO_UPLOAD_BYTES,
  parseImportedPlaylistJson,
  parseImportLink,
  parseSavedMusicPlaybackState,
  POMODORO_MODE_MAP,
  reconcileRestoredMusicPlayback,
  reorderTrackIds,
  resolveNextTrackId,
  serializeMusicPlaybackState,
  serializePlaylistToJson,
  serializePlaylistToM3u,
  validateAudioUploadFile,
} from './musicUtils';

test('parseImportLink normalizes YouTube & YouTube Music watch, youtu.be, playlist, raw ID, and direct audio URLs', () => {
  const ytmWatch = parseImportLink(
    'https://music.youtube.com/watch?v=jfKfPfyJRdk&feature=share',
  );
  assert.equal(ytmWatch.ok, true);
  if (ytmWatch.ok) {
    assert.equal(ytmWatch.item.sourceType, 'youtube');
    assert.equal(ytmWatch.item.isYouTubeMusic, true);
    assert.equal(ytmWatch.item.youtubeId, 'jfKfPfyJRdk');
    assert.equal(
      ytmWatch.item.canonicalUrl,
      'https://www.youtube.com/watch?v=jfKfPfyJRdk',
    );
  }

  const ytmPlaylist = parseImportLink(
    'https://music.youtube.com/playlist?list=OLAK5uy_k9876543210ABCDE',
  );
  assert.equal(ytmPlaylist.ok, true);
  if (ytmPlaylist.ok) {
    assert.equal(ytmPlaylist.item.isYouTubeMusic, true);
    assert.equal(ytmPlaylist.item.isPlaylist, true);
    assert.equal(ytmPlaylist.item.playlistId, 'OLAK5uy_k9876543210ABCDE');
    assert.equal(
      ytmPlaylist.item.canonicalUrl,
      'https://www.youtube.com/playlist?list=OLAK5uy_k9876543210ABCDE',
    );
  }

  const ytWatch = parseImportLink('https://www.youtube.com/watch?v=jfKfPfyJRdk');
  assert.equal(ytWatch.ok, true);
  if (ytWatch.ok) {
    assert.equal(ytWatch.item.sourceType, 'youtube');
    assert.equal(ytWatch.item.isYouTubeMusic, false);
    assert.equal(ytWatch.item.youtubeId, 'jfKfPfyJRdk');
    assert.equal(ytWatch.item.isPlaylist, false);
  }

  const ytShort = parseImportLink('https://youtu.be/4xDzrJKXOOY?t=42');
  assert.equal(ytShort.ok, true);
  if (ytShort.ok) {
    assert.equal(ytShort.item.youtubeId, '4xDzrJKXOOY');
  }

  const ytPlaylist = parseImportLink(
    'https://www.youtube.com/playlist?list=PL1234567890ABCDEF',
  );
  assert.equal(ytPlaylist.ok, true);
  if (ytPlaylist.ok) {
    assert.equal(ytPlaylist.item.isPlaylist, true);
    assert.equal(ytPlaylist.item.playlistId, 'PL1234567890ABCDEF');
  }

  const directAudio = parseImportLink(
    'https://cdn.example.com/audio/Calculus%20Lo-Fi.mp3',
  );
  assert.equal(directAudio.ok, true);
  if (directAudio.ok) {
    assert.equal(directAudio.item.sourceType, 'supabase');
    assert.equal(directAudio.item.title, 'Calculus Lo-Fi');
  }
});

test('parseImportLink explicitly rejects Spotify 30s previews and empty input', () => {
  const spotifyUrl = parseImportLink(
    'https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT',
  );
  assert.equal(spotifyUrl.ok, false);
  if (!spotifyUrl.ok) {
    assert.match(spotifyUrl.error, /Spotify/i);
  }

  const spotifyUri = parseImportLink('spotify:playlist:37i9dQZF1DXcBWIGoYBM5M');
  assert.equal(spotifyUri.ok, false);

  const empty = parseImportLink('   ');
  assert.equal(empty.ok, false);
});

test('4 built-in offline Focus Soundscapes and 6 ambient mixer channels are cleanly defined', () => {
  assert.deepEqual(
    BUILTIN_FOCUS_SOUNDSCAPES.map((s) => s.id),
    ['deep-work-drone', 'rain-thunder', 'binaural-alpha', 'temple-tanpura'],
  );

  assert.equal(AMBIENT_CHANNELS.length, 6);
  assert.deepEqual(
    AMBIENT_CHANNELS.map((c) => c.id),
    ['rain', 'brown', 'pink', 'embers', 'breeze','cafe'],
  );
  assert.ok(AMBIENT_PRESETS.length >= 4);

  assert.equal(
    countActiveAmbientChannels({
      rain: 0.6,
      brown: 0.4,
      pink: 0,
      embers: 0,
      breeze: 0, cafe: 0,
    }),
    2,
  );
  assert.equal(clampUnit(-0.5), 0);
  assert.equal(clampUnit(1.5), 1);
});

test('playlist JSON & M3U export and JSON re-import round-trip cleanly across all 3 track sources', () => {
  const tracksById = {
    'soundscape-deep-work-drone': {
      id: 'soundscape-deep-work-drone',
      title: 'Deep Work Drone',
      artist: 'LOCUS Web Audio · Offline',
      source_type: 'supabase',
      ambient_id: 'deep-work-drone' as const,
      youtube_id: null,
      cover_url: null,
    },
    'ytm-1': {
      id: 'ytm-1',
      title: 'Interstellar Main Theme',
      artist: 'Hans Zimmer · YouTube Music',
      source_type: 'youtube',
      is_youtube_music: true,
      youtube_id: 'UDVtMYqUAyw',
      external_url: 'https://music.youtube.com/watch?v=UDVtMYqUAyw',
      cover_url: 'https://i.ytimg.com/vi/UDVtMYqUAyw/mqdefault.jpg',
      duration_sec: 280,
    },
  };

  const playlist = {
    name: 'Late Night Coding',
    description: 'Deep work focus pack',
    trackIds: ['soundscape-deep-work-drone', 'ytm-1'],
  };

  const json = serializePlaylistToJson(playlist, tracksById);
  const parsed = parseImportedPlaylistJson(json);
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.name, 'Late Night Coding');
    assert.equal(parsed.description, 'Deep work focus pack');
    assert.equal(parsed.tracks.length, 2);
    assert.equal(parsed.tracks[0].sourceType, 'ambient');
    assert.equal(parsed.tracks[0].ambientId, 'deep-work-drone');
    assert.equal(parsed.tracks[1].sourceType, 'youtube_music');
    assert.equal(parsed.tracks[1].youtubeId, 'UDVtMYqUAyw');
  }

  const m3u = serializePlaylistToM3u(playlist, tracksById);
  assert.match(m3u, /^#EXTM3U/);
  assert.match(m3u, /#PLAYLIST:Late Night Coding/);
  assert.match(m3u, /locus:\/\/soundscape\/deep-work-drone/);
  assert.match(m3u, /https:\/\/music\.youtube\.com\/watch\?v=UDVtMYqUAyw/);

  const badJson = parseImportedPlaylistJson('{ not json');
  assert.equal(badJson.ok, false);

  // UTF-8 BOM + snake_case + nested { playlist: { items } } + missing title fallback
  const bomSnakeJson = `\uFEFF${JSON.stringify({
    playlist: {
      playlist_name: 'Exam Cram Pack',
      notes: 'Imported from backup',
      items: [
        {
          source_type: 'youtube_music',
          url: 'https://music.youtube.com/watch?v=jfKfPfyJRdk',
          duration_sec: 320,
        },
        {
          ambient_id: 'rain-thunder',
        },
      ],
    },
  })}`;
  const parsedSnake = parseImportedPlaylistJson(bomSnakeJson);
  assert.equal(parsedSnake.ok, true);
  if (parsedSnake.ok) {
    assert.equal(parsedSnake.name, 'Exam Cram Pack');
    assert.equal(parsedSnake.description, 'Imported from backup');
    assert.equal(parsedSnake.tracks.length, 2);
    assert.equal(parsedSnake.tracks[0].youtubeId, 'jfKfPfyJRdk');
    assert.equal(parsedSnake.tracks[0].sourceType, 'youtube_music');
    assert.equal(parsedSnake.tracks[1].sourceType, 'ambient');
    assert.equal(parsedSnake.tracks[1].ambientId, 'rain-thunder');
  }

  // Bare track array
  const bareArrayParsed = parseImportedPlaylistJson(
    JSON.stringify([
      {
        title: 'Direct Study Beat',
        external_url: 'https://cdn.example.com/study.mp3',
      },
    ]),
  );
  assert.equal(bareArrayParsed.ok, true);
  if (bareArrayParsed.ok) {
    assert.equal(bareArrayParsed.tracks.length, 1);
    assert.equal(bareArrayParsed.tracks[0].title, 'Direct Study Beat');
  }

  // Empty tracks array returns clean error
  const emptyTracks = parseImportedPlaylistJson(
    JSON.stringify({ name: 'Empty', tracks: [] }),
  );
  assert.equal(emptyTracks.ok, false);
});

test('reorderTrackIds and resolveNextTrackId handle playlist reordering, shuffle, and repeat off/all/one', () => {
  assert.deepEqual(reorderTrackIds(['a', 'b', 'c'], 0, 2), ['b', 'c', 'a']);
  assert.deepEqual(reorderTrackIds(['a', 'b', 'c'], 2, 1), ['a', 'c', 'b']);

  // Repeat One stays on active track
  assert.equal(resolveNextTrackId(['a', 'b', 'c'], 'b', false, 'one'), 'b');
  // Repeat All wraps at end
  assert.equal(resolveNextTrackId(['a', 'b', 'c'], 'c', false, 'all'), 'a');
  // Repeat Off stops at end
  assert.equal(resolveNextTrackId(['a', 'b', 'c'], 'c', false, 'off'), null);
  // Shuffle picks another track deterministically
  assert.equal(
    resolveNextTrackId(['a', 'b', 'c'], 'a', true, 'all', () => 0.9),
    'c',
  );
});

test('Pomodoro timer math supports 4 modes, targetEndTimestamp recovery, custom timers, and MM:SS formatting', () => {
  assert.equal(POMODORO_MODE_MAP.pomodoro.durationSec, 1500);
  assert.equal(POMODORO_MODE_MAP['deep-work'].durationSec, 3000);
  assert.equal(POMODORO_MODE_MAP.sprint.durationSec, 900);
  assert.equal(POMODORO_MODE_MAP['short-break'].durationSec, 300);

  assert.equal(clampCustomTimerMins(0), 1);
  assert.equal(clampCustomTimerMins(-10), 1);
  assert.equal(clampCustomTimerMins(300), 240);
  assert.equal(clampCustomTimerMins(45.4), 45);
  assert.equal(clampCustomTimerMins(Number.NaN), 25);

  const customMeta = getEffectiveModeMeta('custom', 45);
  assert.equal(customMeta.id, 'custom');
  assert.equal(customMeta.label, 'Custom');
  assert.equal(customMeta.durationMins, 45);
  assert.equal(customMeta.durationSec, 2700);
  assert.equal(customMeta.isBreak, false);

  const clampedCustomMeta = getEffectiveModeMeta('custom', 999);
  assert.equal(clampedCustomMeta.durationMins, 240);
  assert.equal(clampedCustomMeta.durationSec, 14400);

  const now = 1_700_000_000_000;
  assert.equal(computeRemainingSeconds(now + 125_400, 0, now), 126);
  assert.equal(computeRemainingSeconds(now - 5000, 100, now), 0);
  assert.equal(computeRemainingSeconds(null, 900, now), 900);

  assert.equal(formatClockTime(1500), '25:00');
  assert.equal(formatClockTime(65), '01:05');
  assert.equal(formatTrackTime(185), '3:05');
  assert.equal(formatTrackTime(3725), '1:02:05');
  assert.equal(formatTrackTime(90_000), 'LIVE');
});

test('serializeMusicPlaybackState, parseSavedMusicPlaybackState, and reconcileRestoredMusicPlayback persist non-default playlists safely', () => {
  const encoded = serializeMusicPlaybackState({
    activePlaylistId: 'pl-exam-calm',
    viewedPlaylistId: 'pl-exam-calm',
    activeTrackId: 'track-rain',
    currentTimeSec: 134.8,
    queueTrackIds: ['track-rain', 'track-alpha'],
    isShuffled: true,
    repeatMode: 'one',
  });

  const parsed = parseSavedMusicPlaybackState(encoded);
  assert.ok(parsed);
  assert.equal(parsed.activePlaylistId, 'pl-exam-calm');
  assert.equal(parsed.viewedPlaylistId, 'pl-exam-calm');
  assert.equal(parsed.activeTrackId, 'track-rain');
  assert.equal(parsed.currentTimeSec, 134);
  assert.deepEqual(parsed.queueTrackIds, ['track-rain', 'track-alpha']);
  assert.equal(parsed.isShuffled, true);
  assert.equal(parsed.repeatMode, 'one');

  assert.equal(parseSavedMusicPlaybackState('{corrupt'), null);

  const tracksById = {
    'track-default': { id: 'track-default' },
    'track-rain': { id: 'track-rain' },
    'track-alpha': { id: 'track-alpha' },
  };
  const playlistsById = {
    'pl-exam-calm': { trackIds: ['track-alpha', 'track-rain'] },
  };

  // Exact match restores playlist, track, and saved position
  const exact = reconcileRestoredMusicPlayback(
    parsed,
    tracksById,
    playlistsById,
    ['track-default'],
  );
  assert.deepEqual(exact, {
    activePlaylistId: 'pl-exam-calm',
    viewedPlaylistId: 'pl-exam-calm',
    activeTrackId: 'track-rain',
    currentTimeSec: 134,
  });

  // Missing track falls back gracefully to first valid track in saved playlist and resets timestamp
  const missingTrack = reconcileRestoredMusicPlayback(
    { ...parsed, activeTrackId: 'deleted-track', currentTimeSec: 88 },
    tracksById,
    playlistsById,
    ['track-default'],
  );
  assert.deepEqual(missingTrack, {
    activePlaylistId: 'pl-exam-calm',
    viewedPlaylistId: 'pl-exam-calm',
    activeTrackId: 'track-alpha',
    currentTimeSec: 0,
  });

  // Missing playlist clears playlist cleanly and preserves valid fallback track from queue
  const missingPlaylist = reconcileRestoredMusicPlayback(
    {
      ...parsed,
      activePlaylistId: 'deleted-pl',
      viewedPlaylistId: 'deleted-pl',
      activeTrackId: 'deleted-track',
    },
    tracksById,
    playlistsById,
    ['track-default'],
  );
  assert.deepEqual(missingPlaylist, {
    activePlaylistId: null,
    viewedPlaylistId: null,
    activeTrackId: 'track-rain',
    currentTimeSec: 0,
  });

  // When saved playlist, track, and queue tracks are all invalid, fall back to fallbackTrackOrder[0]
  const totalFallback = reconcileRestoredMusicPlayback(
    {
      ...parsed,
      activePlaylistId: 'deleted-pl',
      viewedPlaylistId: 'deleted-pl',
      activeTrackId: 'deleted-track',
      queueTrackIds: ['deleted-q1'],
    },
    tracksById,
    playlistsById,
    ['track-default'],
  );
  assert.deepEqual(totalFallback, {
    activePlaylistId: null,
    viewedPlaylistId: null,
    activeTrackId: 'track-default',
    currentTimeSec: 0,
  });
});

test('clampWidgetPosition keeps bounds safe inside 1440px and 390px viewports', () => {
  const desktop = clampWidgetPosition(
    { x: 2000, y: 1200 },
    280,
    240,
    1440,
    900,
  );
  assert.equal(desktop.x, 1440 - 280 - 12);
  assert.equal(desktop.y, 900 - 240 - 18);

  const mobile = clampWidgetPosition({ x: -80, y: -40 }, 220, 64, 390, 844);
  assert.equal(mobile.x, 12);
  assert.equal(mobile.y, 12);
});

test('validateAudioUploadFile enforces 50 MB Supabase Free cap and audio formats', () => {
  const okMp3 = validateAudioUploadFile({
    name: 'study-beats.mp3',
    size: 4_500_000,
    type: 'audio/mpeg',
  });
  assert.equal(okMp3.ok, true);

  const tooBig = validateAudioUploadFile({
    name: 'giant.wav',
    size: MAX_AUDIO_UPLOAD_BYTES + 1,
    type: 'audio/wav',
  });
  assert.equal(tooBig.ok, false);

  const wrongType = validateAudioUploadFile({
    name: 'notes.pdf',
    size: 1200,
    type: 'application/pdf',
  });
  assert.equal(wrongType.ok, false);
});

test('calm dual-color extraction derives distinct non-neon hues and handles fallback + progress math', async () => {
  const {
    computePlaybackProgressPercent,
    deriveCalmFallbackPalette,
    extractDualPaletteFromPixels,
  } = await import('./musicUtils');

  // Synthesize 32 pixels of deep indigo-blue + 16 pixels of warm amber
  const pixels: number[] = [];
  for (let i = 0; i < 32; i += 1) {
    pixels.push(55, 92, 198, 255); // blue/indigo (~224deg)
  }
  for (let i = 0; i < 16; i += 1) {
    pixels.push(214, 152, 58, 255); // amber (~36deg)
  }

  const extracted = extractDualPaletteFromPixels(pixels);
  assert.ok(extracted);
  const gap = Math.min(
    Math.abs(extracted.primaryHue - extracted.secondaryHue),
    360 - Math.abs(extracted.primaryHue - extracted.secondaryHue),
  );
  assert.ok(gap >= 42, `Expected distinct secondary hue gap >= 42deg, got ${gap}`);
  assert.match(extracted.baseLight, /^hsla\(/);
  assert.match(extracted.baseDark, /^hsla\(/);
  assert.match(extracted.strokeLight, /^hsl\(/);
  assert.match(extracted.strokeDark, /^hsl\(/);

  // Pure grayscale returns null so deterministic fallback runs
  const grayPixels = new Uint8ClampedArray(64).fill(128);
  assert.equal(extractDualPaletteFromPixels(grayPixels), null);

  // Deterministic fallback returns identical hues for same seed
  const fb1 = deriveCalmFallbackPalette('track-lofi-1', '#38BDF8');
  const fb2 = deriveCalmFallbackPalette('track-lofi-1', '#38BDF8');
  assert.deepEqual(fb1, fb2);

  // Playback progress ring percentage math
  assert.equal(computePlaybackProgressPercent(45, 180, false, true), 25);
  assert.equal(computePlaybackProgressPercent(200, 180, false, true), 100);
  assert.equal(computePlaybackProgressPercent(0, 0, false, false), 0);
  assert.equal(computePlaybackProgressPercent(30, 0, true, false), 0);
  assert.equal(computePlaybackProgressPercent(30, 0, true, true), 60);
});

test('buildMusicAiPrompt and parseAiMixtapeImport handle fenced AI responses and trailing commas', async () => {
  const { buildMusicAiPrompt, parseAiMixtapeImport } = await import('./musicUtils');
  const prompt = buildMusicAiPrompt({ mood: 'Algorithm Deep Dive', durationMins: 60 });
  assert.match(prompt, /locus-playlist-v1/);
  assert.match(prompt, /Algorithm Deep Dive/);

  const rawAi = [
    '```json',
    '{',
    '  "name": "AI Exam Prep Tape",',
    '  "tracks": [',
    '    { "title": "Study Stream", "externalUrl": "https://music.youtube.com/watch?v=jfKfPfyJRdk", },',
    '    { "ambientId": "binaural-alpha", },',
    '  ],',
    '}',
    '```',
  ].join('\n');

  const res = parseAiMixtapeImport(rawAi);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.name, 'AI Exam Prep Tape');
    assert.equal(res.tracks.length, 2);
    assert.equal(res.tracks[0]?.sourceType, 'youtube_music');
    assert.equal(res.tracks[1]?.ambientId, 'binaural-alpha');
  }
});

