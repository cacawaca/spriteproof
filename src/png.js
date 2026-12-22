// PNG decoder: https://www.w3.org/TR/png-3/ without interlacing. Always returns 8-bit RGBA.
import { inflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
const DEPTHS = { 0: [1, 2, 4, 8, 16], 2: [8, 16], 3: [1, 2, 4, 8], 4: [8, 16], 6: [8, 16] };
const KIND = { 0: 'gray', 2: 'RGB', 3: 'palette', 4: 'gray with alpha', 6: 'RGBA' };
const MAX_PIXELS = 2 ** 27; // 134 million, half a gigabyte of RGBA

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
export function crc32(bytes) {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** An error in the file, to be shown to the user as one line. */
export class PngError extends Error {}

function readChunks(file) {
  if (!file.subarray(0, 8).equals(SIGNATURE)) throw new PngError('not a PNG file');
  const chunks = {};
  const data = [];
  for (let p = 8; p < file.length;) {
    if (p + 12 > file.length) throw new PngError('the file is cut off');
    const length = file.readUInt32BE(p);
    const type = file.toString('latin1', p + 4, p + 8);
    if (p + 12 + length > file.length) throw new PngError(`the file is cut off inside the ${type} chunk`);
    if (crc32(file.subarray(p + 4, p + 8 + length)) !== file.readUInt32BE(p + 8 + length)) throw new PngError(`damaged ${type} chunk (wrong checksum)`);
    const body = file.subarray(p + 8, p + 8 + length);
    if (type === 'IDAT') data.push(body);
    else chunks[type] ??= body;
    if (type === 'IEND') break;
    p += 12 + length;
  }
  return { ...chunks, IDAT: Buffer.concat(data) };
}

/** Returns { width, height, data: RGBA bytes, kind, hasAlpha }. Throws PngError. */
export function decodePng(file) {
  const chunks = readChunks(file);
  if (chunks.IHDR?.length !== 13) throw new PngError('no image header');
  const width = chunks.IHDR.readUInt32BE(0);
  const height = chunks.IHDR.readUInt32BE(4);
  const [depth, type, , , interlace] = chunks.IHDR.subarray(8);
  if (!width || !height || width * height > MAX_PIXELS) throw new PngError(`unsupported image size ${width}x${height}`);
  if (!DEPTHS[type]?.includes(depth)) throw new PngError(`invalid colour type ${type} with bit depth ${depth}`);
  if (interlace) throw new PngError('interlaced PNG is not supported: save it again without interlacing (Adam7)');
  if (type === 3 && !chunks.PLTE) throw new PngError('the palette is missing');

  const bits = CHANNELS[type] * depth;
  const stride = Math.ceil((width * bits) / 8);
  let raw;
  try {
    raw = inflateSync(chunks.IDAT, { maxOutputLength: (stride + 1) * height + 1 });
  } catch {
    throw new PngError('the image data is damaged');
  }
  if (raw.length < (stride + 1) * height) throw new PngError('the image data is incomplete');
  const rows = unfilter(raw, stride, height, Math.max(1, bits >> 3));
  return {
    width, height, data: toRgba(rows, { width, height, depth, type, stride, palette: chunks.PLTE, transparent: chunks.tRNS }),
    kind: `${depth}-bit ${KIND[type]}`, hasAlpha: type >= 4 || Boolean(chunks.tRNS),
  };
}

function unfilter(raw, stride, height, bpp) {
  const out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    if (filter > 4) throw new PngError('the image data is damaged');
    const from = y * (stride + 1) + 1;
    const to = y * stride;
    for (let x = 0; x < stride; x++) {
      const left = x >= bpp ? out[to + x - bpp] : 0;
      const above = y ? out[to + x - stride] : 0;
      const corner = y && x >= bpp ? out[to + x - stride - bpp] : 0;
      const add = filter === 0 ? 0 : filter === 1 ? left : filter === 2 ? above : filter === 3 ? (left + above) >> 1 : paeth(left, above, corner);
      out[to + x] = raw[from + x] + add;
    }
  }
  return out;
}

function paeth(a, b, c) {
  const pa = Math.abs(b - c);
  const pb = Math.abs(a - c);
  const pc = Math.abs(a + b - 2 * c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}

function toRgba(rows, { width, height, depth, type, stride, palette, transparent }) {
  const data = new Uint8Array(width * height * 4);
  const max = 2 ** depth - 1;
  const channels = CHANNELS[type];
  // Raw sample at full depth: tRNS colour keys are compared before scaling.
  const sample = (y, i) => {
    if (depth === 8) return rows[y * stride + i];
    if (depth === 16) return rows.readUInt16BE(y * stride + i * 2);
    return (rows[y * stride + ((i * depth) >> 3)] >> (8 - depth - ((i * depth) & 7))) & max;
  };
  const scale = depth === 16 ? (v) => v >> 8 : (v) => (v * 255) / max;
  const key = transparent && type !== 3 ? Array.from({ length: channels }, (_, i) => transparent.readUInt16BE(i * 2)) : null;
  for (let y = 0, o = 0; y < height; y++) {
    for (let x = 0; x < width; x++, o += 4) {
      const s = Array(channels);
      for (let c = 0; c < channels; c++) s[c] = sample(y, x * channels + c);
      if (type === 3) {
        if (s[0] * 3 + 2 >= palette.length) throw new PngError('a pixel points outside the palette');
        for (let c = 0; c < 3; c++) data[o + c] = palette[s[0] * 3 + c];
        data[o + 3] = transparent?.[s[0]] ?? 255;
        continue;
      }
      const gray = type === 0 || type === 4;
      for (let c = 0; c < 3; c++) data[o + c] = scale(s[gray ? 0 : c]);
      data[o + 3] = type >= 4 ? scale(s[channels - 1]) : key?.every((k, i) => k === s[i]) ? 0 : 255;
    }
  }
  return data;
}
