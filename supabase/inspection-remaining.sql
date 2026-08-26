-- ═══════════════════════════════════════════════════════════════════════════
-- LUNA MANAGEMENT — REMAINING INSPECTION (Phase 2 pre-flight, part 2)
-- 100% READ-ONLY. Supabase Dashboard → SQL Editor → paste → Run.
-- Export EACH result tab as CSV (like you did for the functions) and drop
-- the files into the workspace folder  luna-management/supabase/results/
-- ═══════════════════════════════════════════════════════════════════════════

-- ── A. Tables & columns ─────────────────────────────────────────────────────
select c.table_name,
       c.ordinal_position as pos,
       c.column_name,
       c.data_type,
       c.udt_name,
       c.character_maximum_length as max_len,
       c.is_nullable,
       c.column_default
from information_schema.columns c
join information_schema.tables t
  on t.table_schema = c.table_schema
 and t.table_name   = c.table_name
where c.table_schema = 'public'
  and t.table_type   = 'BASE TABLE'
order by c.table_name, c.ordinal_position;

-- ── B. Constraints (PK / FK / CHECK — allowed status & payment values!) ─────
select tc.table_name,
       tc.constraint_type,
       tc.constraint_name,
       kcu.column_name,
       ccu.table_name  as references_table,
       ccu.column_name as references_column,
       cc.check_clause
from information_schema.table_constraints tc
left join information_schema.key_column_usage kcu
       on tc.constraint_name   = kcu.constraint_name
      and tc.constraint_schema = kcu.constraint_schema
left join information_schema.constraint_column_usage ccu
       on tc.constraint_name   = ccu.constraint_name
      and tc.constraint_schema = ccu.constraint_schema
left join information_schema.check_constraints cc
       on tc.constraint_name   = cc.constraint_name
      and tc.constraint_schema = cc.constraint_schema
where tc.table_schema = 'public'
order by tc.table_name, tc.constraint_type, tc.constraint_name;

-- ── C. Row Level Security status ────────────────────────────────────────────
select c.relname             as table_name,
       c.relrowsecurity      as rls_enabled,
       c.relforcerowsecurity as rls_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relkind = 'r'
order by c.relname;

-- ── D. RLS policies (INCLUDING storage.objects — photo upload rules) ────────
select schemaname, tablename, policyname, permissive, roles, cmd,
       qual, with_check
from pg_policies
where schemaname in ('public', 'storage')
order by schemaname, tablename, policyname;

-- ── E. Storage buckets (photo bucket name, public/private, limits) ──────────
select id, name, public,
       file_size_limit, allowed_mime_types, created_at
from storage.buckets
order by created_at;

-- ── F. Enum types (skip if empty) ───────────────────────────────────────────
select t.typname   as enum_name,
       e.enumlabel as value
from pg_type t
join pg_enum e      on e.enumtypid = t.oid
join pg_namespace n on n.oid = t.typnamespace
where n.nspname = 'public'
order by t.typname, e.enumsortorder;
