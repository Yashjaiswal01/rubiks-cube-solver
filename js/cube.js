/*
 * Cube model.
 *
 * A cube is stored in two ways:
 *   facelets - a 54 character string, faces in the order U R F D L B, each
 *              read left to right, top to bottom. This is what you see.
 *   cubies   - which corner and edge piece sits where, and how it is turned.
 *              This is what the solver works with.
 *
 * Everything lives in one function so the same code can run in the page, in a
 * Web Worker and in Node.
 */
function createCube() {
  const FACES = 'URFDLB';
  const SOLVED = [...FACES].map((f) => f.repeat(9)).join('');

  // Moves are numbered 0-17: face * 3 + (0 clockwise, 1 half turn, 2 anticlockwise)
  const MOVES = [];
  for (const f of FACES) MOVES.push(f, f + '2', f + "'");

  const CORNERS = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
  const EDGES = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

  const at = (name) => FACES.indexOf(name[0]) * 9 + Number(name[1]) - 1;
  const CORNER_STICKERS = [
    ['U9', 'R1', 'F3'], ['U7', 'F1', 'L3'], ['U1', 'L1', 'B3'], ['U3', 'B1', 'R3'],
    ['D3', 'F9', 'R7'], ['D1', 'L9', 'F7'], ['D7', 'B9', 'L7'], ['D9', 'R9', 'B7'],
  ].map((c) => c.map(at));
  const EDGE_STICKERS = [
    ['U6', 'R2'], ['U8', 'F2'], ['U4', 'L2'], ['U2', 'B2'], ['D6', 'R8'], ['D2', 'F8'],
    ['D4', 'L8'], ['D8', 'B8'], ['F6', 'R4'], ['F4', 'L6'], ['B6', 'L4'], ['B4', 'R6'],
  ].map((e) => e.map(at));

  const identity = () => ({
    cp: [0, 1, 2, 3, 4, 5, 6, 7],
    co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  });

  // Apply cube b after cube a.
  function multiply(a, b) {
    return {
      cp: b.cp.map((p) => a.cp[p]),
      co: b.cp.map((p, i) => (a.co[p] + b.co[i]) % 3),
      ep: b.ep.map((p) => a.ep[p]),
      eo: b.ep.map((p, i) => (a.eo[p] + b.eo[i]) % 2),
    };
  }

  const NO_CO = [0, 0, 0, 0, 0, 0, 0, 0];
  const NO_EO = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const QUARTER_TURNS = [
    { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: NO_CO, ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: NO_EO }, // U
    { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2], ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: NO_EO }, // R
    { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0], ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] }, // F
    { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: NO_CO, ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: NO_EO }, // D
    { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0], ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: NO_EO }, // L
    { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1], ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] }, // B
  ];
  const MOVE_CUBES = [];
  for (const q of QUARTER_TURNS) {
    const half = multiply(q, q);
    MOVE_CUBES.push(q, half, multiply(half, q));
  }

  function toFacelets(c) {
    const out = [...SOLVED];
    for (let i = 0; i < 8; i++)
      for (let k = 0; k < 3; k++)
        out[CORNER_STICKERS[i][(k + c.co[i]) % 3]] = CORNERS[c.cp[i]][k];
    for (let i = 0; i < 12; i++)
      for (let k = 0; k < 2; k++)
        out[EDGE_STICKERS[i][(k + c.eo[i]) % 2]] = EDGES[c.ep[i]][k];
    return out.join('');
  }

  // How the 54 stickers are rearranged by each move.
  const MOVE_STICKERS = MOVE_CUBES.map((c) => {
    const from = Array.from({ length: 54 }, (_, i) => i);
    for (let i = 0; i < 8; i++)
      for (let k = 0; k < 3; k++)
        from[CORNER_STICKERS[i][(k + c.co[i]) % 3]] = CORNER_STICKERS[c.cp[i]][k];
    for (let i = 0; i < 12; i++)
      for (let k = 0; k < 2; k++)
        from[EDGE_STICKERS[i][(k + c.eo[i]) % 2]] = EDGE_STICKERS[c.ep[i]][k];
    return from;
  });

  const applyMove = (facelets, m) => MOVE_STICKERS[m].map((i) => facelets[i]).join('');
  const applyMoves = (facelets, moves) => moves.reduce(applyMove, facelets);

  function parity(p) {
    let odd = 0;
    for (let i = 0; i < p.length; i++)
      for (let j = i + 1; j < p.length; j++) if (p[i] > p[j]) odd ^= 1;
    return odd;
  }

  /*
   * Read a facelet string. Returns { cubies } when the cube can be solved, or
   * { error, stickers, detail } explaining what is wrong with it.
   */
  function parse(facelets) {
    const fail = (error, stickers = [], detail = {}) => ({ error, stickers, detail });
    if (facelets.length !== 54 || /[^URFDLB]/.test(facelets)) return fail('incomplete');
    for (const f of FACES) {
      const count = facelets.split(f).length - 1;
      if (count !== 9) return fail('count', [], { face: f, count });
    }
    for (let i = 0; i < 6; i++) if (facelets[i * 9 + 4] !== FACES[i]) return fail('centre', [i * 9 + 4]);

    const c = identity();
    const cornerSeen = {};
    for (let i = 0; i < 8; i++) {
      const s = CORNER_STICKERS[i];
      const col = s.map((x) => facelets[x]);
      const twist = col.findIndex((x) => x === 'U' || x === 'D');
      const name = twist < 0 ? '' : col[twist] + col[(twist + 1) % 3] + col[(twist + 2) % 3];
      const piece = CORNERS.indexOf(name);
      if (piece < 0) return fail('piece', s, { colours: col });
      if (cornerSeen[piece]) return fail('duplicate', [...cornerSeen[piece], ...s], { colours: col });
      cornerSeen[piece] = s;
      c.cp[i] = piece;
      c.co[i] = twist;
    }
    const edgeSeen = {};
    for (let i = 0; i < 12; i++) {
      const s = EDGE_STICKERS[i];
      const col = s.map((x) => facelets[x]);
      let flip = 0;
      let piece = EDGES.indexOf(col[0] + col[1]);
      if (piece < 0) {
        flip = 1;
        piece = EDGES.indexOf(col[1] + col[0]);
      }
      if (piece < 0) return fail('piece', s, { colours: col });
      if (edgeSeen[piece]) return fail('duplicate', [...edgeSeen[piece], ...s], { colours: col });
      edgeSeen[piece] = s;
      c.ep[i] = piece;
      c.eo[i] = flip;
    }
    // Turning faces can never change these three totals.
    if (c.co.reduce((a, b) => a + b) % 3) return fail('twist');
    if (c.eo.reduce((a, b) => a + b) % 2) return fail('flip');
    if (parity(c.cp) !== parity(c.ep)) return fail('parity');
    return { cubies: c };
  }

  // "R U2 F'" -> [3, 1, 8]. Throws on anything that is not a face turn.
  function parseMoves(text) {
    const clean = text.replace(/[’‘`´′]/g, "'").trim();
    const moves = [];
    let rest = clean;
    while (rest) {
      const m = /^([URFDLB])(2'?|')?[\s,]*/.exec(rest);
      if (!m) throw new Error(rest.split(/\s/)[0]);
      const turn = !m[2] ? 0 : m[2][0] === '2' ? 1 : 2;
      moves.push(FACES.indexOf(m[1]) * 3 + turn);
      rest = rest.slice(m[0].length);
    }
    return moves;
  }
  const formatMoves = (moves) => moves.map((m) => MOVES[m]).join(' ');
  const invert = (moves) => moves.map((m) => m - (m % 3) + (2 - (m % 3))).reverse();

  // Random moves that never turn the same face twice in a row, or undo each other.
  function randomScramble(length = 25, random = Math.random) {
    const out = [];
    while (out.length < length) {
      const m = Math.floor(random() * 18);
      const face = (m / 3) | 0;
      const last = out.length ? (out[out.length - 1] / 3) | 0 : -1;
      const before = out.length > 1 ? (out[out.length - 2] / 3) | 0 : -1;
      if (face === last || (face === before && face % 3 === last % 3)) continue;
      out.push(m);
    }
    return out;
  }

  return {
    FACES, SOLVED, MOVES, MOVE_CUBES, CORNERS, EDGES,
    identity, multiply, toFacelets, applyMove, applyMoves, parse,
    parseMoves, formatMoves, invert, randomScramble,
  };
}

if (typeof module !== 'undefined') module.exports = createCube();
