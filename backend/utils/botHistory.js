const { calculateElo } = require('./elo');

// Names and the rating each bot should end near. Jai must stay the highest.
const BOTS = [
  ['Jai', 1862], ['Stick_Man_Vaibhav', 1809], ['Loki-Snape', 1724], ['NightOwl_77', 1681],
  ['IronVeer', 1538], ['mecha_priya', 1523], ['Arjun.exe', 1437], ['QuietStorm', 1420],
  ['rohit_k09', 1339], ['PixelRani', 1324], ['Kabir_X', 1241], ['sneha.plays', 1220],
  ['DustyBoots', 1136], ['ankit2004', 1125], ['MangoByte', 1038], ['TurboTina', 1022],
  ['zed_is_here', 936], ['Harsh_07', 920], ['lazy_panda', 837], ['NoobSlayer21', 822],
  ['chai_addict', 738], ['ishaan.m', 723], ['FirstTimer', 641], ['oops_wrongtile', 624],
];

// Small seeded random generator, so every run builds the same history.
function makeRandom(seed) {
  let s = seed;
  return () => {
    s = (s * 48271) % 2147483647;
    return s / 2147483647;
  };
}

function buildBotHistory(seed = 2027) {
  const random = makeRandom(seed);
  const bots = BOTS.map(([name, target]) => ({ name, target, elo: 1200, wins: 0, losses: 0 }));
  const matches = [];
  const gap = (bot) => bot.target - bot.elo;
  const played = (bot) => bot.wins + bot.losses;
  const record = (a, b, aWon) => {
    const result = calculateElo(a.elo, b.elo, aWon);
    matches.push({ a: a.name, b: b.name, aWon, aBefore: a.elo, bBefore: b.elo, changeA: result.changeA, changeB: result.changeB });
    a.elo = result.newRatingA;
    b.elo = result.newRatingB;
    a.wins += aWon;
    a.losses += 1 - aWon;
    b.wins += 1 - aWon;
    b.losses += aWon;
  };

  // Each match moves the bot that is furthest from its target, against an opponent with a similar rating.
  // About one match in three is random noise, so that every bot has both wins and losses.
  const nearest = (a, count) => bots.filter((b) => b !== a).sort((x, y) => Math.abs(x.elo - a.elo) - Math.abs(y.elo - a.elo)).slice(0, count);
  const settled = () => bots.every((b) => Math.abs(gap(b)) <= 25 && played(b) >= 20) &&
    bots.every((b, i) => i === 0 || b.elo < bots[0].elo);
  while (matches.length < 6000 && !(matches.length >= 400 && settled())) {
    if (random() < 0.3) {
      const a = bots[Math.floor(random() * bots.length)];
      const b = nearest(a, 4)[Math.floor(random() * 4)];
      record(a, b, random() < 0.5 ? 1 : 0);
      continue;
    }
    const a = bots.reduce((x, y) => (Math.abs(gap(y)) + random() * 20 > Math.abs(gap(x)) + random() * 20 ? y : x));
    const options = nearest(a, 8);
    const opposite = options.filter((b) => gap(b) * gap(a) < 0);
    const b = opposite.length ? opposite[0] : options[Math.floor(random() * 3)];
    record(a, b, gap(a) > 0 ? 1 : 0);
  }
  const complete = bots.every((b) => Math.abs(gap(b)) <= 25 && played(b) >= 20) &&
    bots.every((b, i) => i === 0 || b.elo < bots[0].elo);
  return { bots, matches, complete };
}

module.exports = { BOTS, buildBotHistory };
