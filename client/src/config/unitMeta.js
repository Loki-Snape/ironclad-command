export const UNIT_META = {
  Assault: { label: 'Assault', role: 'Tank / front line' },
  Sniper:  { label: 'Sniper',  role: 'Long-range, fragile' },
  Support: { label: 'Support', role: 'Balanced mid-range' },
};

export function getUnitMeta(type) {
  return Object.prototype.hasOwnProperty.call(UNIT_META, type)
    ? UNIT_META[type]
    : { label: String(type), role: '' };
}
