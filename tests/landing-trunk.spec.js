// The bus on the section landings.
//
// A section landing whose front matter says `trunk: true` is drawn as a
// wiresheet with one bus on it: a daisy chain that passes every card on
// show once, in one side and out the other, and ends in an end-of-line
// resistor at each end. _includes/frame-trunk.njk writes the element,
// layouts/page.njk marks the body `wk-has-trunk` and loads
// scripts/frame-bus.js (the `trunkScript` of the landing's FRAME_KINDS
// row), which draws the wire; frame.css, THE TRUNK, and landings.css
// part 6 style it. The home page's trunk is a different drawing of the
// same wire, in CSS alone.
//
// ON lists the landings that have the switch on. To turn another on, add
// `trunk: true` to its front matter and its address to ON. The built pages
// must agree with ON, and the drawing tests walk those landings.
//
// HOW A DRAWING IS JUDGED. readBus() takes what is DRAWN (the wire's path
// through the picture's own screen matrix, the terminals' path, the end
// marks' boxes) and the boxes of the cards on show, each from the page and
// neither from the script's own list. judge() then asks of them what a
// controls tech asks of a trunk drawing:
//   - the wire is a set of runs, one more than the cards; each run ends
//     level on one side of exactly one card and the next starts level on
//     that card's other side, so every card is passed through once;
//   - no card is on the chain twice and none on show is off it;
//   - the first run starts at the foot of the upper end mark and the last
//     ends at the head of the lower one: two free ends, both terminated,
//     and two end-of-line glyphs on show in <main>, no more;
//   - no two runs touch, no run touches itself and none doubles back, so
//     there is no tee, no stub, no crossing and no way back to the start;
//   - the cards come in the order of a serpentine over their own boxes:
//     row by row from the top, each row the other way;
//   - a terminal stands on each side of each card where the wire lands,
//     bulging away from the card;
//   - nothing drawn (a run at its drawn width, a turn, a terminal, an end
//     mark) lies over a card's box or over anything else <main> holds, and
//     all of it is inside <main> and inside the window; the page does not
//     scroll sideways.
//
// What this file holds:
//    1. only the ON landings and home have the element and body class.
//       Only the ON landings load the bus script;
//    2. the drawing is a correct daisy chain in both themes, in the home
//       page's wire: its colour, its line weight, its junction dot (a
//       terminal is half of one) and its end-of-line glyph;
//    3. it stays one after each filter key and after All again, which
//       gives the first drawing back; a key in the address is drawn on
//       load; one card alone is a chain; no card at all draws nothing and
//       throws nothing, and the bus comes back with the cards;
//    4. it stays one in a window dragged through every number of columns
//       and back with no reload, across the wide-screen scale, and with
//       the tree folded and opened;
//    5. the phone: one column, no sideways scroll;
//    6. decoration: aria-hidden, no text, nothing that takes focus, no
//       pointer, not printed;
//    7. it moves nothing: every box in <main>, and the footer, stand where
//       they do when the script never loads;
//    8. it paints nothing inside a card: a card's pixels are the same with
//       the bus drawn and with it hidden, and a card's focus ring is
//       painted over the wire where the two meet;
//    9. it is idle: no timer, no animation frame, no animation; the script
//       does not run while the layout stands still, and does when a key
//       changes it;
//   10. with scripts off a landing shows no bus at all: no wire, no end
//       mark, and the same pixels as the page without the element;
//   11. the home page keeps its own trunk.
'use strict';

const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');

const LANDINGS = ['/guides/', '/tools/', '/simulators/', '/education/', '/practice/'];
const ON = ['/guides/', '/tools/', '/simulators/', '/education/', '/practice/'];
const HUB = '/bacnet/';

const LAPTOP = { width: 1366, height: 768 };
const PHONE = { width: 390, height: 844 };

// The script draws from a ResizeObserver, which reports in the frame after
// the layout changed: two frames on, the drawing is the layout's.
function settle(page) {
    return page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
}

// The tree's state the way a visitor's choice is kept (sessionStorage
// cf_tree, read by head.njk before the first paint), so "open" and "shut"
// do not depend on the window's width. Without one the tree folds itself
// under 1280 px, as it does on a first visit.
async function open(page, url, viewport, tree) {
    await page.setViewportSize(viewport);
    if (tree) {
        await page.addInitScript((t) => { try { sessionStorage.setItem('cf_tree', t); } catch (e) { /* no storage */ } }, tree);
    }
    await page.goto(url);
    await page.evaluate(() => document.fonts.ready);
    await settle(page);
}

// What is drawn and what it is drawn around, in window px.
function readBus() {
    const main = document.querySelector('main');
    const layer = main.querySelector(':scope > .wk-trunk');
    const box = (el) => { const b = el.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom }; };
    const shown = (el) => el.getClientRects().length > 0;
    const zoom = main.currentCSSZoom || 1;
    const seen = {
        hasLayer: !!layer, hasPicture: false, drawn: false, zoom,
        cards: [], content: [], runs: [], terminals: [], terminalsRest: '', marks: [], glyphsInMain: 0,
        main: box(main), windowW: document.documentElement.clientWidth, scrollW: document.documentElement.scrollWidth,
    };
    main.querySelectorAll('.nav-card').forEach((card) => {
        if (shown(card)) seen.cards.push(Object.assign(box(card), { href: card.getAttribute('href') }));
    });
    // everything else <main> holds: each thing on show that has no card inside it
    const walk = (el) => {
        Array.from(el.children).forEach((child) => {
            if (child === layer || !shown(child) || child.matches('.nav-card')) return;
            if (child.querySelector('.nav-card')) walk(child);
            else seen.content.push(Object.assign(box(child), { what: child.tagName.toLowerCase() + '.' + (child.getAttribute('class') || '') }));
        });
    };
    walk(main);
    if (!layer) return seen;
    seen.drawn = layer.classList.contains('is-drawn');
    const glyph = layer.querySelector(':scope > svg.wk-i');
    const glyphMarkup = glyph ? glyph.innerHTML : null;
    main.querySelectorAll('svg').forEach((svg) => { if (shown(svg) && svg.innerHTML === glyphMarkup) seen.glyphsInMain++; });
    layer.querySelectorAll(':scope > svg.wk-i').forEach((mark) => {
        if (!shown(mark)) return;
        // the mark's box, and the box of its ink: the glyph's path at its drawn width
        const ink = box(mark.querySelector('path'));
        const half = parseFloat(getComputedStyle(mark.querySelector('path')).strokeWidth) * zoom / 2;
        seen.marks.push(Object.assign(box(mark), { ink: { l: ink.l - half, t: ink.t - half, r: ink.r + half, b: ink.b + half } }));
    });
    const picture = layer.querySelector(':scope > svg.wk-bus');
    seen.hasPicture = !!picture;
    if (!picture) return seen;
    const m = picture.getScreenCTM();
    const at = (x, y) => ({ x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f });
    const wire = picture.querySelector('.wk-bus-line');
    (wire.getAttribute('d') || '').split('M').filter(Boolean).forEach((run) => {
        seen.runs.push(run.split('L').map((p) => { const xy = p.trim().split(/[ ,]+/).map(Number); return at(xy[0], xy[1]); }));
    });
    // a terminal is a half disc: from its top, round one side, to its foot, and closed
    const terminals = picture.querySelector('.wk-bus-term');
    const dots = terminals.getAttribute('d') || '';
    const half = /M([-\d.]+) ([-\d.]+)A([-\d.]+) ([-\d.]+) 0 0 ([01]) ([-\d.]+) ([-\d.]+)Z/g;
    let hit;
    while ((hit = half.exec(dots))) {
        const top = at(Number(hit[1]), Number(hit[2]));
        const foot = at(Number(hit[6]), Number(hit[7]));
        // Ask the browser which half of the disc contains ink, in the path's own coordinates.
        const y = (Number(hit[2]) + Number(hit[7])) / 2;
        const offset = (Number(hit[7]) - Number(hit[2])) / 4;
        const filled = dx => terminals.isPointInFill(new DOMPoint(Number(hit[1]) + dx, y));
        seen.terminals.push({
            x: top.x, y: (top.y + foot.y) / 2, r: (foot.y - top.y) / 2,
            side: hit[5] === '1' ? 1 : -1, flat: Math.abs(top.x - foot.x) < 0.01,
            left: filled(-offset), right: filled(offset),
        });
    }
    seen.terminalsRest = dots.replace(half, '').trim();
    const style = getComputedStyle(wire);
    seen.wire = { colour: style.stroke, width: parseFloat(style.strokeWidth), fill: style.fill };
    seen.terminalFill = getComputedStyle(picture.querySelector('.wk-bus-term')).fill;
    return seen;
}

// The faults in a drawing readBus() took: none means a correct daisy chain.
function judge(g) {
    const faults = [];
    const MEET = 0.75;                                 // px: a drawn point is on an edge
    const SHARE = 0.3;                                 // px: two boxes that only touch
    const near = (a, b) => Math.abs(a - b) <= MEET;
    const z = g.zoom || 1;
    if (!g.hasLayer || !g.hasPicture) return ['no bus element, or no picture in it'];
    if (!g.cards.length) {
        if (g.runs.length || g.marks.length || g.terminals.length || g.drawn) faults.push('no card on show, yet something is drawn');
        return faults;
    }
    if (!g.drawn) faults.push('cards on show and no bus drawn');
    if (g.marks.length !== 2) faults.push(`end marks on show in the element: ${g.marks.length}`);
    if (g.glyphsInMain !== 2) faults.push(`end-of-line glyphs on show in <main>: ${g.glyphsInMain}`);
    if (g.runs.length !== g.cards.length + 1) faults.push(`runs ${g.runs.length}, cards ${g.cards.length}`);
    if (faults.length) return faults;

    // every piece of a run is level or plumb, has a length, and turns a corner from the piece before it
    const pieces = [];
    g.runs.forEach((run, i) => {
        if (run.length < 2) faults.push(`run ${i} has no length`);
        for (let k = 0; k + 1 < run.length; k++) {
            const a = run[k];
            const b = run[k + 1];
            const plumb = near(a.x, b.x);
            if (!plumb && !near(a.y, b.y)) faults.push(`run ${i}: a slanted piece`);
            if (plumb && near(a.y, b.y)) faults.push(`run ${i}: a piece with no length`);
            if (k > 0 && pieces[pieces.length - 1].plumb === plumb) faults.push(`run ${i}: two pieces in a row run the same way, a wire doubled back on itself or jointed for nothing`);
            pieces.push({ i, k, a, b, plumb });
        }
    });
    if (faults.length) return faults;

    // the chain: a run ends on one side of one card, the next starts on that card's other side
    const sideOf = (p) => g.cards.map((c, idx) => {
        if (!(p.y > c.t && p.y < c.b)) return null;
        if (near(p.x, c.l)) return { idx, side: -1 };
        if (near(p.x, c.r)) return { idx, side: 1 };
        return null;
    }).filter(Boolean);
    const order = [];
    for (let i = 0; i + 1 < g.runs.length; i++) {
        const run = g.runs[i];
        const next = g.runs[i + 1];
        const end = run[run.length - 1];
        const start = next[0];
        const a = sideOf(end);
        const b = sideOf(start);
        if (a.length !== 1 || b.length !== 1) { faults.push(`run ${i} into run ${i + 1}: an end is not on one side of exactly one card (${a.length}, ${b.length})`); continue; }
        if (a[0].idx !== b[0].idx) faults.push(`run ${i} ends on one card and run ${i + 1} starts on another`);
        if (a[0].side === b[0].side) faults.push(`card ${a[0].idx}: the wire comes in and goes out by the same side`);
        if (!near(end.y, start.y)) faults.push(`card ${a[0].idx}: in and out at different heights`);
        const before = run[run.length - 2];
        if (!near(before.y, end.y) || (a[0].side < 0 ? before.x >= end.x : before.x <= end.x)) faults.push(`run ${i} does not arrive level, from outside its card`);
        const after = next[1];
        if (!near(after.y, start.y) || (b[0].side < 0 ? after.x >= start.x : after.x <= start.x)) faults.push(`run ${i + 1} does not leave level, away from its card`);
        order.push(a[0].idx);
    }
    if (new Set(order).size !== order.length) faults.push('a card is on the chain twice');
    if (new Set(order).size !== g.cards.length) faults.push(`cards on the chain: ${new Set(order).size} of ${g.cards.length}`);

    // the two free ends are the two end marks
    const first = g.runs[0][0];
    const lastRun = g.runs[g.runs.length - 1];
    const last = lastRun[lastRun.length - 1];
    const middle = (m) => (m.l + m.r) / 2;
    if (!(near(first.x, middle(g.marks[0])) && near(first.y, g.marks[0].b))) faults.push('the first run does not start at the foot of the upper end mark');
    if (!(near(last.x, middle(g.marks[1])) && near(last.y, g.marks[1].t))) faults.push('the last run does not end at the head of the lower end mark');
    if (!near(g.runs[0][1].x, first.x) || g.runs[0][1].y <= first.y) faults.push('the first run does not leave its end mark downward');
    if (!near(lastRun[lastRun.length - 2].x, last.x) || lastRun[lastRun.length - 2].y >= last.y) faults.push('the last run does not reach its end mark from above');
    if (sideOf(first).length || sideOf(last).length) faults.push('a free end lies on a card');

    // no tee, no crossing, no loop: two pieces meet only where one follows the other in a run
    const span = (p) => ({ l: Math.min(p.a.x, p.b.x), r: Math.max(p.a.x, p.b.x), t: Math.min(p.a.y, p.b.y), b: Math.max(p.a.y, p.b.y) });
    for (let p = 0; p < pieces.length; p++) {
        for (let q = p + 1; q < pieces.length; q++) {
            const s = pieces[p];
            const u = pieces[q];
            if (s.i === u.i && u.k === s.k + 1) continue;
            const a = span(s);
            const b = span(u);
            if (a.l <= b.r + MEET && b.l <= a.r + MEET && a.t <= b.b + MEET && b.t <= a.b + MEET) faults.push(`runs ${s.i} and ${u.i} touch: a tee, a crossing or a loop`);
        }
    }

    // the order is the serpentine of the cards' own boxes
    const rows = [];
    g.cards.map((c, idx) => ({ c, idx })).sort((a, b) => a.c.t - b.c.t).forEach((e) => {
        const row = rows[rows.length - 1];
        if (row && e.c.t - row.t < 2 * z) row.list.push(e);
        else rows.push({ t: e.c.t, list: [e] });
    });
    const want = [];
    rows.forEach((row, i) => {
        row.list.sort((a, b) => a.c.l - b.c.l);
        (i % 2 ? row.list.slice().reverse() : row.list).forEach((e) => want.push(e.idx));
    });
    if (want.join(',') !== order.join(',')) faults.push(`not row by row, each row the other way: drawn ${order.join(',')}, the cards' boxes say ${want.join(',')}`);

    // terminals: two a card, on its sides, where the wire lands, bulging away from it
    if (g.terminalsRest) faults.push('the terminals\' path holds something that is not a terminal');
    if (g.terminals.length !== 2 * g.cards.length) faults.push(`terminals ${g.terminals.length}, cards ${g.cards.length}`);
    const landings = [];
    g.runs.forEach((run, i) => { if (i > 0) landings.push(run[0]); if (i + 1 < g.runs.length) landings.push(run[run.length - 1]); });
    const meets = (p, t) => near(p.x, t.x) && near(p.y, t.y);
    landings.forEach((p, i) => {
        const count = g.terminals.filter(t => meets(p, t)).length;
        if (count !== 1) faults.push(`wire landing ${i} has ${count} terminals`);
    });
    g.terminals.forEach((t, i) => {
        const on = sideOf(t);
        if (!t.flat) faults.push(`terminal ${i} is not flat against an edge`);
        if (on.length !== 1) { faults.push(`terminal ${i} is not on one side of exactly one card`); return; }
        if (on[0].side !== t.side) faults.push(`terminal ${i} bulges into its card`);
        if (t.left !== (on[0].side < 0) || t.right !== (on[0].side > 0)) faults.push(`terminal ${i} does not fill the outward half`);
        if (!landings.some(p => meets(p, t))) faults.push(`terminal ${i} is not where the wire lands`);
    });

    // nothing drawn lies over a card or over anything else <main> holds; all of it is inside <main> and the window
    const halfWire = (g.wire.width * z) / 2;
    const inked = [];
    pieces.forEach((p) => {
        const s = span(p);
        inked.push({ what: `run ${p.i}`, l: s.l - (p.plumb ? halfWire : 0), r: s.r + (p.plumb ? halfWire : 0), t: s.t - (p.plumb ? 0 : halfWire), b: s.b + (p.plumb ? 0 : halfWire) });
    });
    g.runs.forEach((run, i) => run.slice(1, -1).forEach((p) => inked.push({ what: `a turn of run ${i}`, l: p.x - halfWire, r: p.x + halfWire, t: p.y - halfWire, b: p.y + halfWire })));
    g.terminals.forEach((t, i) => inked.push({ what: `terminal ${i}`, l: t.side > 0 ? t.x : t.x - t.r, r: t.side > 0 ? t.x + t.r : t.x, t: t.y - t.r, b: t.y + t.r }));
    g.marks.forEach((m, i) => {
        inked.push({ what: `end mark ${i}'s box`, l: m.l, r: m.r, t: m.t, b: m.b, boxOnly: true });
        inked.push(Object.assign({ what: `end mark ${i}` }, m.ink));
    });
    const over = (a, b) => a.l < b.r - SHARE && b.l < a.r - SHARE && a.t < b.b - SHARE && b.t < a.b - SHARE;
    inked.forEach((a) => {
        g.cards.forEach((c) => { if (over(a, c)) faults.push(`${a.what} lies over the card ${c.href}`); });
        if (a.boxOnly) return;                         // a mark's empty corners may pass the window's edge; its ink may not
        g.content.forEach((c) => { if (over(a, c)) faults.push(`${a.what} lies over ${c.what}`); });
        if (a.l < g.main.l - SHARE || a.r > g.main.r + SHARE || a.t < g.main.t - SHARE || a.b > g.main.b + SHARE) faults.push(`${a.what} lies outside <main>`);
        if (a.l < -SHARE || a.r > g.windowW + SHARE) faults.push(`${a.what} lies outside the window`);
    });
    if (g.scrollW > g.windowW) faults.push(`the page scrolls sideways (${g.scrollW} > ${g.windowW})`);
    return faults;
}

// The shape of what is on show: how many columns, and how the last row ends.
function shapeOf(g) {
    const rows = [];
    g.cards.slice().sort((a, b) => a.t - b.t).forEach((c) => {
        const row = rows[rows.length - 1];
        if (row && c.t - row.t < 2 * (g.zoom || 1)) row.n++;
        else rows.push({ t: c.t, n: 1 });
    });
    const columns = rows.reduce((most, row) => Math.max(most, row.n), 0);
    return { cards: g.cards.length, rows: rows.length, columns, shortLastRow: rows.length > 1 && rows[rows.length - 1].n < columns };
}

async function faultsOn(page) {
    const g = await page.evaluate(readBus);
    return { g, faults: judge(g) };
}

// The filter keys of the page, as the page lists them (none on a landing without a filter row).
function keysOf(page) {
    return page.evaluate(() => Array.from(document.querySelectorAll('.filter-chip')).map((chip) => chip.dataset.category));
}
async function press(page, key) {
    await page.locator(`.filter-chip[data-category="${key}"]`).click();
    await settle(page);
}

// One still picture: the footer's and the status strip's lamps pulse, and a
// comparison of two pictures must not see that.
function picture(page, options) {
    return page.screenshot(Object.assign({ animations: 'disabled', caret: 'hide' }, options)).then((png) => png.toString('base64'));
}

// The home page's wire: what a landing's bus has to be drawn in.
async function homeWire(page) {
    await open(page, '/', LAPTOP, 'open');
    return page.evaluate(() => {
        const trunk = document.querySelector('main > .wk-trunk');
        const line = getComputedStyle(trunk, '::before');
        const dot = getComputedStyle(document.querySelector('main .section-header'), '::after');
        const glyph = trunk.querySelector('svg.wk-i');
        const box = glyph.getBoundingClientRect();
        const ink = getComputedStyle(glyph.querySelector('path'));
        return {
            colour: line.borderLeftColor, width: parseFloat(line.borderLeftWidth),
            dot: parseFloat(dot.width), dotColour: dot.backgroundColor,
            mark: { glyph: glyph.innerHTML, w: box.width, h: box.height, ink: ink.stroke, inkW: ink.strokeWidth, turn: getComputedStyle(glyph).transform },
        };
    });
}

test.describe('the bus on the section landings', () => {

    test('only the intended built pages have the trunk class, element and bus script', async ({ page }) => {
        const site = path.join(__dirname, '..', '_site');
        const urls = fs.readdirSync(site, { recursive: true })
            .filter(file => file.endsWith('.html'))
            .map(file => '/' + file.split(path.sep).join('/').replace(/(^|\/)index\.html$/, '$1'));
        await page.goto('/');
        const seen = await page.evaluate(async urls => {
            const parser = new DOMParser();
            const found = { marked: [], elements: [], scripts: [] };
            for (const url of urls) {
                const response = await fetch(url);
                if (!response.ok) throw new Error(url + ' returned ' + response.status);
                const doc = parser.parseFromString(await response.text(), 'text/html');
                if (doc.body.classList.contains('wk-has-trunk')) found.marked.push(url);
                doc.querySelectorAll('.wk-trunk').forEach(() => found.elements.push(url));
                doc.querySelectorAll('script[src*="frame-bus"]').forEach(() => found.scripts.push(url));
            }
            return found;
        }, urls.sort());
        const trunks = ['/', ...ON].sort();
        expect(seen).toEqual({ marked: trunks, elements: trunks, scripts: [...ON].sort() });
    });

    test('the element, the body class and the script are on every ON landing, and a topic hub has none of them; the home page has the element and the body class, not the script', async ({ page }) => {
        for (const url of LANDINGS.concat([HUB, '/'])) {
            const on = ON.includes(url);
            await open(page, url, LAPTOP, 'open');
            const seen = await page.evaluate(() => ({
                element: document.querySelectorAll('.wk-trunk').length,
                first: document.querySelector('main').firstElementChild.className,
                marked: document.body.classList.contains('wk-has-trunk'),
                script: document.querySelectorAll('script[src*="frame-bus"]').length,
                picture: document.querySelectorAll('.wk-bus').length,
                pad: getComputedStyle(document.body).getPropertyValue('--page-pad').replace(/\s+/g, ' ').trim(),
            }));
            if (url === '/') {
                // the home page: its own trunk, drawn by CSS, and no script
                expect(seen.element, 'the home page\'s trunk').toBe(1);
                expect(seen.marked, 'the home page: body.wk-has-trunk').toBe(true);
                expect(seen.script, 'the home page does not load the bus script').toBe(0);
                expect(seen.picture, 'the home page has no bus picture').toBe(0);
                continue;
            }
            expect(seen.element, `${url}: the bus element`).toBe(on ? 1 : 0);
            expect(seen.marked, `${url}: body.wk-has-trunk`).toBe(on);
            expect(seen.script, `${url}: the bus script`).toBe(on ? 1 : 0);
            expect(seen.picture, `${url}: the bus picture`).toBe(on ? 1 : 0);
            if (on) {
                expect(seen.first, `${url}: the element is the first child of <main>, and drawn`).toBe('wk-trunk is-drawn');
                expect(seen.pad, `${url}: a page with a bus keeps 20 px of margin`).toContain('clamp(20px');
            } else {
                expect(seen.pad, `${url}: without a bus, the frame's own margin`).toContain('clamp(12px');
            }
        }
    });

    for (const scheme of ['light', 'dark']) {
        test(`a correct daisy chain, in the home page's wire (${scheme})`, async ({ page }) => {
            await page.emulateMedia({ colorScheme: scheme });
            const home = await homeWire(page);
            expect(home.width, 'the home page\'s line weight').toBe(2);
            expect(home.dot, 'the home page\'s junction dot').toBe(8);
            for (const url of ON) {
                await open(page, url, LAPTOP, 'open');
                const { g, faults } = await faultsOn(page);
                expect(faults, `${url} (${scheme})`).toEqual([]);
                expect(g.cards.length, `${url}: cards on show`).toBeGreaterThan(1);
                expect(g.wire.colour, `${url}: the wire's colour`).toBe(home.colour);
                expect(g.wire.width, `${url}: the wire's weight`).toBe(home.width);
                expect(g.wire.fill, `${url}: the wire is a line, not a filled shape`).toBe('none');
                expect(g.terminalFill, `${url}: a terminal's colour`).toBe(home.dotColour);
                for (const t of g.terminals) expect(t.r * 2, `${url}: a terminal is half of the home page's dot`).toBeCloseTo(home.dot, 1);
                const marks = await page.evaluate(() => Array.from(document.querySelectorAll('main > .wk-trunk > svg.wk-i')).map((glyph) => {
                    const box = glyph.getBoundingClientRect();
                    const ink = getComputedStyle(glyph.querySelector('path'));
                    return { glyph: glyph.innerHTML, w: box.width, h: box.height, ink: ink.stroke, inkW: ink.strokeWidth, turn: getComputedStyle(glyph).transform };
                }));
                expect(marks.length, `${url}: end marks`).toBe(2);
                for (const mark of marks) expect(mark, `${url}: an end mark is the home page's`).toEqual(home.mark);
            }
        });
    }

    test('after each filter key, and after All again', async ({ page }) => {
        test.setTimeout(120000);
        for (const url of ON) {
            const shapes = [];
            for (const [viewport, tree] of [[LAPTOP, 'open'], [{ width: 1024, height: 768 }, 'shut'], [{ width: 700, height: 900 }, 'shut'], [PHONE, null]]) {
                await open(page, url, viewport, tree);
                const where = `${url} at ${viewport.width}`;
                const first = await faultsOn(page);
                expect(first.faults, `${where}, as it loads`).toEqual([]);
                const keys = await keysOf(page);
                for (const key of keys.filter((k) => k !== 'all')) {
                    await press(page, key);
                    const { g, faults } = await faultsOn(page);
                    expect(faults, `${where}, key ${key}`).toEqual([]);
                    expect(g.cards.length, `${where}, key ${key}: fewer cards than All`).toBeLessThan(first.g.cards.length);
                    shapes.push(shapeOf(g));
                }
                if (keys.includes('all')) {
                    await press(page, 'all');
                    const again = await faultsOn(page);
                    expect(again.faults, `${where}, All again`).toEqual([]);
                    expect(again.g.runs, `${where}: All again gives the first drawing back`).toEqual(first.g.runs);
                    expect(again.g.marks, `${where}: All again puts the end marks back`).toEqual(first.g.marks);
                }
            }
            // a landing with filter keys has to have been walked through a short last row
            if (shapes.length) expect(shapes.some((s) => s.shortLastRow), `${url}: a key that leaves a short last row was walked`).toBe(true);
        }
    });

    test('a key in the address is drawn on load', async ({ page }) => {
        for (const url of ON) {
            await open(page, url, LAPTOP, 'open');
            const all = (await page.evaluate(readBus)).cards.length;
            const key = (await keysOf(page)).find((k) => k !== 'all');
            if (!key) continue;
            await page.goto('about:blank');
            await open(page, `${url}#${key}`, LAPTOP, 'open');
            const { g, faults } = await faultsOn(page);
            expect(faults, `${url}#${key}`).toEqual([]);
            expect(g.cards.length, `${url}#${key}: the key is on`).toBeLessThan(all);
        }
    });

    test('one card alone is a chain; no card draws nothing and throws nothing', async ({ page }) => {
        const thrown = [];
        page.on('pageerror', (e) => thrown.push(String(e)));
        for (const url of ON) {
            await open(page, url, LAPTOP, 'open');
            const first = await faultsOn(page);
            // hidden the way the landing's own filter hides a card
            await page.evaluate(() => document.querySelectorAll('main .nav-card').forEach((card, i) => { if (i !== 2) card.setAttribute('hidden', ''); }));
            await settle(page);
            const one = await faultsOn(page);
            expect(one.g.cards.length, `${url}: one card on show`).toBe(1);
            expect(one.faults, `${url}: one card`).toEqual([]);
            expect(one.g.runs.length, `${url}: one card has a run in and a run out`).toBe(2);
            await page.evaluate(() => document.querySelectorAll('main .nav-card').forEach((card) => card.setAttribute('hidden', '')));
            await settle(page);
            const none = await faultsOn(page);
            expect(none.g.cards.length, `${url}: no card on show`).toBe(0);
            expect(none.faults, `${url}: no card`).toEqual([]);
            expect(none.g.drawn, `${url}: no card, nothing drawn`).toBe(false);
            expect(none.g.runs.length + none.g.terminals.length + none.g.marks.length, `${url}: no card, no wire, no terminal, no end mark`).toBe(0);
            await page.evaluate(() => document.querySelectorAll('main .nav-card').forEach((card) => card.removeAttribute('hidden')));
            await settle(page);
            const back = await faultsOn(page);
            expect(back.faults, `${url}: the cards back`).toEqual([]);
            expect(back.g.runs, `${url}: the first drawing back`).toEqual(first.g.runs);
        }
        expect(thrown, 'nothing thrown').toEqual([]);
    });

    test('a window dragged through every number of columns, with no reload; the tree folded and opened', async ({ page }) => {
        test.setTimeout(120000);
        const thrown = [];
        page.on('pageerror', (e) => thrown.push(String(e)));
        await page.addInitScript(() => sessionStorage.removeItem('cf_tree'));
        const WIDTHS = [1366, 1920, 1600, 1366, 1280, 1279, 1024, 900, 768, 621, 620, 500, 390, 500, 620, 621, 768, 1024, 1279, 1280, 1366];
        for (const url of ON) {
            await open(page, url, LAPTOP, null);
            const columns = new Set();
            const scales = new Set();
            for (const width of WIDTHS) {
                await page.setViewportSize({ width, height: 800 });
                await settle(page);
                if (width > 620 && width < 1280) {
                    await expect(page.locator('html'), url + ' folds automatically at ' + width).toHaveAttribute('data-tree', 'shut');
                }
                const { g, faults } = await faultsOn(page);
                expect(faults, `${url} dragged to ${width}`).toEqual([]);
                columns.add(shapeOf(g).columns);
                scales.add(g.zoom === 1 ? 'own size' : 'scaled');
            }
            expect(Array.from(columns).sort(), `${url}: the numbers of columns the drag went through`).toEqual([1, 2, 3, 4]);
            expect(Array.from(scales).sort(), `${url}: the drag crossed the wide-screen scale`).toEqual(['own size', 'scaled']);
            // the tree, by its own key
            await page.setViewportSize({ width: 1350, height: 800 });
            await settle(page);
            const before = await faultsOn(page);
            await page.locator('#wk-pane-fold').click();
            await settle(page);
            const folded = await faultsOn(page);
            expect(folded.faults, `${url}: the tree folded`).toEqual([]);
            expect(folded.g.main.l, `${url}: folding the tree moved <main>`).toBeLessThan(before.g.main.l - 100);
            const mainWidth = g => g.main.r - g.main.l;
            expect(mainWidth(folded.g), url + ' folding the tree widens <main>').toBeGreaterThan(mainWidth(before.g));
            const inMain = (g) => g.runs.map((run) => run.map((p) => [Math.round((p.x - g.main.l) * 100) / 100, Math.round((p.y - g.main.t) * 100) / 100]));
            const fresh = await page.context().newPage();
            fresh.on('pageerror', (e) => thrown.push(String(e)));
            await open(fresh, url, { width: 1350, height: 800 }, 'shut');
            const ref = await faultsOn(fresh);
            await fresh.close();
            expect(inMain(folded.g), `${url}: folded with no reload, the drawing a page loaded folded draws`).toEqual(inMain(ref.g));
            await page.locator('#wk-pane-fold').click();
            await settle(page);
            const opened = await faultsOn(page);
            expect(opened.faults, `${url}: the tree opened again`).toEqual([]);
            expect(opened.g.runs, `${url}: the tree opened again gives the drawing back`).toEqual(before.g.runs);
        }
        expect(thrown, 'nothing thrown').toEqual([]);
    });

    test('the phone: one column, no sideways scroll', async ({ page }) => {
        for (const url of ON) {
            await open(page, url, PHONE, null);
            const { g, faults } = await faultsOn(page);
            expect(faults, `${url} at 390`).toEqual([]);
            expect(shapeOf(g).columns, `${url} at 390: columns`).toBe(1);
            expect(g.scrollW, `${url} at 390: no sideways scroll`).toBeLessThanOrEqual(g.windowW);
            // with one column the wire turns down after every card: in the right margin, then in the left
            const turns = g.runs.slice(1, -1).map((run) => (run[1].x > g.windowW / 2 ? 'right' : 'left'));
            expect(turns.length, `${url} at 390: turns between cards`).toBe(g.cards.length - 1);
            turns.forEach((side, i) => expect(side, `${url} at 390: the margin turn ${i} runs in`).toBe(i % 2 ? 'left' : 'right'));
        }
    });

    test('decoration: hidden from assistive tech, no text, no focus, no pointer, not printed', async ({ page }) => {
        for (const url of ON) {
            await open(page, url, LAPTOP, 'open');
            const { g, faults } = await faultsOn(page);
            expect(faults, url).toEqual([]);
            const seen = await page.evaluate((runs) => {
                const layer = document.querySelector('main > .wk-trunk');
                const bus = layer.querySelector('.wk-bus');
                // what a pointer finds at the middle of every piece of the wire that is in the window
                const caught = [];
                let asked = 0;
                runs.forEach((run) => {
                    for (let k = 0; k + 1 < run.length; k++) {
                        const x = (run[k].x + run[k + 1].x) / 2;
                        const y = (run[k].y + run[k + 1].y) / 2;
                        if (y < 0 || y > window.innerHeight) continue;
                        asked++;
                        const under = document.elementFromPoint(x, y);
                        if (under && layer.contains(under)) caught.push(under.tagName);
                    }
                });
                return {
                    hidden: layer.getAttribute('aria-hidden'),
                    busHidden: bus.getAttribute('aria-hidden'),
                    busFocusable: bus.getAttribute('focusable'),
                    text: layer.textContent.trim(),
                    focusable: layer.querySelectorAll('a, button, input, select, textarea, summary, [tabindex], [contenteditable]').length,
                    pointer: getComputedStyle(layer).pointerEvents,
                    wirePointer: getComputedStyle(bus.querySelector('.wk-bus-line')).pointerEvents,
                    asked, caught,
                };
            }, g.runs);
            expect(seen.hidden, `${url}: aria-hidden`).toBe('true');
            expect(seen.busHidden, `${url}: the picture is aria-hidden`).toBe('true');
            expect(seen.busFocusable, `${url}: the picture is not focusable`).toBe('false');
            expect(seen.text, `${url}: no words`).toBe('');
            expect(seen.focusable, `${url}: nothing in it takes focus`).toBe(0);
            expect(seen.asked, `${url}: pieces of the wire in the window`).toBeGreaterThan(4);
            expect(seen.caught, `${url}: a pointer on the wire finds what is under it`).toEqual([]);
            expect(seen.pointer, `${url}: no pointer`).toBe('none');
            expect(seen.wirePointer, `${url}: no pointer on the wire`).toBe('none');
            await page.emulateMedia({ media: 'print' });
            expect(await page.evaluate(() => getComputedStyle(document.querySelector('main > .wk-trunk')).display), `${url}: on paper`).toBe('none');
            expect(await page.evaluate(() => document.querySelector('main > .wk-trunk .wk-bus').getClientRects().length), `${url}: the wire on paper`).toBe(0);
            await page.emulateMedia({ media: 'screen' });
        }
        await open(page, '/', LAPTOP, 'open');
        await page.emulateMedia({ media: 'print' });
        expect(await page.evaluate(() => getComputedStyle(document.querySelector('.wk-trunk')).display), 'the home page\'s trunk on paper').toBe('none');
    });

    test('it moves nothing: every box stands where it does when the script never loads', async ({ page, browser }) => {
        test.setTimeout(120000);
        const boxes = () => {
            const layer = document.querySelector('main > .wk-trunk');
            const list = [];
            document.querySelectorAll('main, main *, footer, footer *').forEach((el) => {
                if (layer.contains(el) && el !== layer) return;
                const b = el.getBoundingClientRect();
                list.push([el.tagName, (el.getAttribute('class') || '').replace(' is-drawn', ''), b.left, b.top, b.width, b.height].join(' '));
            });
            return { list, bus: document.querySelectorAll('.wk-bus').length, scrollH: document.documentElement.scrollHeight, scrollW: document.documentElement.scrollWidth };
        };
        for (const url of ON) {
            for (const viewport of [LAPTOP, PHONE]) {
                await open(page, url, viewport, null);
                const drawn = await page.evaluate(boxes);
                expect(drawn.bus, `${url}: the bus is drawn`).toBe(1);
                const context = await browser.newContext({ viewport });
                const bare = await context.newPage();
                await bare.route('**/scripts/frame-bus.js*', (route) => route.abort());
                await bare.goto(new URL(url, page.url()).href);
                await bare.evaluate(() => document.fonts.ready);
                await settle(bare);
                const without = await bare.evaluate(boxes);
                await context.close();
                expect(without.bus, `${url}: the script was kept out`).toBe(0);
                expect(drawn.list.length, `${url} at ${viewport.width}: boxes read`).toBeGreaterThan(40);
                expect(drawn.list, `${url} at ${viewport.width}: every box where it stands without the script`).toEqual(without.list);
                expect([drawn.scrollW, drawn.scrollH], `${url} at ${viewport.width}: the page's own size`).toEqual([without.scrollW, without.scrollH]);
            }
        }
    });

    test('it paints nothing inside a card, and a card\'s focus ring is painted over the wire', async ({ page }) => {
        test.setTimeout(120000);
        // the first card brought to the middle of the window, clear of the frame's strips, with no glide
        const firstCardToMiddle = async () => {
            await page.evaluate(() => document.querySelector('main .nav-card').scrollIntoView({ block: 'center', behavior: 'instant' }));
            await settle(page);
        };
        for (const url of ON) {
            for (const viewport of [LAPTOP, PHONE]) {
                await open(page, url, viewport, null);
                await firstCardToMiddle();
                const { g, faults } = await faultsOn(page);
                expect(faults, url).toEqual([]);
                // the cards in the window, each cut to the whole pixels inside its own box, between the frame's strips
                const top = 110;
                const foot = viewport.height - 40;
                const clips = g.cards.filter((c) => c.b > top + 20 && c.t < foot - 20).slice(0, 6).map((c) => ({
                    x: Math.ceil(c.l), y: Math.ceil(Math.max(c.t, top)), width: Math.floor(c.r) - Math.ceil(c.l),
                    height: Math.floor(Math.min(c.b, foot)) - Math.ceil(Math.max(c.t, top)),
                }));
                expect(clips.length, `${url} at ${viewport.width}: cards in the window`).toBeGreaterThan(0);
                const cut = async () => { const list = []; for (const clip of clips) list.push(await picture(page, { clip })); return list; };
                const drawn = await cut();
                const drawnWindow = await picture(page);
                await page.addStyleTag({ content: 'main > .wk-trunk { visibility: hidden !important; }' });
                const hidden = await cut();
                const hiddenWindow = await picture(page);
                expect(drawnWindow === hiddenWindow, `${url} at ${viewport.width}: hiding the bus changes the window's picture, so the bus was in it`).toBe(false);
                drawn.forEach((shot, i) => expect(shot === hidden[i], `${url} at ${viewport.width}: card ${i}'s own pixels, with the bus and without`).toBe(true));
            }
            // The focus ring stands 2 px off a card, so it crosses the terminal on the card's side and the wire behind
            // it. One pixel there, in the ring, is compared with one further down the same ring, clear of the wire.
            await open(page, url, LAPTOP, 'open');
            await firstCardToMiddle();
            const before = await faultsOn(page);
            await page.locator('main .nav-card').first().focus();
            await settle(page);
            const ring = await page.evaluate(() => {
                const card = document.querySelector('main .nav-card');
                const style = getComputedStyle(card);
                return { focused: document.activeElement === card, seen: card.matches(':focus-visible'), width: parseFloat(style.outlineWidth), offset: parseFloat(style.outlineOffset), style: style.outlineStyle };
            });
            expect(ring, `${url}: the first card's focus ring`).toEqual({ focused: true, seen: true, width: 2, offset: 2, style: 'solid' });
            const { g } = await faultsOn(page);
            expect(g.runs[0], `${url}: taking focus moved nothing`).toEqual(before.g.runs[0]);
            const land = g.runs[0][g.runs[0].length - 1];          // where the wire meets the first card's left side
            const onWire = { x: Math.round(land.x) - 3, y: Math.round(land.y), width: 1, height: 1 };
            const offWire = { x: onWire.x, y: onWire.y + 60, width: 1, height: 1 };
            const ringOnWire = await picture(page, { clip: onWire });
            const ringOffWire = await picture(page, { clip: offWire });
            await page.evaluate(() => document.activeElement.blur());
            await settle(page);
            const wireBare = await picture(page, { clip: onWire });
            const canvasBare = await picture(page, { clip: offWire });
            expect(wireBare === canvasBare, `${url}: with no ring, the pixel on the wire differs from the canvas beside the card`).toBe(false);
            expect(ringOffWire === canvasBare, `${url}: the ring is drawn at that pixel`).toBe(false);
            expect(ringOnWire === ringOffWire, `${url}: where the ring crosses the wire, the pixel is the ring's`).toBe(true);
        }
    });

    test('idle: no timer, no animation frame, no animation; the script runs only when the layout changes', async ({ page }) => {
        test.setTimeout(120000);
        // the source, less its comments
        const source = fs.readFileSync(path.join(__dirname, '..', 'html', 'scripts', 'frame-bus.js'), 'utf8')
            .split('\n').filter((line) => !/^\s*\/\//.test(line)).join('\n').replace(/\s\/\/ .*$/gm, '');
        expect(source.length, 'the script was read').toBeGreaterThan(500);
        for (const word of ['setTimeout', 'setInterval', 'requestAnimationFrame', '.animate(', 'transition', 'animation']) {
            expect(source.includes(word), `the script's code names ${word}`).toBe(false);
        }
        expect(source.includes('ResizeObserver'), 'the script watches the layout').toBe(true);
        // the running page: count what the script asks of the browser, told by the caller's file
        await page.addInitScript(() => {
            window.__bus = { timers: 0, frames: 0, animations: 0, reads: 0, writes: 0 };
            const mine = () => /frame-bus\.js/.test(new Error().stack || '');
            const count = (host, name, key) => {
                const real = host[name];
                host[name] = function (...args) { if (mine()) window.__bus[key]++; return real.apply(this, args); };
            };
            count(window, 'setTimeout', 'timers');
            count(window, 'setInterval', 'timers');
            count(window, 'requestAnimationFrame', 'frames');
            count(Element.prototype, 'animate', 'animations');
            count(Element.prototype, 'getBoundingClientRect', 'reads');
            document.addEventListener('DOMContentLoaded', () => {
                const layer = document.querySelector('main > .wk-trunk');
                if (layer) new MutationObserver((list) => { window.__bus.writes += list.length; }).observe(layer, { attributes: true, subtree: true, childList: true });
            });
        });
        for (const url of ON) {
            await open(page, url, LAPTOP, 'open');
            await page.waitForTimeout(400);
            const loaded = await page.evaluate(() => Object.assign({}, window.__bus));
            expect(loaded.reads, `${url}: the probe sees the script measure as it draws`).toBeGreaterThan(0);
            await page.evaluate(() => { window.__bus.reads = 0; window.__bus.writes = 0; });
            await page.waitForTimeout(1500);
            const still = await page.evaluate(() => Object.assign({}, window.__bus));
            expect(still.reads, `${url}: measurements the script made while nothing changed`).toBe(0);
            expect(still.writes, `${url}: changes made to the bus while nothing changed`).toBe(0);
            const key = (await keysOf(page)).find((k) => k !== 'all');
            if (key) {
                await press(page, key);
                const after = await page.evaluate(() => Object.assign({}, window.__bus));
                expect(after.reads, `${url}: the script measured again after key ${key}`).toBeGreaterThan(0);
                expect(after.writes, `${url}: the bus was drawn again after key ${key}`).toBeGreaterThan(0);
            }
            const end = await page.evaluate(() => Object.assign({}, window.__bus));
            expect([end.timers, end.frames, end.animations], `${url}: timers, animation frames and animations the script asked for`).toEqual([0, 0, 0]);
            const motion = await page.evaluate(() => Array.from(document.querySelectorAll('main > .wk-trunk, main > .wk-trunk *')).map((el) => {
                const style = getComputedStyle(el);
                return [style.animationName, style.transitionDuration].join(' ');
            }));
            expect(Array.from(new Set(motion)), `${url}: no animation and no transition on any part of the bus`).toEqual(['none 0s']);
        }
    });

    test('with scripts off a landing shows no bus at all', async ({ browser, baseURL }) => {
        test.setTimeout(120000);
        for (const url of ON) {
            for (const viewport of [LAPTOP, PHONE]) {
                const context = await browser.newContext({ javaScriptEnabled: false, viewport, baseURL });
                const page = await context.newPage();
                await page.goto(url);
                await page.evaluate(() => document.fonts.ready);
                const where = `${url} at ${viewport.width}, scripts off`;
                await expect(page.locator('main > .wk-trunk'), `${where}: the element is in the page`).toHaveCount(1);
                await expect(page.locator('main .wk-bus'), `${where}: no wire`).toHaveCount(0);
                await expect(page.locator('main > .wk-trunk > svg.wk-i'), `${where}: the two end marks are in the markup`).toHaveCount(2);
                for (const mark of await page.locator('main > .wk-trunk > svg.wk-i').all()) await expect(mark, `${where}: an end mark is not shown`).toBeHidden();
                await expect(page.locator('main .nav-card').first(), `${where}: the cards are there`).toBeVisible();
                // nothing of the bus is painted: the page's pixels with the element, and with it taken out of the picture
                const withElement = await picture(page, { fullPage: true });
                await page.evaluate(() => { document.querySelector('main > .wk-trunk').style.display = 'none'; });
                expect(await page.evaluate(() => document.querySelector('main > .wk-trunk').getClientRects().length), `${where}: the element is out of the picture`).toBe(0);
                const withoutElement = await picture(page, { fullPage: true });
                expect(withElement === withoutElement, `${where}: the element paints nothing`).toBe(true);
                await context.close();
            }
        }
    });

    test('the home page keeps its own trunk: a line down the left margin, a mark at each end, its caption', async ({ page }) => {
        for (const viewport of [LAPTOP, PHONE]) {
            await open(page, '/', viewport, viewport === LAPTOP ? 'open' : null);
            const seen = await page.evaluate(() => {
                const main = document.querySelector('main');
                const trunk = main.querySelector(':scope > .wk-trunk');
                const frame = main.getBoundingClientRect();
                const at = (el) => { const b = el.getBoundingClientRect(); return { l: b.left - frame.left, t: b.top - frame.top, b: b.bottom - frame.top, w: b.width }; };
                const line = getComputedStyle(trunk, '::before');
                return {
                    trunk: at(trunk), marks: Array.from(trunk.querySelectorAll(':scope > svg.wk-i')).map(at),
                    pad: parseFloat(getComputedStyle(main).paddingLeft), mainH: frame.height,
                    line: [line.borderLeftWidth, line.left, line.top, line.bottom, line.position].join(' '),
                    caption: trunk.querySelector('span') ? trunk.querySelector('span').textContent.trim() : '',
                    classes: trunk.className,
                };
            });
            const where = `the home page at ${viewport.width}`;
            expect(seen.classes, `${where}: no script has drawn into it`).toBe('wk-trunk');
            expect(seen.trunk.w, `${where}: the trunk is 16 px wide`).toBe(16);
            expect(seen.trunk.l, `${where}: where the trunk stands`).toBeCloseTo(viewport === PHONE ? 0 : seen.pad - 18, 1);
            expect(seen.trunk.t, `${where}: it starts above <main>`).toBeCloseTo(-22, 1);
            expect(seen.trunk.b, `${where}: it ends above <main>'s foot`).toBeCloseTo(seen.mainH - 26, 1);
            expect(seen.line, `${where}: the line`).toBe('2px 7px 16px 16px absolute');
            expect(seen.marks.length, `${where}: end marks`).toBe(2);
            expect(seen.marks[0].t, `${where}: the upper mark at the trunk's head`).toBeCloseTo(seen.trunk.t, 1);
            expect(seen.marks[0].l, `${where}: the upper mark on the trunk`).toBeCloseTo(seen.trunk.l, 1);
            expect(seen.marks[1].b, `${where}: the lower mark at the trunk's foot`).toBeCloseTo(seen.trunk.b, 1);
            expect(seen.caption.length, `${where}: the caption`).toBeGreaterThan(0);
        }
    });
});
