// Measurements of one frame. Coordinates are relative to the frame.

export const VISIBLE = 16; // below this alpha a pixel cannot be seen on most backgrounds
const SOLID = 240;

/** Groups touching visible pixels (8 directions). Returns { label: Int32Array, sizes: [0, n1, n2, …] }. */
function components(alpha, w, h) {
  const label = new Int32Array(w * h);
  const sizes = [0];
  const stack = [];
  for (let start = 0; start < alpha.length; start++) {
    if (alpha[start] < VISIBLE || label[start]) continue;
    const id = sizes.length;
    let size = 0;
    label[start] = id;
    stack.push(start);
    while (stack.length) {
      const i = stack.pop();
      size++;
      const x = i % w;
      const y = (i - x) / w;
      for (let ny = Math.max(0, y - 1); ny <= Math.min(h - 1, y + 1); ny++) {
        for (let nx = Math.max(0, x - 1); nx <= Math.min(w - 1, x + 1); nx++) {
          const n = ny * w + nx;
          if (alpha[n] >= VISIBLE && !label[n]) { label[n] = id; stack.push(n); }
        }
      }
    }
    sizes.push(size);
  }
  return { label, sizes };
}

/** Steps from each pixel to the nearest pixel where test(i) is true, up to `limit`. The outside of the frame does not count. */
function distanceTo(test, w, h, limit) {
  const steps = new Uint8Array(w * h).fill(limit + 1);
  let front = [];
  for (let i = 0; i < steps.length; i++) if (test(i)) { steps[i] = 0; front.push(i); }
  for (let step = 1; step <= limit && front.length; step++) {
    const next = [];
    for (const i of front) {
      const x = i % w;
      for (const n of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (n >= 0 && n < steps.length && steps[n] > step) { steps[n] = step; next.push(n); }
      }
    }
    front = next;
  }
  return steps;
}

const greenness = (r, g, b) => g - Math.max(r, b);
const magentaness = (r, g, b) => (Math.abs(r - b) < 90 ? Math.min(r, b) - g : 0);

/** Measures the frame whose top left corner is (left, top) in the image. */
export function measure(image, left, top, w, h) {
  const alpha = new Uint8Array(w * h);
  const color = (i) => { const o = ((top + Math.floor(i / w)) * image.width + left + (i % w)) * 4; return [image.data[o], image.data[o + 1], image.data[o + 2]]; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) alpha[y * w + x] = image.data[((top + y) * image.width + left + x) * 4 + 3];

  const { label, sizes } = components(alpha, w, h);
  const visible = sizes.reduce((a, b) => a + b, 0);
  const largest = sizes.reduce((a, b) => Math.max(a, b), 0);
  // One or two pixels in pixel art, a proportionally small speck in a large picture; never next to nothing else.
  const speck = Math.min(Math.max(2, Math.round(w * h * 0.0002)), Math.floor(largest / 8));
  const stray = sizes.map((n, id) => id > 0 && n <= speck);
  const strays = [];

  const box = { left: w, top: h, right: -1, bottom: -1 };
  let mass = 0;
  let sumX = 0;
  let soft = 0;
  const touches = { left: 0, right: 0, top: 0, bottom: 0 };
  const seen = new Set();
  for (let i = 0; i < alpha.length; i++) {
    const a = alpha[i];
    if (a < VISIBLE) continue;
    if (a < SOLID) soft++;
    const x = i % w;
    const y = (i - x) / w;
    if (stray[label[i]]) { if (!seen.has(label[i])) { seen.add(label[i]); strays.push([x, y]); } continue; }
    if (x === 0) touches.left++;
    if (x === w - 1) touches.right++;
    if (y === 0) touches.top++;
    if (y === h - 1) touches.bottom++;
    box.left = Math.min(box.left, x); box.right = Math.max(box.right, x);
    box.top = Math.min(box.top, y); box.bottom = Math.max(box.bottom, y);
    mass += a;
    sumX += a * x;
  }

  const outside = distanceTo((i) => alpha[i] < VISIBLE, w, h, 4);
  // Antialiasing is one or two pixels wide, more in large pictures.
  const band = Math.max(2, Math.min(100, Math.round(Math.min(w, h) / 256)));
  const solid = distanceTo((i) => alpha[i] >= SOLID, w, h, band);
  const drawn = distanceTo((i) => alpha[i] >= VISIBLE, w, h, band);
  let ghosts = 0;
  let contour = 0;
  let halo = 0;
  const fringe = { green: 0, magenta: 0 };
  const inner = { all: 0, green: 0, magenta: 0 };
  for (let i = 0; i < alpha.length; i++) {
    if (alpha[i] > 0 && drawn[i] > band) ghosts++;
    if (alpha[i] < VISIBLE) continue;
    if (outside[i] === 1) contour++;
    if (alpha[i] < SOLID && solid[i] > band) halo++;
    const [r, g, b] = color(i);
    const zone = outside[i] <= 2 ? fringe : outside[i] >= 4 ? inner : null;
    if (!zone) continue;
    if (zone === inner) inner.all++;
    if (greenness(r, g, b) >= 48) zone.green++;
    if (magentaness(r, g, b) >= 48) zone.magenta++;
  }
  return {
    visible, coverage: visible / (w * h), box: visible ? box : null, centerX: mass ? sumX / mass : null,
    strays, touches, contour, band, ghosts, soft, halo, fringe, inner,
  };
}
