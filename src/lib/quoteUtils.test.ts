import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeQuoteHash,
  isStudyAppropriateQuote,
  MAX_QUOTE_LENGTH,
  normalizeQuoteText,
  OFFLINE_FALLBACK_QUOTES,
  parseDummyJsonResponse,
  parseQuoteSlateResponse,
  parseStoicQuotesResponse,
  pickOfflineFallbackQuote,
  resolveQuoteContext,
} from './quoteUtils';

describe('quoteUtils — multi-factor context router & zero-repeat pipeline', () => {
  it('routes Late Night or extra-dark OLED mode to Stoic/Discipline tags with clean human label', () => {
    const lateNight = resolveQuoteContext({
      hour: 23,
      colorMode: 'light',
      workspaceName: 'Exam',
      themeId: 'default',
      streakDays: 14,
    });

    assert.equal(lateNight.preferStoic, true);
    assert.ok(lateNight.tags.includes('perseverance'));
    assert.ok(lateNight.tags.includes('discipline'));
    assert.ok(lateNight.tags.includes('focus'));
    assert.equal(lateNight.contextLabel, 'Late Night · Day 14 Streak · Exam');

    const extraDarkDay = resolveQuoteContext({
      hour: 10,
      colorMode: 'extra-dark',
      workspaceName: 'Exam',
      themeId: 'default',
      streakDays: 0,
    });
    assert.equal(extraDarkDay.preferStoic, true);
    assert.equal(extraDarkDay.contextLabel, 'Morning · Exam');
  });

  it('routes Morning / Afternoon / Workspaces / Themes to distinct buckets and tags', () => {
    const morningUpgrade = resolveQuoteContext({
      hour: 8,
      colorMode: 'light',
      workspaceName: 'Upgrade Yourself',
      themeId: 'ramayana',
      streakDays: 5,
    });
    assert.equal(morningUpgrade.preferStoic, false);
    assert.ok(morningUpgrade.tags.includes('motivation'));
    assert.ok(morningUpgrade.tags.includes('wisdom'));
    assert.ok(morningUpgrade.tags.includes('virtue'));
    assert.equal(
      morningUpgrade.contextLabel,
      'Morning · Day 5 Streak · Upgrade Yourself',
    );

    const afternoonRrr = resolveQuoteContext({
      hour: 15,
      colorMode: 'light',
      workspaceName: 'CIE',
      themeId: 'rrr',
      streakDays: 2,
    });
    assert.equal(afternoonRrr.preferStoic, false);
    assert.ok(afternoonRrr.tags.includes('learning'));
    assert.ok(afternoonRrr.tags.includes('courage'));
    assert.ok(afternoonRrr.tags.includes('leadership'));
    assert.notEqual(morningUpgrade.bucketKey, afternoonRrr.bucketKey);

    const cricketBreak = resolveQuoteContext({
      hour: 18,
      colorMode: 'light',
      workspaceName: 'Personal',
      themeId: 'cricket',
      streakDays: 1,
      focusMode: 'short-break',
    });
    assert.ok(cricketBreak.tags.includes('mindfulness'));
    assert.ok(cricketBreak.tags.includes('competition'));
    assert.equal(cricketBreak.contextLabel, 'Evening · Day 1 Streak · Break');
  });

  it('produces stable normalized hashes across casing and punctuation', () => {
    assert.equal(normalizeQuoteText('  “Stay Focused!”  '), 'stay focused');
    assert.equal(
      computeQuoteHash('Stay focused.'),
      computeQuoteHash('  stay focused! '),
    );
  });

  it('filters seen hashes, duplicates, off-topic content, and quotes > 130 chars across all 3 API parsers', () => {
    const seenQuote = 'Discipline equals freedom in every craft.';
    const seen = new Set<string>([computeQuoteHash(seenQuote)]);
    const overLong = 'A'.repeat(MAX_QUOTE_LENGTH + 10);

    const slate = parseQuoteSlateResponse(
      [
        { quote: seenQuote, author: 'Jocko' },
        { quote: overLong, author: 'Long' },
        { quote: 'Focus on the next right step.', author: 'Anon' },
        { quote: 'Focus on the next right step!', author: 'Duplicate' },
      ],
      seen,
    );
    assert.equal(slate.length, 1);
    assert.equal(slate[0]?.text, 'Focus on the next right step.');

    const stoic = parseStoicQuotesResponse(
      [
        { text: seenQuote, author: 'Old' },
        {
          text: 'Direct your anger at yourself rather than the thief or adulterer.',
          author: 'Epictetus',
        },
        { text: 'Begin at once to live, and count each separate day.', author: 'Seneca' },
      ],
      seen,
    );
    assert.equal(stoic.length, 1);
    assert.equal(stoic[0]?.source, 'stoic');

    const dummy = parseDummyJsonResponse(
      {
        quotes: [
          { quote: seenQuote, author: 'Old' },
          {
            quote:
              'These Capitalists Generally Act Harmoniously And In Concert, To Fleece The People.',
            author: 'Abraham Lincoln',
          },
          { quote: 'Action is the foundational key to all success.', author: 'Picasso' },
        ],
      },
      seen,
    );
    assert.equal(dummy.length, 1);
    assert.equal(dummy[0]?.source, 'dummyjson');

    assert.equal(
      isStudyAppropriateQuote(
        'These Capitalists Generally Act Harmoniously And In Concert, To Fleece The People.',
        'dummyjson',
      ),
      false,
    );
    assert.equal(
      isStudyAppropriateQuote(
        'One hour of deep study builds calm mastery.',
        'dummyjson',
      ),
      true,
    );
    assert.equal(
      isStudyAppropriateQuote(
        'Death. The end of sense-perception, of being controlled by our emotions.',
        'stoic',
      ),
      false,
    );
  });

  it('offline seed has 15 concise quotes <= 130 chars and respects seenHashes', () => {
    assert.equal(OFFLINE_FALLBACK_QUOTES.length, 15);
    for (const q of OFFLINE_FALLBACK_QUOTES) {
      assert.ok(
        q.text.length <= MAX_QUOTE_LENGTH,
        `Seed quote exceeded 130 chars: ${q.text}`,
      );
      assert.equal(isStudyAppropriateQuote(q.text, 'seed'), true);
    }

    const ctx = resolveQuoteContext({
      hour: 23,
      colorMode: 'extra-dark',
      workspaceName: 'Exam',
      themeId: 'default',
      streakDays: 1,
    });
    const first = pickOfflineFallbackQuote(ctx, new Set());
    const second = pickOfflineFallbackQuote(ctx, new Set([first.hash]));
    assert.notEqual(first.hash, second.hash);
  });

  it('normalizes abnormal Title-Case contraction suffixes without breaking valid apostrophes', async () => {
    const { cleanQuoteDisplayText } = await import('./quoteUtils');
    assert.equal(
      cleanQuoteDisplayText("“I'Ve Just Found 10,000 Ways That Won'T Work.”"),
      "I've Just Found 10,000 Ways That Won't Work.",
    );
    assert.equal(
      cleanQuoteDisplayText("Don'T Stop Until You'Re Proud."),
      "Don't Stop Until You're Proud.",
    );
  });
});
