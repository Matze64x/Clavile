# Icons

The icon (chosen with the user, 2026-11-30, idea 66 of `source/drafts.html`): a treble clef drawn in
one brush stroke that runs on into a circle around it (an ensō), white in the clef, rich gold around
the circle (`#ffffff` → `#f7e4a6` → `#e6bd5c` → `#c4912f` → `#9a6b1f`, deepening as the brush runs
dry), on black. The mark takes 90 % of the tile, the clef 106 % of the drafts' size.

- `app-icon.svg`: the master, on a rounded tile.
- `app-icon-square.svg`: the same on a full square, for the iPhone (it rounds the corners itself).
- `app-icon-maskable.svg`: the mark at 80 % of that size, for Android, which cuts its own shape
  out of the middle.
- `favicon.svg`: for browser tabs and the app's header (16–32 px): a heavier brush and a bigger
  clef, so both still read that small.

They are made by `source/export.mjs` from `source/drafts.html` (the ideas page; its brush is computed
in the browser), whose clef is traced over `source/gclef-path.txt`, the public-domain engraved clef
from Wikimedia Commons (`File:GClef.svg`; free to use without attribution). Everything else is made
from these files:

```sh
node icons/source/export.mjs icons                          # the four SVGs (Playwright Firefox)
cp icons/favicon.svg public/favicon.svg
rsvg-convert -w 192 -h 192 icons/app-icon.svg -o public/icon-192.png
rsvg-convert -w 512 -h 512 icons/app-icon.svg -o public/icon-512.png
rsvg-convert -w 512 -h 512 icons/app-icon-maskable.svg -o public/icon-maskable-512.png
rsvg-convert -w 180 -h 180 icons/app-icon-square.svg -o public/apple-touch-icon.png
npx tauri icon icons/app-icon.svg -o <a temporary folder>   # then copy 128x128.png, 128x128@2x.png
                                                            # and icon.icns to src-tauri/icons
rsvg-convert -w 32 -h 32 icons/favicon.svg -o src-tauri/icons/32x32.png
# icon.ico: 16, 24, 32, 48 px from favicon.svg, 64, 128, 256 px from app-icon.svg
for s in 16 24 32 48; do rsvg-convert -w $s -h $s icons/favicon.svg -o /tmp/ico-$s.png; done
for s in 64 128 256; do rsvg-convert -w $s -h $s icons/app-icon.svg -o /tmp/ico-$s.png; done
magick /tmp/ico-{16,24,32,48,64,128,256}.png src-tauri/icons/icon.ico
```
