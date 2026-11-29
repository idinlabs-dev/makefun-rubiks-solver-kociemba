// Cubie model of the 3x3x3, written fresh for the post-opening session.
// Facelet order is Kociemba's: U,R,F,D,L,B, nine facelets each, row by row
// as the face is seen from outside (U up for R,F,L,B; F at the bottom of U's
// picture and at the top of D's). Centres never move.
// Move numbering: m = face*3 + power, faces U,R,F,D,L,B, power 0 = quarter
// turn clockwise, 1 = half turn, 2 = counter-clockwise quarter turn.

export const FACES = 'URFDLB';

const facelet = (face: string, n: number): number =>
  9 * FACES.indexOf(face) + (n - 1);

// Facelet indices of each corner / edge *position*, listed in the same order
// as the pieces in CORNER_COLOR / EDGE_COLOR.
export const CORNER_FACELET: number[][] = [
  [facelet('U', 9), facelet('R', 1), facelet('F', 3)], // URF
  [facelet('U', 7), facelet('F', 1), facelet('L', 3)], // UFL
  [facelet('U', 1), facelet('L', 1), facelet('B', 3)], // ULB
  [facelet('U', 3), facelet('B', 1), facelet('R', 3)], // UBR
  [facelet('D', 3), facelet('F', 9), facelet('R', 7)], // DFR
  [facelet('D', 1), facelet('L', 9), facelet('F', 7)], // DLF
  [facelet('D', 7), facelet('B', 9), facelet('L', 7)], // DBL
  [facelet('D', 9), facelet('R', 9), facelet('B', 7)], // DRB
];

export const EDGE_FACELET: number[][] = [
  [facelet('U', 6), facelet('R', 2)], // UR
  [facelet('U', 8), facelet('F', 2)], // UF
  [facelet('U', 4), facelet('L', 2)], // UL
  [facelet('U', 2), facelet('B', 2)], // UB
  [facelet('D', 6), facelet('R', 8)], // DR
  [facelet('D', 2), facelet('F', 8)], // DF
  [facelet('D', 4), facelet('L', 8)], // DL
  [facelet('D', 8), facelet('B', 8)], // DB
  [facelet('F', 6), facelet('R', 4)], // FR
  [facelet('F', 4), facelet('L', 6)], // FL
  [facelet('B', 6), facelet('L', 4)], // BL
  [facelet('B', 4), facelet('R', 6)], // BR
];

// Colour letters of each corner / edge *piece*, in the same order as the
// facelet tables above. The first letter is the piece's U/D colour.
export const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
export const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

// The six clockwise quarter turns, as cubie permutations plus orientation
// deltas. For a turn t: the piece now at position `to` came from position
// t.cp[to], and its orientation gained t.co[to] (corners, mod 3) or
// t.eo[to] (edges, mod 2).
export interface BasicTurn {
  cp: number[];
  co: number[];
  ep: number[];
  eo: number[];
}

export const BASIC: BasicTurn[] = [
  // U
  {
    cp: [3, 0, 1, 2, 4, 5, 6, 7],
    co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11],
    eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  },
  // R
  {
    cp: [4, 1, 2, 0, 7, 5, 6, 3],
    co: [2, 0, 0, 1, 1, 0, 0, 2],
    ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0],
    eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  },
  // F
  {
    cp: [1, 5, 2, 3, 0, 4, 6, 7],
    co: [1, 2, 0, 0, 2, 1, 0, 0],
    ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11],
    eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0],
  },
  // D
  {
    cp: [0, 1, 2, 3, 5, 6, 7, 4],
    co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11],
    eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  },
  // L
  {
    cp: [0, 2, 6, 3, 4, 1, 5, 7],
    co: [0, 1, 2, 0, 0, 2, 1, 0],
    ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11],
    eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  },
  // B
  {
    cp: [0, 1, 3, 7, 4, 5, 2, 6],
    co: [0, 0, 1, 2, 0, 0, 2, 1],
    ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7],
    eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1],
  },
];

// The turn definitions are constants of the cube: freeze them so no later
// code can mutate a move by accident.
for (const t of BASIC) {
  Object.freeze(t.cp);
  Object.freeze(t.co);
  Object.freeze(t.ep);
  Object.freeze(t.eo);
  Object.freeze(t);
}
Object.freeze(BASIC);

// The ten moves of the phase-2 subgroup G1 = <U,D,L2,R2,F2,B2>, in the order
// U,U2,U',D,D2,D',R2,L2,F2,B2.
export const G1_MOVES = [0, 1, 2, 9, 10, 11, 4, 13, 7, 16];

// The move that undoes m: a half turn is its own inverse, quarter and
// counter-quarter swap.
export function inverseMove(m: number): number {
  const p = m % 3;
  return m - p + (p === 1 ? 1 : p === 0 ? 2 : 0);
}

// The name of move number m: U, U2, U', R, ...
export function moveName(m: number): string {
  return FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];
}

// A move string (tokens separated by white space) as move numbers, or null
// when a token is not a move.
export function parseMoves(text: string): number[] | null {
  const out: number[] = [];
  for (const tok of text.split(/\s+/)) {
    if (tok === '') continue;
    const match = /^([URFDLB])([2']?)$/.exec(tok);
    if (match === null) return null;
    out.push(FACES.indexOf(match[1]) * 3 + (match[2] === '' ? 0 : match[2] === '2' ? 1 : 2));
  }
  return out;
}

// A cube in cubie form: cp/co (8 corners), ep/eo (12 edges).
// cp[i] = piece at corner position i, co[i] its twist (0..2);
// ep[i] = piece at edge position i, eo[i] its flip (0..1).
export class CubieCube {
  cp: Uint8Array;
  co: Uint8Array;
  ep: Uint8Array;
  eo: Uint8Array;

  constructor() {
    this.cp = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]);
    this.co = new Uint8Array(8);
    this.ep = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    this.eo = new Uint8Array(12);
  }

  clone(): CubieCube {
    const c = new CubieCube();
    c.cp.set(this.cp);
    c.co.set(this.co);
    c.ep.set(this.ep);
    c.eo.set(this.eo);
    return c;
  }

  // Applies one clockwise quarter turn of the given face (0..5).
  private quarterTurn(face: number): void {
    const t = BASIC[face];
    const ncp = new Uint8Array(8);
    const nco = new Uint8Array(8);
    const nep = new Uint8Array(12);
    const neo = new Uint8Array(12);
    for (let to = 0; to < 8; to++) {
      const from = t.cp[to];
      ncp[to] = this.cp[from];
      nco[to] = (this.co[from] + t.co[to]) % 3;
    }
    for (let to = 0; to < 12; to++) {
      const from = t.ep[to];
      nep[to] = this.ep[from];
      neo[to] = (this.eo[from] + t.eo[to]) % 2;
    }
    this.cp = ncp;
    this.co = nco;
    this.ep = nep;
    this.eo = neo;
  }

  // Applies move number m (face*3 + power).
  applyMove(m: number): CubieCube {
    const face = (m / 3) | 0;
    const times = (m % 3) + 1;
    for (let k = 0; k < times; k++) this.quarterTurn(face);
    return this;
  }

  // Applies a list of move numbers, in order.
  apply(moves: number[]): CubieCube {
    for (const m of moves) this.applyMove(m);
    return this;
  }

  isSolved(): boolean {
    for (let i = 0; i < 8; i++) if (this.cp[i] !== i || this.co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (this.ep[i] !== i || this.eo[i] !== 0) return false;
    return true;
  }

  // The 54-letter facelet string of this cube.
  toFacelets(): string {
    const out = new Array<string>(54);
    for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
    for (let i = 0; i < 8; i++) {
      for (let n = 0; n < 3; n++) {
        out[CORNER_FACELET[i][(n + this.co[i]) % 3]] = CORNER_COLOR[this.cp[i]][n];
      }
    }
    for (let i = 0; i < 12; i++) {
      for (let n = 0; n < 2; n++) {
        out[EDGE_FACELET[i][(n + this.eo[i]) % 2]] = EDGE_COLOR[this.ep[i]][n];
      }
    }
    return out.join('');
  }

  // The cube a facelet string names, or null when it names no reachable cube.
  static fromFacelets(s: string): CubieCube | null {
    if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
    for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
    const c = new CubieCube();
    const seenC = new Set<number>();
    for (let i = 0; i < 8; i++) {
      // Orientation: index of the facelet carrying a U/D colour.
      let ori = 0;
      while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
      if (ori === 3) return null;
      const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
      const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
      const j = CORNER_COLOR.findIndex(
        (cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2,
      );
      if (j < 0 || seenC.has(j)) return null;
      seenC.add(j);
      c.cp[i] = j;
      c.co[i] = ori;
    }
    const seenE = new Set<number>();
    for (let i = 0; i < 12; i++) {
      const a = s[EDGE_FACELET[i][0]];
      const b = s[EDGE_FACELET[i][1]];
      let j = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b);
      let o = 0;
      if (j < 0) {
        j = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a);
        o = 1;
      }
      if (j < 0 || seenE.has(j)) return null;
      seenE.add(j);
      c.ep[i] = j;
      c.eo[i] = o;
    }
    if (c.toFacelets() !== s) return null;
    return c;
  }
}
