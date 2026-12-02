# Automated Agentic Project Setup & Replication Protocol

> **Instructions for the AI Agent:**  
> When instructed to set up or replicate a project using this specification, execute the phases in exact sequence. This document contains the full architecture, MCP server configurations, project structure, and all embedded skill files (`tokencut-nextjs`, `tailwind-v4`, `supabase-mcp`, `context7`). Do not skip verification steps.

---

## Phase 1: Environment & Project Scaffolding

### 1. Next.js 16 + React 19 + TypeScript Initializer
Run in PowerShell:
```powershell
npx create-next-app@latest <project-name> --typescript --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm --turbopack
Set-Location <project-name>
npm install clsx tailwind-merge lucide-react zod
```

### 2. Strict TypeScript Configuration (`tsconfig.json`)
Ensure compiler options enforce strict types and prevent indexing errors:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["dom", "dom.iterable", "esnext"],
    "allowJs": true,
    "skipLibCheck": true,
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "preserve",
    "incremental": true,
    "noUncheckedIndexedAccess": true,
    "plugins": [{ "name": "next" }],
    "paths": {
      "@/*": ["./src/*"]
    }
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
  "exclude": ["node_modules", ".agents"]
}
```

### 3. ESLint Exclusion (`eslint.config.mjs`)
Prevent linter conflicts with internal agent skills:
```js
import { defineConfig, globalIgnores } from "eslint/config";
import nextConfig from "eslint-config-next";

export default defineConfig([
  ...nextConfig,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "node_modules/**",
    ".agents/**",
  ]),
]);
```

### 4. Utility Helper (`src/lib/utils.ts`)
```ts
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
```

---

## Phase 2: Design Tokens & Tailwind v4 (`src/app/globals.css`)

Tailwind v4 is CSS-first. **Do not create `tailwind.config.js`**. Replace `src/app/globals.css` with:

```css
@import "tailwindcss";

@custom-variant dark (&:where(.dark, .dark *));

@theme {
  --font-sans: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  
  /* Semantic Tokens */
  --color-primary: #9945FF;
  --color-accent: #14F195;
  --color-surface: #0e0e12;
  
  /* Radii */
  --radius-xs: 0.25rem;
  --radius-sm: 0.375rem;
  --radius-md: 0.5rem;
  --radius-lg: 0.75rem;
  --radius-xl: 1rem;
}

:root {
  --background: #ffffff;
  --foreground: #09090b;
}

.dark {
  --background: #09090b;
  --foreground: #fafafa;
}

body {
  background-color: var(--background);
  color: var(--foreground);
  font-family: var(--font-sans);
  min-height: 100dvh;
}
```

---

## Phase 3: Core UI Primitives (`src/components/ui/`)

Create reusable atomic primitives to prevent duplicate class bloat:

### `src/components/ui/button.tsx`
```tsx
import * as React from "react";
import { cn } from "@/lib/utils";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost";
  size?: "sm" | "md" | "lg";
}

const variantStyles = {
  primary: "bg-zinc-900 text-zinc-50 hover:bg-zinc-800 dark:bg-zinc-50 dark:text-zinc-900 dark:hover:bg-zinc-200",
  secondary: "bg-zinc-100 text-zinc-900 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-50 dark:hover:bg-zinc-700",
  outline: "border border-zinc-200 bg-transparent hover:bg-zinc-100 dark:border-zinc-800 dark:hover:bg-zinc-800",
  ghost: "bg-transparent hover:bg-zinc-100 dark:hover:bg-zinc-800",
} as const;

const sizeStyles = {
  sm: "h-9 px-3 text-xs rounded-md",
  md: "h-11 px-4 text-sm rounded-lg min-w-11 min-h-11", // Guaranteed 44px mobile touch target
  lg: "h-12 px-6 text-base rounded-lg min-h-12",
} as const;

export function Button({ className, variant = "primary", size = "md", ...props }: ButtonProps) {
  return (
    <button
      className={cn(
        "inline-flex items-center justify-center font-medium transition-colors",
        "focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-zinc-950 dark:focus-visible:ring-zinc-300",
        "disabled:pointer-events-none disabled:opacity-50",
        variantStyles[variant],
        sizeStyles[size],
        className
      )}
      {...props}
    />
  );
}
```

### `src/components/ui/card.tsx`
```tsx
import * as React from "react";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("rounded-xl border border-zinc-200 bg-white/60 p-6 shadow-xs dark:border-zinc-800 dark:bg-zinc-900/60", className)}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("flex flex-col space-y-1.5 pb-4", className)} {...props} />;
}

export function CardTitle({ className, ...props }: React.ComponentProps<"h3">) {
  return <h3 className={cn("text-lg font-semibold tracking-tight", className)} {...props} />;
}
```

### `src/components/ui/badge.tsx`
```tsx
import * as React from "react";
import { cn } from "@/lib/utils";

export interface BadgeProps extends React.ComponentProps<"span"> {
  variant?: "default" | "success" | "warning";
}

const badgeVariants = {
  default: "bg-zinc-100 text-zinc-900 border-zinc-200 dark:bg-zinc-800 dark:text-zinc-100 dark:border-zinc-700",
  success: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20 dark:text-emerald-400",
  warning: "bg-amber-500/10 text-amber-600 border-amber-500/20 dark:text-amber-400",
} as const;

export function Badge({ className, variant = "default", ...props }: BadgeProps) {
  return (
    <span
      className={cn("inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium", badgeVariants[variant], className)}
      {...props}
    />
  );
}
```

### `src/components/ui/input.tsx`
```tsx
import * as React from "react";
import { cn } from "@/lib/utils";

export function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      className={cn(
        "flex h-11 w-full rounded-lg border border-zinc-200 bg-transparent px-3 py-2 text-sm",
        "placeholder:text-zinc-500 focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-zinc-950",
        "disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-800 dark:focus-visible:ring-zinc-300",
        className
      )}
      {...props}
    />
  );
}
```

---

## Phase 4: MCP Servers Configuration

Add the following configuration to `C:\Users\<user>\.gemini\antigravity\mcp_config.json` (or your client's MCP configuration):

```json
{
  "mcpServers": {
    "supabase": {
      "serverUrl": "https://mcp.supabase.com/mcp?project_ref=<your-project-ref>&features=docs%2Caccount%2Cdatabase%2Cdebugging%2Cdevelopment%2Cfunctions%2Cbranching%2Cfeedback%2Cnotebooks"
    },
    "context7": {
      "command": "npx",
      "args": ["-y", "@upstash/context7-mcp"]
    },
    "docs": {
      "command": "npx",
      "args": ["-y", "@arabold/docs-mcp-server@latest"],
      "env": {
        "OPENAI_API_BASE": "http://127.0.0.1:9931/v1",
        "OPENAI_API_KEY": "local",
        "DOCS_MCP_EMBEDDING_MODEL": "Qwen/Qwen3-Embedding-4B-GGUF:Q4_K_M",
        "DOCS_MCP_EMBEDDINGS_VECTOR_DIMENSION": "2560",
        "DOCS_MCP_ACCEPT_MODEL_CHANGE": "true"
      }
    },
    "github": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-github"],
      "env": {
        "GITHUB_PERSONAL_ACCESS_TOKEN": "YOUR_GITHUB_PAT_HERE"
      }
    }
  }
}
```

---

## Phase 5: Agent Skills Installation

Write these 4 skill files directly into `.agents/skills/<skill-name>/SKILL.md` in the project root:

### 1. `.agents/skills/tokencut-nextjs/SKILL.md`
```markdown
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
```

### 2. `.agents/skills/tailwind-v4/SKILL.md`
```markdown
---
name: tailwind-v4
description: Use when creating or editing UI, components, layouts, or styling in a Next.js project using Tailwind CSS v4. Enforces CSS-first @theme tokens, atomic UI primitive reuse, and token-saving rules.
version: 1.2.0
---

# Tailwind v4 UI Conventions

Style with Tailwind v4, design tokens as CSS variables, and repeated UI pulled into components.

## 1. CSS-First Tokens (No tailwind.config.js)
- Global stylesheet uses `@import "tailwindcss";` at line 1.
- Define tokens in `@theme` in `globals.css` using semantic keys (`--color-primary`, `--color-accent`).
- No arbitrary values (`bg-[#...]`, `p-[...]`).

## 2. Avoid v3 Habits
- `@import "tailwindcss";` (not `@tailwind base;`)
- `@custom-variant dark (&:where(.dark, .dark *));` (not `darkMode: 'class'`)
- `size-4` (not `w-4 h-4`)
- `bg-linear-to-r` (not `bg-gradient-to-r`)
- `outline-hidden` (not `outline-none`)
- `bg-black/50` (not `bg-opacity-50`)

## 3. Dynamic Classes
Never interpolate strings (`bg-${color}-500`). Use static lookup maps (`const map = { ... } as const`).

## 4. Components & Accessibility
- Check `src/components/ui/` first. Extract if a pattern repeats 3+ times.
- Interactive elements must be at least 44x44px (`size-11` or `min-h-11 min-w-11`).
- Mandatory focus indicators: `focus-visible:outline-hidden focus-visible:ring-2`.

## 5. Responsive (Mobile-First)
- Base design for ~360-390px, add `md:` and `lg:` breakpoints only where layout changes.
- Shared container: `mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8`.
- No horizontal scroll at 360px.
```

### 3. `.agents/skills/supabase-mcp/SKILL.md`
```markdown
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
```

### 4. `.agents/skills/context7/SKILL.md`
```markdown
---
name: context7
description: Use when writing or debugging code that depends on a library, framework or SDK API (Next.js, React, Supabase, zod, Tailwind) and version-specific accuracy matters. Fetches current docs with Context7 instead of relying on memory.
version: 1.2.0
---

# Context7 Workflow

1. Call `resolve-library-id` with `libraryName` and query keywords.
2. Select official library ID (e.g. `/vercel/next.js`).
3. Call `query-docs` with `libraryId`, version, and targeted API question.
```

---

## Phase 6: Universal Preflight Protocol (`AGENTS.md`)

Place at the top of `AGENTS.md` in the project root:

```markdown
# AGENTS.md

## Universal Preflight Protocol
Before executing any file modifications, schema changes, or commands, check:
1. **Autonomy Mode:** Read `autonomy: auto | careful` from `PROJECT.md` (default: `auto`).
2. **Phase:** Check `Supabase Phase: 1 | 2` from `PROJECT.md`.
3. **Primitives:** Check `src/components/ui/` before generating JSX elements.
4. **Verification:** Silent validation (`tsc --noEmit && npm run lint`) after changes.
```

---

## Phase 7: Project Index Template (`PROJECT.md`)

Create `PROJECT.md` in the project root:

```markdown
# <project-name>

## Product
<Short 2-line summary of product, audience, and goals>
Autonomy: auto

## Stack & Versions
- Framework: Next.js 16.x (App Router, Turbopack)
- React: 19.x
- TypeScript: ^5 (strict, noUncheckedIndexedAccess)
- Styling: Tailwind CSS 4.x via tailwind-v4 skill
- UI Primitives: src/components/ui/ (Button, Card, Badge, Input)
- Validation: Zod 3.x (Boundary-only)
- Database & Auth: Supabase via supabase-mcp

## Structure (TokenCut)
- src/features/<name>/: Colocated feature slices (components/, actions.ts, queries.ts, schema.ts, types.ts)
- src/app/: Thin App Router routes
- src/components/ui/: Shared atomic primitives
- src/lib/: Utilities (cn helper)

## Decisions
- D1: Colocated feature directories under src/features/<name>/.
- D2: Strict TokenCut v3.2.0: boundary-only validation, zero-echo outputs, silent logs.
- D3: Milestone context compaction via /compact.
- D4: Supabase Phase 1 rapid prototyping mode.
- D5: Tailwind v4 CSS-first design tokens with guaranteed 44px touch targets.

## Status
- Supabase Phase: 1 (Rapid Dev)
- Foundation initialized & verified.

## Commands
- Dev: npm run dev
- Typecheck: npx tsc --noEmit
- Lint: npm run lint
- Build: npm run build
```

---

## Phase 8: Verification Command

Run this one-liner to verify the entire system:
```powershell
npx tsc --noEmit; if ($LASTEXITCODE -eq 0) { Write-Host "✔ Types OK" } ; npm run lint; if ($LASTEXITCODE -eq 0) { Write-Host "✔ Lint OK" }
```
When both checks return `OK`, the project is ready for feature development.
