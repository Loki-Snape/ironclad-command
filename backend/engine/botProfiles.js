// How every bot thinks. Profiles are fixed by name, so a bot keeps its character when its ELO moves.
// mistake: chance per action of not playing its best idea
// look:    true = plans two actions ahead
// reply:   how many of its best turns it tests against your best answer (0 = never)
// style:   what it cares about (see STYLES)
// boom:    chance that it allows itself a wasteful detonation

const STYLES = {
  balanced: { foe: 1.2, danger: 0.4, push: 2, space: 0, focus: null },
  rusher: { foe: 1.3, danger: 0.1, push: 5, space: 0, focus: null },
  defender: { foe: 1.1, danger: 0.9, push: 1, space: 0, focus: null },
  sniper: { foe: 1.2, danger: 0.7, push: 2, space: 1.5, focus: null },
  medicHunter: { foe: 1.3, danger: 0.3, push: 2, space: 0, focus: 'Doctor' },
  finisher: { foe: 1.3, danger: 0.3, push: 3, space: 0, focus: 'weakest' },
};

const p = (mistake, look, reply, style, boom = 0) => ({ mistake, look, reply, style, boom });

// Play with Bots levels, easiest first.
const BOT_LEVELS = ['Rotu Baba', 'Nalla Nikama', 'Chammu Chacha', 'Tuk-Tuk'];

const PROFILES = {
  'Rotu Baba': p(0.85, false, 0, 'balanced', 1),
  'Nalla Nikama': p(0.55, false, 0, 'rusher'),
  'Chammu Chacha': p(0.2, true, 0, 'balanced'),
  'Tuk-Tuk': { ...p(0, true, 40, 'balanced'), beam: 64 },
  Jai: p(0, true, 16, 'balanced'),
  Stick_Man_Vaibhav: p(0.04, true, 8, 'finisher'),
  'Loki-Snape': p(0.08, true, 5, 'sniper'),
  NightOwl_77: p(0.11, true, 3, 'defender'),
  IronVeer: p(0.14, true, 0, 'rusher'),
  mecha_priya: p(0.17, true, 0, 'medicHunter'),
  'Arjun.exe': p(0.20, true, 0, 'finisher'),
  QuietStorm: p(0.23, true, 0, 'defender'),
  rohit_k09: p(0.27, true, 0, 'rusher'),
  PixelRani: p(0.30, true, 0, 'sniper'),
  Kabir_X: p(0.34, true, 0, 'balanced'),
  'sneha.plays': p(0.37, true, 0, 'medicHunter'),
  DustyBoots: p(0.40, false, 0, 'defender'),
  ankit2004: p(0.43, false, 0, 'rusher'),
  MangoByte: p(0.46, false, 0, 'finisher'),
  TurboTina: p(0.49, false, 0, 'rusher'),
  zed_is_here: p(0.53, false, 0, 'sniper'),
  Harsh_07: p(0.56, false, 0, 'balanced'),
  lazy_panda: p(0.60, false, 0, 'defender'),
  NoobSlayer21: p(0.63, false, 0, 'rusher'),
  chai_addict: p(0.68, false, 0, 'balanced', 0.25),
  'ishaan.m': p(0.72, false, 0, 'finisher', 0.25),
  FirstTimer: p(0.78, false, 0, 'rusher', 1),
  oops_wrongtile: p(0.82, false, 0, 'balanced', 1),
};

function profileFor(name) {
  return PROFILES[name] || p(0.35, true, 0, 'balanced');
}

module.exports = { STYLES, PROFILES, BOT_LEVELS, profileFor };
