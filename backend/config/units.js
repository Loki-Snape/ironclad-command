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
  // Doctor: only 3 normal attacks in total (range 1, 2 AP; damage 25, 25, then 15), tracked with `ammo`.
  // The heal ability costs 2 AP, targets a directly adjacent ally, and there are maxHeals heals per match
  // (revive heals count). See resolveHeal below.
  Doctor: Object.freeze({
    hp: 60, atk: 25, range: 1, moveCost: 1, attackCost: 2,
    abilities: Object.freeze([Object.freeze({ id: 'heal', label: 'Heal', cost: 2 })]),
    ammo: 3, emptyAmmo: null, firstMoveSteps: 1,
    attackSchedule: Object.freeze([25, 25, 15]),
    maxHeals: 3,
  }),
  // Protector: passive. While alive with absorbsLeft > 0 it intercepts attacks aimed at its teammates (they hit it instead
  // and do no damage). Damage it takes directly removes one absorption for every hpPerAbsorb HP lost. Weak normal attack, no abilities.
  Protector: Object.freeze({
    hp: 120, atk: 2, range: 2, moveCost: 1, attackCost: 2,
    abilities: [], ammo: null, emptyAmmo: null, firstMoveSteps: 1,
    maxAbsorbs: 3, hpPerAbsorb: 40,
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
    healsLeft: typeof cfg.maxHeals === 'number' ? cfg.maxHeals : null,
    revive: null,
    absorbsLeft: typeof cfg.maxAbsorbs === 'number' ? cfg.maxAbsorbs : null,
  };
}

// Effective attack stats right now.
// - A unit with an attackSchedule (Doctor): damage depends on which attack this is; with no attacks left it cannot attack (range 0, atk 0).
// - A unit with ammo that has run out and an emptyAmmo config (Sniper) uses its emptyAmmo stats.
// - Anything else (including a unit with no ammo field, or ammo null) is a normal unit.
function getAttackProfile(unit) {
  const cfg = getUnitConfig(unit.type);
  if (cfg.attackSchedule) {
    if (typeof unit.ammo === 'number' && unit.ammo > 0) {
      const used = cfg.ammo - unit.ammo;
      return { range: cfg.range, atk: cfg.attackSchedule[used] };
    }
    return { range: 0, atk: 0 };
  }
  if (typeof unit.ammo === 'number' && unit.ammo <= 0) {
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

// The 4 tiles directly up, down, left and right.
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

const HEAL_FRACTION = 0.5;       // a normal heal restores 50% of the target's max HP
const REVIVE_HEALS_NEEDED = 2;   // consecutive heals on the same grave needed to revive

// Pure heal/revive resolution (changes nothing). The target is the CELL of a directly adjacent ally
// (a living ally below max HP, or the grave of a dead ally). `units` is the full units array.
// Returns { ok:false, reason } or { ok:true, kind, cost, targetId, amount, hpBefore, hpAfter, healsLeft, revive }
// where kind is 'heal' (living ally healed), 'revive_step' (first heal on a grave, ally still dead) or
// 'revive' (second consecutive heal on the same grave: the ally returns at full HP).
// healsLeft and revive are the Doctor's NEW values after this action; the caller applies them.
function resolveHeal(doctor, targetX, targetY, units) {
  const ability = getAbility(doctor.type, 'heal');
  if (!ability) return { ok: false, reason: 'no_such_ability' };
  if (doctor.hp <= 0) return { ok: false, reason: 'dead' };
  const target = units.find(u => u.x === targetX && u.y === targetY);
  if (!target) return { ok: false, reason: 'bad_target' };
  if (target.id === doctor.id) return { ok: false, reason: 'self' };
  if (target.owner !== doctor.owner) return { ok: false, reason: 'not_ally' };
  if (Math.abs(doctor.x - target.x) + Math.abs(doctor.y - target.y) !== 1) return { ok: false, reason: 'not_adjacent' };
  if (!(doctor.healsLeft > 0)) return { ok: false, reason: 'no_heals_left' };
  const healsLeft = doctor.healsLeft - 1;
  if (target.hp > 0) {
    if (target.hp >= target.maxHp) return { ok: false, reason: 'full_hp' };
    const amount = Math.min(target.maxHp - target.hp, Math.round(target.maxHp * HEAL_FRACTION));
    return { ok: true, kind: 'heal', cost: ability.cost, targetId: target.id, amount, hpBefore: target.hp, hpAfter: target.hp + amount, healsLeft, revive: null };
  }
  const previous = doctor.revive && doctor.revive.unitId === target.id ? doctor.revive.count : 0;
  const count = previous + 1;
  if (count >= REVIVE_HEALS_NEEDED) {
    return { ok: true, kind: 'revive', cost: ability.cost, targetId: target.id, amount: target.maxHp, hpBefore: 0, hpAfter: target.maxHp, healsLeft, revive: null };
  }
  return { ok: true, kind: 'revive_step', cost: ability.cost, targetId: target.id, amount: 0, hpBefore: 0, hpAfter: 0, healsLeft, revive: { unitId: target.id, count } };
}

// True if the Doctor could heal or revive somebody right now (has heals left and a hurt or dead ally directly next to it).
// Used by the draw logic to decide whether a Doctor still has a legal action.
function hasHealTarget(doctor, units) {
  if (!getAbility(doctor.type, 'heal') || doctor.hp <= 0 || !(doctor.healsLeft > 0)) return false;
  return BLAST_DIRS.some(([dx, dy]) => units.some(u =>
    u.id !== doctor.id && u.owner === doctor.owner && u.x === doctor.x + dx && u.y === doctor.y + dy && (u.hp <= 0 || u.hp < u.maxHp)));
}

// ---- Protector (passive) ----
// A living Protector with absorbsLeft > 0 intercepts attacks aimed at its teammates. Damage it takes directly removes one
// absorption for every hpPerAbsorb HP it has lost (absorbsLeft can never be more than ceil(hp / hpPerAbsorb)); healing never
// gives absorptions back.

// The living Protector of `owner` that still has absorptions left (ignoring the unit with id exceptId), or null.
function getProtectorFor(units, owner, exceptId) {
  return units.find((u) => u.owner === owner && u.hp > 0 && typeof u.absorbsLeft === 'number' && u.absorbsLeft > 0 && u.id !== exceptId) || null;
}

// The Protector's new absorbsLeft value after its HP changed (null for a unit that is not a Protector). Never goes up.
function absorbsAfterDamage(unit) {
  if (typeof unit.absorbsLeft !== 'number') return null;
  if (unit.hp <= 0) return 0;
  const per = getUnitConfig(unit.type).hpPerAbsorb;
  return Math.min(unit.absorbsLeft, Math.ceil(unit.hp / per));
}

// Normal attack: is it redirected to a Protector? Returns { redirected: false } or
// { redirected: true, protectorId, absorbsAfter, protectorDies }. Nothing is changed.
function planAttackRedirect(units, attacker, target) {
  if (target.owner === attacker.owner) return { redirected: false };
  const protector = getProtectorFor(units, target.owner, target.id);
  if (!protector) return { redirected: false };
  const absorbsAfter = protector.absorbsLeft - 1;
  return { redirected: true, protectorId: protector.id, absorbsAfter, protectorDies: absorbsAfter <= 0 };
}

// Enemy bomber blast: every unit hit (other than the Protector itself) that belongs to a player with a living Protector is one
// attack for that Protector to absorb. `hits` is resolveDetonation(...).hits; only enemy hits (hit.enemy === true) can be absorbed.
// If the Protector has fewer absorptions left than there are eligible hits, `choice` (an array of unit ids whose length equals the
// absorptions left, all among the eligible hits) says which hits are absorbed; without a valid choice the result is
// { needsChoice: true, protectorId, count, options } and nothing is decided.
// Otherwise returns { needsChoice: false, protectorId (null if no Protector is involved), absorbedIds, appliedHits,
// protectorAbsorbsAfter, protectorDies } where appliedHits are the hits that still land (including a hit on the Protector itself).
function planBlastAbsorption(units, bomber, hits, choice) {
  const none = { needsChoice: false, protectorId: null, absorbedIds: [], appliedHits: hits, protectorAbsorbsAfter: null, protectorDies: false };
  const enemyHit = hits.find((h) => h.enemy);
  if (!enemyHit) return none;
  const protector = getProtectorFor(units, enemyHit.owner, null);
  if (!protector) return none;
  const eligible = hits.filter((h) => h.enemy && h.unitId !== protector.id);
  if (eligible.length === 0) return none;
  const k = protector.absorbsLeft;
  let absorbed;
  if (eligible.length <= k) {
    absorbed = eligible;
  } else {
    const valid = Array.isArray(choice) && choice.length === k && new Set(choice).size === k &&
      choice.every((id) => eligible.some((h) => h.unitId === id));
    if (!valid) return { needsChoice: true, protectorId: protector.id, count: k, options: eligible.map((h) => h.unitId) };
    absorbed = eligible.filter((h) => choice.includes(h.unitId));
  }
  const absorbedIds = absorbed.map((h) => h.unitId);
  const appliedHits = hits.filter((h) => !absorbedIds.includes(h.unitId));
  const protectorAbsorbsAfter = k - absorbed.length;
  return { needsChoice: false, protectorId: protector.id, absorbedIds, appliedHits, protectorAbsorbsAfter, protectorDies: protectorAbsorbsAfter <= 0 };
}

// A deck is an array of unit type names, one per spawn slot, with no duplicates.
function validateDeck(deck) {
  if (!Array.isArray(deck) || deck.length !== DEFAULT_SQUAD.length) return { ok: false, reason: 'bad_shape' };
  const known = deck.every((t) => typeof t === 'string' && Object.prototype.hasOwnProperty.call(UNIT_TYPES, t));
  if (!known) return { ok: false, reason: 'unknown_unit' };
  if (new Set(deck).size !== deck.length) return { ok: false, reason: 'duplicate_unit' };
  return { ok: true };
}

module.exports = {
  UNIT_TYPES, DEFAULT_SQUAD, validateDeck, getUnitConfig, createUnit, getAttackProfile, isValidMove,
  getAbility, getThreatRange, resolveDetonation, resolveHeal, hasHealTarget,
  getProtectorFor, absorbsAfterDamage, planAttackRedirect, planBlastAbsorption,
};
