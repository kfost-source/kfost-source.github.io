// SPDX-License-Identifier: AGPL-3.0-or-later
// Starts the preview: the app's own screens, with a hub inside the page in place of one on a server.
import { HubStream, hubFetch, tick } from './hub.js';

const real = globalThis.fetch.bind(globalThis);
globalThis.fetch = (path, how) => (typeof path === 'string' && path.startsWith('/api/') ? hubFetch(path, how) : real(path, how));
globalThis.EventSource = HubStream;

let last = performance.now();
setInterval(() => {
  const now = performance.now(), passed = Math.min(600, (now - last) / 1000); // a hidden page is slowed down, or stands still
  last = now;
  for (let left = passed; left > 0; left -= 5) tick(Math.min(5, left));
}, 1000);

// Straight to the live dashboard, without a sign-in and without any setting up.
if (!location.hash) history.replaceState(null, '', '#/p/machine/dashboard');
await import('../js/app.js');
