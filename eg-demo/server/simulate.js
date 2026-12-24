// SPDX-License-Identifier: AGPL-3.0-or-later
// The hub's own simulator (part of server/telemetry.js).
const MACHINES = {}, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export function simulate(channels, vals, { t, dt, random = Math.random, machines = {} }) {
  const by = new Map(channels.map((c) => [c.key, c]));
  const frac = (key) => {
    const c = by.get(key);
    if (!c || vals[key] === undefined) return 0;
    return c.type === 'boolean' ? (vals[key] ? 1 : 0) : clamp((vals[key] - c.min) / (c.max - c.min), 0, 1);
  };
  const rnd = () => random() - 0.5;
  const read = {}; // a machine is stepped once and then read by every channel that shows one of its signals
  const signals = (name) => { const m = (machines[name] ||= MACHINES[name]()); m.step(dt); return m.read(); };
  // The machines first, so that what follows them does not lag one step behind or find nothing.
  for (const c of [...channels].sort((a, b) => (b.sim?.model === 'machine') - (a.sim?.model === 'machine'))) {
    if (c.kind === 'actuator') continue;
    const s = c.sim || { model: 'noise', base: (c.min + c.max) / 2, amplitude: (c.max - c.min) * 0.03 };
    let v = vals[c.key];
    if (s.model === 'machine') {
      v = (read[s.machine] ??= signals(s.machine))[s.signal];
      if (v === undefined) { // the machine doesn't say, and nobody makes a value up
        delete vals[c.key];
        continue;
      }
    }
    if (s.model === 'constant') v = s.value ?? v;
    else if (s.model === 'noise') {
      const a = s.amplitude ?? 1;
      v += ((s.base ?? v) - v) * Math.min(1, 0.08 * dt) + rnd() * a * 0.35 * Math.sqrt(dt);
    } else if (s.model === 'sine') {
      v = (s.base ?? 0) + (s.amplitude ?? 1) * Math.sin((2 * Math.PI * t) / (s.periodSec ?? 120)) + rnd() * (s.amplitude ?? 1) * 0.02;
    } else if (s.model === 'tank') {
      v += dt * ((s.inflow || 0) - (s.leak || 0) + (s.fillBy ? (s.fillRate || 0) * frac(s.fillBy) : 0) - (s.drainBy ? (s.drainRate || 0) * frac(s.drainBy) : 0));
    } else if (s.model === 'follow') {
      const src = vals[s.source] ?? 0;
      const target = (s.offset || 0) + (s.requires && frac(s.requires) <= 0.001 ? 0 : (s.gain ?? 1) * src);
      v += (target - v) * (s.lag ? 1 - Math.exp(-dt / s.lag) : 1) + rnd() * (s.noise || 0);
    }
    vals[c.key] = c.type === 'boolean' ? (v ? 1 : 0) : clamp(v, c.min, c.max);
  }
}
