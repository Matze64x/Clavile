import { mount } from 'svelte';
import { log } from 'keel/log';
import { APP_VERSION } from 'keel/updates';
import { followTheme, preventPinchZoom } from 'keel/ui';
import 'keel/ui/base.css';
import 'keel/ui/adaptive.css';
import './app.css';
import App from './App.svelte';
import { settings } from './lib/settings.svelte';
import { keelSettings } from './lib/keel-settings.svelte';

// first thing: the diagnostics log (events only, never data; Settings' "Copy log"); the key is on users' devices
void log.start({ storageKey: 'clavile-log-v1', appName: 'Clavile', version: APP_VERSION });

// no zooming on phones, like an app (user 2026-11-25; with keel/ui/adaptive.css and the viewport; a PC zooms)
preventPinchZoom();

// light or dark (Settings → Appearance, per device; `data-theme` on <html>), set before anything shows
followTheme(() => settings.theme);

// Keel's settings (Updates, the backup file) before the workspace and updates start, which read them
// (desktop: keel-settings.json, which Keel may have changed while the app was closed; never throws)
await keelSettings.load();

// (the installed web app's service worker is registered by `updates.svelte.ts`, started in App)
mount(App, { target: document.getElementById('app')! });
