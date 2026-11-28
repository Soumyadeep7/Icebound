import { Hono } from 'hono';
import { createDailyPost } from '../core/post';

export const scheduler = new Hono();

/** Cron (devvit.json): posts the new daily puzzle at 00:05 UTC. */
scheduler.post('/daily-post', async (c) => {
  try {
    const post = await createDailyPost();
    return c.json({ status: 'ok', postId: post.id, created: post.created }, 200);
  } catch (error) {
    console.error('daily-post failed', error);
    return c.json({ status: 'error' }, 500);
  }
});
