// Tuk-Tuk's answer to every possible player deck, found by playing the bot against itself.
// Keys are the player's units in alphabetical order. Redo this table if unit stats change.
const COUNTERS = {
  'Assault,Sniper,Support': 'Assault,Sniper,Protector',
  'Assault,Sniper,SuicideBomber': 'Assault,Sniper,SuicideBomber',
  'Assault,Doctor,Sniper': 'Assault,Sniper,SuicideBomber',
  'Assault,Protector,Sniper': 'Sniper,Support,SuicideBomber',
  'Assault,SuicideBomber,Support': 'Assault,Sniper,Support',
  'Assault,Doctor,Support': 'Assault,Sniper,Support',
  'Assault,Protector,Support': 'Assault,Sniper,Support',
  'Assault,Doctor,SuicideBomber': 'Assault,Sniper,Support',
  'Assault,Protector,SuicideBomber': 'Assault,Sniper,Support',
  'Assault,Doctor,Protector': 'Sniper,Support,SuicideBomber',
  'Sniper,SuicideBomber,Support': 'Sniper,Support,Protector',
  'Doctor,Sniper,Support': 'Assault,Sniper,Support',
  'Protector,Sniper,Support': 'Sniper,Support,Protector',
  'Doctor,Sniper,SuicideBomber': 'Assault,Sniper,Doctor',
  'Protector,Sniper,SuicideBomber': 'Assault,Sniper,Support',
  'Doctor,Protector,Sniper': 'Assault,Sniper,Protector',
  'Doctor,SuicideBomber,Support': 'Assault,Sniper,Support',
  'Protector,SuicideBomber,Support': 'Assault,Sniper,SuicideBomber',
  'Doctor,Protector,Support': 'Assault,Sniper,Support',
  'Doctor,Protector,SuicideBomber': 'Assault,Support,SuicideBomber',
};

function counterDeck(deck) {
  return COUNTERS[[...deck].sort().join()].split(',');
}

module.exports = { counterDeck };
