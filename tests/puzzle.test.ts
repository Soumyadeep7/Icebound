import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  compressArrows, dailyLevel, difficultyFor, findCell, linePath, puzzleNumber, solve, solveFrom, step,
  validateShape, verifyMoves, type Level,
} from '../src/shared/puzzle.ts';

test('daily levels are deterministic, solvable and within par range', () => {
  for (let i = 0; i < 60; i++) {
    const key = new Date(Date.UTC(2026, 10, 27 + i)).toISOString().slice(0, 10);
    const a = dailyLevel(key);
    assert.equal(a.cells, dailyLevel(key).cells);
    const sol = solve(a);
    assert.ok(sol, `unsolvable ${key}`);
    assert.equal(sol.par, a.par);
    assert.ok(a.par >= 10, `${key} too easy: ${a.par}`);
    assert.equal(verifyMoves(a, sol.path.join('')), a.par);
    assert.ok(validateShape(a).ok);
  }
});

const lv: Level = { w: 5, h: 5, cells: 'S..#.' + '.....' + '.#...' + '.....' + '....G' };

test('step moves one cell and is blocked by rocks and edges', () => {
  assert.deepEqual(step(lv, { x: 0, y: 0 }, 'R'), { x: 1, y: 0 });
  assert.deepEqual(step(lv, { x: 0, y: 0 }, 'U'), { x: 0, y: 0 });
  assert.deepEqual(step(lv, { x: 2, y: 0 }, 'R'), { x: 2, y: 0 });
});

test('linePath walks straight lines and refuses blocked or diagonal targets', () => {
  assert.deepEqual(linePath(lv, { x: 0, y: 0 }, { x: 2, y: 0 }), ['R', 'R']);
  assert.equal(linePath(lv, { x: 0, y: 0 }, { x: 4, y: 0 }), undefined); // rock in the way
  assert.equal(linePath(lv, { x: 0, y: 0 }, { x: 1, y: 1 }), undefined); // diagonal
  assert.deepEqual(linePath(lv, { x: 0, y: 0 }, { x: 0, y: 4 }), ['D', 'D', 'D', 'D']);
});

test('verifyMoves rejects wrong or junk input', () => {
  const d = dailyLevel('2026-11-27');
  assert.equal(verifyMoves(d, ''), undefined);
  assert.equal(verifyMoves(d, 'XYZ'), undefined);
  assert.equal(verifyMoves(d, 'U'.repeat(500)), undefined);
});

test('hint from a wandering position still reaches the goal', () => {
  const d = dailyLevel('2026-11-28');
  let p = findCell(d, 'S')!;
  for (const m of ['L', 'D', 'U', 'R', 'D'] as const) p = step(d, p, m);
  const sol = solveFrom(d, p)!;
  for (const m of sol.path) p = step(d, p, m);
  assert.deepEqual(p, findCell(d, 'G'));
});

test('helpers', () => {
  assert.equal(puzzleNumber('2026-11-27'), 1);
  assert.equal(difficultyFor('2026-11-30'), 'easy');
  assert.equal(compressArrows('RRRDDL'), '➡️3 ⬇️2 ⬅️');
});
