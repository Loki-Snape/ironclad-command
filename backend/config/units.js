const UNIT_TYPES = {
  Assault: Object.freeze({ hp: 100, atk: 35, range: 1, moveCost: 1, attackCost: 2, abilities: [], ammo: null, emptyAmmo: null, firstMoveSteps: 2 }),
  Sniper: Object.freeze({ hp: 60, atk: 45, range: 3, moveCost: 1, attackCost: 2, abilities: [], ammo: 6, emptyAmmo: Object.freeze({ range: 1, atk: 10 }), firstMoveSteps: 1 }),
  Support: Object.freeze({ hp: 80, atk: 20, range: 2, moveCost: 1, attackCost: 2, abilities: [], ammo: null, emptyAmmo: null, firstMoveSteps: 1 }),
  // Suicide Bomber: weak normal attack (5 damage, range 3, 2 AP). The detonate ability costs ALL 3 AP and may
  // include one optional 1-tile move. Enemies directly adjacent to the blast cell die; adjacent allies take allyDamage.
  SuicideBomber: Object.freeze({
    hp: 50, atk: 5, range: 3, moveCost: 1, attackCost: 2,
    abilities: Object.freeze([Object.freeze({ id: 'detonate', label: 'Detonate', cost: 3, allyDamage: 50 })]),
    ammo: null, emptyAmmo: null, firstMoveSteps: 1,
  }),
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

// Returns the ability config object { id, label, cost, ... } for a unit type, or null.
function getAbility(type, abilityId) {
  const cfg = getUnitConfig(type);
  return cfg.abilities.find((a) => a.id === abilityId) || null;
}

// How far a unit can threaten, for the draw logic ("can it ever hit someone"). A unit that can detonate
// threatens at least the 4 tiles next to it.
function getThreatRange(unit) {
  const attackRange = getAttackProfile(unit).range;
  return getAbility(unit.type, 'detonate') ? Math.max(attackRange, 1) : attackRange;
}

const BLAST_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Pure detonation resolution (changes nothing). The bomber detonates either where it stands
// (target = its own cell) or after moving 1 tile to a free adjacent cell (target = that cell).
// `units` is the full units array (alive and dead). Returns { ok:false, reason } or
// { ok:true, cost, steps (0 or 1), blastX, blastY, hits:[{ unitId, owner, enemy, damage, hpBefore, hpAfter }] }.
// Enemies adjacent to the blast cell lose all their HP; allies lose min(hp, allyDamage). Dead units (graves) are never hit.
function resolveDetonation(bomber, targetX, targetY, units, gridSize) {
  const ability = getAbility(bomber.type, 'detonate');
  if (!ability) return { ok: false, reason: 'no_such_ability' };
  if (bomber.hp <= 0) return { ok: false, reason: 'dead' };
  const dist = Math.abs(bomber.x - targetX) + Math.abs(bomber.y - targetY);
  if (dist > 1) return { ok: false, reason: 'bad_target' };
  if (dist === 1) {
    if (targetX < 0 || targetX >= gridSize || targetY < 0 || targetY >= gridSize) return { ok: false, reason: 'bad_target' };
    if (units.some(u => u.x === targetX && u.y === targetY)) return { ok: false, reason: 'bad_target' };
  }
  const hits = [];
  for (const [dx, dy] of BLAST_DIRS) {
    const nx = targetX + dx;
    const ny = targetY + dy;
    const victim = units.find(u => u.id !== bomber.id && u.hp > 0 && u.x === nx && u.y === ny);
    if (!victim) continue;
    const enemy = victim.owner !== bomber.owner;
    const damage = enemy ? victim.hp : Math.min(victim.hp, ability.allyDamage);
    hits.push({ unitId: victim.id, owner: victim.owner, enemy, damage, hpBefore: victim.hp, hpAfter: victim.hp - damage });
  }
  return { ok: true, cost: ability.cost, steps: dist, blastX: targetX, blastY: targetY, hits };
}

module.exports = {
  UNIT_TYPES, DEFAULT_SQUAD, getUnitConfig, createUnit, getAttackProfile, isValidMove,
  getAbility, getThreatRange, resolveDetonation,
};
