import { findBackground, hex, removeSolid } from './background.js';
import { VISIBLE, measure } from './frame.js';
import { PngError, decodePng } from './png.js';

export { PngError, decodePng };

export const CHECKS = {
  'sheet-size': 'the sheet does not divide into whole frames',
  'solid-background': 'the background is a flat colour, not transparent',
  'fake-transparency': 'the checkerboard is painted into the image',
  'empty-frame': 'a frame without content',
  'crosses-edge': 'the drawing continues into the next frame',
  'touches-edge': 'the drawing touches the frame edge',
  'baseline-jitter': 'the lowest pixel moves between frames of a row',
  'centre-drift': 'the drawing moves sideways between frames of a row',
  'stray-pixels': 'tiny specks away from the drawing',
  halo: 'a wide half-transparent band, or invisible leftovers',
  'chroma-fringe': 'green or magenta left on the outline',
  'soft-pixels': 'half-transparent pixels in pixel art (with --pixel-art)',
  colors: 'number of colours (a warning above --max-colors)',
  'power-of-two': 'width or height is not a power of two',
};

const isPowerOfTwo = (n) => (n & (n - 1)) === 0;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const list = (items, max = 8) => (items.length > max ? `${items.slice(0, max).join(', ')} and ${items.length - max} more` : items.join(', '));

function countColors({ data }) {
  const seen = new Set();
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] >= VISIBLE) seen.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
  return seen.size;
}

/** Splits the image; sizes that do not divide evenly are reported and only whole frames are measured. */
function layout({ width, height }, { frame, grid }, add) {
  if (!frame && !grid) return { w: width, h: height, columns: 1, rows: 1 };
  const w = frame ? frame[0] : Math.floor(width / grid[0]);
  const h = frame ? frame[1] : Math.floor(height / grid[1]);
  const columns = grid ? grid[0] : Math.floor(width / w);
  const rows = grid ? grid[1] : Math.floor(height / h);
  for (const [name, size, part, n] of [['width', width, w, columns], ['height', height, h, rows]]) {
    if (!part || !n) throw new RangeError(`a frame ${name} of ${part || size} px does not fit into an image ${size} px in ${name}`);
    if (size === part * n) continue;
    add('error', 'sheet-size', grid
      ? `${name} ${size} does not divide by ${n}: a frame would be ${(size / n).toFixed(2)} px. Resize the sheet to ${n * Math.round(size / n)} px`
      : `${name} ${size} is not a multiple of ${part}: ${size - part * n} px left over after ${plural(n, 'frame')}`);
  }
  return { w, h, columns, rows };
}

/**
 * Checks a decoded image. options: { frame: [w, h] } or { grid: [columns, rows] }, tiles, pixelArt, maxColors, tolerance (px), ignore: [check].
 * Returns { width, height, kind, layout, colors, findings: [{ severity, check, message, frames }], frames }.
 */
export function inspect(source, options = {}) {
  const findings = [];
  const add = (severity, check, message, frames = []) => { if (!options.ignore?.includes(check)) findings.push({ severity, check, message, frames }); };
  const { w, h, columns, rows } = layout(source, options, add);

  let image = source;
  let opaque = true;
  for (let i = 3; i < source.data.length && opaque; i += 4) opaque = source.data[i] === 255;
  const background = opaque && !options.tiles ? findBackground(source) : null;
  if (background?.type === 'solid') {
    add('error', 'solid-background', `the background is solid ${hex(background.color)}, not transparent. The checks below treat this colour as background`);
    image = removeSolid(source, background.color);
  } else if (background) {
    add('error', 'fake-transparency', `the background is a painted checkerboard (squares of ${background.cell} px), not transparency. Ask for a flat background and remove that colour`);
  }

  const frames = [];
  for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
    frames.push({ number: frames.length + 1, row: row + 1, column: column + 1, ...measure(image, column * w, row * h, w, h) });
  }
  const single = frames.length === 1;
  const filled = frames.filter((f) => f.visible);
  // Tiles are meant to fill their cell, so edges and position mean nothing there.
  const isTiles = options.tiles || (filled.length > 0 && filled.filter((f) => f.coverage > 0.98).length >= filled.length / 2);

  checkEmpty(frames, single, add);
  if (!isTiles) {
    checkEdges(image, frames, { w, h, columns, single }, add);
    checkMotion(frames, rows, { w, h, tolerance: options.tolerance }, add);
  }
  checkOutline(filled, { single, isTiles, pixelArt: options.pixelArt, solid: background?.type === 'solid' }, add);

  const colors = countColors(image);
  if (options.maxColors && colors > options.maxColors) add('warning', 'colors', `${colors} colours, more than ${options.maxColors}`);
  if (!isPowerOfTwo(source.width) || !isPowerOfTwo(source.height)) {
    add('info', 'power-of-two', `${source.width}x${source.height} is not a power of two: only matters for engines or old GPUs that need it for mipmaps and compression`);
  }
  const order = { error: 0, warning: 1, info: 2 };
  findings.sort((a, b) => order[a.severity] - order[b.severity]);
  return { width: source.width, height: source.height, kind: source.kind, layout: { columns, rows, frameWidth: w, frameHeight: h, tiles: isTiles }, colors, findings, frames };
}

const numbers = (frames) => frames.map((f) => f.number);

function checkEmpty(frames, single, add) {
  const last = frames.findLastIndex((f) => f.visible);
  if (last === -1) { add('error', 'empty-frame', single ? 'the image is empty' : 'all frames are empty'); return; }
  const inside = numbers(frames.filter((f, i) => !f.visible && i < last));
  const tail = numbers(frames.slice(last + 1));
  // A row may legitimately end early when animations have different lengths.
  const gaps = inside.filter((n) => frames.some((f) => f.number > n && f.row === frames[n - 1].row && f.visible));
  const ends = [...inside.filter((n) => !gaps.includes(n)), ...tail];
  if (gaps.length) add('error', 'empty-frame', `${gaps.length === 1 ? 'frame' : 'frames'} ${list(gaps)} empty in the middle of a row: the animation will blink`, gaps);
  if (ends.length) add('info', 'empty-frame', `${ends.length === 1 ? 'frame' : 'frames'} ${list(ends)} empty at the end of a row: leave them out of the animation`, ends);
}

function checkEdges(image, frames, { w, h, columns, single }, add) {
  const visible = (x, y) => image.data[(y * image.width + x) * 4 + 3] >= VISIBLE;
  const crossed = new Set();
  const pairs = [];
  for (const f of frames) {
    const left = (f.column - 1) * w;
    const top = (f.row - 1) * h;
    const right = f.column < columns ? frames[f.number] : null;
    const below = frames[f.number - 1 + columns] ?? null;
    let n = 0;
    if (right) for (let y = 0; y < h; y++) if (visible(left + w - 1, top + y) && visible(left + w, top + y)) n++;
    // A few pixels in contact are usually two tight frames side by side, not one drawing cut in two.
    if (n >= Math.max(3, h * 0.15)) { pairs.push(`${f.number}|${right.number} (${n} px)`); crossed.add(`${f.number}right`).add(`${right.number}left`); }
    n = 0;
    if (below) for (let x = 0; x < w; x++) if (visible(left + x, top + h - 1) && visible(left + x, top + h)) n++;
    if (n >= Math.max(3, w * 0.15)) { pairs.push(`${f.number}/${below.number} (${n} px)`); crossed.add(`${f.number}bottom`).add(`${below.number}top`); }
  }
  if (pairs.length) add('error', 'crosses-edge', `the drawing continues across the edge between frames ${list(pairs)}: wrong frame size, or frames drawn too close`, [...new Set([...crossed].map((c) => parseInt(c, 10)))].sort((a, b) => a - b));
  // Feet on the last row are normal. A single sprite is often trimmed, so only a long flat contact looks like a cut.
  const isCut = (f, side) => (single ? f.touches[side] >= Math.max(3, (/left|right/.test(side) ? h : w) * 0.15) : f.touches[side] && !crossed.has(`${f.number}${side}`));
  const touching = frames.map((f) => ({ f, sides: Object.keys(f.touches).filter((side) => isCut(f, side)) })).filter((t) => t.sides.some((side) => side !== 'bottom'));
  if (touching.length) {
    add('warning', 'touches-edge', single ? `the drawing ends flat at the edge: ${touching[0].sides.join(', ')}. It is probably cut off`
      : `the drawing touches the frame edge in ${list(touching.map(({ f, sides }) => `${f.number} (${sides.join(', ')})`))}: it may be cut off, or bleed into the neighbour when scaled`, touching.map((t) => t.f.number));
  }
}

const median = (values) => [...values].sort((a, b) => a - b)[values.length >> 1];

function checkMotion(frames, rows, { w, h, tolerance }, add) {
  for (let row = 1; row <= rows; row++) {
    const drawn = frames.filter((f) => f.row === row && f.box);
    if (drawn.length < 2) continue;
    const bottoms = drawn.map((f) => f.box.bottom);
    const spread = Math.max(...bottoms) - Math.min(...bottoms);
    if (spread > (tolerance ?? Math.max(1, Math.round(h * 0.02)))) {
      const usual = median(bottoms);
      const off = numbers(drawn.filter((f) => Math.abs(f.box.bottom - usual) === Math.max(...bottoms.map((b) => Math.abs(b - usual)))));
      add('warning', 'baseline-jitter', `row ${row}: the lowest pixel is at y = ${list(bottoms, 16)}, ${spread} px apart (furthest: frame ${list(off)}). Fine for a jump, a visible shake in a walk or idle`, off);
    }
    const centers = drawn.map((f) => f.centerX);
    const drift = Math.max(...centers) - Math.min(...centers);
    if (drift > (tolerance ?? Math.max(2, w * 0.06))) {
      const usual = median(centers);
      const worst = drawn.reduce((a, b) => (Math.abs(b.centerX - usual) > Math.abs(a.centerX - usual) ? b : a));
      add('warning', 'centre-drift', `row ${row}: the centre is at x = ${list(centers.map((c) => c.toFixed(0)), 16)}, ${drift.toFixed(1)} px apart (furthest: frame ${worst.number}). Fine for an attack, sliding feet in a walk`, [worst.number]);
    }
  }
}

function checkOutline(frames, { single, isTiles, pixelArt, solid }, add) {
  const where = (found) => (single ? '' : ` in ${found.length === 1 ? 'frame' : 'frames'} ${list(numbers(found))}`);
  const sum = (found, value) => found.reduce((n, f) => n + value(f), 0);

  const strays = frames.filter((f) => f.strays.length);
  if (strays.length) {
    const [first] = strays;
    add('warning', 'stray-pixels', `${plural(sum(strays, (f) => f.strays.length), 'stray speck')}${where(strays)}, first at x=${first.strays[0][0]} y=${first.strays[0][1]}${single ? '' : ` of frame ${first.number}`}`, numbers(strays));
  }
  if (solid) return; // the key colour has not been removed yet, so its traces on the outline mean nothing
  for (const name of ['green', 'magenta']) {
    // A green creature has green inside as well; then the outline proves nothing.
    const found = frames.filter((f) => f.fringe[name] >= Math.max(4, f.contour * 0.03) && f.inner[name] <= f.inner.all * 0.02);
    if (found.length && !isTiles) add('error', 'chroma-fringe', `${sum(found, (f) => f.fringe[name])} ${name} pixels on the outline${where(found)}: the key colour was not removed completely`, numbers(found));
  }
  const halo = frames.filter((f) => f.halo >= Math.max(8, f.contour * 0.1));
  if (halo.length) add('warning', 'halo', `a half-transparent band wider than ${halo[0].band} px${where(halo)} (${sum(halo, (f) => f.halo)} px): a leftover halo, unless it is a planned glow or shadow`, numbers(halo));
  const ghosts = frames.filter((f) => f.ghosts >= Math.max(8, f.contour * 0.25));
  if (ghosts.length) add('warning', 'halo', `${sum(ghosts, (f) => f.ghosts)} almost invisible pixels (alpha 1 to ${VISIBLE - 1}) away from the drawing${where(ghosts)}: they break automatic trimming and hit boxes`, numbers(ghosts));
  if (pixelArt) {
    const soft = frames.filter((f) => f.soft);
    if (soft.length) add('warning', 'soft-pixels', `${sum(soft, (f) => f.soft)} half-transparent pixels${where(soft)}: pixel art needs hard edges`, numbers(soft));
  }
}
