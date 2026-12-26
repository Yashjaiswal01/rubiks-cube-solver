const test = require('node:test');
const assert = require('node:assert/strict');
const Cube = require('../js/cube.js');

// Work out every move again from plain 3D geometry, to check the tables.
function sticker(i) {
  const face = Cube.FACES[(i / 9) | 0];
  const r = ((i % 9) / 3) | 0;
  const c = i % 3;
  return {
    U: [[c - 1, 1, r - 1], [0, 1, 0]],
    R: [[1, 1 - r, 1 - c], [1, 0, 0]],
    F: [[c - 1, 1 - r, 1], [0, 0, 1]],
    D: [[c - 1, -1, 1 - r], [0, -1, 0]],
    L: [[-1, 1 - r, c - 1], [-1, 0, 0]],
    B: [[1 - c, 1 - r, -1], [0, 0, -1]],
  }[face];
}
const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// Quarter turn, clockwise when looking at the face from outside
const turn = (v, n) => cross(v, n).map((x, i) => x + n[i] * dot(v, n));

test('every clockwise turn matches the 3D geometry', () => {
  const labels = Array.from({ length: 54 }, (_, i) => String.fromCharCode(200 + i)).join('');
  const key = ([p, n]) => [...p, ...n].map((x) => x + 0).join();
  const index = new Map(Array.from({ length: 54 }, (_, i) => [key(sticker(i)), i]));
  for (let f = 0; f < 6; f++) {
    const normal = sticker(f * 9 + 4)[1];
    const expected = [...labels];
    for (let i = 0; i < 54; i++) {
      const [p, n] = sticker(i);
      if (dot(p, normal) === 1) expected[index.get(key([turn(p, normal), turn(n, normal)]))] = labels[i];
    }
    assert.equal(Cube.applyMove(labels, f * 3), expected.join(''), Cube.FACES[f]);
  }
});

test('stickers and pieces always agree', () => {
  for (let n = 0; n < 200; n++) {
    const moves = Cube.randomScramble();
    const cubies = moves.reduce((c, m) => Cube.multiply(c, Cube.MOVE_CUBES[m]), Cube.identity());
    const facelets = Cube.applyMoves(Cube.SOLVED, moves);
    assert.equal(Cube.toFacelets(cubies), facelets);
    assert.deepEqual(Cube.parse(facelets).cubies, cubies);
  }
});

test("R U R' U' six times returns to the start", () => {
  const moves = Cube.parseMoves("R U R' U' ".repeat(6));
  assert.equal(Cube.applyMoves(Cube.SOLVED, moves), Cube.SOLVED);
});

test('reads and writes move notation', () => {
  assert.equal(Cube.formatMoves(Cube.parseMoves(" R U2  F’ L2' DB")), "R U2 F' L2 D B");
  assert.deepEqual(Cube.parseMoves(''), []);
  assert.throws(() => Cube.parseMoves('R X U'), /X/);
  const s = Cube.randomScramble();
  assert.equal(Cube.applyMoves(Cube.SOLVED, [...s, ...Cube.invert(s)]), Cube.SOLVED);
});

const swap = (s, ...cycle) => {
  const a = [...s];
  cycle.forEach((to, i) => (a[to] = s[cycle[(i + 1) % cycle.length]]));
  return a.join('');
};

test('explains cubes that cannot exist', () => {
  const S = Cube.SOLVED;
  assert.equal(Cube.parse(S.replace('U', '.')).error, 'incomplete');
  assert.equal(Cube.parse('R' + S.slice(1)).error, 'count');
  assert.equal(Cube.parse(swap(S, 4, 13)).error, 'centre');
  assert.equal(Cube.parse(swap(S, 8, 9, 20)).error, 'twist'); // URF corner twisted
  assert.equal(Cube.parse(swap(S, 5, 10)).error, 'flip'); // UR edge flipped
  assert.equal(Cube.parse(swap(S, 10, 19)).error, 'parity'); // two edges swapped
  assert.equal(Cube.parse(swap(S, 5, 16)).error, 'piece'); // a red-red edge
  assert.equal(Cube.parse(swap(S, 5, 28)).error, 'duplicate'); // two DR edges
});
