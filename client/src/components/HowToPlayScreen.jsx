import { useEffect } from 'react';

const TURNS = [
  { name: 'Move, then attack', parts: [['Move', 1], ['Attack', 2]] },
  { name: 'Reposition', parts: [['Move', 1], ['Move', 1], ['Move', 1]] },
  { name: 'Heal, then move', parts: [['Heal', 2], ['Move', 1]] },
  { name: 'Detonate', parts: [['Detonate', 3]] },
];

const COLORS = { Move: '#00FF66', Attack: '#FFB800', Heal: '#00D2FF', Detonate: '#FF7A00' };
const SPANS = { 1: 'col-span-1', 2: 'col-span-2', 3: 'col-span-3' };

function Section({ title, children }) {
  return (
    <section className="bg-[#1A202C] border border-cyan-500/20 border-t-4 border-t-[#00D2FF] rounded-lg p-4">
      <h2 className="text-lg font-semibold text-[#00D2FF] mb-2">{title}</h2>
      <div className="text-gray-300 text-sm leading-relaxed space-y-2">{children}</div>
    </section>
  );
}

export default function HowToPlayScreen({ onBack }) {
  useEffect(() => { window.scrollTo(0, 0); }, []);

  return (
    <div className="board-bg min-h-screen px-3 pt-16 pb-10">
      <button
        className="fixed top-4 left-4 bg-[#1A202C] border border-cyan-500/20 text-[#00D2FF] text-sm px-3 py-1.5 rounded hover:bg-[#252b3d] transition z-50"
        onClick={onBack}
      >
        &lt; Back
      </button>
      <div className="max-w-2xl mx-auto space-y-4">
        <h1 className="text-4xl font-bold text-[#00D2FF] text-center">HOW TO PLAY</h1>
        <p className="text-gray-400 text-sm text-center">
          Destroy all 3 enemy mechs before they destroy yours.
        </p>

        <Section title="Start a match">
          <ol className="list-decimal pl-5 space-y-1">
            <li>Sign up or log in.</li>
            <li>Optional: open My Profile and pick 3 different units for your deck.</li>
            <li>Press Find Match, or Play with Bots for unrated practice.</li>
            <li>Guess a number from 1 to 100. The closest guess moves first.</li>
          </ol>
        </Section>

        <Section title="Your turn">
          <p>You get 3 Action Points (AP) each turn. Unused AP are lost.</p>
          {TURNS.map((turn) => (
            <div key={turn.name}>
              <p className="text-gray-400 text-xs mb-1">{turn.name}</p>
              <div className="grid grid-cols-3 gap-1">
                {turn.parts.map(([label, cost], i) => (
                  <div
                    key={i}
                    className={`${SPANS[cost]} rounded border text-center text-xs py-1`}
                    style={{ borderColor: COLORS[label], color: COLORS[label] }}
                  >
                    {label} ({cost} AP)
                  </div>
                ))}
              </div>
            </div>
          ))}
        </Section>

        <Section title="Moving and attacking">
          <p>Click one of your mechs, then click a highlighted tile or enemy.</p>
          <p>Moves go one tile up, down, left or right. The Assault can cover 2 tiles on its first move.</p>
          <p>Range is counted in tiles across plus tiles down. Units and graves do not block attacks.</p>
          <p>A destroyed mech leaves a grave that blocks movement.</p>
          <p>Green ring: you can move there. Amber ring: you can attack it.</p>
          <p>For Detonate and Heal, press the Ability button first.</p>
        </Section>

        <Section title="Winning and draws">
          <p>You win by destroying every enemy mech, or if your opponent resigns or leaves.</p>
          <p>A match can be drawn by agreement, or when it stalls: no damage for 22 turns, both players skipping twice in a row, a position repeating 5 times, or a player with no possible moves. A blast that destroys both squads is also a draw.</p>
        </Section>

        <Section title="If you disconnect">
          <p>Refresh the same tab within 45 seconds to rejoin. After that you forfeit.</p>
        </Section>
      </div>
    </div>
  );
}
