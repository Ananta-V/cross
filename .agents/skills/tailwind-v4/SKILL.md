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
