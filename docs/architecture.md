# Architecture

## Stack

- **Framework:** Next.js 15 (App Router)
- **Language:** TypeScript
- **Styling:** Tailwind CSS
- **Linting:** ESLint
- **Package manager:** npm

## Project structure

```
src/app/       App Router routes, layouts, and global styles
public/        Static assets served as-is
```

Import alias `@/*` resolves to `src/*` (see `tsconfig.json`).

## Current state

This is a fresh scaffold with no authentication, no database/ORM, and no
business logic yet. Those will be layered in as the project grows.
