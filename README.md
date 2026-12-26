# Rubik's Cube Solver

Enter any Rubik's Cube and follow the solution move by move in 3D. It usually finds a solution of about 20 moves in one second, and everything runs in your browser.

![A solution being played on the 3D cube](docs/solve.png)

## Features

- **Solve your own cube** by colouring in a flat map of its six sides
- **Step-by-step playback** in 3D, with each move explained in words
- **Error checking** that tells you what is wrong when a cube cannot be solved, such as a flipped edge or a repeated piece
- **Shuffle**, turn faces, or type a scramble like `R U2 F' L`
- **Keyboard:** `U R F D L B` turn a face (with Shift for anticlockwise), arrow keys step, Space plays
- **No libraries:** plain HTML, CSS and JavaScript

![Entering a cube, with an error message](docs/enter.png)

## Run it

There is nothing to install. Download the project and double-click `index.html`.

With Node.js you can also use it from the command line:

```bash
node cli.js "R U F' L2 D B2"   # solve a scramble
npm test                       # run the tests
npm run bench                  # measure speed and solution length
```

## How it works

A cube has about 43 quintillion positions, so trying them all is impossible. The solver uses Herbert Kociemba's **two-phase algorithm**:

```mermaid
flowchart LR
  A[Cube colours] --> B[Pieces and<br>validity check]
  B --> C[Phase 1<br>fix orientations and<br>middle layer edges]
  C --> D[Phase 2<br>finish with U, D and<br>half turns only]
  D --> E[Solution]
  E -. look for a shorter one .-> C
```

1. The position is turned into a few small numbers (coordinates), and tables store how each move changes them.
2. Each phase runs **IDA\***, a depth-first search with a growing length limit.
3. **Pruning tables**, built by breadth-first search when the page opens, give the fewest moves still needed. Branches that cannot finish in time are skipped.
4. After the first solution, the search keeps looking for a shorter one until one second has passed.

The result is short but not always the shortest possible. Any cube can be solved in 20 moves or fewer, but proving the minimum takes far longer.

## Results

100 random cubes for each time limit, on a two-core cloud machine:

| Time limit | Average moves | Longest |
|---|---|---|
| First solution found (7 ms on average) | 21.2 | 23 |
| 100 ms | 20.1 | 22 |
| 1 second (used by the app) | 19.6 | 21 |

Building the tables takes about 2 seconds, once, in the background.

## Project structure

| File | Purpose |
|---|---|
| `js/cube.js` | Cube model, moves, notation and validity checks |
| `js/solver.js` | Two-phase solver |
| `js/view.js` | 3D cube, drawn with CSS |
| `js/app.js` | Page controls and playback |
| `tests/` | Tests and benchmark |

The tests check every move against 3D geometry and solve hundreds of random cubes, including the superflip, one of the hardest positions.

## Author

**Yash Jaiswal** · [@Yashjaiswal01](https://github.com/Yashjaiswal01)

## Licence

Code: [MIT](LICENSE). The Rubik font is under the [SIL Open Font License](fonts/OFL.txt). Rubik's Cube is a trademark of its owner; this is an unofficial student project.
