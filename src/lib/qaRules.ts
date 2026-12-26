export function isUuidString(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
export function weeklyProgress(
  week: string[],
  today: string,
  created: string,
  target: number,
  logs: Set<string>,
) {
  const d = new Date(created);
  const start = [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-');
  const days = week.filter((day) => day >= start && day <= today);
  const due = Math.min(days.length, target || 7);
  return { due, done: Math.min(due, days.filter((day) => logs.has(day)).length) };
}
export function validRange(start: string, end: string) {
  return !!start && !!end && end > start;
}
export function validStream(raw: string) {
  try {
    return /^https?:\/\/[^\s/]+/i.test(raw.trim()) && !!new URL(raw).hostname;
  } catch {
    return false;
  }
}
export function shuffleBag(ids: string[], current: string | null, initial: boolean) {
  const bag = ids.filter((id) => !initial || id !== current);
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [bag[i], bag[j]] = [bag[j]!, bag[i]!];
  }
  if (bag.length > 1 && bag[0] === current) bag.push(bag.shift()!);
  return bag;
}
export function removeBranch<T extends { id: string; parentId: string | null }>(
  nodes: T[],
  root: string,
) {
  const children = new Map<string, string[]>();
  for (const node of nodes) {
    if (node.parentId === null) continue;
    const siblings = children.get(node.parentId) ?? [];
    siblings.push(node.id);
    children.set(node.parentId, siblings);
  }
  const deleted = new Set([root]);
  for (const id of deleted) for (const child of children.get(id) ?? []) deleted.add(child);
  return { before: nodes, after: nodes.filter((n) => !deleted.has(n.id)) };
}
