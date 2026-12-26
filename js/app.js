(() => {
  const Cube = createCube();
  const $ = (id) => document.getElementById(id);
  const view = createView($('scene'), $('cube'));
  const FACE_NAME = { U: 'top', R: 'right', F: 'front', D: 'bottom', L: 'left', B: 'back' };
  const COLOUR = { U: 'white', R: 'red', F: 'green', D: 'yellow', L: 'orange', B: 'blue' };
  const TURN = [' clockwise', ' half a turn', ' anticlockwise'];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let facelets = Cube.SOLVED;
  let solution = null; // { moves, start, pos }
  let playing = false;
  let shuffling = null; // the position a running shuffle will end in
  let run = 0; // changes whenever a running animation should stop
  let painting = false;
  let brush = 'U';
  let bad = [];

  const name = (m) => Cube.MOVES[m];
  const describe = (m) => `${name(m)}: turn the ${FACE_NAME[name(m)[0]]} face${TURN[m % 3]}`;
  const speed = () => (calm ? 0 : Number($('speed').value));

  // ---- Solver, in a worker so the page stays smooth ----

  const waiting = new Map();
  let nextId = 0;
  let worker = null;
  let local = null;
  try {
    // Built from the page's own code, so it also works when opened as a file.
    const code = `const Cube = (${createCube})(); const solver = (${createSolver})(Cube);
      onmessage = (e) => postMessage({ id: e.data.id, result: solver.solve(e.data.cubies) });`;
    worker = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
    worker.onmessage = (e) => {
      waiting.get(e.data.id)(e.data.result);
      waiting.delete(e.data.id);
    };
  } catch {
    worker = null;
  }
  function solve(cubies) {
    if (worker)
      return new Promise((resolve) => {
        waiting.set(++nextId, resolve);
        worker.postMessage({ id: nextId, cubies });
      });
    return new Promise((resolve) =>
      setTimeout(() => {
        local = local || createSolver(Cube);
        resolve(local.solve(cubies));
      }, 50)
    );
  }

  // ---- Changing the cube ----

  function halt() {
    run++;
    playing = false;
    view.finish();
    if (shuffling) facelets = shuffling;
    shuffling = null;
  }
  function changeCube(next) {
    halt();
    facelets = next;
    solution = null;
    bad = [];
    $('message').textContent = '';
    view.render(facelets);
    draw();
  }
  function turnBy(m) {
    halt();
    const next = Cube.applyMove(facelets, m);
    changeCube(facelets);
    facelets = next;
    view.turn(m, calm ? 0 : 180, facelets);
    draw();
  }
  async function shuffle() {
    const moves = Cube.randomScramble();
    changeCube(Cube.SOLVED);
    const mine = run;
    shuffling = Cube.applyMoves(facelets, moves);
    for (const m of moves) {
      facelets = Cube.applyMove(facelets, m);
      await view.turn(m, calm ? 0 : 55, facelets);
      if (mine !== run) return;
    }
    shuffling = null;
    draw();
  }

  // ---- Playing the solution ----

  function goTo(pos) {
    halt();
    solution.pos = pos;
    facelets = Cube.applyMoves(solution.start, solution.moves.slice(0, pos));
    view.render(facelets);
    draw();
  }
  function step(direction) {
    halt();
    if (!solution) return;
    const { moves, pos } = solution;
    if (direction > 0 ? pos === moves.length : pos === 0) return draw();
    const m = direction > 0 ? moves[pos] : Cube.invert([moves[pos - 1]])[0];
    solution.pos += direction;
    facelets = Cube.applyMove(facelets, m);
    const done = view.turn(m, speed(), facelets);
    draw();
    return done;
  }
  async function togglePlay() {
    if (playing) {
      halt();
      return draw();
    }
    if (solution.pos === solution.moves.length) goTo(0);
    while (solution && solution.pos < solution.moves.length) {
      const done = step(1);
      playing = true;
      const mine = run;
      draw();
      await done;
      await new Promise((r) => setTimeout(r, calm ? 700 : speed() / 3));
      if (mine !== run) return;
    }
    playing = false;
    draw();
  }

  // ---- Solving ----

  const list = (colours) => colours.map((c) => COLOUR[c]).join(', ').replace(/, ([^,]*)$/, ' and $1');
  function explain({ error, detail }) {
    switch (error) {
      case 'incomplete':
        return 'Some squares are still empty. Fill in every side first.';
      case 'count':
        return `There are ${detail.count} ${COLOUR[detail.face]} squares. A cube has exactly 9 of each colour.`;
      case 'piece':
        return `No piece has ${list(detail.colours)} together in that order. Check the outlined squares.`;
      case 'duplicate':
        return `The ${list(detail.colours)} piece appears twice. Check the outlined squares.`;
      case 'twist':
        return 'One corner is twisted, so turning alone cannot solve this. Check the corners, or twist one on your cube.';
      case 'flip':
        return 'One edge is flipped, so turning alone cannot solve this. Check the edges, or take one out and flip it.';
      default:
        return 'Two pieces are swapped, so turning alone cannot solve this. Check the colours again.';
    }
  }
  async function solveNow() {
    changeCube((halt(), facelets));
    const parsed = Cube.parse(facelets);
    if (parsed.error) {
      bad = parsed.stickers;
      $('message').textContent = explain(parsed);
      return draw();
    }
    if (facelets === Cube.SOLVED) {
      $('message').textContent = 'This cube is already solved. Shuffle it or enter your own.';
      return;
    }
    const start = facelets;
    const mine = run;
    $('now').textContent = 'Looking for a short solution…';
    $('solve').disabled = true;
    const result = await solve(parsed.cubies);
    $('solve').disabled = false;
    if (mine !== run || start !== facelets) return;
    solution = { ...result, start, pos: 0 };
    draw();
  }

  // ---- Drawing the page ----

  const button = (text, face) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    if (face) b.style.setProperty('--face', `var(--${face === 'U' ? 'line' : face})`);
    return b;
  };
  for (const turn of [0, 2])
    for (let f = 0; f < 6; f++) {
      const m = f * 3 + turn;
      const b = button(name(m), Cube.FACES[f]);
      b.setAttribute('aria-label', describe(m));
      b.title = describe(m);
      b.onclick = () => turnBy(m);
      $('pad').append(b);
    }
  const swatches = [...Cube.FACES].map((f) => {
    const b = button('');
    b.dataset.c = f;
    b.onclick = () => {
      brush = f;
      draw();
    };
    $('palette').append(b);
    return b;
  });
  const squares = [];
  const SPOT = { U: '1 / 2', L: '2 / 1', F: '2 / 2', R: '2 / 3', B: '2 / 4', D: '3 / 2' };
  const net = {};
  for (const f of 'URFDLB') {
    net[f] = document.createElement('div');
    net[f].style.gridArea = SPOT[f];
    const label = document.createElement('span');
    label.textContent = FACE_NAME[f];
    net[f].append(label);
    for (let i = 0; i < 9; i++) {
      const index = squares.length;
      const b = button('');
      b.disabled = i === 4;
      b.onclick = () => {
        halt();
        changeCube(facelets.slice(0, index) + brush + facelets.slice(index + 1));
      };
      net[f].append(b);
      squares.push(b);
    }
  }
  for (const f of 'ULFRBD') $('net').append(net[f]);

  function draw() {
    if (painting) {
      squares.forEach((b, i) => {
        const c = facelets[i];
        b.dataset.c = c;
        b.classList.toggle('bad', bad.includes(i));
        const spot = `${FACE_NAME[Cube.FACES[(i / 9) | 0]]}, row ${(((i % 9) / 3) | 0) + 1}, column ${(i % 3) + 1}`;
        b.setAttribute('aria-label', `${spot}: ${COLOUR[c] || 'empty'}`);
      });
      swatches.forEach((b) => {
        const f = b.dataset.c;
        const count = facelets.split(f).length - 1;
        b.textContent = `${count}/9`;
        b.setAttribute('aria-label', `${COLOUR[f]}, ${count} of 9`);
        b.setAttribute('aria-pressed', brush === f);
      });
    }
    const s = solution;
    const end = s && s.pos === s.moves.length;
    $('first').disabled = $('prev').disabled = !s || s.pos === 0;
    $('next').disabled = !s || end;
    $('play').disabled = !s;
    $('play').textContent = playing ? 'Pause' : end ? 'Replay' : 'Play';
    $('now').textContent = !s
      ? 'Drag the cube to look around'
      : end ? 'Solved!'
      : playing && s.pos ? describe(s.moves[s.pos - 1])
      : `${s.pos ? 'Next' : 'Start with'} ${describe(s.moves[s.pos])}`;
    $('solution').hidden = !s;
    if (!s) return;
    if ($('steps').dataset.moves !== s.moves.join()) {
      $('steps').dataset.moves = s.moves.join();
      $('steps').replaceChildren(
        ...s.moves.map((m, i) => {
          const li = document.createElement('li');
          const b = button(name(m), name(m)[0]);
          b.setAttribute('aria-label', `Move ${i + 1}, ${describe(m)}`);
          b.title = describe(m);
          b.onclick = () => goTo(i);
          li.append(b);
          return li;
        })
      );
      $('count').textContent = `Solved in ${s.moves.length} ${s.moves.length === 1 ? 'move' : 'moves'}`;
      $('stats').textContent = `Phase 1: ${s.phase1} moves. Phase 2: ${s.moves.length - s.phase1} moves. ${s.nodes.toLocaleString('en-IN')} positions searched in ${(s.ms / 1000).toFixed(2)} s.`;
    }
    const current = playing ? s.pos - 1 : s.pos;
    [...$('steps').querySelectorAll('button')].forEach((b, i) => {
      b.classList.toggle('done', i < current);
      b.classList.toggle('current', i === current);
    });
  }

  function setMode(paint) {
    painting = paint;
    $('paint-pane').hidden = !paint;
    $('scramble-pane').hidden = paint;
    $('tab-paint').setAttribute('aria-pressed', paint);
    $('tab-scramble').setAttribute('aria-pressed', !paint);
    draw();
  }

  $('tab-scramble').onclick = () => setMode(false);
  $('tab-paint').onclick = () => setMode(true);
  $('shuffle').onclick = shuffle;
  $('reset').onclick = () => changeCube(Cube.SOLVED);
  $('clear').onclick = () => changeCube([...Cube.SOLVED].map((c, i) => (i % 9 === 4 ? c : '.')).join(''));
  $('solve').onclick = solveNow;
  $('play').onclick = togglePlay;
  $('next').onclick = () => step(1);
  $('prev').onclick = () => step(-1);
  $('first').onclick = () => goTo(0);
  $('flip').onclick = (e) => {
    const back = e.target.getAttribute('aria-pressed') !== 'true';
    e.target.setAttribute('aria-pressed', back);
    e.target.textContent = back ? 'See the front' : 'See the back';
    view.look(back);
  };
  $('moves-form').onsubmit = (e) => {
    e.preventDefault();
    try {
      const moves = Cube.parseMoves($('moves-input').value);
      changeCube(Cube.applyMoves(Cube.SOLVED, moves));
    } catch (err) {
      $('message').textContent = `"${err.message}" is not a move. Use U R F D L B, with ' or 2 after the letter.`;
    }
  };
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT/.test(e.target.tagName)) return;
    const face = Cube.FACES.indexOf(e.key.toUpperCase());
    if (e.key.length === 1 && face >= 0) turnBy(face * 3 + (e.shiftKey ? 2 : 0));
    else if (e.key === 'ArrowRight' && solution) step(1);
    else if (e.key === 'ArrowLeft' && solution) step(-1);
    else if (e.key === ' ' && solution && e.target.tagName !== 'BUTTON') {
      e.preventDefault();
      togglePlay();
    }
  });

  view.render(facelets);
  draw();
})();
