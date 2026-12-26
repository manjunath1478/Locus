import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildHtmlPreviewSrcDoc,
  buildJsWorkerHarness,
  buildPyodideWorkerScript,
  clampRuntimeOutput,
  CODE_LAB_LANGUAGES,
  compileTypeScriptSource,
  getCodeLabLanguageMeta,
} from './codeLabEngine';
import { createRuntimeAdapter } from './codeLabRuntime';

test('CODE_LAB_LANGUAGES includes all 8 languages and marks C/C++/Java as Experimental local-only (B-06)', () => {
  assert.deepEqual(
    CODE_LAB_LANGUAGES.map((l) => l.id),
    ['javascript', 'typescript', 'python', 'html-css', 'c', 'cpp', 'java', 'sql'],
  );

  for (const lang of ['c', 'cpp', 'java'] as const) {
    const meta = getCodeLabLanguageMeta(lang);
    assert.equal(meta.runner, 'experimental-local');
    assert.equal(meta.experimental, true);
    assert.ok(meta.localOnlyNotice && meta.localOnlyNotice.length > 20);
    assert.equal(meta.starterCode.toLowerCase().includes('piston'), false);
  }
});

test('B-14: compileTypeScriptSource uses real TypeScript compiler for generics, enums, interfaces, and casts', async () => {
  const ts = `
interface NodeItem {
  id: string;
  score: number;
}
enum RankTier {
  Gold = 'GOLD',
  Silver = 'SILVER',
}
const rankTop = <T extends NodeItem>(items: readonly T[]): string => {
  const sorted = [...items].sort((a, b) => b.score - a.score);
  const top = (sorted[0]?.id ?? 'none') as string;
  return top + ':' + RankTier.Gold;
};
`;
  const result = await compileTypeScriptSource(ts);
  assert.equal(result.ok, true);
  assert.equal(result.diagnostics.length, 0);
  assert.equal(result.code.includes('interface NodeItem'), false);
  assert.match(result.code, /RankTier/);
  assert.match(result.code, /const rankTop = \(items\) =>/);
});

test('B-14: compileTypeScriptSource reports accurate line/column diagnostics on syntax errors', async () => {
  const broken = `
const x: number = 42;
function oops(a: string {
  return a;
}
`;
  const result = await compileTypeScriptSource(broken);
  assert.equal(result.ok, false);
  assert.ok(result.diagnostics.length > 0);
  assert.equal(result.diagnostics[0]?.line, 3);
  assert.ok((result.diagnostics[0]?.column ?? 0) > 1);
  assert.ok((result.diagnostics[0]?.message.length ?? 0) > 0);
});

test('B-07: Worker harness scripts (JS & Pyodide), output clamping, and HTML srcDoc format cleanly', () => {
  const jsHarness = buildJsWorkerHarness('console.log(readline())', '42', 4096);
  assert.match(jsHarness, /self\.onmessage/);
  assert.match(jsHarness, /MAX_CHARS = 4096/);
  assert.match(jsHarness, /42/);

  const pyWorker = buildPyodideWorkerScript(undefined, 8192);
  assert.match(pyWorker, /importScripts/);
  assert.match(pyWorker, /sys\.stdin = io\.StringIO/);
  assert.match(pyWorker, /MAX_CHARS = 8192/);

  const clamped = clampRuntimeOutput('abcdef', 4);
  assert.equal(clamped.truncated, true);
  assert.match(clamped.text, /^abcd\n\.\.\. \[output truncated/);

  assert.match(buildHtmlPreviewSrcDoc('<h1>Hi</h1>'), /^<!DOCTYPE html>/);
});

test('B-06: RuntimeAdapter returns Experimental local-only notice for C/C++/Java and sandboxed HTML preview with zero remote calls', async () => {
  const cppAdapter = createRuntimeAdapter('cpp');
  const cppRes = await cppAdapter.execute({ code: 'int main() { return 0; }' });
  assert.equal(cppRes.ok, false);
  assert.ok(cppRes.experimentalNotice && cppRes.experimentalNotice.includes('Experimental'));
  assert.equal(cppAdapter.getStatus(), 'unavailable');

  const htmlAdapter = createRuntimeAdapter('html-css');
  const htmlRes = await htmlAdapter.execute({ code: '<p>Hello</p>' });
  assert.equal(htmlRes.ok, true);
  assert.match(htmlRes.htmlPreviewDoc ?? '', /^<!DOCTYPE html>/);
});
