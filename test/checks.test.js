import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodePng, inspect } from '../src/index.js';
import { canvas } from '../test-support/encode.js';

const RED = [180, 40, 30];
const run = (image, options) => inspect(decodePng(image.png({ filter: (y) => y % 5 })), options);
const get = (result, check) => result.findings.find((f) => f.check === check);
const has = (check, severity, result) => { assert.equal(get(result, check)?.severity, severity, `${check}: ${JSON.stringify(result.findings)}`); return get(result, check); };
const not = (check, result) => assert.equal(get(result, check), undefined);

/** Four 32x32 frames with a body standing on y = 27; `change(sheet, x)` damages it. */
function sheet(change = () => {}) {
  const image = canvas(128, 32);
  for (let x = 0; x < 128; x += 32) image.rect(x + 11, 8, 10, 20, RED);
  change(image);
  return image;
}
const FRAME = { frame: [32, 32] };

test('a clean sheet has no findings', () => {
  assert.deepEqual(run(sheet(), FRAME).findings, []);
  assert.deepEqual(run(sheet(), { grid: [4, 1] }).findings, []);
});

test('sheet-size: leftovers with --frame, fractions with --grid, impossible sizes', () => {
  assert.match(has('sheet-size', 'error', run(canvas(130, 32).rect(5, 5, 9, 9, RED), FRAME)).message, /2 px left over after 4 frames/);
  assert.match(has('sheet-size', 'error', run(canvas(100, 32).rect(5, 5, 9, 9, RED), { grid: [3, 1] })).message, /33\.33 px.*99 px/);
  assert.throws(() => run(canvas(16, 16), FRAME), RangeError);
});

test('empty-frame: an error in the middle of a row, information at the end', () => {
  const clear = (n) => sheet((s) => s.rect(n * 32, 0, 32, 32, [0, 0, 0, 0]));
  assert.deepEqual(has('empty-frame', 'error', run(clear(1), FRAME)).frames, [2]);
  assert.deepEqual(has('empty-frame', 'info', run(clear(3), FRAME)).frames, [4]);
  has('empty-frame', 'error', run(canvas(8, 8)));
  // the first of two rows is shorter
  const two = canvas(64, 64).rect(10, 10, 9, 9, RED).rect(10, 42, 9, 9, RED).rect(42, 42, 9, 9, RED);
  has('empty-frame', 'info', run(two, FRAME));
});

test('crosses-edge and touches-edge', () => {
  const crossing = run(sheet((s) => s.rect(20, 10, 25, 8, RED)), FRAME);
  assert.deepEqual(has('crosses-edge', 'error', crossing).frames, [1, 2]);
  not('touches-edge', crossing);
  const touching = run(sheet((s) => s.rect(96 + 20, 10, 12, 3, RED)), FRAME);
  assert.match(has('touches-edge', 'warning', touching).message, /4 \(right\)/);
  not('crosses-edge', touching);
  // two frames that meet in a few pixels are tight, not cut
  not('crosses-edge', run(sheet((s) => s.rect(20, 10, 25, 2, RED)), FRAME));
  // feet on the last row
  not('touches-edge', run(sheet((s) => { for (let x = 0; x < 128; x += 32) s.rect(x + 11, 20, 10, 12, RED); }), FRAME));
  has('crosses-edge', 'error', run(canvas(32, 64).rect(8, 20, 16, 30, RED), FRAME));
});

test('touches-edge for one sprite: a flat cut, not a trimmed sprite', () => {
  has('touches-edge', 'warning', run(canvas(40, 40).rect(10, 0, 20, 30, RED)));
  not('touches-edge', run(canvas(41, 41).disc(20, 20, 20, RED).set(20, 0, RED)));
});

test('tiles may fill their cell', () => {
  const tiles = canvas(64, 32, RED).rect(32, 0, 32, 32, [20, 90, 200]);
  const result = run(tiles, FRAME);
  assert.equal(result.layout.tiles, true);
  assert.deepEqual(result.findings, []);
  const slope = canvas(64, 32).rect(0, 16, 64, 16, RED);
  has('crosses-edge', 'error', run(slope, FRAME));
  assert.deepEqual(run(slope, { ...FRAME, tiles: true }).findings, []);
});

test('baseline-jitter: which frame, tolerance, and specks do not count as feet', () => {
  const jump = sheet((s) => s.rect(64, 0, 32, 32, [0, 0, 0, 0]).rect(75, 3, 10, 20, RED));
  const found = has('baseline-jitter', 'warning', run(jump, FRAME));
  assert.match(found.message, /y = 27, 27, 22, 27, 5 px apart/);
  assert.deepEqual(found.frames, [3]);
  not('baseline-jitter', run(jump, { ...FRAME, tolerance: 5 }));
  not('baseline-jitter', run(sheet((s) => s.set(40, 30, RED)), FRAME));
  not('baseline-jitter', run(sheet((s) => s.rect(75, 28, 10, 1, RED)), FRAME)); // 1 px
});

test('centre-drift: sideways movement, not a pose', () => {
  const slide = sheet((s) => s.rect(96, 0, 32, 32, [0, 0, 0, 0]).rect(96 + 17, 8, 10, 20, RED));
  assert.deepEqual(has('centre-drift', 'warning', run(slide, FRAME)).frames, [4]);
  not('centre-drift', run(sheet((s) => s.rect(96 + 21, 12, 5, 2, RED)), FRAME)); // an arm
});

test('stray-pixels: specks, not small drawings', () => {
  const found = has('stray-pixels', 'warning', run(sheet((s) => s.set(33, 2, RED).set(62, 30, RED)), FRAME));
  assert.match(found.message, /2 stray specks in frame 2, first at x=1 y=2 of frame 2/);
  not('stray-pixels', run(sheet((s) => s.set(43, 7, RED)), FRAME)); // attached
  not('stray-pixels', run(canvas(16, 16).rect(3, 3, 2, 1, RED).rect(9, 9, 2, 1, RED))); // sparks only
});

test('chroma-fringe: key colour on the outline, not a green creature', () => {
  const orc = [60, 160, 50];
  const fringed = (body, edge) => canvas(48, 48).disc(24, 24, 15, edge).disc(24, 24, 14, body);
  assert.match(has('chroma-fringe', 'error', run(fringed(RED, [30, 230, 40]))).message, /green pixels/);
  assert.match(has('chroma-fringe', 'error', run(fringed([50, 60, 70], [240, 20, 230]))).message, /magenta pixels/);
  not('chroma-fringe', run(fringed(orc, orc)));
  not('chroma-fringe', run(fringed(RED, [20, 10, 10])));
});

test('halo: wide bands and invisible leftovers, not antialiasing', () => {
  has('halo', 'warning', run(canvas(48, 48).disc(24, 24, 19, [255, 255, 255, 60]).disc(24, 24, 14, RED)));
  has('halo', 'warning', run(canvas(48, 48).rect(2, 2, 44, 44, [255, 255, 255, 3]).disc(24, 24, 14, RED)));
  const smooth = run(canvas(48, 48).disc(24, 24, 15, [180, 40, 30, 128]).disc(24, 24, 14, RED));
  not('halo', smooth);
  // the outermost ring of antialiasing is almost invisible, and that is fine
  not('halo', run(canvas(48, 48).disc(24, 24, 16, [180, 40, 30, 9]).disc(24, 24, 15, [180, 40, 30, 128]).disc(24, 24, 14, RED)));
  not('soft-pixels', smooth);
  has('soft-pixels', 'warning', run(canvas(48, 48).disc(24, 24, 15, [180, 40, 30, 128]).disc(24, 24, 14, RED), { pixelArt: true }));
});

test('solid-background: reported once, and the sprite is still checked', () => {
  const green = canvas(64, 64, [0, 255, 0]).disc(32, 32, 15, RED).set(4, 4, RED);
  const result = run(green);
  assert.match(has('solid-background', 'error', result).message, /#00FF00/);
  has('stray-pixels', 'warning', result);
  not('touches-edge', result);
  not('solid-background', run(canvas(64, 64).disc(32, 32, 15, RED)));
});

test('fake-transparency: a painted checkerboard, also with noise; not tiles or a photo', () => {
  const board = (noise = 0, a = 255, b = 204) => {
    const image = canvas(96, 96);
    for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) { const v = ((x >> 3) + (y >> 3)) % 2 ? a : b; const n = noise ? ((x * 31 + y * 17) % noise) : 0; image.set(x, y, [v - n, v - n, v - n]); }
    return image.disc(48, 48, 25, RED);
  };
  assert.match(has('fake-transparency', 'error', run(board())).message, /squares of 8 px/);
  has('fake-transparency', 'error', run(board(6)));
  not('fake-transparency', run(canvas(96, 96, RED).rect(0, 0, 48, 96, [40, 40, 200])));
  const gradient = canvas(96, 96);
  for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) gradient.set(x, y, [x * 2, x * 2, x * 2]);
  not('fake-transparency', run(gradient));
});

test('colours, power of two, ignore', () => {
  assert.equal(run(sheet()).colors, 1);
  has('colors', 'warning', run(sheet((s) => s.set(12, 12, [1, 1, 1])), { ...FRAME, maxColors: 1 }));
  not('colors', run(sheet(), { ...FRAME, maxColors: 1 }));
  has('power-of-two', 'info', run(canvas(96, 32).rect(8, 8, 9, 9, RED)));
  assert.deepEqual(run(canvas(96, 32).rect(8, 8, 9, 9, RED), { ignore: ['power-of-two'] }).findings, []);
});
