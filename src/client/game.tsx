import './index.css';

import { StrictMode, useCallback, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { showToast } from '@devvit/web/client';
import type { InitResponse, ShareResponse, SolveResponse } from '../shared/api';
import { ARROW, compressArrows, starsFor, type Dir } from '../shared/puzzle';
import { Board } from './components/Board';
import { Editor } from './components/Editor';
import { useGame } from './hooks/useGame';
import { getJson, postJson } from './lib/api';

type Tab = 'play' | 'board' | 'create';

const HELP_KEY = 'icebound:seenHelp';
const seenHelp = () => {
  try {
    return localStorage.getItem(HELP_KEY) === '1';
  } catch {
    return false;
  }
};
const markHelp = () => {
  try {
    localStorage.setItem(HELP_KEY, '1');
  } catch {
    /* storage unavailable */
  }
};

export const App = () => {
  const [data, setData] = useState<InitResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('play');
  const [result, setResult] = useState<(SolveResponse & { path: string }) | null>(null);
  const [showHelp, setShowHelp] = useState(() => !seenHelp());
  const [sharing, setSharing] = useState(false);
  const [shared, setShared] = useState(false);

  useEffect(() => {
    getJson<InitResponse>('/api/init')
      .then(setData)
      .catch((e: unknown) => setLoadError(e instanceof Error ? e.message : 'Failed to load'));
  }, []);

  const onSolved = useCallback(
    (moves: string) => {
      postJson<SolveResponse>('/api/solve', { moves })
        .then((r) => {
          setResult({ ...r, path: moves });
          setData((d) =>
            d ? { ...d, best: r.best, stats: r.stats, leaderboard: r.leaderboard, solvers: r.solvers, myRank: r.myRank } : d
          );
        })
        .catch((e: unknown) => {
          // Logged-out players still get the win screen, just without a recorded score.
          setResult({
            type: 'solve', moves: moves.length, best: moves.length, improved: false,
            stats: data?.stats ?? { streak: 0, maxStreak: 0, solved: 0, lastDaily: null },
            leaderboard: data?.leaderboard ?? [], solvers: data?.solvers ?? 0, myRank: null, path: moves,
          });
          showToast(e instanceof Error ? e.message : 'Could not save score');
        });
    },
    [data]
  );

  const game = useGame(data?.puzzle.level ?? null, onSolved);

  const share = async () => {
    if (!result) return;
    setSharing(true);
    try {
      await postJson<ShareResponse>('/api/share', { moves: result.path });
      setShared(true);
      showToast('Result posted to the comments');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Share failed');
    } finally {
      setSharing(false);
    }
  };

  const copy = async () => {
    if (!result || !data) return;
    const p = data.puzzle;
    const label = p.kind === 'daily' ? `Icebound #${p.number}` : `Icebound “${p.title}”`;
    const text = `🧊 ${label} — ${result.moves} steps (par ${p.par}) ${'⭐'.repeat(starsFor(result.moves, p.par))}`;
    try {
      await navigator.clipboard.writeText(text);
      showToast('Copied!');
    } catch {
      showToast(text);
    }
  };

  const playAgain = () => {
    setResult(null);
    setShared(false);
    game.reset();
  };

  if (loadError) return <Shell><p className="mt-20 text-center text-rose-200">{loadError}</p></Shell>;
  if (!data) return <Shell><p className="mt-20 animate-pulse text-center text-sky-100">Freezing the rink…</p></Shell>;

  const p = data.puzzle;
  const heading = p.kind === 'daily' ? `Daily #${p.number}` : `“${p.title}”`;
  const sub = p.kind === 'daily' ? p.date : `by u/${p.author}`;
  const over = game.moves.length - p.par;

  return (
    <Shell>
      <header className="flex w-full max-w-[420px] items-center justify-between">
        <div>
          <h1 className="text-xl font-black tracking-tight text-white">🧊 Icebound</h1>
          <p className="text-xs text-sky-200">
            {heading} · {sub}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Stat label="streak" value={`🔥${data.stats.streak}`} />
          <button
            aria-label="How to play"
            onClick={() => setShowHelp(true)}
            className="h-8 w-8 rounded-full bg-white/10 font-bold text-sky-100 hover:bg-white/20"
          >
            ?
          </button>
        </div>
      </header>

      <nav className="flex w-full max-w-[420px] rounded-full bg-white/10 p-1 text-sm font-semibold">
        {(['play', 'board', 'create'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 rounded-full py-1.5 transition ${tab === t ? 'bg-white text-slate-900' : 'text-sky-100 hover:bg-white/10'}`}
          >
            {t === 'play' ? 'Play' : t === 'board' ? `Leaderboard (${data.solvers})` : 'Create'}
          </button>
        ))}
      </nav>

      {tab === 'play' && (
        <section className="flex w-full max-w-[420px] flex-col items-center gap-3">
          <div className="flex w-full items-center justify-between text-sm">
            <span className="text-sky-100">
              Moves <b className="text-lg text-white tabular-nums">{game.moves.length}</b>
            </span>
            <span className={`text-sky-100 ${over > 0 ? 'text-amber-300' : ''}`}>
              Par <b className="text-lg text-white">{p.par}</b>
            </span>
            <span className="text-sky-100">
              Best <b className="text-lg text-white">{data.best ?? '—'}</b>
            </span>
          </div>

          <div className="w-full">
            <Board
              level={p.level}
              puck={game.pos}
              animMs={game.animMs}
              solved={game.solved}
              onSwipe={game.move}
              onCellClick={game.moveTo}
              bump={game.bump}
              trail={game.history}
            />
          </div>

          <DPad onMove={game.move} onUndo={game.undo} onReset={game.reset} hint={game.hint} />
          <button
            onClick={game.showHint}
            className="rounded-full bg-amber-300/15 px-4 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-300/25"
          >
            💡 {game.hint ? `Try ${ARROW[game.hint]}` : 'Hint'}
            {game.hintsUsed > 0 && <span className="ml-1 text-amber-200/60">({game.hintsUsed} used)</span>}
          </button>
          <p className="text-[11px] text-sky-200/70">Tap a highlighted cell to walk there, or step with the arrows.</p>
        </section>
      )}

      {tab === 'board' && (
        <section className="w-full max-w-[420px] rounded-2xl bg-white/10 p-4">
          <h2 className="mb-2 text-sm font-bold text-white">Fewest moves on this puzzle</h2>
          {data.leaderboard.length === 0 ? (
            <p className="py-6 text-center text-sm text-sky-200">No solves yet. Be the first!</p>
          ) : (
            <ol className="divide-y divide-white/10">
              {data.leaderboard.map((e) => (
                <li
                  key={e.username}
                  className={`flex items-center justify-between py-2 text-sm ${e.username === data.username ? 'font-bold text-orange-300' : 'text-sky-50'}`}
                >
                  <span>
                    <span className="mr-2 inline-block w-6 text-right tabular-nums text-sky-300">{e.rank}.</span>
                    u/{e.username}
                  </span>
                  <span className="tabular-nums">
                    {e.moves} {'⭐'.repeat(starsFor(e.moves, p.par))}
                  </span>
                </li>
              ))}
            </ol>
          )}
          {data.myRank && data.myRank > 10 && (
            <p className="mt-2 text-center text-xs text-sky-200">You're #{data.myRank} of {data.solvers}</p>
          )}
          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            <Stat label="streak" value={`🔥${data.stats.streak}`} />
            <Stat label="best streak" value={String(data.stats.maxStreak)} />
            <Stat label="solved" value={String(data.stats.solved)} />
          </div>
        </section>
      )}

      {tab === 'create' && <Editor />}

      {result && tab === 'play' && (
        <Modal>
          <p className="text-4xl">{'⭐'.repeat(starsFor(result.moves, p.par))}</p>
          <h2 className="mt-1 text-2xl font-black text-slate-900">
            {result.moves <= p.par ? (result.moves < p.par ? 'Under par?!' : 'Perfect route!') : 'Home safe!'}
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {result.moves} steps · par {p.par}
            {result.myRank ? ` · #${result.myRank} of ${result.solvers}` : ''}
          </p>
          <p className="mt-2 break-all text-lg leading-tight">{compressArrows(result.path)}</p>
          {game.hintsUsed > 0 && <p className="mt-1 text-xs text-slate-500">💡 {game.hintsUsed} hint{game.hintsUsed > 1 ? 's' : ''} used</p>}
          {p.kind === 'daily' && result.stats.streak > 0 && (
            <p className="mt-2 text-sm font-semibold text-orange-600">🔥 {result.stats.streak}-day streak</p>
          )}
          <div className="mt-4 flex w-full flex-col gap-2">
            <button
              disabled={sharing || shared}
              onClick={() => void share()}
              className="rounded-full bg-[#d93900] py-2.5 font-bold text-white hover:bg-[#c23300] disabled:opacity-50"
            >
              {shared ? 'Posted ✓' : sharing ? 'Posting…' : 'Post result as comment'}
            </button>
            <div className="flex gap-2">
              <button onClick={() => void copy()} className="flex-1 rounded-full bg-slate-100 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-200">
                Copy
              </button>
              <button onClick={playAgain} className="flex-1 rounded-full bg-slate-100 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-200">
                {result.moves > p.par ? 'Try for par' : 'Replay'}
              </button>
              <button onClick={() => setTab('board')} className="flex-1 rounded-full bg-slate-100 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-200">
                Ranks
              </button>
            </div>
          </div>
        </Modal>
      )}

      {showHelp && (
        <Modal>
          <h2 className="text-xl font-black text-slate-900">How to play</h2>
          <ul className="mt-3 space-y-2 text-left text-sm text-slate-700">
            <li>🟠 Move the puck <b>one cell at a time</b> with the arrows, a swipe, or the keyboard.</li>
            <li>👆 Or <b>tap a highlighted cell</b> in the same row or column to walk straight there.</li>
            <li>🪨 <b>Rocks</b> block the way. Find the shortest route to the 🎯 goal.</li>
            <li>💡 Stuck? Tap <b>Hint</b> to see the next best move from where you are.</li>
            <li>⭐ Match par for 3 stars. A new puzzle drops every day at 00:00 UTC.</li>
            <li>🛠️ Build your own level in <b>Create</b>. It gets its own post.</li>
          </ul>
          <button
            onClick={() => (markHelp(), setShowHelp(false))}
            className="mt-4 w-full rounded-full bg-[#d93900] py-2.5 font-bold text-white hover:bg-[#c23300]"
          >
            Let's go
          </button>
        </Modal>
      )}
    </Shell>
  );
};

const Shell = ({ children }: { children: ReactNode }) => (
  <div className="flex min-h-screen flex-col items-center gap-3 bg-gradient-to-b from-sky-900 via-sky-950 to-slate-950 px-3 py-4">
    {children}
  </div>
);

const Stat = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-xl bg-white/10 px-2.5 py-1 text-center">
    <div className="text-sm font-bold text-white tabular-nums">{value}</div>
    <div className="text-[10px] uppercase tracking-wide text-sky-200">{label}</div>
  </div>
);

const Modal = ({ children }: { children: ReactNode }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
    <div className="flex w-full max-w-[340px] flex-col items-center rounded-3xl bg-white p-5 text-center shadow-2xl">
      {children}
    </div>
  </div>
);

const DPad = ({
  onMove,
  onUndo,
  onReset,
  hint,
}: {
  onMove: (d: Dir) => void;
  onUndo: () => void;
  onReset: () => void;
  hint: Dir | null;
}) => {
  const base = 'h-12 w-12 rounded-2xl text-xl active:scale-95 transition';
  const cls = (d: Dir) =>
    `${base} ${hint === d ? 'bg-amber-400 text-slate-900 ring-4 ring-amber-200/60 animate-pulse' : 'bg-white/15 text-white active:bg-white/30'}`;
  const small = 'h-10 rounded-full bg-white/10 px-4 text-xs font-semibold text-sky-100 hover:bg-white/20';
  return (
    <div className="flex items-center gap-4">
      <button className={small} onClick={onUndo}>↶ Undo</button>
      <div className="grid grid-cols-3 gap-1">
        <span />
        <button aria-label="Up" className={cls('U')} onClick={() => onMove('U')}>▲</button>
        <span />
        <button aria-label="Left" className={cls('L')} onClick={() => onMove('L')}>◀</button>
        <span />
        <button aria-label="Right" className={cls('R')} onClick={() => onMove('R')}>▶</button>
        <span />
        <button aria-label="Down" className={cls('D')} onClick={() => onMove('D')}>▼</button>
        <span />
      </div>
      <button className={small} onClick={onReset}>⟲ Reset</button>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
