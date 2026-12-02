# Workflows

## Supabase Keepalive (`keepalive.yml`)

The free Supabase plan auto-pauses a project after about 7 days with no API
activity — that takes the whole app down. This workflow writes to the database
every day to keep it from going idle, and fails loudly (GitHub emails the repo
owner) if the ping doesn't get a real response, so it also acts as an
early-warning monitor.

⚠️ **Reading wasn't enough.** On 2026-12-02 the project was paused for "7 days
of inactivity" even though every read succeeded (HTTP 200, last on Nov 29).
Since then the job runs **daily** and calls `keepalive_ping()` (migration
`013_keepalive_heartbeat.sql`), which writes one heartbeat row. Only Supabase
knows exactly what counts as activity, so this is the best signal we can send,
not a guarantee. Backups run weekly on the owner's Mac
(`scripts/install_weekly_backup.sh`), not here: the repo is public.

It needs two repository secrets to run. To add them:

1. Go to the GitHub repo → **Settings** → **Secrets and variables** → **Actions**
2. Click **New repository secret**
3. Add a secret named `SUPABASE_URL` with the project's URL
4. Click **New repository secret** again, add one named `SUPABASE_ANON_KEY`
   with the project's anon key

Both values are in the Supabase dashboard under **Project Settings → API**.
`SUPABASE_URL` also already appears locally as `VITE_SUPABASE_URL` in `.env.local`.

The anon key is the public/publishable key — the same one already shipped in
the browser bundle, so it's safe to store here. **Never** use the
service-role key for this (or put it in the repo/GitHub at all) — it bypasses
all database security rules.
