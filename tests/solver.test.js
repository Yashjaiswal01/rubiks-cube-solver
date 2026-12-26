const test = require('node:test');
const assert = require('node:assert/strict');
const Cube = require('../js/cube.js');
const solver = require('../js/solver.js')(Cube);

function check(scramble, options = { timeMs: 50 }) {
  const facelets = Cube.applyMoves(Cube.SOLVED, scramble);
  const result = solver.solve(Cube.parse(facelets).cubies, options);
  assert.equal(Cube.applyMoves(facelets, result.moves), Cube.SOLVED, Cube.formatMoves(scramble));
  return result;
}

test('a solved cube needs no moves', () => assert.equal(check([]).moves.length, 0));

test('every single turn is undone in one move', () => {
  for (let m = 0; m < 18; m++) assert.equal(check([m]).moves.length, 1);
});

test('solves 200 random scrambles in 23 moves or fewer', () => {
  for (let i = 0; i < 200; i++) assert.ok(check(Cube.randomScramble()).moves.length <= 23);
});

test('solves cubes that start in phase 2', () => {
  const allowed = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
  for (let i = 0; i < 50; i++)
    check(Array.from({ length: 40 }, () => allowed[Math.floor(Math.random() * 10)]));
});

test('solves the superflip, which needs 20 moves', () => {
  const flip = Cube.parseMoves("U R2 F B R B2 R U2 L B2 R U' D' R2 F R' L B2 U2 F2");
  const c = Cube.parse(Cube.applyMoves(Cube.SOLVED, flip)).cubies;
  assert.deepEqual(c.eo, new Array(12).fill(1));
  const n = check(flip, { timeMs: 500 }).moves.length;
  assert.ok(n >= 20 && n <= 23, String(n));
});

test('phase 1 ends in the phase 2 group', () => {
  const scramble = Cube.randomScramble();
  const { moves, phase1 } = check(scramble);
  assert.ok(moves.slice(phase1).every((m) => [0, 1, 2, 4, 7, 9, 10, 11, 13, 16].includes(m)));
});
