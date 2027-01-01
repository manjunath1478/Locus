import { describe, expect, it } from 'vitest';
import {
  TINYASR_LANGUAGE_PACKS,
  formatTimestampMmSs,
  formatTranscriptToMarkdown,
  formatWordsToSrt,
  groupWordsIntoSegments,
  joinTinyAsrWords,
  mapLangToTinyAsrPack,
  mapLocaleToTinyAsrLang,
} from './tinyAsrPacks';

describe('tinyAsrPacks', () => {
  it('pins English, Hindi/Marathi/Urdu, and Kannada/South Indian packs first', () => {
    const pinned = TINYASR_LANGUAGE_PACKS.filter((p) => p.pinned).map((p) => p.id);
    expect(pinned).toEqual(['en-ru-uk', 'hi-mr-ur', 'ta-te-kn-ml']);
  });

  it('maps locales and Lumi voice languages to the right TinyASR language & pack', () => {
    expect(mapLocaleToTinyAsrLang('en-IN')).toBe('en');
    expect(mapLocaleToTinyAsrLang('hinglish')).toBe('hi');
    expect(mapLocaleToTinyAsrLang('kanglish')).toBe('kn');
    expect(mapLocaleToTinyAsrLang('kn-IN')).toBe('kn');
    expect(mapLocaleToTinyAsrLang('ta-IN')).toBe('ta');
    expect(mapLangToTinyAsrPack('en-IN')).toBe('en-ru-uk');
    expect(mapLangToTinyAsrPack('hi-IN')).toBe('hi-mr-ur');
    expect(mapLangToTinyAsrPack('kn-IN')).toBe('ta-te-kn-ml');
    expect(mapLangToTinyAsrPack('bn-IN')).toBe('gu-bn-pa-si-or-as');
  });

  it('joins words respecting punctuation and join flags', () => {
    const text = joinTinyAsrWords([
      { text: 'Dijkstra', start: 0.1, end: 0.6 },
      { text: 'finds', start: 0.7, end: 1.0 },
      { text: 'shortest', start: 1.1, end: 1.5 },
      { text: 'paths', start: 1.6, end: 2.0 },
      { text: '.', start: 2.0, end: 2.1, join: true },
    ]);
    expect(text).toBe('Dijkstra finds shortest paths.');
  });

  it('formats word timestamps into valid SRT cues and Markdown notes', () => {
    const words = [
      { text: 'Hello', start: 0.5, end: 0.9 },
      { text: 'class,', start: 1.0, end: 1.4 },
      { text: 'today', start: 1.5, end: 1.9 },
      { text: 'we', start: 2.0, end: 2.2 },
      { text: 'cover', start: 2.3, end: 2.6 },
      { text: 'graphs.', start: 2.7, end: 3.2 },
    ];
    const srt = formatWordsToSrt(words);
    expect(srt).toContain('00:00:00,500 --> 00:00:03,200');
    expect(srt).toContain('Hello class, today we cover graphs.');

    const segments = groupWordsIntoSegments(words);
    const md = formatTranscriptToMarkdown('DSA Lecture 1', segments, '');
    expect(md).toContain('# DSA Lecture 1');
    expect(md).toContain('**[00:00]** Hello class, today we cover graphs.');
    expect(formatTimestampMmSs(3665)).toBe('1:01:05');
  });
});
