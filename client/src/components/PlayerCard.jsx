export default function PlayerCard({ side, username, isYou, isTurn, unitsAlive, unitsTotal, elo, rank }) {
  const color = side === 'BLUE' ? '#00D2FF' : '#FF2E63';
  return (
    <div
      className="bg-[#1A202C] border rounded-lg px-3 py-2"
      style={{ borderColor: isTurn ? color : 'rgba(6, 182, 212, 0.2)' }}
    >
      <div className="flex items-center gap-2">
        <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
        <span className="text-xs font-semibold tracking-wider" style={{ color }}>{side}</span>
        {isYou && (
          <span className="text-[10px] px-1.5 rounded border border-[#00FF66] text-[#00FF66]">YOU</span>
        )}
        {isTurn && (
          <span className="ml-auto text-[10px] font-semibold text-[#00FF66] animate-pulse">TURN</span>
        )}
      </div>
      <p className="text-white font-bold text-base truncate leading-tight mt-1" title={username}>{username}</p>
      <div className="flex flex-wrap items-center gap-x-3 mt-1 text-[11px] text-gray-400">
        <span>
          ELO <span className="text-[#00D2FF] font-bold">{typeof elo === 'number' ? elo : '--'}</span>
        </span>
        <span>
          Rank <span className="text-white font-bold">{typeof rank === 'number' ? '#' + rank : '--'}</span>
        </span>
        <span>
          Mechs <span className="text-white font-bold">{unitsAlive}/{unitsTotal}</span>
        </span>
      </div>
    </div>
  );
}
