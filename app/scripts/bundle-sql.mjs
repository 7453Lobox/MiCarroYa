#!/usr/bin/env node
/**
 * Genera `supabase/apply-all.sql` concatenando las migraciones en orden.
 *
 * Uso:
 *   node scripts/bundle-sql.mjs
 *
 * Sirve para aplicar el esquema completo en una sola pasada desde el
 * SQL Editor de Supabase (New query -> pegar -> Run).
 *
 * No edites `apply-all.sql` a mano: se regenera desde `supabase/migrations/`.
 */

import { readFile, writeFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const migrationsDir = path.join(root, 'supabase', 'migrations');
const output = path.join(root, 'supabase', 'apply-all.sql');

const files = (await readdir(migrationsDir))
  .filter((name) => /^\d{4}_.+\.sql$/.test(name))
  .sort();

if (files.length === 0) {
  console.error('[bundle-sql] No hay migraciones en supabase/migrations/');
  process.exit(1);
}

const parts = [
  '-- ============================================================================',
  '-- MiCarroYa - Esquema completo para Supabase',
  '--',
  '-- ARCHIVO GENERADO. No lo edites a mano:',
  '--   node scripts/bundle-sql.mjs',
  '--',
  '-- Uso: Supabase Dashboard -> SQL Editor -> New query -> pegar todo -> Run.',
  '-- Aplica las migraciones en este orden:',
  ...files.map((name, index) => `--   ${index + 1}. ${name}`),
  '--',
  '-- Tablas, tipos e indices usan IF NOT EXISTS; las policies de 0005 y 0006',
  '-- se crean una sola vez, asi que una segunda ejecucion fallara (esperado).',
  '-- ============================================================================',
  '',
];

for (const [index, name] of files.entries()) {
  const sql = (await readFile(path.join(migrationsDir, name), 'utf8')).trimEnd();
  parts.push(
    '',
    '-- ############################################################################',
    `-- # ${String(index + 1).padStart(2, '0')} / ${files.length} - ${name}`,
    '-- ############################################################################',
    '',
    sql,
    '',
  );
}

const content = parts.join('\n');
await writeFile(output, content, 'utf8');

const kb = (Buffer.byteLength(content, 'utf8') / 1024).toFixed(1);
console.log(`[bundle-sql] ${files.length} migraciones -> supabase/apply-all.sql (${kb} KB)`);
