// node tests/benchmark.js [cubes] [ms per cube]
const Cube = require('../js/cube.js');
const createSolver = require('../js/solver.js');

const count = Number(process.argv[2] || 100);
const t0 = performance.now();
const solver = createSolver(Cube);
console.log(`Lookup tables: ${Math.round(performance.now() - t0)} ms`);

for (const timeMs of process.argv[3] ? [Number(process.argv[3])] : [0, 100, 1000]) {
  const lengths = [];
  const times = [];
  for (let i = 0; i < count; i++) {
    const facelets = Cube.applyMoves(Cube.SOLVED, Cube.randomScramble(40));
    const r = solver.solve(Cube.parse(facelets).cubies, { timeMs });
    if (Cube.applyMoves(facelets, r.moves) !== Cube.SOLVED) throw new Error('wrong solution');
    lengths.push(r.moves.length);
    times.push(r.ms);
  }
  const mean = (a) => a.reduce((x, y) => x + y) / a.length;
  console.log(
    `Limit ${String(timeMs).padStart(4)} ms: average ${mean(lengths).toFixed(1)} moves, ` +
      `longest ${Math.max(...lengths)}, average ${mean(times).toFixed(0)} ms, slowest ${Math.max(...times)} ms`
  );
}
