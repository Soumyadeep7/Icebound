# 🧊 Icebound

A daily maze puzzle that lives inside Reddit posts. Built on **Devvit Web** (React 19 + Tailwind 4 + Hono).

Move the puck one cell at a time, or tap a cell in the same row or column to walk straight there. Rocks block the way. Find the shortest route to the goal.

## Features

- **Daily puzzle.** A new seeded maze posts automatically at 00:05 UTC via the Devvit scheduler. Every player in the community gets the same board. Difficulty rises through the week (Mon/Tue easy, Wed–Fri medium, weekends hard).
- **Guaranteed solvable.** A BFS solver computes the true par for every level, so a par is always reachable.
- **Per-post leaderboard** (fewest moves) and **daily streaks** stored in Redis.
- **Anti-cheat.** The client sends its move list. The server replays it against the level before it records a score.
- **Comment-section play.** "Post result as comment" drops an emoji scorecard into the thread, with the solution hidden behind a spoiler.
- **Community levels.** The in-game editor validates solvability live. Publishing creates a new post with its own leaderboard (rate-limited to 5 per user per day).
- Tap-to-walk on highlighted cells, plus swipe, on-screen D-pad, or arrow keys/WASD. Undo, reset, and a Hint button that shows the next best step.

## Project layout

```
src/shared/puzzle.ts     game engine: step rules, BFS solver, seeded maze generator, move verification
src/shared/api.ts        typed API contract between client and server
src/server/routes/api.ts /api/init, /api/solve, /api/share, /api/create-level
src/server/core/post.ts  daily + community post creation (postData carries the level)
src/server/routes/       menu action, onAppInstall trigger, daily scheduler task
src/client/game.tsx      expanded view: Play / Leaderboard / Create tabs
src/client/splash.tsx    inline feed view with a board preview
src/client/components/   Board (rendering + swipe), Editor
tests/puzzle.test.ts     engine tests (60 days of generated levels solved + verified)
```

## Setup (Windows / PowerShell)

Requires **Node 22+**.

```powershell
cd icebound
npm install
npm run login          # devvit login: opens the browser to authorize your Reddit account
npx devvit upload      # first upload registers the app name; if "icebound" is taken, change "name" in devvit.json
npm run dev            # devvit playtest: builds, uploads, and installs into your test subreddit
```

Installing the app creates today's puzzle post automatically. Moderators can also use the subreddit menu: **"Icebound: post today's puzzle"**.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Playtest on your test subreddit with live rebuilds |
| `npm run build` | Production build into `dist/` |
| `npm run type-check` | TypeScript project build |
| `npm run lint` | ESLint |
| `npm run test:unit` | Puzzle engine tests |
| `npm run deploy` | Type-check, lint, and upload |
| `npm run launch` | Deploy and submit for review (check hackathon rules before publishing) |

## Devpost submission starter

**Inspiration:** Daily puzzles such as Wordle work because everyone faces the same board and then compares notes. Icebound adds that loop to Reddit. The comment section becomes the scoreboard, and the community makes the puzzles too.

**What it does:** Every day a new maze puzzle appears as an interactive post. Players race for the shortest route, build streaks, and share spoiler-tagged results in the comments. Anyone can build a level in the editor and publish it as its own post.

**How we built it:** Devvit Web, React, Tailwind and Hono. A deterministic seeded generator and a BFS solver guarantee that every level is solvable and that its par is exact. Redis sorted sets hold the leaderboards. The server replays each submitted move list to block fake scores.
