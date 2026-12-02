# CLAUDE.md — Operating Manual for Claude Code

## What This App Is
Climbing route logger for a private angle-adjustable climbing board (4.8m wide x 4.5m tall, 18-55 degrees). The owner is learning to code via vibe coding — explain decisions clearly and keep things approachable. Primary use is on a phone at the board, also used on laptop for setup.

### Social / Multi-User Model
Multiple users share one physical board. Any user can create routes, and all routes are visible to everyone — so you climb problems set by others with different styles, preferences, and abilities. This creates variety and pushes climbers outside their comfort zone (you can't just set what you're good at). Users can search/filter by setter to find favourite route-setters.

**What's per-user (private):**
- **Sent status** — each user tracks their own sends independently. Climber A may have sent a route while Climber B hasn't.
- **Like / Banger** — each user can like a route (thumb) or call it a banger (fire icon, not an emoji). A banger includes a like: one level per user, stored as `reaction` (0 none, 1 like, 2 banger). The route card shows the community counts (likes include bangers) and lights the icons you've given. Thumb toggles the like (un-liking drops a banger too); fire toggles the banger (un-firing keeps the like). These replaced the 1–5 star rating on 2026-12-02.
- **Playlists** — users create private playlists to organise routes for their sessions. Playlists can optionally be shared between users.
- **Sessions** — each user's session data (sends, attempts, angles climbed) is their own.

**What's shared (community):**
- **Routes** — visible to all users, but only the **creator can edit** the route (name, holds, grade, metadata).
- **Hold types, techniques, styles** — set by the route creator only. Other users can view this info but not change it.
- **Angle-grades** — shared across all users (e.g. "V4 at 30°, V5 at 35°").
- **Hold data** — one physical board, hold positions/metadata shared by all users.
- **Comments** — anyone can post on any route; everyone sees them. The route creator's name is highlighted yellow with a 'setter' pill. Admin can hard-delete; users can flag 'Neg' for admin review, or 'Like' with a thumb.

**Uploaded videos (private until published):**
- Any wall member can add a video to any route, after a per-video consent pop-up that also asks for the board angle it was climbed at. A new video is visible only to its uploader and that wall's admins. A wall admin can make it public to the wall's members, and undo that. Uploaders can delete their own; wall admins can delete any. The uploader or an admin can set or correct the angle later. YouTube links (`youtubeUrl`) are stored separately, but count as public videos for the route-card icon and the video filters.
- **Route-card camera icon** (`VideoBadge`): blue = public, yellow = private. Private wins on a route with both, so anything still to review stands out. Climbers see it for public videos and their own private ones; Admin mode sees it for every video on the wall.

## Tech Stack
- **React 18** + **Vite 6** — no router, no state library, single-page app with view state machine
- **Supabase** — auth (email/password), database (routes, sessions, playlists, hold data)
- **localStorage** — local cache layer, auto-migrated to Supabase on first login
- **Python 3** (Pillow + numpy) — hold detection script only (not part of the app runtime)
- **Hosted on Vercel** — auto-deploys from GitHub `main` branch
- **GitHub repo:** `paulvooght/Barn-Board` (public)

## Architecture

### View State Machine (App.jsx)
```
board → create        (route creation / editing with hold selection on board)
board → routes        (saved route list: playlists, filtering, sorting, shared playlists)
board → viewRoute     (view saved route on dimmed board; swipe carousel between routes)
board → sessions      (Sessions tab: climber card, heat map, history — behind beta toggle)
board → settings      (grade system, Hold Manager, board image, beta features, account)
board → sessionSummary (session recap after Stop Session)
sessions/settings → sessionEdit (edit a past session)
settings → setupBoard (Hold Manager — BoardSetupView)
settings → updateBoardImage (board image wizard — BoardImageUpdateView)
board → holdSelect / addHold / editHold (HoldEditorView — polygon + metadata editor)
```

### Hold Data — per-board (useCustomHolds.js)
**Current model (multi-wall 2b-ii):** each wall owns its FULL hold array in
`board_settings['holds_<boardId>']`. `useCustomHolds(user, boardId, seedFromLegacy)`
loads that one array — there is **no runtime base/override/custom merge any more**.
CRUD (add/update/delete/`saveAllHolds`) mutates the array and **preserves IDs
verbatim** (new holds get `custom_<ts>`; nothing is re-prefixed — the old
`replaceAllHolds` custom_-prefix behaviour is gone). localStorage caches per wall
under `barnboard_holds_<boardId>`.

**Legacy three layers — now The Barn's documented revert/seed, NOT the live path:**
1. `src/data/holds.json` — base holds, auto-detected by Python script (55 holds)
2. `board_settings['hold_overrides']` — edits/hides to base holds (live: all 55 hidden)
3. `board_settings['custom_holds']` — the 186 holds The Barn actually renders

`holds_<barnId>` was seeded as a **verbatim copy of `custom_holds`** (== effective
allHolds, since every base hold is hidden) by `005_holds_per_board.sql`. The legacy
keys are left intact as a revert path; if `holds_<barnId>` is ever missing, the hook
rebuilds the effective set from them (`seedFromLegacy`, **The Barn only** — a fresh
wall starts empty). Per-board boardRegion lives in `boards.specs.boardRegion`.

### Supabase Schema
| Table | PK | Content |
|-------|----------|---------|
| `routes` | `id` (text) | `user_id` (creator), `board_id` (which wall), `data` (route JSON, per-user fields stripped), timestamps |
| `user_route_data` | (`user_id`, `route_id`) | per-user `sent`, `flashed`, `attempted`, `reaction` (0/1/2 like/banger), `rating` (old 1–5 stars: no longer read or written, kept as history), `angle_sends[]`, `angle_flashes[]`, `angle_attempts[]`, `grade_suggestions` (jsonb), timestamps |
| `sessions` | `id` (text) | `user_id`, `board_id` (which wall), `data` (full session JSON), timestamps |
| `board_settings` | `key` (text) | `data` (JSON blob) — shared board config |
| `profiles` | `user_id` | `display_name` (globally unique), `is_admin`, timestamps |
| `route_comments` | `id` | `route_id`, `user_id`, `body`, `likes[]`, `flags[]`, timestamps |
| `shared_playlists` | `id` | `user_id`, `name`, `creator_name`, `route_ids[]`, timestamps |
| `boards` | `id` (uuid) | `name`, `slug`, `visibility` (public/private), `join_code`, `owner_id`, `specs` (jsonb — holds per-wall `boardRegion`), timestamps — **one row per wall** (multi-wall) |
| `board_members` | (`board_id`, `user_id`) | `role` (admin/member), `joined_at` — **wall membership** (multi-wall) |
| `route_videos` | `id` (uuid) | `route_id` (no FK), `board_id` (copied from the route by the server), `user_id`, `storage_path` (`<board_id>/<id>.<ext>`), `status` (uploading/ready), `is_public`, `angle` (nullable: older videos may have none), `consent_text`, `consented_at`, size/duration, timestamps — **read-only to clients; every write goes through a SECURITY DEFINER function** |

**Storage:** `board-images` bucket (public) — full + 800w/1200w/2000w variants per board image. `route-videos` bucket (**private**, 50 MB per file, video types only) — reached only through 1-hour signed URLs. Backups don't cover storage files, so a deleted video is gone for good.

**board_settings keys:**
- **Per-board (multi-wall 2b-ii):** `holds_${boardId}` (the wall's full hold array), `board_image_config_${boardId}` (the wall's image config)
- **Per-user:** `playlists_${userId}`
- **Legacy global singletons (kept as The Barn's revert path):** `hold_overrides`, `custom_holds`, `board_image_config`

**Schema is captured in `supabase/migrations/`:**
- `000_core_tables.sql` (backfill) — `routes`, `sessions`, `board_settings`, `user_route_data`, `shared_playlists`. **Structures AND RLS verified against live prod (2026-06-03)** — `000` mirrors production exactly (column types/defaults, policy names, roles, expressions). Numbered `000` so fresh rebuilds create base tables before later ALTERs. Re-check anytime with `scripts/dump_schema.sql`. Note: prod has **no FK constraints** and **no `user_id` indexes** — `000` reproduces that faithfully. *(Correction 2026-11-06: `routes.user_id` and `user_route_data.user_id` do have foreign keys in prod now; an insert with an unknown user is refused.)*
- `001_profiles.sql`, `002_route_comments.sql`, `003_user_route_data_angle_states.sql` — profiles, comments, and the `user_route_data` angle columns.
- `004_boards_multiwall.sql` — **multi-wall Phase 2a (applied to prod 2026-06-04):** `boards` + `board_members`, `board_id` on `routes`/`sessions` (backfilled to "The Barn" seed wall + set as column default), all existing users enrolled as members, permissive RLS on the new tables (tightened to tenant isolation in 2c).
- `005_holds_per_board.sql` — **multi-wall Phase 2b-ii (applied to prod 2026-06-05):** seeds The Barn's per-board keys (`holds_<barnId>` from `custom_holds` verbatim, `board_image_config_<barnId>`, `boards.specs.boardRegion`). Additive/non-destructive (old global keys kept as revert). Executable twin: `scripts/migrate_holds_to_board.mjs` (dry-run verifier + `--commit`).
- `006_yonder_board.sql` — **multi-wall Phase 2b-iii (applied to prod 2026-06-05):** stands up the **Yonder** wall — `boards` row (`275dfaa7-1df9-4fe7-8332-c2795eb9ebe7`, slug `yonder`, **public**, owner Paul) + `board_members` (Paul=admin, `claude-test`=member). Idempotent. Executable twin `scripts/seed_yonder.mjs` ALSO seeds Yonder's data (`holds_<id>` ← 108 detected holds, `boards.specs.boardRegion`); image via `publish_board_image.py --board yonder`.
- `007_board_membership_fns.sql` — **multi-wall Phase 2b-iv (applied to prod 2026-06-07):** 5 SECURITY DEFINER fns (`join_board_by_code`, `get_board_members`, `set_member_role`, `leave_board`, `set_board_visibility`) — each re-checks perms internally (admin-gated; last-admin guard). The privileged-write path; 2c-forward-compatible.
- `008_rls_tenant_isolation.sql` — **multi-wall Phase 2c (applied to prod 2026-06-08):** real per-wall tenant isolation + per-board admin enforcement. Adds `app_is_member`/`app_is_admin` helpers; routes/ratings → members-only reads, route admin → board admin (drops the hardcoded email), `board_settings` writes → board admin of the key, `board_members` self-join → public-only (private via the 007 code fn), `boards` → public-or-member read. Atomic (begin/commit) with a commented ROLLBACK block. Verified by `scripts/verify_2c_rls.mjs` (22/22). Backup `pre-2c`, rollback tag `v1.8-pre-multiwall-2c`.
- `011_route_videos.sql` — **route videos (applied to prod 2026-11-05):** `route_videos` table, private `route-videos` bucket + storage policies, and the write functions (`create_route_video`, `finish_route_video`, `set_route_video_public`, `delete_route_video_row`, `list_orphan_route_videos`, `route_videos_usage`). Uploads stop at 800 MB in total (`route_videos_cap_bytes()`) because going over the Free plan's 1 GB can restrict the whole project. The consent wording is checked here and must match `CONSENT_TEXT` in `src/utils/routeVideos.js`. Verified by `scripts/verify_route_videos.mjs` (60 checks). Rollback tag `v1.11-pre-route-videos`.
- `012_route_video_angle.sql` — **video angle (applied to prod 2026-11-06):** nullable `route_videos.angle` (0–90 sanity check; the app's slider holds the wall's real range), `create_route_video` gains `p_angle` (with a default, so phones on the previous app version keep uploading), `set_route_video_angle` for the uploader or a wall admin. Verified by `scripts/verify_route_videos.mjs` (74 checks). Rollback tag `v1.12-pre-video-angle`.
- `014_route_reactions.sql` — **like / banger (applied to prod 2026-12-02):** `user_route_data.reaction` smallint 0–2 (0 none, 1 like, 2 banger), filled from the old stars (5★ → banger, 4★ → like, 1–3★ → nothing: 3 bangers, 10 likes). `rating` is left untouched as history and the revert path. Must be live before an app version that selects `reaction`. Backup `pre-reactions`, rollback tag `v1.15-pre-reactions`.
- `scripts/dump_schema.sql` — paste into the Supabase SQL editor to dump live RLS/defaults/FKs/indexes for reconciliation (the parts OpenAPI can't expose).

### Supabase Sync Pattern
- **Immediate flush** on critical writes (save route, end session)
- **Debounced 1500ms** on non-critical changes
- **Realtime subscription** on the `routes` table (INSERT/UPDATE/DELETE) — instant cross-device route sync via `supabase.channel('routes-realtime')`
- **Tab visibility listener** — re-fetches all data when tab becomes visible (catch-all sync)
- **Offline pending-route queue** (`pendingRouteSync.js`) — localStorage-backed; a created route is queued before the network call and retried on load, tab-visibility, and the `online` event, so it can't vanish if the network blinks
- **First login migration** — moves localStorage data to Supabase automatically

### Data Access Layer (`src/lib/db.js`)
- **All Supabase TABLE access goes through `src/lib/db.js`.** Components/hooks never call `supabase.from(...)` directly — use `db.fetchRoutes()`, `db.upsertUserRouteData(...)`, `db.fetchComments(...)`, etc. Each helper is a thin 1:1 wrapper (same columns, conflict keys, payload) returning `{ data, error }`.
- **Why:** one home for column names + conflict keys, and the place a `board_id` filter gets added once for multi-wall (instead of ~35 call sites).
- **Exceptions (stay on `supabase` directly):** auth (`supabase.auth.*` in AuthView/Settings/App) and the realtime channel (`supabase.channel('routes-realtime')` in App). These aren't table access.
- **Rule:** when adding a new query, add a helper to `db.js` rather than calling `supabase.from(...)` in a component.

### Admin System
- `VITE_ADMIN_EMAIL` env var determines the admin user
- Only admin sees Hold Manager button in Settings
- Hold data (overrides + custom holds) is shared across all users (one physical board)
- Admin status is now sourced from `profiles.is_admin` (set manually via SQL after first signup). `VITE_ADMIN_EMAIL` remains as a bootstrap fallback so the first admin isn't locked out before promoting their profile row.
- **Admin enforcement (server-side, tightened in multi-wall 2c — migration `008`, applied 2026-06-08):**
  - **Routes:** editing/deleting *others'* routes = **board admin** of the route's `board_id` (`board_members.role='admin'`, via the `app_is_admin(uuid)` SECURITY DEFINER helper). The old hardcoded-`paul@thisisyonder.com` policy is **gone** — each wall's admin manages that wall.
  - **Comments:** delete still uses `profiles.is_admin` (a separate, global mechanism — comments aren't yet per-wall).
  - **`board_settings` (hold data + image config):** writes now require **board admin of the key's `<boardId>`** (any key ending in a board uuid → that board's admin; `playlists_<uid>` → that user; legacy globals → Barn admin). Reads stay authenticated. The old "any authenticated user can write" hole is closed.
  - **Client `isAdmin`** (comment moderation) now **defaults to `false`** when there's no `profiles.is_admin` flag and no `VITE_ADMIN_EMAIL` (no longer fails open). The Hold-Manager/image gate uses the per-wall `isActiveBoardAdmin` (role on the active wall).
  - Verified by `scripts/verify_2c_rls.mjs` (22/22, member/admin/non-member, no lockout).
  - **Route videos:** "admin" means **wall admin** (`app_is_admin(board_id)`), never `profiles.is_admin`, which isn't set on the owner's account. In the UI, seeing everyone's videos also needs Admin mode (`isVideoAdmin` = wall admin + `settings.adminMode`); the server doesn't look at that switch.

### Key Files
*Line counts are approximate (rounded) — kept loosely in sync, don't treat as exact.*

| File | Lines | Purpose |
|------|-------|---------|
| `src/App.jsx` | ~3040 | View state machine; route/session/playlist CRUD; per-user data & community grades; **all four sync paths** (immediate + debounce + realtime + offline queue). Also defines `ViewRouteHeader` (~680 lines), `NewAngleSuggestionRow`, `NavButton` inline. **Refactor target.** |
| `src/components/BoardView.jsx` | ~535 | Board image + SVG overlay + zoom/pan + route-view dimming |
| `src/components/BoardSetupView.jsx` | ~2450 | Hold Manager — Select/Draw/Copy tools, Boundaries/Hold-Info/Heatmap modes, undo/redo, lasso, copy-paste (Single/Multi/Shift stamping + ghost preview), vertex edit, **on-image rotate/scale handles** (single-select; replaced the sliders). **Most complex file.** |
| `src/components/BoardImageUpdateView.jsx` | ~1790 | Board-image wizard: upload → crop → align → fine-tune → confirm, with perspective warp |
| `src/components/HoldEditorView.jsx` | ~810 | Individual hold polygon + metadata editor |
| `src/components/HoldOverlay.jsx` | ~126 | SVG per-hold render for route view (outlines + labels) |
| `src/components/RouteList.jsx` | ~1085 | Routes list: a search box at the top (route name or setter), sort, filter (two-handle grade slider, angle-grades + video filters on one row, and Liked / Bangers chips under Advanced, one at a time); sort includes Popular (bangers, then likes), hide-sent, playlists + shared-playlist browse. Filters survive opening a route via `filterMemory`, a ref held in App, because this component unmounts while a route is open |
| `src/components/GradeRange.jsx` | ~37 | One-bar, two-handle grade slider: two stacked native range inputs. CSS in `App.css` |
| `src/components/VideoBadge.jsx` | ~29 | Camera badge for route cards and filters: blue public, yellow private |
| `src/components/RouteCard.jsx` | ~182 | Route card (grade, angle, 4-state send, like + banger buttons with counts, missing-hold indicator) |
| `src/components/RouteViewCard.jsx` | ~319 | Full viewRoute presentation for one route (used by the swipe carousel) |
| `src/components/RouteForm.jsx` | ~226 | Route create/edit form with auto hold-type collection |
| `src/components/SentCycleButton.jsx` | ~92 | 4-state send control: empty → tried → sent → flash |
| `src/components/Settings.jsx` | ~860 | Display name, grade system + chart, admin/climber mode, board specs, beta toggles, account (sign out, change password), session history |
| `src/components/SessionsView.jsx` | ~332 | Sessions tab orchestrator (period picker + climber card + heat map + cards) |
| `src/components/ClimberCard.jsx` | ~380 | Headline stats, strengths/weaknesses, climber-type, period deltas |
| `src/components/HoldHeatMap.jsx` | ~366 | Hold-usage heat-map overlay on the board image |
| `src/components/PeriodPicker.jsx` | ~255 | Session / week / month / all-time period selector |
| `src/components/UnfinishedBusinessCard.jsx` | ~208 | Routes tried but not yet sent |
| `src/components/SessionRoutesCard.jsx` | ~194 | Routes logged in one session (collapsible) |
| `src/components/SessionHistoryAccordion.jsx` | ~198 | Collapsible past-session list |
| `src/components/SessionSummary.jsx` | ~348 | Session recap after Stop Session |
| `src/components/SessionEditView.jsx` | ~886 | Edit a past session (sends, angles, times) |
| `src/components/CommentsSection.jsx` | ~315 | Comment thread on viewRoute — fetch, post, like, flag, admin-delete |
| `src/components/CommentItem.jsx` | ~292 | Single comment row — name/setter pill, like/flag/delete |
| `src/components/RouteVideos.jsx` | ~560 | "Videos (n)" dropdown on the route view and edit form — play, make public/private; Change angle and Delete sit in a "⋯" menu (`VideoMenu`). Each video's row leads with its angle and has no date, and no name on your own. Keeps loading / failed / empty as three separate states |
| `src/components/AddVideoButton.jsx` | ~280 | Record / choose sheet, 60-second check, consent pop-up with the angle slider (`AngleSlider`, also used by the Change angle editor). Portalled to `body` because the route carousel has a CSS transform |
| `src/components/VideoUploadPill.jsx` | ~110 | Floating upload status with Retry / Cancel |
| `src/components/VideoStorageSettings.jsx` | ~200 | Admin dropdown in Settings — storage gauge and clean-up of leftover videos |
| `src/components/GuidedCameraStep.jsx` | ~426 | Camera-guidance overlay for board-image capture |
| `src/components/AuthView.jsx` | ~88 | Email/password login + signup |
| `src/components/ModeSelector.jsx` | ~28 | Hold-selection mode buttons |
| `src/components/TagPicker.jsx` | ~42 | Multi-select tag picker with auto-highlight |
| `src/components/Icon.jsx` | ~37 | Inline SVG icon set |
| `src/hooks/useCustomHolds.js` | ~120 | Per-board hold array (`holds_<boardId>`) + Supabase sync; IDs preserved; legacy-rebuild fallback for The Barn |
| `src/hooks/useLocalStorage.js` | ~27 | localStorage-backed React state |
| `src/hooks/useUndoRedo.js` | ~106 | Undo/redo state snapshots (max 50) |
| `src/hooks/useVideoUploads.js` | ~330 | App-level upload queue, one job at a time: shrink → create row → resumable upload → finish. Mounted once in `App` so uploads survive swiping or leaving the route |
| `src/lib/supabase.js` | ~12 | Supabase client init + `ADMIN_EMAIL` export |
| `src/utils/constants.js` | ~195 | Grades, grade conversion, modes, colours, hold types, board specs, YouTube helpers, default board image |
| `src/utils/sessionStats.js` | ~701 | Pure stats engine for Sessions/Climber Card (periods, deltas, heat) |
| `src/utils/heatMap.js` | ~157 | Pure hold-usage counting for the heat map |
| `src/utils/polygonUtils.js` | ~272 | Polygon math — centroid, bbox, translate, rotate, hit-test |
| `src/utils/nameGenerator.js` | ~36 | Random route-name suggestions |
| `src/utils/pendingRouteSync.js` | ~67 | localStorage offline queue for unsynced routes |
| `src/utils/routeVideos.js` | ~430 | Consent text, limits, shrink on the phone (mediabunny: H.264, 720p, ~2 Mbps), resumable upload (tus). Both libraries load only when uploading; mediabunny is kept out of the service-worker precache |
| `src/data/holds.json` | — | Base hold positions + polygons + `boardRegion` |
| `scripts/detect_holds.py` | — | Python hold detection from board photo. Colour palette (cyan/yellow/purple/black **+ red/orange/green/blue/pink** for vivid walls) + per-component **watershed split** for touching holds. `--image` accepts a direct path (e.g. `board-assets/<slug>/x.jpg`); legacy white-bg auto-pick only when no `--image`. |
| `scripts/align_board_image.py` | — | Measures the camera homography between two board photos (SIFT+RANSAC). **Measuring instrument only — its warped image is a diagnostic, never published.** |
| `scripts/reproject_holds.py` | — | **Board-image protocol step 2.** Carries every hold polygon from the old photo's frame into the new one via the inverse camera homography. Exact, ID-preserving, no re-detection. Emits an `--update` file for `merge_board_holds.mjs`. |
| `scripts/merge_board_holds.mjs` | — | **The only sanctioned tool for mutating a live per-board hold array.** `--add` (append, duplicate-guarded) / `--update` (geometry-only, metadata preserved). Dry-run by default; `--commit` backs up first, writes, then re-fetches and re-verifies. Refuses to drop, rename or re-prefix an ID. |
| `scripts/diff_new_holds.py` | — | Illumination-invariant diff of old vs new board photo → NEW / CHANGED / INTERIOR / VANISHED regions + candidate polygons. Read-only. |
| `scripts/board_update.py` | — | **The one-command TWEAK entry point.** Shells out to the pieces above in order (backup → align → diff/RESET-check → reproject → apply → publish → gated guided re-outline → new-hold review → outline-fit scoring → report); checks every exit code; `--dry-run` for a genuinely read-only rehearsal. See "One-command board update" above. |
| `scripts/merge_holds.py` | — | ID-preserving merge of re-detected holds |
| `scripts/publish_board_image.py` | — | Upload image variants + write image config. **`--board <slug\|id>`** → per-board `board_image_config_<id>`, reads `board-assets/<slug>/`. Omit `--board` for the legacy global Barn flow (reads `public/`). |
| `scripts/migrate_holds_to_board.mjs` | — | 2b-ii migration: verify (dry-run) + `--commit` seed of per-board holds/image/boardRegion. Twin of `005_holds_per_board.sql`. |
| `scripts/seed_yonder.mjs` | — | 2b-iii: dry-run + `--commit` executor that stood Yonder up (board + members + `holds_<id>` + `boards.specs.boardRegion`). Twin of `006_yonder_board.sql`. |
| `board-assets/<slug>/` | — | **Per-wall source assets** (Yonder onward): raw + cropped photo, `holds_detected.json`, README. Outside `public/` (not bundled; images served from Supabase). The Barn's assets stay in `public/` + `holds.json`. |

### Board Image Coordinate System
- Hold positions (`cx`, `cy`) are **percentages within the BOARD AREA** (0-100), not the full image
- Board region within the photo: `boardRegion: { left, top, width, height }`. **Per-wall** (multi-wall 2b-ii+): lives in `boards.specs.boardRegion`, threaded by App.jsx as `activeBoardRegion` and **consumed as a `boardRegion` prop** by `BoardView`/`BoardSetupView`/`HoldEditorView`/`BoardImageUpdateView` (default `holds.json` for The Barn / pre-load). `holds.json.boardRegion` is the fallback only. ⚠️ `GuidedCameraStep` is NOT yet board-aware (region **and** `PHOTO_W/H` Barn-hardcoded — capture aid only). The image-update wizard perspective-warps a new photo to match the active wall's existing region.
- Conversion: `SVG_x = boardRegion.left% × imgW + (hold.cx / 100) × boardRegion.width% × imgW`
- SVG overlays use `viewBox="0 0 naturalWidth naturalHeight"`
- **BoardView** uses `preserveAspectRatio="none"` (image fills width)
- **BoardSetupView** uses `preserveAspectRatio="xMidYMin meet"` (image may be height-constrained on laptop — YMin aligns SVG to top matching image's flex-start alignment)
- Coordinate conversion uses `svg.getScreenCTM().inverse()` for accuracy across zoom/pan

## Data Shapes

### Route (shared — stored in `routes` table)
```json
{
  "id": "timestamp", "name": "", "grade": "V3", "angle": 30,
  "setter": "", "creatorId": "user_id", "youtubeUrl": "",
  "holds": { "holdId": "start|hand|foot|handOnly|finish" },
  "holdSnapshots": { "holdId": { "cx", "cy", "polygon", "w_pct", "h_pct", "r", "color", "holdTypes" } },
  "holdTypes": ["Jugs"], "techniques": ["Heel hooks"], "styles": ["Power"],
  "angleGrades": [{ "angle": 30, "grade": "V4" }],
  "createdAt": "ISO", "updatedAt": "ISO"
}
```
*Only the creator (matched by `creatorId`) can edit the route.*
*`grade` and `angleGrades[].grade` are saved as the setter chose them, in either V or Font. `settings.gradeSystem` only changes what's shown: App gives screens a converted copy (`routeForDisplay`) and writes from the saved `routes`. Never save a value from a converted copy.*

### Per-User Route Data (one row per user per route — `user_route_data` table)
```json
{
  "sent": false, "flashed": false, "attempted": false,
  "reaction": 0,
  "angleSends": [30], "angleFlashes": [], "angleAttempts": [30],
  "gradeSuggestions": { "headline": "V4", "angles": { "30": "V4" } }
}
```
*All per-user. Send state is a 4-state cycle (empty → tried → sent → flash), tracked both route-wide (`sent`/`flashed`/`attempted`) and per-angle (`angleSends`/`angleFlashes`/`angleAttempts`). The route card shows **community like/banger counts** and **community-consensus** grade (derived in App.jsx from everyone's `gradeSuggestions`, re-normalised to the viewer's grade system).*
```

### Hold
```json
{
  "id": "hold_1|custom_123", "cx": 50, "cy": 30,
  "w_pct": 5, "h_pct": 3, "r": 0,
  "polygon": [[x, y], ...],
  "color": "cyan", "confidence": "high",
  "name": "", "holdTypes": ["Crimp"], "positivity": 0, "material": "Wood"
}
```

### Session
```json
{
  "id": "timestamp", "startTime": "ISO", "endTime": "ISO",
  "boardAngle": 30,
  "sends": [{ "routeId": "", "angle": 30, "grade": "V3", "time": "ISO" }],
  "routesAttempted": ["id"], "routesCreated": ["id"], "anglesClimbed": [30, 35]
}
```

## Selection Modes (Route Creation)
| Mode | Color | Purpose |
|------|-------|---------|
| `start` | `#34d399` green | Starting hold |
| `hand` | `#22d3ee` cyan | Regular hand hold |
| `foot` | `#fbbf24` yellow | Foot-only hold |
| `handOnly` | `#c084fc` purple | Hand-only hold |
| `finish` | `#f87171` red | Finish/top hold |

## Style Guide
- **Peach background** `#FFAB94`, white cards, dark text `#1A0A00`
- **Accent blue** `#0047FF`
- **Fonts:** DM Sans (body), **Kodchasan** (headings) — both **self-hosted** via `@fontsource` (imported in `src/main.jsx`), bundled + service-worker precached. No Google Fonts round-trip, no flash-of-fallback after first load. Use the CSS vars `var(--font-body)` / `var(--font-heading)` (defined in `src/App.css`), not hardcoded family strings.
- **Mobile-first** — max-width 480px, primary use on phone
- Warm industrial aesthetic, minimal chrome, high information density
- Hold overlays: 10px stroke width for visibility
- Route view: dimmed board with full-intensity hold cutouts via SVG mask
- Hold Manager: green outlines (high confidence), red dashed (medium confidence)

## Coding Rules

### Touch vs Mouse (CRITICAL — DO NOT CHANGE)
- All interactive SVG surfaces handle touch and mouse **separately**
- `lastTouchTimeRef` pattern: stamp `Date.now()` on touchstart, ignore mouse within 500ms
- Use refs (`closedRef`, etc.) for state in event handlers — React closures go stale
- Vertex `onTouchStart` must ALWAYS `e.stopPropagation()`
- Track touch vertex drag via `touch.identifier` (not `setPointerCapture`)

### SVG Coordinate Conversion (CRITICAL — DO NOT CHANGE)
- **BoardView** (route creation/viewing): uses `getScreenCTM().inverse()` — no CSS zoom transform, so CTM is accurate
- **BoardSetupView** (Hold Manager): uses `getBoundingClientRect()` + manual letterbox math — because `getScreenCTM()` doesn't reliably include CSS `transform: scale()` on non-SVG ancestors in iOS Safari
- The letterbox math accounts for `preserveAspectRatio="xMidYMin meet"`: compute `uniformScale = min(rect.w/vbW, rect.h/vbH)`, then `xOffset` for xMid centering and `yOffset=0` for YMin
- `getSvgScale()` helper in BoardSetupView returns screen-pixels-per-SVG-unit using the same approach
- Pixel-distance checks: use `getSvgScale()` in BoardSetupView, `getScreenCTM().a` in BoardView

### Route View Dimming
- SVG mask: white base (full dim) + black polygon cutouts for selected holds
- Dimming rect: `fill="black"` + `opacity="0.5"` + `mask="url(#holdMask)"`

### Zoom/Pan
- CSS `transform: translate(x,y) scale(s)` on wrapper div
- State in both React state and refs (for event handlers)
- Mouse wheel: three-tier dampening (deltaY <10 gentle, <50 moderate, >=50 normal)
- Single-finger pan only when zoomed > 1x

### Copy/Paste (BoardSetupView)
- `_origPoly` stored on hold during paste → rotate always from original (prevents drift)
- `_pasteCx`, `_pasteCy` track placement — cleaned up on Done

## Environment Variables
```
VITE_SUPABASE_URL=https://xxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...
VITE_ADMIN_EMAIL=user@email.com
```
Set in **Vercel project settings** for production AND `.env.local` for local dev.

### Optional: dev autologin for UI verification
The app supports a dev-only autologin so Claude (or any developer) can run preview-based UI tests without manually signing in past the Supabase auth screen. Add these to `.env.local` (NEVER to Vercel — they're hard-disabled in production by `import.meta.env.DEV`):
```
VITE_DEV_AUTOLOGIN=true
VITE_DEV_AUTOLOGIN_EMAIL=claude-test@…   # a dedicated test user
VITE_DEV_AUTOLOGIN_PASSWORD=…
```
Implementation lives in `src/App.jsx` (auth `useEffect`). One-time setup: create a dedicated test user in Supabase (Auth → Users → Add user → tick "Auto Confirm User"), then add the three vars above.

**For Claude doing UI verification in a worktree:** `.env.local` is gitignored, so a fresh worktree won't have it. Copy from the main repo: `cp /path/to/main/repo/.env.local /path/to/worktree/.env.local`. Vite reads env vars at startup, so restart `npm run dev` after copying.

## Running & Deploying
```bash
npm install
npm run dev              # Local dev at http://localhost:5173
git push origin main     # Auto-deploys to Vercel
```

## Board Image Updates & Hold Detection (CRITICAL — READ BEFORE TOUCHING HOLDS)

### Why This Matters
Routes reference holds by ID (`hold_1`, `hold_5`, etc.). If hold IDs change or scramble, **every existing route silently breaks** — holds render in wrong positions. This is the most destructive thing that can happen to the app's data.

### The Danger
`detect_holds.py` assigns IDs sequentially by sorted position (`hold_1`, `hold_2`, ...). If the board photo changes — even slightly — and new holds are detected between existing ones, **every ID after the insertion point shifts**. `hold_5` becomes a completely different physical hold. All routes referencing the old `hold_5` now point to the wrong place.

### THE BOARD PHOTO IS THE TRUTH — NEVER DISTORT IT
**Owner rule (2026-09-09, non-negotiable): never warp, distort or re-project the board
photo to make old hold outlines line up. Move the HOLDS to fit the photo.**

Every new photo is shot from a slightly different camera position (V7→V8 measured
4–42 px). There are two ways to reconcile that, and only one is allowed:

| | verdict |
|---|---|
| Warp the PHOTO into the old photo's frame so hold records can stay put | ❌ **Rejected.** Tried on V8; the owner looked at the deployed board and rejected it. The photo is what you look at every session — "safe for the database" is not the same as "right for the app". |
| Move the HOLD OUTLINES into the new photo's frame, IDs untouched | ✅ **The protocol.** |

`scripts/align_board_image.py` is now a **measuring instrument only** — run it to obtain
the homography. Its warped-image output is a diagnostic, never a deliverable.

### ⚠️ TWEAK vs RESET — two different events, only one is built
Every board-image update is either a **TWEAK** (same set, a few holds changed → routes MUST
survive → preserve IDs) or a **RESET** (wall stripped and re-set → old routes retired).
**Only TWEAK is built** (below). **RESET is spec'd but NOT implemented — see
`docs/RESET_PROCESS_SPEC.md`. Read it before ever re-setting a wall that has routes.**
Doing a RESET with today's tools either leaves every route pointing at holds that are no
longer on the wall, or — if someone deletes the old holds to tidy up — breaks every route
silently. Never auto-decide which one is happening; the admin chooses explicitly.

### Safe Workflow: Board Image Update — TWEAK (live per-board holds)
This is the path for a wall whose holds live in `board_settings['holds_<boardId>']`
(The Barn, Yonder — i.e. everything real). Never overwrite `holds.json`.

```bash
# Step 0: ALWAYS back up + tag first
node --env-file=.env.local scripts/backup_tables.mjs pre-<label>
git tag -a v1.x-pre-<label> -m "..." && git push origin v1.x-pre-<label>

# Step 1: MEASURE the camera move between the published photo and the new one
python3 scripts/align_board_image.py \
    --reference board-assets/<slug>/<published>.jpg \
    --new       board-assets/<slug>/<new>_raw.jpg \
    --output    /tmp/_diagnostic_only.jpg          # discard this image

# Step 2: Carry every hold outline into the NEW photo's frame (exact, ID-preserving)
python3 scripts/reproject_holds.py \
    --holds <snapshot>.json --align <new>.jpg.align.json \
    --new-image board-assets/<slug>/<new>_raw.jpg \
    --output _holds_reprojected.json --overlay _review.jpg

# Step 3: Apply — dry-run first, then --commit (invariant-checked)
node --env-file=.env.local scripts/merge_board_holds.mjs --board <slug> \
    --update _holds_reprojected.json          # add --commit when the report looks right

# Step 4: Publish the RAW, UNDISTORTED camera file
python3 scripts/publish_board_image.py <new> --board <slug>

# Step 5: Find what physically changed, then fine-tune
python3 scripts/diff_new_holds.py --reference <old>.jpg --aligned <aligned>.jpg --board <slug>
node --env-file=.env.local scripts/merge_board_holds.mjs --board <slug> --add <candidates>.json
```

**Use the homography, not re-detection + nearest-neighbour matching.** The camera move is a
single global transform, so reprojection is exact; re-detection guesses outlines *and* then
guesses the pairing, and discards hand-tuned polygons.

**Expect "records ahead of the camera".** Holds mounted and outlined in Hold Manager *after*
the last photo was taken have approximate outlines drawn over bare plywood. They are NOT new
holds — they already have IDs. Re-outline them with `--update`; never add duplicates. Spot
them by comparing edge energy inside each polygon between the old and new photo (a big
increase = a hold appeared under an existing record), and cross-check the ID's epoch-ms
timestamp against the old photo's date.

⚠️ **`scripts/merge_holds.py` is LEGACY** — it operates on the `hold_N` base-hold model in
`src/data/holds.json` only. It excludes `custom_*` IDs, and every live per-board hold is
`custom_*`, so on real data it would silently discard **all** of them. It now refuses to run
in that situation. Live hold arrays go through `scripts/merge_board_holds.mjs`.

Step 4 uploads all four image sizes (full + 800w/1200w/2000w responsive variants) to the `board-images` Supabase storage bucket, then upserts `board_settings` with `key='board_image_config'`. This is the same config the in-app wizard writes, so both code-based and wizard-based updates flow through a single source of truth — whichever ran last wins. The app picks up the new image on next load or tab switch.

**`SUPABASE_SERVICE_ROLE_KEY` must be set in `.env.local`** (not in Vercel). The service-role key is required because storage uploads and direct `board_settings` writes bypass RLS. Find it in the Supabase dashboard under Project Settings → API. The app itself uses the anon key (`VITE_SUPABASE_ANON_KEY`) — the service-role key is for local developer scripts only and must never be committed or exposed in production.

The merge script:
1. **Spatially matches** each new detection to the nearest existing hold (within 5% distance threshold)
2. **Matched holds**: keeps the OLD ID, optionally updates position/polygon if the new detection is more accurate
3. **Unmatched new holds**: assigned new sequential IDs continuing from the highest existing number (e.g., `hold_44`, `hold_45`)
4. **Unmatched old holds**: flagged as "possibly removed from board" but NOT deleted (routes may still reference them)
5. Outputs a merge report showing what matched, what's new, what's orphaned

### One-command board update
When the owner says something like *"I've dropped in a new pic for a board update / tweak"*,
the correct response is to run the single command below for the relevant wall — **no design
conversation needed.** `scripts/board_update.py` runs the whole TWEAK chain above unattended:
backup → measure the camera move → diff old-vs-new (also the TWEAK-vs-RESET check, run before
any write) → reproject hold outlines (IDs preserved) → apply → publish the raw photo → guided
re-outline, gated to holds where two methods agree → new-hold candidates written for review
(never auto-added) → outline-fit scoring → a final report. It checks the exit code of every
step and stops on the first failure; it refuses to proceed (pointing at
`docs/RESET_PROCESS_SPEC.md`) if the photo looks like the wall was reset rather than tweaked.
After it finishes, report its printed summary to the owner and hand over the review images plus
`board-assets/<slug>/_update_report.md` — don't re-derive any of that by hand.

```bash
python3 scripts/board_update.py --board <slug> --image <path/to/new_raw.jpg>
python3 scripts/board_update.py --board <slug>              # auto-detect the new photo
python3 scripts/board_update.py --board <slug> --dry-run    # read-only rehearsal, writes nothing
```

### NEVER Do These
- ❌ Run `detect_holds.py` and let it overwrite `holds.json` directly
- ❌ Use "Reset All" in Hold Manager when routes exist (wipes all IDs)
- ❌ Use `replaceAllHolds()` — it converts all IDs to `custom_` prefix, breaking route references
- ❌ Manually renumber hold IDs
- ❌ Delete holds that existing routes reference

### Safe Operations
- ✅ Add new holds via Hold Manager (gets `custom_` + timestamp ID — unique, never collides)
- ✅ Edit hold position/polygon in Hold Manager (keeps same ID)
- ✅ Use merge script after re-detection (preserves IDs)
- ✅ Hide holds via overrides (`hidden: true`) — reversible

### Re-detecting Holds (Raw Detection Only)
```bash
pip install Pillow numpy opencv-python-headless requests
python3 scripts/detect_holds.py    # Writes to holds_new.json (NOT holds.json)
```

## Development Workflow

**3-phase single-session system: Opus designs, orchestrates Sonnet subagents, and reviews — all in one Code tab session.**

Subagents run in isolated contexts. Only short summaries return to Opus, keeping the parent session lean. The heavy work (file reads, edits, builds) happens in disposable subagent contexts.

**Phase announcements (REQUIRED):** At the start of each phase, announce it clearly so the user always knows where they are:
- `## Phase 1: Design` — when beginning design discussion
- `## Phase 2: Execution` — when launching the first subagent
- `## Phase 3: Review` — when beginning the review after all subagents complete

### When to skip Opus (go straight to Sonnet)
| Task | Use |
|---|---|
| Typo, colour change, single CSS tweak | Sonnet directly |
| Single-component change describable in one sentence | Sonnet directly |
| Bug with known cause and file | Sonnet directly |
| Multi-file feature, anything with design decisions | Full 3-phase workflow |
| Bug with unknown root cause | Opus + systematic debugging |

### Phase 1: Design Intent (Opus)
Before any code is written, bring the feature to an Opus Code session.

- Read CLAUDE.md and CURRENT_STATE.md for full context
- Ask clarifying questions to surface what's actually wanted
- Present 2-3 design options with tradeoffs
- Get explicit sign-off on the chosen approach
- **Output:** An approved design with a precise task list (file paths, verification steps)

### Phase 2: Orchestrated Execution (Opus → Sonnet subagents)
After approval, Opus orchestrates execution without leaving the session.

- Opus spawns sequential Sonnet subagents via `Agent(model: "sonnet")`, one per task
- Each subagent prompt includes: the task spec, relevant file paths, and CLAUDE.md coding rules
- Opus reviews each subagent's result before spawning the next — adapts remaining tasks if needed
- Task boundaries are decided by **cognitive scope** (can the subagent hold the whole task?), not by counting changes. Tightly coupled changes stay together.
- Each subagent commits and pushes on completion
- After all tasks complete, Opus appends a timestamped entry to CURRENT_STATE.md's **Recent Changes** section

**Subagent prompt template:**
> Read CLAUDE.md and CURRENT_STATE.md. You are in BUILDER mode.
> **Task:** [specific task description]
> **Files:** [file paths to read/modify]
> **Constraints:** [what NOT to change]
> **Verification:** [how to confirm it works]
> After completing: run `npm run build`, then `git add`, `git commit`, and `git push origin main`. A task is NOT done until the push succeeds.

**BUILDER RULES (for subagents):**
- Stay strictly within task scope. Note concerns rather than redesigning.
- After completing and verifying `npm run build`, **always commit AND push to `main`**. Vercel auto-deploys from `main` — local-only commits are invisible to the user. A task is NOT complete until `git push` succeeds.
- If something seems like a design problem (not a code bug), stop and report back to Opus rather than hacking around it.

### Phase 3: Review & Synthesis (Opus)
Still in the same session, after all subagents complete. Announce `## Phase 3: Review` then:

- Read the updated CURRENT_STATE.md
- Check for drift, contradictions, or fragilities introduced
- Integrate Recent Changes entries into the proper CURRENT_STATE.md sections
- Confirm the picture is coherent
- **Report to the user** with a brief summary: which files were changed, what was done, and any concerns. Keep it scannable — a few bullet points, not paragraphs.

### Debug Protocol (for subagents)
When something isn't working:
1. **Stop.** Do not try a fix yet.
2. State the root cause hypothesis in one sentence.
3. Identify what evidence would confirm or disprove it.
4. Only then implement a fix, with evidence it's resolved.
5. After 3 failed attempts, **stop and report back** — do not keep guessing.
6. If the issue appears to be a **design problem** (not just a code bug), escalate to Opus: "This needs design review" — do not hack around a flawed approach.

---

## Things That Must Not Change Casually
- **Hold IDs** — routes reference holds by ID. Changing/scrambling IDs breaks all routes. See "Board Image Updates" section.
- Three-layer hold data architecture (JSON → overrides → custom)
- SVG coordinate system (percentage-based within board area)
- Touch event handling in BoardSetupView / HoldEditorView
- `closedRef` / `lastTouchTimeRef` / `vertexDragActive` ref patterns
- Hold polygon format (`[[x_pct, y_pct], ...]` as % of board area)
- Coordinate conversion approach per component (getScreenCTM in BoardView, getBoundingClientRect+letterbox in BoardSetupView)
- Route view dimming mask pattern
- Copy/paste `_origPoly` / `_pasteCx` / `_pasteCy` pattern
- Trackpad zoom dampening tiers
- `preserveAspectRatio="xMidYMin meet"` in BoardSetupView (not xMidYMid — causes vertical offset)
- Supabase sync flush timing (immediate on save, debounced otherwise)
- Tab visibility re-fetch (multi-device sync mechanism)

## Common Pitfalls
- **Synthesized mouse on mobile** — browsers fire mouse events ~300ms after touch. Guard with `isSynthesizedMouse()`.
- **Stale closures** — `useState` values go stale in event handlers. Use refs.
- **SVG coordinates in BoardView** — use `getScreenCTM().inverse()` (no CSS zoom transform). **In BoardSetupView** — use `getBoundingClientRect()` + letterbox math (CSS zoom breaks `getScreenCTM()` on iOS Safari).
- **BoardSetupView preserveAspectRatio** — must be `xMidYMin meet` (not `xMidYMid`). Image is top-aligned (flex-start), SVG must match.
- **Draw close detection** — use pixel-distance via getScreenCTM scale, not board-percentage.
- **Copy/paste rotation drift** — always rotate from `_origPoly`, not current polygon.
- **Multi-device sync** — data re-fetched on tab visibility change, not real-time. Must switch tabs or refresh.
- **Board photo shadows** — detection picks up edge shadows. Filter by position and area.
- **Touch targets** — minimum 44px equivalent for mobile.
- **Grades on screens are converted** — `displayRoutes` and `routeForDisplay` are for showing only. Writing from them would rewrite other people's saved grades in the viewer's system.
- **Hold ID stability** — NEVER re-run detection and overwrite holds.json directly. IDs are sequential by position — adding holds between existing ones scrambles every ID after the insertion. Use `merge_holds.py` to preserve IDs. See "Board Image Updates" section.
