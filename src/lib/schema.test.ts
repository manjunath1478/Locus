import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const sqlPath = path.resolve(
  process.cwd(),
  'supabase/migrations/001_initial_schema.sql',
);
const sql = readFileSync(sqlPath, 'utf8');

const EXPECTED_TABLES = [
  'profiles',
  'workspaces',
  'folders',
  'materials',
  'pdf_annotations',
  'batches',
  'batch_videos',
  'video_notes',
  'revision_queue',
  'tasks',
  'sticky_notes',
  'focus_sessions',
  'music_tracks',
  'tools_data',
];

const GIN_WORKSPACE_TABLES = [
  'folders',
  'materials',
  'batches',
  'video_notes',
  'revision_queue',
];

test('001_initial_schema.sql defines all 14 relational tables', () => {
  for (const table of EXPECTED_TABLES) {
    const pattern = new RegExp(
      `CREATE TABLE IF NOT EXISTS public\\.${table}\\b`,
      'i',
    );
    assert.match(sql, pattern, `Missing CREATE TABLE for public.${table}`);
  }
});

test('001_initial_schema.sql enables RLS and InitPlan (SELECT auth.uid()) policies on every table', () => {
  for (const table of EXPECTED_TABLES) {
    assert.match(
      sql,
      new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY;`, 'i'),
      `Missing ENABLE ROW LEVEL SECURITY for public.${table}`,
    );
  }

  // Profiles uses id = (SELECT auth.uid()), other 13 use user_id = (SELECT auth.uid())
  assert.match(sql, /USING\s*\(id\s*=\s*\(SELECT auth\.uid\(\)\)\)/i);
  const userOwnedPolicyMatches = sql.match(
    /USING\s*\(user_id\s*=\s*\(SELECT auth\.uid\(\)\)\)/gi,
  );
  assert.equal(
    userOwnedPolicyMatches?.length,
    13,
    'Expected InitPlan user_id RLS policy on all 13 user-owned tables',
  );
});

test('001_initial_schema.sql creates user_id indexes and GIN indexes on workspace_ids[]', () => {
  for (const table of EXPECTED_TABLES.filter((t) => t !== 'profiles')) {
    assert.match(
      sql,
      new RegExp(
        `CREATE INDEX IF NOT EXISTS idx_${table}_user_id ON public\\.${table}\\s*\\(user_id\\);`,
        'i',
      ),
      `Missing user_id index on public.${table}`,
    );
  }

  for (const table of GIN_WORKSPACE_TABLES) {
    assert.match(
      sql,
      new RegExp(
        `CREATE INDEX IF NOT EXISTS idx_${table}_workspace_ids ON public\\.${table} USING GIN \\(workspace_ids\\);`,
        'i',
      ),
      `Missing GIN workspace_ids index on public.${table}`,
    );
  }
});

test('001_initial_schema.sql configures private locus-media bucket and native Storage folder RLS', () => {
  assert.match(sql, /INSERT INTO storage\.buckets/i);
  assert.match(sql, /'locus-media'/);
  assert.match(sql, /52428800/);
  assert.match(
    sql,
    /\(storage\.foldername\(name\)\)\[1\]\s*=\s*\(SELECT auth\.uid\(\)::text\)/i,
  );
});

test('001_initial_schema.sql creates handle_new_user trigger seeding Upgrade Yourself, CIE, and Exam (active)', () => {
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.handle_new_user\(\)/i);
  assert.match(sql, /'Upgrade Yourself',\s*'upgrade-yourself'/);
  assert.match(sql, /'CIE',\s*'cie'/);
  assert.match(sql, /'Exam',\s*'exam'/);
  assert.match(sql, /SET active_workspace_id = v_exam_workspace_id/i);
  assert.match(
    sql,
    /CREATE TRIGGER on_auth_user_created\s+AFTER INSERT ON auth\.users/i,
  );
});

test('001_initial_schema.sql has balanced parentheses and dollar-quote blocks', () => {
  // Strip single-line comments and string literals before checking parenthesis balance
  const withoutComments = sql.replace(/--[^\n]*/g, '');
  const withoutStrings = withoutComments.replace(/'(?:''|[^'])*'/g, "''");

  let depth = 0;
  for (const ch of withoutStrings) {
    if (ch === '(') depth += 1;
    if (ch === ')') depth -= 1;
    assert.ok(depth >= 0, 'Unmatched closing parenthesis detected in SQL');
  }
  assert.equal(depth, 0, 'Unbalanced parentheses detected in SQL');

  const dollarQuotes = withoutComments.match(/\$\$/g) ?? [];
  assert.equal(
    dollarQuotes.length % 2,
    0,
    'Unbalanced $$ dollar-quoted block in SQL',
  );
});

test('music_tracks has NO workspace_id column (100% globally shared)', () => {
  const match = sql.match(
    /CREATE TABLE IF NOT EXISTS public\.music_tracks\s*\(([\s\S]*?)\);/i,
  );
  assert.ok(match, 'music_tracks CREATE TABLE block not found');
  assert.doesNotMatch(
    match[1] ?? '',
    /workspace_id/i,
    'music_tracks must remain globally shared without workspace_id',
  );
});

const librarySqlPath = path.resolve(
  process.cwd(),
  'supabase/migrations/002_library_pdf_studio.sql',
);
const librarySql = readFileSync(librarySqlPath, 'utf8');

const LIBRARY_TABLES = [
  'folders',
  'materials',
  'pdf_annotations',
  'revision_queue',
];

test('002_library_pdf_studio.sql defines all 4 Library & PDF Studio tables with constraints', () => {
  for (const table of LIBRARY_TABLES) {
    assert.match(
      librarySql,
      new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${table}\\b`, 'i'),
      `Missing CREATE TABLE for public.${table}`,
    );
  }
  assert.match(
    librarySql,
    /UNIQUE\s*\(user_id,\s*material_id,\s*page_number\)/i,
    'pdf_annotations must enforce UNIQUE (user_id, material_id, page_number)',
  );
  assert.match(
    librarySql,
    /CHECK\s*\(file_type IN \('note', 'pdf', 'video', 'audio', 'image', 'link'\)\)/i,
  );
  assert.match(
    librarySql,
    /CHECK\s*\(source_type IN \('video_note', 'pdf_highlight', 'manual'\)\)/i,
  );
  assert.match(
    librarySql,
    /CHECK\s*\(mastery_level >= 0 AND mastery_level <= 5\)/i,
  );
});

test('002_library_pdf_studio.sql defines GIN, composite indexes, InitPlan RLS, triggers, and locus-media bucket', () => {
  for (const table of LIBRARY_TABLES) {
    assert.match(
      librarySql,
      new RegExp(`ALTER TABLE public\\.${table} ENABLE ROW LEVEL SECURITY;`, 'i'),
    );
    assert.match(
      librarySql,
      new RegExp(
        `CREATE INDEX IF NOT EXISTS idx_${table}_user_id ON public\\.${table}\\s*\\(user_id\\);`,
        'i',
      ),
    );
  }

  for (const table of ['folders', 'materials', 'revision_queue']) {
    assert.match(
      librarySql,
      new RegExp(
        `CREATE INDEX IF NOT EXISTS idx_${table}_workspace_ids ON public\\.${table} USING GIN \\(workspace_ids\\);`,
        'i',
      ),
    );
  }

  assert.match(
    librarySql,
    /idx_folders_user_parent ON public\.folders\s*\(user_id, parent_id\)/i,
  );
  assert.match(
    librarySql,
    /idx_materials_user_folder_updated ON public\.materials\s*\(user_id, folder_id, updated_at DESC\)/i,
  );
  assert.match(
    librarySql,
    /idx_pdf_annotations_material_page ON public\.pdf_annotations\s*\(material_id, page_number\)/i,
  );
  assert.match(
    librarySql,
    /idx_revision_queue_user_due ON public\.revision_queue\s*\(user_id, is_resolved, next_review_at\)/i,
  );

  const policyMatches = librarySql.match(
    /USING\s*\(user_id\s*=\s*\(SELECT auth\.uid\(\)\)\)/gi,
  );
  assert.equal(policyMatches?.length, 4, 'Expected 4 InitPlan RLS policies');

  assert.match(librarySql, /'locus-media'/);
  assert.match(librarySql, /52428800/);
});

test('002_library_pdf_studio.sql has balanced parentheses and dollar-quote blocks', () => {
  const withoutComments = librarySql.replace(/--[^\n]*/g, '');
  const withoutStrings = withoutComments.replace(/'(?:''|[^'])*'/g, "''");

  let depth = 0;
  for (const ch of withoutStrings) {
    if (ch === '(') depth += 1;
    if (ch === ')') depth -= 1;
    assert.ok(depth >= 0, 'Unmatched closing parenthesis in 002 SQL');
  }
  assert.equal(depth, 0, 'Unbalanced parentheses in 002 SQL');

  const dollarQuotes = withoutComments.match(/\$\$/g) ?? [];
  assert.equal(dollarQuotes.length % 2, 0, 'Unbalanced $$ block in 002 SQL');
});

