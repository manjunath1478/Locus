import { describe, expect, it } from 'vitest';
import {
  ULTRA_PRO_MAX_IMPORT_PROMPT,
  buildUltraProMaxLessonNoteMarkdown,
  buildUltraProMaxPromptWithContext,
  parseUltraProMaxImport,
} from './ultraProMaxImportPrompt';

describe('Ultra-Pro-Max AI Import Prompt & Parser', () => {
  it('embeds strict schema fields, LaTeX/math rules, and anti-hallucination URL rule in prompt', () => {
    expect(ULTRA_PRO_MAX_IMPORT_PROMPT).toContain('NEVER invent or hallucinate fake youtubeUrl links');
    expect(ULTRA_PRO_MAX_IMPORT_PROMPT).toContain('starterFlashcards');
    expect(ULTRA_PRO_MAX_IMPORT_PROMPT).toContain('revisionMilestones');
    expect(ULTRA_PRO_MAX_IMPORT_PROMPT).toContain('LaTeX backslashes');

    const contextual = buildUltraProMaxPromptWithContext('GATE CS Operating Systems');
    expect(contextual).toContain('GATE CS Operating Systems');
  });

  it('parses markdown-fenced JSON with trailing commas, preserves real YT links, and strips hallucinated URLs', () => {
    const sample = [
      'Here is your course:',
      '```json',
      '{',
      '  "title": "Algorithms Mastery",',
      '  "subject": "Computer Science",',
      '  "difficulty": "Intermediate",',
      '  "targetAudience": "Undergrad & Interview Prep",',
      '  "estimatedTotalHours": 12,',
      '  "recommendedDailyMinutes": 45,',
      '  "examWeightageSummary": "Dynamic programming & graphs cover 40% of score.",',
      '  "modules": [',
      '    {',
      '      "moduleTitle": "Asymptotics & Recurrences",',
      '      "moduleGoal": "Master Master Theorem & recurrence trees.",',
      '      "prerequisites": ["Discrete Math"],',
      '      "estimatedMinutes": 90,',
      '      "examPriority": "High",',
      '      "lessons": [',
      '        {',
      '          "title": "Master Theorem",',
      '          "youtubeUrl": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",',
      '          "durationMinutes": 40,',
      '          "keyConcepts": ["Divide and Conquer"],',
      '          "mustKnowFormulas": ["$T(n) = aT(n/b) + f(n)$"],',
      '          "commonExamTraps": ["Forgetting regularity condition"],',
      '          "quickFeynmanPrompt": "Explain the 3 cases intuitively.",',
      '          "practiceQuestions": [',
      '            { "question": "Solve $T(n)=2T(n/2)+n$", "answer": "$\\\\Theta(n\\\\log n)$", "difficulty": "Medium" },',
      '          ],',
      '        },',
      '        {',
      '          "title": "Amortized Analysis",',
      '          "youtubeUrl": "https://example.com/fake-url",',
      '          "keyConcepts": ["Potential Method"],',
      '          "mustKnowFormulas": ["$\\\\hat{c}_i = c_i + \\\\Phi(D_i) - \\\\Phi(D_{i-1})$"],',
      '          "commonExamTraps": ["Negative potential"],',
      '          "practiceQuestions": [],',
      '        },',
      '      ],',
      '    },',
      '  ],',
      '  "starterFlashcards": [',
      '    { "front": "Master Theorem Case 2?", "back": "$\\\\Theta(n^{\\\\log_b a}\\\\log n)$", "tag": "formula" },',
      '  ],',
      '  "revisionMilestones": [',
      '    { "dayOffset": 1, "topic": "Master Theorem Drill", "focusNotes": "Check 3 regularity edge cases", "priority": "high" },',
      '  ],',
      '}',
      '```',
    ].join('\n');

    const res = parseUltraProMaxImport(sample);
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.data.title).toBe('Algorithms Mastery');
    expect(res.data.modules).toHaveLength(1);
    expect(res.data.modules[0]?.lessons[0]?.youtubeUrl).toBe(
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    );
    expect(res.data.modules[0]?.lessons[0]?.mustKnowFormulas[0]).toBe('$T(n) = aT(n/b) + f(n)$');
    // Fake URL was stripped cleanly and recorded as a warning
    expect(res.data.modules[0]?.lessons[1]?.youtubeUrl).toBeUndefined();
    expect(res.data.warnings).toHaveLength(1);
    expect(res.data.starterFlashcards).toHaveLength(1);
    expect(res.data.revisionMilestones).toHaveLength(1);

    const md = buildUltraProMaxLessonNoteMarkdown(
      res.data.modules[0]!.lessons[0]!,
      res.data.modules[0]!.moduleTitle,
    );
    expect(md).toContain('## Must-Know Formulas');
    expect(md).toContain('$T(n) = aT(n/b) + f(n)$');
  });

  it('supports legacy flat lectures/videos arrays cleanly without failing', () => {
    const legacy = JSON.stringify({
      title: 'Legacy DSA Batch',
      videos: ['Arrays Basics', { title: 'Sliding Window', url: 'https://youtu.be/abc12345678' }],
    });
    const res = parseUltraProMaxImport(legacy);
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.data.title).toBe('Legacy DSA Batch');
    expect(res.data.modules[0]?.lessons).toHaveLength(2);
    expect(res.data.modules[0]?.lessons[1]?.youtubeUrl).toBe('https://youtu.be/abc12345678');
  });

  it('returns clear error on invalid input', () => {
    const res = parseUltraProMaxImport('not json');
    expect(res.ok).toBe(false);
  });
});
