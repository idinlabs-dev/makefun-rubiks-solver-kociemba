// Pure coordinate encoders/decoders for the two-phase solver.
// All functions are total on their stated ranges and allocate nothing except
// the `out` arrays the caller passes in.
//
//   twist      [0,2186]   base-3 number of co[0..6] (co[7] is forced by the
//                         twist sum being 0 mod 3)
//   flip       [0,2047]   base-2 number of eo[0..10] (eo[11] forced by parity)
//   slice      [0,494]    combinadic index of the 4 positions holding the
//                         E-slice edges (pieces FR,FL,BL,BR = 8..11)
//   slicePerm  [0,23]     Lehmer rank of those 4 pieces, in position order
//   sliceSorted [0,11879] slice*24 + slicePerm
//   corners    [0,40319]  Lehmer rank of cp
//   udEdges    [0,40319]  Lehmer rank of ep[0..7] (valid inside G1, where the
//                         UD edges never leave the UD positions)

// Coordinate ranges (exclusive upper bounds), for solver bounds checks.
export const TWIST_COUNT = 2187;
export const FLIP_COUNT = 2048;
export const SLICE_COUNT = 495;
export const SLICE_PERM_COUNT = 24;
export const SLICE_SORTED_COUNT = 11880;
export const CORNERS_COUNT = 40320;
export const UD_EDGES_COUNT = 40320;

// Binomial coefficients C[n][k] for 0 <= n <= 12.
const BINOM: number[][] = [];
for (let n = 0; n <= 12; n++) {
  BINOM.push(new Array<number>(13).fill(0));
  BINOM[n][0] = 1;
  for (let k = 1; k <= n; k++) BINOM[n][k] = BINOM[n - 1][k - 1] + BINOM[n - 1][k];
}

// Factorials 0!..8!.
const FACT = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];

// ---- twist (corner orientation) ----

export function twistOf(co: Uint8Array): number {
  let v = 0;
  for (let i = 0; i < 7; i++) v = v * 3 + co[i];
  return v;
}

export function twistToCo(v: number, out: Uint8Array): void {
  let sum = 0;
  for (let i = 6; i >= 0; i--) {
    out[i] = v % 3;
    sum += out[i];
    v = (v / 3) | 0;
  }
  out[7] = (3 - (sum % 3)) % 3;
}

// ---- flip (edge orientation) ----

export function flipOf(eo: Uint8Array): number {
  let v = 0;
  for (let i = 0; i < 11; i++) v = v * 2 + eo[i];
  return v;
}

export function flipToEo(v: number, out: Uint8Array): void {
  let sum = 0;
  for (let i = 10; i >= 0; i--) {
    out[i] = v % 2;
    sum += out[i];
    v = (v / 2) | 0;
  }
  out[11] = sum % 2;
}

// ---- Lehmer rank / unrank (permutations) ----

function lehmerRank(a: ArrayLike<number>, n: number): number {
  let rank = 0;
  for (let i = 0; i < n; i++) {
    let smaller = 0;
    for (let j = i + 1; j < n; j++) if (a[j] < a[i]) smaller++;
    rank += smaller * FACT[n - 1 - i];
  }
  return rank;
}

function lehmerUnrank(rank: number, n: number, out: Uint8Array): void {
  const avail: number[] = [];
  for (let i = 0; i < n; i++) avail.push(i);
  for (let i = 0; i < n; i++) {
    const f = FACT[n - 1 - i];
    const idx = (rank / f) | 0;
    rank -= idx * f;
    out[i] = avail[idx];
    avail.splice(idx, 1);
  }
}

// ---- corners / UD edges ----

export function cornersOf(cp: Uint8Array): number {
  return lehmerRank(cp, 8);
}

export function cornersToCp(v: number, out: Uint8Array): void {
  lehmerUnrank(v, 8, out);
}

export function udEdgesOf(ep: Uint8Array): number {
  return lehmerRank(ep, 8);
}

export function udEdgesToEp(v: number, out: Uint8Array): void {
  lehmerUnrank(v, 8, out);
}

// ---- E-slice: combination + permutation ----

// Combinadic index of the sorted positions p0<p1<p2<p3 of the E-slice edges.
function sliceIndexOfPositions(p: number[]): number {
  return BINOM[p[0]][1] + BINOM[p[1]][2] + BINOM[p[2]][3] + BINOM[p[3]][4];
}

// Positions (ascending) of the E-slice pieces, from a full ep array.
function slicePositions(ep: Uint8Array, p: number[]): void {
  let k = 0;
  for (let i = 0; i < 12; i++) {
    if (ep[i] >= 8) p[k++] = i;
  }
}

export function sliceOf(ep: Uint8Array): number {
  const p = [0, 0, 0, 0];
  slicePositions(ep, p);
  return sliceIndexOfPositions(p);
}

// Lehmer rank of the 4 E-slice pieces (values 8..11, mapped to 0..3),
// read in ascending position order.
export function slicePermOf(ep: Uint8Array): number {
  const seq = [0, 0, 0, 0];
  let k = 0;
  for (let i = 0; i < 12; i++) {
    if (ep[i] >= 8) seq[k++] = ep[i] - 8;
  }
  return lehmerRank(seq, 4);
}

export function sliceSortedOf(ep: Uint8Array): number {
  return sliceOf(ep) * 24 + slicePermOf(ep);
}

// Inverse of sliceOf: positions of the E-slice edges for combination index s.
export function sliceToPositions(s: number, p: number[]): void {
  let rest = s;
  for (let k = 4; k >= 1; k--) {
    let pos = k - 1;
    while (BINOM[pos + 1][k] <= rest) pos++;
    p[k - 1] = pos;
    rest -= BINOM[pos][k];
  }
}

// Inverse of sliceSortedOf: rebuild a full ep array. The 4 E-slice pieces go
// to their decoded positions in decoded order; the 8 UD pieces fill the
// remaining positions in ascending order (canonical representative — the
// sliceSorted coordinate does not record UD order).
export function sliceSortedToEp(v: number, out: Uint8Array): void {
  const slice = (v / 24) | 0;
  const perm = v % 24;
  const p = [0, 0, 0, 0];
  sliceToPositions(slice, p);
  const seq = new Uint8Array(4);
  lehmerUnrank(perm, 4, seq);
  const isSlicePos = new Uint8Array(12);
  for (let k = 0; k < 4; k++) {
    out[p[k]] = seq[k] + 8;
    isSlicePos[p[k]] = 1;
  }
  let ud = 0;
  for (let i = 0; i < 12; i++) {
    if (!isSlicePos[i]) out[i] = ud++;
  }
}
