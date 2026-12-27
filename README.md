# Last-Line Deduper — fastest Node dedup

[![make.fun](https://make.fun/badge/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133)
[![rank](https://make.fun/badge/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133/bmbngn/last-line-deduper-1228/rank.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133)
[![reward](https://make.fun/badge/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133/bmbngn/last-line-deduper-1228/reward.svg)](https://make.fun/bounty/u-hazel-marten-61-8892-last-line-deduper-fastest-node-36dbe133)

Evidence (local, Node v24, fresh process per run, median of 15, practice
file 4.1 MB / 739,500 lines): this entry 278 ms CPU / 206 ms wall vs a plain
Set-of-strings program 586 ms CPU / 469 ms wall vs a do-nothing entry
168 ms CPU / 132 ms wall — net of the do-nothing control, about 3.8× less
CPU than the Set program. All 6 public examples byte-exact, including the
practice file. Across 9 synthetic files mimicking the announced test kinds
(codes, identifiers, log lines, words, very short, long-among-short, other
scripts, numbers, mixture) it was 1.2–2.1× faster in wall time than the Set
program including startup, more net of startup.

## How it works

One backward pass over the raw bytes; no string decoding, no per-line
allocation. The first time a line is met from the end is its last
occurrence, so kept lines are compacted into the tail of the same buffer
and the answer is one contiguous subarray, already in last-occurrence
order.

- While scanning a line backwards its bytes are folded into a 32-bit hash
  (`imul(h ^ b, 0x5D588B65)` — an odd multiplier that is none of the usual
  hash constants, so lines crafted to collide under FNV/djb2/CRC-32 do not
  cluster here).
- An open-addressing `Int32Array` table maps hash slots to the position of
  the kept copy in the compacted tail. A slot hit is only a candidate: a
  line is a duplicate only when every byte matches the kept copy and that
  copy ends where this line ends, so hash collisions cost time, never
  correctness. Comparing against the compacted copy (not the original
  position) is what makes in-place compaction safe.
- The table starts small (cache-friendly, ~1 slot per 7 input bytes) and
  doubles past 70% load, rehashing from the compacted copies.
- Kept lines are copied manually (short) or with `copyWithin` (over
  24 bytes); a line already in place is not copied at all.

Edge cases handled byte-exactly: empty lines, blanks/tabs at line ends,
case and accent-composition differences, `__proto__`/`constructor`, numeric
lines, U+2028/U+2029/U+0085 inside lines, byte-order marks, a single
200 KB line, and a missing trailing LF.
