import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canvas } from '../test-support/encode.js';

const BIN = fileURLToPath(new URL('../bin/spriteproof.js', import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'spriteproof-'));
const run = (...args) => spawnSync(process.execPath, [BIN, ...args], { encoding: 'utf8', cwd: dir });
test.after(() => rmSync(dir, { recursive: true }));

mkdirSync(join(dir, 'спрайты'));
mkdirSync(join(dir, 'node_modules'));
writeFileSync(join(dir, 'спрайты', 'ok.png'), canvas(32, 32).rect(8, 8, 9, 9, [9, 9, 9]).png());
writeFileSync(join(dir, 'speck.png'), canvas(32, 32).rect(8, 8, 9, 9, [9, 9, 9]).set(30, 30, [9, 9, 9]).png());
writeFileSync(join(dir, 'bad.png'), canvas(32, 32, [0, 255, 0]).rect(8, 8, 9, 9, [9, 9, 9]).png());
writeFileSync(join(dir, 'node_modules', 'x.png'), 'not a png');
writeFileSync(join(dir, 'fake.png'), 'RIFF....WEBP');

test('exit codes and output', () => {
  const ok = run('спрайты');
  assert.equal(ok.status, 0);
  assert.equal(ok.stdout, 'спрайты/ok.png  (32x32, 8-bit RGBA, 1 colour)\n  ok\n\n');
  assert.equal(run('speck.png').status, 0);
  assert.equal(run('speck.png', '--strict').status, 1);
  assert.equal(run('speck.png', '--strict', '--ignore', 'stray-pixels').status, 0);
  assert.equal(run('bad.png').status, 1);
  assert.equal(run('speck.png', '--frame', '64x64').status, 1);
});

test('a folder: one unreadable file does not stop the others', () => {
  const { status, stdout } = run('.', '--json');
  const results = JSON.parse(stdout);
  assert.equal(status, 1);
  assert.deepEqual(results.map((r) => r.file).sort(), ['bad.png', 'fake.png', 'speck.png', 'спрайты/ok.png']);
  assert.equal(results.find((r) => r.file === 'fake.png').error, 'not a PNG file');
  assert.deepEqual(results.find((r) => r.file === 'speck.png').frames[0].box, { left: 8, top: 8, right: 16, bottom: 16 });
});

test('bad usage', () => {
  for (const args of [[], ['--nope'], ['nope.png'], ['bad.png', '--frame', '64'], ['bad.png', '--frame', '0x4'], ['bad.png', '--grid', '2x2', '--frame', '8x8'],
    ['bad.png', '--ignore', 'nope'], ['bad.png', '--max-colors', 'x'], ['node_modules/../спрайты/..', '--tolerance', '-1']]) assert.equal(run(...args).status, 2, args.join(' '));
  assert.equal(run('nope.png').stderr.trim(), 'Cannot read nope.png: no such file or folder');
  assert.match(run('--help').stdout, /Exit codes/);
  assert.match(run('--version').stdout, /^\d+\.\d+\.\d+/);
});
