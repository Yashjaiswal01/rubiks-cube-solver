/*
 * 3D cube drawn with CSS transforms. The 26 blocks never really move: a turn
 * rotates nine of them for a moment, then they snap back and are recoloured.
 */
function createView(scene, root) {
  const FACES = 'URFDLB';
  // CSS y points down, so the top layer is y = -1.
  const NORMAL = { U: [0, -1, 0], R: [1, 0, 0], F: [0, 0, 1], D: [0, 1, 0], L: [-1, 0, 0], B: [0, 0, -1] };
  const SIDE = { U: 'rotateX(90deg)', R: 'rotateY(90deg)', F: '', D: 'rotateX(-90deg)', L: 'rotateY(-90deg)', B: 'rotateY(180deg)' };
  const cell = {
    U: (r, c) => [c - 1, -1, r - 1], R: (r, c) => [1, r - 1, 1 - c], F: (r, c) => [c - 1, r - 1, 1],
    D: (r, c) => [c - 1, 1, 1 - r], L: (r, c) => [-1, r - 1, c - 1], B: (r, c) => [1 - c, r - 1, -1],
  };

  const blocks = new Map();
  for (let x = -1; x <= 1; x++)
    for (let y = -1; y <= 1; y++)
      for (let z = -1; z <= 1; z++) {
        if (!x && !y && !z) continue;
        const el = document.createElement('div');
        el.className = 'block';
        const home = `translate3d(calc(var(--s) * ${x}), calc(var(--s) * ${y}), calc(var(--s) * ${z}))`;
        el.style.transform = home;
        const sides = {};
        for (const f of FACES) {
          sides[f] = document.createElement('div');
          sides[f].className = 'side';
          sides[f].style.transform = `${SIDE[f]} translateZ(calc(var(--s) / 2))`;
          el.append(sides[f]);
        }
        root.append(el);
        blocks.set([x, y, z].join(), { el, home, sides, pos: [x, y, z] });
      }
  const stickers = [];
  for (const f of FACES)
    for (let i = 0; i < 9; i++) {
      const s = document.createElement('i');
      blocks.get(cell[f]((i / 3) | 0, i % 3).join()).sides[f].append(s);
      stickers.push(s);
    }

  const render = (facelets) => stickers.forEach((s, i) => (s.dataset.c = facelets[i]));

  let finish = null;
  // Animate move m, then show the new stickers. Resolves when it is over.
  function turn(m, ms, facelets) {
    if (finish) finish();
    const n = NORMAL[FACES[(m / 3) | 0]];
    const angle = [90, 180, -90][m % 3];
    const layer = [...blocks.values()].filter((b) => b.pos.reduce((a, x, i) => a + x * n[i], 0) === 1);
    return new Promise((resolve) => {
      const start = performance.now();
      let frame = 0;
      finish = () => {
        cancelAnimationFrame(frame);
        finish = null;
        for (const b of layer) b.el.style.transform = b.home;
        render(facelets);
        resolve();
      };
      const step = (now) => {
        const t = ms ? Math.min(1, Math.max(0, (now - start) / ms)) : 1;
        if (t === 1) return finish();
        const eased = t * t * (3 - 2 * t);
        for (const b of layer) b.el.style.transform = `rotate3d(${n}, ${angle * eased}deg) ${b.home}`;
        frame = requestAnimationFrame(step);
      };
      step(start);
    });
  }

  let tilt = -28;
  let spin = -36;
  const aim = () => (root.style.transform = `rotateX(${tilt}deg) rotateY(${spin}deg)`);
  aim();
  let drag = null;
  scene.addEventListener('pointerdown', (e) => {
    drag = [e.clientX, e.clientY];
    scene.setPointerCapture(e.pointerId);
  });
  scene.addEventListener('pointermove', (e) => {
    if (!drag) return;
    spin += (e.clientX - drag[0]) * 0.5;
    tilt = Math.max(-85, Math.min(85, tilt - (e.clientY - drag[1]) * 0.5));
    drag = [e.clientX, e.clientY];
    aim();
  });
  for (const type of ['pointerup', 'pointercancel']) scene.addEventListener(type, () => (drag = null));

  return {
    render,
    turn,
    finish: () => finish && finish(),
    look(back) {
      tilt = back ? 28 : -28;
      spin = back ? 144 : -36;
      aim();
    },
  };
}
