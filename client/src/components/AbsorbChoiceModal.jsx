import { useState, useEffect } from 'react';
import { socket } from '../socket';
import UnitIcon from './UnitIcon';
import { getUnitMeta } from '../config/unitMeta';

export default function AbsorbChoiceModal({ roomId, currentUserId, initialChoice }) {
  const [choice, setChoice] = useState(initialChoice || null);
  const [secondsLeft, setSecondsLeft] = useState(initialChoice ? initialChoice.secondsLeft : 0);
  const [picked, setPicked] = useState([]);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState(null);
  const [confirmingResign, setConfirmingResign] = useState(false);

  useEffect(() => {
    const onRequired = (data) => {
      if (data.roomId !== roomId) return;
      setChoice(data);
      setSecondsLeft(data.secondsLeft);
      setPicked([]);
      setSent(false);
      setError(null);
      setConfirmingResign(false);
    };
    const onResolved = (data) => {
      if (data.roomId === roomId) setChoice(null);
    };
    const onRejected = () => {
      setPicked([]);
      setSent(false);
      setError('That choice was not accepted. Try again.');
    };
    socket.on('ABSORB_CHOICE_REQUIRED', onRequired);
    socket.on('ABSORB_CHOICE_RESOLVED', onResolved);
    socket.on('ABSORB_CHOICE_REJECTED', onRejected);
    return () => {
      socket.off('ABSORB_CHOICE_REQUIRED', onRequired);
      socket.off('ABSORB_CHOICE_RESOLVED', onResolved);
      socket.off('ABSORB_CHOICE_REJECTED', onRejected);
    };
  }, [roomId]);

  const pending = choice !== null;
  useEffect(() => {
    if (!pending) return undefined;
    const id = setInterval(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(id);
  }, [pending]);

  if (!choice) return null;

  const isDefender = choice.defenderId === currentUserId;

  const togglePick = (unitId) => {
    if (sent) return;
    const next = picked.includes(unitId) ? picked.filter((id) => id !== unitId) : [...picked, unitId];
    setPicked(next);
    setError(null);
    if (next.length === choice.count) {
      setSent(true);
      socket.emit('CHOOSE_ABSORB', { roomId, unitIds: next });
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-sm bg-[#1A202C] border border-[#FFB800] rounded-lg p-5 text-center">
        {isDefender ? (
          <>
            <p className="text-[#FFB800] font-bold mb-1">ENEMY BLAST</p>
            <p className="text-gray-300 text-sm mb-3">
              Choose which unit{choice.count > 1 ? 's' : ''} your Protector shields ({choice.count} of {choice.options.length})
            </p>
            <div className="flex flex-col gap-2">
              {choice.options.map((option) => (
                <button
                  key={option.unitId}
                  disabled={sent}
                  onClick={() => togglePick(option.unitId)}
                  className={`flex items-center gap-3 px-3 py-2 rounded border ${picked.includes(option.unitId) ? 'border-[#00FF66]' : 'border-cyan-500/20'} bg-[#0B0E14] text-white disabled:opacity-60`}
                >
                  <UnitIcon type={option.unitType} className="w-5 h-5 text-[#00D2FF]" />
                  <span className="flex-1 text-left">{getUnitMeta(option.unitType).label}</span>
                  <span className="text-sm text-gray-400">HP {option.hp} / {option.maxHp}</span>
                </button>
              ))}
            </div>
            {error && <p className="text-[#FF2E63] text-sm mt-2">{error}</p>}
          </>
        ) : (
          <p className="text-gray-300">Waiting for opponent to choose...</p>
        )}
        <p className="text-[#00D2FF] font-semibold mt-3">{secondsLeft}s</p>
        <button
          className="mt-3 text-xs text-[#FF2E63] underline"
          onClick={() => {
            if (confirmingResign) socket.emit('RESIGN', { roomId });
            else setConfirmingResign(true);
          }}
        >
          {confirmingResign ? 'Click again to resign' : 'Resign'}
        </button>
      </div>
    </div>
  );
}
