export interface Suggestion {
  label: string;
  detail: string;
  owner?: string;
  type?: string;
  snippet?: string;
}
const catalogs: Record<string, Suggestion[]> = {};
function add(lang: string, owner: string, cost: string, signatures: string) {
  for (const signature of signatures.split('|')) {
    const label = signature.split('(')[0];
    (catalogs[lang] ??= []).push({
      label,
      owner,
      detail: owner + ' · ' + signature + ' · ' + cost,
    });
  }
}
const c = (header: string, cost: string, s: string) =>
  add('c', header + '.h', cost, s);
c(
  'stdio',
  'O(n)',
  'printf(format, ...)|scanf(format, ...)|fgets(buffer, size, stream)|fprintf(stream, format, ...)|fopen(path, mode)',
);
c('stdlib', 'O(1) typical', 'malloc(bytes)|free(ptr)');
c('stdlib', 'O(n)', 'calloc(count, size)|realloc(ptr, size)|atoi(str)');
c('stdlib', 'O(n log n) typical', 'qsort(base, count, size, compare)');
c(
  'string',
  'O(n)',
  'strlen(str)|strcpy(dest, src)|strncpy(dest, src, n)|strcmp(a, b)|strcat(dest, src)|memset(ptr, byte, n)|memcpy(dest, src, n)',
);
c('math', 'O(1)', 'sqrt(x)|pow(base, exponent)|fabs(x)|ceil(x)|floor(x)');
c('limits', 'O(1)', 'INT_MAX|INT_MIN');
const cpp = (owner: string, s: string, cost = 'O(1)') =>
  add('cpp', owner, cost, s);
for (const owner of [
  'vector',
  'deque',
  'queue',
  'stack',
  'priority_queue',
  'string',
  'map',
  'unordered_map',
  'set',
  'unordered_set',
]) {
  cpp(owner, 'size()|empty()');
  if (!/queue|stack/.test(owner)) {
    cpp(owner, 'begin()|end()');
    cpp(owner, 'clear()', 'O(n)');
  }
  if (/vector|deque|string/.test(owner)) {
    cpp(owner, 'push_back(value)|emplace_back(args...)', 'O(1) amortized');
    cpp(owner, 'pop_back()|front()|back()');
    cpp(owner, 'resize(count, value)', 'O(n)');
    if (owner !== 'deque') cpp(owner, 'reserve(capacity)', 'O(n)');
  }
  if (/map|set/.test(owner)) {
    const hash = owner.startsWith('unordered');
    cpp(
      owner,
      'insert(value)|emplace(args...)|find(key)|count(key)|erase(key)|contains(key)' +
        (hash ? '' : '|lower_bound(key)|upper_bound(key)'),
      hash ? 'O(1) average, O(n) worst' : 'O(log n)',
    );
  }
  if (/queue|stack/.test(owner)) {
    cpp(owner, owner === 'queue' ? 'front()|back()' : 'top()');
    cpp(
      owner,
      'push(value)|pop()|emplace(args...)',
      owner === 'priority_queue' ? 'O(log n) amortized' : 'O(1)',
    );
  }
}
cpp('deque', 'push_front(value)|pop_front()');
cpp('string', 'substr(pos, count)|append(str)', 'O(n)');
cpp('string', 'find(str, pos)', 'O(n m)');
cpp('string', 'length()');
cpp('algorithm', 'sort(first, last, compare)', 'O(n log n)');
cpp('algorithm', 'reverse(first, last)|next_permutation(first, last)', 'O(n)');
cpp(
  'algorithm',
  'binary_search(first, last, value)|lower_bound(first, last, value)|upper_bound(first, last, value)',
  'O(log n) comparisons',
);
cpp('algorithm', 'min(a, b)|max(a, b)|swap(a, b)');
cpp('numeric', 'accumulate(first, last, initial)', 'O(n)');
const py = (owner: string, s: string, cost = 'O(1)') =>
  add('python', owner, cost, s);
py(
  'builtins',
  'len(obj)|range(start, stop, step)|enumerate(iterable, start)|zip(*iterables)|map(fn, iterable)|filter(fn, iterable)|abs(x)',
);
py('builtins', 'sorted(iterable, key, reverse)', 'O(n log n)');
py(
  'builtins',
  'sum(iterable, start)|min(iterable)|max(iterable)|input(prompt)|print(*values)',
  'O(n)',
);
py('list', 'append(value)', 'O(1) amortized');
py(
  'list',
  'extend(iterable)|pop(index)|reverse()|index(value)|count(value)',
  'O(n)',
);
py('list', 'sort(key, reverse)', 'O(n log n)');
py(
  'dict',
  'get(key, default)|items()|keys()|values()|setdefault(key, default)|pop(key, default)',
  'O(1) average',
);
py('set', 'add(value)|remove(value)|discard(value)', 'O(1) average');
py('set', 'union(other)|intersection(other)', 'O(n + m)');
py(
  'str',
  'split(sep, maxsplit)|join(iterable)|strip(chars)|replace(old, new)|startswith(prefix)|endswith(suffix)',
  'O(n) typical',
);
py(
  'collections',
  'deque(iterable)|Counter(iterable)|defaultdict(factory, mapping)',
  'O(n)',
);
py('heapq', 'heappush(heap, item)|heappop(heap)', 'O(log n)');
py('heapq', 'heapify(heap)', 'O(n)');
py('bisect', 'bisect(a, x)|bisect_left(a, x)|bisect_right(a, x)', 'O(log n)');
py('math', 'sqrt(x)|ceil(x)|floor(x)|pow(x, y)|fabs(x)');
add(
  'java',
  'java.util',
  'O(1)',
  'Scanner(source)|ArrayList()|HashMap()|HashSet()|PriorityQueue()|ArrayDeque()|StringBuilder()|Math.max(a, b)|Math.min(a, b)|Math.abs(x)',
);
add(
  'java',
  'java.util',
  'O(n log n)',
  'Arrays.sort(array)|Collections.sort(list)',
);
add('java', 'java.lang', 'O(n)', 'System.out.println(value)');
for (const label of 'SELECT|FROM|WHERE|GROUP BY|HAVING|ORDER BY|INNER JOIN|LEFT JOIN|CREATE TABLE|INSERT INTO|UPDATE|DELETE|COUNT(*)|SUM()|AVG()|COALESCE()|ROW_NUMBER() OVER (...)|RANK() OVER (...)'.split(
  '|',
)) {
  (catalogs.sql ??= []).push({
    label,
    detail: 'SQLite · ' + label,
    snippet:
      label
        .replace('...', '$1')
        .replace('()', '($1)')
        .replace('($1) OVER', '() OVER') + ' $0',
  });
}

const loop = 'for (int ${1:i} = 0; $1 < ${2:n}; ++$1) {\n  $0\n}';
const node = 'struct ${1:Node} {\n  int data;\n  struct $1* next;\n};\n$0';
const templates: Record<string, Record<string, string>> = {
  c: {
    cmain: '#include <stdio.h>\n\nint main(void) {\n  $0\n  return 0;\n}',
    fori: loop,
    llnode: node,
    mallocarr: '${1:int} *${2:a} = malloc(${3:n} * sizeof(*$2));\n$0',
    swap: '${1:int} tmp = ${2:a};\n$2 = ${3:b};\n$3 = tmp;\n$0',
  },
  cpp: {
    cpp: '#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n  ios::sync_with_stdio(false);\n  cin.tie(nullptr);\n  $0\n  return 0;\n}',
    fori: loop,
    forr: 'for (auto& ${1:x} : ${2:v}) {\n  $0\n}',
    llnode: node,
    treenode: 'struct ${1:TreeNode} {\n  int val;\n  $1 *left, *right;\n};\n$0',
    bfs: 'queue<int> q;\nvector<bool> seen(${1:n});\nq.push(${2:start}); seen[$2] = true;\nwhile (!q.empty()) {\n  int u = q.front(); q.pop();\n  for (int v : ${3:adj}[u]) if (!seen[v]) {\n    seen[v] = true; q.push(v);\n  }\n  $0\n}',
    dfs: 'vector<bool> seen(${1:n});\nfunction<void(int)> dfs = [&](int u) {\n  seen[u] = true;\n  for (int v : ${2:adj}[u]) if (!seen[v]) dfs(v);\n  $0\n};\ndfs(${3:start});',
    dijkstra:
      'using P = pair<long long, int>;\npriority_queue<P, vector<P>, greater<P>> pq;\nvector<long long> dist(${1:n}, LLONG_MAX);\ndist[${2:s}] = 0;\npq.emplace(0, $2);\nwhile (!pq.empty()) {\n  auto [d,u] = pq.top(); pq.pop();\n  if (d != dist[u]) continue;\n  for (auto [v,w] : ${3:adj}[u]) if (d+w < dist[v]) {\n    dist[v] = d+w; pq.emplace(dist[v],v);\n  }\n}\n$0',
  },
  python: {
    pymain: "if __name__ == '__main__':\n    $0",
    fori: 'for ${1:i} in range(${2:n}):\n    $0',
    def: 'def ${1:name}(${2:args}):\n    $0',
    bfs: 'from collections import deque\nq = deque([${1:start}])\nseen = {$1}\nwhile q:\n    u = q.popleft()\n    for v in ${2:adj}[u]:\n        if v not in seen:\n            seen.add(v)\n            q.append(v)\n    $0',
    dfs: 'seen = set()\ndef dfs(u):\n    seen.add(u)\n    for v in ${1:adj}[u]:\n        if v not in seen:\n            dfs(v)\n    $0',
    binsearch:
      'def binary_search(${1:a}, ${2:x}):\n    lo, hi = 0, len($1)\n    while lo < hi:\n        mid = (lo + hi) // 2\n        if $1[mid] < $2:\n            lo = mid + 1\n        else:\n            hi = mid\n    return lo\n$0',
  },
  java: {
    jmain:
      'import java.util.*;\npublic class ${1:Main} {\n  public static void main(String[] args) {\n    $0\n  }\n}',
    sout: 'System.out.println(${1:value});$0',
    fori: loop,
    bfs: 'Queue<Integer> q = new ArrayDeque<>();\nSet<Integer> seen = new HashSet<>();\nq.add(${1:start}); seen.add($1);\nwhile (!q.isEmpty()) {\n  int u = q.remove();\n  for (int v : ${2:adj}.get(u)) if (seen.add(v)) q.add(v);\n  $0\n}',
  },
  sql: {
    sqlsel: 'SELECT ${1:*} FROM ${2:students} WHERE ${3:1=1};$0',
    sqljoin:
      'SELECT * FROM ${1:students} s JOIN ${2:courses} c ON s.${3:course_id} = c.id;$0',
    sqlcreate:
      'CREATE TABLE ${1:students} (\n  id INTEGER PRIMARY KEY,\n  ${2:name} TEXT\n);$0',
  },
};
export function getLanguageSnippets(language: string): Suggestion[] {
  return Object.entries(templates[language] ?? {}).map(([label, snippet]) => ({
    label,
    snippet,
    detail: 'Snippet · ' + label,
  }));
}

function protectedTokens(lang: string) {
  if (lang === 'python')
    return /"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|#[^\n]*/g;
  return /\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\x60(?:\\.|[^\x60\\])*\x60/g;
}
export function extractLocalSymbols(
  code: string,
  language: string,
): Suggestion[] {
  const symbols: Suggestion[] = [];
  const clean = code.replace(protectedTokens(language), (s) =>
    ' '.repeat(s.length),
  );
  const classes = [
    ...clean.matchAll(/\b(?:struct|class)\s+(\w+)[^{;\n]*\{([^}]*)\}/g),
  ];
  for (const [, name, body] of classes) {
    symbols.push({ label: name, detail: 'Type ' + name });
    for (const [, field] of body.matchAll(/(\w+)\s*(?:\[[^\]]*\])?\s*[,;=]/g))
      symbols.push({ label: field, owner: name, detail: name + '.' + field });
  }
  const functions =
    /\b(?:def|function|(?:[\w:]+(?:<[^;{}\n]*>)?[*&]?))\s+([a-zA-Z_]\w*)\s*\([^;{}]*?\)(?=\s*(?:[:{;]|->|const))/g;
  for (const m of clean.matchAll(functions)) {
    if (!/^(return|new|throw)\b/.test(m[0]))
      symbols.push({
        label: m[1],
        detail: code.slice(m.index, m.index! + m[0].length),
      });
  }
  if (language === 'python') {
    for (const [, name, value] of code.matchAll(
      /^\s*(\w+)\s*=\s*([\w]+|[["'{])/gm,
    )) {
      const type =
        value === '['
          ? 'list'
          : value === '{'
            ? 'dict'
            : /['"]/.test(value)
              ? 'str'
              : value;
      symbols.push({ label: name, type, detail: name + ': ' + type });
    }
    for (const [, name, body] of clean.matchAll(
      /^class\s+(\w+).*:[ \t]*\n((?:[ \t].*(?:\n|$))*)/gm,
    )) {
      symbols.push({ label: name, detail: 'class ' + name });
      for (const [, field] of body.matchAll(/self\.(\w+)\s*=/g))
        symbols.push({ owner: name, label: field, detail: name + '.' + field });
    }
  } else {
    for (const m of clean.matchAll(
      /\b(?:std::)?(\w+)(?:<[^;{}\n]*>)?[\s*&]+([a-zA-Z_]\w*)\s*(?=[,;=)\[{}])/g,
    )) {
      if (!/^(return|class|struct|new|else)$/.test(m[1]))
        symbols.push({ label: m[2], type: m[1], detail: m[0].trim() });
    }
  }
  return symbols;
}
export function suggestions(code: string, lang: string, before: string) {
  const locals = extractLocalSymbols(code, lang);
  const receiver = before.match(/([\w.]+)\s*(?:\.|->)\s*\w*$/)?.[1];
  const type =
    locals
      .slice()
      .reverse()
      .find((x) => x.label === receiver && x.type)?.type ?? receiver;
  const all = [...locals, ...(catalogs[lang] ?? [])];
  const items = receiver
    ? all
        .filter((x) => x.owner === type || x.label.startsWith(receiver + '.'))
        .map((x) => ({ ...x, label: x.label.replace(receiver + '.', '') }))
    : [...getLanguageSnippets(lang), ...all];
  const unique = new Map<string, Suggestion>();
  for (const item of items.length ? items : all)
    if (!unique.has(item.label)) unique.set(item.label, item);
  return [...unique.values()];
}

export function formatCodeLocal(code: string, lang: string) {
  if (lang === 'json') {
    try {
      return JSON.stringify(JSON.parse(code), null, 2);
    } catch {
      return code;
    }
  }
  if (
    !['python', 'c', 'cpp', 'java', 'javascript', 'typescript'].includes(lang)
  )
    return code.replace(/[ \t]+$/gm, '');
  const saved: string[] = [];
  const masked = code.replace(
    protectedTokens(lang),
    (s) => '\u0000' + (saved.push(s) - 1) + '\u0000',
  );
  let depth = 0;
  const levels = [0];
  return masked
    .split(/\r?\n/)
    .map((raw) => {
      let line = raw.trim();
      if (!line) return '';
      if (lang === 'python') {
        const width =
          raw.match(/^\s*/)?.[0].replace(/\t/g, '        ').length ?? 0;
        if (
          !line.startsWith('\u0000') ||
          !saved[Number(line.split('\u0000')[1])]?.startsWith('#')
        ) {
          while (levels.length > 1 && width < levels[levels.length - 1])
            levels.pop();
          if (width > levels[levels.length - 1]) levels.push(width);
        }
        return '    '.repeat(levels.length - 1) + line;
      }
      const indent = Math.max(0, depth - (line.startsWith('}') ? 1 : 0));
      depth = Math.max(
        0,
        depth +
          (line.match(/{/g)?.length ?? 0) -
          (line.match(/}/g)?.length ?? 0),
      );
      line = line
        .replace(/([)\w])\s*\{/g, '$1 {')
        .replace(/}\s*(else|catch|finally)\b/g, '} $1');
      return '  '.repeat(indent) + line;
    })
    .join('\n')
    .replace(/\u0000(\d+)\u0000/g, (_, i) => saved[i]);
}
