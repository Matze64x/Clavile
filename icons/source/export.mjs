// Exports the chosen icon (66: rich gold brush ensō on black, mark at 90 %, clef at 106 %) as static
// SVGs from the ideas page (its brush is computed in the page). Run from the repo root: node icons/source/export.mjs icons
import { firefox } from '@playwright/test';
import { writeFileSync } from 'node:fs';
const out = process.argv[2];
const browser = await firefox.launch();
const page = await browser.newPage();
await page.goto('file://' + process.cwd() + '/icons/source/drafts.html');
const icons = await page.evaluate(() => {
	const gold = (pt) => (pt.part === 'clef' ? WHITE : along(RICH_GOLD, pt.t));
	const mark = (k, clefScale, width) => `<g transform="translate(256 256) scale(${k}) translate(-256 -256)">${brush(ensoLine({ clefScale }), width, gold)}</g>`;
	const svg = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${inner}</svg>\n`;
	const rounded = (inner) => `<rect width="512" height="512" rx="112" fill="#000000"/>${inner}`;
	const square = (inner) => `<rect width="512" height="512" fill="#000000"/>${inner}`;
	const chosen = mark(1.14, 1.06, brushWidth());
	return {
		'app-icon.svg': svg(rounded(chosen)),
		'app-icon-square.svg': svg(square(chosen)),
		// Android cuts its own shape out of the middle ~80 %: the mark smaller (72 % of the tile)
		'app-icon-maskable.svg': svg(square(mark(1.14 * 0.8, 1.06, brushWidth()))),
		// browser tabs (16–32 px): a heavier brush and a bigger clef, so both still read
		'favicon.svg': svg(rounded(mark(1.14, 1.2, brushWidth({ fine: 8, full: 17, ringStart: 50, taper: 1 })))),
	};
});
for (const [name, text] of Object.entries(icons)) writeFileSync(`${out}/${name}`, text);
console.log(Object.entries(icons).map(([n, t]) => `${n} ${Math.round(t.length / 1024)} KB`).join(', '));
await browser.close();
