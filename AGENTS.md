# AGENTS.md

## Universal Preflight Protocol
Before executing any file modifications, schema changes, or commands, check:
1. **Autonomy Mode:** Read `Autonomy: auto | careful` from `PROJECT.md` (default: `auto`).
2. **Phase:** Check `Supabase Phase: 1 | 2` (or active DB backend) from `PROJECT.md`.
3. **Primitives & Reuse:** Check existing UI/components before generating duplicate markup or styles.
4. **Verification:** Silent validation (`node --check server.js && node --check db.js`, or `tsc --noEmit && npm run lint` if TypeScript/Next.js is added) after changes.
5. **Zero-Echo & TokenCut:** Never paste full file rewrites into chat; link to files and keep `PROJECT.md` up to date.
