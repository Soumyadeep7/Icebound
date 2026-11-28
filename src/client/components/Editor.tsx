import { useMemo, useState } from 'react';
import { navigateTo, showToast } from '@devvit/web/client';
import type { CreateLevelResponse } from '../../shared/api';
import { findCell, generateLevel, solve, step, validateShape, type Cell, type Difficulty, type Dir, type Level, type Pos } from '../../shared/puzzle';
import { postJson } from '../lib/api';
import { Board } from './Board';

const TOOLS: { cell: Cell; label: string; swatch: string }[] = [
  { cell: '#', label: 'Rock', swatch: 'bg-slate-700' },
  { cell: '.', label: 'Ice', swatch: 'bg-sky-100 ring-1 ring-sky-300' },
  { cell: 'S', label: 'Start', swatch: 'bg-[#d93900] rounded-full' },
  { cell: 'G', label: 'Goal', swatch: 'border-2 border-dashed border-orange-500 rounded-full' },
];

const blank = (n: number): Level => {
  const cells = Array<string>(n * n).fill('.');
  cells[0] = 'S';
  cells[n * n - 1] = 'G';
  return { w: n, h: n, cells: cells.join('') };
};

export const Editor = () => {
  const [size, setSize] = useState(7);
  const [level, setLevel] = useState<Level>(() => blank(7));
  const [tipSeen, setTipSeen] = useState(false);
  const [tool, setTool] = useState<Cell>('#');
  const [title, setTitle] = useState('');
  const [showSol, setShowSol] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const shape = validateShape(level);
  const sol = useMemo(() => solve(level), [level]);

  const paint = (x: number, y: number) => {
    setLevel((lv) => {
      const cells = [...lv.cells];
      const i = y * lv.w + x;
      if (tool === 'S' || tool === 'G') {
        if (cells[i] === tool) return lv;
        const old = cells.indexOf(tool);
        const other = tool === 'S' ? 'G' : 'S';
        // Dropping start on the goal (or vice versa) swaps them instead of deleting one.
        if (old >= 0) cells[old] = cells[i] === other ? other : '.';
      } else if (cells[i] === 'S' || cells[i] === 'G') {
        return lv; // don't erase start/goal with a terrain brush
      }
      cells[i] = tool;
      return { ...lv, cells: cells.join('') };
    });
  };

  const randomize = () => {
    const pick: Difficulty = size <= 7 ? 'easy' : size === 8 ? 'medium' : 'hard';
    const lv = generateLevel(`edit:${Date.now()}:${Math.random()}`, pick);
    setSize(lv.w);
    setLevel({ w: lv.w, h: lv.h, cells: lv.cells });
    setShowSol(false);
  };

  const resize = (n: number) => {
    setSize(n);
    setLevel(blank(n));
  };

  const publish = async () => {
    setPublishing(true);
    try {
      const res = await postJson<CreateLevelResponse>('/api/create-level', { title, level });
      showToast(`Published! Par ${res.par}`);
      navigateTo(res.url);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Publish failed');
    } finally {
      setPublishing(false);
    }
  };

  const status = !shape.ok
    ? { tone: 'text-amber-300', text: shape.error }
    : !sol
      ? {
          tone: 'text-rose-300',
          text: 'No route yet: rocks block every path from the start to the goal. Remove a rock to open a way.',
        }
      : sol.par < 6
        ? { tone: 'text-amber-300', text: `Solvable in ${sol.par} — needs at least 6 steps` }
        : { tone: 'text-emerald-300', text: `Solvable · par ${sol.par}` };

  const canPublish = shape.ok && !!sol && sol.par >= 3 && title.trim().length >= 3 && !publishing;

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <div className="flex w-full flex-wrap items-center justify-center gap-1.5">
        {TOOLS.map((t) => (
          <button
            key={t.cell}
            onClick={() => setTool(t.cell)}
            className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition ${tool === t.cell ? 'bg-white text-slate-900' : 'bg-white/10 text-sky-100 hover:bg-white/20'}`}
          >
            <span className={`inline-block h-3.5 w-3.5 ${t.swatch}`} />
            {t.label}
          </button>
        ))}
      </div>

      {!tipSeen && (
        <div className="flex w-full max-w-[380px] items-start gap-2 rounded-xl bg-white/10 p-3 text-xs text-sky-100">
          <p className="flex-1">
            Pick a brush, then tap cells. Build a maze of rocks so the shortest route from start to goal winds
            around. Not sure where to start? Hit <b>🎲 Random</b> and tweak it.
          </p>
          <button className="text-sky-300" onClick={() => setTipSeen(true)} aria-label="Dismiss tip">
            ✕
          </button>
        </div>
      )}

      <div className="w-full max-w-[380px]">
        <Board level={level} onCellPointer={(x, y) => paint(x, y)} trail={showSol && sol ? replayTrail(level, sol.path) : []} />
      </div>

      <p className={`max-w-[380px] text-center text-sm font-medium ${status.tone}`}>{status.text}</p>

      <div className="flex items-center gap-2 text-xs text-sky-200">
        <label className="flex items-center gap-1">
          Size
          <select
            value={size}
            onChange={(e) => resize(Number(e.target.value))}
            className="rounded bg-white/10 px-1.5 py-1 text-white"
          >
            {[7, 8, 9].map((n) => (
              <option key={n} value={n} className="text-slate-900">
                {n}×{n}
              </option>
            ))}
          </select>
        </label>
        <button className="rounded bg-white/10 px-2 py-1 hover:bg-white/20" onClick={() => setLevel(blank(size))}>
          Clear
        </button>
        <button className="rounded bg-white/10 px-2 py-1 hover:bg-white/20" onClick={randomize}>
          🎲 Random
        </button>
        <button
          className="rounded bg-white/10 px-2 py-1 hover:bg-white/20 disabled:opacity-40"
          disabled={!sol}
          onClick={() => setShowSol((s) => !s)}
        >
          {showSol ? 'Hide' : 'Show'} route
        </button>
      </div>

      <div className="flex w-full max-w-[380px] gap-2">
        <input
          value={title}
          maxLength={40}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Level title"
          className="min-w-0 flex-1 rounded-full bg-white/10 px-4 py-2 text-sm text-white placeholder:text-sky-200/60 outline-none focus:ring-2 focus:ring-sky-300"
        />
        <button
          onClick={() => void publish()}
          disabled={!canPublish}
          className="rounded-full bg-[#d93900] px-4 py-2 text-sm font-bold text-white transition hover:bg-[#c23300] disabled:opacity-40"
        >
          {publishing ? 'Posting…' : 'Publish'}
        </button>
      </div>
      <p className="max-w-[380px] text-center text-[11px] text-sky-200/70">
        Publishing creates a new post in this community. Everyone can play it and race for the top of its leaderboard.
      </p>
    </div>
  );
};


const replayTrail = (lv: Level, path: Dir[]): Pos[] => {
  let p = findCell(lv, 'S');
  if (!p) return [];
  const out: Pos[] = [];
  for (const d of path) {
    p = step(lv, p, d);
    out.push(p);
  }
  return out;
};
