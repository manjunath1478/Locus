import type { LumiVoiceLanguageId } from '@/stores/lumiPreferencesStore';

const HINGLISH_PHONETIC_MAP: ReadonlyArray<[RegExp, string]> = [
  [/\bho gaya bro\b/gi, 'हो गया ब्रो'],
  [/\bho gaya\b/gi, 'हो गया'],
  [/\bkar diya\b/gi, 'कर दिया'],
  [/\bshuru kar diya\b/gi, 'शुरू कर दिया'],
  [/\bfocus timer\b/gi, 'फोकस टाइमर'],
  [/\btimer\b/gi, 'टाइमर'],
  [/\bstart\b/gi, 'स्टार्ट'],
  [/\bopen\b/gi, 'ओपन'],
  [/\bminutes?\b/gi, 'मिनट्स'],
  [/\bhours?\b/gi, 'आवर्स'],
  [/\btasks?\b/gi, 'टास्क'],
  [/\bhabits?\b/gi, 'हैबिट'],
  [/\bbatchify\b/gi, 'बैचइफाई'],
  [/\bdark mode\b/gi, 'डार्क मोड'],
  [/\blight mode\b/gi, 'लाइट मोड'],
  [/\bnotes?\b/gi, 'नोट्स'],
  [/\baur\b/gi, 'और'],
  [/\bphir\b/gi, 'फिर'],
  [/\bke liye\b/gi, 'के लिए'],
  [/\bpar\b/gi, 'पर'],
];

const KANGLISH_PHONETIC_MAP: ReadonlyArray<[RegExp, string]> = [
  [/\bdone bro\b/gi, 'ಡನ್ ಬ್ರೋ'],
  [/\bmaadidini\b/gi, 'ಮಾಡಿದ್ದೀನಿ'],
  [/\bmaadide\b/gi, 'ಮಾಡಿದೆ'],
  [/\bopen maadidini\b/gi, 'ಓಪನ್ ಮಾಡಿದ್ದೀನಿ'],
  [/\bstart maadidini\b/gi, 'ಸ್ಟಾರ್ಟ್ ಮಾಡಿದ್ದೀನಿ'],
  [/\baagtide\b/gi, 'ಆಗ್ತಿದೆ'],
  [/\baaytu\b/gi, 'ಆಯ್ತು'],
  [/\bfocus timer\b/gi, 'ಫೋಕಸ್ ಟೈಮರ್'],
  [/\btimer\b/gi, 'ಟೈಮರ್'],
  [/\bstart\b/gi, 'ಸ್ಟಾರ್ಟ್'],
  [/\bopen\b/gi, 'ಓಪನ್'],
  [/\bminutes?\b/gi, 'ಮಿನಿಟ್ಸ್'],
  [/\bhours?\b/gi, 'ಅವರ್ಸ್'],
  [/\btasks?\b/gi, 'ಟಾಸ್ಕ್'],
  [/\bhabits?\b/gi, 'ಹ್ಯಾಬಿಟ್'],
  [/\bbatchify\b/gi, 'ಬ್ಯಾಚಿಫೈ'],
  [/\bdark mode\b/gi, 'ಡಾರ್ಕ್ ಮೋಡ್'],
  [/\blight mode\b/gi, 'ಲೈಟ್ ಮೋಡ್'],
  [/\bmattu\b/gi, 'ಮತ್ತು'],
];

/**
 * Converts Hinglish / Kanglish confirmation phrases into phonetic Devanagari / Kannada
 * script so Indian TTS engines (`hi-IN` / `kn-IN`) pronounce English + regional words
 * with an authentic Indian accent.
 */
export function toPhoneticTtsText(text: string, lang: LumiVoiceLanguageId): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  if (lang === 'hinglish') {
    let out = trimmed;
    for (const [pattern, replacement] of HINGLISH_PHONETIC_MAP) {
      out = out.replace(pattern, replacement);
    }
    return out;
  }
  if (lang === 'kanglish') {
    let out = trimmed;
    for (const [pattern, replacement] of KANGLISH_PHONETIC_MAP) {
      out = out.replace(pattern, replacement);
    }
    return out;
  }
  return trimmed;
}
