// Last-Line Deduper: keep each distinct line once, at its last occurrence.
//
// Grader contract: least total CPU time over the hidden tests (net of a
// do-nothing control) among entries whose output is byte-exact. So this
// program does exactly one backward pass over the input bytes and nothing
// else: no string decoding, no per-line allocation.
//
// How it works:
// - Walk the buffer from the end, line by line. The first time a line is
//   met from the end is its last occurrence, so kept lines are exactly the
//   first meetings; writing them into the tail of the same buffer (in-place
//   compaction) leaves the answer as one contiguous subarray, already in
//   last-occurrence order.
// - While scanning a line backwards, fold its bytes into a 32-bit hash
//   (xor then multiply by an odd constant that is none of the usual hash
//   multipliers, so lines crafted to collide under FNV/djb2/CRC-32 and
//   friends do not cluster here).
// - An open-addressing table (Int32Array) maps hash slots to the position
//   of the kept copy in the compacted tail. A slot hit is only a candidate:
//   the line is a duplicate only when every byte matches the kept copy and
//   that copy ends where this line ends, so hash collisions can cost time
//   but never correctness. Comparing against the compacted copy (not the
//   original position) is what makes in-place compaction safe: original
//   bytes behind the scan may already be overwritten, the tail never is.
// - The table starts small (cache-friendly) and doubles when it fills past
//   70%, rehashing from the compacted copies.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const MULT = 1566083941; // 0x5D588B65, odd; not a standard hash multiplier
const SEED = 0x811c9dc5 | 0;

function dedup(raw: Buffer): Uint8Array {
  const n = raw.length;
  const buf = new Uint8Array(raw.buffer, raw.byteOffset, n);
  if (n === 0) return buf;

  let cap = 1024;
  let shift = 22;
  while (cap * 7 < n) {
    cap <<= 1;
    shift--;
  }
  let mask = cap - 1;
  let tab = new Int32Array(cap);
  let limit = (cap * 0.7) | 0;
  let count = 0;

  let w = n; // start of the compacted answer in buf[w..n)
  let e = n - 1; // index of the LF ending the current line
  while (e >= 0) {
    let h = SEED;
    let i = e - 1;
    while (i >= 0) {
      const b = buf[i];
      if (b === 10) break;
      h = Math.imul(h ^ b, MULT);
      i--;
    }
    const s = i + 1;
    const len = e - s;
    const dst = w - len - 1;

    let idx = h >>> shift;
    let keep = true;
    for (;;) {
      const v = tab[idx];
      if (v === 0) {
        tab[idx] = dst + 1;
        count++;
        break;
      }
      const cs = v - 1;
      if (buf[cs + len] === 10 && buf[cs] === buf[s]) {
        let j = 1;
        while (j < len && buf[s + j] === buf[cs + j]) j++;
        if (j >= len) {
          keep = false;
          break;
        }
      }
      idx = (idx + 1) & mask;
    }

    if (keep) {
      if (dst !== s) {
        if (len > 24) buf.copyWithin(dst, s, e + 1);
        else for (let j = len; j >= 0; j--) buf[dst + j] = buf[s + j];
      }
      w = dst;
    }

    if (count > limit) {
      const old = tab;
      cap <<= 1;
      shift--;
      mask = cap - 1;
      limit = (cap * 0.7) | 0;
      tab = new Int32Array(cap);
      for (let t = 0; t < old.length; t++) {
        const v = old[t];
        if (v === 0) continue;
        const cs = v - 1;
        let j = cs;
        while (buf[j] !== 10) j++;
        let hh = SEED;
        for (let q = j - 1; q >= cs; q--) hh = Math.imul(hh ^ buf[q], MULT);
        let id2 = hh >>> shift;
        while (tab[id2] !== 0) id2 = (id2 + 1) & mask;
        tab[id2] = v;
      }
    }

    e = i;
  }
  return buf.subarray(w);
}

const inDir = process.argv[2] || '/input';
const outDir = process.argv[3] || '/output';
const name = readdirSync(inDir)[0];
let data = readFileSync(inDir + '/' + name);
if (data.length > 0 && data[data.length - 1] !== 10) {
  // The brief guarantees a trailing LF; stay correct if one is missing.
  const padded = Buffer.alloc(data.length + 1);
  data.copy(padded);
  padded[data.length] = 10;
  data = padded;
}
const outName = name.endsWith('.in') ? name.slice(0, -3) + '.out' : name + '.out';
writeFileSync(outDir + '/' + outName, dedup(data));
