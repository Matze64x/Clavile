import { svelte } from '@sveltejs/vite-plugin-svelte';
import { keelModule } from 'keel/module/vite';
import { appVersion, pwaOptions } from 'keel/updates/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

// GitHub Pages serves the app below the repository name; everything else (dev server, desktop
// app) serves it at the root. The published build sets CLAVILE_BASE (playwright.config.ts: CI
// publishes the build it tested).
const base = process.env['CLAVILE_BASE'] ?? '/';

// https://vite.dev/config/
export default defineConfig({
	base,
	plugins: [
		svelte(),
		// the version (__APP_VERSION__, version.json) from git, or CLAVILE_VERSION (+ _SUFFIX: a second
		// build for the update tests); also keeps Keel out of the dev server's pre-bundling
		appVersion('CLAVILE'),
		// keel-module.js: Clavile's merge logic for Keel's desktop app (written into the data folder at start)
		keelModule('src/keel-module.ts'),
		// installable web app that works offline, with Keel's service worker (src/sw/sw.ts): it installs
		// a new version only as the update setting allows; `updates.svelte.ts` registers it (only in
		// browsers: none in the desktop app) and switches versions. Icons made from icons/*.svg.
		VitePWA(
			pwaOptions({
				manifest: {
					id: '.',
					name: 'Clavile',
					short_name: 'Clavile',
					description: 'Music theory on a touch piano',
					start_url: '.',
					scope: '.',
					display: 'standalone',
					background_color: '#000000',
					theme_color: '#000000',
					icons: [
						{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
						{ src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
						// (on a full square: Android cuts its own shape out of it)
						{ src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
					],
				},
			}),
		),
	],
	test: {
		include: ['tests/**/*.test.ts'],
	},
});
