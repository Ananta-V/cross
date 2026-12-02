---
name: context7
description: Use when writing or debugging code that depends on a library, framework or SDK API (Next.js, React, Supabase, zod, Tailwind) and version-specific accuracy matters. Fetches current docs with Context7 instead of relying on memory.
version: 1.2.0
---

# Context7 Workflow

1. Call `resolve-library-id` with `libraryName` and query keywords.
2. Select official library ID (e.g. `/vercel/next.js`).
3. Call `query-docs` with `libraryId`, version, and targeted API question.
