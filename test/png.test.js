import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PngError, decodePng } from '../src/index.js';
import { crc32 } from '../src/png.js';
import { canvas, chunk, encodeRaw } from '../test-support/encode.js';

let seed = 11;
const random = (n) => (seed = (seed * 48271) % 2147483647) % n;
const bytes = (n) => Buffer.from(Array.from({ length: n }, () => random(256)));

test('crc32 matches the published check value', () => {
  assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926);
  assert.equal(crc32(Buffer.from('IEND')), 0xae426082); // the last four bytes of every PNG file
});

test('RGBA round trip with every filter and odd sizes', () => {
  for (const filter of [0, 1, 2, 3, 4, (y) => y % 5]) {
    for (const [width, height] of [[1, 1], [7, 5], [16, 9]]) {
      const rows = bytes(width * height * 4);
      const image = decodePng(encodeRaw({ width, height, rows, filter }));
      assert.deepEqual([image.width, image.height, image.hasAlpha], [width, height, true]);
      assert.deepEqual(Buffer.from(image.data), rows);
    }
  }
});

test('gray, RGB, gray with alpha, 16 bit', () => {
  const pixel = (type, depth, sample, extra) => [...decodePng(encodeRaw({ width: 1, height: 1, type, depth, rows: Buffer.from(sample), extra })).data];
  assert.deepEqual(pixel(0, 8, [77]), [77, 77, 77, 255]);
  assert.deepEqual(pixel(2, 8, [1, 2, 3]), [1, 2, 3, 255]);
  assert.deepEqual(pixel(4, 8, [9, 8]), [9, 9, 9, 8]);
  assert.deepEqual(pixel(6, 16, [1, 99, 2, 99, 3, 99, 4, 99]), [1, 2, 3, 4]);
  // tRNS names one fully transparent colour
  assert.deepEqual(pixel(2, 8, [1, 2, 3], [chunk('tRNS', Buffer.from([0, 1, 0, 2, 0, 3]))]), [1, 2, 3, 0]);
  assert.deepEqual(pixel(2, 8, [1, 2, 4], [chunk('tRNS', Buffer.from([0, 1, 0, 2, 0, 3]))]), [1, 2, 4, 255]);
});

test('palette with tRNS shorter than the palette, at every bit depth', () => {
  const extra = [chunk('PLTE', Buffer.from([10, 11, 12, 20, 21, 22])), chunk('tRNS', Buffer.from([5]))];
  // pixels 1, 0, 1
  for (const [depth, rows] of [[1, [0b10100000]], [2, [0b01000100]], [4, [0x10, 0x10]], [8, [1, 0, 1]]]) {
    const { data } = decodePng(encodeRaw({ width: 3, height: 1, type: 3, depth, rows: Buffer.from(rows), extra }));
    assert.deepEqual([...data], [20, 21, 22, 255, 10, 11, 12, 5, 20, 21, 22, 255], `depth ${depth}`);
  }
  assert.throws(() => decodePng(encodeRaw({ width: 1, height: 1, type: 3, rows: Buffer.from([7]), extra })), /outside the palette/);
  assert.throws(() => decodePng(encodeRaw({ width: 1, height: 1, type: 3, rows: Buffer.from([0]) })), /palette is missing/);
});

test('damaged and unsupported files give a PngError, never a crash', () => {
  const good = canvas(8, 8, [1, 2, 3]).png();
  const rejects = (file, message) => assert.throws(() => decodePng(file), (e) => e instanceof PngError && message.test(e.message), String(message));
  rejects(Buffer.from('GIF89a'), /not a PNG/);
  rejects(Buffer.alloc(0), /not a PNG/);
  rejects(canvas(8, 8).png({ interlace: 1 }), /interlaced/);
  rejects(good.subarray(0, 50), /cut off/);
  const flipped = Buffer.from(good);
  flipped[45] ^= 1;
  rejects(flipped, /damaged IDAT chunk/);
  rejects(hugeHeader(), /unsupported image size/); // must fail before allocating 40 GB
  for (let i = 0; i < 300; i++) {
    const broken = Buffer.from(good);
    broken[random(broken.length)] = random(256);
    try { decodePng(broken); } catch (error) { assert.ok(error instanceof PngError, error.stack); }
  }
});

function hugeHeader() {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(100000);
  header.writeUInt32BE(100000, 4);
  header.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header), chunk('IDAT'), chunk('IEND')]);
}
