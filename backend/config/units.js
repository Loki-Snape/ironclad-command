const UNIT_TYPES = {
  Assault: Object.freeze({ hp: 100, atk: 35, range: 1, moveCost: 1, attackCost: 2, abilities: [], ammo: null }),
  Sniper: Object.freeze({ hp: 60, atk: 45, range: 3, moveCost: 1, attackCost: 2, abilities: [], ammo: null }),
  Support: Object.freeze({ hp: 80, atk: 20, range: 2, moveCost: 1, attackCost: 2, abilities: [], ammo: null }),
};

const DEFAULT_SQUAD = ['Assault', 'Sniper', 'Support'];

function getUnitConfig(type) {
  if (!Object.prototype.hasOwnProperty.call(UNIT_TYPES, type)) {
    throw new Error('Unknown unit type: ' + type);
  }
  return UNIT_TYPES[type];
}

function createUnit(type, id, owner, x, y) {
  const cfg = getUnitConfig(type);
  return { id, owner, type, hp: cfg.hp, maxHp: cfg.hp, x, y, atk: cfg.atk, range: cfg.range };
}

module.exports = { UNIT_TYPES, DEFAULT_SQUAD, getUnitConfig, createUnit };
