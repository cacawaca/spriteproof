// Backgrounds that should have been transparent: one flat colour, or a painted checkerboard.

const at = ({ data, width }, x, y) => { const o = (y * width + x) * 4; return [data[o], data[o + 1], data[o + 2]]; };
const distance = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
export const hex = (c) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase()}`;

function borderPixels({ width, height }) {
  const list = [];
  for (let x = 0; x < width; x++) list.push([x, 0], [x, height - 1]);
  for (let y = 1; y < height - 1; y++) list.push([0, y], [width - 1, y]);
  return list;
}

/** For an image without any transparency. Returns { type: 'solid' | 'checkerboard', color, … } or null. */
export function findBackground(image) {
  const corners = [[0, 0], [image.width - 1, 0], [0, image.height - 1], [image.width - 1, image.height - 1]].map(([x, y]) => at(image, x, y));
  const border = borderPixels(image).map(([x, y]) => at(image, x, y));
  const near = border.filter((c) => distance(c, corners[0]) <= 24).length;
  if (corners.every((c) => distance(c, corners[0]) <= 24) && near >= 0.8 * border.length) return { type: 'solid', color: corners[0] };
  const cell = checkerCell(image);
  return cell ? { type: 'checkerboard', color: corners[0], cell } : null;
}

/** Size of the squares when the top row and the left column both alternate between two greys, else 0. */
function checkerCell(image) {
  const lines = [
    Array.from({ length: image.width }, (_, x) => at(image, x, 0)),
    Array.from({ length: image.height }, (_, y) => at(image, 0, y)),
  ];
  const cells = lines.map((line) => {
    if (line.some((c) => Math.max(...c) - Math.min(...c) > 24)) return 0; // not grey
    const light = line.map((c) => c[0]);
    const low = Math.min(...light);
    const high = Math.max(...light);
    if (high - low < 10) return 0;
    const runs = [];
    for (const v of light) {
      const side = v > (low + high) / 2;
      if (runs.at(-1)?.side === side) runs.at(-1).length++; else runs.push({ side, length: 1 });
    }
    const lengths = runs.slice(1, -1).map((r) => r.length).sort((a, b) => a - b); // the outer runs may be cut
    const cell = lengths[lengths.length >> 1];
    return lengths.length >= 3 && cell >= 3 && lengths.filter((n) => Math.abs(n - cell) <= Math.max(1, cell * 0.2)).length >= 0.8 * lengths.length ? cell : 0;
  });
  return cells[0] && Math.abs(cells[0] - cells[1]) <= Math.max(1, cells[0] * 0.2) ? cells[0] : 0;
}

/** A copy of the image where the flat background, reached from the border, is transparent. */
export function removeSolid(image, color) {
  const { width, height } = image;
  const data = image.data.slice();
  const stack = borderPixels(image).map(([x, y]) => y * width + x);
  while (stack.length) {
    const i = stack.pop();
    if (data[i * 4 + 3] === 0 || distance([data[i * 4], data[i * 4 + 1], data[i * 4 + 2]], color) > 24) continue;
    data[i * 4 + 3] = 0;
    const x = i % width;
    if (x) stack.push(i - 1);
    if (x < width - 1) stack.push(i + 1);
    if (i >= width) stack.push(i - width);
    if (i < width * (height - 1)) stack.push(i + width);
  }
  return { ...image, data };
}
