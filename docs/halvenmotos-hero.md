# HalvenMotos — Ride Out hero

A single-file, one-screen paint carousel for a fictional superbike maker. No
libraries: plain HTML + CSS + vanilla JS, one WebGL canvas for the bikes (2D
canvas fallback) and the Web Animations API for the load-in.

The whole page is [`public/halvenmotos.html`](../public/halvenmotos.html). It is a
static file with no imports, so Vite copies it into `dist/` untouched and it is
served at **`/halvenmotos`** (the project uses `cleanUrls`). It shares nothing
with the storefront bundle — no React, no GSAP, no shared CSS.

```sh
node scripts/serve-hero.mjs 4173   # serves public/ with the hero at "/"
```

Opening the file directly over `file://` also works, but the bike sheet is fetched
with `crossOrigin="anonymous"`, so serve it over HTTP if a browser blocks the
request.

## What is on screen

A huge white **RIDE OUT** sits *behind* one large, sharp motorcycle in exact side
profile. Two smaller copies of the same bike in other paints peek in from the left
and right edges, blurred and higher up. The whole room is painted in the colour of
the bike in the centre — deep at the top, saturated behind the word, pale at the
floor. Every 2 s, on an arrow click, or on a drag, the row slides one step: the
next bike grows, drops to the ground line and sharpens, the old one shrinks, rises
and blurs, and the background changes colour — all driven by **one progress value**
(`pos`), so position, scale, rise, blur, shadow and colour can never drift apart.

| Paint | Page colour |
| --- | --- |
| Magenta satin | `#782956` |
| Deep sapphire | `#033878` |
| Cocoa copper | `#593429` |
| Violet pearl | `#5b44a7` |

Movement is 1400 ms on `cubic-bezier(0.51, 0, 0, 0.98)`, evaluated in JS by
bisection (and inverted, so a drag release joins the curve instead of restarting
it — the bike never jumps out of your hand). A click during a move is stored as one
queued step. Autoplay rests 2000 ms per bike and pauses for a held pointer,
keyboard focus (`:focus-visible` only), a hidden tab, or `prefers-reduced-motion`.

## Responsive tiers

Everything is recomputed from the hero box on every resize (`ResizeObserver`), in a
1440 × 810 design frame scaled by `--u`:

| Tier | When | Notes |
| --- | --- | --- |
| `tall` | W ÷ H < 1.2 | phones and portrait tablets; `narrow` < 360, `roomy` < 560 × ≥ 720, `tablet` ≥ 580 × ≥ 900, `cols-3` ≥ 560 |
| `short` | W ÷ H ≥ 1.2 and (H ≤ 500 or W < 900) | landscape phones; `cols-3` < 840 |
| `wide` | everything else | the design frame, letterboxed and pushed above the spec row |

The bike always covers the lower middle of the word, the word never moves during a
change, and the nav stays on one row from 320 × 568 to 2560 × 1440.

### One deliberate addition

The spec labels and values never wrap and their font sizes have pixel floors, so at
the narrow end of the `wide` tier (roughly 900–1000 px wide) six columns cannot fit
inside the panel. `fitColumns()` measures the real `max-content` width of each
candidate grid and keeps the preferred column count when it fits, dropping to fewer
columns when it does not. At every size where the reference layout fits, the
reference grid is used untouched.

## Assets

One image: a 3840 × 2160 transparent sheet with the same motorcycle four times in a
2 × 2 grid. It is loaded as WebP from the `images.higgs.ai` proxy and falls back to
the source PNG. At load each bike is cut out, its alpha is solidified, two stray
marks on the tank are painted out by sampling the surrounding bodywork, and the
result is composited into a 2048 × 1024 power-of-two texture with four soft
elliptical tyre shadows. Albert Sans (variable, latin) is the only font.
