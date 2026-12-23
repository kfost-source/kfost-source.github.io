// SPDX-License-Identifier: AGPL-3.0-or-later
// A hub inside the page, for the preview of the app on a plain web server. It answers the app's requests the
// way the real hub does, from the same simulated machine, the same checks for designs and the same simulator
// for new projects. Nothing leaves this page and nothing is kept. First written for the website.
import { ndm3Project, simulateNdm3, NDM3_DESCRIPTION, NDM3_NAME, ZONES } from '../server/machines/ndm3.js';
import { isDone, readMachine, requestFor } from '../server/machines/ndm3-requests.js';
import { Invalid, unboundKeys, validateChannels, validateGuide, validateScene } from '../server/schema.js';
import { simulate } from '../server/simulate.js';
import { TIERS } from '../server/templates.js';
import { DEFAULT_SETTINGS } from '../js/catalog.js';

const ID = 'machine', OPENED = Date.now(), BACK = 6 * 3600; // so much history before the visitor came, in seconds
const copy = (v) => structuredClone(v);
const pick = (v) => Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined && x !== null));

/* ---------- the machine ---------- */
export const machine = simulateNdm3();
const past = []; // [time, readings], one a minute
for (let s = BACK; s > 0; s -= 60) { machine.step(60); past.push([OPENED - s * 1000, machine.read()]); }
// Come in while a batch is on its way, so that there is something to see.
for (let i = 0; i < 4000 && !(machine.state().state === 'DELIVER' && machine.state().level > 14); i++) machine.step(10);

const design = ndm3Project();
export const scene = design.scene, channels = validateChannels(design.channels);
const ask = { sentAt: -Infinity, last: null, idleSince: null };
let values = machine.read();
export const reading = () => values;

/* ---------- projects ---------- */
const audit = [{ ts: OPENED - 86_400_000, actor: 'owner', action: 'project_created', detail: `${NDM3_NAME} (tier 3)`, ip: '127.0.0.1' }];
const note = (action, detail) => audit.unshift({ ts: Date.now(), actor: 'owner', action, detail, ip: '127.0.0.1' });
const projects = new Map();
function add({ id, name, description = '', tier = 1, scene: s, channels: c, guide, brief = '', designedBy = null, settings = {}, step = null, touch = null }) {
  const p = { id, name, description, tier, designedBy, settings: { ...copy(DEFAULT_SETTINGS), ...settings }, step, touch, brief, scene: s, channelDefs: c, guide, revision: 1, created: Date.now(), updated: Date.now(), values: {}, log: [], t: 0 };
  for (const ch of c) p.values[ch.key] = ch.initial ?? ch.sim?.initial ?? ch.sim?.base ?? ch.sim?.value ?? (ch.type === 'boolean' ? 0 : ch.kind === 'actuator' ? Math.min(ch.max, Math.max(ch.min, 0)) : (ch.min + ch.max) / 2);
  projects.set(id, p);
  return p;
}
add({ id: ID, name: NDM3_NAME, description: NDM3_DESCRIPTION, tier: 3, scene: validateScene(scene), channels, guide: validateGuide(design.guide), designedBy: 'machine', settings: { units: 'metric' } }).created = OPENED - 86_400_000;
projects.get(ID).updated = OPENED - 3_600_000;

/** Puts a project from the studio into this hub, or finds it again. */
export function adopt({ id, name, about, scene: s, channels: c, tier, ask: brief, step, set }) {
  const key = `s-${id}`;
  if (projects.has(key)) return key;
  const p = add({ id: key, name, description: about, tier, scene: s, channels: c, brief, designedBy: 'Claude', step, touch: set, guide: validateGuide({ title: 'Build guide', summary: '', steps: [] }) });
  // Two days in quarter hours, then the last hour closely.
  const ages = [...Array.from({ length: 188 }, (_, i) => (192 - i) * 900_000), ...Array.from({ length: 90 }, (_, i) => (90 - i) * 40_000)];
  for (const [i, age] of ages.entries()) { step?.(p.values, 1); simulate(c.filter((x) => x.kind === 'actuator' || x.sim), p.values, { t: i - ages.length, dt: 1 }); p.log.push([Date.now() - age, { ...p.values }]); }
  note('project_created', name);
  return key;
}

const row = (p) => ({ id: p.id, name: p.name, description: p.description, tier: p.tier, tierName: TIERS[p.tier], updated: p.updated, sim: true, designedBy: p.designedBy, channels: p.channelDefs.length, objects: p.scene.objects.length, nodes: 0, nodesOnline: 0, links: 0, linksOnline: 0, guideDone: p.guide.steps.filter((s) => s.done).length, guideSteps: p.guide.steps.length });
const stamped = (v, t = Date.now()) => Object.fromEntries(Object.entries(pick(v)).map(([k, x]) => [k, { v: x, t }]));
const full = (p) => ({ ...row(p), created: p.created, settings: p.settings, brief: p.brief, aiControl: false, revision: p.revision, scene: p.scene, channelDefs: p.channelDefs, safe: {}, safeUnknown: false, plantRecords: false, guide: p.guide, nodeList: [], linkList: [], quiet: {}, values: stamped(p.id === ID ? values : p.values) });
const seriesOf = (p) => (p.id === ID ? past : p.log);

function machineView() {
  const m = readMachine(machine.state()), now = { age: 0, sinceLast: performance.now() - ask.sentAt, idle: ask.idleSince === null ? 0 : (performance.now() - ask.idleSince) };
  const why = (wish) => requestFor(m, wish, now).refused || null;
  if (ask.last && ask.last.status !== 'refused' && isDone(m, ask.last)) ask.last.status = 'done';
  return { has: true, linked: true, simulated: true, state: m.state, alarms: m.alarms, unlocked: m.unlocked, last: ask.last,
    zones: m.zones.map((z) => ({ zone: z.zone, name: ZONES[z.zone - 1] || null, on: z.on, kit: z.kit, strength: z.strength, most: Math.min(z.most ?? 0, 3.99), goalRefused: why({ what: 'strength', zone: z.zone, value: 0.5 }), sendRefused: why({ what: 'send', zone: z.zone, hasRoom: true }) })) };
}

/* ---------- time ---------- */
export const speed = { pace: 1 };
let since = 0;
/** Called once a second by the page. */
export function tick(dt = 1) {
  machine.step(dt * speed.pace);
  values = machine.read();
  if (readMachine(machine.state()).state !== 'IDLE') ask.idleSince = null;
  else ask.idleSince ??= performance.now();
  since += dt;
  const minute = since >= 60 / Math.max(1, speed.pace / 4);
  if (minute) { since = 0; past.push([Date.now(), values]); if (past.length > 5000) past.shift(); }
  for (const p of projects.values()) {
    if (p.id === ID) continue;
    p.t += dt;
    if (p.step) { p.step(p.values, dt / 2); p.step(p.values, dt / 2); }
    const own = p.step ? p.channelDefs.filter((c) => c.kind === 'actuator' || c.sim) : p.channelDefs;
    if (own.length) simulate(own, p.values, { t: p.t, dt });
    if (Math.round(p.t) % 10 === 0) p.log.push([Date.now(), { ...p.values }]);
  }
  for (const s of streams) s.say('telemetry', { t: Date.now(), clock: Date.now(), sim: true, v: pick(s.p.id === ID ? values : s.p.values) });
}

const streams = new Set();
export class HubStream {
  static CONNECTING = 0; static OPEN = 1; static CLOSED = 2;
  constructor(path) {
    this.on = {};
    this.readyState = 0;
    this.p = projects.get(path.split('/')[3]);
    setTimeout(() => {
      if (this.readyState === 2) return;
      if (!this.p) { this.readyState = 2; return this.onerror?.(); }
      this.readyState = 1;
      streams.add(this);
      this.say('hello', { clock: Date.now(), sim: true, facts: [this.p.revision, this.p.updated, {}, false, []], values: stamped(this.p.id === ID ? values : this.p.values) });
    }, 30);
  }
  addEventListener(name, fn) { (this.on[name] ||= []).push(fn); }
  say(name, data) { for (const fn of this.on[name] || []) fn({ data: JSON.stringify(data) }); }
  close() { this.readyState = 2; streams.delete(this); }
}

/* ---------- answers ---------- */
class Refused extends Error { constructor(status, code, message) { super(message); Object.assign(this, { status, code }); } }
const HERE = 'This page is a preview with a simulated machine, so that stays off here. It works in your own copy of the app.';
const not = () => { throw new Refused(409, 'preview', HERE); };
const me = { id: 'here', name: 'This device' }, ORIGIN = 'https://hub.example.org';
const safeOf = (c) => (c.type === 'boolean' ? 0 : Math.min(c.max, Math.max(c.min, 0)));
const automation = (p) => ({ doc: { version: 1, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', sensors: {}, limits: {}, programs: [] }, base: `r${p.revision}`, enabled: false, offReason: null, stop: Boolean(p.stop), unsaved: false, broken: false, previewed: false, simulation: true, unprotected: [], outputs: Object.fromEntries(p.channelDefs.filter((c) => c.kind === 'actuator').map((c) => [c.key, { safe: safeOf(c), by: null, reason: null, name: null, automatic: false, manualLeftMs: null, todayMs: 0, refused: null }])), faults: {}, log: [] });

function summary(p, q) {
  const key = q.get('channel'), by = q.get('by') || 'hour', size = by === 'day' ? 86_400_000 : 3_600_000, bins = new Map();
  for (const [t, v] of seriesOf(p)) { const x = v[key]; if (x === undefined || x === null) continue; const b = Math.floor(t / size) * size; (bins.get(b) || bins.set(b, []).get(b)).push(x); }
  return { channel: key, by, source: 'simulation', first: seriesOf(p)[0]?.[0] ?? null, points: [...bins].map(([t, xs]) => [t, xs.reduce((a, b) => a + b, 0) / xs.length, Math.min(...xs), Math.max(...xs), xs.length * 60_000]) };
}
function history(p, q) {
  const key = q.get('channel'), from = q.get('from') ? Number(q.get('from')) : Date.now() - Number(q.get('minutes') || 60) * 60_000, to = Number(q.get('to') || Infinity);
  return { channel: key, source: 'simulation', points: seriesOf(p).filter(([t, v]) => t >= from && t <= to && v[key] !== undefined && v[key] !== null).map(([t, v]) => [t, v[key]]) };
}

function answer(method, path, q, body) {
  const [, , top, id, what, more] = path.split('/');
  if (method === 'GET') {
    if (path === '/api/state') return { setupRequired: false, authenticated: true, csrf: 'preview', username: 'owner', device: me, sudo: true, origin: ORIGIN, secure: true, version: '1.0.0', signIn: 'preview', lastUse: Date.now(), idleMs: 1209600000, endsAt: Date.now() + 1209600000, shell: 'preview' };
    if (path === '/api/projects') return { projects: [...projects.values()].map(row) };
    if (path === '/api/alerts') return { open: [] };
    if (path === '/api/alerts/history') return { alerts: [], more: false };
    if (path === '/api/ai/connections') return { mcpUrl: `${ORIGIN}/mcp`, address: null, pairingUntil: 0, pairingAgent: null, scopes: ['read', 'design', 'control'], tokens: [] };
    if (path === '/api/ai/assistant') return { available: false, providers: [] };
    if (path === '/api/online') return { origin: ORIGIN, address: null, port: 443, control: [] };
    if (path === '/api/backups') return { backups: [], job: null, ready: null };
    if (path === '/api/security') return { devices: [{ ...me, status: 'trusted', created: OPENED - 86_400_000, lastSeen: Date.now(), ip: '127.0.0.1', ua: 'unknown', current: true }], sessions: [{ id: 'preview', deviceId: me.id, created: OPENED, lastSeen: Date.now(), ip: '127.0.0.1', current: true }], recoveryLeft: 10, audit, posture: { https: true, loopback: false, origin: ORIGIN, trustProxy: false, idleMinutes: 20160, maxDays: 14 } };
  }
  if (top !== 'projects') return not();
  if (!id && method === 'POST') {
    if (body.start) return not();
    const name = String(body.name || '').trim().slice(0, 80);
    if (!name) throw new Refused(400, 'bad_request', 'Give the project a name.');
    if (projects.size >= 12) throw new Refused(409, 'full', 'That is enough for this page. Reload it to start again.');
    const p = add({ id: `p${projects.size}${Date.now().toString(36)}`, name, description: String(body.description || '').slice(0, 600), tier: Number(body.tier) || 1, brief: String(body.brief || ''), settings: { units: 'metric', ...body.settings }, scene: validateScene({ objects: [], links: [] }), channels: [], guide: validateGuide({ title: 'Build guide', summary: '', steps: [] }) });
    note('project_created', `${p.name} (tier ${p.tier})`);
    return { project: full(p) };
  }
  const p = projects.get(id);
  if (!p) throw new Refused(404, 'not_found', 'This project does not exist.');
  if (method === 'GET') {
    if (!what) return { project: full(p), clock: Date.now() };
    if (what === 'machine') return p.id === ID ? machineView() : { has: false, linked: false };
    if (what === 'automation') return automation(p);
    if (what === 'batches') return { batches: [], catalog: [] };
    if (what === 'marks') return { marks: [], more: false, growing: [] };
    if (what === 'history') return history(p, q);
    if (what === 'summary') return summary(p, q);
  }
  if (method === 'POST' && what === 'machine' && more === 'request' && p.id === ID) {
    const wish = body.what === 'strength' ? { what: 'strength', zone: body.zone, value: body.value } : { what: 'send', zone: body.zone, hasRoom: body.hasRoom };
    const { line, refused } = requestFor(readMachine(machine.state()), wish, { age: 0, sinceLast: performance.now() - ask.sentAt, idle: ask.idleSince === null ? 0 : performance.now() - ask.idleSince });
    if (refused) throw new Refused(409, 'machine_refused', refused);
    ask.sentAt = performance.now();
    ask.last = { ...wish, at: Date.now(), status: machine.request(line)?.ok ? 'waiting' : 'refused' };
    note('machine_request', `${p.name}: ${line} (simulated)`);
    return machineView();
  }
  if (method === 'POST' && what === 'stop' && p.id !== ID) {
    p.stop = more !== 'release';
    if (p.stop) for (const c of p.channelDefs) if (c.kind === 'actuator') p.values[c.key] = safeOf(c);
    note(p.stop ? 'emergency_stop' : 'emergency_stop_released', p.name);
    for (const s of streams) if (s.p === p) s.say('telemetry', { t: Date.now(), clock: Date.now(), sim: true, v: pick(p.values) });
    return automation(p);
  }
  if (method === 'POST' && what === 'commands') {
    const c = p.channelDefs.find((x) => x.key === body.channel && x.kind === 'actuator');
    if (!c) throw new Refused(404, 'not_found', 'There is no such output.');
    if (p.stop && Number(body.value) !== safeOf(c)) throw new Refused(409, 'stopped', 'The emergency stop is on. Release it on the Automation tab first.');
    p.values[c.key] = c.type === 'boolean' ? (body.value ? 1 : 0) : Math.min(c.max, Math.max(c.min, Number(body.value)));
    p.touch?.(p.values, c.key);
    for (const s of streams) if (s.p === p) s.say('telemetry', { t: Date.now(), clock: Date.now(), sim: true, v: { [c.key]: p.values[c.key] } });
    return { id: 'c', status: 'acked', source: 'simulation' };
  }
  if (method === 'POST' && what === 'steps') {
    const s = p.guide.steps.find((x) => x.id === more);
    if (s) s.done = body.done === true;
    return { project: full(p) };
  }
  if (method === 'PUT' && what === 'design' && p.id !== ID) {
    const next = { scene: body.scene ? validateScene(body.scene) : p.scene, channels: body.channels ? validateChannels(body.channels) : p.channelDefs, guide: body.guide ? validateGuide(body.guide, p.guide) : p.guide };
    Object.assign(p, { scene: next.scene, channelDefs: next.channels, guide: next.guide, revision: p.revision + 1, updated: Date.now() });
    for (const ch of p.channelDefs) p.values[ch.key] ??= ch.initial ?? ch.sim?.initial ?? ch.sim?.base ?? (ch.type === 'boolean' ? 0 : ch.min);
    note('design_changed', p.name);
    for (const s of streams) if (s.p === p) setTimeout(() => s.say('design', {}), 30);
    const loose = unboundKeys(p.scene, p.channelDefs);
    return { project: full(p), updated: ['scene', 'channels', 'guide'].filter((k) => body[k]), warnings: loose.length ? [`The scene uses signals that do not exist: ${loose.join(', ')}`] : [] };
  }
  if (method === 'PATCH' && !what && p.id !== ID) {
    for (const k of ['name', 'description', 'brief']) if (typeof body[k] === 'string') p[k] = body[k];
    if (body.settings) p.settings = { ...p.settings, ...body.settings };
    p.updated = Date.now();
    return { project: full(p) };
  }
  if (method === 'DELETE' && !what && p.id !== ID) { projects.delete(p.id); note('project_deleted', p.name); return { ok: true }; }
  return not();
}

/** What the app uses instead of the browser's fetch(). */
export async function hubFetch(path, { method = 'GET', body } = {}) {
  await new Promise((r) => setTimeout(r, 4)); // a hub in the same house answers about this fast
  const url = new URL(path, 'http://hub');
  let status = 200, data;
  try {
    data = answer(method, url.pathname, url.searchParams, body ? JSON.parse(body) : {});
  } catch (e) {
    status = e.status || (e instanceof Invalid ? 400 : 500);
    data = { error: e.code || (e instanceof Invalid ? 'invalid' : 'failed'), message: e.message };
    if (status === 500) console.error(e);
  }
  const text = JSON.stringify(data);
  return { ok: status < 300, status, headers: { get: (n) => (n === 'date' ? new Date().toUTCString() : null) }, json: async () => JSON.parse(text) };
}
export { copy };
