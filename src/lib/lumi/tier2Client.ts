import { streamAiDetailed, type AiMessage } from '@/lib/ai/client';
import { detectsSevereDistress, TELE_MANAS_SUPPORT_NOTE } from '@/lib/ai/prompts';
import { listAvailableActionIds, type PlannedLumiAction } from '@/lib/lumi/actionRegistry';
import { currentCode, snapshot } from '@/lib/lumi/contextSnapshot';
import { toPhoneticTtsText } from '@/lib/lumi/phoneticTts';
import { sanitizeForSpeech } from '@/lib/lumi/voiceEngine';
import { toLocalIsoDate } from '@/lib/habitUtils';
import {
  getPersonalityMeta,
  getVoiceLanguageMeta,
  useLumiPreferencesStore,
  type LumiVoiceLanguageId,
} from '@/stores/lumiPreferencesStore';
import { useCountdownStore } from '@/stores/useCountdownStore';
import { useHabitStore } from '@/stores/useHabitStore';
import { useScheduleStore } from '@/stores/useScheduleStore';

export interface Tier2Response {
  reply: string;
  ttsText: string;
  spokenFallback?: string;
  actions: PlannedLumiAction[];
  modelUsed?: string;
}

function extractBalancedJson(raw: string): Record<string, unknown> | null {
  const clean = raw
    .replace(/```(?:json)?/gi, '')
    .replace(/```/g, '')
    .trim();
  const start = clean.indexOf('{');
  if (start < 0) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < clean.length; i += 1) {
    const ch = clean[i];
    if (escaped) {
      escaped = false;
      continue;
    }
    if (ch === '\\') {
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (!inString) {
      if (ch === '{') depth += 1;
      else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          const candidate = clean.slice(start, i + 1);
          try {
            const parsed = JSON.parse(candidate);
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
              return parsed as Record<string, unknown>;
            }
          } catch {
            return null;
          }
          break;
        }
      }
    }
  }
  return null;
}

/**
 * Parses loose JS/JSON object literals like `{title: "Watch a movie", date: "2026-12-27"}`
 * that LLMs occasionally emit inside function-call syntax `planner.createBlock({...})`.
 */
function parseLooseObjectLiteral(rawObj: string): Record<string, unknown> {
  const trimmed = rawObj.trim();
  if (!trimmed || trimmed === '{}') return {};
  try {
    const direct = JSON.parse(trimmed);
    if (direct && typeof direct === 'object' && !Array.isArray(direct)) {
      return direct as Record<string, unknown>;
    }
  } catch {
    // Quote unquoted keys & convert single-quoted strings
  }
  try {
    const normalized = trimmed
      .replace(/([{,]\s*)([a-zA-Z_][a-zA-Z0-9_]*)\s*:/g, '$1"$2":')
      .replace(/'([^'\\]*(?:\\.[^'\\]*)*)'/g, '"$1"')
      .replace(/,\s*}/g, '}');
    const parsed = JSON.parse(normalized);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // ignore malformed object literal
  }
  return {};
}

/**
 * Fallback extractor for LLMs that emit raw function-call syntax such as:
 * `planner.createBlock({title: "Watch a movie", date: "2026-12-27", startTime: "19:00", endTime: "21:00"})`
 * Extracts valid LOCUS actions AND returns the remaining natural prose with code stripped.
 */
function extractFunctionCallActions(raw: string): {
  actions: PlannedLumiAction[];
  cleanedText: string;
} {
  const validIds = new Set(listAvailableActionIds());
  const actions: PlannedLumiAction[] = [];
  const callRe = /\b([a-z]+\.[a-zA-Z]+)\s*\(\s*(\{[\s\S]*?\})?\s*\)/g;
  let cleanedText = raw;
  let match: RegExpExecArray | null;
  while ((match = callRe.exec(raw)) !== null) {
    const actionId = match[1]?.trim() ?? '';
    if (!validIds.has(actionId)) continue;
    const params = match[2] ? parseLooseObjectLiteral(match[2]) : {};
    actions.push({ actionId, params });
    cleanedText = cleanedText.replace(match[0], '');
  }
  cleanedText = cleanedText
    .replace(/```[\s\S]*?```/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return { actions, cleanedText };
}

/**
 * Resilient Lumi Tier 2 response parser:
 * 1. Attempts balanced-brace JSON extraction (handling fences / prose).
 * 2. Falls back to extracting raw function-call syntax `action.id({...})` so Lumi executes it
 *    instead of speaking raw code aloud.
 * 3. If no actions exist, silently returns `{ reply: cleanText, ttsText: cleanText, actions: [] }`
 *    and NEVER throws "Missing JSON object or array".
 */
export function parseLumiResponse(
  raw: string,
  lang: LumiVoiceLanguageId = 'en',
  voiceMode = false,
): Omit<Tier2Response, 'modelUsed'> {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { reply: '', ttsText: '', actions: [] };
  }

  const parsed = extractBalancedJson(trimmed);
  if (parsed && (typeof parsed.reply === 'string' || Array.isArray(parsed.actions))) {
    const actions: PlannedLumiAction[] = Array.isArray(parsed.actions)
      ? parsed.actions
          .filter((a): a is { actionId: string; params?: Record<string, unknown> } =>
            Boolean(
              a &&
              typeof a === 'object' &&
              typeof (a as { actionId?: unknown }).actionId === 'string',
            ),
          )
          .map((a) => ({
            actionId: a.actionId.trim(),
            params: a.params && typeof a.params === 'object' ? a.params : {},
          }))
      : [];

    const rawReply = typeof parsed.reply === 'string' ? parsed.reply.trim() : '';
    const reply = voiceMode ? sanitizeForSpeech(rawReply) : rawReply;
    const rawTts = typeof parsed.ttsText === 'string' ? sanitizeForSpeech(parsed.ttsText) : '';
    const ttsText = rawTts || toPhoneticTtsText(sanitizeForSpeech(reply), lang);
    const spokenFallback =
      typeof parsed.spokenFallback === 'string'
        ? sanitizeForSpeech(parsed.spokenFallback)
        : undefined;

    return {
      reply,
      ttsText,
      spokenFallback,
      actions,
    };
  }

  // Fallback: detect and execute raw function-call syntax (e.g. planner.createBlock({...}))
  const fnExtracted = extractFunctionCallActions(trimmed);
  if (fnExtracted.actions.length > 0) {
    const fallbackReply =
      fnExtracted.cleanedText || 'Done — I have executed that for you.';
    const reply = voiceMode ? sanitizeForSpeech(fallbackReply) : fallbackReply;
    return {
      reply,
      ttsText: toPhoneticTtsText(sanitizeForSpeech(reply), lang),
      actions: fnExtracted.actions,
    };
  }

  // Graceful non-JSON fallback: return natural text cleanly with zero errors
  const cleanText = voiceMode ? sanitizeForSpeech(trimmed) : trimmed;
  return {
    reply: cleanText,
    ttsText: toPhoneticTtsText(sanitizeForSpeech(cleanText), lang),
    actions: [],
  };
}

function buildCompactContext(owner: string) {
  const full = snapshot(owner);
  const today = toLocalIsoDate();
  const habitState = useHabitStore.getState();
  const habits = habitState.habits
    .filter((h) => !h.archived)
    .slice(0, 10)
    .map((h) => ({
      id: h.id,
      title: h.title,
      targetPerWeek: h.target_per_week,
      reminderTime: h.reminder_time ?? null,
      doneToday: (habitState.logsByHabitId[h.id] ?? []).includes(today),
    }));

  const scheduleBlocks = useScheduleStore
    .getState()
    .blocks.filter((b) => b.recurrence === 'recurring' || b.date >= today)
    .slice(0, 10)
    .map((b) => ({
      id: b.id,
      title: b.title,
      date: b.date,
      startTime: b.startTime,
      endTime: b.endTime,
      subjectTag: b.subjectTag,
    }));

  const upcomingExams = useCountdownStore
    .getState()
    .items.filter((e) => e.target_date >= today)
    .slice(0, 5)
    .map((e) => ({ title: e.title, targetDate: e.target_date }));

  const now = new Date();
  const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  return {
    todayDate: today,
    currentTime,
    route: full.currentRoute,
    activeCodeFile: full.activeCodeFile,
    code: full.currentRoute.includes('code')
      ? currentCode(owner)?.content.slice(0, 2500)
      : undefined,
    workspace: full.workspace,
    activeCourse: full.activeCourse,
    lessonTitle: full.lesson ?? null,
    videoTimestampSec: full.videoTimestampSec,
    focusTimer: full.pomodoro,
    pendingTasks: full.dueTasks
      .slice(0, 8)
      .map((t) => ({ id: t.id, title: t.title, due: t.due_at })),
    courses: full.courses.slice(0, 10).map((c) => ({ id: c.id, title: c.title })),
    habitsToday: habits,
    plannerBlocks: scheduleBlocks,
    upcomingExams,
    theme: full.theme,
    actionIds: listAvailableActionIds(),
  };
}

function buildTier2SystemPrompt(
  lang: LumiVoiceLanguageId,
  voiceMode: boolean,
  compactCtx: ReturnType<typeof buildCompactContext> | null,
): string {
  const prefs = useLumiPreferencesStore.getState();
  const personality = getPersonalityMeta(prefs.personality);
  const langMeta = getVoiceLanguageMeta(lang);

  const langRule =
    lang === 'hinglish'
      ? 'Write "reply" in natural Romanized Hinglish (e.g., "Ho gaya bro, 2 hour focus timer start kar diya!"). Also write "ttsText" in phonetic Devanagari (e.g., "हो गया ब्रो, 2 आवर फोकस टाइमर स्टार्ट कर दिया!") so Indian TTS pronounces it naturally.'
      : lang === 'kanglish'
        ? 'Write "reply" in natural Romanized Kanglish (e.g., "Done bro, Digital Logic open maadidini!"). Also write "ttsText" in phonetic Kannada script (e.g., "ಡನ್ ಬ್ರೋ, ಡಿಜಿಟಲ್ ಲಾಜಿಕ್ ಓಪನ್ ಮಾಡಿದ್ದೀನಿ!") so Kannada TTS pronounces it naturally.'
        : lang === 'hi'
          ? 'Write both "reply" and "ttsText" in natural Hindi (Devanagari script), plus "spokenFallback" in Romanized Hinglish.'
          : lang === 'kn'
            ? 'Write both "reply" and "ttsText" in natural Kannada (ಕನ್ನಡ script), plus "spokenFallback" in Romanized Kanglish.'
            : 'Respond in natural, concise English.';

  return [
    `You are ${prefs.displayName}, LOCUS's hybrid human-parity co-pilot.`,
    personality.promptTone,
    'Reason at full depth and never sacrifice factual accuracy for language.',
    langRule,
    'Use the rolling conversation history to resolve follow-ups like "make it 90 minutes instead", "add a note for this lecture", or "why?".',
    'NEVER fabricate execution, promise "let me create it", or claim an action succeeded unless you emit it inside the JSON "actions" array in THIS SAME response so LOCUS actually executes and verifies it.',
    'NEVER output raw function-call syntax like planner.createBlock({...}) in prose, and NEVER include the word "EXECUTED" or robotic status prefixes.',
    'When performing ANY app action (creating/editing/deleting tasks, planner blocks, habits, notes, stickies, flashcards, or controlling timer/player/settings), ALWAYS return strictly valid JSON: {"reply":"1-2 concise natural sentences","ttsText":"phonetic script for speech","spokenFallback":"optional Romanized fallback","actions":[{"actionId":"...","params":{}}]}. Always use todayDate from Live Screen Context for "today" (never guess old years). For edits/deletes, match exact existing items from Live Screen Context (habitsToday, plannerBlocks, pendingTasks).',
    'Because LOCUS asks the user to confirm before creating, editing, or deleting items, phrase your "reply" for create/edit/delete actions as a clear short confirmation request rather than claiming it is already saved.',
    voiceMode
      ? 'Voice mode is active: keep "reply" to 1-2 short natural spoken sentences with ZERO Markdown or code.'
      : 'For pure study Q&A with no actions, you may answer directly in clean concise Markdown.',
    'Available actionIds & key params: nav.go({path}), inspect.workspace({}), batchify.openCourse({courseQuery}), batchify.playLesson({courseQuery,lessonNumber}), batchify.markLessonComplete({}), tasks.create({title,priority,dueAt}), tasks.edit({id,query,title,priority,dueAt}), tasks.complete({query}), tasks.delete({id,query}), tasks.rescheduleOverdue({dueAt}), planner.createBlock({title,date,startTime,endTime,durationMins,subjectTag}), planner.editBlock({id,query,title,date,startTime,endTime,durationMins,subjectTag}), planner.deleteBlock({id,query}), planner.autoSchedule({}), habits.create({title,targetPerWeek,category,reminderTime}), habits.edit({id,query,title,targetPerWeek,reminderTime,category}), habits.delete({id,query}), habits.toggleToday({query}), habits.logProgress({query,value}), focus.start({minutes,label}), focus.pause({}), focus.reset({}), focus.soundscape({sound,stop}), sticky.create({text,color}), sticky.edit({id,query,text,color}), sticky.archive({id,query}), library.createNote({title,content}), library.renameNote({id,query,title}), library.appendBullets({query,bullets}), flashcards.create({deckTitle,cards:[{front,back}]}), revision.addTopic({title}), revision.startFeynman({topic}), code.openLanguage({language}), mindmap.addNode({label,parentQuery}), settings.setTheme({mode}).',
    `Live Screen Context:\n${JSON.stringify(compactCtx)}`,
    `Language target: ${langMeta.label} (${langMeta.scriptLabel})`,
  ].join('\n');
}

export async function runTier2Assistant(params: {
  owner: string;
  history: AiMessage[];
  voiceLanguage: LumiVoiceLanguageId;
  voiceMode: boolean;
  companion?: string;
  signal?: AbortSignal;
  onToken?: (visibleText: string) => void;
}): Promise<Tier2Response> {
  const latestUser = [...params.history].reverse().find((m) => m.role === 'user');
  const latestText = typeof latestUser?.content === 'string' ? latestUser.content : '';
  if (detectsSevereDistress(latestText)) {
    params.onToken?.(TELE_MANAS_SUPPORT_NOTE);
    return {
      reply: TELE_MANAS_SUPPORT_NOTE,
      ttsText: sanitizeForSpeech(TELE_MANAS_SUPPORT_NOTE),
      actions: [],
      modelUsed: 'safety-guardrail',
    };
  }

  const compactCtx = params.companion === 'Support' ? null : buildCompactContext(params.owner);
  const system =
    buildTier2SystemPrompt(params.voiceLanguage, params.voiceMode, compactCtx) +
    (params.companion === 'Support'
      ? ' Listen first. Validate college stress, exam anxiety, burnout and difficult CIE days gently. Avoid therapy jargon. Never execute actions. Offer Lighten My Load only if useful.'
      : params.companion === 'Motivate'
        ? ' Give a brief energetic boost in the selected language based on actual wins. No actions.'
        : params.companion === 'Wellbeing'
          ? ' Encourage breaks gently. No actions.'
          : '');

  let streamedRaw = '';
  const result = await streamAiDetailed(
    [{ role: 'system', content: system }, ...params.history.slice(-10)],
    {
      mode: 'fast',
      voice: true,
      voiceLang: params.voiceLanguage,
      temperature: 0.45,
      maxTokens: 900,
      signal: params.signal,
      onToken(tok) {
        streamedRaw += tok;
        const trimmedStart = streamedRaw.trimStart();
        const looksStructured =
          trimmedStart.startsWith('{') ||
          trimmedStart.startsWith('```') ||
          /^[a-z]+\.[a-zA-Z]+\s*\(/.test(trimmedStart);
        if (!looksStructured) {
          params.onToken?.(params.voiceMode ? sanitizeForSpeech(streamedRaw) : streamedRaw);
        } else {
          const match = /"reply"\s*:\s*"((?:[^"\\]|\\.)*)/.exec(streamedRaw);
          if (match)
            try {
              params.onToken?.(JSON.parse('"' + match[1] + '"'));
            } catch {
              /* incomplete escape */
            }
        }
      },
    },
  );

  const parsed = parseLumiResponse(result.content, params.voiceLanguage, params.voiceMode);
  return {
    ...parsed,
    modelUsed: result.modelUsed,
  };
}
