import UnitIcon from './UnitIcon';
import { getUnitMeta, getEffectiveStats } from '../config/unitMeta';

const hpColor = (ratio) => {
  if (ratio > 0.5) return '#00FF66';
  if (ratio > 0.25) return '#FFB800';
  return '#FF2E63';
};

export default function UnitDetailsPanel({ unit, ownerColor }) {
  if (!unit) {
    return (
      <div className="bg-[#1A202C] border border-cyan-500/20 rounded-lg p-3 h-full flex items-center justify-center text-center">
        <p className="text-gray-500 text-sm">Select one of your mechs to see its details.</p>
      </div>
    );
  }

  const meta = getUnitMeta(unit.type);
  const stats = getEffectiveStats(unit);
  const ratio = unit.maxHp ? unit.hp / unit.maxHp : 0;
  const abilities = meta.abilities || [];
  const hasAmmo = typeof unit.ammo === 'number';

  return (
    <div className="bg-[#1A202C] border border-cyan-500/20 rounded-lg p-3 h-full overflow-y-auto">
      <div className="flex items-center gap-3">
        <div
          className="w-12 h-12 rounded-full flex items-center justify-center shrink-0"
          style={{ backgroundColor: ownerColor }}
        >
          <UnitIcon type={unit.type} className="w-7 h-7 text-white" />
        </div>
        <div className="min-w-0">
          <p className="text-white font-bold leading-tight">{meta.label}</p>
          <p className="text-gray-400 text-xs">{meta.role}</p>
        </div>
      </div>

      <div className="mt-4">
        <div className="flex justify-between text-xs text-gray-400 mb-1">
          <span>HP</span>
          <span className="font-bold" style={{ color: hpColor(ratio) }}>{unit.hp} / {unit.maxHp}</span>
        </div>
        <div className="h-2 bg-gray-700 rounded">
          <div className="h-full rounded" style={{ width: `${ratio * 100}%`, backgroundColor: hpColor(ratio) }} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 text-center mt-4">
        <div className="bg-[#0B0E14] rounded p-2">
          <p className="text-gray-400 text-xs">ATTACK</p>
          <p className="text-white font-bold">{stats.atk}</p>
        </div>
        <div className="bg-[#0B0E14] rounded p-2">
          <p className="text-gray-400 text-xs">RANGE</p>
          <p className="text-white font-bold">{stats.range}</p>
        </div>
        {hasAmmo && (
          <div className="bg-[#0B0E14] rounded p-2">
            <p className="text-gray-400 text-xs">AMMO</p>
            <p className={unit.ammo <= 0 ? 'text-[#FF2E63] font-bold' : 'text-white font-bold'}>
              {unit.ammo} / {meta.maxAmmo}
            </p>
          </div>
        )}
        <div className="bg-[#0B0E14] rounded p-2">
          <p className="text-gray-400 text-xs">POSITION</p>
          <p className="text-white font-bold">({unit.x}, {unit.y})</p>
        </div>
      </div>

      <p className="text-gray-400 text-xs mt-4 mb-1">ABILITIES</p>
      {abilities.length === 0 ? (
        <p className="text-gray-500 text-sm">None</p>
      ) : (
        <ul className="text-sm text-white space-y-0.5">
          {abilities.map((a) => (
            <li key={a.id}>{a.label}</li>
          ))}
        </ul>
      )}

      {stats.outOfAmmo && (
        <p className="text-[#FF2E63] text-xs mt-3">Out of ammo: weak close-range attacks only.</p>
      )}
      {unit.firstMoveAvailable && (
        <p className="text-[#00FF66] text-xs mt-3">First move can cover 2 tiles.</p>
      )}
    </div>
  );
}
