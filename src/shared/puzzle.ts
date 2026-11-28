// Icebound puzzle engine — shared by client (play + editor) and server (generation + anti-cheat).
//
// Rules:
//   The puck slides in a direction until the next cell is a rock or the edge.
//   Snow ('*') stops the puck ON that cell.
//   You win when the puck comes to rest on the goal. Sliding over the goal doesn't count.

export type Cell = '.' | '#' | '*' | 'S' | 'G';
export type Dir = 'U' | 'D' | 'L' | 'R';

export type Level = {
  w: number;
  h: number;
  /** Row-major, length w*h, using Cell characters. Exactly one 'S' and one 'G'. */
  cells: string;
};

export type Pos = { x: number; y: number };

export const DIRS: readonly Dir[] = ['U', 'D', 'L', 'R'];
const DELTA: Record<Dir, Pos> = {
  U: { x: 0, y: -1 },
  D: { x: 0, y: 1 },
  L: { x: -1, y: 0 },
  R: { x: 1, y: 0 },
};
export const ARROW: Record<Dir, string> = { U: '⬆️', D: '⬇️', L: '⬅️', R: '➡️' };

export const MIN_SIZE = 5;
export const MAX_SIZE = 10;

export const cellAt = (lv: Level, x: number, y: number): Cell | undefined => {
  if (x < 0 || y < 0 || x >= lv.w || y >= lv.h) return undefined;
  const c = lv.cells[y * lv.w + x];
  return c === '.' || c === '#' || c === '*' || c === 'S' || c === 'G' ? c : undefined;
};

export const findCell = (lv: Level, target: Cell): Pos | undefined => {
  const i = lv.cells.indexOf(target);
  if (i < 0) return undefined;
  return { x: i % lv.w, y: Math.floor(i / lv.w) };
};

/** Slide from `from` in `dir`. Returns the resting position (may equal `from` if blocked). */
export const slide = (lv: Level, from: Pos, dir: Dir): Pos => {
  const d = DELTA[dir];
  let { x, y } = from;
  for (;;) {
    const nx = x + d.x;
    const ny = y + d.y;
    const next = cellAt(lv, nx, ny);
    if (next === undefined || next === '#') break;
    x = nx;
    y = ny;
    if (next === '*') break;
  }
  return { x, y };
};

export type ValidationResult =
  | { ok: true; start: Pos; goal: Pos }
  | { ok: false; error: string };

export const validateShape = (lv: Level): ValidationResult => {
  if (!Number.isInteger(lv.w) || !Number.isInteger(lv.h)) return { ok: false, error: 'Bad size' };
  if (lv.w < MIN_SIZE || lv.h < MIN_SIZE || lv.w > MAX_SIZE || lv.h > MAX_SIZE)
    return { ok: false, error: `Size must be ${MIN_SIZE}–${MAX_SIZE}` };
  if (typeof lv.cells !== 'string' || lv.cells.length !== lv.w * lv.h)
    return { ok: false, error: 'Cell count mismatch' };
  if (!/^[.#*SG]+$/.test(lv.cells)) return { ok: false, error: 'Invalid cell characters' };
  const count = (c: string) => lv.cells.split(c).length - 1;
  if (count('S') !== 1) return { ok: false, error: 'Place exactly one start' };
  if (count('G') !== 1) return { ok: false, error: 'Place exactly one goal' };
  const start = findCell(lv, 'S');
  const goal = findCell(lv, 'G');
  if (!start || !goal) return { ok: false, error: 'Missing start or goal' };
  return { ok: true, start, goal };
};

export type Solution = { par: number; path: Dir[] };

/** Breadth-first search over resting positions. Returns the shortest solution or undefined. */
export const solve = (lv: Level): Solution | undefined => {
  const v = validateShape(lv);
  if (!v.ok) return undefined;
  const key = (p: Pos) => p.y * lv.w + p.x;
  const prev = new Map<number, { from: number; dir: Dir }>();
  const seen = new Set<number>([key(v.start)]);
  const queue: Pos[] = [v.start];
  const goalKey = key(v.goal);
  while (queue.length) {
    const cur = queue.shift();
    if (!cur) break;
    const ck = key(cur);
    if (ck === goalKey) {
      const path: Dir[] = [];
      let k = ck;
      while (k !== key(v.start)) {
        const step = prev.get(k);
        if (!step) break;
        path.unshift(step.dir);
        k = step.from;
      }
      return { par: path.length, path };
    }
    for (const dir of DIRS) {
      const nxt = slide(lv, cur, dir);
      const nk = key(nxt);
      if (seen.has(nk)) continue;
      seen.add(nk);
      prev.set(nk, { from: ck, dir });
      queue.push(nxt);
    }
  }
  return undefined;
};

/** Replays a move string. Returns move count if it ends on the goal, else undefined. */
export const verifyMoves = (lv: Level, moves: string): number | undefined => {
  const v = validateShape(lv);
  if (!v.ok) return undefined;
  if (moves.length === 0 || moves.length > 200 || !/^[UDLR]+$/.test(moves)) return undefined;
  let p = v.start;
  for (const m of moves) {
    if (m !== 'U' && m !== 'D' && m !== 'L' && m !== 'R') return undefined;
    p = slide(lv, p, m);
  }
  return p.x === v.goal.x && p.y === v.goal.y ? moves.length : undefined;
};

// ---------- Deterministic daily generation ----------

const hashString = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

const mulberry32 = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export type Difficulty = 'easy' | 'medium' | 'hard';

const DIFFICULTY: Record<Difficulty, { size: number; minPar: number; maxPar: number }> = {
  easy: { size: 7, minPar: 5, maxPar: 7 },
  medium: { size: 8, minPar: 7, maxPar: 10 },
  hard: { size: 9, minPar: 10, maxPar: 16 },
};

/** Mon/Tue easy, Wed/Thu/Fri medium, weekend hard (UTC). */
export const difficultyFor = (dateKey: string): Difficulty => {
  const day = new Date(`${dateKey}T00:00:00Z`).getUTCDay();
  if (day === 1 || day === 2) return 'easy';
  if (day === 0 || day === 6) return 'hard';
  return 'medium';
};

/**
 * Generates a level from a seed string. The goal is placed on a reachable resting cell
 * whose shortest solution length falls inside the difficulty's par range.
 */
export const generateLevel = (seed: string, difficulty: Difficulty): Level & { par: number } => {
  const cfg = DIFFICULTY[difficulty];
  const rand = mulberry32(hashString(seed));
  const n = cfg.size;
  let best: (Level & { par: number }) | undefined;

  for (let attempt = 0; attempt < 400; attempt++) {
    const grid: Cell[] = [];
    for (let i = 0; i < n * n; i++) {
      const r = rand();
      grid.push(r < 0.16 ? '#' : r < 0.2 ? '*' : '.');
    }
    const si = Math.floor(rand() * n * n);
    grid[si] = 'S';
    const lv: Level = { w: n, h: n, cells: grid.join('') };
    const start = { x: si % n, y: Math.floor(si / n) };

    // BFS distances to every resting cell.
    const dist = new Map<number, number>([[si, 0]]);
    const queue: Pos[] = [start];
    while (queue.length) {
      const cur = queue.shift();
      if (!cur) break;
      const d = dist.get(cur.y * n + cur.x) ?? 0;
      for (const dir of DIRS) {
        const nx = slide(lv, cur, dir);
        const k = nx.y * n + nx.x;
        if (!dist.has(k)) {
          dist.set(k, d + 1);
          queue.push(nx);
        }
      }
    }

    const candidates = [...dist.entries()].filter(
      ([k, d]) => d >= cfg.minPar && d <= cfg.maxPar && grid[k] === '.'
    );
    if (candidates.length === 0) {
      const far = [...dist.entries()].filter(([k]) => grid[k] === '.').sort((a, b) => b[1] - a[1])[0];
      if (far && (!best || far[1] > best.par)) {
        const g = [...grid];
        g[far[0]] = 'G';
        const cand = { w: n, h: n, cells: g.join('') };
        const sol = solve(cand);
        if (sol) best = { ...cand, par: sol.par };
      }
      continue;
    }
    candidates.sort((a, b) => b[1] - a[1]);
    const pick = candidates[Math.floor(rand() * Math.min(3, candidates.length))];
    if (!pick) continue;
    grid[pick[0]] = 'G';
    const out: Level = { w: n, h: n, cells: grid.join('') };
    // Placing G can't change slides ('.' -> 'G' are both passable, non-stopping), but verify anyway.
    const sol = solve(out);
    if (sol && sol.par >= cfg.minPar) return { ...out, par: sol.par };
  }

  if (best) return best;
  // Extremely unlikely fallback: a fixed hand-made level.
  const fallback: Level = {
    w: 7,
    h: 7,
    cells: 'S.....#' + '..#....' + '.....#.' + '#......' + '...#...' + '.#....G' + '....#..',
  };
  return { ...fallback, par: solve(fallback)?.par ?? 0 };
};

/** UTC date key, e.g. 2026-11-27. */
export const todayKey = (now: Date = new Date()): string => now.toISOString().slice(0, 10);

const EPOCH = Date.UTC(2026, 10, 27); // Puzzle #1 = 2026-11-27
export const puzzleNumber = (dateKey: string): number =>
  Math.floor((Date.parse(`${dateKey}T00:00:00Z`) - EPOCH) / 86_400_000) + 1;

export const prevDateKey = (dateKey: string): string =>
  new Date(Date.parse(`${dateKey}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

export const dailyLevel = (dateKey: string) => generateLevel(`icebound:${dateKey}`, difficultyFor(dateKey));

export const starsFor = (moves: number, par: number): 1 | 2 | 3 =>
  moves <= par ? 3 : moves <= par + 2 ? 2 : 1;
