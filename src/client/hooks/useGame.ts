import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { findCell, linePath, solveFrom, step, type Dir, type Level, type Pos } from '../../shared/puzzle';

const MS_PER_CELL = 70;

export const useGame = (level: Level | null, onSolved: (moves: string) => void) => {
  const start = useMemo(() => (level ? findCell(level, 'S') : undefined), [level]);
  const goal = useMemo(() => (level ? findCell(level, 'G') : undefined), [level]);
  /** Position after each single step (start excluded). */
  const [history, setHistory] = useState<Pos[]>([]);
  const [moves, setMoves] = useState('');
  const [animMs, setAnimMs] = useState(0);
  const [hint, setHint] = useState<Dir | null>(null);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [bump, setBump] = useState(0);
  const busy = useRef(false);
  const solvedRef = useRef(false);

  const pos = history[history.length - 1] ?? start;
  const solved = !!pos && !!goal && pos.x === goal.x && pos.y === goal.y && moves.length > 0;

  /** Applies a list of single steps as one animated movement. */
  const apply = useCallback(
    (dirs: Dir[]) => {
      if (!level || !pos || busy.current || solvedRef.current || dirs.length === 0) return;
      const trail: Pos[] = [];
      let p = pos;
      for (const d of dirs) {
        p = step(level, p, d);
        trail.push(p);
      }
      const ms = Math.min(450, 40 + dirs.length * MS_PER_CELL);
      busy.current = true;
      setHint(null);
      setAnimMs(ms);
      setHistory((h) => [...h, ...trail]);
      const newMoves = moves + dirs.join('');
      setMoves(newMoves);
      window.setTimeout(() => {
        busy.current = false;
        if (goal && p.x === goal.x && p.y === goal.y) {
          solvedRef.current = true;
          onSolved(newMoves);
        }
      }, ms);
    },
    [level, pos, goal, moves, onSolved]
  );

  /** One step in a direction; a blocked move just wiggles the board. */
  const move = useCallback(
    (dir: Dir) => {
      if (!level || !pos) return;
      const next = step(level, pos, dir);
      if (next.x === pos.x && next.y === pos.y) {
        setBump((b) => b + 1);
        return;
      }
      apply([dir]);
    },
    [level, pos, apply]
  );

  /** Click a cell: walk straight there if it's in line and nothing blocks the way. */
  const moveTo = useCallback(
    (x: number, y: number) => {
      if (!level || !pos) return;
      const path = linePath(level, pos, { x, y });
      if (!path) {
        if (x !== pos.x || y !== pos.y) setBump((b) => b + 1);
        return;
      }
      apply(path);
    },
    [level, pos, apply]
  );

  const undo = useCallback(() => {
    if (busy.current || solvedRef.current || history.length === 0) return;
    setHint(null);
    setAnimMs(90);
    setHistory((h) => h.slice(0, -1));
    setMoves((m) => m.slice(0, -1));
  }, [history.length]);

  const reset = useCallback(() => {
    if (busy.current || !start) return;
    solvedRef.current = false;
    setAnimMs(0);
    setHistory([]);
    setMoves('');
    setHint(null);
    setHintsUsed(0);
  }, [start]);

  const showHint = useCallback(() => {
    if (!level || !pos || busy.current || solvedRef.current) return;
    const next = solveFrom(level, pos)?.path[0];
    if (!next) return;
    setHint(next);
    setHintsUsed((n) => n + 1);
  }, [level, pos]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const map: Record<string, Dir> = {
        ArrowUp: 'U', ArrowDown: 'D', ArrowLeft: 'L', ArrowRight: 'R',
        w: 'U', s: 'D', a: 'L', d: 'R',
      };
      const dir = map[e.key];
      if (dir) {
        e.preventDefault();
        move(dir);
      } else if (e.key === 'z' || e.key === 'Backspace') undo();
      else if (e.key === 'r') reset();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [move, undo, reset]);

  return { pos, moves, history, animMs, solved, bump, move, moveTo, undo, reset, hint, hintsUsed, showHint };
};
