# spriteproof

![spriteproof: что не так со спрайтами от ИИ](docs/cover.svg)

**Спрайт-лист от ИИ хорошо смотрится в превью, а в игре мигает, дрожит и светится зелёным по краям. spriteproof находит причины до импорта.**

[English version](README.md)

```console
$ npx github:cacawaca/spriteproof hero-walk.png --grid 4x1
hero-walk.png  (256x64, 8-bit RGBA, 3 colours, 4x1 frames of 64x64)
  error    the drawing continues across the edge between frames 2|3 (12 px): wrong frame size, or frames drawn too close [crosses-edge]
  error    436 green pixels on the outline in frames 1, 2, 3, 4: the key colour was not removed completely [chroma-fringe]
  warning  row 1: the lowest pixel is at y = 55, 55, 50, 55, 5 px apart (furthest: frame 3). Fine for a jump, a visible shake in a walk or idle [baseline-jitter]
  warning  row 1: the centre is at x = 32, 37, 29, 39, 9.7 px apart (furthest: frame 3). Fine for an attack, sliding feet in a walk [centre-drift]
  warning  1 stray speck in frame 2, first at x=6 y=5 of frame 2 [stray-pixels]
```

## Как запустить

```bash
npx github:cacawaca/spriteproof hero.png                       # один спрайт
npx github:cacawaca/spriteproof walk.png --frame 64x64         # лист, по размеру кадра
npx github:cacawaca/spriteproof walk.png --grid 8x2            # лист, по числу столбцов и строк
npx github:cacawaca/spriteproof assets/ground.png --frame 32x32 --tiles
```

Нужен Node.js 20 или новее. Без зависимостей и без сети. Файлы только читаются и никогда не меняются. Сообщения на английском.

## Что проверяется

| Проверка | Уровень | Что находит |
| :- | :- | :- |
| `sheet-size` | ошибка | лист не делится на целые кадры |
| `solid-background` | ошибка | сплошной цвет вместо прозрачности; остальные проверки считают его фоном |
| `fake-transparency` | ошибка | «шахматка» прозрачности нарисована прямо на картинке |
| `empty-frame` | ошибка | пустой кадр посреди строки (в конце строки это просто справка) |
| `crosses-edge` | ошибка | рисунок переходит в соседний кадр |
| `chroma-fringe` | ошибка | остатки зелёного или пурпурного фона на контуре; зелёных существ программа отличает |
| `touches-edge` | предупреждение | рисунок обрезан или может просочиться в соседний кадр |
| `baseline-jitter` | предупреждение | ноги на разной высоте в пределах строки |
| `centre-drift` | предупреждение | фигура съезжает вбок в пределах строки |
| `stray-pixels` | предупреждение | отдельные точки в стороне от рисунка |
| `halo` | предупреждение | широкая полупрозрачная кайма или невидимые пиксели, которые мешают обрезке |
| `soft-pixels` | предупреждение | полупрозрачные пиксели, только с `--pixel-art` |
| `colors` | предупреждение | цветов больше, чем `--max-colors`; само число печатается всегда |
| `power-of-two` | справка | ширина или высота не степень двойки |

Кадры нумеруются с 1, слева направо и сверху вниз. Каждая строка считается одной анимацией.

## Параметры

| Параметр | Что делает |
| :- | :- |
| `--tolerance <px>` | допустимое смещение внутри строки (по умолчанию 2% высоты кадра и 6% ширины) |
| `--ignore <проверка>` | отключить проверку, можно несколько раз |
| `--strict` | код 1 и при предупреждениях |
| `--json` | все находки, а для каждого кадра его рамка, центр и число пикселей |

Коды возврата: 0 ошибок нет, 1 есть ошибки или PNG не читается, 2 неверные параметры.

## Ограничения

- Программа измеряет пиксели и не понимает, что нарисовано. Другое лицо, шестой палец или чужой меч в третьем кадре придётся заметить самим.
- Прыжок и должен менять высоту, а удар сдвигать центр. Это предупреждения, читайте их с учётом анимации.
- Полупрозрачная кайма может быть задуманным свечением или тенью.
- В плотных листах, нарисованных людьми, кадры часто касаются краёв, поэтому `touches-edge` там обычное дело.
- Только PNG: серый, RGB, RGBA и палитра, до 16 бит. Для файлов с чересстрочной развёрткой будет понятная ошибка. Файл `.png`, который на самом деле WebP или JPEG, получит ответ "not a PNG file".
- Нарисованная «шахматка» распознаётся, только если доходит до верхнего и левого края.

Декодер сверен с Pillow на 31 сгенерированном файле разных типов, а проверки опробованы на 13 открытых листах из примеров Phaser. Единственная ошибка там была настоящей: лист на один пиксель шире, чем нужно.

## Лицензия

<!-- family -->
## Другие инструменты

Маленькие, без зависимостей, каждый делает одно дело.

| | |
| :- | :- |
| **Экономия токенов** | [bigreads](https://github.com/cacawaca/bigreads) · [cachebreak](https://github.com/cacawaca/cachebreak) · [codeskim](https://github.com/cacawaca/codeskim) · [ctxbill](https://github.com/cacawaca/ctxbill) · [jsonslim](https://github.com/cacawaca/jsonslim) · [schemabrief](https://github.com/cacawaca/schemabrief) · [abbench](https://github.com/cacawaca/abbench) |
| **Дизайн** | [a11ypeek](https://github.com/cacawaca/a11ypeek) · [contrastfix](https://github.com/cacawaca/contrastfix) · [darkgap](https://github.com/cacawaca/darkgap) · [design-direction](https://github.com/cacawaca/design-direction) · [huekit](https://github.com/cacawaca/huekit) · [offgrid](https://github.com/cacawaca/offgrid) · [sloplook](https://github.com/cacawaca/sloplook) |
| **Безопасность** | [hiddenink](https://github.com/cacawaca/hiddenink) · [redactpipe](https://github.com/cacawaca/redactpipe) · [skillguard](https://github.com/cacawaca/skillguard) · [staylane](https://github.com/cacawaca/staylane) |
| **Код и агенты** | [shiftbook](https://github.com/cacawaca/shiftbook) · [agentsync](https://github.com/cacawaca/agentsync) · [diffdesk](https://github.com/cacawaca/diffdesk) · [envgap](https://github.com/cacawaca/envgap) · [ghostimport](https://github.com/cacawaca/ghostimport) · [handoff](https://github.com/cacawaca/handoff) · [lazyscan](https://github.com/cacawaca/lazyscan) · [realapi](https://github.com/cacawaca/realapi) · [truexit](https://github.com/cacawaca/truexit) · [winwise](https://github.com/cacawaca/winwise) |
| **Разработка ИИ-приложений** | [anytoken](https://github.com/cacawaca/anytoken) · [fakellm](https://github.com/cacawaca/fakellm) · [jsonmend](https://github.com/cacawaca/jsonmend) · [mcpcheck](https://github.com/cacawaca/mcpcheck) · [mdchunk](https://github.com/cacawaca/mdchunk) · [minieval](https://github.com/cacawaca/minieval) · [sturdyfetch](https://github.com/cacawaca/sturdyfetch) |
| **Тексты и данные** | [csvpeek](https://github.com/cacawaca/csvpeek) · [deslop](https://github.com/cacawaca/deslop) · [i18ngap](https://github.com/cacawaca/i18ngap) · [keepaccents](https://github.com/cacawaca/keepaccents) · [readmeproof](https://github.com/cacawaca/readmeproof) · [texttraps](https://github.com/cacawaca/texttraps) · [srtcheck](https://github.com/cacawaca/srtcheck) |
<!-- /family -->

MIT
