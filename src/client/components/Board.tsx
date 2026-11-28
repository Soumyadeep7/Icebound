import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { DIRS, step, type Dir, type Level, type Pos } from '../../shared/puzzle';

type BoardProps = {
  level: Level;
  /** Puck position; omit to show the start cell's puck (editor/preview). */
  puck?: Pos | undefined;
  /** ms for the current puck animation. */
  animMs?: number;
  /** Play mode: tap a cell in line with the puck to walk there. */
  onCellClick?: (x: number, y: number) => void;
  /** Increment to play a short "blocked" shake. */
  bump?: number;
  solved?: boolean;
  onSwipe?: (dir: Dir) => void;
  onCellPointer?: (x: number, y: number, phase: 'down' | 'enter') => void;
  /** Visited resting cells for the trail. */
  trail?: Pos[];
  compact?: boolean;
};

const cellClass = (c: string) => {
  switch (c) {
    case '#':
      return 'bg-slate-700 shadow-[inset_0_-4px_0_rgba(0,0,0,0.35)] rounded-md';
    case '*':
      return 'bg-white rounded-md bg-[radial-gradient(circle,rgba(148,163,184,.55)_1px,transparent_1.5px)] [background-size:6px_6px]';
    default:
      return 'bg-sky-100/90 rounded-sm';
  }
};

export const Board = ({
  level,
  puck,
  animMs = 0,
  solved,
  onSwipe,
  onCellPointer,
  onCellClick,
  bump = 0,
  trail,
  compact,
}: BoardProps) => {
  const start = useRef<{ x: number; y: number } | null>(null);
  const startIdx = level.cells.indexOf('S');
  const goalIdx = level.cells.indexOf('G');
  const p = puck ?? (startIdx >= 0 ? { x: startIdx % level.w, y: Math.floor(startIdx / level.w) } : undefined);

  const onDown = (e: ReactPointerEvent) => {
    start.current = { x: e.clientX, y: e.clientY };
  };
  const onUp = (e: ReactPointerEvent) => {
    const s = start.current;
    start.current = null;
    if (!s || !onSwipe) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    onSwipe(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'R' : 'L') : dy > 0 ? 'D' : 'U');
  };

  // Cells reachable with one click: straight lines from the puck until a rock or edge.
  const reach = new Set<number>();
  if (onCellClick && p && !solved) {
    for (const d of DIRS) {
      let cur = p;
      for (;;) {
        const n = step(level, cur, d);
        if (n.x === cur.x && n.y === cur.y) break;
        reach.add(n.y * level.w + n.x);
        cur = n;
      }
    }
  }

  const trailSet = new Set((trail ?? []).map((t) => t.y * level.w + t.x));
  const gap = compact ? 'gap-px p-1' : 'gap-[3px] p-2';

  return (
    <div
      key={bump}
      className={`${bump > 0 ? 'animate-[shake_.25s_ease-in-out]' : ''} relative select-none touch-none rounded-xl bg-sky-300/60 ring-1 ring-sky-200/40 ${compact ? '' : 'shadow-xl shadow-sky-950/40'}`}
      style={{ aspectRatio: `${level.w} / ${level.h}` }}
      onPointerDown={onDown}
      onPointerUp={onUp}
      onPointerCancel={() => (start.current = null)}
    >
      <div
        className={`grid h-full w-full ${gap}`}
        style={{ gridTemplateColumns: `repeat(${level.w}, 1fr)`, gridTemplateRows: `repeat(${level.h}, 1fr)` }}
      >
        {[...level.cells].map((c, i) => {
          const x = i % level.w;
          const y = Math.floor(i / level.w);
          return (
            <div
              key={i}
              className={`relative ${cellClass(c)} ${onCellPointer ? 'cursor-pointer hover:brightness-95' : ''} ${reach.has(i) ? 'cursor-pointer !bg-sky-50 hover:!bg-amber-100' : ''}`}
              onClick={onCellClick ? () => onCellClick(x, y) : undefined}
              onPointerDown={onCellPointer ? (e) => (e.preventDefault(), onCellPointer(x, y, 'down')) : undefined}
              onPointerEnter={onCellPointer ? (e) => e.buttons === 1 && onCellPointer(x, y, 'enter') : undefined}
            >
              {i === goalIdx && (
                <div
                  className={`absolute inset-[14%] rounded-full border-[3px] border-dashed ${solved ? 'border-emerald-500 bg-emerald-300/50' : 'border-orange-500/80 bg-orange-200/40'}`}
                />
              )}
              {trailSet.has(i) && i !== goalIdx && <div className="absolute inset-[40%] rounded-full bg-sky-400/40" />}
              {onCellPointer && i === startIdx && !puck && (
                <div className="absolute inset-[12%] rounded-full border-2 border-dashed border-orange-500" />
              )}
            </div>
          );
        })}
      </div>
      {p && (
        <div
          className={`pointer-events-none absolute ${compact ? 'p-1' : 'p-2'}`}
          style={{ inset: 0 }}
        >
          <div className="relative h-full w-full">
            <div
              className="absolute flex items-center justify-center"
              style={{
                width: `${100 / level.w}%`,
                height: `${100 / level.h}%`,
                left: `${(p.x * 100) / level.w}%`,
                top: `${(p.y * 100) / level.h}%`,
                transition: `left ${animMs}ms ease-out, top ${animMs}ms ease-out`,
              }}
            >
              <div
                className={`h-[72%] w-[72%] rounded-full bg-gradient-to-br from-orange-400 to-[#d93900] shadow-[0_3px_0_rgba(0,0,0,.25),inset_0_2px_3px_rgba(255,255,255,.5)] ring-2 ring-white/70 ${solved ? 'animate-bounce' : ''}`}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
