#!/usr/bin/env node
// Dependency-free load smoke test. Usage:
//   node scripts/loadtest.mjs [url] [concurrency] [seconds]
const base = process.argv[2] || process.env.LOADTEST_URL || 'http://demo.localtest.me:3000';
const concurrency = Math.max(1, Number(process.argv[3] || process.env.LOADTEST_CONCURRENCY || 20));
const durationMs = Math.max(1, Number(process.argv[4] || process.env.LOADTEST_SECONDS || 15)) * 1000;
const paths = (process.env.LOADTEST_PATHS || '/,/search?q=news,/rss.xml').split(',');
const deadline = Date.now() + durationMs;
const latencies = [];
let ok = 0;
let failed = 0;
let bytes = 0;
async function worker() {
  while (Date.now() < deadline) {
    const path = paths[Math.floor(Math.random() * paths.length)];
    const started = performance.now();
    try {
      const response = await fetch(base.replace(/\/$/, '') + path, { headers: { accept: 'text/html,application/xml' } });
      const body = await response.arrayBuffer();
      if (response.ok) { ok += 1; bytes += body.byteLength; } else failed += 1;
    } catch {
      failed += 1;
    }
    latencies.push(performance.now() - started);
  }
}
function percentile(value) {
  const sorted = [...latencies].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * value))] ?? 0;
}
await Promise.all(Array.from({ length: concurrency }, () => worker()));
const elapsed = durationMs / 1000;
const total = ok + failed;
console.log(JSON.stringify({ base, concurrency, seconds: elapsed, requests: total, ok, failed, rps: Number((total / elapsed).toFixed(1)), avgMs: Number((latencies.reduce((a, b) => a + b, 0) / Math.max(1, latencies.length)).toFixed(1)), p95Ms: Number(percentile(0.95).toFixed(1)), p99Ms: Number(percentile(0.99).toFixed(1)), mbReceived: Number((bytes / 1048576).toFixed(2)) }, null, 2));
if (total > 0 && failed / total > 0.01) process.exitCode = 1;
