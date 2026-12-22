// Writes PNG files for the tests. Independent of src/png.js, apart from the format itself.
import * as zlib from 'node:zlib';
import { crc32 } from '../src/png.js';

export function chunk(type, body = Buffer.alloc(0)) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(body.length);
  head.write(type, 4, 'latin1');
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE((zlib.crc32 ?? crc32)(Buffer.concat([head.subarray(4), body])) >>> 0);
  return Buffer.concat([head, body, tail]);
}

const SIGNATURE = Buffer.from('89504e470d0a1a0a', 'hex');
export const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

/** rows: packed sample bytes, `stride` per row. filter: 0..4, or a function of the row number. */
export function encodeRaw({ width, height, type = 6, depth = 8, rows, filter = 0, interlace = 0, extra = [] }) {
  const bits = CHANNELS[type] * depth;
  const stride = Math.ceil((width * bits) / 8);
  const bpp = Math.max(1, bits >> 3);
  const out = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const f = typeof filter === 'function' ? filter(y) : filter;
    out[y * (stride + 1)] = f;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? rows[y * stride + x - bpp] : 0;
      const b = y ? rows[(y - 1) * stride + x] : 0;
      const c = y && x >= bpp ? rows[(y - 1) * stride + x - bpp] : 0;
      const p = a + b - c;
      const nearest = [a, b, c].reduce((best, v) => (Math.abs(p - v) < Math.abs(p - best) ? v : best));
      out[y * (stride + 1) + 1 + x] = rows[y * stride + x] - [0, a, b, Math.floor((a + b) / 2), nearest][f];
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header.set([depth, type, 0, 0, interlace], 8);
  return Buffer.concat([SIGNATURE, chunk('IHDR', header), ...extra, chunk('IDAT', zlib.deflateSync(out)), chunk('IEND')]);
}

/** A canvas for drawing test sprites. Colours are [r, g, b] or [r, g, b, a]. */
export function canvas(width, height, background = [0, 0, 0, 0]) {
  const data = new Uint8Array(width * height * 4);
  const image = {
    width, height, data, kind: '8-bit RGBA', hasAlpha: true,
    set(x, y, [r, g, b, a = 255]) { data.set([r, g, b, a], (y * width + x) * 4); return image; },
    rect(x, y, w, h, color) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) image.set(i, j, color); return image; },
    disc(cx, cy, r, color) {
      for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) if (Math.hypot(i - cx, j - cy) <= r) image.set(i, j, color);
      return image;
    },
    png: (options) => encodeRaw({ width, height, rows: Buffer.from(data), ...options }),
  };
  return image.rect(0, 0, width, height, background);
}
