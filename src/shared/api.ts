import type { Level } from './puzzle';

/** Stored in each custom post's postData (2 KB limit — a 10x10 level is ~100 chars). */
export type IceboundPostData =
  | { kind: 'daily'; date: string; number: number; level: Level; par: number }
  | { kind: 'community'; id: string; title: string; author: string; level: Level; par: number };

export type LeaderboardEntry = { rank: number; username: string; moves: number };

export type UserStats = {
  streak: number;
  maxStreak: number;
  solved: number;
  lastDaily: string | null;
};

export type InitResponse = {
  type: 'init';
  postId: string;
  username: string | null;
  puzzle: IceboundPostData;
  /** User's best move count on this post, if solved. */
  best: number | null;
  stats: UserStats;
  leaderboard: LeaderboardEntry[];
  solvers: number;
  myRank: number | null;
};

export type SolveRequest = { moves: string };
export type SolveResponse = {
  type: 'solve';
  moves: number;
  best: number;
  improved: boolean;
  stats: UserStats;
  leaderboard: LeaderboardEntry[];
  solvers: number;
  myRank: number | null;
};

export type ShareRequest = { moves: string };
export type ShareResponse = { type: 'share'; commentId: string };

export type CreateLevelRequest = { title: string; level: Level };
export type CreateLevelResponse = { type: 'create'; postId: string; url: string; par: number };

export type ErrorResponse = { status: 'error'; message: string };
