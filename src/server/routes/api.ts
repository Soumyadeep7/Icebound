import { Hono } from 'hono';
import { context, redis, reddit } from '@devvit/web/server';
import type {
  CreateLevelRequest,
  CreateLevelResponse,
  ErrorResponse,
  IceboundPostData,
  InitResponse,
  LeaderboardEntry,
  ShareRequest,
  ShareResponse,
  SolveRequest,
  SolveResponse,
  UserStats,
} from '../../shared/api';
import {
  compressArrows,
  dailyLevel,
  prevDateKey,
  puzzleNumber,
  solve,
  starsFor,
  todayKey,
  validateShape,
  verifyMoves,
} from '../../shared/puzzle';
import { createCommunityPost } from '../core/post';

export const api = new Hono();

const err = (message: string): ErrorResponse => ({ status: 'error', message });

const isPuzzle = (v: unknown): v is IceboundPostData => {
  if (!v || typeof v !== 'object') return false;
  const o = v as Record<string, unknown>;
  return (o.kind === 'daily' || o.kind === 'community') && typeof o.level === 'object' && typeof o.par === 'number';
};

/** The puzzle attached to the current post, or today's daily for posts made without postData. */
const currentPuzzle = (): IceboundPostData => {
  const pd: unknown = context.postData;
  if (isPuzzle(pd)) return pd;
  const date = todayKey();
  const lv = dailyLevel(date);
  return { kind: 'daily', date, number: puzzleNumber(date), par: lv.par, level: { w: lv.w, h: lv.h, cells: lv.cells } };
};

const lbKey = (postId: string) => `lb:${postId}`;
const userKey = (username: string) => `user:${username}`;

const getStats = async (username: string | null): Promise<UserStats> => {
  if (!username) return { streak: 0, maxStreak: 0, solved: 0, lastDaily: null };
  const h = await redis.hGetAll(userKey(username));
  return {
    streak: Number(h.streak ?? 0),
    maxStreak: Number(h.maxStreak ?? 0),
    solved: Number(h.solved ?? 0),
    lastDaily: h.lastDaily ?? null,
  };
};

const getBoard = async (postId: string, username: string | null) => {
  const key = lbKey(postId);
  const [rows, solvers, rank] = await Promise.all([
    redis.zRange(key, 0, 9, { by: 'rank' }),
    redis.zCard(key),
    username ? redis.zRank(key, username) : Promise.resolve(undefined),
  ]);
  const leaderboard: LeaderboardEntry[] = rows.map((r, i) => ({ rank: i + 1, username: r.member, moves: r.score }));
  return { leaderboard, solvers, myRank: rank === undefined ? null : rank + 1 };
};

api.get('/init', async (c) => {
  const { postId } = context;
  if (!postId) return c.json(err('postId missing from context'), 400);
  try {
    const username = (await reddit.getCurrentUsername()) ?? null;
    const puzzle = currentPuzzle();
    const [stats, board, best] = await Promise.all([
      getStats(username),
      getBoard(postId, username),
      username ? redis.zScore(lbKey(postId), username) : Promise.resolve(undefined),
    ]);
    return c.json<InitResponse>({
      type: 'init',
      postId,
      username,
      puzzle,
      best: best ?? null,
      stats,
      ...board,
    });
  } catch (e) {
    console.error('init failed', e);
    return c.json(err('Failed to load puzzle'), 500);
  }
});

api.post('/solve', async (c) => {
  const { postId } = context;
  if (!postId) return c.json(err('postId missing'), 400);
  const username = (await reddit.getCurrentUsername()) ?? null;
  if (!username) return c.json(err('Log in to record your solve'), 401);

  const { moves } = await c.req.json<SolveRequest>();
  const puzzle = currentPuzzle();
  const count = typeof moves === 'string' ? verifyMoves(puzzle.level, moves) : undefined;
  if (count === undefined) return c.json(err('That move list does not solve this puzzle'), 400);

  const key = lbKey(postId);
  const prevBest = await redis.zScore(key, username);
  const improved = prevBest === undefined || count < prevBest;
  if (improved) await redis.zAdd(key, { member: username, score: count });

  // Streaks count only today's daily, solved on its own day (UTC), once.
  const uk = userKey(username);
  const stats = await getStats(username);
  if (prevBest === undefined) {
    await redis.hIncrBy(uk, 'solved', 1);
    stats.solved += 1;
    if (puzzle.kind === 'daily' && puzzle.date === todayKey() && stats.lastDaily !== puzzle.date) {
      const streak = stats.lastDaily === prevDateKey(puzzle.date) ? stats.streak + 1 : 1;
      const maxStreak = Math.max(streak, stats.maxStreak);
      await redis.hSet(uk, { streak: String(streak), maxStreak: String(maxStreak), lastDaily: puzzle.date });
      Object.assign(stats, { streak, maxStreak, lastDaily: puzzle.date });
    }
  }

  const board = await getBoard(postId, username);
  return c.json<SolveResponse>({
    type: 'solve',
    moves: count,
    best: improved ? count : (prevBest ?? count),
    improved,
    stats,
    ...board,
  });
});

/** Posts the player's result as a comment, so the thread becomes the scoreboard. */
api.post('/share', async (c) => {
  const { postId } = context;
  if (!postId) return c.json(err('postId missing'), 400);
  const { moves } = await c.req.json<ShareRequest>();
  const puzzle = currentPuzzle();
  const count = typeof moves === 'string' ? verifyMoves(puzzle.level, moves) : undefined;
  if (count === undefined) return c.json(err('Solve it first!'), 400);

  const stars = '⭐'.repeat(starsFor(count, puzzle.par));
  const label = puzzle.kind === 'daily' ? `Icebound #${puzzle.number}` : `“${puzzle.title}”`;
  const arrows = compressArrows(moves);
  const text = `🧊 ${label} — ${count} steps (par ${puzzle.par}) ${stars}\n\n>!${arrows}!<`;

  try {
    const comment = await reddit.submitComment({ id: postId, text, runAs: 'USER' });
    return c.json<ShareResponse>({ type: 'share', commentId: comment.id });
  } catch (e) {
    // Posting as the user can fail (permission not granted yet, user settings, playtest limits).
    // Fall back to the app account and credit the player by name.
    console.error('share as user failed, falling back to app account', e);
    try {
      const username = (await reddit.getCurrentUsername()) ?? 'a player';
      const comment = await reddit.submitComment({ id: postId, text: `u/${username} solved it!\n\n${text}`, runAs: 'APP' });
      return c.json<ShareResponse>({ type: 'share', commentId: comment.id });
    } catch (e2) {
      console.error('share failed', e2);
      return c.json(err('Could not post your comment'), 500);
    }
  }
});

api.post('/create-level', async (c) => {
  const username = (await reddit.getCurrentUsername()) ?? null;
  if (!username) return c.json(err('Log in to publish a level'), 401);

  const body = await c.req.json<CreateLevelRequest>();
  const title = typeof body.title === 'string' ? body.title.trim().slice(0, 40) : '';
  if (title.length < 3) return c.json(err('Give your level a title (3+ characters)'), 400);
  const level = body.level;
  const shape = validateShape(level);
  if (!shape.ok) return c.json(err(shape.error), 400);
  const sol = solve(level);
  if (!sol) return c.json(err('Level has no solution'), 400);
  if (sol.par < 6) return c.json(err('Too easy: make the shortest route at least 6 steps'), 400);

  // Light rate limit: 5 levels per user per day.
  const rlKey = `rl:create:${username}:${todayKey()}`;
  const n = await redis.incrBy(rlKey, 1);
  if (n === 1) await redis.expire(rlKey, 86_400);
  if (n > 5) return c.json(err('Daily limit reached — publish more tomorrow'), 429);

  try {
    const post = await createCommunityPost({
      title,
      author: username,
      level: { w: level.w, h: level.h, cells: level.cells },
      par: sol.par,
    });
    return c.json<CreateLevelResponse>({
      type: 'create',
      postId: post.id,
      url: `https://reddit.com/r/${context.subredditName}/comments/${post.id}`,
      par: sol.par,
    });
  } catch (e) {
    console.error('create-level failed', e);
    return c.json(err('Could not publish the level'), 500);
  }
});
