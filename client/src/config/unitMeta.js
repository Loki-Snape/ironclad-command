// abilities mirrors backend/config/units.js. Each ability is { id, label }.
export const UNIT_META = {
  Assault: { label: 'Assault', role: 'Tank / front line', abilities: [] },
  // outOfAmmo numbers and maxAmmo MUST match backend/config/units.js (Sniper emptyAmmo and ammo).
  Sniper: { label: 'Sniper', role: 'Long-range, fragile', maxAmmo: 6, outOfAmmo: { range: 1, atk: 10 }, abilities: [] },
  Support: { label: 'Support', role: 'Balanced mid-range', abilities: [] },
  SuicideBomber: { label: 'Suicide Bomber', role: 'Fragile, explosive', abilities: [{ id: 'detonate', label: 'Detonate' }] },
};

export function getUnitMeta(type) {
  return Object.prototype.hasOwnProperty.call(UNIT_META, type)
    ? UNIT_META[type]
    : { label: String(type), role: '' };
}

// Effective attack stats right now (mirrors getAttackProfile in backend/config/units.js).
export function getEffectiveStats(unit) {
  const meta = getUnitMeta(unit.type);
  if (typeof unit.ammo === 'number' && unit.ammo <= 0 && meta.outOfAmmo) {
    return { range: meta.outOfAmmo.range, atk: meta.outOfAmmo.atk, outOfAmmo: true };
  }
  return { range: unit.range, atk: unit.atk, outOfAmmo: false };
}
