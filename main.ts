// Entry point (program/v1): read every cube.txt under MAKEFUN_INPUT_DIR,
// solve it, and write solution.txt under MAKEFUN_OUTPUT_DIR.
//
// A cube that cannot be parsed or solved still gets a file (a single U
// move: valid format, zero points), so one bad instance can never fail
// the run. No clock, no randomness, no network anywhere in this file or
// in src/: the only budget is a fixed node count per cube, so the run is
// deterministic.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CubieCube, moveName } from './src/cubie.ts';
import { initTables } from './src/tables.ts';
import { solve } from './src/solver.ts';

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Tables are built once per process (~7 MB) and shared by all cubes.
// If table building ever failed, solve() would retry per cube and the
// per-cube fallback below would still write a file for every id.
try {
  initTables();
} catch {
  // Fall through; each cube falls back to 'U' on its own.
}

let ids: string[] = [];
try {
  ids = readdirSync(INPUT_DIR).sort();
} catch {
  ids = [];
}

for (const id of ids) {
  const outDir = join(OUTPUT_DIR, id);
  try {
    mkdirSync(outDir, { recursive: true });
  } catch {
    continue;
  }
  let text = 'U\n';
  try {
    const raw = readFileSync(join(INPUT_DIR, id, 'cube.txt'), 'utf8').trim();
    const cube = CubieCube.fromFacelets(raw);
    if (cube !== null) {
      const moves = solve(cube);
      if (moves !== null) {
        text = moves.length === 0 ? '\n' : moves.map(moveName).join(' ') + '\n';
      }
    }
  } catch {
    text = 'U\n';
  }
  try {
    writeFileSync(join(outDir, 'solution.txt'), text);
  } catch {
    // Nothing more can be done for this id; the run continues.
  }
}
