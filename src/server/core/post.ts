import { context, reddit, redis } from '@devvit/web/server';
import type { IceboundPostData } from '../../shared/api';
import { dailyLevel, puzzleNumber, todayKey, type Level } from '../../shared/puzzle';

const subreddit = () => context.subredditName;

/** Creates today's daily post once per subreddit per day. Returns the existing post id if already made. */
export const createDailyPost = async (dateKey: string = todayKey()) => {
  const lockKey = `daily:post:${dateKey}`;
  const existing = await redis.get(lockKey);
  if (existing) return { id: existing, created: false };

  const lv = dailyLevel(dateKey);
  const number = puzzleNumber(dateKey);
  const postData: IceboundPostData = {
    kind: 'daily',
    date: dateKey,
    number,
    par: lv.par,
    level: { w: lv.w, h: lv.h, cells: lv.cells },
  };
  const post = await reddit.submitCustomPost({
    subredditName: subreddit(),
    title: `🧊 Icebound #${number} — find the route home in ${lv.par} steps`,
    postData,
    textFallback: { text: `Icebound daily puzzle #${number}. Open on new Reddit or the app to play.` },
  });
  await redis.set(lockKey, post.id);
  return { id: post.id, created: true };
};

export const createCommunityPost = async (opts: {
  title: string;
  author: string;
  level: Level;
  par: number;
}) => {
  const id = `c${Date.now().toString(36)}`;
  const postData: IceboundPostData = {
    kind: 'community',
    id,
    title: opts.title,
    author: opts.author,
    level: opts.level,
    par: opts.par,
  };
  const post = await reddit.submitCustomPost({
    subredditName: subreddit(),
    title: `🧊 Community level: “${opts.title}” by u/${opts.author} (par ${opts.par})`,
    postData,
    textFallback: { text: `Icebound community level by u/${opts.author}. Open on new Reddit or the app to play.` },
  });
  await redis.zAdd('community:levels', { member: post.id, score: Date.now() });
  return post;
};
