import { useEffect } from 'react';
import { ALMANAC } from '../config/almanac';
import { getUnitMeta } from '../config/unitMeta';
import UnitIcon from './UnitIcon';

const ATTACKERS = ALMANAC.filter((u) => ['Assault', 'Sniper', 'Support'].includes(u.type));

export default function AlmanacScreen({ onBack }) {
  useEffect(() => { window.scrollTo(0, 0); }, []);

  return (
    <div className="board-bg min-h-screen px-3 pt-16 pb-10">
      <button
        className="fixed top-4 left-4 bg-[#1A202C] border border-cyan-500/20 text-[#00D2FF] text-sm px-3 py-1.5 rounded hover:bg-[#252b3d] transition z-50"
        onClick={onBack}
      >
        &lt; Back
      </button>
      <div className="max-w-3xl mx-auto space-y-4">
        <h1 className="text-4xl font-bold text-[#00D2FF] text-center">ALMANAC</h1>
        <div className="grid gap-3 sm:grid-cols-2">
          {ALMANAC.map((u) => (
            <section key={u.type} className="bg-[#1A202C] border border-cyan-500/20 border-t-4 border-t-[#00D2FF] rounded-lg p-4 text-sm text-gray-300 space-y-2">
              <div className="flex items-center gap-3">
                <UnitIcon type={u.type} className="w-8 h-8 text-[#00D2FF]" />
                <div>
                  <h2 className="text-white font-bold">{getUnitMeta(u.type).label}</h2>
                  <p className="text-gray-400 text-xs">{getUnitMeta(u.type).role}</p>
                </div>
              </div>
              <p className="text-[#00D2FF]">HP {u.hp}, attack {u.atk}, range {u.range}</p>
              <p>{u.ability}</p>
              <p><span className="text-[#00FF66]">Use it:</span> {u.tip}</p>
              <p><span className="text-[#FF2E63]">Beat it:</span> {u.counter}</p>
            </section>
          ))}
        </div>

        <h2 className="text-lg font-semibold text-[#00D2FF] pt-2">Attacks needed to destroy</h2>
        <p className="text-gray-400 text-xs">Full HP target, no healing or Protector.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-center text-gray-300">
            <thead>
              <tr className="text-gray-400">
                <th className="text-left p-2">Target</th>
                {ATTACKERS.map((a) => <th key={a.type} className="p-2">{a.type}</th>)}
              </tr>
            </thead>
            <tbody>
              {ALMANAC.map((target) => (
                <tr key={target.type} className="border-t border-cyan-500/10">
                  <td className="text-left p-2">{getUnitMeta(target.type).label}</td>
                  {ATTACKERS.map((a) => <td key={a.type} className="p-2">{Math.ceil(target.hp / a.atk)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
