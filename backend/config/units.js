const UNIT_TYPES = {
  Assault: Object.freeze({ hp: 100, atk: 35, range: 1, moveCost: 1, attackCost: 2, abilities: [], ammo: null, emptyAmmo: null, firstMoveSteps: 2 }),
  Sniper: Object.freeze({ hp: 60, atk: 45, range: 3, moveCost: 1, attackCost: 2, abilities: [], ammo: 6, emptyAmmo: Object.freeze({ range: 1, atk: 10 }), firstMoveSteps: 1 }),
  Support: Object.freeze({ hp: 80, atk: 20, range: 2, moveCost: 1, attackCost: 2, abilities: [], ammo: null, emptyAmmo: null, firstMoveSteps: 1 }),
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
  return {
    id, owner, type,
    hp: cfg.hp, maxHp: cfg.hp,
    x, y,
    atk: cfg.atk, range: cfg.range,
    ammo: cfg.ammo,
    firstMoveAvailable: cfg.firstMoveSteps > 1,
  };
}

// Effective attack stats right now. A unit with ammo that has run out uses its emptyAmmo stats.
// A unit with no ammo field (undefined) or ammo null is a normal unit.
function getAttackProfile(unit) {
  if (typeof unit.ammo === 'number' && unit.ammo <= 0) {
    const cfg = getUnitConfig(unit.type);
    if (cfg.emptyAmmo) return { range: cfg.emptyAmmo.range, atk: cfg.emptyAmmo.atk };
  }
  return { range: unit.range, atk: unit.atk };
}

// Pure move validation. `units` is the full units array (alive AND dead; dead units are graves and block cells).
// Returns { ok: boolean, steps?: number }.
function isValidMove(unit, targetX, targetY, units, gridSize) {
  if (targetX < 0 || targetX >= gridSize || targetY < 0 || targetY >= gridSize) return { ok: false };
  if (units.some(u => u.x === targetX && u.y === targetY)) return { ok: false };
  const dx = Math.abs(unit.x - targetX);
  const dy = Math.abs(unit.y - targetY);
  const dist = dx + dy;
  if (dist === 1) return { ok: true, steps: 1 };
  if (dist === 2 && unit.firstMoveAvailable === true) {
    const free = (x, y) => x >= 0 && x < gridSize && y >= 0 && y < gridSize && !units.some(u => u.x === x && u.y === y);
    let mids;
    if (dx === 2) mids = [[(unit.x + targetX) / 2, unit.y]];
    else if (dy === 2) mids = [[unit.x, (unit.y + targetY) / 2]];
    else mids = [[targetX, unit.y], [unit.x, targetY]];
    if (mids.some(([x, y]) => free(x, y))) return { ok: true, steps: 2 };
  }
  return { ok: false };
}

module.exports = { UNIT_TYPES, DEFAULT_SQUAD, getUnitConfig, createUnit, getAttackProfile, isValidMove };
