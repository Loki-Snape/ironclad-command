const LEVELS = [
  { name: 'Rotu Baba', tag: 'EASIEST', text: 'Makes lots of mistakes. A good first match.', color: '#00FF66' },
  { name: 'Nalla Nikama', tag: 'EASY', text: 'Rushes in without much thought.', color: '#00D2FF' },
  { name: 'Chammu Chacha', tag: 'MEDIUM', text: 'Plans ahead, but still slips sometimes.', color: '#FFB800' },
  { name: 'Tuk-Tuk', tag: 'BOSS', text: 'Sees your deck and brings a counter to it.', color: '#FF2E63' },
];

export default function BotLevelScreen({ onPick, onBack }) {
  return (
    <div className="board-bg min-h-screen px-3 pt-16 pb-10">
      <button
        className="fixed top-4 left-4 bg-[#1A202C] border border-cyan-500/20 text-[#00D2FF] text-sm px-3 py-1.5 rounded hover:bg-[#252b3d] transition z-50"
        onClick={onBack}
      >
        &lt; Back
      </button>
      <div className="max-w-2xl mx-auto space-y-4">
        <h1 className="text-3xl font-bold text-[#00D2FF] text-center">CHOOSE YOUR OPPONENT</h1>
        <p className="text-gray-400 text-sm text-center">Practice matches do not change your ELO.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {LEVELS.map((level) => (
            <button
              key={level.name}
              className="text-left bg-[#1A202C] border border-cyan-500/20 border-t-4 rounded-lg p-4 hover:bg-[#252b3d] transition"
              style={{ borderTopColor: level.color }}
              onClick={() => onPick(level.name)}
            >
              <span className="block text-xs font-semibold" style={{ color: level.color }}>{level.tag}</span>
              <span className="block text-white text-lg font-bold">{level.name}</span>
              <span className="block text-gray-400 text-sm">{level.text}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
