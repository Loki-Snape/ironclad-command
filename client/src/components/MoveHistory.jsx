import { useEffect, useRef } from 'react';
import { getUnitMeta } from '../config/unitMeta';

export default function MoveHistory({ log = [], players }) {
  const listRef = useRef(null);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight;
  }, [log.length]);

  const p1Id = players?.p1?.userId;
  const sideOf = (userId) => (userId === p1Id ? 'BLUE' : 'RED');
  const colorOf = (userId) => (userId === p1Id ? '#00D2FF' : '#FF2E63');
  const label = (type) => getUnitMeta(type).label;

  const describe = (e) => {
    if (e.type === 'move') {
      return {
        text: `${sideOf(e.owner)} ${label(e.unitType)} moved (${e.from.x},${e.from.y}) to (${e.to.x},${e.to.y})`,
        color: colorOf(e.owner),
      };
    }
    if (e.type === 'attack') {
      return {
        text: `${sideOf(e.attackerOwner)} ${label(e.attackerType)} hit ${sideOf(e.targetOwner)} ${label(e.targetType)} for ${e.damage} (${e.hpBefore} to ${e.hpAfter})`,
        color: colorOf(e.attackerOwner),
      };
    }
    if (e.type === 'destroyed') {
      return { text: `${sideOf(e.owner)} ${label(e.unitType)} destroyed`, color: '#FFB800' };
    }
    if (e.type === 'detonate') {
      return {
        text: `${sideOf(e.owner)} ${label(e.unitType)} detonated at (${e.to.x},${e.to.y})`,
        color: colorOf(e.owner),
      };
    }
    if (e.type === 'blast_hit') {
      return {
        text: `${sideOf(e.owner)} ${label(e.unitType)} hit by the blast for ${e.damage} (${e.hpBefore} to ${e.hpAfter})`,
        color: '#FF7A00',
      };
    }
    if (e.type === 'heal') {
      return {
        text: `${sideOf(e.owner)} ${label(e.unitType)} healed ${label(e.targetType)} for ${e.amount} (${e.hpBefore} to ${e.hpAfter}), ${e.healsLeft} heals left`,
        color: '#00FF66',
      };
    }
    if (e.type === 'revive_step') {
      return {
        text: `${sideOf(e.owner)} ${label(e.unitType)} began reviving ${label(e.targetType)} (1 of 2 heals), ${e.healsLeft} heals left`,
        color: '#00FF66',
      };
    }
    if (e.type === 'revive') {
      return {
        text: `${sideOf(e.owner)} ${label(e.unitType)} revived ${label(e.targetType)} at full HP (${e.hpAfter}), ${e.healsLeft} heals left`,
        color: '#00FF66',
      };
    }
    if (e.type === 'absorb') {
      return {
        text: `${sideOf(e.owner)} ${label(e.protectorType)} absorbed ${sideOf(e.attackerOwner)} ${label(e.attackerType)}'s attack on ${label(e.targetType)}, ${e.absorbsLeft} absorptions left`,
        color: '#00D2FF',
      };
    }
    if (e.type === 'turn') {
      return { text: `Turn ${e.turn}: ${sideOf(e.player)}'s turn`, color: '#9CA3AF' };
    }
    return { text: 'Unknown event', color: '#9CA3AF' };
  };

  return (
    <div className="bg-[#1A202C] border border-cyan-500/20 rounded-lg h-full flex flex-col">
      <p className="text-gray-400 text-xs tracking-wider px-3 pt-3 pb-2 border-b border-cyan-500/20">MOVE HISTORY</p>
      <div ref={listRef} className="scroll-hover flex-1 min-h-0 overflow-y-auto p-2 space-y-1 text-xs">
        {log.length === 0 ? (
          <p className="text-gray-500">No actions yet.</p>
        ) : (
          log.map((e) => {
            const { text, color } = describe(e);
            return (
              <p
                key={e.id}
                className={e.type === 'turn' ? 'pt-1 mt-1 border-t border-cyan-500/10' : ''}
                style={{ color }}
              >
                {text}
              </p>
            );
          })
        )}
      </div>
    </div>
  );
}
