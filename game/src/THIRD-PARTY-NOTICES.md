# Third-party notices

## pixelfx (vendored subset)

`game/src/vendor/pixelfx/` contains a subset of the pixelfx library
(core: `math.js`, `color.js`, `sim.js`, `painter.js`, `fx.js`;
effects: `fx/explosions/`, `fx/fire/`, `fx/lightning/` — each category's
`_lib.js` plus `small-explosion.js`, `fire-tornado.js`,
`chain-lightning.js`), used for the elemental-reaction effects
(Overload explosion, Swirl tornado, Electro-Charged chain lightning).

pixelfx is MIT-licensed. Copyright (c) 2026 Patch.
Copyright (c) 2026 Hugo Duprez — `src/core/sim.js` and the effects that
say so at the top of their file adapt Sprite Fusion's open-source pixel
art VFX (https://www.spritefusion.com/pixel-art-vfx), MIT License.
Effect files keep their original header attributions.

Modifications made for Emberfall Expedition:

- `core/painter.js`: pixel-text methods removed (the pixelfx font is not
  covered by the MIT license; the game does not use it).
- `core/fx.js`: stock-actor default removed (no actor-based effects are
  vendored).
- `core/index.js`: rewritten barrel exporting only the vendored modules,
  with a plain-object stand-in for the `READY` pose constant (used only
  in chain-lightning's unused `act` metadata).

MIT License

Permission is hereby granted, free of charge, to any person obtaining a
copy of this software and associated documentation files (the
"Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish,
distribute, sublicense, and/or sell copies of the Software, and to
permit persons to whom the Software is furnished to do so, subject to
the following conditions:

The above copyright notice and this permission notice shall be included
in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS
OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF
MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY
CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT,
TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE
SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
