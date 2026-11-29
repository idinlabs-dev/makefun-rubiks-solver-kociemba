// Two-phase IDA* solver (Kociemba), six probes, written fresh for the
// post-opening session.
//
//   Phase 1: G0 -> G1 = <U,D,L2,R2,F2,B2>, guided by
//     h1 = max(pruneTwistSlice, pruneFlipSlice).
//   Phase 2: solve inside G1, guided by
//     h2 = max(pruneCornersSlice, pruneUDEdgesSlice).
//
//   Continuous Phase-1 Deepening: d1 runs 0..12 and every Phase-1 hit is
//   re-solved in Phase 2; only totals strictly better than the global best
//   are kept, with the Phase-2 bound min(10, globalBest - d1 - 1).
//
//   Six probes, round-robin: the cube is searched as-is, inverted, and
//   under both powers of the diagonal rotation C, in the fixed order
//   Normal_UD, Inv_UD, Normal_FB, Inv_FB, Normal_LR, Inv_LR. Each probe
//   runs in fixed node chunks so no probe can starve the others.
//
//   Determinism: the only budget is a fixed node count per cube
//   (NODE_BUDGET, a compile-time constant). No clock, no randomness, no
//   environment input beyond the cube. Node counts count Phase-1 steps and
//   Phase-2 recursive calls alike, so two runs of the same cube take the
//   same path and return the same moves.
//
//   Every candidate is replay-verified against the ORIGINAL cube (no
//   rotation) in the cubie model before it may become the global best.
//
//   The Phase-1 DFS carries the corner/edge pieces along the path
//   (cpPath/epPath, one level per depth), so a Phase-1 hit reads its
//   Phase-2 coordinates straight off the path instead of replaying it.

import { BASIC, CubieCube, G1_MOVES } from './cubie.ts';
import {
  cornersOf,
  sliceOf,
  slicePermOf,
  twistOf,
  flipOf,
  udEdgesOf,
} from './coords.ts';
import { SLICE_SOLVED, initTables } from './tables.ts';
import { combineMoves, decodeProbeMoves, probeCube } from './rotate.ts';

// Opposite face of each face (U,R,F,D,L,B).
const OPP = [3, 4, 5, 0, 1, 2];

// Faces whose half-turn may not end Phase 1 (R,L,F,B).
function isBannedPhase1End(m: number): boolean {
  const face = (m / 3) | 0;
  return (m % 3) === 1 && (face === 1 || face === 2 || face === 4 || face === 5);
}

// Fixed per-cube work budget (nodes). Calibrated so 10 cubes finish in
// ~45 s on this VM with margin under the 60 s wall; never a clock cutoff.
export const NODE_BUDGET = 2000000;
// Nodes a probe may spend before the round-robin passes to the next probe.
const CHUNK_NODES = 4096;
// Deepest Phase-1 search.
const MAX_D1 = 12;
// Deepest Phase-2 search.
const MAX_PHASE2 = 10;
// Stop searching a cube once a solution this short is found (par is 14-16,
// so 15 is within one move of par and scores 897+).
const EARLY_EXIT_LEN = 15;
// Starting global best: any total below this counts as an improvement.
const INITIAL_BEST = 30;
// Extra fixed budget for the emergency pass (probe 0 only, Phase-2 bound
// 18) if the main search found nothing at all.
const EMERGENCY_BUDGET = 3000000;

interface SolverState {
  tables: ReturnType<typeof initTables>;
  original: CubieCube;
  nodes: number;
  budget: number;
  aborted: boolean;
  earlyExit: boolean;
  best: number;
  bestMoves: number[] | null;
  maxPhase2: number;
}

// Scratch arrays for applying one move to a path level (single-threaded).
const tmpC = new Uint8Array(8);
const tmpE = new Uint8Array(12);

// Apply move m to the pieces stored at level `lvl` of cpPath/epPath,
// in place.
function applyMoveToLevel(
  cpPath: Uint8Array,
  epPath: Uint8Array,
  lvl: number,
  m: number,
): void {
  const offC = lvl * 8;
  const offE = lvl * 12;
  const face = (m / 3) | 0;
  const times = (m % 3) + 1;
  const b = BASIC[face];
  for (let k = 0; k < times; k++) {
    for (let to = 0; to < 8; to++) tmpC[to] = cpPath[offC + b.cp[to]];
    for (let to = 0; to < 12; to++) tmpE[to] = epPath[offE + b.ep[to]];
    cpPath.set(tmpC, offC);
    epPath.set(tmpE, offE);
  }
}

class ProbeSearch {
  probe: number;
  twist0: number;
  flip0: number;
  slice0: number;
  cp0: Uint8Array;
  ep0: Uint8Array;
  d1 = 0;
  depth = 0;
  path: number[] = new Array<number>(MAX_D1 + 1).fill(-1);
  tw: number[] = new Array<number>(MAX_D1 + 1).fill(0);
  fl: number[] = new Array<number>(MAX_D1 + 1).fill(0);
  sl: number[] = new Array<number>(MAX_D1 + 1).fill(0);
  nxt: number[] = new Array<number>(MAX_D1 + 1).fill(0);
  // Pieces at each depth: level d holds cp/ep after path[0..d-1].
  cpPath: Uint8Array = new Uint8Array((MAX_D1 + 1) * 8);
  epPath: Uint8Array = new Uint8Array((MAX_D1 + 1) * 12);
  done = false;

  constructor(probe: number, cube: CubieCube) {
    this.probe = probe;
    this.twist0 = twistOf(cube.co);
    this.flip0 = flipOf(cube.eo);
    this.slice0 = sliceOf(cube.ep);
    this.cp0 = cube.cp.slice();
    this.ep0 = cube.ep.slice();
    this.resetDepth();
  }

  resetDepth(): void {
    this.depth = 0;
    this.tw[0] = this.twist0;
    this.fl[0] = this.flip0;
    this.sl[0] = this.slice0;
    for (let i = 0; i <= MAX_D1; i++) this.nxt[i] = 0;
    this.cpPath.set(this.cp0, 0);
    this.epPath.set(this.ep0, 0);
  }

  // Move to the next Phase-1 depth; true when all depths are exhausted.
  advanceD1(): boolean {
    this.d1++;
    if (this.d1 > MAX_D1) {
      this.done = true;
      return true;
    }
    this.resetDepth();
    return false;
  }

  // Descend from depth d with move m: record the move, the coordinates,
  // and the pieces of the new level.
  descend(d: number, m: number, nt: number, nf: number, ns: number): void {
    this.path[d] = m;
    this.tw[d + 1] = nt;
    this.fl[d + 1] = nf;
    this.sl[d + 1] = ns;
    this.nxt[d + 1] = 0;
    this.cpPath.set(this.cpPath.subarray(d * 8, d * 8 + 8), (d + 1) * 8);
    this.epPath.set(this.epPath.subarray(d * 12, d * 12 + 12), (d + 1) * 12);
    applyMoveToLevel(this.cpPath, this.epPath, d + 1, m);
    this.depth = d + 1;
  }
}

class Phase2 {
  st: SolverState;
  path: number[] = new Array<number>(32).fill(-1);
  foundDepth = -1;

  constructor(st: SolverState) {
    this.st = st;
  }

  // Depth-first search for a Phase-2 solution of length <= bound, starting
  // from (corners, udEdges, slicePerm) with lastFace the face of the last
  // Phase-1 move (-1 when Phase 1 is empty). True when found, with the
  // moves in path[0..foundDepth-1]. Iterative deepening by the caller
  // makes the first found solution the shortest for this prefix.
  search(
    corners: number,
    udEdges: number,
    slicePerm: number,
    bound: number,
    lastFace: number,
  ): boolean {
    this.foundDepth = -1;
    return this.dfs(0, bound, corners, udEdges, slicePerm, lastFace);
  }

  dfs(
    depth: number,
    bound: number,
    corners: number,
    udEdges: number,
    slicePerm: number,
    lastFace: number,
  ): boolean {
    const st = this.st;
    st.nodes++;
    if (st.nodes >= st.budget) {
      st.aborted = true;
      return false;
    }
    if (corners === 0 && udEdges === 0 && slicePerm === 0) {
      this.foundDepth = depth;
      return true;
    }
    if (depth === bound) return false;
    const t = st.tables;
    const rem = bound - depth - 1;
    for (let gi = 0; gi < 10; gi++) {
      const m = G1_MOVES[gi];
      const face = (m / 3) | 0;
      if (face === lastFace) continue;
      if (lastFace >= 0 && face === OPP[lastFace] && lastFace > face) continue;
      const nc = t.moveCornersG1[corners * 10 + gi];
      const nu = t.moveUDEdges[udEdges * 10 + gi];
      const nsp = t.moveSlicePerm[slicePerm * 10 + gi];
      const h = Math.max(
        t.pruneCornersSlice[nc * 24 + nsp],
        t.pruneUDEdgesSlice[nu * 24 + nsp],
      );
      if (h > rem) continue;
      this.path[depth] = m;
      if (this.dfs(depth + 1, bound, nc, nu, nsp, face)) return true;
      if (st.aborted) return false;
    }
    return false;
  }
}

// Handle one Phase-1 hit: try Phase 2 for this prefix, verify any
// candidate against the original cube, and keep it when it improves.
function handleHit(st: SolverState, probe: ProbeSearch, phase2: Phase2): void {
  const d1 = probe.d1;
  if (d1 > 0 && isBannedPhase1End(probe.path[d1 - 1])) return;
  const d = d1;
  const corners = cornersOf(probe.cpPath.subarray(d * 8, d * 8 + 8));
  const udEdges = udEdgesOf(probe.epPath.subarray(d * 12, d * 12 + 8));
  const slicePerm = slicePermOf(probe.epPath.subarray(d * 12, d * 12 + 12));
  const t = st.tables;
  const h2lb = Math.max(
    t.pruneCornersSlice[corners * 24 + slicePerm],
    t.pruneUDEdgesSlice[udEdges * 24 + slicePerm],
  );
  const limit = Math.min(st.maxPhase2, st.best - d1 - 1);
  if (limit < h2lb) return;
  const lastFace = d1 > 0 ? (probe.path[d1 - 1] / 3) | 0 : -1;
  for (let b = h2lb; b <= limit; b++) {
    if (st.aborted || st.earlyExit) return;
    if (!phase2.search(corners, udEdges, slicePerm, b, lastFace)) {
      if (st.aborted) return;
      continue;
    }
    const d2 = phase2.path.slice(0, phase2.foundDepth);
    const joined = combineMoves([...probe.path.slice(0, d1), ...d2]);
    const decoded = decodeProbeMoves(joined, probe.probe);
    const total = decoded.length;
    if (total >= st.best) return;
    // Replay-verification against the original cube, unrotated.
    const check = st.original.clone();
    check.apply(decoded);
    if (!check.isSolved()) return;
    st.best = total;
    st.bestMoves = decoded;
    if (total <= EARLY_EXIT_LEN) st.earlyExit = true;
    return;
  }
}

// One Phase-1 DFS step for a probe. Returns false when the probe is done.
function probeStep(st: SolverState, probe: ProbeSearch, phase2: Phase2): boolean {
  const t = st.tables;
  st.nodes++;
  if (st.nodes >= st.budget) {
    st.aborted = true;
    return false;
  }
  const d1 = probe.d1;
  if (probe.depth === d1) {
    // Leaf: a Phase-1 hit is twist 0, flip 0, slice solved.
    if (
      probe.tw[d1] === 0 &&
      probe.fl[d1] === 0 &&
      probe.sl[d1] === SLICE_SOLVED
    ) {
      handleHit(st, probe, phase2);
    }
    probe.depth--;
    if (probe.depth < 0) return !probe.advanceD1();
    return !st.aborted && !st.earlyExit;
  }
  const d = probe.depth;
  const moveTwist = t.moveTwist;
  const moveFlip = t.moveFlip;
  const moveSlice = t.moveSlice;
  const pruneTwist = t.pruneTwistSlice;
  const pruneFlip = t.pruneFlipSlice;
  const twd = probe.tw[d];
  const fld = probe.fl[d];
  const sld = probe.sl[d];
  while (probe.nxt[d] < 18) {
    const m = probe.nxt[d]++;
    const face = (m / 3) | 0;
    if (d > 0) {
      const pf = (probe.path[d - 1] / 3) | 0;
      if (face === pf) continue;
      if (face === OPP[pf] && pf > face) continue;
    }
    const nt = moveTwist[twd * 18 + m];
    const nf = moveFlip[fld * 18 + m];
    const ns = moveSlice[sld * 18 + m];
    const rem = d1 - d - 1;
    if (pruneTwist[nt * 495 + ns] > rem) continue;
    if (pruneFlip[nf * 495 + ns] > rem) continue;
    probe.descend(d, m, nt, nf, ns);
    return !st.aborted && !st.earlyExit;
  }
  probe.nxt[d] = 0;
  probe.depth--;
  if (probe.depth < 0) return !probe.advanceD1();
  return !st.aborted && !st.earlyExit;
}

// Run one probe for at most `quota` Phase-1 steps.
function runChunk(st: SolverState, probe: ProbeSearch, phase2: Phase2, quota: number): void {
  let used = 0;
  while (used < quota && !probe.done && !st.aborted && !st.earlyExit) {
    if (!probeStep(st, probe, phase2)) break;
    used++;
  }
}

// Solve one cube. Returns move numbers, or null when nothing was found
// inside the fixed budgets (the caller still writes a file).
export function solve(cube: CubieCube, budget: number = NODE_BUDGET): number[] | null {
  const tables = initTables();
  const st: SolverState = {
    tables,
    original: cube.clone(),
    nodes: 0,
    budget,
    aborted: false,
    earlyExit: false,
    best: INITIAL_BEST,
    bestMoves: null,
    maxPhase2: MAX_PHASE2,
  };
  const phase2 = new Phase2(st);
  // Solved already: the empty solution.
  if (cube.isSolved()) return [];

  const probes: ProbeSearch[] = [];
  for (let p = 0; p < 6; p++) {
    try {
      probes.push(new ProbeSearch(p, probeCube(cube, p)));
    } catch {
      // A probe that cannot be built (rotation/inversion must not fail,
      // but never let one probe kill the cube) is simply skipped.
    }
  }
  if (probes.length === 0) return null;

  // Round-robin over probes until all are done, the budget is spent, or a
  // solution at or under the early-exit length is found.
  let anyAlive = true;
  while (anyAlive && !st.aborted && !st.earlyExit) {
    anyAlive = false;
    for (const probe of probes) {
      if (probe.done) continue;
      anyAlive = true;
      runChunk(st, probe, phase2, CHUNK_NODES);
      if (st.aborted || st.earlyExit) break;
    }
  }

  // Emergency pass: if the main search found nothing, spend a second fixed
  // budget on probe 0 alone with a deeper Phase-2 bound. Still no clock.
  if (st.bestMoves === null) {
    const emergency: SolverState = {
      tables,
      original: cube.clone(),
      nodes: 0,
      budget: EMERGENCY_BUDGET,
      aborted: false,
      earlyExit: false,
      best: INITIAL_BEST,
      bestMoves: null,
      maxPhase2: 18,
    };
    const phase2e = new Phase2(emergency);
    const probe0 = new ProbeSearch(0, cube.clone());
    while (!probe0.done && !emergency.aborted && !emergency.earlyExit) {
      runChunk(emergency, probe0, phase2e, CHUNK_NODES);
    }
    if (emergency.bestMoves !== null) return emergency.bestMoves;
  }
  return st.bestMoves;
}
