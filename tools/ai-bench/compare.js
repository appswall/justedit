#!/usr/bin/env node
/* Before and after, side by side: node tools/ai-bench/compare.js before.json after.json [--md]
   Takes the median of each scenario's runs (tools/ai-bench/run.js --json) and prints one row per scenario. */
'use strict';
const fs = require('fs');
const [a, b] = process.argv.slice(2).filter((x) => !x.startsWith('--'));
const A = JSON.parse(fs.readFileSync(a, 'utf8')), B = JSON.parse(fs.readFileSync(b, 'utf8'));
const med = (v) => { v = v.filter((x) => x != null).sort((p, q) => p - q); return v.length ? v[Math.floor((v.length - 1) / 2)] : null; };
function group(J) {
  const g = new Map();
  J.rows.forEach((r) => { if (r.ms == null || r.err) return; (g.get(r.id) || g.set(r.id, []).get(r.id)).push(r); });
  const out = new Map();
  g.forEach((rs, id) => out.set(id, { n: rs.length, ms: med(rs.map((r) => r.ms)), longMs: med(rs.map((r) => r.longMs)), longMax: med(rs.map((r) => r.longMax)), gap: med(rs.map((r) => r.gapMax)), stall: med(rs.map((r) => r.stall)), cps: med(rs.map((r) => r.cps)) }));
  return out;
}
const GA = group(A), GB = group(B), ids = [...new Set([...GA.keys(), ...GB.keys()])];
const f = (x) => x == null ? '-' : String(x);
const pair = (p, q) => f(p) + ' → ' + f(q);
console.log('CPU ' + B.rate + 'x slower, ' + B.vp + '; medians of ' + Math.max(...[...GB.values()].map((x) => x.n), 0) + ' runs (before → after)\n');
console.log('| AI run | run time ms | frozen ms (long tasks) | longest freeze ms | worst frame gap ms | overlay still at most ms | overlay changes per s |');
console.log('|---|---|---|---|---|---|---|');
ids.forEach((id) => {
  const p = GA.get(id) || {}, q = GB.get(id) || {};
  console.log('| ' + id + ' | ' + pair(p.ms, q.ms) + ' | ' + pair(p.longMs, q.longMs) + ' | ' + pair(p.longMax, q.longMax) + ' | ' + pair(p.gap, q.gap) + ' | ' + pair(p.stall, q.stall) + ' | ' + pair(p.cps, q.cps) + ' |');
});
