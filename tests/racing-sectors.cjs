// Exercise the production time-attack rules with a controlled track and clock.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const context = { bkcore: { Timer: class { start() {} }, hexgl: { RaceData: class { tick() {} } } } };
vm.runInNewContext(readFileSync(require.resolve('../neon-velocity/bkcore/hexgl/Gameplay.js'), 'utf8'), context);
const game = new context.bkcore.hexgl.Gameplay({
  track: { checkpoints: { list: [0, 1, 2], start: 0, last: 2 } },
  shipControls: { reset() {} },
});
const splits = [];
game.onSector = (gate, duration) => splits.push([gate, duration]);
game.start();
for (const [gate, elapsed] of [[2,1000],[0,1100],[1,2000],[1,2020],[2,3500],[0,5400]]) {
  game.timer.time = { elapsed };
  game.timer.getElapsedTime = () => elapsed;
  game.checkPoint = () => gate;
  game.modes.timeattack.call(game);
}
assert.deepEqual(splits, [[1,2000],[2,1500],[0,1900]]);
assert.equal(game.lap, 2);
assert.equal(game.lapTimes[0], 5400);
game.start();
assert.equal(game.lap, 1);
assert.equal(game.lapTimes.length, 0);
assert.equal(game.sectorStarted, 0);
console.log('PASS ordered gates, sector durations and restart');
