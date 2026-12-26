/*
 * Two-phase solver (Herbert Kociemba's algorithm).
 *
 * Phase 1 brings the cube into a smaller set of positions, where
 *   - every corner is the right way round (twist = 0)
 *   - every edge is the right way round   (flip = 0)
 *   - the four middle layer edges are somewhere in the middle layer (slice = 0)
 * Phase 2 finishes using only U, D and half turns of R, F, L, B, which never
 * break those three conditions.
 *
 * Both phases use IDA*: a depth-first search that tries length 0, 1, 2, ...
 * and gives up on a branch as soon as a lookup table proves that the goal is
 * too far away. After the first solution, the search goes on with a longer
 * phase 1 to look for a shorter total, until the time runs out.
 */
function createSolver(Cube) {
  const { MOVE_CUBES } = Cube;
  const N_TWIST = 2187; // 3^7
  const N_FLIP = 2048; // 2^11
  const N_SLICE = 495; // 12 choose 4
  const N_PERM4 = 24;
  const N_PERM8 = 40320;
  const ALL_MOVES = Array.from({ length: 18 }, (_, i) => i);
  const PHASE2_MOVES = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16]; // U* R2 F2 D* L2 B2
  const inPhase2 = ALL_MOVES.map((m) => PHASE2_MOVES.includes(m));

  // ---- Coordinates: turn each part of the cube into a single number ----

  function rank(p) {
    let r = 0;
    for (let i = 0; i < p.length; i++) {
      let smaller = 0;
      for (let j = i + 1; j < p.length; j++) if (p[j] < p[i]) smaller++;
      r = r * (p.length - i) + smaller;
    }
    return r;
  }
  function unrank(r, n) {
    const digits = [];
    for (let base = 1; base <= n; base++) {
      digits.unshift(r % base);
      r = (r / base) | 0;
    }
    const left = Array.from({ length: n }, (_, i) => i);
    return digits.map((d) => left.splice(d, 1)[0]);
  }

  // The last corner or edge is fixed by the others, so it is left out.
  const getTwist = (c) => c.co.slice(0, 7).reduce((a, x) => a * 3 + x, 0);
  const getFlip = (c) => c.eo.slice(0, 11).reduce((a, x) => a * 2 + x, 0);
  function setDigits(value, base, length) {
    const out = new Array(length).fill(0);
    let sum = 0;
    for (let i = length - 2; i >= 0; i--) {
      out[i] = value % base;
      sum += out[i];
      value = (value / base) | 0;
    }
    out[length - 1] = (base - (sum % base)) % base;
    return out;
  }

  // Which 4 of the 12 places hold middle layer edges. 0 = the middle layer itself.
  const sliceMasks = [];
  const sliceIndex = new Int16Array(4096);
  for (let mask = 4095; mask >= 0; mask--) {
    let bits = 0;
    for (let i = 0; i < 12; i++) bits += (mask >> i) & 1;
    if (bits === 4) {
      sliceIndex[mask] = sliceMasks.length;
      sliceMasks.push(mask);
    }
  }
  // slice * 24 + the order of those four edges
  function getSlice(c) {
    let mask = 0;
    const order = [];
    for (let i = 0; i < 12; i++)
      if (c.ep[i] >= 8) {
        mask |= 1 << i;
        order.push(c.ep[i] - 8);
      }
    return sliceIndex[mask] * N_PERM4 + rank(order);
  }
  function sliceCube(value) {
    const mask = sliceMasks[(value / N_PERM4) | 0];
    const order = unrank(value % N_PERM4, 4);
    const c = Cube.identity();
    let a = 0;
    let b = 0;
    for (let i = 0; i < 12; i++) c.ep[i] = (mask >> i) & 1 ? 8 + order[a++] : b++;
    return c;
  }

  // ---- Move tables: what each move does to each number ----

  function moveTable(size, moves, make, read) {
    const table = new Uint16Array(size * 18);
    for (let v = 0; v < size; v++) {
      const c = make(v);
      for (const m of moves) table[v * 18 + m] = read(c, MOVE_CUBES[m]);
    }
    return table;
  }
  const orient = (key, perm, base, get) => (c, m) =>
    get({ [key]: m[perm].map((p, i) => (c[key][p] + m[key][i]) % base) });

  const twistMove = moveTable(N_TWIST, ALL_MOVES, (v) => ({ co: setDigits(v, 3, 8) }), orient('co', 'cp', 3, getTwist));
  const flipMove = moveTable(N_FLIP, ALL_MOVES, (v) => ({ eo: setDigits(v, 2, 12) }), orient('eo', 'ep', 2, getFlip));
  const sliceMove = moveTable(N_SLICE * N_PERM4, ALL_MOVES, sliceCube, (c, m) => getSlice({ ep: m.ep.map((p) => c.ep[p]) }));
  const cornerMove = moveTable(N_PERM8, ALL_MOVES, (v) => unrank(v, 8), (p, m) => rank(m.cp.map((x) => p[x])));
  const edgeMove = moveTable(N_PERM8, PHASE2_MOVES, (v) => unrank(v, 8), (p, m) => rank(m.ep.slice(0, 8).map((x) => p[x])));

  // ---- Pruning tables: the fewest moves needed to fix two numbers at once ----

  function pruneTable(sizeA, sizeB, moves, nextA, nextB) {
    const dist = new Uint8Array(sizeA * sizeB).fill(255);
    const queue = new Uint32Array(sizeA * sizeB);
    let head = 0;
    let tail = 1;
    dist[0] = 0;
    while (head < tail) {
      const v = queue[head++];
      const b = v % sizeB;
      const a = (v - b) / sizeB;
      for (let i = 0; i < moves.length; i++) {
        const w = nextA(a, moves[i]) * sizeB + nextB(b, moves[i]);
        if (dist[w] === 255) {
          dist[w] = dist[v] + 1;
          queue[tail++] = w;
        }
      }
    }
    return dist;
  }
  const nextTwist = (v, m) => twistMove[v * 18 + m];
  const nextFlip = (v, m) => flipMove[v * 18 + m];
  const nextSlice = (v, m) => (sliceMove[v * N_PERM4 * 18 + m] / N_PERM4) | 0;
  const nextOrder = (v, m) => sliceMove[v * 18 + m]; // stays below 24 in phase 2
  const nextCorner = (v, m) => cornerMove[v * 18 + m];
  const nextEdge = (v, m) => edgeMove[v * 18 + m];

  const twistSlice = pruneTable(N_TWIST, N_SLICE, ALL_MOVES, nextTwist, nextSlice);
  const flipSlice = pruneTable(N_FLIP, N_SLICE, ALL_MOVES, nextFlip, nextSlice);
  const twistFlip = pruneTable(N_TWIST, N_FLIP, ALL_MOVES, nextTwist, nextFlip);
  const cornerOrder = pruneTable(N_PERM8, N_PERM4, PHASE2_MOVES, nextCorner, nextOrder);
  const edgeOrder = pruneTable(N_PERM8, N_PERM4, PHASE2_MOVES, nextEdge, nextOrder);

  // Skip turning one face twice in a row, and try opposite faces in one order only.
  const pointless = (face, last) => face === last || face + 3 === last;

  // ---- Search ----

  function solve(cubies, { timeMs = 1000, maxPhase2 = 11 } = {}) {
    const started = Date.now();
    const deadline = started + timeMs;
    const path = [];
    let best = null;
    let nodes = 0;
    let stop = false;

    function phase2(corner, edge, order, left, last) {
      nodes++;
      if (left === 0) return corner === 0 && edge === 0 && order === 0;
      for (let i = 0; i < 10; i++) {
        const m = PHASE2_MOVES[i];
        const face = (m / 3) | 0;
        if (pointless(face, last)) continue;
        const c = cornerMove[corner * 18 + m];
        const o = sliceMove[order * 18 + m];
        if (cornerOrder[c * N_PERM4 + o] >= left) continue;
        const e = edgeMove[edge * 18 + m];
        if (edgeOrder[e * N_PERM4 + o] >= left) continue;
        path.push(m);
        if (phase2(c, e, o, left - 1, face)) return true;
        path.pop();
      }
      return false;
    }

    function startPhase2(corner, order) {
      const used = path.length;
      const longest = Math.min(maxPhase2, (best ? best.moves.length : 99) - 1 - used);
      if (cornerOrder[corner * N_PERM4 + order] > longest) return;
      let c = cubies;
      for (const m of path) c = Cube.multiply(c, MOVE_CUBES[m]);
      const edge = rank(c.ep.slice(0, 8));
      const last = used ? (path[used - 1] / 3) | 0 : -1;
      const least = Math.max(cornerOrder[corner * N_PERM4 + order], edgeOrder[edge * N_PERM4 + order]);
      for (let n = least; n <= longest; n++) {
        if (phase2(corner, edge, order, n, last)) {
          best = { moves: path.slice(), phase1: used };
          path.length = used;
          return;
        }
      }
    }

    function phase1(twist, flip, slice, corner, left, last) {
      if ((++nodes & 1023) === 0 && best && Date.now() > deadline) stop = true;
      if (left === 0) {
        // Ending on a phase 2 move means a shorter phase 1 was already tried.
        if (!path.length || !inPhase2[path[path.length - 1]]) startPhase2(corner, slice);
        return;
      }
      for (let m = 0; m < 18 && !stop; m++) {
        const face = (m / 3) | 0;
        if (pointless(face, last)) {
          m += 2;
          continue;
        }
        const t = twistMove[twist * 18 + m];
        const s = sliceMove[slice * 18 + m];
        const s4 = (s / N_PERM4) | 0;
        if (twistSlice[t * N_SLICE + s4] >= left) continue;
        const f = flipMove[flip * 18 + m];
        if (flipSlice[f * N_SLICE + s4] >= left || twistFlip[t * N_FLIP + f] >= left) continue;
        path.push(m);
        phase1(t, f, s, cornerMove[corner * 18 + m], left - 1, face);
        path.pop();
      }
    }

    const twist = getTwist(cubies);
    const flip = getFlip(cubies);
    const slice = getSlice(cubies);
    const corner = rank(cubies.cp);
    const s4 = (slice / N_PERM4) | 0;
    let depth = Math.max(twistSlice[twist * N_SLICE + s4], flipSlice[flip * N_SLICE + s4], twistFlip[twist * N_FLIP + flip]);
    while (!stop && (!best || depth < best.moves.length)) {
      phase1(twist, flip, slice, corner, depth, -1);
      depth++;
    }
    return { ...best, nodes, ms: Date.now() - started };
  }

  return { solve };
}

if (typeof module !== 'undefined') module.exports = createSolver;
