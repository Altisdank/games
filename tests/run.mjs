// Runs every test in parallel and prints one summary. Exit code 1 if anything failed.
//   npm test                          all of it, two at a time
//   node tests/run.mjs maze climb rules   only these: smoke sections, or the other tests by file name
//   JOBS=3 SMOKE_QUICK=1 node tests/run.mjs   three at a time, without chapter 1 (default JOBS 2: each one is a browser)
// The settings of tests/harness.mjs and tests/smoke.mjs work here too. TEST_LIMIT: seconds one job may take (900).
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)), file = (n) => path.join(here, n);
const list = spawnSync(process.execPath, [file('smoke.mjs'), '--list'], { encoding: 'utf8' });
if (list.status) { console.log(list.stdout + list.stderr); process.exit(1); }
const CH1 = ['drive', 'trench', 'fissure', 'relic'];   // left out by SMOKE_QUICK
const named = { bridgerules: 'bridge' };   // its file has the name of a smoke section
const own = ['rules', 'movement', 'bridgerules', 'bodies', 'world', 'finale', 'flow', 'shaders', 'hostile', 'net', 'sound', 'ui'].filter((n) => fs.existsSync(file((named[n] || n) + '.mjs')));
// What a test that left itself out is waiting for, said in the summary.
const NEEDS = { net: "needs the npm package 'peer', installed outside this folder and found through NODE_PATH" };
const smoke = list.stdout.trim().split('\n');
const want = process.argv.slice(2), unknown = want.filter((n) => !own.includes(n) && !smoke.includes(n));
if (unknown.length) { console.log(`No such test: ${unknown.join(', ')}. There are: ${[...own, ...smoke].join(', ')}`); process.exit(2); }
const pick = (n) => (want.length ? want.includes(n) : !(process.env.SMOKE_QUICK && CH1.includes(n)));
const jobs = [
  ...own.filter(pick).map((name) => ({ name, args: [file((named[name] || name) + '.mjs')], env: {} })),
  ...smoke.filter(pick).map((name) => ({ name, args: [file('smoke.mjs')], env: { SMOKE_ONLY: name } })),
];

const limit = (+process.env.TEST_LIMIT || 900) * 1000, t0 = Date.now(), done = [];
const run = (job) => new Promise((end) => {
  const start = Date.now(); let text = '', late = false;
  // Its own port each: two at once must not meet. Its own process group: a stuck browser goes with it.
  const p = spawn(process.execPath, job.args, { cwd: path.join(here, '..'), env: { ...process.env, ...job.env, SMOKE_PORT: '0' }, detached: process.platform !== 'win32' });
  const kill = () => { late = true; try { process.platform === 'win32' ? p.kill() : process.kill(-p.pid, 'SIGKILL'); } catch { /* already gone */ } };
  const timer = setTimeout(kill, limit); running.set(p, kill);
  p.stdout.on('data', (d) => { text += d; }); p.stderr.on('data', (d) => { text += d; });
  p.on('close', (code) => {
    clearTimeout(timer); running.delete(p);
    const checks = (text.match(/^ *ok /gm) || []).length, fails = (text.match(/^ *FAIL /gm) || []).length;
    const skip = !checks && text.match(/^\s*skipped:?\s*(.*)$/m), skipped = !!skip;
    // A check that printed FAIL fails the run, whatever the test's own exit code says.
    done.push({ name: job.name, ok: code === 0 && !late && !fails, secs: Math.round((Date.now() - start) / 1000), checks, fails, skipped, text, why: late ? `stopped after ${limit / 1000} s` : skipped ? NEEDS[job.name] || skip[1] : '' });
    console.log(`\n######## ${job.name}\n${text.trimEnd()}`); end();
  });
});
const running = new Map();
process.on('SIGINT', () => { for (const kill of running.values()) kill(); process.exit(130); });
process.on('SIGTERM', () => { for (const kill of running.values()) kill(); process.exit(143); });
const queue = [...jobs];
await Promise.all(Array.from({ length: Math.max(1, +process.env.JOBS || 2) }, async () => { while (queue.length) await run(queue.shift()); }));

console.log('\n================ summary');
for (const j of jobs) { const d = done.find((x) => x.name === j.name); console.log(`${d.ok ? (d.skipped ? 'skip' : ' ok ') : 'FAIL'}  ${j.name.padEnd(13)} ${String(d.checks + d.fails).padStart(3)} checks ${String(d.secs).padStart(4)} s  ${d.why}`); }
const bad = done.filter((d) => !d.ok), sum = done.reduce((n, d) => n + d.checks + d.fails, 0), left = done.filter((d) => d.ok && d.skipped).length;
for (const d of bad) for (const l of d.text.split('\n').filter((l) => /^\[|^(ASSERT|STOPPED|pageerror|console\.)|^ *FAIL |Error:/.test(l))) console.log(`  ${d.name}: ${l.trim()}`);
console.log(`${done.length} tests, ${sum} checks, ${bad.length} failed, ${left} skipped, ${Math.round((Date.now() - t0) / 1000)} s`);
process.exit(bad.length ? 1 : 0);
