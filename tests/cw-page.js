// Not a spec. How the browser specs of /simulators/controller-wiring.html open
// the page, work its bench and read it: controller-wiring.spec.js for the free
// bench, controller-wiring-jobs.spec.js for the jobs.
//
// The page's clock is Playwright's: install() before goto, then pauseAt(), so
// runFor() is the only thing that moves it and every timer the page sets
// fires when the test says. The page's own tick is 500 ms.

const fs = require('node:fs');
const path = require('node:path');
const { expect } = require('@playwright/test');
const { wire } = require('./cw-samples');

const URL_PATH = '/simulators/controller-wiring.html';
const FIXED = Date.parse('2026-12-20T12:00:00Z');

function watchErrors(page) {
    const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    return errors;
}

// The page with its clock stopped. `tree: 'open'` unfolds the site tree, which
// this page folds to a rail by default.
async function open(page, { width = 1366, height = 768, tree = 'shut', theme = 'dark' } = {}) {
    await page.setViewportSize({ width, height });
    await page.addInitScript(([t, th]) => {
        sessionStorage.setItem('cf_tree', t);
        localStorage.setItem('cf_theme', th);
    }, [tree, theme]);
    await page.clock.install({ time: FIXED });
    await page.goto(URL_PATH);
    await page.clock.pauseAt(FIXED + 10000);
    await page.evaluate(() => document.fonts.ready);
}

const load = (page, key) => page.selectOption('#cw-panel', key);
const pin = (page, node, term) => page.locator(`.cw-pin[data-node="${node}"][data-term="${term}"]`);
async function land(page, a, b) {
    await pin(page, ...a).click();
    await pin(page, ...b).click();
}
// Adds a device by its key and returns the id the page gave its card.
async function add(page, type) {
    const ids = () => page.locator('.cw-dev').evaluateAll((els) => els.map((el) => el.dataset.node));
    const before = await ids();
    await page.click(`[data-device="${type}"]`);
    return (await ids()).find((id) => !before.includes(id));
}
const card = (page, type) => page.locator(`.cw-dev[data-type="${type}"]`);
const cardOf = (page, id) => page.locator(`.cw-dev[data-node="${id}"]`);
const cap = (page, type) => card(page, type).locator('[data-cap]');
const readout = (page, id) => page.locator(`[data-readout="${id}"]`);
const faults = (page) => page.evaluate(() => {
    const box = document.getElementById('cw-faults');
    return {
        head: document.getElementById('cw-faults-head').textContent,
        edge: ['bad', 'warn', 'off'].filter((k) => box.classList.contains('cw-faults--' + k)),
        lines: Array.from(box.querySelectorAll('li'), (li) => li.textContent),
    };
});
const listed = (page) => page.locator('#cw-panel').evaluate((el) => el.selectedOptions[0].textContent);

// Boxes: { name, left, right, top, bottom }.
const boxes = (page, selector) => page.locator(selector).evaluateAll((els) => els.map((el) => {
    const r = el.getBoundingClientRect();
    const name = el.dataset.node || el.id || el.classList[0] || el.textContent.trim().slice(0, 24);
    return { name, left: r.left, right: r.right, top: r.top, bottom: r.bottom };
}));
const overlap = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5
    && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
function overlaps(list) {
    const found = [];
    list.forEach((a, i) => list.slice(i + 1).forEach((b) => { if (overlap(a, b)) found.push([a.name, b.name]); }));
    return found;
}

// ── wires ───────────────────────────────────────────────────────────

// The id the page gives device n ('Dn') of a panel it puts on the rails itself.
const cardId = (devices, n) => 'p' + n.slice(1) + '-' + devices[+n.slice(1)].type;

// 'M x y V y H x …' back into corner points.
function corners(d) {
    const points = [];
    for (const [, op, rest] of d.matchAll(/([MVH])([^MVH]*)/g)) {
        const n = rest.trim().split(/\s+/).map(Number);
        const [x, y] = points[points.length - 1] || [];
        points.push(op === 'M' ? n : op === 'V' ? [x, n[0]] : [n[0], y]);
    }
    return points;
}

// The bench as drawn: each wire's corner points and each pin's centre, in the
// bench's own px (the frame zooms the page on a wide screen).
const drawn = (page) => page.evaluate(() => {
    const inner = document.getElementById('cw-inner');
    const base = inner.getBoundingClientRect();
    const zoom = inner.currentCSSZoom || 1;
    const pins = {};
    inner.querySelectorAll('.cw-pin').forEach((p) => {
        const r = p.querySelector('.cw-pin-dot').getBoundingClientRect();
        pins[p.dataset.node + '.' + p.dataset.term] =
            [(r.left + r.width / 2 - base.left) / zoom, (r.top + r.height / 2 - base.top) / zoom];
    });
    return { pins, paths: Array.from(inner.querySelectorAll('.cw-wire'), (p) => ({ id: p.dataset.wire, d: p.getAttribute('d') })) };
}).then(({ pins, paths }) => ({ pins, routes: paths.map((p) => ({ id: p.id, points: corners(p.d) })) }));

// Each end against the terminal `panel` lands it on. The page numbers its wires
// in the order they were landed, which is the order of panel.wires: from w0 on a
// sample, from w1 on a bench wired by hand. Wires on one terminal stand side by
// side on it, 6 px apart, 12 px at most: each end is held to its own place. A
// wire whose two ends are nearly in line is drawn as one straight line, and the
// router pulls an end of it over by at most its STRAIGHT, which stays on the dot.
function expectOnPins(routes, pins, panel, at) {
    const want = panel.wires.map(wire);
    const landed = {};
    const inOrder = [...routes].sort((p, q) => p.id.slice(1) - q.id.slice(1));
    expect(inOrder.length, at + ': every wire is drawn').toBe(want.length);
    inOrder.forEach((r, i) => {
        const w = want[i];
        const pull = r.points.every(([x]) => x === r.points[0][0]) ? 4 : 0;
        [[w.a, r.points[0]], [w.b, r.points[r.points.length - 1]]].forEach(([[n, term], end]) => {
            const pinId = (n === 'ctlr' ? n : cardId(panel.devices, n)) + '.' + term;
            (landed[pinId] = landed[pinId] || []).push({ x: end[0], y: end[1], pull });
        });
    });
    for (const pinId of Object.keys(landed)) {
        const ends = landed[pinId].sort((p, q) => p.x - q.x);
        const step = Math.min(6, 12 / Math.max(1, ends.length - 1));
        ends.forEach(({ x, y, pull }, i) => {
            const off = Math.hypot(x - pins[pinId][0] - (i - (ends.length - 1) / 2) * step, y - pins[pinId][1]);
            expect(off, `${at}: an end on ${pinId}`).toBeLessThanOrEqual(1.5 + pull);
        });
    }
}

// ── contrast ────────────────────────────────────────────────────────

// The contrast sweep's own walk, on one part of the page: { fail, unresolved,
// checked, equipment }. Its known-answer test pins the arithmetic. EQUIPMENT is
// what it leaves out.
const SWEEP = fs.readFileSync(path.join(__dirname, 'contrast-sweep.spec.js'), 'utf8');
const [WALK] = /^function walk\([\s\S]*?^\}$/m.exec(SWEEP);
const [, EQUIPMENT] = /^const EQUIPMENT = '([^']+)';$/m.exec(SWEEP);
const sweep = (page, scope) => page.evaluate(`(${WALK})(${JSON.stringify(EQUIPMENT)}, false, ${JSON.stringify(scope)})`);

// The WCAG ratio of two opaque colours, each '#rrggbb' or 'rgb(r, g, b)'.
function ratio(a, b) {
    const [hi, lo] = [a, b].map((c) => {
        const rgb = c.startsWith('#') ? c.slice(1).match(/../g).map((h) => parseInt(h, 16)) : c.match(/\d+/g).map(Number);
        if (rgb.length !== 3) throw new Error('not an opaque colour: ' + c);
        const [r, g, bl] = rgb.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
    }).sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
}

// ── a job ───────────────────────────────────────────────────────────

const kit = (page, job) => page.evaluate((key) => CWProgram.JOBS[key].kit, job);

// Picks a job in the Panel list.
const openJob = (page, job) => load(page, 'job-' + job);

// A landing's wires, run by clicking terminals, on a job as it opened. Returns
// the panel as wired, for expectOnPins().
async function landAll(page, landing) {
    const devices = await kit(page, landing.job);
    const at = ([n, term]) => [n === 'ctlr' ? n : cardId(devices, n), term];
    for (const w of landing.wires.map(wire)) await land(page, at(w.a), at(w.b));
    for (const [ui, mode] of Object.entries(landing.uiMode || {})) await page.selectOption(`.cw-mode[data-ui="${ui}"]`, mode);
    return { devices, wires: landing.wires };
}

module.exports = {
    URL_PATH, watchErrors, open, load, pin, land, add, card, cardOf, cap, readout, faults, listed,
    boxes, overlap, overlaps, cardId, drawn, expectOnPins, EQUIPMENT, sweep, ratio, kit, openJob, landAll,
};
