import { mount } from 'svelte';
import { log } from 'keel/log';
import { APP_VERSION } from 'keel/updates';
import { preventPinchZoom } from 'keel/ui';
import 'keel/ui/base.css';
import 'keel/ui/mobile-first.css';
import './app.css';
import App from './App.svelte';

// first thing: the diagnostics log (events only, never data; Settings' "Copy log"); the key is on users' devices
void log.start({ storageKey: 'clavile-log-v1', appName: 'Clavile', version: APP_VERSION });

// no zooming, like an app (user 2026-11-25; with keel/ui/mobile-first.css and the viewport)
preventPinchZoom();

// (the installed web app's service worker is registered by `updates.svelte.ts`, started in App)
mount(App, { target: document.getElementById('app')! });
