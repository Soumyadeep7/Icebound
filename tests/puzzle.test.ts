import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyLevel, solve, verifyMoves, slide, validateShape, puzzleNumber, difficultyFor, type Level } from '../src/shared/puzzle.ts';

test('daily levels are deterministic and solvable within range', () => {
  for (let i = 0; i < 60; i++) {
    const key = new Date(Date.UTC(2026, 10, 27 + i)).toISOString().slice(0, 10);
    const a = dailyLevel(key);
    const b = dailyLevel(key);
    assert.equal(a.cells, b.cells);
    const sol = solve(a);
    assert.ok(sol, `unsolvable ${key}`);
    assert.equal(sol.par, a.par);
    assert.equal(verifyMoves(a, sol.path.join('')), a.par);
    assert.ok(validateShape(a).ok);
  }
});

test('slide stops at rocks, edges and snow', () => {
  const lv: Level = { w: 5, h: 5, cells: 'S..#.' + '.....' + '*....' + '.....' + '....G' };
  assert.deepEqual(slide(lv, { x: 0, y: 0 }, 'R'), { x: 2, y: 0 });
  assert.deepEqual(slide(lv, { x: 0, y: 0 }, 'D'), { x: 0, y: 2 });
  assert.deepEqual(slide(lv, { x: 0, y: 0 }, 'U'), { x: 0, y: 0 });
});

test('verifyMoves rejects wrong or junk input', () => {
  const lv = dailyLevel('2026-11-27');
  assert.equal(verifyMoves(lv, ''), undefined);
  assert.equal(verifyMoves(lv, 'XYZ'), undefined);
  assert.equal(verifyMoves(lv, 'U'.repeat(500)), undefined);
});

test('puzzle numbering and difficulty', () => {
  assert.equal(puzzleNumber('2026-11-27'), 1);
  assert.equal(puzzleNumber('2026-12-01'), 5);
  assert.equal(difficultyFor('2026-11-30'), 'easy'); // Monday
  assert.equal(difficultyFor('2026-11-28'), 'hard'); // Saturday
});
