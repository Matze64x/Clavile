/**
 * Updates of the installed web app (Keel's `updates` module): with automatic updates a new version
 * installs in the background and takes over when the app goes to the background; otherwise only
 * after "Update". The choice is per device and Keel's (`keelSettings.updates`).
 */
import { Updates } from 'keel/updates';
import { keelSettings } from './keel-settings.svelte';
import { POLICY_KEY } from './update-key';

export { APP_VERSION } from 'keel/updates';

export const updates = new Updates({
	policyKey: POLICY_KEY,
	isAutomatic: () => keelSettings.updates === 'auto',
	setAutomatic: (auto) => void keelSettings.setUpdates(auto ? 'auto' : 'ask'),
});
