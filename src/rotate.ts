// Whole-cube rotation conjugation + inversion, written fresh for the
// post-opening session.
//
// The diagonal rotation C cycles the faces U -> F -> R -> U (and
// D -> B -> L -> D): a 120-degree turn about the URF-DBL diagonal axis,
// (x, y, z) -> (z, x, y) in cube coordinates. Conjugating a scramble S by
// C (C S C^-1) re-aims the solver's UD axis at the FB axis, and C^2 at the
// LR axis, so the three rotations plus the inverse of each give six
// different two-phase searches over the same cube.
//
// The rotation is applied to a cube state through its 54 facelets, in two
// steps. (1) Rotate the string: the sticker at old position j moves to
// R(j), so the rotated string has new[i] = old[FACELET_PERM[i]]. (2)
// Re-label every colour by the face map rho: the sticker now sitting on
// face f is the one that came from face rho^-1(f), and in the conjugated
// state that colour is read as f. Step 1 alone is just the physically
// rotated cube (permutation R . P); the re-labelling supplies the missing
// R^-1 on the right, giving the conjugated permutation R . P . R^-1.
// After re-labelling the centres are home again, so the ordinary
// fromFacelets parser applies.

import {
  CubieCube,
  inverseMove,
} from './cubie.ts';

// Old facelet index landing at each new position after one C rotation.
const FACELET_PERM = [
  17, 16, 15, 14, 13, 12, 11, 10, 9, 20, 23, 26, 19, 22, 25, 18, 21, 24, 2, 5, 8,
  1, 4, 7, 0, 3, 6, 36, 37, 38, 39, 40, 41, 42, 43, 44, 51, 48, 45, 52, 49, 46, 53,
  50, 47, 29, 32, 35, 28, 31, 34, 27, 30, 33,
];

// New face index for a move on the old face index (U,R,F,D,L,B).
export const FACE_MAP = [2, 0, 1, 5, 3, 4];

// Colour re-labelling for one rotation: the letter of the face the sticker
// came from is read as the face it now sits on. Indexed by FACES order.
const COLOR_MAP = ['F', 'U', 'R', 'B', 'D', 'L'];

// The facelet string of `s` after k rotations, colours re-labelled so the
// result names the conjugated state (see header). k is taken mod 3.
export function rotateFacelets(s: string, k: number): string {
  let a = s.split('');
  const n = ((k % 3) + 3) % 3;
  for (let i = 0; i < n; i++) a = FACELET_PERM.map((j) => a[j]);
  if (n === 0) return s;
  // Re-label colours by rho^n: the letter of face f becomes the letter of
  // face rho^n(f). Apply the one-step colour map n times.
  let letters = ['U', 'R', 'F', 'D', 'L', 'B'];
  for (let i = 0; i < n; i++) {
    letters = letters.map((ch) => COLOR_MAP['URFDLB'.indexOf(ch)]);
  }
  return a.map((ch) => letters['URFDLB'.indexOf(ch)]).join('');
}

// The cube state after rotating the whole cube k times by C, i.e. the
// state whose scramble is the conjugated scramble C^k S C^-k.
export function conjugateCube(cube: CubieCube, k: number): CubieCube {
  const n = ((k % 3) + 3) % 3;
  if (n === 0) return cube.clone();
  const rotated = CubieCube.fromFacelets(rotateFacelets(cube.toFacelets(), n));
  if (rotated === null) throw new Error('rotation produced no cube');
  return rotated;
}

// The inverse state: applying it after the cube (or before it) solves.
export function inverseCube(cube: CubieCube): CubieCube {
  const inv = new CubieCube();
  for (let i = 0; i < 8; i++) inv.cp[cube.cp[i]] = i;
  for (let j = 0; j < 8; j++) inv.co[j] = (3 - cube.co[inv.cp[j]]) % 3;
  for (let i = 0; i < 12; i++) inv.ep[cube.ep[i]] = i;
  for (let j = 0; j < 12; j++) inv.eo[j] = cube.eo[inv.ep[j]];
  return inv;
}

// One move conjugated by C^k: same power, face through FACE_MAP k times.
export function conjugateMove(m: number, k: number): number {
  let face = (m / 3) | 0;
  const n = ((k % 3) + 3) % 3;
  for (let i = 0; i < n; i++) face = FACE_MAP[face];
  return face * 3 + (m % 3);
}

export function conjugateMoves(moves: number[], k: number): number[] {
  return moves.map((m) => conjugateMove(m, k));
}

// Undo a conjugation on a move list: faces through the inverse map k times.
export function unrotateMoves(moves: number[], k: number): number[] {
  const invMap = [0, 0, 0, 0, 0, 0];
  for (let f = 0; f < 6; f++) invMap[FACE_MAP[f]] = f;
  const n = ((k % 3) + 3) % 3;
  return moves.map((m) => {
    let face = (m / 3) | 0;
    for (let i = 0; i < n; i++) face = invMap[face];
    return face * 3 + (m % 3);
  });
}

// Reverse a sequence and invert every move.
export function invertMoves(moves: number[]): number[] {
  return moves.map(inverseMove).reverse();
}

// Probe index -> (rotation power, inverted). Order is fixed:
// Normal_UD, Inv_UD, Normal_FB, Inv_FB, Normal_LR, Inv_LR.
export function probeTransform(probe: number): { rot: number; inv: boolean } {
  return { rot: (probe / 2) | 0, inv: probe % 2 === 1 };
}

export const PROBE_NAMES = ['Normal_UD', 'Inv_UD', 'Normal_FB', 'Inv_FB', 'Normal_LR', 'Inv_LR'];

// The cube a probe searches: rotate, then invert when the probe is an
// inverse probe.
export function probeCube(cube: CubieCube, probe: number): CubieCube {
  const { rot, inv } = probeTransform(probe);
  const c = rot === 0 ? cube.clone() : conjugateCube(cube, rot);
  return inv ? inverseCube(c) : c;
}

// Map a solution of the probe cube back to a solution of the original cube:
// an inverse probe's solution is inverted first (it solves the inverse
// state), then the rotation is undone.
export function decodeProbeMoves(moves: number[], probe: number): number[] {
  const { rot, inv } = probeTransform(probe);
  const m = inv ? invertMoves(moves) : moves;
  return rot === 0 ? m : unrotateMoves(m, rot);
}

// Merge adjacent same-face moves (powers add mod 4; 0 drops both).
// Used after joining phase 1 + phase 2 and after un-rotating, as a safety
// net: the searches already forbid same-face neighbours, but a merged pair
// is shorter and still solves.
export function combineMoves(moves: number[]): number[] {
  const out: number[] = [];
  for (const m of moves) {
    const top = out.length - 1;
    if (top >= 0 && ((out[top] / 3) | 0) === ((m / 3) | 0)) {
      const sum = ((out[top] % 3) + 1 + ((m % 3) + 1)) % 4;
      out.pop();
      if (sum !== 0) out.push(((m / 3) | 0) * 3 + (sum - 1));
    } else {
      out.push(m);
    }
  }
  return out;
}

// Short name for a probe, for logs.
export function probeName(probe: number): string {
  return PROBE_NAMES[probe] ?? `probe${probe}`;
}
