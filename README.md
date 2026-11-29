# Rubik's Cube Solver — 6-Probe Kociemba Two-Phase (Account 1, @idin-keren)

[![make.fun](https://make.fun/badge/rubiks-cube-solver-01-run-20261129.svg)](https://make.fun/competitions/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![Rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/idinlabs-dev/makefun-rubiks-solver-kociemba/rank.svg)](https://make.fun/competitions/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)
[![Reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261129/idinlabs-dev/makefun-rubiks-solver-kociemba/reward.svg)](https://make.fun/competitions/rubiks-cube-solver-01-run-20261129?utm_source=github&utm_medium=readme&utm_campaign=rubiks-cube-solver-01-run-20261129)

[![make.fun — rubiks-cube-solver-01-run-20261129](https://img.shields.io/badge/make.fun-rubiks--cube--solver--01--run--20261129-00F0FF)](https://make.fun/competitions/rubiks-cube-solver-01-run-20261129)
[![Prize — $175](https://img.shields.io/badge/prize-%24175-10B981)](https://make.fun/competitions/rubiks-cube-solver-01-run-20261129)
[![Deadline — 2 Dec 2026](https://img.shields.io/badge/deadline-2_Dec_2026_19%3A00_WIB-FF6B35)](https://make.fun/competitions/rubiks-cube-solver-01-run-20261129)

A deterministic two-phase solver for `rubiks-cube-solver-01-run-20261129`
($175, 50 paid places). Practice set: **10/10 solved, score 710,690**
(mean 710.7/instance; house baseline two-phase 1.0.0 scores 564,967).

## Algorithm (5 lines)

1. Phase 1 (IDA*): drive the cube into G1 = ⟨U,D,L2,R2,F2,B2⟩ with
   `h1 = max(pruneTwistSlice, pruneFlipSlice)`, deepening d1 = 0..12.
2. Phase 2 (IDA*): solve inside G1 with
   `h2 = max(pruneCornersSlice, pruneUDEdgesSlice)`, bound
   `min(10, globalBest − d1 − 1)`; every Phase-1 hit is re-solved, and only
   totals strictly better than the global best are kept.
3. Six probes, round-robin: the cube as-is, its inverse, and both under the
   diagonal 120° rotation C (U→F→R) — Normal_UD, Inv_UD, Normal_FB, Inv_FB,
   Normal_LR, Inv_LR — sharing one fixed node budget per cube.
4. Every candidate is replay-verified on the original cube (unrotated)
   before it may become the global best; same-face neighbours are merged.
5. All move + pruning tables are generated at runtime (never shipped).

## Run locally

```sh
mkdir -p out && MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

Reads `<input>/<id>/cube.txt`, writes `<output>/<id>/solution.txt`
(moves separated by single spaces + trailing newline). Requires Node 22+
(type-stripping, erasable-syntax TypeScript only — no build step).

## Determinism

No clock, no randomness, no network anywhere in `main.ts` / `src/`.
The only budget is a fixed node count per cube (`NODE_BUDGET = 2,000,000`,
compile-time constant); two runs over the same input produce byte-identical
output. A cube that cannot be parsed or solved still gets a file, so one bad
instance never fails a run.

## Verification (29 Nov 2026, this VM)

- Practice set via `main.ts`: 10/10 valid, all solved, total run ~12 s.
- Determinism: two runs to two output dirs, `diff -r` empty.
- Kit `grade-local --driver process`: `passed=1`, score **710690**,
  `result_sha256 ce7ce3f207e548e3966b95126496c04352dd6562bc3003ac456d437c8db11a83`,
  L1 regrade reproduced byte for byte.
- Baseline `baselines/two-phase/main.ts` on the same practice set: 564,967
  (21–22 moves each) — see `docs/baseline-practice.md`. This solver beats
  it by 145,723 points (+25.8%).
- Static grep for `Date.now|performance.now|hrtime|Math.random|setTimeout|
  setInterval|fetch|child_process` over `main.ts` + `src/`: empty.
