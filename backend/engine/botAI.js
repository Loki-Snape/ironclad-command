const { getUnitConfig, getAttackProfile, getAbility, planBlastAbsorption } = require('../config/units');
const { applyMove, applyAttack, applyHeal, applyDetonate, finishDetonation } = require('./actions');

// Decides one action at a time for a bot. It never changes the real game: every idea is tried on a copy.
// skill runs from 0 (mostly random) to 1 (always the best it can find, looking two actions ahead).

const WORTH = { Assault: 40, Sniper: 60, Support: 45, SuicideBomber: 45, Doctor: 60, Protector: 50 };
const NEAR = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const unitValue = (u) => WORTH[u.type] + u.hp + (u.absorbsLeft || 0) * 20 + (u.healsLeft || 0) * 6 + (u.ammo || 0) * 3;

function skillForElo(elo) {
  return Math.max(0.15, Math.min(0.95, (elo - 500) / 1400));
}

// How good the position is for `me`. Higher is better.
function score(game, me, outcome) {
  if (outcome && outcome.winnerId !== undefined) return outcome.winnerId === me ? 100000 : -100000;
  if (outcome && outcome.draw) return 0;
  const mine = game.units.filter((u) => u.owner === me && u.hp > 0);
  const theirs = game.units.filter((u) => u.owner !== me && u.hp > 0);
  const stall = game.turnsSinceDamage || 0;
  const shield = mine.some((u) => u.absorbsLeft > 0);
  let total = 0;
  for (const u of mine) {
    total += unitValue(u);
    if (u.revive) total += 25;
    const nearest = Math.min(...theirs.map((e) => distance(u, e)));
    if (u.type === 'Protector') total += Math.min(nearest, 8);
    else total -= Math.max(0, nearest - getAttackProfile(u).range) * (2 + stall);
    let danger = 0;
    for (const e of theirs) {
      if (getAbility(e.type, 'detonate') && distance(u, e) <= 2) danger = Math.max(danger, u.hp);
      else if (distance(u, e) <= getAttackProfile(e).range + 1) danger = Math.max(danger, getAttackProfile(e).atk);
    }
    if (shield && u.type !== 'Protector') danger *= 0.3;
    total -= danger * (0.4 / (1 + stall / 3));
  }
  for (const e of theirs) total -= unitValue(e) * 1.2;
  return total;
}

// The units an enemy blast should not reach: the most valuable ones.
function chooseAbsorb(units, options, count) {
  return options
    .map((id) => units.find((u) => u.id === id))
    .sort((a, b) => unitValue(b) - unitValue(a))
    .slice(0, count)
    .map((u) => u.id);
}

function run(game, me, action) {
  if (action.kind === 'move') return applyMove(game, me, action.args);
  if (action.kind === 'attack') return applyAttack(game, me, action.args);
  if (action.kind === 'heal') return applyHeal(game, me, action.args);
  let out = applyDetonate(game, me, action.args);
  if (out && out.needsChoice) {
    const { unit, result, plan, cost } = out.needsChoice;
    const picked = chooseAbsorb(game.units, plan.options, plan.count);
    out = finishDetonation(game, unit, result, planBlastAbsorption(game.units, unit, result.hits, picked), cost);
  }
  return out;
}

// Every action that could be legal; the engine rejects the rest.
function candidates(game, me) {
  const list = [];
  const enemies = game.units.filter((u) => u.owner !== me && u.hp > 0);
  for (const u of game.units.filter((x) => x.owner === me && x.hp > 0)) {
    for (let dx = -2; dx <= 2; dx++) {
      for (let dy = -2; dy <= 2; dy++) {
        const d = Math.abs(dx) + Math.abs(dy);
        if (d === 1 || (d === 2 && u.firstMoveAvailable)) list.push({ kind: 'move', args: { unitId: u.id, targetX: u.x + dx, targetY: u.y + dy } });
      }
    }
    if (game.actionPoints >= getUnitConfig(u.type).attackCost) {
      for (const e of enemies) {
        if (distance(u, e) <= getAttackProfile(u).range) list.push({ kind: 'attack', args: { attackerId: u.id, targetId: e.id } });
      }
    }
    for (const ability of getUnitConfig(u.type).abilities) {
      if (game.actionPoints < ability.cost) continue;
      for (const [dx, dy] of NEAR) {
        list.push({ kind: ability.id, args: { unitId: u.id, target: { x: u.x + dx, y: u.y + dy } } });
      }
    }
  }
  return list;
}

function legal(game, me) {
  const results = [];
  for (const action of candidates(game, me)) {
    const next = structuredClone(game);
    const out = run(next, me, action);
    if (out && !out.error) results.push({ action, next, out });
  }
  return results;
}

// Returns { kind: 'move' | 'attack' | 'heal' | 'detonate' | 'end', args }.
function chooseAction(game, me, skill = 1, random = Math.random) {
  const end = { kind: 'end' };
  if (game.turn !== me || game.actionPoints < 1) return end;
  const options = legal(game, me);
  if (options.length === 0) return end;
  if (random() > skill) return options[Math.floor(random() * options.length)].action;
  const rated = options.map(({ action, next, out }) => {
    const now = score(next, me, out);
    let best = now;
    if (skill >= 0.6 && out.winnerId === undefined && !out.draw && next.actionPoints > 0) {
      for (const follow of legal(next, me)) best = Math.max(best, score(follow.next, me, follow.out));
    }
    // The second term prefers the sequence that does the useful thing first.
    return { action, value: best + now * 0.1 };
  });
  const stay = score(game, me) * 1.1;
  const top = Math.max(...rated.map((r) => r.value));
  if (stay > top) return end;
  const close = rated.filter((r) => r.value >= top - 2);
  return close[Math.floor(random() * close.length)].action;
}

module.exports = { chooseAction, chooseAbsorb, skillForElo };
