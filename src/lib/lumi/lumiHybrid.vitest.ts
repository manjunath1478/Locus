import { afterEach, describe, expect, it, vi } from 'vitest';
import { normalizeLatexDelimiters } from '@/components/ai-studio/AIMathMarkdown';
import { createExecutionContext, executeLumiActions } from '@/lib/lumi/actionRegistry';
import { clearLumiActionMemory } from '@/lib/lumi/actionMemory';
import {
  applySelfCorrection,
  parseDurationMinutes,
  parseTier1Command,
  splitChainedCommands,
} from '@/lib/lumi/commandEngine';
import {
  damerauLevenshteinDistance,
  findBestEntityMatch,
  findTopEntityMatches,
  normalizeTranscript,
  scoreFuzzyMatch,
} from '@/lib/lumi/fuzzyMatch';
import { toPhoneticTtsText } from '@/lib/lumi/phoneticTts';
import { parseLumiResponse } from '@/lib/lumi/tier2Client';
import {
  checkTtsVoiceAvailability,
  getRankedVoicesForLanguage,
  sanitizeForSpeech,
  sentences,
} from '@/lib/lumi/voiceEngine';
import { useLumiPreferencesStore } from '@/stores/lumiPreferencesStore';
import { useBatchStore } from '@/stores/useBatchStore';
import { useCommandStore } from '@/stores/useCommandStore';
import { lane } from '../../../supabase/functions/_shared/lanes';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Lumi voice streaming', () => {
  it('releases complete English and Hindi sentences before the final chunk', () => {
    const spoken: string[] = [];
    const feed = sentences((s) => spoken.push(s));
    feed('Ready? Let');
    expect(spoken).toEqual(['Ready?']);
    feed(' us begin! नमस्ते। More');
    expect(spoken).toEqual(['Ready?', 'Let us begin!', 'नमस्ते।']);
    feed(' later', true);
    expect(spoken.at(-1)).toBe('More later');
  });
});
describe('Tier 1 Hybrid Engine, Duration Focus Priority & Golden Fallback', () => {
  it('normalizes Indian-English Web Speech mishearings cleanly', () => {
    expect(normalizeTranscript('Hey Lumi, batch if i kholo')).toBe('batchify kholo');
    expect(normalizeTranscript('Lumi, open code studio in see plus plus')).toBe(
      'open code studio in c++',
    );
    expect(normalizeTranscript('Digital Logic play madu')).toBe('Digital Logic play maadu');
  });

  it('parses duration units accurately and routes "start 2 hours focus timer" to 120m Focus Timer', () => {
    expect(parseDurationMinutes('start 2 hours focus timer')).toBe(120);
    expect(parseDurationMinutes('1.5 hrs timer')).toBe(90);
    expect(parseDurationMinutes('make it 45m instead')).toBe(45);

    const parsed = parseTier1Command('start 2 hours focus timer', 'en');
    expect(parsed.matched).toBe(true);
    expect(parsed.actions).toHaveLength(1);
    expect(parsed.actions[0].actionId).toBe('focus.start');
    expect(parsed.actions[0].params.minutes).toBe(120);
  });

  it('defers unknown "start <X>" to Tier 2 instead of emitting a dumb Course not found error', () => {
    useBatchStore.setState({ batches: {}, videosByBatch: {} });
    const parsed = parseTier1Command('start quantum field theory', 'en');
    expect(parsed.matched).toBe(false);
    expect(parsed.needsReasoning).toBe(true);
    expect(parsed.actions).toEqual([]);
  });

  it('splits chained commands across EN/Hinglish/Kanglish without breaking task titles', () => {
    expect(splitChainedCommands('Open Batchify and play Digital Logic')).toEqual([
      'Open Batchify',
      'play Digital Logic',
    ]);
    expect(splitChainedCommands('Open Tasks aur add task OS assignment')).toEqual([
      'Open Tasks',
      'add task OS assignment',
    ]);
    expect(splitChainedCommands('add task "Read and summarize notes"')).toEqual([
      'add task "Read and summarize notes"',
    ]);
  });

  it('parses high-confidence Batchify lesson commands locally in < 50ms', () => {
    useBatchStore.setState({
      batches: {
        'batch-dl': {
          id: 'batch-dl',
          user_id: 'u1',
          workspace_ids: ['ws-exam'],
          playlist_id: null,
          title: 'Digital Logic Design',
          channel_title: 'Neso',
          thumbnail_url: null,
          linked_folder_id: null,
          created_at: '2026-01-01T00:00:00.000Z',
          updated_at: '2026-01-01T00:00:00.000Z',
        },
      },
      videosByBatch: {
        'batch-dl': [
          {
            id: 'v1',
            user_id: 'u1',
            batch_id: 'batch-dl',
            source_type: 'youtube',
            youtube_id: 'abc123',
            storage_path: null,
            title: 'Boolean Algebra Intro',
            position: 0,
            original_position: 0,
            duration_sec: 600,
            last_watched_sec: 0,
            watched_seconds: 0,
            is_completed: false,
            linked_material_id: null,
            created_at: '2026-01-01T00:00:00.000Z',
            updated_at: '2026-01-01T00:00:00.000Z',
          },
        ],
      },
    });

    const t0 = performance.now();
    const res = parseTier1Command('Open Batchify and play Digital Logic', 'en');
    const elapsed = performance.now() - t0;

    expect(elapsed).toBeLessThan(50);
    expect(res.matched).toBe(true);
    expect(res.actions.map((a) => a.actionId)).toEqual(['nav.go', 'batchify.playLesson']);
    expect(res.spokenReply).not.toMatch(/executed/i);
    expect(res.spokenReply).not.toContain('**');
  });

  it('produces natural Hinglish/Kanglish display text AND phonetic Devanagari/Kannada ttsText', () => {
    const hinglish = parseTier1Command('add task OS assignment for Friday', 'hinglish');
    expect(hinglish.matched).toBe(true);
    expect(hinglish.spokenReply).toMatch(/ho gaya/i);
    expect(hinglish.ttsText).toContain('हो गया');

    const kanglish = parseTier1Command('switch Lumi to Astro Bot', 'kanglish');
    expect(kanglish.matched).toBe(true);
    expect(kanglish.spokenReply).toMatch(/maadidini/i);
    expect(kanglish.ttsText).toContain('ಮಾಡಿದ್ದೀನಿ');
  });

  it('fuzzy matcher finds entities accurately above threshold', () => {
    const items = [{ title: 'Essence of Linear Algebra' }, { title: 'Operating Systems' }];
    expect(scoreFuzzyMatch('linear algbra', 'Essence of Linear Algebra')).toBeGreaterThan(0.62);
    const hit = findBestEntityMatch('operatng systems', items, (i) => i.title, 0.6);
    expect(hit?.item.title).toBe('Operating Systems');
  });
});

describe('Resilient Tier 2 Parser (Zero "Missing JSON object or array" crashes)', () => {
  it('handles plain natural-language replies gracefully without throwing', () => {
    const plain = parseLumiResponse(
      'An **XNOR gate** outputs 1 when both inputs are identical.',
      'en',
      false,
    );
    expect(plain.reply).toBe('An **XNOR gate** outputs 1 when both inputs are identical.');
    expect(plain.actions).toEqual([]);
  });

  it('extracts balanced JSON actions and phonetic ttsText even when wrapped in prose or fences', () => {
    const raw =
      'Sure!\n```json\n{"reply":"Ho gaya bro, 90 min focus timer start kar diya!","ttsText":"हो गया ब्रो, 90 मिनट फोकस टाइमर स्टार्ट कर दिया!","actions":[{"actionId":"focus.start","params":{"minutes":90}}]}\n```';
    const parsed = parseLumiResponse(raw, 'hinglish', true);
    expect(parsed.reply).toBe('Ho gaya bro, 90 min focus timer start kar diya!');
    expect(parsed.ttsText).toContain('हो गया ब्रो');
    expect(parsed.actions).toEqual([{ actionId: 'focus.start', params: { minutes: 90 } }]);
  });
});

describe('Verification Gate, Destructive Confirm & Undo', () => {
  it('executes task creation, verifies store state, and genuinely reverts on undoAll', async () => {
    const ctx = createExecutionContext(() => {});
    const report = await executeLumiActions(
      [{ actionId: 'tasks.create', params: { title: 'Verified OS Task', dueAt: 'tomorrow' } }],
      ctx,
    );

    expect(report.allVerified).toBe(true);
    expect(report.steps[0].status).toBe('verified');
    const created = Object.values(useCommandStore.getState().tasksById).find(
      (t) => t.title === 'Verified OS Task',
    );
    expect(created).toBeDefined();

    await report.undoAll?.();
    const afterUndo = Object.values(useCommandStore.getState().tasksById).find(
      (t) => t.title === 'Verified OS Task',
    );
    expect(afterUndo).toBeUndefined();
  });

  it('pauses destructive actions for 1-tap confirmation before executing', async () => {
    const ctx = createExecutionContext(() => {});
    const report = await executeLumiActions(
      [{ actionId: 'tasks.delete', params: { query: 'anything' } }],
      ctx,
      { allowDestructive: false },
    );

    expect(report.allVerified).toBe(false);
    expect(report.pendingConfirmAction?.actionId).toBe('tasks.delete');
    expect(report.steps[0].status).toBe('needs_confirm');
  });
});

describe('3-Tier Indian Voice Cascade & LaTeX Delimiter Normalizer', () => {
  it('strips markdown, URLs, and robotic EXECUTED labels before speech', () => {
    expect(
      sanitizeForSpeech('EXECUTED: **Opened** [Batchify](https://locus.app) with `notes`!'),
    ).toBe('Opened Batchify with notes!');
    expect(toPhoneticTtsText('Ho gaya bro, timer start kar diya', 'hinglish')).toContain('टाइमर');
  });

  it('ranks Indian voices ahead of generic US voices and shows notice when kn-IN is missing', () => {
    vi.stubGlobal('window', {
      speechSynthesis: {
        getVoices: () => [
          { lang: 'en-US', name: 'Microsoft David', voiceURI: 'us-david', localService: true },
          { lang: 'en-IN', name: 'Microsoft Neerja', voiceURI: 'in-neerja', localService: false },
          { lang: 'hi-IN', name: 'Google हिन्दी', voiceURI: 'hi-google', localService: false },
        ],
      },
    });
    const rankedHi = getRankedVoicesForLanguage('hinglish');
    expect(rankedHi[0].voiceURI).toBe('hi-google');
    expect(rankedHi[1].voiceURI).toBe('in-neerja');

    const kn = checkTtsVoiceAvailability('kn');
    expect(kn.hasNativeVoice).toBe(false);
    expect(kn.notice).toContain('No Kannada voice installed');
  });

  it('routes en/hinglish/kanglish, hi/kn, and explicit AI Studio lanes cleanly', () => {
    expect(lane({ voice: true, voiceLang: 'hinglish' }, () => undefined).models[0]).toBe(
      'nvidia/nemotron-3.5-lightning-30b-a3b',
    );
    const knLane = lane({ voice: true, voiceLang: 'kn' }, () => undefined);
    expect(knLane.models[0]).toBe('google/gemma-4-31b-it');
    expect(knLane.models[1]).toBe('nvidia/nemotron-3.5-super-vl-120b-a12b');
    expect(lane({ mode: 'deep' }, () => undefined).models[0]).toBe(
      'nvidia/nemotron-3-ultra-550b-a55b',
    );
    expect(lane({ mode: 'gemma' }, () => undefined).models[0]).toBe('google/gemma-4-31b-it');
  });

  it('normalizes LaTeX delimiters and parenthesized expressions while preserving code blocks', () => {
    const input = [
      'Boolean XNOR: (Y = \\overline{A \\oplus B} = AB + \\bar{A}\\bar{B})',
      'Inline: \\(E = mc^2\\) and block:',
      '\\[\\sum_{i=1}^n i = \\frac{n(n+1)}{2}\\]',
      '```python',
      'def xnor(a, b): return int(a == b) # (Y = \\overline{A})',
      '```',
    ].join('\n');

    const normalized = normalizeLatexDelimiters(input);
    expect(normalized).toContain('$Y = \\overline{A \\oplus B} = AB + \\bar{A}\\bar{B}$');
    expect(normalized).toContain('$E = mc^2$');
    expect(normalized).toContain('$$\n\\sum_{i=1}^n i = \\frac{n(n+1)}{2}\n$$');
    // Code block untouched
    expect(normalized).toContain('def xnor(a, b): return int(a == b) # (Y = \\overline{A})');
  });

  it('updates Lumi preferences store cleanly across archetypes, auras, and accessories', () => {
    const store = useLumiPreferencesStore.getState();
    store.setArchetype('kitsune-cyber');
    store.setAura('cyber-cyan');
    store.setAccessory('headphones');
    store.setPersonality('focused-coach');
    store.setSpeechRate(1.2);
    store.setStudioVoiceEnabled(false);

    const next = useLumiPreferencesStore.getState();
    expect(next.archetype).toBe('kitsune-cyber');
    expect(next.aura).toBe('cyber-cyan');
    expect(next.accessory).toBe('headphones');
    expect(next.personality).toBe('focused-coach');
    expect(next.speechRate).toBe(1.2);
    expect(next.studioVoiceEnabled).toBe(false);
  });
});

describe('Natural Meta Muse–style Automation (Phases 1–4 Adversarial Suite)', () => {
  afterEach(() => {
    clearLumiActionMemory();
  });

  it('counts adjacent transpositions as cost 1 and repairs misspelled verbs & routes', () => {
    expect(damerauLevenshteinDistance('opne', 'open')).toBe(1);
    expect(damerauLevenshteinDistance('btach', 'batch')).toBe(1);

    const res1 = parseTier1Command('opne btaches', 'en');
    expect(res1.matched).toBe(true);
    expect(res1.actions[0].actionId).toBe('nav.go');
    expect(res1.actions[0].params.path).toBe('/batches');

    const res2 = parseTier1Command('strt pomdoro 25 min', 'en');
    expect(res2.matched).toBe(true);
    expect(res2.actions[0].actionId).toBe('focus.start');
    expect(res2.actions[0].params.minutes).toBe(25);
  });

  it('normalizes spoken durations, fillers, and Hinglish/Kanglish trailing verbs', () => {
    const halfHour = parseTier1Command('um bro can you start half an hour focus timer', 'en');
    expect(halfHour.matched).toBe(true);
    expect(halfHour.actions[0].actionId).toBe('focus.start');
    expect(halfHour.actions[0].params.minutes).toBe(30);

    const dedh = parseTier1Command('dedh ghanta timer shuru karo', 'hinglish');
    expect(dedh.matched).toBe(true);
    expect(dedh.actions[0].actionId).toBe('focus.start');
    expect(dedh.actions[0].params.minutes).toBe(90);

    const kan = parseTier1Command('batchify thorsu', 'kanglish');
    expect(kan.matched).toBe(true);
    expect(kan.actions[0].actionId).toBe('nav.go');
    expect(kan.actions[0].params.path).toBe('/batches');

    const taskKal = parseTier1Command('add task OS lab kal', 'hinglish');
    expect(taskKal.matched).toBe(true);
    expect(taskKal.actions[0].actionId).toBe('tasks.create');
    expect(taskKal.actions[0].params.dueAt).toBe('tomorrow');
  });

  it('resolves mid-sentence self-corrections cleanly', () => {
    expect(applySelfCorrection('add task DSA lab actually DBMS lab')).toBe('add task DBMS lab');

    const timerFix = parseTier1Command('set timer for 20 actually make it 45', 'en');
    expect(timerFix.matched).toBe(true);
    expect(timerFix.actions[0].actionId).toBe('focus.start');
    expect(timerFix.actions[0].params.minutes).toBe(45);

    const taskFix = parseTier1Command('add task DSA lab actually DBMS lab', 'en');
    expect(taskFix.matched).toBe(true);
    expect(taskFix.actions[0].actionId).toBe('tasks.create');
    expect(taskFix.actions[0].params.title).toBe('DBMS lab');
  });

  it('surfaces inline disambiguation chips on ambiguous two-batch ties instead of guessing', () => {
    useBatchStore.setState({
      batches: {
        'os-1': {
          id: 'os-1',
          user_id: 'u1',
          workspace_ids: ['ws-exam'],
          playlist_id: null,
          title: 'OS Unit 1',
          channel_title: 'Neso',
          thumbnail_url: null,
          linked_folder_id: null,
          created_at: '2026-01-01T00:00:00.000Z',
          updated_at: '2026-01-01T00:00:00.000Z',
        },
        'os-2': {
          id: 'os-2',
          user_id: 'u1',
          workspace_ids: ['ws-exam'],
          playlist_id: null,
          title: 'OS Unit 2',
          channel_title: 'Neso',
          thumbnail_url: null,
          linked_folder_id: null,
          created_at: '2026-01-01T00:00:00.000Z',
          updated_at: '2026-01-01T00:00:00.000Z',
        },
      },
      videosByBatch: {},
    });

    const top = findTopEntityMatches('OS Unit', Object.values(useBatchStore.getState().batches), (b) => b.title);
    expect(top.isAmbiguous).toBe(true);
    expect(top.matches).toHaveLength(2);

    const parsed = parseTier1Command('open OS Unit', 'en');
    expect(parsed.matched).toBe(true);
    expect(parsed.actions).toEqual([]);
    expect(parsed.disambiguation?.options).toHaveLength(2);
    expect(parsed.disambiguation?.options.map((o) => o.label)).toEqual(['OS Unit 1', 'OS Unit 2']);
  });

  it('deduplicates rapid double-emitted mutations and supports natural "undo that" via ring buffer', async () => {
    const ctx = createExecutionContext(() => {});
    const first = await executeLumiActions(
      [{ actionId: 'tasks.create', params: { title: 'Muse Idempotent Task' } }],
      ctx,
    );
    expect(first.allVerified).toBe(true);
    expect(first.riskTier).toBe('undoable');

    // Rapid duplicate within 10s window should be skipped without creating a 2nd row
    const dup = await executeLumiActions(
      [{ actionId: 'tasks.create', params: { title: 'Muse Idempotent Task' } }],
      ctx,
    );
    expect(dup.skippedDuplicateCount).toBe(1);
    const matches = Object.values(useCommandStore.getState().tasksById).filter(
      (t) => t.title === 'Muse Idempotent Task',
    );
    expect(matches).toHaveLength(1);

    // Natural "undo that" command rolls back the recorded action
    const undoCmd = parseTier1Command('undo that', 'en');
    expect(undoCmd.matched).toBe(true);
    expect(undoCmd.actions[0].actionId).toBe('lumi.undoLast');

    const undoReport = await executeLumiActions(undoCmd.actions, ctx);
    expect(undoReport.allVerified).toBe(true);
    const afterUndo = Object.values(useCommandStore.getState().tasksById).filter(
      (t) => t.title === 'Muse Idempotent Task',
    );
    expect(afterUndo).toHaveLength(0);
  });

  it('reports exact partial-failure summaries when a multi-step chain mixes success and failure', async () => {
    const ctx = createExecutionContext(() => {});
    const report = await executeLumiActions(
      [
        { actionId: 'focus.start', params: { minutes: 25 }, label: 'Start 25m timer' },
        { actionId: 'unknown.noop', params: {}, label: 'Missing action' },
      ],
      ctx,
    );
    expect(report.allVerified).toBe(false);
    expect(report.partialFailureSummary).toContain('Done:');
    expect(report.partialFailureSummary).toContain('Could not finish:');
  });
});
