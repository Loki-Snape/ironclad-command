import UnitIcon from './UnitIcon';
import { getUnitMeta, getEffectiveStats } from '../config/unitMeta';

const hpColor = (ratio) => {
  if (ratio > 0.5) return '#00FF66';
  if (ratio > 0.25) return '#FFB800';
  return '#FF2E63';
};

export default function UnitDetailsPanel({ unit, ownerColor, units = [] }) {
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
  const hasHeals = typeof unit.healsLeft === 'number';
  const hasAbsorbs = typeof unit.absorbsLeft === 'number';
  const revivingUnit = unit.revive ? units.find((u) => u.id === unit.revive.unitId) : null;

  return (
    <div className="scroll-hover bg-[#1A202C] border border-cyan-500/20 rounded-lg p-3 h-full overflow-y-auto">
      <div className="flex items-center gap-2">
        <div
          className="w-10 h-10 rounded-full flex items-center justify-center shrink-0"
          style={{ backgroundColor: ownerColor }}
        >
          <UnitIcon type={unit.type} className="w-6 h-6 text-white" />
        </div>
        <div className="min-w-0">
          <p className="text-white font-bold leading-tight">{meta.label}</p>
          <p className="text-gray-400 text-xs leading-tight">{meta.role}</p>
        </div>
      </div>

      <div className="mt-2">
        <div className="flex justify-between text-xs text-gray-400 mb-1">
          <span>HP</span>
          <span className="font-bold" style={{ color: hpColor(ratio) }}>{unit.hp} / {unit.maxHp}</span>
        </div>
        <div className="h-2 bg-gray-700 rounded">
          <div className="h-full rounded" style={{ width: `${ratio * 100}%`, backgroundColor: hpColor(ratio) }} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1.5 text-center mt-2">
        <div className="bg-[#0B0E14] rounded px-1 py-1">
          <p className="text-gray-400 text-[10px] leading-tight">ATTACK</p>
          <p className="text-white font-bold text-sm leading-tight">{stats.atk}</p>
        </div>
        <div className="bg-[#0B0E14] rounded px-1 py-1">
          <p className="text-gray-400 text-[10px] leading-tight">RANGE</p>
          <p className="text-white font-bold text-sm leading-tight">{stats.range}</p>
        </div>
        {hasAmmo && (
          <div className="bg-[#0B0E14] rounded px-1 py-1">
            <p className="text-gray-400 text-[10px] leading-tight">{meta.ammoLabel || 'AMMO'}</p>
            <p className={unit.ammo <= 0 ? 'text-[#FF2E63] font-bold text-sm leading-tight' : 'text-white font-bold text-sm leading-tight'}>
              {unit.ammo} / {meta.maxAmmo}
            </p>
          </div>
        )}
        {hasHeals && (
          <div className="bg-[#0B0E14] rounded px-1 py-1">
            <p className="text-gray-400 text-[10px] leading-tight">HEALS</p>
            <p className={unit.healsLeft <= 0 ? 'text-[#FF2E63] font-bold text-sm leading-tight' : 'text-white font-bold text-sm leading-tight'}>
              {unit.healsLeft} / {meta.maxHeals}
            </p>
          </div>
        )}
        {hasAbsorbs && (
          <div className="bg-[#0B0E14] rounded px-1 py-1">
            <p className="text-gray-400 text-[10px] leading-tight">ABSORBS</p>
            <p className={unit.absorbsLeft <= 0 ? 'text-[#FF2E63] font-bold text-sm leading-tight' : 'text-white font-bold text-sm leading-tight'}>
              {unit.absorbsLeft} / {meta.maxAbsorbs}
            </p>
          </div>
        )}
        <div className="bg-[#0B0E14] rounded px-1 py-1">
          <p className="text-gray-400 text-[10px] leading-tight">POSITION</p>
          <p className="text-white font-bold text-sm leading-tight">({unit.x}, {unit.y})</p>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-baseline gap-x-2">
        <span className="text-gray-400 text-[10px]">ABILITIES</span>
        {abilities.length === 0 ? (
          <span className="text-gray-500 text-xs">None</span>
        ) : (
          <span className="text-white text-xs">{abilities.map((a) => a.label).join(', ')}</span>
        )}
      </div>

      {stats.outOfAmmo && (
        <p className="text-[#FF2E63] text-xs mt-2">Out of ammo: weak close-range attacks only.</p>
      )}
      {unit.firstMoveAvailable && (
        <p className="text-[#00FF66] text-xs mt-2">First move can cover 2 tiles.</p>
      )}
      {stats.noAttacksLeft && (
        <p className="text-[#FF2E63] text-xs mt-2">No attacks left.</p>
      )}
      {revivingUnit && (
        <p className="text-[#00FF66] text-xs mt-2">
          Reviving {getUnitMeta(revivingUnit.type).label}: {unit.revive.count} / {meta.reviveHealsNeeded} heals
        </p>
      )}
      {hasAbsorbs && (
        <p className="text-[#00D2FF] text-xs mt-2">
          Takes the hits for its squad. Each {meta.hpPerAbsorb} HP it loses costs 1 absorption.
        </p>
      )}
    </div>
  );
}
