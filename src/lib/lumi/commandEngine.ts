import { detectsSevereDistress } from '@/lib/ai/prompts';
import type { PlannedLumiAction } from '@/lib/lumi/actionRegistry';
import {
  damerauLevenshteinDistance,
  findBestEntityMatch,
  findTopEntityMatches,
  normalizeTranscript,
} from '@/lib/lumi/fuzzyMatch';
import { toPhoneticTtsText } from '@/lib/lumi/phoneticTts';
import type { LumiVoiceLanguageId } from '@/stores/lumiPreferencesStore';
import { useBatchStore } from '@/stores/useBatchStore';
import { useHabitStore } from '@/stores/useHabitStore';
import { useLibraryStore } from '@/stores/useLibraryStore';
import { usePlayerStore } from '@/stores/usePlayerStore';

export interface LumiDisambiguationOption {
  label: string;
  command: string;
}

export interface LumiDisambiguationPrompt {
  prompt: string;
  options: LumiDisambiguationOption[];
}

export interface Tier1ParseResult {
  matched: boolean;
  needsReasoning: boolean;
  actions: PlannedLumiAction[];
  displayReply: string;
  spokenReply: string;
  ttsText: string;
  disambiguation?: LumiDisambiguationPrompt;
}

const ROUTE_SYNONYMS: ReadonlyArray<[RegExp, string]> = [
  [/^(?:dashboard|home|main|ghar|ಮನೆ|होम)$/i, '/'],
  [/^(?:batchify|batches|courses?|playlists?|क्लास|बैच|ಕೋರ್ಸ್|ಬ್ಯಾಚ್)$/i, '/batches'],
  [/^(?:tasks?|to[- ]?do|todo|assignments?|kaam|काम|ಕೆಲಸ|ಟಾಸ್ಕ್)$/i, '/tasks'],
  [/^(?:planner|calendar|schedule|time\s*table|timetable|पढ़ाई प्लान|ಪ್ಲಾನರ್|ಕ್ಯಾಲೆಂಡರ್)$/i, '/planner'],
  [/^(?:habits?|rituals?|streaks?|आदत|ಹ್ಯಾಬಿಟ್)$/i, '/habits'],
  [/^(?:focus|timer|pomodoro|zen|ध्यान|ಫೋಕಸ್|ಟೈಮರ್)$/i, '/focus'],
  [/^(?:study\s*mode|lock\s*in)$/i, '/study'],
  [/^(?:sticky(?:\s*walls?)?|stickies|wall|स्टिकी|ಸ್ಟಿಕಿ)$/i, '/sticky-walls'],
  [/^(?:library|notes?|pdfs?|नोट्स|लाइब्रेरी|ನೋಟ್ಸ್|ಲೈಬ್ರರಿ)$/i, '/library'],
  [/^(?:revision(?:\s*queue)?|revise|spaced\s*repetition|रिविजन|ರಿವಿಷನ್)$/i, '/revision'],
  [/^(?:code(?:\s*studio)?|compiler|ide|coding|कोड|ಕೋಡ್)$/i, '/code-studio'],
  [/^(?:ai(?:\s*studio)?|playground|tutor|एआई|ಎಐ)$/i, '/ai-studio'],
  [/^(?:analytics|stats|progress|report|एनालिटिक्स|ಅನಾಲಿಟಿಕ್ಸ್)$/i, '/analytics'],
  [/^(?:music|cassette|songs?|soundscape|गाने|म्यूजिक|ಮ್ಯೂಸಿಕ್)$/i, '/music'],
  [/^(?:flashcards?|फ्लैशकार्ड|ಫ್ಲ್ಯಾಶ್‌ಕಾರ್ಡ್)$/i, '/tools?tool=flashcards'],
  [/^(?:mind\s*maps?|माइंड मैप|ಮೈಂಡ್ ಮ್ಯಾಪ್)$/i, '/tools?tool=mindmaps'],
  [/^(?:whiteboard|व्हाइटबोर्ड)$/i, '/tools?tool=whiteboard'],
  [/^(?:formulas?(?:\s*sheets?)?)$/i, '/tools?tool=formulas'],
  [/^(?:quizzes?|quiz\s*builder)$/i, '/tools?tool=quizzes'],
  [/^(?:goals?)$/i, '/tools?tool=goals'],
  [/^(?:tools?)$/i, '/tools'],
  [/^(?:settings?|preferences?|सेटिंग्स|ಸೆಟ್ಟಿಂಗ್ಸ್)$/i, '/settings'],
  [/^(?:notifications?|alerts?|updates?)$/i, '/notifications'],
  [/^(?:standby|desk\s*display)$/i, '/standby'],
];

const OPEN_VERBS =
  /^(?:open|go\s+to|show(?:\s+me)?|launch|visit|switch\s+to|kholo?|dikhao|jao|open\s+maad(?:u|i)|tegi|toorisu|खोलो|दिखाओ|जाओ|ತೆಗಿ|ತೋರಿಸು|ಓಪನ್\s*ಮಾಡು)\s+(.+)$/i;

const PLAY_VERBS =
  /^(?:play|start|resume|watch|chalao?|shuru\s*karo?|play\s+maad(?:u|i)|haaku|shuru\s*maad(?:u|i)|चलाओ|शुरू\s*करो|ಪ್ಲೇ\s*ಮಾಡು|ಹಾಕು|ಶುರು\s*ಮಾಡು)\s*(.*)$/i;

const PAUSE_VERBS =
  /^(?:pause|stop|hold|roko?|band\s*karo?|nillisu|stop\s*maad(?:u|i)|pause\s*maad(?:u|i)|रोको|बंद\s*करो|ನಿಲ್ಲಿಸು|ಸ್ಟಾಪ್\s*ಮಾಡು)(?:\s+(?:video|lecture|playback|timer|focus|music|sound|soundscape))?$/i;

const COMPLETE_VERBS =
  /^(?:complete|finish|done|check\s*off|mark\s*(?:as\s+)?done|mark\s+complete|ho\s*gaya|kar\s*diya|khatam|aaytu|mugitu|complete\s*maad(?:u|i)|हो\s*गया|पूरा\s*करो|ಆಯ್ತು|ಮುಗಿತು|ಕಂಪ್ಲೀಟ್\s*ಮಾಡು)\s*(.*)$/i;

const ADD_VERBS =
  /^(?:add|create|new|pin|schedule|block|banao|jodo|daal|daalo|add\s+maad(?:u|i)|haaku|create\s+maad(?:u|i)|बनाओ|जोड़ो|डालो|ಆಡ್\s*ಮಾಡು|ಸೇರಿಸು|ಮಾಡು)\s+(.+)$/i;

const DURATION_HINT_RE =
  /\b(\d+(?:\.\d+)?)\s*(hours?|hrs?|hr|h|minutes?|mins?|min|m|seconds?|secs?|s|ghante|gante|nimisha|घंटे|मिनट|ಗಂಟೆ|ನಿಮಿಷ)\b/i;

const FOCUS_OR_TIMER_INTENT_RE =
  /\b(timer|pomodoro|focus|ghante|gante|nimisha|hours?|hrs?|minutes?|mins?)\b/i;

/**
 * Extracts duration in whole minutes from phrases like "2 hours", "1.5 hr",
 * "45 mins", "90m", "2 ghante", "30 nimisha".
 */
export function parseDurationMinutes(clause: string): number | null {
  const m = DURATION_HINT_RE.exec(clause);
  if (!m) return null;
  const amount = Number(m[1]);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const unit = m[2].toLowerCase();
  if (/^(?:hours?|hrs?|hr|h|ghante|gante|घंटे|ಗಂಟೆ)$/.test(unit)) {
    return Math.max(1, Math.min(180, Math.round(amount * 60)));
  }
  if (/^(?:seconds?|secs?|s)$/.test(unit)) {
    return Math.max(1, Math.round(amount / 60));
  }
  return Math.max(1, Math.min(180, Math.round(amount)));
}

/**
 * Splits compound utterances on `and`, `then`, `and then`, `aur`, `phir`,
 * `mattu`, `aamele`, `ಮತ್ತು`, `ಆಮೇಲೆ`, `और`, `फिर` while preserving quoted text.
 */
export function splitChainedCommands(input: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let inQuotes: '"' | "'" | null = null;
  const delimPattern =
    /^(?:\s+(?:and\s+then|and|then|aur|phir|mattu|aamele|ಮತ್ತು|ಆಮೇಲೆ|और|फिर)\s+|,\s*(?=open|play|start|add|create|pause|stop|complete|finish|mark|switch|set|pin|bookmark|run))/i;

  let i = 0;
  while (i < input.length) {
    const ch = input[i];
    if ((ch === '"' || ch === "'") && input[i - 1] !== '\\') {
      inQuotes = inQuotes === ch ? null : ch;
      current += ch;
      i += 1;
      continue;
    }
    if (!inQuotes) {
      const rest = input.slice(i);
      const m = delimPattern.exec(rest);
      if (m && current.trim().length > 0) {
        const after = rest.slice(m[0].length).trim();
        const afterLooksLikeCommand =
          OPEN_VERBS.test(after) ||
          PLAY_VERBS.test(after) ||
          PAUSE_VERBS.test(after) ||
          COMPLETE_VERBS.test(after) ||
          ADD_VERBS.test(after) ||
          /^(?:set|switch|change|bookmark|run|toggle|reschedule|next|rewind|forward|jump|start|open|play|pause|stop|mark)\b/i.test(
            after,
          ) ||
          /^(?:open|go\s+to|play|launch)\b/i.test(current.trim());
        if (afterLooksLikeCommand) {
          tokens.push(current.trim());
          current = '';
          i += m[0].length;
          continue;
        }
      }
    }
    current += ch;
    i += 1;
  }
  if (current.trim()) tokens.push(current.trim());
  return tokens;
}

const FUZZY_ROUTE_TARGETS: ReadonlyArray<{ label: string; route: string }> = [
  { label: 'dashboard home', route: '/' },
  { label: 'batchify courses playlists', route: '/batches' },
  { label: 'tasks todo assignments', route: '/tasks' },
  { label: 'planner calendar schedule timetable', route: '/planner' },
  { label: 'habits streaks rituals', route: '/habits' },
  { label: 'focus timer pomodoro zen', route: '/focus' },
  { label: 'study mode lock in', route: '/study-mode' },
  { label: 'sticky walls stickies', route: '/sticky-walls' },
  { label: 'library notes pdfs', route: '/library' },
  { label: 'revision queue spaced repetition', route: '/revision' },
  { label: 'code studio compiler ide', route: '/code-studio' },
  { label: 'ai studio tutor playground', route: '/ai-studio' },
  { label: 'analytics stats progress', route: '/analytics' },
  { label: 'music cassette soundscape', route: '/music' },
  { label: 'flashcards', route: '/tools?tool=flashcards' },
  { label: 'mind maps', route: '/tools?tool=mindmaps' },
  { label: 'whiteboard', route: '/tools?tool=whiteboard' },
  { label: 'notifications alerts updates', route: '/notifications' },
  { label: 'settings preferences', route: '/settings' },
];

function matchRouteTarget(text: string): string | null {
  const clean = text.trim().replace(/^the\s+/i, '');
  for (const [pattern, route] of ROUTE_SYNONYMS) {
    if (pattern.test(clean)) return route;
  }
  // Typo-tolerant self-correction fallback (e.g. "batchfy", "librry", "focuss", "ai studo")
  if (clean.length >= 3) {
    const fuzzy = findBestEntityMatch(clean, FUZZY_ROUTE_TARGETS, (item) => item.label, 0.66);
    if (fuzzy) return fuzzy.item.route;
  }
  return null;
}

function canonicalDueWord(word: string): string {
  const w = word.toLowerCase().replace(/^next\s+/, '');
  if (w === 'kal' || w === 'naale' || w === 'nale') return 'tomorrow';
  if (w === 'aaj' || w === 'ivattu' || w === 'tonight') return 'today';
  return w;
}

function extractDuePhrase(text: string): { cleanText: string; dueAt?: string } {
  const m =
    /\b(?:for|by|on|due)\s+(today|tomorrow|tonight|kal|aaj|naale|nale|ivattu|(?:next\s+)?(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday))\b/i.exec(
      text,
    );
  if (!m) {
    const bare = /\b(today|tomorrow|tonight|kal|aaj|naale|nale|ivattu)\b/i.exec(text);
    if (!bare) return { cleanText: text.trim() };
    return {
      cleanText: text.replace(bare[0], '').replace(/\s+/g, ' ').trim(),
      dueAt: canonicalDueWord(bare[1]),
    };
  }
  return {
    cleanText: text.replace(m[0], '').replace(/\s+/g, ' ').trim(),
    dueAt: canonicalDueWord(m[1]),
  };
}

const CORRECTION_PIVOT_RE =
  /\s+(?:actually|no\s+wait|wait\s+no|sorry\s+i\s+meant|i\s+meant?|nahi\s+wait|illa\s+wait)\b[,:]?\s+/i;

/**
 * Resolves mid-sentence self-corrections like
 * "add task DSA lab actually DBMS lab" -> "add task DBMS lab"
 * or "set timer for 20 actually make it 45" -> "set timer for 45 minutes".
 */
export function applySelfCorrection(input: string): string {
  const match = CORRECTION_PIVOT_RE.exec(input);
  if (!match || match.index === undefined) return input;
  const before = input.slice(0, match.index).trim();
  const after = input.slice(match.index + match[0].length).trim();
  if (!after) return before;

  // If the trailing clause is already a complete command, prefer it directly.
  if (
    OPEN_VERBS.test(after) ||
    PLAY_VERBS.test(after) ||
    PAUSE_VERBS.test(after) ||
    COMPLETE_VERBS.test(after) ||
    ADD_VERBS.test(after) ||
    /^(?:set|switch|change|delete|remove|reset|undo|rewind|forward|jump)\b/i.test(after)
  ) {
    return after;
  }

  // Duration override on timer/focus command: "set timer for 20 actually make it 45"
  if (FOCUS_OR_TIMER_INTENT_RE.test(before)) {
    const cleanedAfter = after.replace(/^(?:make\s+it|change\s+(?:it\s+)?to|set\s+(?:it\s+)?to)\s+/i, '').trim();
    const explicitMins = parseDurationMinutes(cleanedAfter);
    if (explicitMins !== null) return `start ${explicitMins} minutes focus timer`;
    const bareNum = /^(\d+(?:\.\d+)?)$/.exec(cleanedAfter);
    if (bareNum) return `start ${Math.max(1, Math.min(180, Math.round(Number(bareNum[1]))))} minutes focus timer`;
  }

  // Slot replacement on add/create/open/play/delete commands
  const prefixMatch =
    /^((?:add|create|new)\s+(?:a\s+|new\s+)?(?:task|note|habit|sticky(?:\s+note)?|flashcards?)\s+|(?:open|go\s+to|play|start|delete|remove)\s+(?:task\s+|sticky\s+)?)/i.exec(
      before,
    );
  if (prefixMatch) {
    const cleanedSlot = after.replace(/^(?:make\s+it|change\s+(?:it\s+)?to)\s+/i, '').trim();
    return `${prefixMatch[1]}${cleanedSlot}`;
  }

  return after;
}

const CANONICAL_LEADING_VERBS = [
  'open',
  'start',
  'play',
  'pause',
  'stop',
  'create',
  'add',
  'delete',
  'remove',
  'complete',
  'resume',
  'rewind',
  'forward',
  'reset',
  'undo',
];

/**
 * Repairs 1-edit Damerau-Levenshtein typos on the leading command verb
 * (e.g. "opne batches" -> "open batches", "strt pomodoro 25" -> "start pomodoro 25").
 */
function repairLeadingVerb(clause: string): string {
  const m = /^([a-z]{3,10})(\s+.*)?$/i.exec(clause);
  if (!m) return clause;
  const first = m[1].toLowerCase();
  const rest = m[2] ?? '';
  if (CANONICAL_LEADING_VERBS.includes(first)) return clause;
  // Do not rewrite valid Hinglish/Kanglish leading verbs
  if (/^(?:kholo|dikhao|jao|tegi|toorisu|chalao|shuru|haaku|roko|band|nillisu|banao|jodo|daal|daalo|khatam|aaytu|mugitu|wapas|focus|timer|pomodoro|light|dark|next|jump|skip|save|mark|note|dump|show|check|speak|switch|change|brain|batch|batchify|tasks|notes|library|planner|habits|music|settings)$/i.test(first)) {
    return clause;
  }
  let bestVerb: string | null = null;
  let bestDist = Infinity;
  for (const verb of CANONICAL_LEADING_VERBS) {
    if (Math.abs(verb.length - first.length) > 1) continue;
    const d = damerauLevenshteinDistance(first, verb);
    if (d === 1 && d < bestDist) {
      bestDist = d;
      bestVerb = verb;
    }
  }
  return bestVerb ? `${bestVerb}${rest}` : clause;
}

/**
 * Reorders Hinglish/Kanglish trailing-verb utterances into canonical verb-first form
 * (e.g. "os notes kholo" -> "open os notes", "timer shuru karo" -> "start timer",
 * "OS lab task add maadu" -> "add task OS lab").
 */
function normalizeTrailingVerbs(clause: string): string {
  const openTail = /^(.+?)\s+(?:kholo|dikhao|open\s+maad(?:u|i)|tegi|toorisu|खोलो|दिखाओ|ತೆಗಿ|ತೋರಿಸು|ಓಪನ್\s*ಮಾಡು)$/i.exec(clause);
  if (openTail) return `open ${openTail[1].trim()}`;

  const playTail = /^(.+?)\s+(?:chalao|shuru\s*karo|play\s+maad(?:u|i)|start\s+maad(?:u|i)|shuru\s+maad(?:u|i)|चलाओ|शुरू\s*करो|ಪ್ಲೇ\s*ಮಾಡು|ಶುರು\s*ಮಾಡು)$/i.exec(clause);
  if (playTail) {
    const body = playTail[1].trim();
    return FOCUS_OR_TIMER_INTENT_RE.test(body) ? `start ${body}` : `play ${body}`;
  }

  const pauseTail = /^(.+?)\s+(?:roko|band\s*karo|nillisu|stop\s+maad(?:u|i)|pause\s+maad(?:u|i)|रोको|बंद\s*करो|ನಿಲ್ಲಿಸು)$/i.exec(clause);
  if (pauseTail) return `pause ${pauseTail[1].trim()}`;

  const addTail = /^(.+?)\s+(?:add\s+maad(?:u|i)|create\s+maad(?:u|i)|banao|jodo|daalo|ಸೇರಿಸು|ಆಡ್\s*ಮಾಡು)$/i.exec(clause);
  if (addTail) {
    const body = addTail[1].trim();
    if (/\btask$/i.test(body)) {
      return `add task ${body.replace(/\s+task$/i, '').trim()}`;
    }
    return `add ${body}`;
  }

  return clause;
}

function localizedReply(
  lang: LumiVoiceLanguageId,
  actions: PlannedLumiAction[],
  fallbackSummary: string,
): { display: string; spoken: string; ttsText: string } {
  const labels = actions.map((a) => a.label || a.actionId);
  const joined = labels.join(' and ');
  switch (lang) {
    case 'hinglish': {
      const display = `Ho gaya bro, ${joined.toLowerCase()} kar diya.`;
      return { display, spoken: display, ttsText: toPhoneticTtsText(display, 'hinglish') };
    }
    case 'kanglish': {
      const display = `Done bro, ${joined.toLowerCase()} maadidini!`;
      return { display, spoken: display, ttsText: toPhoneticTtsText(display, 'kanglish') };
    }
    case 'hi': {
      const display = `हो गया, ${fallbackSummary || joined}।`;
      const spoken = `Ho gaya, ${fallbackSummary || joined}.`;
      return { display, spoken, ttsText: display };
    }
    case 'kn': {
      const display = `ಆಯ್ತು, ${fallbackSummary || joined}.`;
      const spoken = `Aaytu, ${fallbackSummary || joined}.`;
      return { display, spoken, ttsText: display };
    }
    default: {
      const msg = `${fallbackSummary || `Done, ${joined.toLowerCase()}`}.`;
      return { display: msg, spoken: msg, ttsText: msg };
    }
  }
}

type SingleClauseParseOutcome =
  | { kind: 'actions'; actions: PlannedLumiAction[] }
  | { kind: 'disambiguate'; disambiguation: LumiDisambiguationPrompt }
  | null;

function parseSingleClause(clause: string): SingleClauseParseOutcome {
  const rawQ = clause.trim().replace(/[.?!]+$/, '');
  if (!rawQ) return null;
  // Auto-correct common speech/typing verb typos & Hinglish/Kanglish trailing verbs
  const reordered = normalizeTrailingVerbs(rawQ);
  const q = repairLeadingVerb(reordered)
    .replace(/^(?:opn|opne|opem|oepn)\b/i, 'open')
    .replace(/^(?:strt|statr|satrt)\b/i, 'start')
    .replace(/^(?:creat|cretae|craeate|bild|biuld)\b/i, 'create')
    .replace(/^(?:paus|puse|stpo)\b/i, 'pause')
    .replace(/\bcours\b/i, 'course')
    .replace(/\bbtach(es)?\b/i, 'batch$1')
    .replace(/\bbatchfy\b/i, 'batchify')
    .replace(/\blibrry\b/i, 'library')
    .replace(/\bfocuss?\b/i, 'focus');

  // -1. Natural follow-up Undo ("undo that", "undo last action", "wapas karo")
  if (/^(?:undo(?:\s+that|\s+last(?:\s+action)?|\s+it)?|revert(?:\s+that|\s+last)?|wapas\s+karo?)$/i.test(q)) {
    return {
      kind: 'actions',
      actions: [{ actionId: 'lumi.undoLast', params: {}, label: 'Undo last action' }],
    };
  }

  const actions = parseSingleClauseActions(q);
  if (actions) return { kind: 'actions', actions };

  // Check if play/open hit an ambiguous multi-course or multi-note tie
  const playOrOpen = /^(?:play|start|resume|watch|open|go\s+to|show(?:\s+me)?)\s+(.+)$/i.exec(q);
  if (playOrOpen) {
    const isPlay = /^(?:play|start|resume|watch)\b/i.test(q);
    const target = playOrOpen[1].trim();
    const courses = Object.values(useBatchStore.getState().batches);
    const courseMatches = findTopEntityMatches(target, courses, (b) => b.title, {
      threshold: 0.62,
      limit: 3,
      tieMargin: 0.12,
    });
    if (courseMatches.isAmbiguous) {
      return {
        kind: 'disambiguate',
        disambiguation: {
          prompt: `Which course did you mean for "${target}"?`,
          options: courseMatches.matches.map((m) => ({
            label: m.item.title,
            command: `${isPlay ? 'play' : 'open'} ${m.item.title}`,
          })),
        },
      };
    }
    const mats = Object.values(useLibraryStore.getState().materialsById);
    const noteMatches = findTopEntityMatches(
      target.replace(/^note\s+/i, ''),
      mats,
      (m) => m.title,
      { threshold: 0.62, limit: 3, tieMargin: 0.12 },
    );
    if (noteMatches.isAmbiguous) {
      return {
        kind: 'disambiguate',
        disambiguation: {
          prompt: `Which note did you mean for "${target}"?`,
          options: noteMatches.matches.map((m) => ({
            label: m.item.title,
            command: `open ${m.item.title}`,
          })),
        },
      };
    }
  }

  return null;
}

function parseSingleClauseActions(q: string): PlannedLumiAction[] | null {

  // 0. Direct AI Course Creation automation (connects Lumi directly to Unified Create Course Studio)
  const createCourseMatch =
    /^(?:create|build|make|generate|new|start)\s+(?:a\s+|an\s+)?(?:ai\s+)?(?:course|batch|curriculum|roadmap)(?:\s+(?:on|for|about)\s+(.+))?$/i.exec(
      q,
    );
  if (createCourseMatch) {
    const courseTopic = (createCourseMatch[1] ?? '').trim();
    if (typeof window !== 'undefined') {
      if (courseTopic) {
        try {
          window.sessionStorage.setItem('locus_pending_course_topic', courseTopic);
        } catch {
          // ignore storage restrictions
        }
      }
      window.setTimeout(() => {
        window.dispatchEvent(
          new CustomEvent('locus-open-course-studio', { detail: { topic: courseTopic } }),
        );
      }, 220);
    }
    return [
      {
        actionId: 'nav.goto',
        params: { route: '/batches' },
        label: courseTopic
          ? `Open Create Course Studio for "${courseTopic}"`
          : 'Open Create Course Studio',
      },
    ];
  }

  // 1. Focus / Timer intents MUST run BEFORE Batchify / course matching
  //    so "start 2 hours focus timer" never gets treated as a course lookup.
  if (FOCUS_OR_TIMER_INTENT_RE.test(q)) {
    if (PAUSE_VERBS.test(q) || /^(?:pause|stop)\s+(?:the\s+)?(?:focus\s+)?timer$/i.test(q)) {
      return [{ actionId: 'focus.pause', params: {}, label: 'Pause focus timer' }];
    }
    if (/^(?:reset|clear)\s+(?:the\s+)?(?:focus\s+)?timer$/i.test(q)) {
      return [{ actionId: 'focus.reset', params: {}, label: 'Reset focus timer' }];
    }
    const mins = parseDurationMinutes(q);
    if (
      mins !== null &&
      /^(?:start|set|begin|launch|run|make\s+it|change\s+(?:it\s+)?to|focus|pomodoro|timer|\d)/i.test(
        q,
      )
    ) {
      const topicMatch = /\b(?:for|on)\s+(.+)$/i.exec(q);
      const label = topicMatch?.[1]?.trim();
      return [
        {
          actionId: 'focus.start',
          params: { minutes: mins, label },
          label: `Start ${mins}-minute focus timer`,
        },
      ];
    }
    if (/^(?:start|begin|resume)\s+(?:the\s+)?(?:focus\s+|pomodoro\s+)?timer$/i.test(q)) {
      return [{ actionId: 'focus.start', params: { minutes: 25 }, label: 'Start 25-minute focus timer' }];
    }
  }

  // 2. Compound autopilot pipelines (only when course matches or general study session)
  const studySessionMatch =
    /^(?:start|launch|begin)\s+(?:an?\s+)?(.+?)\s+study\s+session(?:\s+with\s+(rain|lofi|cafe|brown|pink|embers))?$/i.exec(
      q,
    ) ||
    /^(.+?)\s+study\s+session\s+(?:shuru\s*karo?|start\s*maad(?:u|i))$/i.exec(q);
  if (studySessionMatch) {
    const topic = studySessionMatch[1].trim();
    const sound = studySessionMatch[2]?.trim();
    const courses = Object.values(useBatchStore.getState().batches);
    const courseHit = findBestEntityMatch(topic, courses, (b) => b.title, 0.72);
    if (!courseHit) return null; // Golden fallback -> let Tier 2 assist intelligently
    const out: PlannedLumiAction[] = [
      {
        actionId: 'batchify.playLesson',
        params: { batchId: courseHit.item.id },
        label: `Open & play ${courseHit.item.title}`,
      },
      {
        actionId: 'focus.start',
        params: { minutes: 50, label: topic },
        label: `Start 50m ${topic} timer`,
      },
    ];
    if (sound) {
      out.push({
        actionId: 'focus.soundscape',
        params: { sound },
        label: `Play ${sound} ambient`,
      });
    }
    return out;
  }

  if (/(?:finished|done\s+with)\s+(?:this\s+)?lecture.*wrap|wrap\s*(?:it\s*)?up(?:\s+lecture)?/i.test(q)) {
    const track = usePlayerStore.getState().activeTrack;
    const topic = track?.title || 'Current Lecture';
    return [
      { actionId: 'batchify.markLessonComplete', params: {}, label: 'Mark lecture complete' },
      {
        actionId: 'library.createNote',
        params: {
          title: `Wrap-up · ${topic}`,
          content: `# ${topic}\n\n- Key takeaways captured after lecture\n`,
        },
        label: 'Save lecture wrap-up note',
      },
      {
        actionId: 'revision.addTopic',
        params: { title: topic },
        label: 'Queue topic for revision',
      },
    ];
  }

  const brainDumpMatch = /^(?:brain\s*dump|dump)\s*[:\-]\s*(.+)$/i.exec(q);
  if (brainDumpMatch) {
    const parts = brainDumpMatch[1]
      .split(/[;,]|\band\b/i)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length > 0) {
      return parts.map((item, idx) =>
        idx % 2 === 0
          ? { actionId: 'tasks.create', params: { title: item }, label: `Add task "${item}"` }
          : { actionId: 'sticky.create', params: { text: item, color: 'yellow' }, label: `Pin sticky "${item}"` },
      );
    }
  }

  // 3. Lumi self-customization voice commands
  const avatarMatch =
    /^(?:switch|change|set)\s+(?:lumi|avatar)\s+(?:to|as)\s+(.+)$/i.exec(q);
  if (avatarMatch) {
    const target = avatarMatch[1].trim();
    if (/chill\s*bro|focused\s*coach|academic\s*mentor/i.test(target)) {
      return [{ actionId: 'lumi.setPersonality', params: { personality: target }, label: `Set personality ${target}` }];
    }
    if (/halo|crown|headphones|visor|sparks|none/i.test(target)) {
      return [{ actionId: 'lumi.setAvatar', params: { accessory: target }, label: `Equip ${target}` }];
    }
    return [{ actionId: 'lumi.setAvatar', params: { archetype: target }, label: `Switch Lumi to ${target}` }];
  }

  const auraMatch = /^(?:change|set|switch)\s+(?:lumi\s+)?aura\s+(?:to\s+)?(.+)$/i.exec(q);
  if (auraMatch) {
    return [{ actionId: 'lumi.setAura', params: { aura: auraMatch[1].trim() }, label: `Set aura ${auraMatch[1].trim()}` }];
  }

  const langMatch = /^(?:speak|switch(?:\s+language)?|set\s+language)(?:\s+in|\s+to)?\s+(english|hinglish|kanglish|hindi|kannada|hi|kn|en)$/i.exec(q);
  if (langMatch) {
    return [{ actionId: 'lumi.setLanguage', params: { language: langMatch[1] }, label: `Switch language to ${langMatch[1]}` }];
  }

  const voiceRateMatch = /^(?:voice|speech)\s+(?:speed|rate)\s+(\d(?:\.\d+)?)\s*x?$/i.exec(q);
  if (voiceRateMatch) {
    return [{ actionId: 'lumi.setVoiceRate', params: { rate: Number(voiceRateMatch[1]) }, label: `Set speed ${voiceRateMatch[1]}x` }];
  }

  // 4. Theme & Cmd+K
  const themeMatch = /^(?:switch\s+to|use|set|enable)?\s*(light|dark|oled\s*dark|true\s*light)\s*(?:mode|theme)$/i.exec(q);
  if (themeMatch) {
    const mode = /light/i.test(themeMatch[1]) ? 'light' : 'extra-dark';
    return [{ actionId: 'settings.setTheme', params: { mode }, label: mode === 'light' ? 'Switch to Light mode' : 'Switch to OLED Dark' }];
  }

  if (/^(?:open\s+)?(?:command\s*palette|cmd\s*k|ctrl\s*k|spotlight)$/i.test(q)) {
    return [{ actionId: 'ui.openCmdK', params: {}, label: 'Open Command Palette' }];
  }

  // 5. Video Player & Code Studio quick controls
  if (/^(?:run(?:\s+my)?\s+code|execute\s+code|code\s+run\s+maad(?:u|i))$/i.test(q)) {
    return [{ actionId: 'code.run', params: {}, label: 'Run code' }];
  }
  const codeLangOpen =
    /^(?:open\s+)?(?:code(?:\s+studio)?|c\+\+|cpp|python|react|vue|svelte|java|go|php|ruby|html|typescript|javascript|sql|markdown)\s*(?:in|with)?\s*(?:code\s+studio)?$/i.exec(q) &&
    /(?:open\s+)?(?:code\s+studio\s+(?:in|with)\s+|open\s+)(c\+\+|cpp|c|python3?|js|javascript|ts|typescript|sql|html|web|react|vue|svelte|java|go|php|ruby|markdown)(?:\s+in\s+code\s+studio)?/i.exec(q);
  if (codeLangOpen) {
    return [{ actionId: 'code.openLanguage', params: { language: codeLangOpen[1] }, label: `Open Code Studio (${codeLangOpen[1]})` }];
  }
  if (/^(?:open\s+)?code[\s-]*along$/i.test(q)) {
    return [{ actionId: 'player.toggleCodeAlong', params: { open: true }, label: 'Open Code-Along' }];
  }

  const bookmarkMatch = /^(?:bookmark(?:\s+timestamp)?|mark\s+timestamp|save\s+bookmark)\s*(.*)$/i.exec(q);
  if (bookmarkMatch) {
    return [{ actionId: 'player.bookmark', params: { note: bookmarkMatch[1].trim() }, label: 'Bookmark timestamp' }];
  }

  const seekMatch = /^(rewind|forward|skip\s+back|skip\s+ahead)\s+(\d+)\s*(?:s|sec|seconds?)?$/i.exec(q);
  if (seekMatch) {
    const secs = Number(seekMatch[2]);
    const deltaSec = /rewind|back/i.test(seekMatch[1]) ? -secs : secs;
    return [{ actionId: 'player.seek', params: { deltaSec }, label: `${deltaSec < 0 ? 'Rewind' : 'Forward'} ${secs}s` }];
  }

  const jumpMatch = /^jump\s+to\s+(\d+):([0-5]\d)$/i.exec(q);
  if (jumpMatch) {
    const seconds = Number(jumpMatch[1]) * 60 + Number(jumpMatch[2]);
    return [{ actionId: 'player.seek', params: { seconds }, label: `Jump to ${jumpMatch[1]}:${jumpMatch[2]}` }];
  }

  const speedMatch = /^(?:set\s+)?(?:playback\s+)?speed\s+(?:to\s+)?(\d+(?:\.\d+)?)\s*x?$/i.exec(q);
  if (speedMatch) {
    return [{ actionId: 'player.setSpeed', params: { rate: Number(speedMatch[1]) }, label: `Set speed ${speedMatch[1]}x` }];
  }

  if (/^(?:next\s+lesson|next\s+lecture|next\s+video)$/i.test(q)) {
    return [{ actionId: 'player.nextLesson', params: {}, label: 'Next lesson' }];
  }

  // 6. Zen mode & ambient soundscape
  if (/^(?:toggle|enter|exit)\s+zen\s*(?:mode)?$/i.test(q)) {
    return [{ actionId: 'focus.toggleZen', params: {}, label: 'Toggle Zen mode' }];
  }

  const soundMatch = /^(?:play|start|turn\s+on|stop|silence|mute)\s+(rain|monsoon|lofi|cafe|brown\s*noise|pink\s*noise|embers|breeze|ambient(?:\s+soundscape)?|soundscape)$/i.exec(q);
  if (soundMatch) {
    const stop = /^(?:stop|silence|mute)/i.test(q);
    return [{ actionId: 'focus.soundscape', params: { sound: soundMatch[1], stop }, label: stop ? 'Stop ambient sound' : `Play ${soundMatch[1]}` }];
  }

  // 7. Reschedule overdue / Auto-schedule / Feynman / Streaks
  if (/reschedule\s+(?:all\s+)?overdue/i.test(q)) {
    return [{ actionId: 'tasks.rescheduleOverdue', params: { dueAt: 'tomorrow' }, label: 'Reschedule overdue tasks' }];
  }
  if (/auto[\s-]*schedule/i.test(q)) {
    return [{ actionId: 'planner.autoSchedule', params: {}, label: 'Auto-schedule tasks' }];
  }
  if (/show\s+streaks?|check\s+(?:my\s+)?streaks?|habit\s+streaks?/i.test(q)) {
    return [{ actionId: 'habits.getStreak', params: {}, label: 'Check habit streaks' }];
  }
  const feynmanMatch = /^(?:start\s+)?feynman(?:\s+mode|\s+recall)?(?:\s+(?:on|for)\s+(.+))?$/i.exec(q);
  if (feynmanMatch) {
    return [{ actionId: 'revision.startFeynman', params: { topic: feynmanMatch[1]?.trim() }, label: 'Start Feynman recall' }];
  }

  // 8. Destructive delete / archive patterns (paused by Confirm gate)
  const deleteTaskMatch = /^(?:delete|remove)\s+task\s+(.+)$/i.exec(q);
  if (deleteTaskMatch) {
    return [{ actionId: 'tasks.delete', params: { query: deleteTaskMatch[1].trim() }, label: `Delete task "${deleteTaskMatch[1].trim()}"` }];
  }
  const deleteStickyMatch = /^(?:delete|archive|remove)\s+sticky\s+(.+)$/i.exec(q);
  if (deleteStickyMatch) {
    return [{ actionId: 'sticky.archive', params: { query: deleteStickyMatch[1].trim() }, label: `Archive sticky "${deleteStickyMatch[1].trim()}"` }];
  }

  // 9. Mind map actions
  const mindmapAddMatch = /^add\s+(?:mind\s*map\s+)?node\s+(.+?)(?:\s+under\s+(.+))?$/i.exec(q);
  if (mindmapAddMatch) {
    return [{ actionId: 'mindmap.addNode', params: { label: mindmapAddMatch[1].trim(), parentQuery: mindmapAddMatch[2]?.trim() }, label: `Add node "${mindmapAddMatch[1].trim()}"` }];
  }
  if (/^(?:fit\s+mind\s*map|fit\s+view)$/i.test(q)) {
    return [{ actionId: 'mindmap.fitView', params: {}, label: 'Fit mind map view' }];
  }

  // 10. Pause / Stop
  if (PAUSE_VERBS.test(q)) {
    if (/timer|focus|pomodoro/i.test(q)) {
      return [{ actionId: 'focus.pause', params: {}, label: 'Pause focus timer' }];
    }
    if (/music|sound|soundscape/i.test(q)) {
      return [{ actionId: 'focus.soundscape', params: { stop: true }, label: 'Silence ambient sound' }];
    }
    return [{ actionId: 'player.pause', params: {}, label: 'Pause playback' }];
  }

  // 11. Complete / Check off
  const completeMatch = COMPLETE_VERBS.exec(q);
  if (completeMatch) {
    const rest = completeMatch[1].trim();
    if (!rest || /^(?:this\s+)?(?:lecture|lesson|video)$/i.test(rest)) {
      return [{ actionId: 'batchify.markLessonComplete', params: {}, label: 'Mark lesson complete' }];
    }
    if (/^(?:today'?s?\s+)?habits?$/i.test(rest)) {
      return [{ actionId: 'habits.toggleToday', params: {}, label: 'Check off today’s habit' }];
    }
    const habits = useHabitStore.getState().habits.filter((h) => !h.archived);
    const habitHit = findBestEntityMatch(rest.replace(/^habit\s+/i, ''), habits, (h) => h.title, 0.72);
    if (habitHit) {
      return [{ actionId: 'habits.toggleToday', params: { id: habitHit.item.id }, label: `Check off "${habitHit.item.title}"` }];
    }
    return [{ actionId: 'tasks.complete', params: { query: rest.replace(/^task\s+/i, '') }, label: `Complete "${rest}"` }];
  }

  // 12. Add / Create (Tasks, Stickies, Habits, Notes, Planner Blocks)
  const addMatch = ADD_VERBS.exec(q);
  if (addMatch) {
    const payload = addMatch[1].trim();
    if (/^(?:a\s+|new\s+)?sticky(?:\s+note)?\b/i.test(payload)) {
      const colorM = /\b(yellow|blue|pink|green|purple|orange)\b/i.exec(payload);
      const text = payload
        .replace(/^(?:a\s+|new\s+)?(?:yellow|blue|pink|green|purple|orange)?\s*sticky(?:\s+note)?(?:\s*[:\-]|\s+saying|\s+about)?\s*/i, '')
        .trim();
      if (text) {
        return [{ actionId: 'sticky.create', params: { text, color: colorM?.[1] ?? 'yellow' }, label: `Pin sticky "${text}"` }];
      }
    }
    if (/^(?:a\s+|new\s+)?habit\b/i.test(payload)) {
      const title = payload.replace(/^(?:a\s+|new\s+)?habit(?:\s+called|\s+to|\s*[:\-])?\s*/i, '').trim();
      if (title) {
        return [{ actionId: 'habits.create', params: { title }, label: `Add habit "${title}"` }];
      }
    }
    if (/^(?:a\s+|new\s+)?note\b/i.test(payload)) {
      const title = payload.replace(/^(?:a\s+|new\s+)?note(?:\s+called|\s+on|\s+about|\s*[:\-])?\s*/i, '').trim();
      if (title) {
        return [{ actionId: 'library.createNote', params: { title }, label: `Create note "${title}"` }];
      }
    }
    if (/^(?:a\s+|new\s+)?(?:study\s+)?block\b|^(?:schedule|calendar)\b/i.test(payload)) {
      const title = payload.replace(/^(?:a\s+|new\s+)?(?:study\s+)?block(?:\s+for|\s*[:\-])?\s*/i, '').trim();
      if (title) {
        return [{ actionId: 'planner.createBlock', params: { title }, label: `Schedule "${title}"` }];
      }
    }
    if (/^(?:a\s+|new\s+)?flashcards?\b/i.test(payload)) {
      const topic = payload
        .replace(/^(?:a\s+|new\s+)?flashcards?(?:\s+(?:for|on|about|called|named))?\s*[:\-]?\s*/i, '')
        .trim();
      if (topic) {
        return [{ actionId: 'flashcards.create', params: { deckTitle: topic, rawMarkdown: topic }, label: `Create flashcards "${topic}"` }];
      }
    }
    if (/^(?:a\s+|new\s+)?task\b/i.test(payload) || /^(?:add|create)\b/i.test(q)) {
      const rawTitle = payload.replace(/^(?:a\s+|new\s+)?task(?:\s+called|\s+to|\s*[:\-])?\s*/i, '').trim();
      const { cleanText, dueAt } = extractDuePhrase(rawTitle);
      if (cleanText) {
        return [{ actionId: 'tasks.create', params: { title: cleanText, dueAt }, label: `Add task "${cleanText}"` }];
      }
    }
  }

  // 13. Play / Start course or lesson — STRICTLY require high-confidence match (>= 0.72)!
  //     Otherwise return null (Golden Fallback -> Tier 2 Semantic AI).
  const playMatch = PLAY_VERBS.exec(q);
  if (playMatch) {
    const rest = playMatch[1].trim();
    if (!rest || /^(?:video|lecture|lesson)$/i.test(rest)) {
      const track = usePlayerStore.getState().activeTrack;
      if (track) {
        return [{ actionId: 'player.play', params: {}, label: 'Resume playback' }];
      }
      const courses = Object.values(useBatchStore.getState().batches);
      if (courses.length > 0) {
        return [{ actionId: 'batchify.playLesson', params: {}, label: 'Play next lecture' }];
      }
      return null;
    }
    if (/^(?:next\s+(?:lecture|lesson|video))$/i.test(rest)) {
      const courses = Object.values(useBatchStore.getState().batches);
      if (courses.length > 0) {
        return [{ actionId: 'batchify.playLesson', params: {}, label: 'Play next lecture' }];
      }
      return null;
    }
    const lessonNumM = /^(.+?)\s+(?:lesson|lecture|part|video)\s+(\d+)$/i.exec(rest);
    const courseQuery = lessonNumM ? lessonNumM[1].trim() : rest;
    const lessonNumber = lessonNumM ? Number(lessonNumM[2]) : undefined;
    const courses = Object.values(useBatchStore.getState().batches);
    const top = findTopEntityMatches(courseQuery, courses, (b) => b.title, {
      threshold: 0.72,
      limit: 3,
      tieMargin: 0.12,
    });
    if (top.isAmbiguous) return null;
    const hit = top.matches[0];
    if (hit) {
      return [
        {
          actionId: 'batchify.playLesson',
          params: { batchId: hit.item.id, lessonNumber },
          label: `Play ${hit.item.title}${lessonNumber ? ` (Lesson ${lessonNumber})` : ''}`,
        },
      ];
    }
    return null;
  }

  // 14. Open / Navigate (routes, high-confidence courses, or notes)
  const openMatch = OPEN_VERBS.exec(q);
  if (openMatch) {
    const target = openMatch[1].trim();
    const route = matchRouteTarget(target);
    if (route) {
      return [{ actionId: 'nav.go', params: { path: route }, label: `Open ${target}` }];
    }
    const lessonNumM = /^(.+?)\s+(?:lesson|lecture|part|video)\s+(\d+)$/i.exec(target);
    const courseQuery = lessonNumM ? lessonNumM[1].trim() : target;
    const courses = Object.values(useBatchStore.getState().batches);
    const courseTop = findTopEntityMatches(courseQuery, courses, (b) => b.title, {
      threshold: 0.72,
      limit: 3,
      tieMargin: 0.12,
    });
    if (courseTop.isAmbiguous) return null;
    const courseHit = courseTop.matches[0];
    if (courseHit) {
      if (lessonNumM) {
        return [
          {
            actionId: 'batchify.playLesson',
            params: { batchId: courseHit.item.id, lessonNumber: Number(lessonNumM[2]) },
            label: `Open ${courseHit.item.title} (Lesson ${lessonNumM[2]})`,
          },
        ];
      }
      return [
        {
          actionId: 'batchify.openCourse',
          params: { batchId: courseHit.item.id },
          label: `Open ${courseHit.item.title}`,
        },
      ];
    }
    const mats = Object.values(useLibraryStore.getState().materialsById);
    const noteTop = findTopEntityMatches(
      target.replace(/^note\s+/i, ''),
      mats,
      (m) => m.title,
      { threshold: 0.72, limit: 3, tieMargin: 0.12 },
    );
    if (noteTop.isAmbiguous) return null;
    const matHit = noteTop.matches[0];
    if (matHit) {
      return [{ actionId: 'library.openNote', params: { materialId: matHit.item.id }, label: `Open "${matHit.item.title}"` }];
    }
    return null;
  }

  // 15. Bare route name or high-confidence course name following a chained command
  const bareRoute = matchRouteTarget(q);
  if (bareRoute) {
    return [{ actionId: 'nav.go', params: { path: bareRoute }, label: `Open ${q}` }];
  }
  const courses = Object.values(useBatchStore.getState().batches);
  const bareCourse = findBestEntityMatch(q, courses, (b) => b.title, 0.72);
  if (bareCourse) {
    return [{ actionId: 'batchify.playLesson', params: { batchId: bareCourse.item.id }, label: `Play ${bareCourse.item.title}` }];
  }

  return null;
}

/**
 * Tier 1 Local TypeScript Intent Engine (< 5 ms, 100% offline).
 * Golden rule: if any clause cannot match with high confidence, defer cleanly to Tier 2.
 */
export function parseTier1Command(
  rawInput: string,
  voiceLanguage: LumiVoiceLanguageId = 'en',
): Tier1ParseResult {
  if (!rawInput.trim() || detectsSevereDistress(rawInput)) {
    return { matched: false, needsReasoning: true, actions: [], displayReply: '', spokenReply: '', ttsText: '' };
  }

  const normalized = applySelfCorrection(normalizeTranscript(rawInput));
  if (normalized.length < 2) {
    return { matched: false, needsReasoning: false, actions: [], displayReply: '', spokenReply: '', ttsText: '' };
  }
  const clauses = splitChainedCommands(normalized);
  if (!clauses.length) {
    return { matched: false, needsReasoning: true, actions: [], displayReply: '', spokenReply: '', ttsText: '' };
  }

  const allActions: PlannedLumiAction[] = [];
  for (const clause of clauses) {
    const parsed = parseSingleClause(clause);
    if (!parsed) {
      return { matched: false, needsReasoning: true, actions: [], displayReply: '', spokenReply: '', ttsText: '' };
    }
    if (parsed.kind === 'disambiguate') {
      return {
        matched: true,
        needsReasoning: false,
        actions: [],
        displayReply: parsed.disambiguation.prompt,
        spokenReply: parsed.disambiguation.prompt,
        ttsText: parsed.disambiguation.prompt,
        disambiguation: parsed.disambiguation,
      };
    }
    allActions.push(...parsed.actions);
  }

  const summary = allActions.map((a) => a.label || a.actionId).join(', ');
  const { display, spoken, ttsText } = localizedReply(voiceLanguage, allActions, summary);

  return {
    matched: true,
    needsReasoning: false,
    actions: allActions,
    displayReply: display,
    spokenReply: spoken,
    ttsText,
  };
}
