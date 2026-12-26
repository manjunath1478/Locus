import type { PriorityLevel } from '@/types/database';

export interface UltraProMaxPracticeQuestion {
  question: string;
  answer: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
}

export interface UltraProMaxLesson {
  title: string;
  youtubeUrl?: string;
  keyConcepts: string[];
  mustKnowFormulas: string[];
  commonExamTraps: string[];
  quickFeynmanPrompt?: string;
  practiceQuestions: UltraProMaxPracticeQuestion[];
  durationMinutes?: number;
}

export interface UltraProMaxModule {
  moduleTitle: string;
  moduleGoal: string;
  prerequisites: string[];
  estimatedMinutes: number;
  examPriority: 'High' | 'Medium' | 'Low';
  lessons: UltraProMaxLesson[];
}

export interface UltraProMaxFlashcard {
  front: string;
  back: string;
  deck?: string;
  tag?: string;
}

export interface UltraProMaxRevisionMilestone {
  dayOffset: number;
  topic: string;
  focusNotes?: string;
  priority?: PriorityLevel;
}

export interface UltraProMaxCoursePackage {
  title: string;
  subject: string;
  difficulty: string;
  targetAudience: string;
  estimatedTotalHours: number;
  recommendedDailyMinutes: number;
  examWeightageSummary: string;
  modules: UltraProMaxModule[];
  starterFlashcards: UltraProMaxFlashcard[];
  revisionMilestones: UltraProMaxRevisionMilestone[];
  warnings: string[];
}

export const ULTRA_PRO_MAX_IMPORT_PROMPT = `You are designing a flagship university / competitive-exam master course for LOCUS.

Return STRICT, VALID JSON ONLY — no Markdown preamble, no trailing commas, and NO code fences unless strictly containing valid JSON.

Output schema (follow every field name cleanly):
{
  "title": "Concise Course Title (e.g. Digital Logic & Computer Organization Mastery)",
  "subject": "Subject Domain (e.g. Computer Engineering)",
  "difficulty": "Beginner | Intermediate | Advanced | Exam Intensive",
  "targetAudience": "Who this course is calibrated for (e.g. Semester 3 CS / GATE Aspirants)",
  "estimatedTotalHours": 18,
  "recommendedDailyMinutes": 45,
  "examWeightageSummary": "High-yield topics that account for the majority of exam marks.",
  "modules": [
    {
      "moduleTitle": "Unit 1 — Combinational Logic & Minimization",
      "moduleGoal": "Master Boolean simplification, K-Maps, and glitch-free gate design.",
      "prerequisites": ["Binary Number Systems"],
      "estimatedMinutes": 240,
      "examPriority": "High",
      "lessons": [
        {
          "title": "Karnaugh Maps & Don't-Care Conditions",
          "youtubeUrl": "",
          "durationMinutes": 35,
          "keyConcepts": [
            "Gray-code adjacency prevents multi-variable flips",
            "Prime implicants vs Essential prime implicants"
          ],
          "mustKnowFormulas": [
            "$F(A,B,C) = \\\\sum m(1,3,5,7) + d(0,2)$",
            "$A + \\\\overline{A}B = A + B$"
          ],
          "commonExamTraps": [
            "Forgetting wrap-around adjacency between leftmost & rightmost K-map columns",
            "Including redundant prime implicants when essential implicants already cover minterms"
          ],
          "quickFeynmanPrompt": "Explain in 2 plain sentences why Karnaugh Map cells use Gray code (00, 01, 11, 10) instead of binary order.",
          "practiceQuestions": [
            {
              "question": "How many cells must a 4-variable K-map group have to eliminate 2 variables?",
              "answer": "A group of $2^2 = 4$ adjacent cells eliminates 2 variables.",
              "difficulty": "Easy"
            }
          ]
        }
      ]
    }
  ],
  "starterFlashcards": [
    {
      "deck": "Digital Logic",
      "front": "What distinguishes an Essential Prime Implicant from a regular Prime Implicant?",
      "back": "An essential prime implicant covers at least one minterm that no other prime implicant covers.",
      "tag": "K-Map"
    }
  ],
  "revisionMilestones": [
    {
      "dayOffset": 1,
      "topic": "Review K-Map wrap-around & Quine-McCluskey minimization",
      "focusNotes": "Solve 5 timed 4-variable minimization problems.",
      "priority": "high"
    },
    {
      "dayOffset": 3,
      "topic": "Sequential Circuit Timing: Setup, Hold & Clock Skew",
      "focusNotes": "Re-derive max frequency equation from propagation & hold constraints.",
      "priority": "high"
    }
  ]
}

CRITICAL RULES:
1. Output VALID JSON ONLY (properly escaped quotes and LaTeX backslashes like \\\\frac, \\\\sum, \\\\alpha wrapped in $...$).
2. NEVER invent or hallucinate fake youtubeUrl links. Only preserve exact real YouTube URLs if I pasted them in my prompt/playlist; otherwise leave "youtubeUrl": "" cleanly.
3. Order modules from foundational prerequisites to advanced problem solving with realistic time budgets.
4. Provide 10-15 high-yield starterFlashcards and 3-5 spaced-repetition revisionMilestones (dayOffsets 1, 3, 7, 14).

Here is my syllabus / playlist / goal to structure:
[PASTE YOUR TOPIC, SYLLABUS, EXAM TARGET, OR REAL PLAYLIST URLS HERE]`;

export function buildUltraProMaxPromptWithContext(userTopicOrUrls?: string): string {
  const clean = userTopicOrUrls?.trim();
  if (!clean) return ULTRA_PRO_MAX_IMPORT_PROMPT;
  return ULTRA_PRO_MAX_IMPORT_PROMPT.replace(
    '[PASTE YOUR TOPIC, SYLLABUS, EXAM TARGET, OR REAL PLAYLIST URLS HERE]',
    clean,
  );
}

function stripJsonFencesAndRepair(raw: string): string {
  let cleaned = raw.trim();
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch?.[1]) {
    cleaned = fenceMatch[1].trim();
  }
  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    cleaned = cleaned.slice(firstBrace, lastBrace + 1);
  }
  // Remove trailing commas before } or ]
  cleaned = cleaned.replace(/,\s*([}\]])/g, '$1');
  return cleaned;
}

function asStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean);
}

function isRealYouTubeUrl(raw?: string): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{11})/i.test(trimmed)) {
    return trimmed;
  }
  return undefined;
}

function normalizePriority(raw: unknown): 'High' | 'Medium' | 'Low' {
  const s = String(raw ?? '').toLowerCase();
  if (s === 'high' || s === 'critical') return 'High';
  if (s === 'low') return 'Low';
  return 'Medium';
}

export type UltraProMaxParseResult =
  | { ok: true; data: UltraProMaxCoursePackage }
  | { ok: false; error: string };

/**
 * Resilient parser for Ultra-Pro-Max JSON courses plus legacy simple Batch/Playlist JSON shapes.
 */
export function parseUltraProMaxImport(rawInput: string): UltraProMaxParseResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Paste JSON course data to preview and import.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(stripJsonFencesAndRepair(trimmed));
  } catch (err) {
    return {
      ok: false,
      error: `Invalid JSON format: ${err instanceof Error ? err.message : 'Unable to parse object.'}`,
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Course import must be a valid JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;
  const warnings: string[] = [];

  // Normalize modules from either ultra-pro-max `modules[]` or legacy flat `videos[]` / `lessons[]`
  const rawModules = Array.isArray(obj.modules) ? obj.modules : [];
  const legacyLessons = Array.isArray(obj.videos)
    ? obj.videos
    : Array.isArray(obj.lessons)
      ? obj.lessons
      : [];

  const modules: UltraProMaxModule[] = [];

  for (let mIdx = 0; mIdx < rawModules.length; mIdx += 1) {
    const rawMod = rawModules[mIdx];
    if (!rawMod || typeof rawMod !== 'object') continue;
    const modRec = rawMod as Record<string, unknown>;
    const moduleTitle =
      String(modRec.moduleTitle ?? modRec.title ?? modRec.name ?? `Module ${mIdx + 1}`).trim();
    const rawLessons = Array.isArray(modRec.lessons)
      ? modRec.lessons
      : Array.isArray(modRec.topics)
        ? modRec.topics
        : [];

    const lessons: UltraProMaxLesson[] = [];
    for (const rawL of rawLessons) {
      if (typeof rawL === 'string' && rawL.trim()) {
        lessons.push({
          title: rawL.trim(),
          keyConcepts: [],
          mustKnowFormulas: [],
          commonExamTraps: [],
          practiceQuestions: [],
        });
        continue;
      }
      if (!rawL || typeof rawL !== 'object') continue;
      const lr = rawL as Record<string, unknown>;
      const title = String(lr.title ?? lr.name ?? '').trim();
      if (!title) continue;

      const practiceQuestions: UltraProMaxPracticeQuestion[] = Array.isArray(lr.practiceQuestions)
        ? lr.practiceQuestions
            .filter((pq): pq is Record<string, unknown> => Boolean(pq && typeof pq === 'object'))
            .map((pq) => ({
              question: String(pq.question ?? pq.q ?? '').trim(),
              answer: String(pq.answer ?? pq.a ?? '').trim(),
              difficulty: (
                ['Easy', 'Medium', 'Hard'].includes(String(pq.difficulty))
                  ? String(pq.difficulty)
                  : 'Medium'
              ) as 'Easy' | 'Medium' | 'Hard',
            }))
            .filter((pq) => pq.question.length > 0)
        : [];

      const rawUrl = typeof lr.youtubeUrl === 'string'
        ? lr.youtubeUrl
        : typeof lr.url === 'string'
          ? lr.url
          : undefined;
      const validUrl = isRealYouTubeUrl(rawUrl);
      if (rawUrl && rawUrl.trim() && !validUrl) {
        warnings.push(`Ignored invalid YouTube URL on lesson "${title}".`);
      }

      const durMins = Number(lr.durationMinutes ?? lr.estimatedMinutes);

      lessons.push({
        title,
        ...(validUrl ? { youtubeUrl: validUrl } : {}),
        ...(Number.isFinite(durMins) && durMins > 0 ? { durationMinutes: Math.round(durMins) } : {}),
        keyConcepts: asStringArray(lr.keyConcepts),
        mustKnowFormulas: asStringArray(lr.mustKnowFormulas),
        commonExamTraps: asStringArray(lr.commonExamTraps),
        quickFeynmanPrompt:
          typeof lr.quickFeynmanPrompt === 'string' && lr.quickFeynmanPrompt.trim()
            ? lr.quickFeynmanPrompt.trim()
            : undefined,
        practiceQuestions,
      });
    }

    if (lessons.length === 0) {
      warnings.push(`Module "${moduleTitle}" has no lessons and was initialized with an overview lesson.`);
      lessons.push({
        title: `${moduleTitle} Overview`,
        keyConcepts: asStringArray(modRec.prerequisites),
        mustKnowFormulas: [],
        commonExamTraps: [],
        practiceQuestions: [],
      });
    }

    const estMins = Number(modRec.estimatedMinutes);
    const derivedMins = lessons.reduce((sum, l) => sum + (l.durationMinutes ?? 30), 0);

    modules.push({
      moduleTitle,
      moduleGoal: String(modRec.moduleGoal ?? modRec.objective ?? modRec.goal ?? '').trim(),
      prerequisites: asStringArray(modRec.prerequisites),
      estimatedMinutes: Number.isFinite(estMins) && estMins > 0 ? Math.round(estMins) : derivedMins,
      examPriority: normalizePriority(modRec.examPriority),
      lessons,
    });
  }

  if (modules.length === 0 && legacyLessons.length > 0) {
    const fallbackLessons: UltraProMaxLesson[] = [];
    for (const item of legacyLessons) {
      if (typeof item === 'string' && item.trim()) {
        fallbackLessons.push({
          title: item.trim(),
          keyConcepts: [],
          mustKnowFormulas: [],
          commonExamTraps: [],
          practiceQuestions: [],
        });
      } else if (item && typeof item === 'object') {
        const rec = item as Record<string, unknown>;
        const title = String(rec.title ?? '').trim();
        if (!title) continue;
        const validUrl = isRealYouTubeUrl(
          typeof rec.youtubeUrl === 'string'
            ? rec.youtubeUrl
            : typeof rec.url === 'string'
              ? rec.url
              : undefined,
        );
        fallbackLessons.push({
          title,
          ...(validUrl ? { youtubeUrl: validUrl } : {}),
          keyConcepts: asStringArray(rec.keyConcepts),
          mustKnowFormulas: asStringArray(rec.mustKnowFormulas),
          commonExamTraps: asStringArray(rec.commonExamTraps),
          practiceQuestions: [],
        });
      }
    }
    if (fallbackLessons.length > 0) {
      modules.push({
        moduleTitle: 'Core Syllabus',
        moduleGoal: 'Structured course modules imported from legacy syllabus.',
        prerequisites: [],
        estimatedMinutes: fallbackLessons.length * 30,
        examPriority: 'High',
        lessons: fallbackLessons,
      });
    }
  }

  if (modules.length === 0) {
    return {
      ok: false,
      error: 'No valid modules or lessons were found inside the JSON object.',
    };
  }

  const courseTitle = String(obj.title ?? obj.courseTitle ?? obj.name ?? '').trim() || 'AI Structured Course';
  const subject = String(obj.subject ?? obj.category ?? 'General Study').trim() || 'General Study';

  const starterFlashcards: UltraProMaxFlashcard[] = Array.isArray(obj.starterFlashcards)
    ? obj.starterFlashcards
        .filter((f): f is Record<string, unknown> => Boolean(f && typeof f === 'object'))
        .map((f) => ({
          front: String(f.front ?? f.q ?? '').trim(),
          back: String(f.back ?? f.a ?? '').trim(),
          deck: typeof f.deck === 'string' && f.deck.trim() ? f.deck.trim() : courseTitle,
          tag: typeof f.tag === 'string' && f.tag.trim() ? f.tag.trim() : undefined,
        }))
        .filter((f) => f.front.length > 0 && f.back.length > 0)
        .slice(0, 30)
    : [];

  const revisionMilestones: UltraProMaxRevisionMilestone[] = Array.isArray(obj.revisionMilestones)
    ? obj.revisionMilestones
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
        .map((r, idx) => {
          const offset = Number(r.dayOffset);
          const pri = String(r.priority ?? 'high').toLowerCase();
          return {
            dayOffset: Number.isFinite(offset) && offset >= 0 ? Math.round(offset) : idx * 3 + 1,
            topic: String(r.topic ?? r.title ?? '').trim(),
            focusNotes:
              typeof r.focusNotes === 'string' && r.focusNotes.trim()
                ? r.focusNotes.trim()
                : undefined,
            priority: (pri === 'critical' || pri === 'high' || pri === 'medium' || pri === 'low'
              ? pri
              : 'high') as PriorityLevel,
          };
        })
        .filter((r) => r.topic.length > 0)
        .slice(0, 12)
    : [];

  const totalMins = modules.reduce((sum, m) => sum + m.estimatedMinutes, 0);
  const rawHours = Number(obj.estimatedTotalHours);
  const rawDaily = Number(obj.recommendedDailyMinutes);

  return {
    ok: true,
    data: {
      title: courseTitle,
      subject,
      difficulty: String(obj.difficulty ?? 'Intermediate').trim() || 'Intermediate',
      targetAudience: String(obj.targetAudience ?? 'Self-paced learners').trim(),
      estimatedTotalHours:
        Number.isFinite(rawHours) && rawHours > 0
          ? Number(rawHours.toFixed(1))
          : Number((totalMins / 60).toFixed(1)),
      recommendedDailyMinutes:
        Number.isFinite(rawDaily) && rawDaily >= 15 ? Math.round(rawDaily) : 45,
      examWeightageSummary: String(obj.examWeightageSummary ?? '').trim(),
      modules,
      starterFlashcards,
      revisionMilestones,
      warnings,
    },
  };
}

/**
 * Formats a lesson's key concepts, KaTeX formulas, exam traps, Feynman prompt, and Q&A into crisp Markdown.
 */
export function buildUltraProMaxLessonNoteMarkdown(
  lesson: UltraProMaxLesson,
  moduleTitle: string,
): string {
  const sections: string[] = [`# ${lesson.title}`, `*Module: ${moduleTitle}*`];
  if (lesson.keyConcepts.length > 0) {
    sections.push('## Key Concepts', ...lesson.keyConcepts.map((c) => `- ${c}`));
  }
  if (lesson.mustKnowFormulas.length > 0) {
    sections.push(
      '## Must-Know Formulas',
      ...lesson.mustKnowFormulas.map((f) => `- ${f}`),
    );
  }
  if (lesson.commonExamTraps.length > 0) {
    sections.push(
      '## Common Exam Traps',
      ...lesson.commonExamTraps.map((t) => `- ${t}`),
    );
  }
  if (lesson.quickFeynmanPrompt) {
    sections.push(`## Feynman Check\n> ${lesson.quickFeynmanPrompt}`);
  }
  if (lesson.practiceQuestions.length > 0) {
    sections.push(
      '## Practice Questions',
      ...lesson.practiceQuestions.map(
        (pq, i) =>
          `${i + 1}. **[${pq.difficulty}]** ${pq.question}\n   - **Answer:** ${pq.answer}`,
      ),
    );
  }
  return sections.join('\n\n');
}
