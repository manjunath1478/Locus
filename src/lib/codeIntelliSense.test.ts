import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractLocalSymbols,
  formatCodeLocal,
  getLanguageSnippets,
  suggestions,
} from './codeIntelliSense';
import { parseClangDiagnostics } from './codeLabClangWasm';

test('vector methods and pointer fields follow the receiver', () => {
  assert.match(
    suggestions('std::vector<int> dp;', 'cpp', 'dp.').find(
      (s) => s.label === 'push_back',
    )!.detail,
    /amortized/,
  );
  const code =
    'struct Node { int data; struct Node* next; }; struct Node* curr;';
  assert.deepEqual(
    suggestions(code, 'c', 'curr->').map((x) => x.label),
    ['data', 'next'],
  );
  assert.equal(
    extractLocalSymbols('int search(int a[], int n) {}', 'c')[0].detail,
    'int search(int a[], int n)',
  );
});
test('snippets expose editable stops and final cursor', () => {
  for (const lang of ['cpp', 'java', 'python', 'c', 'sql'])
    assert.ok(
      getLanguageSnippets(lang).some(
        (s) => s.snippet?.includes('{1:') && s.snippet.includes('$0'),
      ),
    );
});
test('format preserves literals and comments', () => {
  assert.equal(
    formatCodeLocal('int main(){\nputs("}"); // }\n}', 'c'),
    'int main() {\n  puts("}"); // }\n}',
  );
});
test('clang errors and warnings preserve source positions', () => {
  assert.deepEqual(
    parseClangDiagnostics(
      'main.cpp:4:7: fatal error: missing file\nmain.cpp:6:3: warning: unused',
    ).map((d) => [d.line, d.column, d.severity, d.message]),
    [
      [4, 7, 'error', 'missing file'],
      [6, 3, 'warning', 'unused'],
    ],
  );
});

import initSqlJs from 'sql.js';
import { sqlText } from './codeLabRuntime';
import {
  createDefaultCodeStudioWorkspace,
  createWorkspaceFile,
  mapToMonacoLanguage,
} from './codeStudioWorkspace';
import { normalizeOutput } from '../components/code-studio/StudioTestRunner';

test('SQLite files start with an executable join and support multiple result sets', async () => {
  const { workspace } = createWorkspaceFile(
    createDefaultCodeStudioWorkspace('sql-demo'),
    'demo.sql',
  );
  const file = workspace.files['demo.sql'];
  assert.equal(file.language, 'sql');
  assert.equal(mapToMonacoLanguage(file.language, file.path), 'sql');
  const SQL = await initSqlJs();
  const db = new SQL.Database();
  try {
    const tables = db.exec(file.content + ' PRAGMA table_info(students);');
    assert.equal(tables.length, 2);
    assert.deepEqual(tables[0].values[0], ['Asha', 'Algorithms']);
    assert.match(sqlText(tables), /name +\| course/);
  } finally {
    db.close();
  }
});
test('case matching preserves leading spaces and ignores trailing spaces and CRLF', () => {
  assert.equal(normalizeOutput('  abc  \r\nxyz\t\r\n'), '  abc\nxyz');
});
