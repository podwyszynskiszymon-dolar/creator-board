# Creator Board

A personal kanban for creative projects (games, videos, music) that **Claude can read and update** through its own MCP server, with proper sign-in, limits, and an undo for every change it makes.

![Creator Board demo: a board, dragging a card, the card panel, the list view, and Claude's changes in the activity log with Undo](docs/media/demo.gif)

▶ [Full-quality demo video (MP4)](docs/media/demo.mp4) · Live: [kanban-ultra-sp.vercel.app](https://kanban-ultra-sp.vercel.app) (a personal instance: sign-ups are closed) · All data in the demo is made up.

## What it does

- **Boards** with your own columns (2–12), colours, icons and tags.
- **Cards** with priority, due date, time estimate (`1h 30m`), checklist, links, up to 3 photos (resized to WebP in the browser) and a "blocked by" reason.
- **Drag and drop** with mouse, touch and keyboard; a **List view** with sortable columns; **search and filters** kept in the address bar.
- An **Inbox** for quick ideas, moved to a board when they are ready.
- **Activity history** (last 30 days) with **Undo**, an **Archive** with restore, and permanent delete.
- **Settings**: light/dark theme and accent colours, optional **two-factor login**, **download all your data** as JSON, **delete your account**.
- **Claude as a co-worker**: a remote MCP server with 13 tools, used as a custom connector in claude.ai or from Claude Code.

## Ask Claude

With the connector on, requests like these work end to end:

- "Break the combat system into small tasks on the Game board."
- "What's blocking my next playable build?"
- "Turn this promo video idea into a checklist."

Claude starts with `list_boards`, searches and reads cards, and creates or changes them. Every change shows up in **Activity** marked **Claude**, and can be undone.

| Read | Write | Needs your approval |
|---|---|---|
| `list_boards`, `search_cards`, `get_card` | `create_card`, `update_card`, `move_card`, `create_board`, `update_board`, `create_column`, `update_column`, `create_tag`, `update_tag` | `remove_from_card` (checklist items, links, tags) |

There is deliberately **no tool that deletes or archives** cards, boards, columns or tags.

## Architecture

```mermaid
flowchart LR
  you([You, in the browser]) --> app
  claude([Claude: claude.ai or Claude Code]) -->|MCP over HTTPS + OAuth token| mcp

  subgraph vercel [Next.js on Vercel]
    app[Web app: Server Components and Server Actions]
    mcp["/api/mcp: MCP server (13 tools)"]
    consent["/oauth/consent: Allow or Deny"]
    services[Shared service layer]
    app --> services
    mcp --> services
  end

  claude -.->|sign-in| auth
  auth[Supabase Auth: OAuth 2.1 server] -.-> consent
  services -->|as the signed-in user| db[(Supabase Postgres: row-level security, limits, activity log, undo)]
```

The two main ideas:

1. **One service layer for both doors.** The web app and the MCP server call the same functions, so Claude can never do something the app would not allow, and the rules cannot drift apart.
2. **The database is the last line of defence.** Ownership (row-level security on every table), limits (20 boards, 500 cards per board, 20 checklist items, …), consistency (composite foreign keys, so a tag from one board can never land on a card of another), the activity log and undo all live in Postgres. Any client, including future ones, gets them for free.

## Security and privacy

- **Every query runs as the signed-in user**, so row-level security applies everywhere; the secret key is used in exactly one place (deleting an account) and never reaches the browser.
- **MCP sign-in** uses Supabase's OAuth 2.1 server with a consent page that shows where you will be sent back to. The server accepts a token only if it is signed by this project, not expired, issued through OAuth (a normal browser session is refused), and at two-factor level when the account uses two-factor login.
- **MCP tools** validate every argument with strict zod schemas (unknown fields are refused), are marked read-only, writing or destructive, are limited to 30 writes per minute, and return user content only inside clearly named JSON fields, with instructions to treat it as data (prompt-injection defence).
- **Undo** reverses a whole change and refuses if the item has changed since; several checklist items added at once are one change and one Undo.
- **Web**: a strict Content-Security-Policy with nonces, HSTS, `frame-ancestors 'none'`; every Server Action checks the user and validates its input; card links only accept `http(s)` addresses.
- **Privacy**: no analytics or tracking scripts; logs contain ids and codes only, never card text, tokens or emails; data stays in the EU; history is kept for 30 days; you can download all your data as JSON (photos are listed, not included) or delete your account, which also removes your photo files.

## Trade-offs and lessons

Things that did not go to plan, and what I learned from them:

- **Supabase OAuth tokens cannot name the server they are for** (`aud` is always `authenticated`). The token check uses a substitute instead: right project, not expired, OAuth-issued (has a `client_id`), two-factor level when needed.
- **A connected client held a request open for 12 minutes**, waiting for "tool list changed" messages. On serverless hosting that costs money. The server now announces that its tools never change, and the route is capped at 30 seconds.
- **The security pass found a real bug**: the two-factor check read the user's factors from the unsigned part of the login cookie, so an edited cookie could have skipped the code. It now asks Supabase's server instead.
- **Adding a column broke undo of older changes**, because old log entries did not have the new field. Snapshots are now compared with empty and missing fields treated alike.
- **The test runner also loaded the real project's settings.** The MCP and browser tests now switch to the test project before any app code loads, and refuse to run if anything points at the real one.
- **Version 1 is single-user by design**, but every row has an owner and every table has row-level security, so more users can be added later.

## How I worked with AI

I built this with **Claude Code as a pair programmer**. I wrote the brief, decided the scope and every design question (from the data model to the security trade-offs above), reviewed each plan before any code was written, reviewed and applied every database migration myself, and tested every feature in the browser and from Claude. Claude wrote most of the code under a project instruction file of rules I set: strict TypeScript, zod validation everywhere, tests for every rule and tool, a security and privacy checklist, and a step-by-step workflow with my approval at each step. Working this way taught me how a production-grade app fits together, from Postgres row-level security to OAuth; my rule for the project is that I can explain every part of it.

## Tech stack

Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS 4 · shadcn/ui on Base UI · dnd-kit · zod 4 · Supabase (Postgres, Auth with OAuth 2.1 and TOTP, Storage) · MCP TypeScript SDK 2 · Vitest · Playwright · Vercel (EU region).

## Running it locally

1. **Supabase**: create a project (EU region) and apply the migrations in `supabase/migrations/` with the Supabase CLI (`npx supabase db push`).
2. **Settings**: copy `.env.example` to `.env.local` and fill in the project's URL and publishable key, the site address and, only if you need account deletion, the secret key.
3. **Run**:

   ```bash
   npm install
   npm run dev
   ```

4. **Claude** (optional): turn on the Supabase OAuth 2.1 server (authorization path `/oauth/consent`, automatic client registration), then add `http://localhost:3000/api/mcp` in Claude Code:

   ```bash
   claude mcp add --scope user --transport http creator-board-local http://localhost:3000/api/mcp
   ```

## Tests

All tests run against a **separate test project** with made-up data; they refuse to run against the real one (`.env.test.example` lists the settings).

| Command | What it checks |
|---|---|
| `npm test` | Unit tests: validation rules, sorting, filters, dates, estimates, token rules, export format |
| `npm run test:db` | Database rules: row-level security for every table, limits, undo, activity log, account deletion |
| `npm run test:mcp` | All 13 MCP tools: happy path, invalid input, another user's data, limits |
| `npm run test:e2e` | In a real browser: log in, create, drag, undo, archive, restore |
| `npm run demo:video` | Records and edits the demo video above (needs ffmpeg) |
| `npm run check` | Lint and type check (also run in CI on every push) |

## Status

A personal portfolio project. Not open for sign-ups; no licence is granted, so all rights are reserved.
