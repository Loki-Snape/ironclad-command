const { createUnit } = require('../config/units');

// Events used only by local test scripts. Never active in production.
function debugEventsEnabled(env = process.env) {
  return env.ENABLE_DEBUG_DRAW === 'true' && env.NODE_ENV !== 'production';
}

function registerDebugEvents(socket, { io, activeGames, endGameDraw }) {
  const gameOfPlayer = (roomId) => {
    const game = activeGames[roomId];
    if (!game) return null;
    const isPlayer = socket.userId === game.players.p1.userId || socket.userId === game.players.p2.userId;
    return isPlayer ? game : null;
  };

  socket.on('DEBUG_FORCE_DRAW', ({ roomId }) => {
    const game = gameOfPlayer(roomId);
    if (game) endGameDraw(io, roomId, game, 'debug');
  });

  socket.on('DEBUG_SET_UNITS', ({ roomId, units, actionPoints }) => {
    const game = gameOfPlayer(roomId);
    if (!game || !Array.isArray(units)) return;
    try {
      game.units = units.map((u) => {
        const unit = createUnit(u.type, u.id, u.owner, u.x, u.y);
        if (typeof u.hp === 'number') unit.hp = u.hp;
        if (typeof u.ammo === 'number') unit.ammo = u.ammo;
        if (typeof u.healsLeft === 'number') unit.healsLeft = u.healsLeft;
        if (u.revive && typeof u.revive === 'object') unit.revive = u.revive;
        if (typeof u.absorbsLeft === 'number') unit.absorbsLeft = u.absorbsLeft;
        return unit;
      });
    } catch (error) {
      console.error('DEBUG_SET_UNITS error:', error.message);
      return;
    }
    if (typeof actionPoints === 'number') game.actionPoints = actionPoints;
    io.to(roomId).emit('STATE_UPDATED', game);
  });
}

module.exports = { debugEventsEnabled, registerDebugEvents };
