import { defineConfig } from '@playwright/test';
import { e2eConfig } from 'keel/test/playwright';

// End-to-end tests against the dev server and the build as published on GitHub Pages (Keel's
// shared setup: servers on 544x, Firefox and iPhone, 4 workers locally, E2E_WORKERS overrides).
// Run with: npm run test:e2e (in Docker, as in CI: keel-test-e2e)
export default defineConfig(e2eConfig({ name: 'Clavile', envPrefix: 'CLAVILE', port: 5440 }));
