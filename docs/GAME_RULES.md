# Ironclad Command - Game Rules and Mechanics

A real-time, turn-based 3v3 mech battle between two players. The server checks
every action, so the rules below are enforced for both sides.

## 1. Match flow

1. Press Find Match. Players are paired by rating: the allowed gap starts at 200
   and grows by 40 every second. After 20-25 seconds a free bot with a close
   rating may join instead.
2. Toss: each player guesses a number from 1 to 100. The server picks a random
   target. The closest guess goes first. A tie is decided randomly.
3. Both guesses and the target are shown, then the battle starts.
4. Players take turns until there is a winner or a draw.

## 2. Board and setup

- The board is 11 x 11. Positions are written (x,y), each from 0 to 10.
- Player 1 (BLUE) starts on row 0, at columns 0, 5 and 10.
- Player 2 (RED) starts on row 10, at columns 10, 5 and 0.
- Each player brings a deck of 3 different units out of 6. Deck slot 1, 2 and 3
  use the spawn columns in the order listed above.
- The default deck is Assault, Sniper, Support. Change it in My Profile. The
  deck is read when the match is paired.

## 3. Turns and actions

- Each turn has 3 Action Points (AP). Unused AP do not carry over.
- Move: 1 AP, one tile up, down, left or right, onto an empty tile.
- Attack: 2 AP, one enemy within range.
- Abilities: Detonate costs 3 AP, Heal costs 2 AP.
- Range is Manhattan distance: the difference in x plus the difference in y.
  Units and graves do not block attacks.
- The turn ends when AP reaches 0, or when you press End Turn.
- A destroyed unit leaves a grave. Graves stay on the board and block movement.

## 4. Units

| Unit           | HP  | Attack     | Range | Ability |
|----------------|-----|------------|-------|---------|
| Assault        | 100 | 35         | 1     | none    |
| Sniper         | 60  | 45         | 3     | none    |
| Support        | 80  | 20         | 2     | none    |
| Suicide Bomber | 50  | 5          | 3     | Detonate |
| Doctor         | 60  | 25, 25, 15 | 1     | Heal    |
| Protector      | 120 | 2          | 2     | passive |

- Assault: its first move of the match may cover 2 tiles for 1 AP, straight or
  one step each way, if the tile in between is free. Any first move uses up
  this bonus, even a 1 tile move.
- Sniper: has 6 shots. After that it attacks at range 1 for 10 damage.
- Support: a balanced mid-range unit.

## 5. Suicide Bomber

- Detonate costs 3 AP, so it must be the first action of the turn.
- It blasts where it stands, or first moves 1 tile to an empty adjacent tile.
- The blast hits the 4 tiles directly up, down, left and right. Diagonal tiles
  are safe. Graves are not affected.
- Enemies hit are destroyed. Allies hit lose 50 HP (or all remaining HP if they
  have less).
- The Bomber is destroyed.

## 6. Doctor

- Attacks: 3 in the whole match, dealing 25, 25 and then 15 damage. After that
  the Doctor cannot attack.
- Heals: 3 in the whole match, 2 AP each, on an ally directly up, down, left or
  right. The Doctor cannot heal itself or an ally at full HP.
- A heal restores 50% of the target's maximum HP, up to the maximum.
- Revive: heal the same grave twice to bring that ally back at full HP on the
  same tile. Each step uses one heal. Healing a different target in between
  resets the progress. Moving or attacking in between does not.
- A revived unit keeps the ammo, heals and absorptions it had left.

## 7. Protector

- While it is alive and has absorptions left, an enemy attack on one of its
  teammates is absorbed, wherever the Protector is. Nobody takes damage.
- The attacker still pays the AP (and a shot, if it has limited attacks).
- The Protector has 3 absorptions. When the last one is used, it is destroyed.
- Attacks aimed at the Protector itself do normal damage. Its absorptions can
  never be more than its HP divided by 40, rounded up:
  81-120 HP allows 3, 41-80 HP allows 2, 1-40 HP allows 1.
- Healing restores HP but never restores absorptions.
- Enemy blasts: each teammate hit uses one absorption. A hit on the Protector
  itself cannot be absorbed and destroys it.
- If more teammates are hit than there are absorptions left, the Protector's
  owner has 20 seconds to choose who is shielded. If time runs out, the units
  with the lowest HP are shielded. Only Resign works while the choice is open.
- Blasts from your own Bomber are never absorbed.

## 8. Winning and losing

- You win when all enemy units are destroyed.
- You also win if your opponent resigns, or disconnects and does not return.

## 9. Draws

A match is drawn when any of these happens:

- Agreement: both players agree.
- Mutual skip: 4 turns in a row with no move, attack or ability.
- No damage: 22 turns in a row with no damage. Absorbed attacks and heals do
  not count as damage.
- Repetition: the same position, with the same player to move, occurs 5 times.
  Position, HP, ammo, heals, absorptions and revive progress must all match.
- No moves: a player cannot move, attack or use an ability, and no enemy can
  ever reach them.
- Mutual destruction: a blast destroys the last units of both players.

Skip, damage, repetition and no-move draws are checked when a turn ends.

## 10. Draw offers and resigning

- Each player may offer a draw 3 times per match.
- An offer expires after 30 seconds.
- After an offer is declined or expires, you must finish 3 of your own turns
  before offering again.
- If both players offer at the same moment, the match is drawn.
- You can resign at any time. It counts as a normal loss.

## 11. Disconnects

- A disconnected player has 45 seconds to return, or they forfeit.
- Refreshing the same browser tab rejoins the match. Opening a new tab does not.
- If both players disconnect, or one leaves during the toss, the match is
  cancelled and ratings do not change.

## 12. ELO rating

- Every player starts at 1200. K is 32.
- Expected score: E = 1 / (1 + 10 ^ ((opponent - you) / 400))
- New rating: you + 32 * (score - E), rounded. Score is 1 for a win, 0.5 for a
  draw and 0 for a loss.
- A draw ends your win streak.
- Ratings are saved after every finished match (win, loss or draw).

## 13. Bots and practice

- Ladder bots are accounts controlled by the server. Matches against them are
  rated and saved like any other match.
- A bot never offers a draw or resigns. It accepts a draw if it is well behind
  in health, or if there has been no damage for 12 turns and it is not ahead.
- Each bot is kept within 75 points of its home rating by recorded bot-vs-bot
  matches. Jai has only the lower limit and is kept above all other bots.
- Play with Bots: choose Rotu Baba, Nalla Nikama, Chammu Chacha or Tuk-Tuk
  (easiest to hardest). The bot joins at once. The first three use a random
  deck. Tuk-Tuk sees your deck and brings one that counters it. Nothing is
  saved and no rating changes.

## 14. Spectating

- Spectators watch only and cannot make moves or affect the match.
- Players already in a match cannot spectate.
- Practice matches and ending matches are not listed.
- At most 20 live matches are listed, and one match can be watched at a time.
