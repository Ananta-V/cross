---
name: supabase-mcp
description: Use when a task touches the Supabase database, auth, RLS policies, migrations or generated types, or when using the Supabase MCP tools.
version: 1.0.0
---

# Supabase MCP Protocol

## 1. Phase 1: Rapid Dev / Prototyping (Speed First)
- Enable RLS on every table: `ALTER TABLE <table> ENABLE ROW LEVEL SECURITY;`.
- Add temporary permissive policy to bypass auth friction during prototyping:
  `CREATE POLICY "dev_open_access" ON <table> FOR ALL USING (true) WITH CHECK (true);`

## 2. Phase 2: Production Hardening
When prompted with "Phase 2":
1. Drop `"dev_open_access"`.
2. Implement granular `(select auth.uid())` per-operation policies.
3. Run security advisors: `get_advisors`.
4. Regenerate TypeScript types: `supabase gen types typescript`.

## 3. Cheap Queries
No `select *` on full tables. Query counts, distinct values, or single rows with `limit`.
