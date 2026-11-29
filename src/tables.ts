// Runtime generation of the two-phase move + pruning tables.
// Nothing here is shipped: tables are built once per process by initTables()
// and live only in memory (~7 MB). No clock, no randomness anywhere — the
// result is a pure function of the cube definitions.
//
//   move tables (Uint16Array, flat, row-major [coordinate][move]):
//     moveTwist      2187  x 18   (all moves)
//     moveFlip       2048  x 18   (all moves)
//     moveSliceSorted 11880 x 18  (all moves)
//     moveCorners    40320 x 18   (all moves)
//     moveUDEdges    40320 x 10   (G1 moves only, in G1_MOVES order)
//     moveSlice      495   x 18   (derived helper: E-slice positions only)
//     moveSlicePerm  24    x 10   (derived helper, G1 moves; valid because
//                                  in G1 the E-slice pieces sit in the
//                                  E-slice positions, slice index 494)
//     moveCornersG1  40320 x 10   (derived helper, G1 moves)
//   pruning tables (Int8Array, BFS distance from solved, -1 = unreachable):
//     pruneTwistSlice   2187  x 495  (phase 1, 18 moves)
//     pruneFlipSlice    2048  x 495  (phase 1, 18 moves)
//     pruneCornersSlice 40320 x 24   (phase 2, 10 G1 moves)
//     pruneUDEdgesSlice 40320 x 24   (phase 2, 10 G1 moves)

import { BASIC, G1_MOVES } from './cubie.ts';
import {
  cornersOf,
  cornersToCp,
  flipOf,
  flipToEo,
  sliceOf,
  sliceSortedOf,
  sliceSortedToEp,
  twistOf,
  twistToCo,
  udEdgesOf,
  udEdgesToEp,
} from './coords.ts';

// Combination index of the E-slice positions 8,9,10,11 (the solved slice).
export const SLICE_SOLVED = 494;

export interface Tables {
  moveTwist: Uint16Array;
  moveFlip: Uint16Array;
  moveSliceSorted: Uint16Array;
  moveCorners: Uint16Array;
  moveUDEdges: Uint16Array;
  moveSlice: Uint16Array;
  moveSlicePerm: Uint16Array;
  moveCornersG1: Uint16Array;
  pruneTwistSlice: Int8Array;
  pruneFlipSlice: Int8Array;
  pruneCornersSlice: Int8Array;
  pruneUDEdgesSlice: Int8Array;
}

let cached: Tables | null = null;

export function initTables(): Tables {
  if (cached !== null) return cached;
  const t: Tables = {
    moveTwist: buildMoveTwist(),
    moveFlip: buildMoveFlip(),
    moveSliceSorted: buildMoveSliceSorted(),
    moveCorners: buildMoveCorners(),
    moveUDEdges: buildMoveUDEdges(),
    moveSlice: new Uint16Array(0),
    moveSlicePerm: new Uint16Array(0),
    moveCornersG1: new Uint16Array(0),
    pruneTwistSlice: new Int8Array(0),
    pruneFlipSlice: new Int8Array(0),
    pruneCornersSlice: new Int8Array(0),
    pruneUDEdgesSlice: new Int8Array(0),
  };
  t.moveSlice = deriveMoveSlice(t.moveSliceSorted);
  t.moveSlicePerm = deriveMoveSlicePerm(t.moveSliceSorted);
  t.moveCornersG1 = deriveMoveCornersG1(t.moveCorners);
  t.pruneTwistSlice = bfsPair(2187, 495, t.moveTwist, t.moveSlice, 18, SLICE_SOLVED);
  t.pruneFlipSlice = bfsPair(2048, 495, t.moveFlip, t.moveSlice, 18, SLICE_SOLVED);
  t.pruneCornersSlice = bfsPair(40320, 24, t.moveCornersG1, t.moveSlicePerm, 10, 0);
  t.pruneUDEdgesSlice = bfsPair(40320, 24, t.moveUDEdges, t.moveSlicePerm, 10, 0);
  cached = t;
  return t;
}

// ---- move tables ----

// Apply one basic quarter turn to a corner-orientation array in place,
// writing the result into `dst` (may alias nothing; both length 8).
function turnCo(src: Uint8Array, face: number, dst: Uint8Array): void {
  const b = BASIC[face];
  for (let to = 0; to < 8; to++) dst[to] = (src[b.cp[to]] + b.co[to]) % 3;
}

function turnEo(src: Uint8Array, face: number, dst: Uint8Array): void {
  const b = BASIC[face];
  for (let to = 0; to < 12; to++) dst[to] = (src[b.ep[to]] + b.eo[to]) % 2;
}

function turnEp(src: Uint8Array, face: number, dst: Uint8Array, n: number): void {
  const b = BASIC[face];
  for (let to = 0; to < n; to++) dst[to] = src[b.ep[to]];
}

function turnCp(src: Uint8Array, face: number, dst: Uint8Array): void {
  const b = BASIC[face];
  for (let to = 0; to < 8; to++) dst[to] = src[b.cp[to]];
}

// Apply move m (face*3+power) to an orientation/permutation array via the
// quarter-turn helper above, power+1 times.
function applyMoveToCo(co: Uint8Array, m: number, tmp: Uint8Array): void {
  const face = (m / 3) | 0;
  const times = (m % 3) + 1;
  for (let k = 0; k < times; k++) {
    turnCo(co, face, tmp);
    co.set(tmp);
  }
}

function buildMoveTwist(): Uint16Array {
  const table = new Uint16Array(2187 * 18);
  const co = new Uint8Array(8);
  const tmp = new Uint8Array(8);
  for (let v = 0; v < 2187; v++) {
    twistToCo(v, co);
    for (let m = 0; m < 18; m++) {
      const saved = co.slice();
      applyMoveToCo(co, m, tmp);
      table[v * 18 + m] = twistOf(co);
      co.set(saved);
    }
  }
  return table;
}

function buildMoveFlip(): Uint16Array {
  const table = new Uint16Array(2048 * 18);
  const eo = new Uint8Array(12);
  const tmp = new Uint8Array(12);
  for (let v = 0; v < 2048; v++) {
    flipToEo(v, eo);
    for (let m = 0; m < 18; m++) {
      const face = (m / 3) | 0;
      const times = (m % 3) + 1;
      const saved = eo.slice();
      for (let k = 0; k < times; k++) {
        turnEo(eo, face, tmp);
        eo.set(tmp);
      }
      table[v * 18 + m] = flipOf(eo);
      eo.set(saved);
    }
  }
  return table;
}

function buildMoveSliceSorted(): Uint16Array {
  const table = new Uint16Array(11880 * 18);
  const ep = new Uint8Array(12);
  const tmp = new Uint8Array(12);
  for (let v = 0; v < 11880; v++) {
    sliceSortedToEp(v, ep);
    for (let m = 0; m < 18; m++) {
      const face = (m / 3) | 0;
      const times = (m % 3) + 1;
      const saved = ep.slice();
      for (let k = 0; k < times; k++) {
        turnEp(ep, face, tmp, 12);
        ep.set(tmp);
      }
      table[v * 18 + m] = sliceSortedOf(ep);
      ep.set(saved);
    }
  }
  return table;
}

function buildMoveCorners(): Uint16Array {
  const table = new Uint16Array(40320 * 18);
  const cp = new Uint8Array(8);
  const tmp = new Uint8Array(8);
  for (let v = 0; v < 40320; v++) {
    cornersToCp(v, cp);
    for (let m = 0; m < 18; m++) {
      const face = (m / 3) | 0;
      const times = (m % 3) + 1;
      const saved = cp.slice();
      for (let k = 0; k < times; k++) {
        turnCp(cp, face, tmp);
        cp.set(tmp);
      }
      table[v * 18 + m] = cornersOf(cp);
      cp.set(saved);
    }
  }
  return table;
}

function buildMoveUDEdges(): Uint16Array {
  // G1 moves only: inside G1 the UD edges (positions 0..7) never leave the
  // UD positions, so the transition depends on ep[0..7] alone. The array is
  // still kept at full length 12: a single quarter turn of R/F/L/B briefly
  // moves an E-slice piece into a UD position, so a truncated 8-element
  // array would read out of bounds mid-move. The filler 8..11 in the
  // E-slice positions is canonical and cannot affect ep[0..7] after a
  // complete G1 move.
  const table = new Uint16Array(40320 * 10);
  const ep = new Uint8Array(12);
  const tmp = new Uint8Array(12);
  ep[8] = 8;
  ep[9] = 9;
  ep[10] = 10;
  ep[11] = 11;
  for (let v = 0; v < 40320; v++) {
    udEdgesToEp(v, ep);
    for (let gi = 0; gi < 10; gi++) {
      const m = G1_MOVES[gi];
      const face = (m / 3) | 0;
      const times = (m % 3) + 1;
      const saved = ep.slice();
      for (let k = 0; k < times; k++) {
        turnEp(ep, face, tmp, 12);
        ep.set(tmp);
      }
      table[v * 10 + gi] = udEdgesOf(ep);
      ep.set(saved);
    }
  }
  return table;
}

// ---- derived helper tables ----

// Slice transition depends only on the old slice (which positions hold the
// E-slice pieces), not on their order: read it off any slicePerm (here 0).
function deriveMoveSlice(moveSliceSorted: Uint16Array): Uint16Array {
  const table = new Uint16Array(495 * 18);
  for (let s = 0; s < 495; s++) {
    for (let m = 0; m < 18; m++) {
      table[s * 18 + m] = (moveSliceSorted[(s * 24) * 18 + m] / 24) | 0;
    }
  }
  return table;
}

// SlicePerm transition under a G1 move depends only on the old slicePerm
// when the pieces sit in the E-slice positions (slice 494) — the phase-2
// invariant. Read it off slice 494.
function deriveMoveSlicePerm(moveSliceSorted: Uint16Array): Uint16Array {
  const table = new Uint16Array(24 * 10);
  for (let p = 0; p < 24; p++) {
    for (let gi = 0; gi < 10; gi++) {
      const v = moveSliceSorted[(SLICE_SOLVED * 24 + p) * 18 + G1_MOVES[gi]];
      table[p * 10 + gi] = v % 24;
    }
  }
  return table;
}

function deriveMoveCornersG1(moveCorners: Uint16Array): Uint16Array {
  const table = new Uint16Array(40320 * 10);
  for (let v = 0; v < 40320; v++) {
    for (let gi = 0; gi < 10; gi++) {
      table[v * 10 + gi] = moveCorners[v * 18 + G1_MOVES[gi]];
    }
  }
  return table;
}

// ---- pruning tables ----

// BFS distances over paired coordinates (a,b) with flat index a*nB + b,
// from `start` (the solved pair), following the given move tables.
// -1 marks unreachable states. Phase-1 pairs start at (0, SLICE_SOLVED):
// the solved cube has twist 0 / flip 0 and slice 494 — starting at index 0
// would measure distance from (0, slice 0), which is NOT the goal and
// overestimates the true phase-1 distance (a 1-move R scramble read 8).
// Phase-2 pairs start at (0, 0): solved corners / UD edges with slicePerm 0.
function bfsPair(
  nA: number,
  nB: number,
  moveA: Uint16Array,
  moveB: Uint16Array,
  nMoves: number,
  start: number,
): Int8Array {
  const n = nA * nB;
  const dist = new Int8Array(n);
  dist.fill(-1);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  dist[start] = 0;
  queue[tail++] = start;
  while (head < tail) {
    const s = queue[head++];
    const d = dist[s];
    const a = (s / nB) | 0;
    const b = s - a * nB;
    const aRow = a * nMoves;
    const bRow = b * nMoves;
    const nd = d + 1;
    for (let m = 0; m < nMoves; m++) {
      const t = moveA[aRow + m] * nB + moveB[bRow + m];
      if (dist[t] < 0) {
        dist[t] = nd;
        queue[tail++] = t;
      }
    }
  }
  return dist;
}
