# crossword-rooms

## Product
Multiplayer crossword rooms with live scoring, server-side answer masking until timer completion, admin portal, and split-screen questions mode — no accounts required.
Autonomy: auto

## Stack & Versions
- Runtime: Node.js (>=22.5.0, zero external npm dependencies)
- Server: Native `http` server (`server.js`) + Vercel Serverless adapters (`api/index.js`, `api/[...path].js`)
- Database: Built-in SQLite (`node:sqlite` via `db.js`, `./crossword.db` locally, `/tmp/crossword.db` on Vercel)
- Frontend: Single-page HTML/CSS/JS (`public/index.html`)
- Deployment: Vercel (`vercel.json`)
- Agent Skills: `.agents/skills/` (`tokencut-nextjs`, `tailwind-v4`, `supabase-mcp`, `context7`)

## Structure
- `server.js`: Main HTTP server, API routes, room/game logic, answer masking & reveal
- `db.js`: SQLite persistence layer & schema/migration helpers
- `public/index.html`: Player UI, admin portal (`/admin`), and split-screen questions view (`/questions`)
- `api/index.js`, `api/[...path].js`: Vercel serverless entrypoints
- `startup_playbook_set.json`: Default crossword puzzle dataset
- `.agents/skills/`: Installed agentic protocol skills
- `AGENTS.md`: Universal Preflight Protocol

## Decisions
- D1: Keep the standalone zero-dependency Node.js + `node:sqlite` architecture intact.
- D2: Strict TokenCut v3.2.0 workflow: zero-echo outputs, silent verification, compact `PROJECT.md` index.
- D3: Milestone context compaction via `/compact`.
- D4: Supabase Phase 1 (Rapid Dev) protocol ready in `.agents/skills/supabase-mcp/` if/when migrating persistence from SQLite to Supabase.
- D5: Maintain server-side answer masking during active games to prevent client-side cheating.

## Status
- Active DB: Local/Serverless SQLite (`node:sqlite`)
- Supabase Phase: 1 (Rapid Dev — standby)
- Agentic system (`AGENTS.md`, `PROJECT.md`, `.agents/skills/`) initialized & verified.

## Commands
- Start: `npm start` (`node server.js`)
- Syntax check: `node --check server.js; node --check db.js`
- Deploy: Push to GitHub / Vercel with `ADMIN_PASSWORD` env var
