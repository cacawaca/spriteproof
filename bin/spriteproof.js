#!/usr/bin/env node
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { CHECKS, PngError, decodePng, inspect } from '../src/index.js';

const USAGE = `spriteproof - check game sprites and sprite sheets made by AI

Usage:
  spriteproof <file.png or folder>... [--frame 64x64 | --grid 4x2]

Options:
  --frame <WxH>       size of one frame in pixels
  --grid <CxR>        number of columns and rows
  --tiles             a tile set: tiles may fill their cell to the edge
  --pixel-art         also report half-transparent pixels
  --max-colors <n>    warn above n colours
  --tolerance <px>    allowed movement between frames of a row
                      (default 2% of the height, 6% of the width)
  --ignore <check>    switch a check off (repeatable), names: --checks
  --strict            exit 1 on warnings too
  --json              machine-readable output with measurements of each frame
  --checks, --version, --help

Without --frame or --grid the image is checked as one sprite.
Frames are numbered from 1, left to right, top to bottom. Files are only read.

Exit codes: 0 no errors, 1 errors found (or an unreadable PNG), 2 bad usage.
`;

const SKIP = new Set(['node_modules', 'dist', 'build', 'coverage', 'vendor']);
function pngFiles(path) {
  if (!statSync(path).isDirectory()) return [path];
  return readdirSync(path, { withFileTypes: true }).flatMap((entry) => {
    if (entry.isDirectory()) return SKIP.has(entry.name) || entry.name.startsWith('.') ? [] : pngFiles(join(path, entry.name));
    return entry.isFile() && /\.png$/i.test(entry.name) ? [join(path, entry.name)] : [];
  });
}

class UsageError extends Error {}

function pair(text, flag) {
  const m = /^(\d{1,5})[x×,](\d{1,5})$/i.exec(text ?? '');
  if (text !== undefined && !(m && Number(m[1]) && Number(m[2]))) throw new UsageError(`${flag} must look like 64x64, not "${text}".`);
  return m ? [Number(m[1]), Number(m[2])] : null;
}

function number(text, flag, min) {
  if (text === undefined) return undefined;
  if (!/^\d+(?:\.\d+)?$/.test(text) || Number(text) < min) throw new UsageError(`${flag} must be a number, ${min} or more.`);
  return Number(text);
}

function print({ file, error, ...r }) {
  if (error) { console.log(`${file}\n  error    ${error}\n`); return; }
  const { columns, rows, frameWidth, frameHeight, tiles } = r.layout;
  const parts = [`${r.width}x${r.height}`, r.kind, `${r.colors} colour${r.colors === 1 ? '' : 's'}`];
  if (columns * rows > 1) parts.push(`${columns}x${rows} ${tiles ? 'tiles' : 'frames'} of ${frameWidth}x${frameHeight}`);
  console.log(`${file}  (${parts.join(', ')})`);
  for (const f of r.findings) console.log(`  ${f.severity.padEnd(8)} ${f.message} [${f.check}]`);
  if (!r.findings.length) console.log('  ok');
  console.log('');
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      frame: { type: 'string' }, grid: { type: 'string' }, tiles: { type: 'boolean' }, 'pixel-art': { type: 'boolean' }, 'max-colors': { type: 'string' },
      tolerance: { type: 'string' }, ignore: { type: 'string', multiple: true, default: [] }, strict: { type: 'boolean' }, json: { type: 'boolean' }, checks: { type: 'boolean' },
      help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' },
    },
  });
  if (values.version) { console.log(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version); return 0; }
  if (values.help) { process.stdout.write(USAGE); return 0; }
  if (values.checks) { for (const [id, text] of Object.entries(CHECKS)) console.log(`${id.padEnd(18)}${text}`); return 0; }
  if (!positionals.length) { process.stderr.write(USAGE); return 2; }
  if (values.frame && values.grid) throw new UsageError('Use either --frame or --grid.');
  const unknown = values.ignore.filter((id) => !(id in CHECKS));
  if (unknown.length) throw new UsageError(`Unknown check: ${unknown.join(', ')}. See spriteproof --checks.`);
  const options = {
    frame: pair(values.frame, '--frame'), grid: pair(values.grid, '--grid'), tiles: values.tiles, pixelArt: values['pixel-art'], ignore: values.ignore,
    maxColors: number(values['max-colors'], '--max-colors', 1), tolerance: number(values.tolerance, '--tolerance', 0),
  };

  const files = [...new Set(positionals.flatMap((p) => pngFiles(resolve(p))))];
  if (!files.length) throw new UsageError('No PNG files found.');
  const results = files.map((path) => {
    const file = relative(process.cwd(), path).replaceAll('\\', '/');
    try {
      return { file, ...inspect(decodePng(readFileSync(path)), options) };
    } catch (error) {
      if (error instanceof PngError || error instanceof RangeError) return { file, error: error.message };
      throw error;
    }
  });
  if (values.json) console.log(JSON.stringify(results, null, 2));
  else results.forEach(print);
  const bad = (r) => r.error || r.findings.some((f) => f.severity === 'error' || (values.strict && f.severity === 'warning'));
  return results.some(bad) ? 1 : 0;
}

try {
  process.exitCode = main();
} catch (error) {
  if (error.code?.startsWith('ERR_PARSE_ARGS')) console.error(`${error.message}\n\n${USAGE}`);
  else if (error instanceof UsageError) console.error(error.message);
  else if (error.path && error.code) console.error(`Cannot read ${relative(process.cwd(), error.path) || error.path}: ${error.code === 'ENOENT' ? 'no such file or folder' : error.code}`);
  else console.error(error);
  process.exitCode = 2;
}
