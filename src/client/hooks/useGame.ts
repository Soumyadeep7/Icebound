import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { findCell, slide, type Dir, type Level, type Pos } from '../../shared/puzzle';

const MS_PER_CELL = 55;

export const useGame = (level: Level | null, onSolved: (moves: string) => void) => {
  const start = useMemo(() => (level ? findCell(level, 'S') : undefined), [level]);
  const goal = useMemo(() => (level ? findCell(level, 'G') : undefined), [level]);
  /** Resting positions after each move (start excluded). */
  const [history, setHistory] = useState<Pos[]>([]);
  const [moves, setMoves] = useState('');
  const [slideMs, setSlideMs] = useState(0);
  const busy = useRef(false);
  const solvedRef = useRef(false);

  const pos = history[history.length - 1] ?? start;
  const solved = !!pos && !!goal && pos.x === goal.x && pos.y === goal.y && moves.length > 0;

  const move = useCallback(
    (dir: Dir) => {
      if (!level || !pos || busy.current || solvedRef.current) return;
      const next = slide(level, pos, dir);
      if (next.x === pos.x && next.y === pos.y) return;
      const dist = Math.abs(next.x - pos.x) + Math.abs(next.y - pos.y);
      const ms = Math.min(420, 90 + dist * MS_PER_CELL);
      busy.current = true;
      setSlideMs(ms);
      setHistory((h) => [...h, next]);
      const newMoves = moves + dir;
      setMoves(newMoves);
      window.setTimeout(() => {
        busy.current = false;
        if (goal && next.x === goal.x && next.y === goal.y) {
          solvedRef.current = true;
          onSolved(newMoves);
        }
      }, ms);
    },
    [level, pos, goal, moves, onSolved]
  );

  const undo = useCallback(() => {
    if (busy.current || solvedRef.current || history.length === 0) return;
    setSlideMs(140);
    setHistory((h) => h.slice(0, -1));
    setMoves((m) => m.slice(0, -1));
  }, [history.length]);

  const reset = useCallback(() => {
    if (busy.current || !start) return;
    solvedRef.current = false;
    setSlideMs(0);
    setHistory([]);
    setMoves('');
  }, [start]);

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

  return { pos, moves, history, slideMs, solved, move, undo, reset };
};
