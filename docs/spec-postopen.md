# Build Spec — Rubik's Cube Solver, ACCOUNT 1 (@idin-keren) — POST-OPENING RE-AUTHOR

> ✅ POST-OPENING RE-AUTHOR (29 Nov 2026 ~19:05 WIB, sesi koordinator dimulai ≥19:00 WIB).
> Kompetisi `rubiks-cube-solver-01-run-20261129` opensAt 2026-11-29T12:00:00Z = 19:00 WIB, status open.
> Spec ini ditulis SEGAR di sesi pasca-buka ini, berdasarkan spec pra-buka
> (`docs/spec.md`, hanya referensi desain) + pendekatan Aragon. Sesi penulis spec
> pra-buka TIDAK BOLEH masuk bundle submission. Implementasi HARUS ditulis segar
> di sesi pasca-buka dari spec ini + Aragon + kit.

- Mission: `rubiks-cube-solver-01-run-20261129` — "Build the best Rubik's Cube solver", $175, 50 paid places.
- Deadline: **2 Des 2026 19:00 WIB**. Competition page: https://make.fun/competitions/rubiks-cube-solver-01-run-20261129
- Account 1: make.fun **@idin-keren**, wallet `AEQQUoxgq8fQxLpuyhLa3SfhL47pQDoWDaB3R6xwMGU`. GitHub `idinlabs-dev`, git identity Idin Iskandar <idinkeren01@gmail.com>. Repo baru: `makefun-rubiks-solver-kociemba`.
- Kit dir: `~/workspace/makefun-kit/rubiks-cube-solver-01-run-20261129-kit/rubiks-cube-solver-01-run-20261129-kit/` (kit.tar.gz + hasil ekstrak; kit.json sha256 72619c6d…).
- Work dir / repo root: `~/workspace/makefun-rubiks-1/`
- Approach (FIXED — Gemini Argon, JANGAN diubah, JANGAN konsultasi ulang): **Approach 1 — 6-Probe Symmetry-Rotated Kociemba Two-Phase Solver (min2phase Portfolio IDA*)**. Full blueprint: `~/workspace/makefun-kit/aragon-rubiks-solver-20261129.md`, PENDEKATAN 1 + tabel pemisahan arsitektur.
- MUST differ COMPLETELY from account 2 (Bitboard Zobrist MITM + NISS Domino Beam) — zero shared algorithm, state model, or UI.

## 1. Program/v1 contract (from kit — starter wins)

- Harness `program/v1`, runtimes node22, limits 1 CPU / 512 MB / 64 pids / 60 s wall untuk 10 instance. Lewat wall = nol semua kolom.
- Entry point **`main.ts` di root repo**. Jalan sebagai `node /bot/main.ts` di Node 22 (type-stripping native, erasable syntax ONLY — tanpa enum/namespace/parameter properties/import =). Hanya Node built-in + source yang di-commit, tanpa install.
- Baca `MAKEFUN_INPUT_DIR` (default `/input`), iterasi id terurut (`readdirSync(I).sort()`), baca tiap `<id>/cube.txt` (54-huruf facelet Kociemba order U,R,F,D,L,B + `\n`), tulis `<out>/<id>/solution.txt` (output dir dari `MAKEFUN_OUTPUT_DIR`, default `/output`; `mkdirSync(join(O,id),{recursive:true})` dulu).
- Output: move string HTM (`U U2 U' R ... B'`), token dipisah spasi tunggal + satu trailing `\n`, maks 1024 bytes. TIDAK ADA vendor/ atau buildDossier di kit Rubik's — JANGAN tambahkan. Scorer HANYA baca solution.txt.
- Scoring per instance: tidak solved → 0. Solved → `200 + 800 × min(1, par/moves)²`, par = L−2. Total = 1000 × mean(points), max 1.000.000. Gate `passed=1` hanya bila SEMUA 10 instance terjawab format benar. Reward gate: skor harus > house baseline two-phase 1.0.0.
- Scramble L ∈ {16,17,18} → par ∈ {14,15,16}. Practice set: 5× par 14, 3× par 15, 2× par 16, mean par 14.7. House baseline (first solution ≤22 moves): skor practice ~564.967. Target kami: rata-rata 16–18 langkah → ~707–800 rb; ideal ≤ par (1000/instance).
- Per-cube fallback: JANGAN PERNAH biarkan satu cube buruk menggagalkan run — selalu tulis `solution.txt` untuk semua 10 id (fallback = best solution sejauh ini, atau greedy completion). Program jatuh selesai tanpa `process.exit()`.

## 2. Algorithm — 6-Probe Kociemba Two-Phase (Aragon Approach 1)

- Phase 1: G0 → G1 = ⟨U,D,L2,R2,F2,B2⟩ (edge orient 0, corner orient 0, 4 E-slice edge di E-slice). Phase 2: selesaikan di dalam G1.
- Trik portfolio: (1) Continuous Phase-1 Deepening — jangan berhenti di solusi Phase-1 pertama; perdalam, re-solve Phase 2 tiap hit, simpan hanya yang < globalBest−1. (2) 6-Probe Multi-Axis Rotation — konjugasi input dengan rotasi diagonal 120° C = U R F (S, C·S·C⁻¹, C²·S·C⁻² + inverse-nya), interleaved round-robin. (3) Commutator Boundary Cancellation — gabung langkah berurutan face sama/berlawanan di batas Phase 1/2 dan saat un-rotate.
- State: 4× Uint8Array — cp[8], co[8], ep[12], eo[12]. Move numbering 18 move, m = face*3 + power (0 quarter, 1 half, 2 counter), faces U,R,F,D,L,B (sama seperti cube.mjs).
- Koordinat: twist [0,2186] base-3 co[0..6]; flip [0,2047] base-2 eo[0..10]; sliceSorted [0,11879] kombinadik C(12,4)=495 × 24; corners [0,40319] Lehmer cp; udEdges [0,40319] Lehmer ep[0..7] (valid di G1); slicePerm [0,23].
- Tables (generate at runtime, NEVER shipped — repo cap 1 MiB): move tables Uint16Array flat (twist 2187×18, flip 2048×18, sliceSorted 11880×18, corners 40320×18, udEdges 40320×10); pruning tables Int8Array BFS dari 0 (pruneTwistSlice 2187×495, pruneFlipSlice 2048×495, pruneCornersSlice 40320×24, pruneUDEdgesSlice 40320×24). Total ~7 MB RAM.
- Solver driver: move ordering per axis; larang langkah berurutan di face sama; canonical ordering face berlawanan. Handoff Phase 1→2: saat h1==0, langkah terakhir Phase 1 bukan half-turn R/L/F/B; hitung corners+udEdges sepanjang path; Phase-2 IDA* bound min(10, globalBest−d1−1). Round-robin 6 probe, d1 = 0..12. Early exit: berhenti saat solusi ≤ par tercapai (tidak ada perbaikan skor lagi) atau node budget habis.
- MANDATORY: replay setiap kandidat move sequence (tanpa rotasi) ke model cube sebelum diterima sebagai globalBest (mitigasi error konjugasi probe 2–6).

## 3. Determinism — HARD RULE

- NO wall-clock budget EVER di solver path. `Date.now()`, `performance.now()`, `process.hrtime`, `setTimeout`/`setInterval` sebagai cutoff, `Math.random()` / randomness tanpa seed = FORBIDDEN di main.ts / src.
- Budget by WORK: fixed node-count budget (konstanta compile-time, sama tiap run), per-cube, dibagi 6 probe round-robin deterministik (urutan probe tetap, tie-break first-best-wins). Kalibrasi agar total run 10 cube ≤ ~45 dtk di VM ini (margin ≥15 dtk di bawah wall 60 dtk). Jika terlalu lambat, KURANGI node budget — jangan pernah tambah jam.
- Jawaban tidak boleh tergantung env (kecuali 2 var direktori), urutan iterasi file (selalu `.sort()`), atau apa pun di /tmp.
- JANGAN copy `twophase.mjs` / `cube.mjs` baseline verbatim. Tulis solver dari blueprint Aragon dengan kata-kata/kode sendiri. Model cubie maths (facelet↔cubie, BASIC turns) adalah definisi subject kompetisi — boleh di-re-implementasi sendiri.

## 4. Repo layout (root = ~/workspace/makefun-rubiks-1/)

| File | Isi |
|---|---|
| `main.ts` | Entry point (env dirs, sorted loop, parse → solve → tulis solution.txt, table-init-once, per-cube fallback). Erasable-syntax TS only. |
| `src/cubie.ts` | Facelet→cubie parse, state 4 Uint8Array, apply/isSolved/toFacelets, 6 BASIC turns, moveName. |
| `src/coords.ts` | Encoder/decoder twist, flip, sliceSorted, corners, udEdges, slicePerm. |
| `src/tables.ts` | Runtime generation move + pruning tables, initTables() sekali. |
| `src/rotate.ts` | Konjugasi rotasi diagonal C = U R F, powers, inverse probe, unrotate. |
| `src/solver.ts` | Two-phase IDA*, continuous deepening, 6-probe round-robin, boundary cancellation, replay-verification, solve(cube, budget) → move numbers. |
| `LICENSE` | MIT (byte-identik starter LICENSE bila memungkinkan). |
| `README.md` | Singkat: apa ini, cara jalan lokal, algoritma 5 baris, catatan determinism. + 3 badge live kompetisi-spesifik (koordinator yang lengkapi sebelum submit bila belum ada). |
| `.makefun/owner.json` | wallet AEQQUoxgq8fQxLpuyhLa3SfhL47pQDoWDaB3R6xwMGU. |

- Total repo ~45 KB, cap 1.048.576 bytes. TIDAK ADA: tabel shipped, .bin/.json data, gambar, demo/ di repo, node_modules, package.json, dossier, vendor/.
- Demo UI ("Cyber-Telemetry 3D Studio": bg #0B0F17, cyan #00F0FF + emerald #10B981, kubus 3D interaktif, Top Telemetry Bar, Left Panel 6-Probe Search Matrix, Bottom Scrubber Bar) hidup di `demo/` DI LUAR repo (tidak di-submit, tidak di-grade) — nice-to-have setelah solver terverifikasi; JANGAN pakai Three.js vendored (raw WebGL / canvas 2D saja, zero dependency). main.ts TIDAK BOLEH import/referensi demo/.

## 5. Verification (wajib lolos semua sebelum lapor selesai)

1. Jalankan main.ts di practice set → semua 10 solusi valid (replay via kit checker `program/scorer/checker/check.mjs` points() + `cube.mjs` isSolved), di bawah/di sekitar par; catat per-instance moves + points + total skor.
2. Determinism: jalankan 2× ke 2 output dir berbeda, `diff -r` harus kosong. Lalu `grade-local` dari kit CLI (menjalankan entry 2× sendiri).
3. Total waktu run 10 cube ≤ ~45 dtk (target), wajib < 60 dtk.
4. Ukuran repo ≤ 1.048.576 bytes (file bytes + path bytes).
5. Baseline comparison: jalankan `baselines/two-phase/main.ts` di practice/input, skor dengan checker, tulis `docs/baseline-practice.md`. Skor kami harus kalahkan baseline dengan margin jelas (target mean ≥ ~750 pts/instance).
6. Static grep: `grep -rn "Date.now\|performance.now\|hrtime\|Math.random\|setTimeout\|setInterval\|fetch\|child_process" main.ts src/` → KOSONG di solver code.
7. Erasable-syntax audit: tanpa enum/namespace/parameter properties/import = (atau tulis solver sebagai .mjs polos bila ragu).
8. Demo (bila dibuat): animasikan tiap solusi practice → kubus solved; screenshot bukti di demo/shots/.

## 6. Practice set (par = L−2)

| id | L | par | cube.txt |
|----|---|-----|----------|
| i001 | 16 | 14 | LDDUULLLRUFFRRDBBDBDBUFFDFDFDLBDRFUBURULLBRLRLRFBBURFU |
| i002 | 17 | 15 | RULUUBBRURDFLRFFRRUBFFFUFFLRRDDDDBLDUBLLLUDFDURBLBDBBL |
| i003 | 16 | 14 | BLDFUFBUDLRBLRBFDRUBFUFUURRFBULDFBDFLULLLRUDLRBDDBFDRR |
| i004 | 16 | 14 | BDBLUDLUFLBUBRBFULFRURFRRLRDBUDDFBRUDUDFLFDLFRFRUBLBDL |
| i005 | 18 | 16 | UBUDUBRDFUULLRLRRLBFRLFDRFFURDUDUDDDLRDULBLFBFRBFBLFBB |
| i006 | 16 | 14 | BFDBURUUBLDBBRURFFLLDFFDDBFLRDBDDUUURLBLLLFUFRRUFBDLRR |
| i007 | 16 | 14 | FRBRUBDDUBURFRDULRLBRFFLFDBLLLFDUBLFUDFRLRDUUDBRFBUDBL |
| i008 | 17 | 15 | UUUFUFFLDFRRLRDUULLFRDFULBFDLRBDRRRDLDUULRDDBBBBLBFFBB |
| i009 | 18 | 16 | RRFLUBBLLFUUDRUUDRLFDRFBUBBBRLLDRBDFFUDLLFRBRLUUFBDDFD |
| i010 | 17 | 15 | URLDUFBBFRUDRRLRURLLDFFFUFDFDBLDBBRBRBDULLLULFBFDBRUDU |

Kit paths: `practice/input/<id>/cube.txt`, `practice/reference/manifest.json`, `program/scorer/checker/check.mjs`, `program/scorer/checker/cube.mjs`, `program/generator/subject/cube.mjs`, `baselines/two-phase/main.ts`, `starter/main.ts`, CLI `cli/makefun.mjs` (grade-local pakai `--driver process`; VM ini TIDAK ADA docker).
