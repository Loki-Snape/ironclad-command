// abilities mirrors backend/config/units.js. Each ability is { id, label }.
export const UNIT_META = {
  Assault: { label: 'Assault', role: 'Tank / front line', abilities: [] },
  // outOfAmmo numbers and maxAmmo MUST match backend/config/units.js (Sniper emptyAmmo and ammo).
  Sniper: { label: 'Sniper', role: 'Long-range, fragile', maxAmmo: 6, outOfAmmo: { range: 1, atk: 10 }, abilities: [] },
  Support: { label: 'Support', role: 'Balanced mid-range', abilities: [] },
  SuicideBomber: { label: 'Suicide Bomber', role: 'Fragile, explosive', abilities: [{ id: 'detonate', label: 'Detonate' }] },
  // Doctor: attackSchedule, maxAmmo (= number of attacks), maxHeals and reviveHealsNeeded MUST match backend/config/units.js.
  Doctor: { label: 'Doctor', role: 'Medic: heals and revives', maxAmmo: 3, ammoLabel: 'ATTACKS', attackSchedule: [25, 25, 15], maxHeals: 3, reviveHealsNeeded: 2, abilities: [{ id: 'heal', label: 'Heal' }] },
  // Protector: maxAbsorbs and hpPerAbsorb MUST match backend/config/units.js.
  Protector: { label: 'Protector', role: 'Shield: absorbs attacks on its squad', maxAbsorbs: 3, hpPerAbsorb: 40, abilities: [] },
};

export function getUnitMeta(type) {
  return Object.prototype.hasOwnProperty.call(UNIT_META, type)
    ? UNIT_META[type]
    : { label: String(type), role: '' };
}

// Effective attack stats right now (mirrors getAttackProfile in backend/config/units.js).
export function getEffectiveStats(unit) {
  const meta = getUnitMeta(unit.type);
  if (meta.attackSchedule) {
    if (typeof unit.ammo === 'number' && unit.ammo > 0) {
      return { range: unit.range, atk: meta.attackSchedule[meta.maxAmmo - unit.ammo], outOfAmmo: false, noAttacksLeft: false };
    }
    return { range: 0, atk: 0, outOfAmmo: false, noAttacksLeft: true };
  }
  if (typeof unit.ammo === 'number' && unit.ammo <= 0 && meta.outOfAmmo) {
    return { range: meta.outOfAmmo.range, atk: meta.outOfAmmo.atk, outOfAmmo: true, noAttacksLeft: false };
  }
  return { range: unit.range, atk: unit.atk, outOfAmmo: false, noAttacksLeft: false };
}
