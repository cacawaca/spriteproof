# spriteproof

![spriteproof: What is wrong with that AI-made sprite sheet](docs/cover.svg)

**The sprite sheet an AI drew looks right in the preview, then flickers, shakes and glows green in the game. spriteproof finds the reasons before you import it.**

[Русская версия](README.ru.md)

```console
$ npx github:cacawaca/spriteproof hero-walk.png --grid 4x1
hero-walk.png  (256x64, 8-bit RGBA, 3 colours, 4x1 frames of 64x64)
  error    the drawing continues across the edge between frames 2|3 (12 px): wrong frame size, or frames drawn too close [crosses-edge]
  error    436 green pixels on the outline in frames 1, 2, 3, 4: the key colour was not removed completely [chroma-fringe]
  warning  row 1: the lowest pixel is at y = 55, 55, 50, 55, 5 px apart (furthest: frame 3). Fine for a jump, a visible shake in a walk or idle [baseline-jitter]
  warning  row 1: the centre is at x = 32, 37, 29, 39, 9.7 px apart (furthest: frame 3). Fine for an attack, sliding feet in a walk [centre-drift]
  warning  1 stray speck in frame 2, first at x=6 y=5 of frame 2 [stray-pixels]
```

## Use

```bash
npx github:cacawaca/spriteproof hero.png                       # one sprite
npx github:cacawaca/spriteproof walk.png --frame 64x64         # a sheet, by frame size
npx github:cacawaca/spriteproof walk.png --grid 8x2            # a sheet, by columns and rows
npx github:cacawaca/spriteproof assets/ground.png --frame 32x32 --tiles
```

Node.js 20 or newer. No dependencies, no network. Files are only read, never changed.

## What it checks

| Check | Level | Finds |
| :- | :- | :- |
| `sheet-size` | error | the sheet does not divide into whole frames |
| `solid-background` | error | a flat colour where transparency should be; the other checks then treat it as background |
| `fake-transparency` | error | a checkerboard painted into the picture |
| `empty-frame` | error | an empty frame in the middle of a row (at the end it is only information) |
| `crosses-edge` | error | the drawing continues into the next frame |
| `chroma-fringe` | error | green or magenta left on the outline after keying; green creatures are recognised |
| `touches-edge` | warning | the drawing is cut off, or may bleed into its neighbour |
| `baseline-jitter` | warning | the feet are at different heights within a row |
| `centre-drift` | warning | the figure slides sideways within a row |
| `stray-pixels` | warning | specks away from the drawing |
| `halo` | warning | a wide half-transparent band, or invisible pixels that break trimming |
| `soft-pixels` | warning | half-transparent pixels, only with `--pixel-art` |
| `colors` | warning | more colours than `--max-colors`; the count is always printed |
| `power-of-two` | info | width or height is not a power of two |

Frames are numbered from 1, left to right, top to bottom. Each row counts as one animation.

## Options

| Option | Effect |
| :- | :- |
| `--tolerance <px>` | allowed movement within a row (default: 2% of the frame height, 6% of its width) |
| `--ignore <check>` | switch a check off, repeatable |
| `--strict` | exit 1 on warnings too |
| `--json` | all findings, and for each frame its box, centre and pixel counts |

Exit codes: 0 no errors, 1 errors found or an unreadable PNG, 2 bad usage.

From JavaScript: `import { decodePng, inspect } from 'spriteproof'; inspect(decodePng(buffer), { frame: [64, 64] }).findings`

## Limits

- It measures pixels and does not know what is drawn. A changed face, a sixth finger or a different sword in frame 3 is for your eyes.
- A jump moves the baseline and an attack moves the centre on purpose. Those are warnings, so read them with the animation in mind.
- Half-transparent bands can be a planned glow or shadow.
- Tight sheets by human artists often touch the frame edges, so expect `touches-edge` there.
- PNG only: gray, RGB, RGBA and palette, up to 16 bit. Interlaced files are refused with a clear message. A `.png` that is really a WebP or JPEG is reported as "not a PNG file".
- A fake checkerboard is recognised only when it reaches the top and left edge of the picture.

The decoder was compared with Pillow on 31 generated files of different types, and the checks were tried on 13 public example sheets from Phaser. The only error there was a real one, a sheet one pixel too wide.

<!-- family -->
## More tools

Small, no dependencies, one job each.

| | |
| :- | :- |
| **Saving tokens** | [bigreads](https://github.com/cacawaca/bigreads) · [cachebreak](https://github.com/cacawaca/cachebreak) · [codeskim](https://github.com/cacawaca/codeskim) · [ctxbill](https://github.com/cacawaca/ctxbill) · [jsonslim](https://github.com/cacawaca/jsonslim) · [schemabrief](https://github.com/cacawaca/schemabrief) · [abbench](https://github.com/cacawaca/abbench) |
| **Design** | [a11ypeek](https://github.com/cacawaca/a11ypeek) · [contrastfix](https://github.com/cacawaca/contrastfix) · [darkgap](https://github.com/cacawaca/darkgap) · [design-direction](https://github.com/cacawaca/design-direction) · [huekit](https://github.com/cacawaca/huekit) · [offgrid](https://github.com/cacawaca/offgrid) · [sloplook](https://github.com/cacawaca/sloplook) |
| **Safety** | [hiddenink](https://github.com/cacawaca/hiddenink) · [redactpipe](https://github.com/cacawaca/redactpipe) · [skillguard](https://github.com/cacawaca/skillguard) · [staylane](https://github.com/cacawaca/staylane) |
| **Code and agents** | [shiftbook](https://github.com/cacawaca/shiftbook) · [agentsync](https://github.com/cacawaca/agentsync) · [diffdesk](https://github.com/cacawaca/diffdesk) · [envgap](https://github.com/cacawaca/envgap) · [ghostimport](https://github.com/cacawaca/ghostimport) · [handoff](https://github.com/cacawaca/handoff) · [lazyscan](https://github.com/cacawaca/lazyscan) · [realapi](https://github.com/cacawaca/realapi) · [truexit](https://github.com/cacawaca/truexit) · [winwise](https://github.com/cacawaca/winwise) |
| **Building AI apps** | [anytoken](https://github.com/cacawaca/anytoken) · [fakellm](https://github.com/cacawaca/fakellm) · [jsonmend](https://github.com/cacawaca/jsonmend) · [mcpcheck](https://github.com/cacawaca/mcpcheck) · [mdchunk](https://github.com/cacawaca/mdchunk) · [minieval](https://github.com/cacawaca/minieval) · [sturdyfetch](https://github.com/cacawaca/sturdyfetch) |
| **Text and data** | [csvpeek](https://github.com/cacawaca/csvpeek) · [deslop](https://github.com/cacawaca/deslop) · [i18ngap](https://github.com/cacawaca/i18ngap) · [keepaccents](https://github.com/cacawaca/keepaccents) · [readmeproof](https://github.com/cacawaca/readmeproof) · [texttraps](https://github.com/cacawaca/texttraps) · [srtcheck](https://github.com/cacawaca/srtcheck) |
<!-- /family -->

## License

MIT
