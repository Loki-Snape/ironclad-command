export default function PlayerCard({ side, username, isYou, isTurn, unitsAlive, unitsTotal, elo, rank }) {
  const color = side === 'BLUE' ? '#00D2FF' : '#FF2E63';
  return (
    <div
      className="bg-[#1A202C] border rounded-lg p-3"
      style={{ borderColor: isTurn ? color : 'rgba(6, 182, 212, 0.2)' }}
    >
      <div className="flex items-center gap-2">
        <div className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: color }} />
        <span className="text-xs font-semibold tracking-wider" style={{ color }}>{side}</span>
        {isYou && (
          <span className="text-[10px] px-1.5 py-0.5 rounded border border-[#00FF66] text-[#00FF66]">YOU</span>
        )}
      </div>
      <p className="text-white font-bold text-lg truncate mt-1" title={username}>{username}</p>
      <div className="flex gap-4 mt-2 text-xs">
        <span className="text-gray-400">
          ELO <span className="text-[#00D2FF] font-bold">{typeof elo === 'number' ? elo : '--'}</span>
        </span>
        <span className="text-gray-400">
          Rank <span className="text-white font-bold">{typeof rank === 'number' ? '#' + rank : '--'}</span>
        </span>
      </div>
      <p className={`text-xs mt-2 ${isTurn ? 'text-[#00FF66] animate-pulse' : 'text-gray-500'}`}>
        {isTurn ? 'Taking their turn' : 'Waiting'}
      </p>
      <p className="text-gray-400 text-xs mt-1">Mechs alive: {unitsAlive} / {unitsTotal}</p>
    </div>
  );
}
