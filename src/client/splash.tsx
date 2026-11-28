import './index.css';

import { context, requestExpandedMode } from '@devvit/web/client';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import type { IceboundPostData } from '../shared/api';
import { Board } from './components/Board';

const isPuzzle = (v: unknown): v is IceboundPostData =>
  !!v && typeof v === 'object' && 'kind' in v && 'level' in v && 'par' in v;

export const Splash = () => {
  const pd: unknown = context.postData;
  const puzzle = isPuzzle(pd) ? pd : null;
  const heading = !puzzle
    ? "Today's puzzle"
    : puzzle.kind === 'daily'
      ? `Daily #${puzzle.number}`
      : `“${puzzle.title}” by u/${puzzle.author}`;

  return (
    <div className="flex h-full min-h-screen items-center justify-center gap-5 bg-gradient-to-br from-sky-800 via-sky-950 to-slate-950 p-4">
      {puzzle && (
        <div className="w-[42%] max-w-[220px] shrink-0">
          <Board level={puzzle.level} compact />
        </div>
      )}
      <div className="flex flex-col items-start gap-2">
        <h1 className="text-3xl font-black tracking-tight text-white">🧊 Icebound</h1>
        <p className="text-sm font-semibold text-sky-200">{heading}</p>
        {puzzle && <p className="text-sm text-sky-100">Par {puzzle.par}: can you slide home in that many?</p>}
        <button
          className="mt-1 rounded-full bg-[#d93900] px-6 py-2.5 font-bold text-white shadow-lg transition hover:bg-[#c23300]"
          onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
        >
          Play
        </button>
      </div>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
