#!/usr/bin/env node
// node cli.js "R U R' U'"   solve a scramble
// node cli.js               solve a random scramble
const Cube = require('./js/cube.js');

const text = process.argv.slice(2).join(' ');
let scramble;
try {
  scramble = text ? Cube.parseMoves(text) : Cube.randomScramble();
} catch (e) {
  console.error(`"${e.message}" is not a move. Use U R F D L B, with ' or 2 after the letter.`);
  process.exit(1);
}
const solver = require('./js/solver.js')(Cube);
const { cubies } = Cube.parse(Cube.applyMoves(Cube.SOLVED, scramble));
const { moves, ms, nodes } = solver.solve(cubies);
console.log(`Scramble: ${Cube.formatMoves(scramble)}`);
console.log(`Solution: ${Cube.formatMoves(moves) || '(already solved)'}`);
console.log(`${moves.length} moves, ${nodes.toLocaleString('en')} positions searched in ${ms} ms`);
