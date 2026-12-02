---
name: tokencut-nextjs
description: Use when building or extending a Next.js (App Router, TypeScript) project with a coding agent to cut redundant reads and context bloat without lowering code quality.
version: 3.2.0
---

# TokenCut for Next.js

Goal: the fewest tokens that still give full understanding. Quality is never traded for savings.

## 1. Greenfield Structure
1. **Feature folders, colocated:** `src/features/<name>/` holds `components/`, `actions.ts`, `queries.ts`, `schema.ts`, `types.ts`, `*.test.ts`. `src/app/` holds thin routes only.
2. **Small files:** Under ~200 lines, split before ~300.
3. **No barrel files:** Direct imports via `@/` alias.
4. **Boundary-only Zod validation:** Server actions, route handlers, forms, webhooks. No zod for internal typed data.
5. **Strict TypeScript:** `strict`, `noUncheckedIndexedAccess`.
6. **Shared primitives:** Inspect `src/components/ui/` first before creating elements.

## 2. PROJECT.md (Single Index)
One file at repo root (~60-80 lines) containing Product, Stack, Features, Conventions, Decisions (D1, D2...), Status, and Commands.

## 3. Silent Verification & Zero-Echo Output
- Suppress verbose command outputs on success (`✔ Types OK`, `✔ Lint OK`).
- Zero-echo: Never paste full file rewrites into chat; link to files (`[page.tsx](file:///...)`).
- Run `/compact` after major milestones.
