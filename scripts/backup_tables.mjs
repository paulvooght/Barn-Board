// backup_tables.mjs — dump all data tables to local JSON (a free restore point).
//
// Why: the Supabase project is on the Free plan (no scheduled backups / PITR),
// so this is our manual safety net before running migrations.
//
// Usage:  node --env-file=.env.local scripts/backup_tables.mjs
//   Reads VITE_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY from .env.local.
//   Writes backups/<label>-<timestamp>/<table>.json  (backups/ is gitignored).
//
// Read-only (SELECT *). Paginates so it captures tables with >1000 rows.

import { createClient } from '@supabase/supabase-js';
import { mkdirSync, writeFileSync } from 'fs';

const url = process.env.VITE_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Missing VITE_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY (run with --env-file=.env.local)');
  process.exit(1);
}

const label = process.argv[2] || 'backup';
const TABLES = ['routes', 'sessions', 'user_route_data', 'board_settings', 'profiles', 'route_comments', 'shared_playlists', 'boards', 'board_members', 'route_videos'];

const supabase = createClient(url, key, { auth: { persistSession: false } });
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const dir = `backups/${label}-${stamp}`;
mkdirSync(dir, { recursive: true });

let grandTotal = 0;
let hadError = false;
for (const table of TABLES) {
  const rows = [];
  let from = 0;
  const page = 1000;
  while (true) {
    const { data, error } = await supabase.from(table).select('*').range(from, from + page - 1);
    if (error) { console.error(`  ${table}: ERROR — ${error.message}`); hadError = true; break; }
    rows.push(...data);
    if (data.length < page) break;
    from += page;
  }
  writeFileSync(`${dir}/${table}.json`, JSON.stringify(rows, null, 2));
  console.log(`  ${table.padEnd(18)} ${rows.length} rows`);
  grandTotal += rows.length;
}

// Login accounts (auth.users) aren't a normal table, so the loop above can't
// read them. Without this list, every user_id in the backup would be an
// unknown number if the project were ever lost. It holds emails and account
// details only: passwords are never included, so a restore means everyone
// resets their password.
{
  const users = [];
  let page = 1;
  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) { console.error(`  auth_users: ERROR — ${error.message}`); hadError = true; break; }
    users.push(...data.users.map(u => ({
      id: u.id, email: u.email, created_at: u.created_at,
      last_sign_in_at: u.last_sign_in_at, email_confirmed_at: u.email_confirmed_at,
      user_metadata: u.user_metadata,
    })));
    if (data.users.length < 1000) break;
    page += 1;
  }
  writeFileSync(`${dir}/auth_users.json`, JSON.stringify(users, null, 2));
  console.log(`  ${'auth_users'.padEnd(18)} ${users.length} rows`);
  grandTotal += users.length;
}

console.log(`\n${hadError ? '⚠ completed WITH ERRORS' : '✓ backup complete'} → ${dir}  (${grandTotal} rows total)`);
process.exit(hadError ? 1 : 0);
