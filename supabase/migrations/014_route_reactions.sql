-- ============================================================
-- 014_route_reactions.sql  —  Like / Banger replaces the 1–5 star rating
--
-- ADDITIVE: adds one column to user_route_data and fills it from the old star
-- ratings. The `rating` column is NOT changed or dropped: it stays as the
-- record of what people gave before, and as the revert path. Idempotent.
-- Atomic (begin/commit). Run in the Supabase SQL editor BEFORE the app version
-- that reads `reaction` goes live (that version selects the column, and a
-- select of a missing column fails the whole per-user load).
--
-- reaction:  0 = nothing, 1 = like, 2 = banger.
--   A banger includes a like (owner decision 2026-12-02), so it's one level
--   rather than two separate flags: "likes" on a route = rows with reaction >= 1,
--   "bangers" = rows with reaction = 2.
--
-- Conversion (owner decision 2026-12-02): 5★ → banger, 4★ → like, 1–3★ → nothing.
--   On 2026-12-02 that is 25 ratings from 3 climbers: 3 bangers, 10 likes, and
--   12 that become nothing.
--   Only rows still at reaction = 0 are filled, so re-running never overwrites
--   a reaction someone has since given in the app.
--
-- No RLS change: user_route_data's existing policies cover every column
-- (members read rows on their walls, each user writes their own).
--
-- ROLLBACK (the app version before this ignores the column entirely):
--   alter table user_route_data drop column if exists reaction;
-- ============================================================

begin;

alter table user_route_data add column if not exists reaction smallint not null default 0;

alter table user_route_data drop constraint if exists user_route_data_reaction_range;
alter table user_route_data add constraint user_route_data_reaction_range
  check (reaction between 0 and 2);

update user_route_data
   set reaction = case when rating >= 5 then 2 else 1 end
 where rating >= 4
   and reaction = 0;

commit;

-- Check (should show 3 bangers and 10 likes on 2026-12-02 data):
-- select reaction, count(*) from user_route_data group by reaction order by reaction;
