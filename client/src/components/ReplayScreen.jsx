import { useEffect, useState } from 'react';
import { getReplay } from '../api/auth';
import Grave from './Grave';
import UnitIcon from './UnitIcon';
import MoveHistory from './MoveHistory';
import BackButton from './BackButton';

const STEP_MS = 900;
const END_TEXT = {
  resign: 'by resignation',
  forfeit: 'by forfeit',
  agreement: 'by agreement',
  mutual_skip: 'both players kept passing',
  no_damage: 'no damage for too long',
  repetition: 'position repeated',
  no_moves: 'no possible moves',
  mutual_destruction: 'both squads wiped out',
};

export default function ReplayScreen({ matchId, onBack }) {
  const [replay, setReplay] = useState(null);
  const [error, setError] = useState(null);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    let isMounted = true;
    window.scrollTo(0, 0);
    getReplay(matchId)
      .then((data) => { if (isMounted) setReplay(data); })
      .catch((err) => { if (isMounted) setError(err.message); });
    return () => { isMounted = false; };
  }, [matchId]);

  const last = replay ? replay.frames.length - 1 : 0;
  const running = playing && step < last;

  useEffect(() => {
    if (!running) return undefined;
    const id = setTimeout(() => setStep((s) => s + 1), STEP_MS);
    return () => clearTimeout(id);
  }, [running, step]);

  const back = <BackButton onClick={onBack} width="max-w-[504px]" />;

  if (!replay || replay.frames.length === 0) {
    return (
      <div className="board-bg min-h-screen flex flex-col items-center p-4 gap-6">
        {back}
        <p className="text-gray-300">{error || (replay ? 'This replay is empty.' : 'Loading replay...')}</p>
      </div>
    );
  }

  const { p1, p2 } = replay.players;
  const size = replay.gridSize;
  const frame = replay.frames[step];
  const units = replay.units.map((u, i) => {
    const [x, y, hp] = frame.s[i];
    return { ...u, x, y, hp };
  });
  const log = replay.frames.slice(0, step + 1).flatMap((f) => f.e);

  let status = `Step ${step} of ${last}`;
  if (step === last) {
    const winner = replay.winnerId === p1.userId ? p1.username : p2.username;
    const why = END_TEXT[replay.reason];
    status = `${replay.winnerId === null ? 'DRAW' : `${winner} wins`}${why ? ` (${why})` : ''}`;
  }

  const jump = (next) => {
    setPlaying(false);
    setStep(Math.max(0, Math.min(last, next)));
  };
  const togglePlay = () => {
    if (running) {
      setPlaying(false);
      return;
    }
    if (step === last) setStep(0);
    setPlaying(true);
  };

  const renderUnit = (unit) => {
    const color = unit.owner === p1.userId ? '#00D2FF' : '#FF2E63';
    if (unit.hp <= 0) return <Grave ownerColor={color} />;
    const ratio = unit.maxHp ? unit.hp / unit.maxHp : 0;
    return (
      <div className="relative flex items-center justify-center w-[82%] aspect-square rounded-full" style={{ backgroundColor: color }}>
        <UnitIcon type={unit.type} />
        <div className="absolute -bottom-0.5 left-0 right-0 h-1.5 bg-gray-700 rounded">
          <div
            className="h-full rounded"
            style={{ width: `${ratio * 100}%`, backgroundColor: ratio > 0.5 ? '#00FF66' : ratio > 0.25 ? '#FFB800' : '#FF2E63' }}
          />
        </div>
      </div>
    );
  };

  const control = 'flex-1 flex justify-center bg-[#1A202C] border border-cyan-500/20 text-[#00D2FF] py-2 rounded hover:border-[#00D2FF] transition disabled:opacity-40';
  const icon = (path) => (
    <svg viewBox="0 0 16 16" className="w-4 h-4" fill="currentColor" aria-hidden="true">
      <path d={path} />
    </svg>
  );
  const button = (label, path, onClick, disabled) => (
    <button type="button" className={control} onClick={onClick} disabled={disabled} aria-label={label} title={label}>
      {icon(path)}
    </button>
  );
  // On wide screens the board is as tall as the window allows, and the side panel matches it.
  const fit = 'lg:h-[min(calc(100vh_-_90px),calc(100vw_-_400px),720px)]';

  return (
    <div className="p-2 sm:p-4 bg-[#0B0E14] min-h-screen">
      <div className="w-full max-w-[504px] mx-auto lg:max-w-none lg:w-fit">
        <BackButton onClick={onBack} width="max-w-none" />
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:gap-5">
          <div
            className={`w-full grid self-start aspect-square lg:w-[min(calc(100vh_-_90px),calc(100vw_-_400px),720px)] lg:shrink-0 ${fit}`}
            style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${size}, minmax(0, 1fr))`, gap: '2px' }}
          >
            {Array.from({ length: size * size }, (_, i) => {
              const x = i % size;
              const y = Math.floor(i / size);
              const unit = units.find((u) => u.x === x && u.y === y);
              return (
                <div key={i} className="min-w-0 min-h-0 flex items-center justify-center border border-cyan-500/20 bg-[#1A202C]">
                  {unit && renderUnit(unit)}
                </div>
              );
            })}
          </div>

          <div className={`w-full flex flex-col gap-3 lg:w-[340px] lg:shrink-0 ${fit}`}>
            <div className="text-center">
              <p className="text-gray-500 text-xs tracking-wider">REPLAY</p>
              <p className="font-semibold break-all">
                <span className="text-[#00D2FF]">{p1.username}</span>
                <span className="text-gray-500"> vs </span>
                <span className="text-[#FF2E63]">{p2.username}</span>
              </p>
              <p className="text-[#FFB800] font-semibold">{status}</p>
            </div>
            <input
              type="range"
              aria-label="Replay position"
              min={0}
              max={last}
              value={step}
              onChange={(e) => jump(Number(e.target.value))}
              className="w-full accent-[#00D2FF]"
            />
            <div className="flex gap-2">
              {button('Start', 'M3 3h2v10H3zM13 3v10L6 8z', () => jump(0), step === 0)}
              {button('Prev', 'M11 3v10L4 8z', () => jump(step - 1), step === 0)}
              {button(running ? 'Pause' : 'Play', running ? 'M4 3h3v10H4zM9 3h3v10H9z' : 'M4 3l9 5-9 5z', togglePlay, last === 0)}
              {button('Next', 'M5 3l7 5-7 5z', () => jump(step + 1), step === last)}
              {button('End', 'M11 3h2v10h-2zM3 3l7 5-7 5z', () => jump(last), step === last)}
            </div>
            <div className="h-44 lg:h-auto lg:flex-1 lg:min-h-0">
              <MoveHistory log={log} players={replay.players} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
