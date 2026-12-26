export type Action = Record<string, unknown> & { type: string };
export function parseReply(raw: string) {
  const actions: Action[] = [];
  let suggestions: string[] = [];
  const text = raw
    .replace(
      /<locus_action>([\s\S]*?)(?:<\/locus_action>|$)|<!--SUGGESTIONS:([\s\S]*?)(?:-->|$)/gi,
      (match, body, chips) => {
        try {
          if (body && match.endsWith('</locus_action>')) {
            const a = JSON.parse(body);
            if (typeof a?.type === 'string') actions.push(a);
          }
          if (chips && match.endsWith('-->')) {
            const list = JSON.parse(chips);
            if (
              Array.isArray(list) &&
              list.length === 3 &&
              new Set(list).size === 3 &&
              list.every((s) => typeof s === 'string' && s.trim())
            )
              suggestions = list;
          }
        } catch {
          /* incomplete or invalid metadata */
        }
        return '';
      },
    )
    .replace(/<[^<>]*$/, (tail) =>
      ['<locus_action>', '<!--SUGGESTIONS:'].some((prefix) => prefix.startsWith(tail)) ? '' : tail,
    );
  return { text, actions, suggestions };
}
