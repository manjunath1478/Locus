import type { Language as LiveCodesLanguage } from 'livecodes';
import type { CodeLabLanguage } from '@/lib/codeLabEngine';

export type CodeStudioEngineKind = 'worker-compiler' | 'livecodes-sandbox';

export type UnifiedLanguageId =
  | 'c'
  | 'cpp'
  | 'python'
  | 'javascript'
  | 'typescript'
  | 'sql'
  | 'web'
  | 'react'
  | 'vue'
  | 'svelte'
  | 'java'
  | 'go'
  | 'php'
  | 'ruby'
  | 'markdown';

export interface UnifiedLanguageMeta {
  id: UnifiedLanguageId;
  label: string;
  group: 'DSA & Systems' | 'Web & Extended';
  engine: CodeStudioEngineKind;
  extension: string;
  defaultFilename: string;
  workerLanguage?: CodeLabLanguage;
  liveCodesLanguage?: LiveCodesLanguage;
  liveCodesTemplate?: string;
  supportsTests: boolean;
  starterCode: string;
}

export const UNIFIED_CODE_LANGUAGES: readonly UnifiedLanguageMeta[] = [
  // DSA & Systems (Offline Worker Compiler)
  {
    id: 'c',
    label: 'C (C17)',
    group: 'DSA & Systems',
    engine: 'worker-compiler',
    extension: 'c',
    defaultFilename: 'main.c',
    workerLanguage: 'c',
    supportsTests: true,
    starterCode: `// LOCUS Code Studio — C (C17)
#include <stdio.h>

int main(void) {
    int n = 5;
    int sum = 0;
    for (int i = 1; i <= n; i++) sum += i;
    printf("Sum 1..%d = %d\\n", n, sum);
    return 0;
}
`,
  },
  {
    id: 'cpp',
    label: 'C++ (C++20)',
    group: 'DSA & Systems',
    engine: 'worker-compiler',
    extension: 'cpp',
    defaultFilename: 'main.cpp',
    workerLanguage: 'cpp',
    supportsTests: true,
    starterCode: `// LOCUS Code Studio — C++ (C++20)
#include <iostream>
#include <vector>
using namespace std;

int main() {
    vector<int> nums = {3, 1, 4, 1, 5};
    int total = 0;
    for (int x : nums) total += x;
    cout << "Vector sum = " << total << endl;
    return 0;
}
`,
  },
  {
    id: 'python',
    label: 'Python 3',
    group: 'DSA & Systems',
    engine: 'worker-compiler',
    extension: 'py',
    defaultFilename: 'main.py',
    workerLanguage: 'python',
    supportsTests: true,
    starterCode: `# LOCUS Code Studio — Python 3
def fib(n: int) -> int:
    a, b = 0, 1
    for _ in range(n):
        a, b = b, a + b
    return a

print("Fib(10):", fib(10))
`,
  },
  {
    id: 'javascript',
    label: 'JavaScript',
    group: 'DSA & Systems',
    engine: 'worker-compiler',
    extension: 'js',
    defaultFilename: 'main.js',
    workerLanguage: 'javascript',
    supportsTests: true,
    starterCode: `// LOCUS Code Studio — JavaScript
function binarySearch(arr, target) {
  let lo = 0, hi = arr.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] === target) return mid;
    if (arr[mid] < target) lo = mid + 1;
    else hi = mid - 1;
  }
  return -1;
}

console.log('Index of 13:', binarySearch([2, 5, 8, 13, 21, 34], 13));
`,
  },
  {
    id: 'typescript',
    label: 'TypeScript',
    group: 'DSA & Systems',
    engine: 'worker-compiler',
    extension: 'ts',
    defaultFilename: 'main.ts',
    workerLanguage: 'typescript',
    supportsTests: true,
    starterCode: `// LOCUS Code Studio — TypeScript
interface NodeItem {
  id: string;
  score: number;
}

const rankTop = <T extends NodeItem>(items: readonly T[]): string => {
  const sorted = [...items].sort((a, b) => b.score - a.score);
  return sorted[0]?.id ?? 'none';
};

console.log('Top Node:', rankTop([{ id: 'A', score: 82 }, { id: 'B', score: 96 }]));
`,
  },
  {
    id: 'sql',
    label: 'SQL',
    group: 'DSA & Systems',
    engine: 'worker-compiler',
    extension: 'sql',
    defaultFilename: 'query.sql',
    workerLanguage: 'sql',
    supportsTests: true,
    starterCode: `CREATE TABLE courses (id INTEGER PRIMARY KEY, title TEXT);
CREATE TABLE students (name TEXT, course_id INTEGER REFERENCES courses(id));
INSERT INTO courses VALUES (1, 'Algorithms'), (2, 'Databases');
INSERT INTO students VALUES ('Asha', 1), ('Ravi', 2), ('Mira', 1);

SELECT s.name, c.title AS course
FROM students s JOIN courses c ON c.id = s.course_id
ORDER BY s.name;
`,
  },

  // Web & Extended (LiveCodes Sandboxed SDK)
  {
    id: 'web',
    label: 'HTML / CSS / JS',
    group: 'Web & Extended',
    engine: 'livecodes-sandbox',
    extension: 'html',
    defaultFilename: 'index.html',
    liveCodesLanguage: 'html',
    supportsTests: false,
    starterCode: `<div class="card">
  <h1>LOCUS Web Sandbox</h1>
  <p>Edit HTML, CSS, and JS side by side with instant live preview.</p>
  <button id="btn">Click Count: <span>0</span></button>
</div>
<style>
  body { font-family: system-ui, sans-serif; padding: 24px; margin: 0; }
  .card { padding: 20px; border-radius: 14px; border: 1px solid #cbd5e1; max-width: 420px; }
  button { margin-top: 12px; padding: 8px 14px; border-radius: 8px; border: 0; background: #2563eb; color: #fff; cursor: pointer; }
</style>
<script>
  let count = 0;
  document.getElementById('btn')?.addEventListener('click', (e) => {
    count += 1;
    const span = e.currentTarget.querySelector('span');
    if (span) span.textContent = String(count);
  });
</script>
`,
  },
  {
    id: 'react',
    label: 'React / Tailwind',
    group: 'Web & Extended',
    engine: 'livecodes-sandbox',
    extension: 'jsx',
    defaultFilename: 'App.jsx',
    liveCodesLanguage: 'react',
    liveCodesTemplate: 'react',
    supportsTests: false,
    starterCode: `import { useState } from 'react';

export default function App() {
  const [count, setCount] = useState(0);
  return (
    <main style={{ fontFamily: 'system-ui', padding: 24 }}>
      <h1>LOCUS React Playground</h1>
      <p>Counter: {count}</p>
      <button onClick={() => setCount((c) => c + 1)}>Increment</button>
    </main>
  );
}
`,
  },
  {
    id: 'vue',
    label: 'Vue',
    group: 'Web & Extended',
    engine: 'livecodes-sandbox',
    extension: 'vue',
    defaultFilename: 'App.vue',
    liveCodesLanguage: 'vue',
    liveCodesTemplate: 'vue',
    supportsTests: false,
    starterCode: `<script setup>
import { ref } from 'vue';
const msg = ref('Hello from Vue in LOCUS');
</script>

<template>
  <main style="font-family: system-ui; padding: 24px">
    <h2>{{ msg }}</h2>
  </main>
</template>
`,
  },
  {
    id: 'svelte',
    label: 'Svelte',
    group: 'Web & Extended',
    engine: 'livecodes-sandbox',
    extension: 'svelte',
    defaultFilename: 'App.svelte',
    liveCodesLanguage: 'svelte',
    liveCodesTemplate: 'svelte',
    supportsTests: false,
    starterCode: `<script>
  let count = 0;
</script>

<main style="font-family: system-ui; padding: 24px">
  <h2>Svelte Counter: {count}</h2>
  <button on:click={() => (count += 1)}>+1</button>
</main>
`,
  },
  {
    id: 'java',
    label: 'Java',
    group: 'Web & Extended',
    engine: 'livecodes-sandbox',
    extension: 'java',
    defaultFilename: 'Main.java',
    liveCodesLanguage: 'java',
    liveCodesTemplate: 'java',
    supportsTests: false,
    starterCode: `public class Main {
    public static void main(String[] args) {
        int[] nums = {10, 20, 30, 40};
        int sum = 0;
        for (int n : nums) sum += n;
        System.out.println("Java sum = " + sum);
    }
}
`,
  },
  {
    id: 'go',
    label: 'Go',
    group: 'Web & Extended',
    engine: 'livecodes-sandbox',
    extension: 'go',
    defaultFilename: 'main.go',
    liveCodesLanguage: 'go',
    liveCodesTemplate: 'go',
    supportsTests: false,
    starterCode: `package main
import "fmt"

func main() {
    fmt.Println("Hello from Go in LOCUS Code Studio")
}
`,
  },
  {
    id: 'php',
    label: 'PHP',
    group: 'Web & Extended',
    engine: 'livecodes-sandbox',
    extension: 'php',
    defaultFilename: 'main.php',
    liveCodesLanguage: 'php',
    liveCodesTemplate: 'php',
    supportsTests: false,
    starterCode: `<?php
echo "Hello from PHP in LOCUS Code Studio\\n";
?>
`,
  },
  {
    id: 'ruby',
    label: 'Ruby',
    group: 'Web & Extended',
    engine: 'livecodes-sandbox',
    extension: 'rb',
    defaultFilename: 'main.rb',
    liveCodesLanguage: 'ruby',
    liveCodesTemplate: 'ruby',
    supportsTests: false,
    starterCode: `puts "Hello from Ruby in LOCUS Code Studio"
`,
  },
  {
    id: 'markdown',
    label: 'Markdown',
    group: 'Web & Extended',
    engine: 'livecodes-sandbox',
    extension: 'md',
    defaultFilename: 'notes.md',
    liveCodesLanguage: 'markdown',
    liveCodesTemplate: 'markdown',
    supportsTests: false,
    starterCode: `# Study Notes

- **Time Complexity:** $O(n \\log n)$
- Clean Markdown live preview in LOCUS Code Studio.
`,
  },
];

const LANGUAGE_ALIASES: Record<string, UnifiedLanguageId> = {
  c: 'c',
  c17: 'c',
  h: 'c',
  cpp: 'cpp',
  'c++': 'cpp',
  cc: 'cpp',
  hpp: 'cpp',
  cxx: 'cpp',
  py: 'python',
  python: 'python',
  python3: 'python',
  js: 'javascript',
  javascript: 'javascript',
  mjs: 'javascript',
  ts: 'typescript',
  typescript: 'typescript',
  sql: 'sql',
  sqlite: 'sql',
  html: 'web',
  htm: 'web',
  css: 'web',
  web: 'web',
  'html-css': 'web',
  'html/css': 'web',
  react: 'react',
  jsx: 'react',
  tsx: 'react',
  vue: 'vue',
  svelte: 'svelte',
  java: 'java',
  go: 'go',
  golang: 'go',
  php: 'php',
  rb: 'ruby',
  ruby: 'ruby',
  md: 'markdown',
  markdown: 'markdown',
};

export function normalizeUnifiedLanguage(raw: string | null | undefined): UnifiedLanguageId {
  const cleaned = String(raw ?? 'python').trim().toLowerCase();
  if (cleaned in LANGUAGE_ALIASES) {
    return LANGUAGE_ALIASES[cleaned]!;
  }
  return 'python';
}

export function inferUnifiedLanguageFromPath(path: string): UnifiedLanguageId {
  const clean = path.trim().toLowerCase();
  const ext = clean.includes('.') ? clean.slice(clean.lastIndexOf('.') + 1) : clean;
  return normalizeUnifiedLanguage(ext);
}

export function getUnifiedLanguageMeta(id: UnifiedLanguageId | string): UnifiedLanguageMeta {
  const normalized = normalizeUnifiedLanguage(id);
  return UNIFIED_CODE_LANGUAGES.find((l) => l.id === normalized) ?? UNIFIED_CODE_LANGUAGES[2]!;
}

export function routeLanguageEngine(lang: UnifiedLanguageId | string): CodeStudioEngineKind {
  return getUnifiedLanguageMeta(lang).engine;
}
