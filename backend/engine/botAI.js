const { getUnitConfig, getAttackProfile, getAbility, planBlastAbsorption } = require('../config/units');
const { applyMove, applyAttack, applyHeal, applyDetonate, finishDetonation, applyEndTurn } = require('./actions');
const { STYLES } = require('./botProfiles');

// Decides one action at a time for a bot. It never changes the real game: every idea is tried on a copy.
// How well and in what style it plays comes from its profile in botProfiles.js.

const WORTH = { Assault: 40, Sniper: 60, Support: 45, SuicideBomber: 45, Doctor: 60, Protector: 50 };
const NEAR = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];
const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const unitValue = (u) => WORTH[u.type] + u.hp + (u.absorbsLeft || 0) * 20 + (u.healsLeft || 0) * 6 + (u.ammo || 0) * 3;

// How good the position is for `me`, seen through one style. Higher is better.
function score(game, me, style, outcome) {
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
    else total -= Math.max(0, nearest - getAttackProfile(u).range) * (style.push + stall);
    if (style.space && getAttackProfile(u).range > 1) total += Math.min(nearest, getAttackProfile(u).range) * style.space;
    let danger = 0;
    for (const e of theirs) {
      if (getAbility(e.type, 'detonate') && distance(u, e) <= 2) danger = Math.max(danger, u.hp);
      else if (distance(u, e) <= getAttackProfile(e).range + 1) danger = Math.max(danger, getAttackProfile(e).atk);
    }
    if (shield && u.type !== 'Protector') danger *= 0.3;
    total -= danger * (style.danger / (1 + stall / 3));
  }
  const weakest = Math.min(...theirs.map((e) => e.hp));
  for (const e of theirs) {
    let weight = style.foe;
    if (style.focus === e.type || (style.focus === 'weakest' && e.hp === weakest)) weight += 0.4;
    total -= unitValue(e) * weight;
  }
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

// Should a bot accept a draw? Yes if it is clearly behind, or the match is stuck and it is not ahead.
// Health is counted as "units worth of HP" (0 to 3), so strong and weak decks are judged alike.
function wantsDraw(game, me) {
  const health = (mine) => game.units.filter((u) => (u.owner === me) === mine)
    .reduce((sum, u) => sum + u.hp / u.maxHp, 0);
  const lead = health(true) - health(false);
  return lead <= -0.75 || (game.turnsSinceDamage >= 12 && lead <= 0);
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

// A copy that is safe to change: actions only ever change the game and its units.
const copy = (game) => ({ ...game, units: game.units.map((u) => ({ ...u })) });

function legal(game, me) {
  const results = [];
  for (const action of candidates(game, me)) {
    const next = copy(game);
    const out = run(next, me, action);
    if (out && !out.error) results.push({ action, next, out });
  }
  return results;
}

const stateKey = (game) => game.actionPoints + game.units.map((u) => [u.x, u.y, u.hp, u.ammo, u.healsLeft, u.absorbsLeft, u.revive ? u.revive.unitId : ''].join(',')).join(';');

// The best ways to spend the rest of a turn. Keeps only the `width` most promising positions at each step.
function turnLines(game, me, style, width) {
  const seen = new Set();
  const lines = [{ first: { kind: 'end' }, next: game, out: {}, value: score(game, me, style) }];
  let front = [{ first: null, next: game }];
  while (front.length) {
    const found = [];
    for (const node of front) {
      for (const { action, next, out } of legal(node.next, me)) {
        const key = stateKey(next);
        if (seen.has(key)) continue;
        seen.add(key);
        found.push({ first: node.first || action, next, out, value: score(next, me, style, out) });
      }
    }
    found.sort((a, b) => b.value - a.value);
    const kept = found.slice(0, width);
    lines.push(...kept);
    front = kept.filter((n) => n.out.winnerId === undefined && !n.out.draw && n.next.actionPoints > 0);
  }
  return lines.sort((a, b) => b.value - a.value);
}

// For the strongest bots: test the best turns against your best answer and keep the safest one.
function chooseWithReply(game, me, style, width, random, beam = 24) {
  const lines = turnLines(game, me, style, beam).slice(0, width);
  const rated = lines.map((line) => {
    if (line.out.winnerId !== undefined || line.out.draw) return { line, value: line.value };
    const after = copy(line.next);
    applyEndTurn(after, me);
    const foe = after.turn;
    let worst = score(after, me, style);
    for (const reply of turnLines(after, foe, STYLES.balanced, 8)) {
      worst = Math.min(worst, score(reply.next, me, style, reply.out));
    }
    // Mostly the position after your answer, a little the position before it, so it does not just hide.
    return { line, value: worst * 0.7 + line.value * 0.3 };
  });
  const top = Math.max(...rated.map((r) => r.value));
  const close = rated.filter((r) => r.value >= top - 1);
  return close[Math.floor(random() * close.length)].line.first;
}

const enemyStrength = (game, me) => game.units.filter((u) => u.owner !== me && u.hp > 0)
  .reduce((sum, u) => sum + u.hp + (u.absorbsLeft || 0), 0);

// Returns { kind: 'move' | 'attack' | 'heal' | 'detonate' | 'end', args }.
function chooseAction(game, me, profile, random = Math.random) {
  const end = { kind: 'end' };
  if (game.turn !== me || game.actionPoints < 1) return end;
  const style = STYLES[profile.style];
  const mayWaste = random() < profile.boom;
  // A detonation that hurts no enemy is only open to the clumsiest bots.
  const options = legal(game, me).filter((o) => o.action.kind !== 'detonate' || mayWaste ||
    enemyStrength(o.next, me) < enemyStrength(game, me));
  if (options.length === 0) return end;
  const slip = random() < profile.mistake;
  // Weak bots slip into any legal action. Strong bots only slip to their second to fourth best idea.
  if (slip && profile.mistake >= 0.25) return options[Math.floor(random() * options.length)].action;
  // Never miss a move that wins on the spot.
  const winning = !slip && options.find((o) => o.out.winnerId === me);
  if (winning) return winning.action;
  if (profile.reply && !slip) return chooseWithReply(game, me, style, profile.reply, random, profile.beam);
  const rated = options.map(({ action, next, out }) => {
    const now = score(next, me, style, out);
    let best = now;
    if (profile.look && out.winnerId === undefined && !out.draw && next.actionPoints > 0) {
      for (const follow of legal(next, me)) best = Math.max(best, score(follow.next, me, style, follow.out));
    }
    // The second term prefers the sequence that does the useful thing first.
    return { action, value: best + now * 0.1 };
  });
  rated.sort((a, b) => b.value - a.value);
  if (slip && rated.length > 1) return rated[1 + Math.floor(random() * Math.min(3, rated.length - 1))].action;
  if (score(game, me, style) * 1.1 > rated[0].value) return end;
  const close = rated.filter((r) => r.value >= rated[0].value - 2);
  return close[Math.floor(random() * close.length)].action;
}

module.exports = { chooseAction, chooseAbsorb, wantsDraw };
