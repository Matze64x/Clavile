<!--
	The notes falling onto the piano below: each a bar in its color, as long as it lasts, reaching
	the bottom edge when it's to be played. Measure lines with their numbers mark the way; a loop's
	end is a dashed line. Drawn on a canvas (redrawn per frame while playing).
-->
<script lang="ts">
	import { isBlackKey } from '../../music/notes';
	import { beatTicks, measureTicks, PPQ, type SongNote } from '../../songs/song';
	import type { TimeSignature } from '../../music/rhythm';
	import { noteColor } from './colors';
	import type { KeyLayout } from './keys';
	import type { Loop } from './player.svelte';

	let {
		notes,
		tick,
		layout,
		meter,
		loop = null,
		pxPerQuarter = 90,
	}: {
		/** The notes shown (hidden colors left out) */
		notes: readonly SongNote[];
		tick: number;
		layout: KeyLayout;
		meter: TimeSignature;
		loop?: Loop | null;
		/** How fast notes fall: pixels per quarter note */
		pxPerQuarter?: number;
	} = $props();

	let canvas: HTMLCanvasElement;
	let width = $state(0);
	let height = $state(0);
	/** The theme's colors, read from CSS (again when the theme changes) */
	let theme = $state({ line: '#888', text: '#888', lane: 'rgba(0,0,0,0.05)', accent: '#e6bd5c' });

	function readTheme() {
		const style = getComputedStyle(canvas);
		const get = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
		theme = { line: get('--border', '#888'), text: get('--muted', '#888'), lane: 'rgba(128, 128, 128, 0.1)', accent: get('--accent', '#e6bd5c') };
	}

	$effect(() => {
		readTheme();
		// (keel's followTheme sets the theme in effect on <html>)
		const themes = new MutationObserver(readTheme);
		themes.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
		const observer = new ResizeObserver(([entry]) => {
			width = entry!.contentRect.width;
			height = entry!.contentRect.height;
		});
		observer.observe(canvas);
		return () => {
			themes.disconnect();
			observer.disconnect();
		};
	});

	$effect(() => {
		draw(tick, notes, width, height, theme, loop);
	});

	function draw(tick: number, notes: readonly SongNote[], w: number, h: number, colors: typeof theme, loop: Loop | null) {
		if (!canvas || !w || !h) return;
		const dpr = window.devicePixelRatio || 1;
		if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
			canvas.width = Math.round(w * dpr);
			canvas.height = Math.round(h * dpr);
		}
		const ctx = canvas.getContext('2d')!;
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.clearRect(0, 0, w, h);
		const pxPerTick = pxPerQuarter / PPQ;
		const y = (t: number) => h - (t - tick) * pxPerTick;
		const top = tick + h / pxPerTick;

		// lanes of the black keys, a little darker; lines between B and C, E and F
		ctx.fillStyle = colors.lane;
		for (let k = layout.first; k <= layout.last; k++) {
			const { left, width: kw } = layout.place(k);
			if (isBlackKey(k)) ctx.fillRect(left * w, 0, kw * w, h);
			else if (k % 12 === 0 || k % 12 === 5) ctx.fillRect(Math.round(left * w), 0, 1, h);
		}

		// measures and beats
		const measure = measureTicks(meter);
		const beat = beatTicks(meter);
		ctx.font = '11px system-ui, sans-serif';
		ctx.textBaseline = 'bottom';
		for (let t = Math.max(0, Math.floor(tick / beat) * beat); t <= top; t += beat) {
			const ly = Math.round(y(t)) + 0.5;
			const first = t % measure === 0;
			ctx.strokeStyle = colors.text;
			ctx.globalAlpha = first ? 0.45 : 0.14;
			ctx.beginPath();
			ctx.moveTo(0, ly);
			ctx.lineTo(w, ly);
			ctx.stroke();
			if (first) {
				ctx.globalAlpha = 1;
				ctx.fillStyle = colors.text;
				ctx.fillText(String(t / measure + 1), 4, ly - 2);
			}
		}
		ctx.globalAlpha = 1;

		// the loop's end (and start, when it's coming)
		if (loop) {
			ctx.strokeStyle = colors.accent;
			ctx.setLineDash([6, 5]);
			ctx.lineWidth = 2;
			for (const t of [loop.from, loop.to]) {
				if (t < tick || t > top) continue;
				ctx.beginPath();
				ctx.moveTo(0, y(t));
				ctx.lineTo(w, y(t));
				ctx.stroke();
			}
			ctx.setLineDash([]);
			ctx.lineWidth = 1;
		}

		// the notes (the ones sounding now full, the others a little lighter)
		for (const n of notes) {
			if (n.start > top) break;
			const end = n.start + n.length;
			if (end < tick) continue;
			const { left, width: kw } = layout.place(n.key);
			const x = left * w + 1;
			const nw = Math.max(2, kw * w - 2);
			const y0 = y(end);
			const nh = Math.max(3, n.length * pxPerTick - 2);
			const sounding = n.start <= tick && end > tick;
			ctx.globalAlpha = sounding ? 1 : 0.82;
			ctx.fillStyle = noteColor(n.color);
			ctx.beginPath();
			ctx.roundRect(x, y0 + 1, nw, nh, Math.min(4, nw / 3));
			ctx.fill();
			if (sounding) {
				ctx.strokeStyle = 'rgba(255,255,255,0.75)';
				ctx.lineWidth = 1.5;
				ctx.stroke();
				ctx.lineWidth = 1;
			}
		}
		ctx.globalAlpha = 1;
	}
</script>

<canvas bind:this={canvas} class="falling" aria-hidden="true"></canvas>

<style>
	.falling {
		display: block;
		width: 100%;
		height: 100%;
		min-height: 0;
	}
</style>
