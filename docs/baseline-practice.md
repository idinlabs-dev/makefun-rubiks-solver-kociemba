# Baseline — practice set

House baseline `baselines/two-phase/main.ts` (two-phase 1.0.0, first solution
≤ 22 moves), run 29 Nov 2026 on `practice/input`, scored with the kit
checker `program/scorer/checker/check.mjs` (`points()`; par = L − 2).
Run time ~2 s.

| id | L | par | moves | points |
|----|---|-----|-------|--------|
| i001 | 16 | 14 | 21 | 555.6 |
| i002 | 17 | 15 | 22 | 571.9 |
| i003 | 16 | 14 | 22 | 524.0 |
| i004 | 16 | 14 | 22 | 524.0 |
| i005 | 18 | 16 | 22 | 623.1 |
| i006 | 16 | 14 | 22 | 524.0 |
| i007 | 16 | 14 | 22 | 524.0 |
| i008 | 17 | 15 | 22 | 571.9 |
| i009 | 18 | 16 | 22 | 623.1 |
| i010 | 17 | 15 | 21 | 608.2 |

**Baseline total: 5,649.7 points → score 564,967** (mean 565.0/instance).

## Comparison with this solver (same practice set, same checker)

| | moves (mean) | points total | score |
|---|---|---|---|
| Baseline two-phase 1.0.0 | 21.8 | 5,649.7 | 564,967 |
| This solver (6-probe, NODE_BUDGET 2,000,000) | 18.6 | 7,106.9 | **710,690** |

Per-instance: i001 16 (812.5), i002 20 (650.0), i003 18 (684.0),
i004 20 (592.0), i005 17 (908.7), i006 19 (634.3), i007 20 (592.0),
i008 19 (698.6), i009 20 (712.0), i010 17 (822.8).

**Margin over baseline: +145,723 points (+25.8%).** Every instance is
shorter than the baseline's 21–22 moves. The solver clears the reward gate
(score > house baseline) with room to spare.
