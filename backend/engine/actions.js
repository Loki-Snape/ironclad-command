const { getUnitConfig, getAttackProfile, isValidMove, absorbsAfterDamage, planAttackRedirect, getAbility, resolveHeal } = require('../config/units');

// Pure game actions shared by sockets and bots. They change `game` and never emit.
// Return null if the action is rejected, else { logs, winnerId?, loserId? }.

function applyMove(game, userId, { unitId, targetX, targetY }) {
  if (game.turn !== userId || game.actionPoints < 1) return null;
  const unit = game.units.find(u => u.id === unitId && u.owner === userId);
  if (!unit || unit.hp <= 0) return null;
  const moveCost = getUnitConfig(unit.type).moveCost;
  if (game.actionPoints < moveCost) return null;
  if (!isValidMove(unit, targetX, targetY, game.units, game.gridSize).ok) return null;
  const from = { x: unit.x, y: unit.y };
  unit.x = targetX;
  unit.y = targetY;
  unit.firstMoveAvailable = false;
  game.actionPoints -= moveCost;
  game.actionsThisTurn += 1;
  return { logs: [{ type: 'move', owner: unit.owner, unitId: unit.id, unitType: unit.type, from, to: { x: targetX, y: targetY } }] };
}

function applyAttack(game, userId, { attackerId, targetId }) {
  if (game.turn !== userId || game.actionPoints < 2) return null;
  const attacker = game.units.find(u => u.id === attackerId && u.owner === userId);
  const target = game.units.find(u => u.id === targetId);
  if (!attacker || !target || attacker.hp <= 0 || target.hp <= 0) return null;
  const attackCost = getUnitConfig(attacker.type).attackCost;
  if (game.actionPoints < attackCost) return null;
  if (target.owner === userId) return null;
  const profile = getAttackProfile(attacker);
  const dist = Math.abs(attacker.x - target.x) + Math.abs(attacker.y - target.y);
  if (dist > profile.range) return null;
  const redirect = planAttackRedirect(game.units, attacker, target);
  if (redirect.redirected) {
    // An enemy Protector absorbs this attack: no damage, but the attacker still pays AP and ammo.
    const protector = game.units.find(u => u.id === redirect.protectorId);
    if (typeof attacker.ammo === 'number' && attacker.ammo > 0) attacker.ammo -= 1;
    game.actionPoints -= attackCost;
    game.actionsThisTurn += 1;
    protector.absorbsLeft = redirect.absorbsAfter;
    if (redirect.protectorDies) protector.hp = 0;
    const logs = [{ type: 'absorb', owner: protector.owner, protectorId: protector.id, protectorType: protector.type, attackerId: attacker.id, attackerType: attacker.type, attackerOwner: attacker.owner, targetId: target.id, targetType: target.type, absorbsLeft: protector.absorbsLeft }];
    if (redirect.protectorDies) {
      logs.push({ type: 'destroyed', unitId: protector.id, unitType: protector.type, owner: protector.owner });
    }
    return { logs };
  }
  const hpBefore = target.hp;
  target.hp = Math.max(0, target.hp - profile.atk);
  if (typeof target.absorbsLeft === 'number') target.absorbsLeft = absorbsAfterDamage(target);
  if (typeof attacker.ammo === 'number' && attacker.ammo > 0) attacker.ammo -= 1;
  game.actionPoints -= attackCost;
  game.actionsThisTurn += 1;
  game.damageThisTurn = true;
  const result = { logs: [{ type: 'attack', attackerId: attacker.id, attackerType: attacker.type, attackerOwner: attacker.owner, targetId: target.id, targetType: target.type, targetOwner: target.owner, damage: hpBefore - target.hp, hpBefore, hpAfter: target.hp }] };
  if (target.hp <= 0) {
    result.logs.push({ type: 'destroyed', unitId: target.id, unitType: target.type, owner: target.owner });
  }
  const p1Id = game.players.p1.userId;
  const p2Id = game.players.p2.userId;
  const p1Alive = game.units.some(u => u.owner === p1Id && u.hp > 0);
  const p2Alive = game.units.some(u => u.owner === p2Id && u.hp > 0);
  if (!p1Alive || !p2Alive) {
    result.winnerId = p1Alive ? p1Id : p2Id;
    result.loserId = p1Alive ? p2Id : p1Id;
  }
  return result;
}

// Returns null (ignore), { error } (rejected with a reason) or { logs }.
function applyHeal(game, userId, { unitId, target }) {
  if (game.turn !== userId) return null;
  const unit = game.units.find(u => u.id === unitId && u.owner === userId);
  if (!unit || unit.hp <= 0) return null;
  const ability = getAbility(unit.type, 'heal');
  if (!ability) return { error: 'not_implemented' };
  if (!target || !Number.isInteger(target.x) || !Number.isInteger(target.y)) return { error: 'bad_target' };
  if (game.actionPoints < ability.cost) return { error: 'not_enough_ap' };
  const heal = resolveHeal(unit, target.x, target.y, game.units);
  if (!heal.ok) return { error: heal.reason };
  const healed = game.units.find(u => u.id === heal.targetId);
  if (heal.kind === 'heal' || heal.kind === 'revive') healed.hp = heal.hpAfter;
  unit.healsLeft = heal.healsLeft;
  unit.revive = heal.revive;
  game.actionPoints -= ability.cost;
  game.actionsThisTurn += 1;
  return { logs: [{ type: heal.kind, owner: unit.owner, unitId: unit.id, unitType: unit.type, targetId: healed.id, targetType: healed.type, amount: heal.amount, hpBefore: heal.hpBefore, hpAfter: heal.hpAfter, healsLeft: heal.healsLeft }] };
}

// Passes the turn. Returns false if it is not this player's turn.
function applyEndTurn(game, userId) {
  if (game.turn !== userId) return false;
  game.idleTurns = game.actionsThisTurn === 0 ? game.idleTurns + 1 : 0;
  game.turnsSinceDamage = game.damageThisTurn ? 0 : game.turnsSinceDamage + 1;
  game.actionsThisTurn = 0;
  game.damageThisTurn = false;
  game.turn = game.turn === game.players.p1.userId ? game.players.p2.userId : game.players.p1.userId;
  game.actionPoints = 3;
  return true;
}

module.exports = { applyMove, applyAttack, applyHeal, applyEndTurn };
