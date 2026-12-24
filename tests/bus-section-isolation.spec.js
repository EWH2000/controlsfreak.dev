// The built page /education/bus-section-isolation.html — the lesson a
// reader PLAYS. This file is where the game is tested.
//
// WHY A FILE OF ITS OWN: the page is a LISTED lesson (a `canonical`, in
// the sitemap, the search index, the Education tree and
// educationSequence.js), so it is in tests/pages.js, and smoke.spec.js,
// responsive.spec.js and contrast-sweep.spec.js walk it like every other
// page: a load and console check, an overflow check at 375px and the
// blocking contrast sweep in both themes. Those sweeps see the page as it
// loads, though, with the opening job on screen. Everything the game can
// get into after a click — every job, every status, every mark, every
// width it is drawn at — is only reached here. The page's listed state is
// pinned in the first block below: one clean canonical, the structured
// data head.njk emits for a lesson, its place in the sitemap, the search
// index, the manifest and the tree, and the pages that link to it.
//
// WHAT THE GAME TESTS LEAN ON. The rules live in
// /scripts/bus-isolation-engine.js and are proven in
// bus-isolation-engine.spec.js, against an oracle written from the model.
// This file proves the other half: that the PAGE draws what the engine
// says and nothing else. Each played job runs a second copy of the engine
// here in Node (the MIRROR), feeds it the same picks, and compares the
// page to it after every click — every controller's status word, mark,
// classes and accessible name, the count, the four report rows, the
// feedback sentence, and the trunk marks: not how many there are but WHICH
// two controllers each one is drawn between, measured off the screen as the
// two rooms whose shared wall the mark sits on.
//
// THE PLAN. The page draws the floor as a plan: rooms round a corridor
// loop, a core in the middle, the supervisor or router in the electrical
// room. The room numbers walk the ring, so 201 and 216 share a wall, and
// they are the two ends of the trunk, which never joins them. Two of the
// engine's sentences on the no-layout job say exactly that ("On the plan
// 201 is next to 216, but the trunk does not join them"), so the block
// "the floor plan" below pins it on the drawn page, at both layouts and
// for both ends: every pair of consecutive rooms shares a wall and its own
// link, 201 and 216 share a wall and no link, and no other two rooms that
// are not consecutive share one.
//
// The picks themselves are NOT taken from the engine. `readerPick()` works
// out the next move from what a reader can see on the page (the trunk
// line, the status words, the "?" marks), the way the lesson's prose tells
// them to. That is what makes "played by the method" a claim about the
// lesson rather than about `BusIsolation.method()` — and the two are then
// required to agree.
//
// "New job" draws a seed from Math.random. The tests pin that one call
// (`dealSeed`) so the job is known; nothing else on the page is stubbed.

const fs   = require('node:fs');
const path = require('node:path');
const vm   = require('node:vm');
const { test, expect } = require('@playwright/test');
const PAGES = require('./pages');
const { expectTouchFloorHeight } = require('./touch-floor');

const URL_PATH = '/education/bus-section-isolation.html';
const SLUG     = 'bus-section-isolation';
// The canonical as the frontmatter writes it (.html, the source of truth)
// and as head.njk, the sitemap and the JSON-LD render it (clean).
const SOURCE_URL = 'https://controlsfreak.dev' + URL_PATH;
const CLEAN_URL  = SOURCE_URL.replace(/\.html$/, '');
const SITE     = path.join(__dirname, '..', '_site');
const SOURCE   = path.join(__dirname, '..', 'html', 'education', SLUG + '.html');
const ENGINE   = path.join(__dirname, '..', 'html', 'scripts', 'bus-isolation-engine.js');

const KINDS = ['layout', 'no-layout', 'flaky'];
// Seeds dealt through "New job": small, large and the top of the range.
// The first set tried (1, 2, 3, 11, 42, 1000, 2^32 - 1) happened to put the
// supervisor or router on the high end all seven times — a 1-in-128 draw
// from a fair generator (0.4999 low over 100,000 spread seeds) — which is
// exactly what the both-ends assertion in the deal tests is there to catch.
const SEEDS = [1, 7, 9, 42, 77, 1000, 4294967295];

// Measuring the drawn plan, installed into every page the tests open (an
// init script, so it survives a navigation). Everything is measured from
// the plan's own corner: a click scrolls the page, and each job's call is
// a different length, so viewport coordinates would compare nothing.
//   box(el)   an element's border box
//   line(el)  the line a link DRAWS: its ::before, which the CSS lays along
//             one edge of the link's box. `ends` are its two ends, 2px in
//             (the line overhangs its box by 1px to close the corners).
//   mark(el)  the centre of a link's ::after, where a break or split is drawn
//   roomAt(p) the one room whose box holds point p, or null
//   near(p)   every room whose box comes within 1.5px of p
function installGeometry() {
    window.__bsiGeo = (() => {
        const px = (v) => parseFloat(v) || 0;
        // Snapped to the 1/64px unit the browser lays out in. The plan sits
        // some 2,000px down the page and a click scrolls it, and a client
        // rect that far out carries float noise (a room's top read
        // 260.593994140625 one time and 260.59375 the next, 2^-12px apart,
        // with nothing moved), which an exact comparison would call a move.
        const snap = (n) => Math.round(n * 64) / 64;
        const box = (el) => {
            const o = document.getElementById('bsi-plan').getBoundingClientRect();
            const r = el.getBoundingClientRect();
            const l = snap(r.left - o.left);
            const t = snap(r.top - o.top);
            const w = snap(r.width);
            const h = snap(r.height);
            return { l, t, r: l + w, b: t + h, w, h, cx: l + w / 2, cy: t + h / 2 };
        };
        const line = (el) => {
            const b = box(el);
            const cs = getComputedStyle(el, '::before');
            const l = b.l + px(cs.left);
            const t = b.t + px(cs.top);
            const w = px(cs.width);
            const h = px(cs.height);
            const out = { l, t, r: l + w, b: t + h, w, h, cx: l + w / 2, cy: t + h / 2 };
            out.ends = w >= h ? [[l + 2, out.cy], [l + w - 2, out.cy]] : [[out.cx, t + 2], [out.cx, t + h - 2]];
            return out;
        };
        const mark = (el) => {
            const b = box(el);
            const cs = getComputedStyle(el, '::after');
            return [b.l + px(cs.left) + px(cs.marginLeft) + px(cs.width) / 2,
                b.t + px(cs.top) + px(cs.marginTop) + px(cs.height) / 2];
        };
        const rooms = () => Array.from(document.querySelectorAll('#bsi-plan .bsi-room'))
            .map((el) => ({ room: Number(el.getAttribute('data-bsi-room')), box: box(el) }));
        const within = (p, r, m) => p[0] > r.l + m && p[0] < r.r - m && p[1] > r.t + m && p[1] < r.b - m;
        const roomAt = (p) => {
            const hit = rooms().filter((x) => within(p, x.box, 0.5));
            return hit.length === 1 ? hit[0].room : null;
        };
        const near = (p) => rooms().filter((x) => within(p, x.box, -1.5)).map((x) => x.room).sort((a, b) => a - b);
        return { box, line, mark, rooms, within, roomAt, near };
    })();
}

// The wall two boxes share, or null: they touch along an edge for more than
// 4px. Rooms tile the plan with no gap, so neighbours touch exactly.
function sharedWall(a, b) {
    const touch = (x, y) => Math.abs(x - y) < 1;
    const span = (a1, a2, b1, b2) => [Math.max(a1, b1), Math.min(a2, b2)];
    if (touch(a.r, b.l) || touch(b.r, a.l)) {
        const [from, to] = span(a.t, a.b, b.t, b.b);
        const x = touch(a.r, b.l) ? (a.r + b.l) / 2 : (b.r + a.l) / 2;
        return to - from > 4 ? { axis: 'x', at: x, from, to } : null;
    }
    if (touch(a.b, b.t) || touch(b.b, a.t)) {
        const [from, to] = span(a.l, a.r, b.l, b.r);
        const y = touch(a.b, b.t) ? (a.b + b.t) / 2 : (b.b + a.t) / 2;
        return to - from > 4 ? { axis: 'y', at: y, from, to } : null;
    }
    return null;
}

// Is point p on that wall: within 1.5px of its line, and inside its length.
function onWall(p, wall) {
    const [across, along] = wall.axis === 'x' ? [p[0], p[1]] : [p[1], p[0]];
    return Math.abs(across - wall.at) <= 1.5 && along > wall.from && along < wall.to;
}

// The page's own style sheet, rebuilt and swapped in, run in the page (with
// page.evaluate) by the "one plan at every width" tests. A test viewport is
// a whole number of pixels, but a reader's need not be (browser zoom,
// fractional pixel ratios), so the page cannot be OPENED at 700.5px. It can
// be judged there: rebuild(w) copies the sheet with every media rule
// decided at width w (min-width and max-width by arithmetic, any other
// feature by matchMedia, anything else refused) and the rest kept as it
// is; rebuild(null) decides every rule by matchMedia, which must give back
// the page exactly. `strip` drops every style rule whose selector matches
// it (a selector list that only partly matches is refused).
//   __bsiSheet.conditions()        every media condition in the sheet
//   __bsiSheet.judge(cond, w)      that condition, decided at width w
//   __bsiSheet.under(w, strip)     swap the rebuilt sheet in, measure the
//                                  plan, swap the original back
function installSheetLab() {
    window.__bsiSheet = (() => {
        const own = () => {
            const sheets = Array.from(document.styleSheets).filter((s) => s.ownerNode &&
                s.ownerNode.tagName === 'STYLE' && !s.ownerNode.hasAttribute('data-bsi-lab') &&
                /\.bsi-plan\b/.test(s.ownerNode.textContent));
            if (sheets.length !== 1) throw new Error('expected one page style sheet, found ' + sheets.length);
            return sheets[0];
        };
        const judge = (cond, w) => {
            if (/,|\bor\b|\bnot\b|\bonly\b/.test(cond)) throw new Error('media condition not understood: ' + cond);
            return cond.split(/\s+and\s+/).every((part) => {
                const m = /^\((min|max)-width:\s*(\d+(?:\.\d+)?)px\)$/.exec(part.trim());
                if (m) return m[1] === 'min' ? w >= Number(m[2]) : w <= Number(m[2]);
                if (/width|height|aspect|resolution/.test(part)) throw new Error('size feature not understood: ' + part);
                return matchMedia(part).matches;
            });
        };
        const conditions = () => Array.from(own().cssRules)
            .filter((r) => r instanceof CSSMediaRule).map((r) => r.conditionText);
        const copy = (w, strip) => (rule) => {
            if (rule instanceof CSSMediaRule) {
                const on = w === null ? matchMedia(rule.conditionText).matches : judge(rule.conditionText, w);
                return on ? Array.from(rule.cssRules).map(copy(w, strip)).join('\n') : '';
            }
            if (!(rule instanceof CSSStyleRule)) throw new Error('rule not understood: ' + rule.cssText.slice(0, 60));
            if (strip) {
                const hits = rule.selectorText.split(',').map((s) => strip.test(s));
                if (hits.every(Boolean)) return '';
                if (hits.some(Boolean)) throw new Error('selector list only partly stripped: ' + rule.selectorText);
            }
            return rule.cssText;
        };
        // Everything that places or sizes the plan, as numbers and strings,
        // so two layouts compare with toEqual. Boxes are measured from the
        // plan's own corner, so text reflowing above it cannot move them,
        // and snapped to the 1/64px unit the browser lays out in, so the
        // float noise of a subtraction cannot either (376.375 read once as
        // 376.37 and once as 376.38 when rounded to the hundredth).
        const measure = () => {
            const plan = document.getElementById('bsi-plan');
            const o = plan.getBoundingClientRect();
            const round = (n) => Math.round(n * 64) / 64;
            const box = (el) => {
                if (el.getClientRects().length === 0) return null;
                const r = el.getBoundingClientRect();
                return [r.left - o.left, r.top - o.top, r.width, r.height].map(round);
            };
            const props = (el, pseudo, names) => {
                const s = getComputedStyle(el, pseudo);
                return names.map((n) => s.getPropertyValue(n).trim()).join(' | ');
            };
            const SIDES = ['top', 'right', 'bottom', 'left', 'width', 'height'];
            const rooms = Array.from(plan.querySelectorAll('.bsi-room'));
            const links = Array.from(plan.querySelectorAll('.bsi-link'));
            const cs = getComputedStyle(plan);
            const top = Math.min(...rooms.map((b) => b.getBoundingClientRect().top));
            const line = (n) => /^-?\d+$/.test(n);
            return {
                size: [o.width, o.height].map(round),
                columns: cs.gridTemplateColumns,
                rows: cs.gridTemplateRows,
                tracks: cs.gridTemplateColumns === 'none' ? 0 : cs.gridTemplateColumns.split(' ').length,
                placed: rooms.filter((b) => {
                    const s = getComputedStyle(b);
                    return [s.gridColumnStart, s.gridColumnEnd, s.gridRowStart, s.gridRowEnd].every(line);
                }).length,
                alongTop: rooms.filter((b) => Math.abs(b.getBoundingClientRect().top - top) < 1)
                    .map((b) => Number(b.getAttribute('data-bsi-room'))),
                drawn: links.filter((el) => {
                    const s = getComputedStyle(el, '::before');
                    return parseFloat(s.width) > 0 && parseFloat(s.height) > 0;
                }).length,
                rooms: rooms.map((b) => ({
                    box: box(b),
                    padding: props(b, null, ['padding-top', 'padding-right', 'padding-bottom', 'padding-left']),
                    door: props(b, '::after', SIDES.concat(['box-shadow'])),
                    badge: props(b.querySelector('.bsi-badge'), null, ['top', 'right']),
                    text: Array.from(b.children).map(box),
                })),
                links: links.map((el) => ({
                    box: box(el),
                    marks: props(el, null, ['--bsi-mx', '--bsi-my', '--bsi-ma']),
                    line: props(el, '::before', SIDES),
                    mark: props(el, '::after', SIDES),
                })),
                head: box(document.getElementById('bsi-head')),
                end: box(document.getElementById('bsi-end')),
                spaces: Array.from(plan.querySelectorAll('.bsi-space')).map(box),
            };
        };
        const under = (w, strip) => {
            const sheet = own();
            const style = document.createElement('style');
            style.setAttribute('data-bsi-lab', '');
            style.textContent = Array.from(sheet.cssRules).map(copy(w, strip ? new RegExp(strip) : null)).join('\n');
            document.head.appendChild(style);
            sheet.disabled = true;
            try {
                return measure();
            } finally {
                style.remove();
                sheet.disabled = false;
            }
        };
        return { conditions, judge, under, measure };
    })();
}

function loadEngine() {
    return vm.runInNewContext(fs.readFileSync(ENGINE, 'utf8') + '\n; BusIsolation;', {});
}

// WHY the break had to be where it is, on the two opening break jobs,
// hand-worked: job 1 (break between 209 and 210, the supervisor or router
// at 201) argues from the drawn route; job 2 (201 to 205 offline, break
// between 205 and 206) from the offline list alone: the trunk ends at 201
// or at 216, the offline one, 201, is the end of the trunk, so the
// break is at the section's other edge, 205. (Not "the edge with an online
// room next to it": on the plan 201 is next to 216, so both edges have
// one.) Every finding, and every pick after it, carries its job's reason.
const JOB1_WHY = 'Follow the drawn route from the supervisor or router: every controller as far as ' +
    '209 is online, and every one from 210 to the end of the trunk is offline. On this floor a break ' +
    'cuts off everything past it on the trunk and nothing before it, so it had to be in the span ' +
    'between those two.';
const JOB2_WHY = 'On this made-up floor the trunk runs in room order, so the offline rooms, 201 to ' +
    '205, are one section, and a break cuts off every controller past it, out to the end of the ' +
    'trunk. The trunk ends at 201 or at 216, so the end of the trunk is the offline one, 201, and ' +
    'the break is at the section\'s other edge, at 205.';

// ── Opening the page ───────────────────────────────────────────────────
// The theme is chosen through prefers-color-scheme, which the head
// bootstrap falls back to when nothing is stored — so no test has to write
// cf_theme, and the storage test below can demand an untouched store.
//
// MOTION: tests run with no motion preference unless they ask. The site's
// global prefers-reduced-motion rule gives EVERY property a 0.01ms
// transition, and a computed style read between a click and the next
// frame then returns the transition's start value — the first draft of
// this file read a hidden supervisor box as visible and a 2px focus ring
// as the 3px initial value that way. The game itself declares no motion
// (pinned below), so "no preference" is the mode where a read is exact;
// the reduced-motion test plays through retrying assertions instead.
async function open(page, opts) {
    const o = Object.assign({ theme: 'dark', width: 1280, height: 900, motion: 'no-preference' }, opts);
    const errors = [];
    page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url()));
    await page.addInitScript(installGeometry);
    await page.setViewportSize({ width: o.width, height: o.height });
    await page.emulateMedia({ colorScheme: o.theme, reducedMotion: o.motion });
    const response = await page.goto(URL_PATH);
    await expect(page.locator('#bsi-plan .bsi-room')).toHaveCount(16);
    await expect(page.locator('html')).toHaveAttribute('data-theme', o.theme);
    return { errors, response };
}

const game     = (page) => page.locator('#bsi-game');
const room     = (page, n) => page.locator(`#bsi-plan .bsi-room[data-bsi-room="${n}"]`);
const jobBtn   = (page, kind) => page.locator(`#bsi-game [data-bsi-job="${kind}"]`);
const feedback = (page) => page.locator('#bsi-feedback');
const count    = (page) => page.locator('#bsi-count');

async function selectJob(page, kind) {
    await jobBtn(page, kind).click();
    await expect(game(page)).toHaveAttribute('data-bsi-kind', kind);
}

// Pin the next Math.random() so "New job" draws exactly `seed`.
// (seed + 0.5) / 2^32 survives the page's floor(random * 2^32) exactly:
// both steps are a power-of-two scale of a number with one fractional bit.
async function dealSeed(page, seed) {
    await page.evaluate((v) => { Math.random = () => v; }, (seed + 0.5) / 4294967296);
    await page.locator('#bsi-new').click();
}

// ── What a reader can see ──────────────────────────────────────────────
async function readPlan(page) {
    return page.evaluate(async () => {
        const g = document.getElementById('bsi-game');
        const plan = document.getElementById('bsi-plan');
        // Let anything in flight inside the game land first (see MOTION
        // above: under reduced motion that is every property, briefly).
        await Promise.all(document.getAnimations()
            .filter((a) => a.effect && g.contains(a.effect.target) &&
                a.effect.getComputedTiming().endTime !== Infinity)
            .map((a) => a.finished.catch(() => null)));
        const shown = (el) => !el.hidden && getComputedStyle(el).visibility !== 'hidden' &&
            el.getClientRects().length > 0;
        const text = (id) => document.getElementById(id).textContent;
        const geo = window.__bsiGeo;
        // Where a mark on the trunk is DRAWN: the rooms whose boxes come
        // within 1.5px of the mark's centre. A mark on the partition between
        // two rooms is within reach of exactly those two, so this is the
        // pair a reader sees it between — read off the layout, not off the
        // script's own bookkeeping.
        const roomLinks = Array.from(plan.querySelectorAll('.bsi-link:not(.is-cap)'));
        const marks = roomLinks.map((el, i) => {
            const brk = el.classList.contains('is-break');
            const split = el.classList.contains('is-split');
            if (!brk && !split) return null;
            return { mark: brk && split ? 'both' : brk ? 'break' : 'split', index: i, between: geo.near(geo.mark(el)) };
        }).filter(Boolean);
        // Where the two ends of the trunk are drawn, hidden or not: the room
        // the drop from the supervisor or router lands in, the room the stub
        // that ends the trunk lies in, and which side of the 201 | 216 wall
        // the end tag is on (216 sits right of 201 at both layouts).
        const headLine = geo.line(plan.querySelector('.bsi-link.is-cap:not(.is-tail)'));
        const tailLine = geo.line(plan.querySelector('.bsi-link.is-tail'));
        const tailRooms = tailLine.ends.map(geo.roomAt);
        const wall = geo.box(plan.querySelector('[data-bsi-room="201"]')).r;
        return {
            kind: g.getAttribute('data-bsi-kind'),
            countLabel: text('bsi-count-lbl'),
            count: text('bsi-count'),
            feedback: text('bsi-feedback'),
            // The part of the result that says why, on its own line (break
            // jobs), and whatever follows it (the score line).
            why: (() => {
                const w = document.querySelector('#bsi-feedback .bsi-why');
                return w ? w.textContent : null;
            })(),
            after: (() => {
                const a = document.querySelector('#bsi-feedback .bsi-after');
                return a ? a.textContent : null;
            })(),
            found: document.getElementById('bsi-feedback').classList.contains('is-found'),
            routeless: plan.classList.contains('is-routeless'),
            headShown: shown(document.getElementById('bsi-head')),
            endShown: shown(document.getElementById('bsi-end')),
            headLands: geo.roomAt(headLine.ends[1]),
            tailIn: tailRooms[0] === tailRooms[1] ? tailRooms[0] : null,
            endSide: geo.box(document.getElementById('bsi-end')).cx > wall ? 216 : 201,
            linksShown: Array.from(plan.querySelectorAll('.bsi-link')).filter(shown).length,
            breaks: plan.querySelectorAll('.bsi-link.is-break').length,
            splits: plan.querySelectorAll('.bsi-link.is-split').length,
            marks,
            roomLinks: roomLinks.length,
            caps: plan.querySelectorAll('.bsi-link.is-cap').length,
            capMarks: plan.querySelectorAll('.bsi-link.is-cap.is-break, .bsi-link.is-cap.is-split').length,
            trunk: text('bsi-r-trunk'),
            online: text('bsi-r-online'),
            offline: text('bsi-r-offline'),
            flaky: text('bsi-r-flaky'),
            suspectsShown: shown(document.getElementById('bsi-r-suspects')),
            suspects: text('bsi-r-suspects'),
            rooms: Array.from(plan.querySelectorAll('.bsi-room')).map((b) => {
                const badge = b.querySelector('.bsi-badge');
                return {
                    room: Number(b.getAttribute('data-bsi-room')),
                    number: b.querySelector('.bsi-room-no').textContent,
                    mac: b.querySelector('.bsi-room-mac').textContent,
                    word: b.querySelector('.bsi-room-word').textContent,
                    badge: shown(badge) ? badge.textContent : '',
                    classes: Array.from(b.classList).filter((c) => c.startsWith('is-')).sort(),
                    label: b.getAttribute('aria-label'),
                    type: b.getAttribute('type'),
                    tag: b.tagName,
                };
            }),
        };
    });
}

// The next move, worked out from the page the way the prose teaches it.
// Returns the rooms the method allows, best first.
function readerPick(seen) {
    const status = (r) => r.word.toLowerCase();
    const up = /then 201 up to 216$/.test(seen.trunk);
    const down = /then 216 down to 201$/.test(seen.trunk);
    const along = (rooms) => rooms.slice().sort((a, b) => (down ? b.room - a.room : a.room - b.room));

    if (seen.kind === 'layout') {
        // "On a drawn route the dead section starts at the break": walk the
        // route from the supervisor or router to the first dead controller.
        // The break is on the near side of it, so that controller and the
        // live one before it are the two that stand beside the break.
        if (!up && !down) throw new Error('job 1 must draw the route: "' + seen.trunk + '"');
        const order = along(seen.rooms);
        const at = order.findIndex((r) => status(r) === 'offline');
        return [order[at].room, order[at - 1].room];
    }
    if (seen.kind === 'no-layout') {
        // "Start at the highest or the lowest" of the offline rooms — the
        // highest first here — minus an end already tried.
        const dead = seen.rooms.filter((r) => status(r) === 'offline');
        const tried = dead.filter((r) => r.badge === '×').map((r) => r.room);
        const numbers = dead.map((r) => r.room);
        const ends = [Math.max(...numbers), Math.min(...numbers)].filter((n) => !tried.includes(n));
        if (!ends.length) throw new Error('no end of the offline list left to try');
        return ends;
    }
    // "Break it at the midpoint": the middle of whatever can still hold the
    // fault, counted from the supervisor or router's end.
    if (!up && !down) throw new Error('job 3 must draw the route: "' + seen.trunk + '"');
    const marked = seen.rooms.filter((r) => r.badge === '?');
    const pool = along(marked.length ? marked : seen.rooms);
    return [pool[Math.floor((pool.length - 1) / 2)].room];
}

// ── The mirror ─────────────────────────────────────────────────────────
// The page must show exactly what the engine's view() says for a job that
// has had the same picks. `said` is the sentence the page should be
// showing (a pick's text, or the prompt), and `reason` the part of it that
// says why (a break-job pick's reason; undefined for a prompt or a split).
async function expectPageShows(page, B, job, said, reason) {
    const v = B.view(job);
    const seen = await readPlan(page);
    const where = `${job.kind} seed ${job.seed} after ${job.stops} ${v.unit}(s)`;

    expect(seen.kind, where).toBe(job.kind);
    expect(seen.countLabel, where).toBe(v.unit === 'stop' ? 'Stops' : 'Splits');
    expect(seen.count, where).toBe(String(v.stops));
    expect(seen.feedback, where).toBe(said);
    // The reason is drawn on its own line, verbatim, and only when there is
    // one: never on a prompt, never on the flaky job.
    expect(seen.why, `${where}: the reason line`).toBe(reason === undefined ? null : reason);
    if (reason !== undefined) {
        const rest = said.slice(said.indexOf(reason) + reason.length);
        expect(seen.after, `${where}: the line after the reason`).toBe(rest.trim() === '' ? null : rest);
    }
    expect(seen.found, where).toBe(v.solved);

    const want = v.controllers.map((c) => {
        let label = `Room ${c.room}, MAC ${c.mac}, ${c.status}`;
        if (c.cutOff) label += ', cut off by your split';
        if (c.checked) label += ', you stopped here and the break was on neither side';
        if (c.suspect) label += ', may still be the troublemaker';
        if (c.besideBreak) label += ', beside the break';
        if (c.found) label += ', found: this is the troublemaker';
        return {
            room: c.room,
            number: String(c.room),
            mac: 'MAC ' + c.mac,
            word: c.status[0].toUpperCase() + c.status.slice(1),
            badge: c.found ? '!' : c.checked ? '×' : c.suspect ? '?' : '',
            // The only visual cue on the two controllers beside a found
            // break is a class (no badge), so the classes are mirrored too.
            classes: ['is-' + c.status, c.suspect && 'is-suspect', c.found && 'is-found',
                c.besideBreak && 'is-beside'].filter(Boolean).sort(),
            label,
            type: 'button',
            tag: 'BUTTON',
        };
    });
    expect(seen.rooms, where).toEqual(want);

    // The trunk: drawn only when the engine says the route is known. The
    // supervisor or router's box is drawn on every job: it has one place,
    // whichever end the trunk leaves it from.
    expect(seen.routeless, where).toBe(!v.routeShown);
    expect(seen.headShown, where).toBe(true);
    expect(seen.endShown, where).toBe(v.routeShown);
    expect(seen.linksShown, where).toBe(v.routeShown ? 17 : 0);
    expect(seen.breaks, where).toBe(v.links.filter((l) => l.state === 'break').length);
    expect(seen.splits, where).toBe(v.links.filter((l) => l.state === 'split').length);
    // WHICH link carries the mark. A count alone would pass with the break
    // or the split drawn one gap over. The engine names the two rooms the
    // open segment joins; the page must draw the mark between those two,
    // and on the link the script files under the lower of them.
    const wantMarks = v.links.filter((l) => l.state !== 'whole').map((l) => {
        if (l.a === 'head') throw new Error(where + ': the engine never opens the first segment');
        const between = [l.a, l.b].sort((a, b) => a - b);
        return { mark: l.state, index: between[0] - 201, between };
    });
    expect(seen.marks, `${where}: which link is marked`).toEqual(wantMarks);
    for (const m of wantMarks) expect(m.between[1] - m.between[0], where).toBe(1);
    expect([seen.roomLinks, seen.caps], where).toEqual([15, 2]);
    expect(seen.capMarks, `${where}: neither end of the trunk is ever marked`).toBe(0);
    if (v.routeShown) {
        // The drop lands in the first room on the trunk, and the stub and
        // the tag are at the last.
        const [first, last] = v.headEnd === 'low' ? [201, 216] : [216, 201];
        expect([seen.headLands, seen.tailIn, seen.endSide], `${where}: the ends of the trunk`)
            .toEqual([first, last, last]);
        expect(seen.trunk, where).toBe(v.headEnd === 'low'
            ? 'Supervisor or router, then 201 up to 216'
            : 'Supervisor or router, then 216 down to 201');
    } else {
        // Hidden, and parked at the default (the 201 end) whichever end
        // the job really has, so the DOM says nothing about it.
        expect([seen.headLands, seen.tailIn, seen.endSide], `${where}: the ends, parked`)
            .toEqual([201, 216, 216]);
        // True until the job is solved, a stop at either end included: it
        // claims the route is not drawn, and nothing about the ends.
        expect(seen.trunk, where).toBe('No layout: route not drawn');
    }

    // The report rows are the drawing in words, so they are held to the
    // engine on every pick and deal — worked out here from the statuses,
    // not read back from the page's own helper.
    const runsOf = (status) => {
        const parts = [];
        let run = [];
        const close = () => {
            if (run.length === 1) parts.push(`${run[0].room} · MAC ${run[0].mac}`);
            if (run.length > 1) {
                const last = run[run.length - 1];
                parts.push(`${run[0].room} to ${last.room} · MAC ${run[0].mac} to ${last.mac}`);
            }
            run = [];
        };
        for (const c of v.controllers) {
            if (c.status === status) run.push(c); else close();
        }
        close();
        return parts.length ? parts.join(', ') : 'none';
    };
    expect(seen.online, `${where}: Online row`).toBe(runsOf('online'));
    expect(seen.offline, `${where}: Offline row`).toBe(runsOf('offline') +
        (v.controllers.some((c) => c.cutOff) ? ' (cut off by your split)' : ''));
    expect(seen.flaky, `${where}: Flaky row`).toBe(runsOf('flaky'));
    // Every controller is in exactly one of the three rows.
    expect(v.controllers.filter((c) => !['online', 'offline', 'flaky'].includes(c.status)), where).toEqual([]);
    expect(seen.suspectsShown, where).toBe(v.suspects !== null);
    if (v.suspects === null) {
        expect(seen.suspects, `${where}: no stale suspects on a break job`).toBe('');
    } else if (v.solved) {
        expect(seen.suspects, `${where}: Suspects row`)
            .toBe(`${v.found.room} · MAC ${v.found.room - 200}, the troublemaker`);
    } else {
        const span = v.suspects.from === v.suspects.to
            ? String(v.suspects.from) : `${v.suspects.from} to ${v.suspects.to}`;
        expect(seen.suspects, `${where}: Suspects row`)
            .toBe(`${span} (${v.suspects.count} may still hold the fault)`);
        expect(v.suspects.count, where).toBe(v.controllers.filter((c) => c.suspect).length);
    }
    return seen;
}

// Play the job on the page by the method until it is found. Returns the
// number of picks made.
async function playByMethod(page, B, job) {
    for (let guard = 0; guard < 8 && !job.solved; guard++) {
        const seen = await readPlan(page);
        const picks = readerPick(seen);
        // The reader's reading and the engine's method are the same set.
        expect(picks.slice().sort(), `${job.kind} seed ${job.seed}: method`)
            .toEqual(Array.from(B.method(job)).sort());
        await room(page, picks[0]).click();
        const result = B.pick(job, picks[0]);
        await expectPageShows(page, B, job, result.text, result.reason);
    }
    expect(job.solved, `${job.kind} seed ${job.seed}: the method finds it`).toBe(true);
    return job.stops;
}

// ══════════════════════════════════════════════════════════════════════
test.describe('bus section isolation: the page loads, listed', () => {

    test('200, one h1, the house skeleton, and a clean console through a full game', async ({ page }) => {
        const { errors, response } = await open(page);
        expect(response.status()).toBe(200);
        await expect(page).toHaveTitle('Bus Section Isolation — controlsfreak.dev');
        await expect(page.locator('h1')).toHaveCount(1);
        await expect(page.locator('h1')).toContainText('Bus Section Isolation');
        await expect(page.locator('main#main')).toHaveCount(1);
        await expect(page.locator('.section-label')).toHaveText('Education · Bus Section Isolation');
        await expect(page.locator('body')).toHaveClass(/education-page/);
        await expect(page.locator('#wk-nav .nt-sec:has(a.nt-row[aria-current="page"]) > .nt-split > a.nt-lnk')).toHaveText(/Education/);
        expect(await page.evaluate(() => typeof window.BusIsolation)).toBe('object');

        // Every control touched once, so a script error on any path shows.
        for (const kind of KINDS) {
            await selectJob(page, kind);
            await room(page, 204).click();
            await room(page, 204).click();
            await dealSeed(page, 7);
            await room(page, 216).click();
            await room(page, 201).click();
        }
        expect(errors).toEqual([]);
    });

    test('exactly one canonical in the clean form, one og:url, no noindex, and a description of the guarded length', async ({ page }) => {
        await open(page);
        // head.njk passes the canonical through cleanCanonical, so the
        // crawl-facing address has no .html (CLAUDE.md, Conventions).
        await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
        await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', CLEAN_URL);
        await expect(page.locator('meta[property="og:url"]')).toHaveCount(1);
        await expect(page.locator('meta[property="og:url"]')).toHaveAttribute('content', CLEAN_URL);
        await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
        // `keywords` feeds the search index only, never a meta tag.
        await expect(page.locator('meta[name="keywords"]')).toHaveCount(0);

        // descriptionLengthGuard now reaches the page through the
        // collections as well; the rule stays pinned here, on the page.
        const description = await page.locator('meta[name="description"]').getAttribute('content');
        expect(description.length).toBeGreaterThanOrEqual(140);
        expect(description.length).toBeLessThanOrEqual(160);

        // The frontmatter that makes it listed, read off the source. The
        // canonical keeps the .html form: it is the source of truth, and
        // only the rendered crawl signals are clean.
        const front = fs.readFileSync(SOURCE, 'utf8').split('\n---')[0];
        expect(front.split('\n')).toContain('canonical: ' + SOURCE_URL);
        expect(front).toMatch(/^nav: education$/m);
        expect(front).toMatch(/^category: protocols$/m);
        expect(front).toMatch(/^keywords: \S/m);
        expect(front).toMatch(/^published: 2026-11-28$/m);
        expect(front).not.toMatch(/^noindex:/m);
        expect(front).not.toMatch(/^eleventyExcludeFromCollections:/m);
    });

    // What head.njk emits for a listed education page: a BreadcrumbList
    // (Home, Education, the page) and a TechArticle, each addressed by the
    // clean canonical, plus rel=prev / rel=next from educationSequence.js.
    // No pairedQuiz frontmatter (the MS/TP quiz pairs with bacnet-mstp), so
    // the article carries no hasPart.
    test('ships the breadcrumb and the TechArticle head.njk emits for a lesson', async ({ page }) => {
        await open(page);
        const blocks = await page.locator('script[type="application/ld+json"]')
            .evaluateAll((els) => els.map((el) => JSON.parse(el.textContent)));
        expect(blocks.map((b) => b['@type'])).toEqual(['BreadcrumbList', 'TechArticle']);

        const [crumb, article] = blocks;
        expect(crumb.itemListElement.map((i) => [i.position, i.name, i.item])).toEqual([
            [1, 'Home', 'https://controlsfreak.dev/'],
            [2, 'Education', 'https://controlsfreak.dev/education/'],
            [3, 'Bus Section Isolation', CLEAN_URL],
        ]);

        const description = await page.locator('meta[name="description"]').getAttribute('content');
        expect(article.headline).toBe('Bus Section Isolation');
        expect(article.description).toBe(description);
        expect(article.url).toBe(CLEAN_URL);
        expect(article.mainEntityOfPage).toBe(CLEAN_URL);
        // The day the lesson was listed (the merge of PR #679, which gave
        // it its canonical), from its `published` frontmatter. Its first
        // commit is a day older and is from while it was hidden.
        expect(article.datePublished).toBe('2026-11-28');
        expect(article.dateModified).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(article.datePublished <= article.dateModified, 'published no later than modified').toBe(true);
        expect(article.author && article.author.name, 'the author is named in the document').toBe('Controls Freak');
        expect('publisher' in article, 'no publisher (owner ruling, #320)').toBe(false);
        expect('hasPart' in article, 'no paired quiz, so no hasPart').toBe(false);

        // The sequence: MS/TP comes before it, and MS/TP points forward to it.
        await expect(page.locator('link[rel="prev"]')).toHaveAttribute('href', '/education/bacnet-mstp.html');
        await page.goto('/education/bacnet-mstp.html');
        await expect(page.locator('link[rel="next"]')).toHaveAttribute('href', URL_PATH);
    });

    test('in the sitemap, the search index, the page manifest and the Education tree', async ({ page, request }) => {
        // The sitemap carries the clean form; the search index the .html
        // form (client-side navigation, not a crawl signal).
        const sitemap = await (await request.get('/sitemap.xml')).text();
        const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
        expect(locs.length, 'sanity: the sitemap was read').toBeGreaterThan(100);
        expect(locs.filter((u) => u === CLEAN_URL), 'one sitemap entry, clean form').toHaveLength(1);
        expect(locs.filter((u) => u.includes(SLUG)), 'no second form of the address').toHaveLength(1);

        const index = await (await request.get('/search-index.json')).json();
        const hits = index.filter((e) => e.url.includes(SLUG));
        expect(hits, 'one search-index entry').toHaveLength(1);
        expect(hits[0].url).toBe(URL_PATH);
        expect(hits[0].title).toBe('Bus Section Isolation');
        expect(hits[0].section).toBe('education');
        expect(hits[0].keywords, 'the search-only keywords reach the index').toContain('rs-485');

        // The manifest holds { name, url } objects, so the address is
        // compared, not the object (String(object) is "[object Object]").
        // Being in it is what puts the page through smoke, responsive and
        // contrast-sweep.
        expect(PAGES.length, 'sanity: the manifest was loaded').toBeGreaterThan(100);
        expect(PAGES.every((p) => typeof p.url === 'string'), 'every manifest entry has a url').toBe(true);
        expect(PAGES.filter((p) => p.url === URL_PATH), 'tests/pages.js lists the page once').toHaveLength(1);

        // The Education tree, under Protocols, on the page itself and on
        // the pages most likely to be read next to it. The tree is built
        // from the collections, so every page carries it.
        for (const url of [URL_PATH, '/', '/education/', '/bacnet/', '/education/bacnet-mstp.html',
            '/practice/bacnet-mstp.html']) {
            await page.goto(url);
            const item = page.locator(`#wk-nav a.nt-row[href="${URL_PATH}"]`);
            await expect(item, `${url}: one Education tree entry`).toHaveCount(1);
            await expect(page.locator(`#nt-education-protocols a.nt-row[href="${URL_PATH}"]`),
                `${url}: filed under Protocols`).toHaveCount(1);
            expect((await item.textContent()).trim()).toBe('Bus Section Isolation');
        }
    });

    // Where the page is linked from, in page content (inside <main>; the
    // nav tree on every page is the test above): the Education landing's
    // card, the BACnet hub's lesson path and card, and the four reverse
    // links the launch paid. A page may grow a link later, so this is
    // "at least these", not "only these".
    test('linked from the Education landing, the BACnet hub and the four pages that link back', () => {
        const needle = `href="${URL_PATH}"`;
        const linkedIn = {};
        let scanned = 0;
        const walk = (dir) => {
            for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
                const full = path.join(dir, entry.name);
                if (entry.isDirectory()) { walk(full); continue; }
                if (!entry.name.endsWith('.html')) continue;
                scanned += 1;
                const main = /<main\b[\s\S]*?<\/main>/.exec(fs.readFileSync(full, 'utf8'));
                if (!main) continue;
                const n = main[0].split(needle).length - 1;
                if (n) linkedIn[path.relative(SITE, full)] = n;
            }
        };
        walk(SITE);
        expect(scanned, 'sanity: the built site was scanned').toBeGreaterThan(100);
        const expected = {
            'education/index.html': 1,            // the landing card
            'bacnet/index.html': 2,               // the hub's lesson path and its card
            'education/bacnet-mstp.html': 1,      // relatedLinks, lessons
            'education/bacnet-networking.html': 1,
            'education/controller-wiring.html': 1,
            'practice/bacnet-mstp.html': 1,
        };
        for (const [file, n] of Object.entries(expected)) {
            expect(linkedIn[file], `${file} links the lesson in its content`).toBe(n);
        }
    });
});

// ══════════════════════════════════════════════════════════════════════
test.describe('bus section isolation: the three jobs, played by the method', () => {

    test('job 1 opening: the first dead controller on the drawn route finds the break in one stop', async ({ page }) => {
        const { errors } = await open(page);
        const seen = await readPlan(page);
        // Hand-worked from the opening job (engine spec pins the same one).
        expect(seen.kind).toBe('layout');
        expect(seen.feedback).toBe('Rooms 210 to 216 are offline. Pick the controller where you would stop first.');
        expect(seen.trunk).toBe('Supervisor or router, then 201 up to 216');
        expect(seen.online).toBe('201 to 209 · MAC 1 to 9');
        expect(seen.offline).toBe('210 to 216 · MAC 10 to 16');
        expect(seen.flaky).toBe('none');
        expect(readerPick(seen)).toEqual([210, 209]);

        await room(page, 210).click();
        await expect(feedback(page)).toHaveText('Found it. The break is between 209 and 210. ' + JOB1_WHY +
            ' Found in 1 stop, the fewest this job takes.');
        await expect(count(page)).toHaveText('1');
        await expect(feedback(page)).toHaveClass(/is-found/);
        await expect(page.locator('#bsi-plan .bsi-link.is-break')).toHaveCount(1);
        await expect(room(page, 209)).toHaveAttribute('aria-label', 'Room 209, MAC 9, online, beside the break');
        await expect(room(page, 210)).toHaveAttribute('aria-label', 'Room 210, MAC 10, offline, beside the break');

        // The mark is drawn between the two controllers the sentence names.
        expect((await readPlan(page)).marks).toEqual([{ mark: 'break', index: 8, between: [209, 210] }]);

        // A finished job stays finished, and still says where the break is
        // and why.
        await room(page, 204).click();
        await expect(feedback(page)).toHaveText('This job is finished. The break is between 209 and 210. ' +
            JOB1_WHY + ' Found in 1 stop, the fewest this job takes. New job deals another.');
        await expect(count(page)).toHaveText('1');
        await expect(feedback(page)).toHaveClass(/is-found/);
        expect(errors).toEqual([]);
    });

    // A double click, a double tap or a held Enter on the controller that
    // finds the fault fires two picks. The second result is printed over
    // the first, so it has to carry the finding and the score line: the
    // first draft answered "This job is finished. New job deals another."
    // and the reader never saw where the break was.
    test('a double click on the finding controller leaves the finding and the score on screen', async ({ page }) => {
        const { errors } = await open(page);
        await room(page, 210).dblclick();
        await expect(feedback(page)).toHaveText('This job is finished. The break is between 209 and 210. ' +
            JOB1_WHY + ' Found in 1 stop, the fewest this job takes. New job deals another.');
        await expect(page.locator('#bsi-feedback .bsi-why')).toHaveText(JOB1_WHY);
        await expect(count(page), 'the second click of the pair is free').toHaveText('1');
        await expect(feedback(page)).toHaveClass(/is-found/);
        expect((await readPlan(page)).marks).toEqual([{ mark: 'break', index: 8, between: [209, 210] }]);

        // Job 2, the slow way, then the double click on the finding stop.
        await selectJob(page, 'no-layout');
        await room(page, 201).click();
        await room(page, 205).dblclick();
        await expect(feedback(page)).toHaveText('This job is finished. The break is between 205 and 206. ' +
            JOB2_WHY + ' Found in 2 stops. Reading the pattern first gets it in 1. New job deals another.');
        await expect(page.locator('#bsi-feedback .bsi-why')).toHaveText(JOB2_WHY);
        await expect(count(page)).toHaveText('2');

        // Job 3: three splits, then the fourth double-clicked; and a held
        // Enter, which is the same thing from the keyboard.
        await selectJob(page, 'flaky');
        for (const pick of [208, 212, 210]) await room(page, pick).click();
        await room(page, 211).dblclick();
        const done = 'This job is finished. 212 is the troublemaker. Found in 4 splits. Splitting at the ' +
            'midpoint each time takes 4, wherever the troublemaker is. New job deals another.';
        await expect(feedback(page)).toHaveText(done);
        await expect(count(page)).toHaveText('4');
        await room(page, 211).focus();
        await page.keyboard.press('Enter');
        await page.keyboard.press('Enter');
        await expect(feedback(page)).toHaveText(done);
        await expect(count(page)).toHaveText('4');
        await expect(room(page, 212).locator('.bsi-badge')).toHaveText('!');
        expect(errors).toEqual([]);
    });

    test('job 2 opening: no route drawn, and the highest offline room finds it in one', async ({ page }) => {
        const { errors } = await open(page);
        await selectJob(page, 'no-layout');
        const B = loadEngine();
        const job = B.newJob('no-layout', B.OPENING['no-layout']);
        const seen = await expectPageShows(page, B, job,
            'Rooms 201 to 205 are offline. Pick the controller where you would stop first.');
        expect(seen.offline).toBe('201 to 205 · MAC 1 to 5');
        expect(seen.online).toBe('206 to 216 · MAC 6 to 16');

        // Nothing on the plan gives the end away: no trunk and no end tag,
        // hidden, and parked where a low-end job has them although this
        // job's supervisor or router feeds the HIGH end. Its box stays in
        // its one place in the electrical room.
        expect(job.headEnd).toBe('high');
        expect(seen.routeless).toBe(true);
        expect(seen.headShown).toBe(true);
        expect([seen.headLands, seen.tailIn, seen.endSide]).toEqual([201, 216, 216]);
        await expect(page.locator('#bsi-end')).toBeHidden();
        await expect(page.locator('#bsi-head')).toBeVisible();

        expect(readerPick(seen)).toEqual([205, 201]);
        await room(page, 205).click();
        const result = B.pick(job, 205);
        expect(result.text).toBe('Found it. The break is between 205 and 206. ' + JOB2_WHY +
            ' Found in 1 stop, the fewest this job takes.');
        const solved = await expectPageShows(page, B, job, result.text, result.reason);
        // Once found, the route is drawn: into 216, ending at 201.
        await expect(page.locator('#bsi-end')).toBeVisible();
        expect([solved.headLands, solved.tailIn, solved.endSide]).toEqual([216, 201, 201]);
        await expect(page.locator('#bsi-r-trunk')).toHaveText('Supervisor or router, then 216 down to 201');
        expect(errors).toEqual([]);
    });

    // The owner played the first draft and found the job 1 break first try,
    // by instinct, and said that "doesn't drive home the point since one may
    // not understand why picking that worked". So a first-try find on job 1
    // or job 2 must say WHY, on screen, on a line of its own, naming the
    // rooms it argues from (job 1: the two rooms beside the break; job 2:
    // the section, the trunk's two end rooms and the offline one of them, and
    // the room at the break, the section's other edge); a screen reader
    // must hear it once, with the
    // result; and it must stay up for as long as the finding does. At phone
    // width too, where the longer result sits under the plan and must not
    // move it or spill out of its box.
    const FIRST_TRY = [
        { kind: 'layout', pick: 209, why: JOB1_WHY,
            names: ['every controller as far as 209 is online', 'every one from 210 to the end of the trunk is offline'] },
        { kind: 'no-layout', pick: 205, why: JOB2_WHY,
            names: ['the offline rooms, 201 to 205, are one section', 'The trunk ends at 201 or at 216,',
                'so the end of the trunk is the offline one, 201,', 'the break is at the section\'s other edge, at 205.'] },
    ];
    for (const [width, height] of [[1280, 900], [375, 800]]) {
        for (const c of FIRST_TRY) {
            test(`${width}px, ${c.kind}: a first-try find says why, naming the two rooms, and keeps saying it`, async ({ page }) => {
                const { errors } = await open(page, { width, height });
                if (c.kind !== 'layout') await selectJob(page, c.kind);
                // Where the plan sits on the page. The site's entrance
                // animation slides every .tool-card up 14px after load, so
                // anything finite in flight is let land before it is read.
                const planTop = () => page.locator('#bsi-plan').evaluate(async (el) => {
                    await Promise.all(document.getAnimations()
                        .filter((a) => a.effect && a.effect.getComputedTiming().endTime !== Infinity)
                        .map((a) => a.finished.catch(() => null)));
                    return el.getBoundingClientRect().top + window.scrollY;
                });
                const before = await planTop();
                await expect(page.locator('#bsi-feedback .bsi-why'), 'no reason before a stop').toHaveCount(0);

                await room(page, c.pick).click();
                await expect(count(page)).toHaveText('1');
                await expect(feedback(page)).toHaveText('Found it. The break is between ' +
                    (c.kind === 'layout' ? '209 and 210. ' : '205 and 206. ') + c.why +
                    ' Found in 1 stop, the fewest this job takes.');
                const why = page.locator('#bsi-feedback .bsi-why');
                await expect(why).toBeVisible();
                await expect(why).toHaveText(c.why);
                for (const name of c.names) await expect(why).toContainText(name);

                const look = () => page.evaluate(() => {
                    const f = document.getElementById('bsi-feedback');
                    const w = f.querySelector('.bsi-why');
                    const plan = document.getElementById('bsi-plan');
                    const fr = f.getBoundingClientRect();
                    const wr = w.getBoundingClientRect();
                    const pr = plan.getBoundingClientRect();
                    const times = (text, part) => text.split(part).length - 1;
                    return {
                        // innerText is what is rendered, not what is in the DOM.
                        rendered: f.innerText.replace(/\s+/g, ' '),
                        clipped: f.scrollHeight > f.clientHeight + 1 || f.scrollWidth > f.clientWidth + 1,
                        inside: wr.left >= fr.left - 0.5 && wr.right <= fr.right + 0.5 &&
                            wr.top >= fr.top && wr.bottom <= fr.bottom + 0.5,
                        // Below the first line of the result, not run on after it.
                        ownLine: wr.top >= fr.top + 20,
                        underPlan: fr.top >= pr.bottom,
                        // Said once: in the live region, and nowhere else in <main>.
                        inRegion: times(f.textContent, w.textContent),
                        inMain: times(document.querySelector('main').textContent, w.textContent),
                        regions: document.querySelectorAll('main [aria-live], main [role="status"]').length,
                    };
                });
                const found = await look();
                expect(found.rendered, 'the reason is rendered').toContain(c.why);
                expect(found.clipped, 'the result line is not clipped').toBe(false);
                expect(found.inside, 'the reason sits inside the result line').toBe(true);
                expect(found.ownLine, 'the reason has a line of its own').toBe(true);
                expect(found.underPlan, 'the result sits under the plan').toBe(true);
                expect([found.inRegion, found.inMain, found.regions], 'heard once, from the one live region').toEqual([1, 1, 1]);
                if (c.kind === 'layout') {
                    // Job 1's report rows do not change on a find, so nothing
                    // above the plan moved, and the longer result did not.
                    expect(await planTop(), 'the plan did not move').toBeCloseTo(before, 1);
                }
                const atFind = await planTop();

                // A later pick on the finished job: the reason stays up, and
                // so does the plan.
                await room(page, 216).click();
                await expect(feedback(page)).toHaveText(/^This job is finished\. The break is between /);
                await expect(why).toHaveText(c.why);
                await expect(count(page)).toHaveText('1');
                const done = await look();
                expect(done.rendered).toContain(c.why);
                expect([done.clipped, done.inside, done.ownLine, done.underPlan]).toEqual([false, true, true, true]);
                expect([done.inRegion, done.inMain]).toEqual([1, 1]);
                expect(await planTop(), 'a later pick does not move the plan').toBeCloseTo(atFind, 1);

                // Away to job 3, which draws no reason, and back: still there.
                await selectJob(page, 'flaky');
                await expect(page.locator('#bsi-feedback .bsi-why')).toHaveCount(0);
                await selectJob(page, c.kind);
                await expect(why).toHaveText(c.why);
                // Until "New job" deals another, which clears it with the finding.
                await dealSeed(page, 7);
                await expect(page.locator('#bsi-feedback .bsi-why')).toHaveCount(0);
                await expect(feedback(page)).toHaveText(/^New job\. /);
                expect(errors).toEqual([]);
            });
        }
    }

    // The result line is the one live region, and a result with a reason
    // is up to three nodes (the sentence, the why, the score line). They
    // go in with ONE change to the paragraph, so a screen reader is never
    // handed half a result. An earlier draft wrote them one at a time.
    test('the result line changes once per pick, never in pieces', async ({ page }) => {
        const { errors } = await open(page);
        await page.evaluate(() => {
            window.__bsiChanges = [];
            window.__bsiObserver = new MutationObserver((records) => {
                window.__bsiChanges.push(...records);
            });
            window.__bsiObserver.observe(document.getElementById('bsi-feedback'),
                { childList: true, characterData: true, subtree: true });
        });
        // Every change to the paragraph since the last call, as
        // "type:nodes added", delivered or still queued.
        const changes = () => page.evaluate(() => {
            const all = window.__bsiChanges.concat(window.__bsiObserver.takeRecords());
            window.__bsiChanges = [];
            return all.map((r) => r.type + ':' + r.addedNodes.length);
        });
        await room(page, 213).click();                  // job 1 miss: sentence + why
        expect(await changes(), 'a miss').toEqual(['childList:2']);
        await room(page, 209).click();                  // the find: sentence + why + score
        expect(await changes(), 'the find').toEqual(['childList:3']);
        await room(page, 216).click();                  // after the find: the same three
        expect(await changes(), 'a pick after the find').toEqual(['childList:3']);
        await selectJob(page, 'flaky');                 // the prompt: one text node
        expect(await changes(), 'a job change').toEqual(['childList:1']);
        await room(page, 208).click();                  // a split: no reason, one text node
        expect(await changes(), 'a split').toEqual(['childList:1']);
        expect(errors).toEqual([]);
    });

    test('job 3 opening: four midpoint splits walk sixteen suspects down to room 212', async ({ page }) => {
        const { errors } = await open(page);
        await selectJob(page, 'flaky');
        await expect(feedback(page)).toHaveText(
            'All 16 controllers are flaky. Pick a controller to split the trunk past it.');
        await expect(page.locator('#bsi-count-lbl')).toHaveText('Splits');
        await expect(page.locator('#bsi-r-flaky')).toHaveText('201 to 216 · MAC 1 to 16');

        // Each line hand-worked: the troublemaker is in 212 and the
        // supervisor or router is at 201.
        const steps = [
            [208, 'Trunk split past 208: 201 to 208 connected, 209 to 216 cut off. ' +
                'The connected part is stable, so the troublemaker is in the part cut off. ' +
                'May still hold the fault: 209 to 216.'],
            [212, 'Trunk split past 212: 201 to 212 connected, 213 to 216 cut off. ' +
                'The connected part is flaky, so the troublemaker is in it. ' +
                'May still hold the fault: 209 to 212.'],
            [210, 'Trunk split past 210: 201 to 210 connected, 211 to 216 cut off. ' +
                'The connected part is stable, so the troublemaker is in the part cut off. ' +
                'May still hold the fault: 211 to 212.'],
            [211, 'Trunk split past 211: 201 to 211 connected, 212 to 216 cut off. ' +
                'The connected part is stable, so the troublemaker is in the part cut off. ' +
                'One controller left: 212 is the troublemaker. ' +
                'Found in 4 splits. Splitting at the midpoint each time takes 4, wherever the troublemaker is.'],
        ];
        for (const [pick, sentence] of steps) {
            expect(readerPick(await readPlan(page)), `midpoint before the split past ${pick}`).toEqual([pick]);
            await room(page, pick).click();
            await expect(feedback(page)).toHaveText(sentence);
            // What the sentence says is what the plan shows at that moment,
            // read off the controllers: the rooms it calls connected all
            // carry one word (the one it names), the rest read Offline, and
            // the one open split is drawn past the room just picked.
            const seen = await readPlan(page);
            const [, from, to, part] = /: (\d+) to (\d+) connected, .* The connected part is (stable|flaky),/.exec(sentence);
            const words = (lo, hi) => [...new Set(seen.rooms.filter((r) => r.room >= lo && r.room <= hi)
                .map((r) => r.word))];
            expect(words(Number(from), Number(to)), sentence).toEqual([part === 'stable' ? 'Online' : 'Flaky']);
            expect(words(Number(to) + 1, 216), sentence).toEqual(['Offline']);
            expect(seen.marks, sentence).toEqual([{ mark: 'split', index: pick - 201, between: [pick, pick + 1] }]);
        }
        await expect(count(page)).toHaveText('4');
        await expect(room(page, 212)).toHaveAttribute('aria-label',
            'Room 212, MAC 12, offline, cut off by your split, found: this is the troublemaker');
        await expect(room(page, 212).locator('.bsi-badge')).toHaveText('!');
        await expect(page.locator('#bsi-r-suspects')).toHaveText('212 · MAC 12, the troublemaker');
        expect(errors).toEqual([]);
    });

    for (const kind of KINDS) {
        test(`new ${kind} jobs: every deal is drawn as the engine has it and solved by the method`, async ({ page }) => {
            const { errors } = await open(page);
            await selectJob(page, kind);
            const B = loadEngine();
            let job = B.newJob(kind, B.OPENING[kind]);
            await expectPageShows(page, B, job, B.view(job).prompt);

            const heads = new Set();
            const tally = [];
            for (const seed of SEEDS) {
                await dealSeed(page, seed);
                job = B.nextJob(kind, seed, job);
                heads.add(job.headEnd);
                await expectPageShows(page, B, job, 'New job. ' + B.view(job).prompt);
                tally.push(await playByMethod(page, B, job));

                const said = await feedback(page).textContent();
                // The two rooms of the finding, which job 1's reason must
                // name again (as far as / from). Job 2's names the trunk's
                // two end rooms, the one of them that is the end of the trunk, and
                // the room at the break, one of the two.
                const pair = /^Found it\. The break is between (\d+) and (\d+)\. /.exec(said);
                const why = (await readPlan(page)).why;
                if (kind === 'layout') {
                    expect(said, `seed ${seed}`).toMatch(
                        /^Found it\. The break is between \d+ and \d+\. Follow the drawn route from the supervisor or router: every controller as far as \d+ is online, and every one from \d+ to the end of the trunk is offline\. On this floor a break cuts off everything past it on the trunk and nothing before it, so it had to be in the span between those two\. Found in 1 stop, the fewest this job takes\.$/);
                    const [, asFar, from] = /as far as (\d+) is online, and every one from (\d+) /.exec(why);
                    expect([asFar, from].sort(), `seed ${seed}: the reason names the finding's two rooms`)
                        .toEqual([pair[1], pair[2]].sort());
                } else if (kind === 'no-layout') {
                    expect(said, `seed ${seed}`).toMatch(new RegExp('^Found it\\. The break is between \\d+ and \\d+\\. ' +
                        'On this made-up floor the trunk runs in room order, so the offline rooms, \\d+ to \\d+, are one section, ' +
                        'and a break cuts off every controller past it, out to the end of the trunk\\. ' +
                        'The trunk ends at 201 or at 216, so the end of the trunk is the offline one, \\d+, ' +
                        'and the break is at the section\'s other edge, at \\d+\\. ' +
                        (job.stops === 1
                            ? 'Found in 1 stop, the fewest this job takes\\.$'
                            : 'Found in 2 stops\\. Reading the pattern first gets it in 1\\.$')));
                    const [, end, last] = /so the end of the trunk is the offline one, (\d+), and the break is at the section's other edge, at (\d+)\.$/.exec(why);
                    // The section named is what the Offline row shows.
                    const [, lo, hi] = /the offline rooms, (\d+) to (\d+), are one section/.exec(why);
                    const now = await readPlan(page);
                    expect(now.offline, `seed ${seed}`).toMatch(new RegExp(`^${lo} to ${hi} · MAC `));
                    // The end of the trunk: of the trunk's two end rooms, 201 and
                    // 216, the one that reads Offline (exactly one does),
                    // an edge of the section, and the end of the trunk as
                    // the page now draws it (solved, so the route is
                    // shown): the stub that ends the trunk lies in it, and
                    // the Trunk row runs out to it. That is chain index 15.
                    expect(now.rooms.filter((r) => (r.room === 201 || r.room === 216) && r.word === 'Offline')
                        .map((r) => String(r.room)), `seed ${seed}: the offline one of the two end rooms`).toEqual([end]);
                    expect([lo, hi], `seed ${seed}: the end of the trunk is an edge of the section`).toContain(end);
                    expect([lo, hi].filter((r) => r === '201' || r === '216'), `seed ${seed}: the edge at 201 or 216`)
                        .toEqual([end]);
                    expect(now.tailIn, `seed ${seed}: the drawn trunk ends in the room named`).toBe(Number(end));
                    expect(now.trunk, `seed ${seed}`).toMatch(new RegExp(` to ${end}$`));
                    expect(B.roomAt(job, 15), `seed ${seed}: chain index 15`).toBe(Number(end));
                    // The room at the break: the section's other edge, and
                    // one of the two rooms the finding names, the offline
                    // one; the other room of the pair reads Online.
                    expect(last, `seed ${seed}: the other edge`).toBe(end === lo ? hi : lo);
                    expect([pair[1], pair[2]], `seed ${seed}: the break is at the room named`).toContain(last);
                    const across = pair[1] === last ? pair[2] : pair[1];
                    expect(now.rooms.find((r) => r.room === Number(across)).word, `seed ${seed}`).toBe('Online');
                    expect(now.rooms.find((r) => r.room === Number(last)).word, `seed ${seed}`).toBe('Offline');
                } else {
                    expect(said, `seed ${seed}`).toMatch(
                        /One controller left: \d+ is the troublemaker\. Found in 4 splits\. Splitting at the midpoint each time takes 4, wherever the troublemaker is\.$/);
                    expect(why, `seed ${seed}: the flaky job draws no reason line`).toBeNull();
                }

                // A pick once it is over: free, and the finding (and why)
                // stays put.
                const after = 201 + (seed % 16);
                await room(page, after).click();
                const done = B.pick(job, after);
                expect(done.code, `seed ${seed}`).toBe('done');
                await expectPageShows(page, B, job, done.text, done.reason);
                expect(done.text, `seed ${seed}`).toMatch(kind === 'flaky'
                    ? /^This job is finished\. \d+ is the troublemaker\. Found in 4 splits\. .* New job deals another\.$/
                    : /^This job is finished\. The break is between \d+ and \d+\. .* Found in [12] stops?[.,] .* New job deals another\.$/);
                if (kind !== 'flaky') expect((await readPlan(page)).why, `seed ${seed}`).toBe(why);
                // The score line of the finding sentence is carried whole.
                expect(done.text, `seed ${seed}`).toContain(/(Found in .*)$/.exec(said)[1]);
            }
            // The scores the page quotes, held on every deal.
            if (kind === 'layout') expect(tally).toEqual(SEEDS.map(() => 1));
            if (kind === 'flaky') expect(tally).toEqual(SEEDS.map(() => 4));
            if (kind === 'no-layout') {
                expect(Math.max(...tally)).toBeLessThanOrEqual(2);
                // The highest offline room is the wrong end on some deals:
                // the two-stop path really was walked.
                expect(tally).toContain(2);
                expect(tally).toContain(1);
            }
            // Anti-vacuity: the deals covered both ends of the trunk.
            expect([...heads].sort()).toEqual(['high', 'low']);
            expect(errors).toEqual([]);
        });
    }

    test('"New job" never redeals the fault already on the plan, and each job keeps its own place', async ({ page }) => {
        await open(page);
        const B = loadEngine();
        // Deal the opening job's own seed over the opening job.
        const before = await readPlan(page);
        await dealSeed(page, B.OPENING.layout);
        const after = await readPlan(page);
        expect([after.trunk, after.offline]).not.toEqual([before.trunk, before.offline]);
        expect(after.feedback).toMatch(/^New job\. Rooms \d+ to \d+ are offline\. Pick the controller where you would stop first\.$/);
        expect(after.count).toBe('0');

        // One miss on job 1, then away to job 3 and back: nothing lost.
        const live = after.rooms.filter((r) => r.word === 'Online').map((r) => r.room);
        const inside = live.sort((a, b) => a - b)[1];   // second-lowest live room
        await room(page, inside).click();
        const held = await readPlan(page);
        expect(held.count).toBe('1');
        await selectJob(page, 'flaky');
        await expect(count(page)).toHaveText('0');
        await room(page, 208).click();
        await selectJob(page, 'layout');
        expect(await readPlan(page)).toEqual(held);
        await selectJob(page, 'flaky');
        await expect(count(page)).toHaveText('1');
        await expect(feedback(page)).toHaveText(/^Trunk split past 208: /);
    });
});

// ══════════════════════════════════════════════════════════════════════
test.describe('bus section isolation: a wrong pick says what it found, truthfully', () => {

    test('job 1: dead both sides, a second look for free, live both sides, then the count in the score', async ({ page }) => {
        await open(page);
        // Each miss says which way along the drawn route the break lies,
        // and why; the why is drawn on its own line.
        const dead213 = 'The trunk was already dead when it got to 213, so the break is back along the ' +
            'route, toward the supervisor or router.';
        await room(page, 213).click();
        await expect(feedback(page)).toHaveText('Dead trunk on both sides of 213. The break is not here. ' + dead213);
        await expect(page.locator('#bsi-feedback .bsi-why')).toHaveText(dead213);
        await expect(count(page)).toHaveText('1');
        await expect(room(page, 213).locator('.bsi-badge')).toHaveText('×');
        await expect(room(page, 213)).toHaveAttribute('aria-label',
            'Room 213, MAC 13, offline, you stopped here and the break was on neither side');
        await expect(page.locator('#bsi-plan .bsi-link.is-break'), 'a miss marks nothing on the trunk').toHaveCount(0);

        await room(page, 213).click();
        await expect(feedback(page)).toHaveText(
            'You already stopped at 213. Dead trunk on both sides of 213. The break is not here. ' + dead213);
        await expect(count(page), 'looking again is free').toHaveText('1');

        await room(page, 204).click();
        await expect(feedback(page)).toHaveText('Live trunk on both sides of 204. The break is not here. ' +
            'The trunk is still live past 204, so the break is farther along the route, away from the ' +
            'supervisor or router.');
        await room(page, 201).click();
        await expect(feedback(page)).toHaveText('201 is the first controller on the trunk: the supervisor or ' +
            'router on one side, live trunk to 202 on the other. The break is not here. ' +
            'The trunk is still live past 201, so the break is farther along the route, away from the ' +
            'supervisor or router.');
        await room(page, 216).click();
        await expect(feedback(page)).toHaveText('216 is the end of the trunk: dead trunk toward 215, and nothing ' +
            'past it. The trunk was already dead when it got to 216, so the break is back along the route, ' +
            'toward the supervisor or router, where the dead section starts.');
        await expect(count(page)).toHaveText('4');
        await expect(feedback(page)).not.toHaveClass(/is-found/);
        // A miss ends on its reason: nothing after it.
        await expect(page.locator('#bsi-feedback .bsi-after')).toHaveCount(0);

        await room(page, 209).click();
        await expect(feedback(page)).toHaveText('Found it. The break is between 209 and 210. ' + JOB1_WHY +
            ' Found in 5 stops. Reading the layout first gets it in 1.');
        await expect(page.locator('#bsi-feedback .bsi-after')).toHaveText(' Found in 5 stops. Reading the layout first gets it in 1.');
        await expect(count(page)).toHaveText('5');
    });

    test('job 2: the wrong end of the offline list and the middle of it both say so', async ({ page }) => {
        await open(page);
        await selectJob(page, 'no-layout');
        // 201 to 205 are dark and the break is between 205 and 206. Each
        // stop says why from the offline list, the plan and what the stop
        // itself shows: no route is drawn. 201 and 216 share a wall on the
        // plan, and the two stops at them say the trunk does not join them.
        await room(page, 201).click();
        await expect(feedback(page)).toHaveText('201 is the end of the trunk: dead trunk toward 202, and nothing ' +
            'past it. On the plan 201 is next to 216, but the trunk does not join them. The trunk reaches ' +
            '201 through the offline section, so the break is at the other edge of the section, next to 205.');
        // The why is on its own line, after the line that already said this
        // is the end of the trunk.
        await expect(page.locator('#bsi-feedback .bsi-why')).toHaveText('On the plan 201 is next to 216, but ' +
            'the trunk does not join them. The trunk reaches 201 through the offline section, so the break ' +
            'is at the other edge of the section, next to 205.');
        // The result line has just named an end of the trunk. The Trunk
        // row beside it claims only that the route is not drawn — an
        // earlier draft said "route and ends not known" at this moment.
        await expect(page.locator('#bsi-r-trunk')).toHaveText('No layout: route not drawn');
        await room(page, 216).click();
        await expect(feedback(page)).toHaveText('216 is the first controller on the trunk: the supervisor ' +
            'or router on one side, live trunk to 215 on the other. The break is not here. The trunk comes ' +
            'in at 216 and runs in room order. On the plan 216 is next to 201, but the trunk does not join ' +
            'them. The first offline room it reaches is 205, so the break is next to 205.');
        await expect(page.locator('#bsi-r-trunk')).toHaveText('No layout: route not drawn');
        await expect(page.locator('#bsi-r-trunk')).not.toHaveText(/not known|ends/);
        await room(page, 210).click();
        await expect(feedback(page)).toHaveText('Live trunk on both sides of 210. The break is not here. ' +
            'The break sits between an online room and an offline one, so it is at an edge of the offline ' +
            'section, 201 to 205. 210 is not next to that section.');
        await room(page, 203).click();
        await expect(feedback(page)).toHaveText('Dead trunk on both sides of 203. The break is not here. ' +
            'A stop inside the offline section cannot say which way the supervisor or router is. A stop at ' +
            'either edge of it, 201 or 205, can.');
        // Four misses in, the route is still not drawn.
        await expect(page.locator('#bsi-plan')).toHaveClass(/is-routeless/);
        await expect(page.locator('#bsi-end')).toBeHidden();
        expect(readerPick(await readPlan(page)), 'only the other end is left to the method').toEqual([205]);

        await room(page, 205).click();
        await expect(feedback(page)).toHaveText('Found it. The break is between 205 and 206. ' + JOB2_WHY +
            ' Found in 5 stops. Reading the pattern first gets it in 1.');
        await expect(page.locator('#bsi-plan')).not.toHaveClass(/is-routeless/);
        // Found: the route is drawn now, and the call above the plan said
        // "until you find the break" rather than "is not drawn".
        await expect(page.locator('#bsi-r-trunk')).toHaveText('Supervisor or router, then 216 down to 201');
        await expect(page.locator('[data-bsi-brief="no-layout"]')).toContainText(
            'The route is not drawn until you find the break, and the call does not say which way the ' +
            'trunk leaves the electrical room, into 201 or into 216. What you have is the floor plan and ' +
            'the offline list: room numbers and MAC addresses.');
    });

    test('job 3: a split that cuts nothing off, a split that tells nothing new, and a repeat', async ({ page }) => {
        await open(page);
        await selectJob(page, 'flaky');
        await room(page, 216).click();
        await expect(feedback(page)).toHaveText('216 is the last controller on the trunk, so a split past it ' +
            'cuts nothing off. It still counts as a split. All 16 controllers are connected and flaky. ' +
            'May still hold the fault: 201 to 216.');
        await expect(count(page)).toHaveText('1');
        await expect(page.locator('#bsi-plan .bsi-link.is-split')).toHaveCount(0);
        await expect(page.locator('#bsi-plan .bsi-room.is-flaky')).toHaveCount(16);

        await room(page, 208).click();
        await expect(feedback(page)).toHaveText(/The connected part is stable, so the troublemaker is in the part cut off\. May still hold the fault: 209 to 216\.$/);
        // What the plan shows after that split, read off the controllers.
        await expect(page.locator('#bsi-plan .bsi-room.is-online')).toHaveCount(8);
        await expect(page.locator('#bsi-plan .bsi-room.is-offline')).toHaveCount(8);
        await expect(room(page, 208)).toHaveAttribute('aria-label', 'Room 208, MAC 8, online');
        await expect(room(page, 209)).toHaveAttribute('aria-label',
            'Room 209, MAC 9, offline, cut off by your split, may still be the troublemaker');
        await expect(page.locator('#bsi-r-offline')).toHaveText('209 to 216 · MAC 9 to 16 (cut off by your split)');
        await expect(page.locator('#bsi-r-suspects')).toHaveText('209 to 216 (8 may still hold the fault)');
        await expect(page.locator('#bsi-plan .bsi-link.is-split')).toHaveCount(1);

        await room(page, 203).click();
        await expect(feedback(page)).toHaveText('Trunk split past 203: 201 to 203 connected, 204 to 216 ' +
            'cut off. The connected part is stable, which the earlier splits already told you. ' +
            'May still hold the fault: 209 to 216.');
        await expect(count(page), 'a split that tells nothing still costs one').toHaveText('3');

        await room(page, 203).click();
        await expect(feedback(page)).toHaveText(
            'The trunk is already split past 203. May still hold the fault: 209 to 216.');
        await expect(count(page), 'the same split again is free').toHaveText('3');
        // One split at a time: the mark moved, it did not multiply.
        await expect(page.locator('#bsi-plan .bsi-link.is-split')).toHaveCount(1);
        expect((await readPlan(page)).marks).toEqual([{ mark: 'split', index: 2, between: [203, 204] }]);

        // The last controller with a split open: the pick rejoins the
        // trunk. A moment ago 201 to 203 read Online and 204 to 216 were cut
        // off; now all sixteen are connected and flaky, and the sentence
        // says so without a "still" about their connection or status.
        await room(page, 216).click();
        await expect(feedback(page)).toHaveText('216 is the last controller on the trunk, so a split past it ' +
            'cuts nothing off. It still counts as a split. All 16 controllers are connected and flaky. ' +
            'May still hold the fault: 209 to 216.');
        await expect(page.locator('#bsi-plan .bsi-room.is-flaky')).toHaveCount(16);
        await expect(page.locator('#bsi-plan .bsi-link.is-split')).toHaveCount(0);
        await expect(page.locator('#bsi-r-offline')).toHaveText('none');
        // And the call says the rule out loud.
        await expect(page.locator('[data-bsi-brief="flaky"]')).toContainText(
            'Only one split is open at a time: a new pick rejoins the trunk and splits it at the new spot.');
    });

    // Every state a second split can reach on the opening job, on the page:
    // sixteen first picks, then one second pick each, mirrored. This is
    // where "still connected" and "still flaky" used to be false of the
    // plan the reader was looking at.
    test('job 3: after any second split, the sentence, the rows and the mark all describe the trunk as it is', async ({ page }) => {
        const { errors } = await open(page);
        await selectJob(page, 'flaky');
        const B = loadEngine();
        let job = B.newJob('flaky', B.OPENING.flaky);
        let regained = 0;
        let played = 0;
        for (let first = 201; first <= 216; first++) {
            // A second pick well away from the first, on either side of it.
            const second = first <= 208 ? first + 6 : first - 6;
            await room(page, first).click();
            const r1 = B.pick(job, first);
            const before = await expectPageShows(page, B, job, r1.text);
            await room(page, second).click();
            const r2 = B.pick(job, second);
            const after = await expectPageShows(page, B, job, r2.text);
            expect(r2.text, `${first} then ${second}`).not.toMatch(/still connected|still flaky|went stable|\bstays?\b/);
            const was = Object.fromEntries(before.rooms.map((r) => [r.room, r.word]));
            if (after.rooms.some((r) => was[r.room] === 'Offline' && r.word !== 'Offline')) regained += 1;
            played += 1;
            // Deal the opening fault again for the next pair.
            await dealSeed(page, B.OPENING.flaky + 1);
            await dealSeed(page, B.OPENING.flaky);
            job = B.nextJob('flaky', B.OPENING.flaky,
                B.nextJob('flaky', B.OPENING.flaky + 1, job));
            expect(B.sameFault(job, B.newJob('flaky', B.OPENING.flaky)), 'the opening fault is back').toBe(true);
            await expectPageShows(page, B, job, 'New job. ' + B.view(job).prompt);
        }
        expect(played).toBe(16);
        // Anti-vacuity: in half of them the second split reconnected rooms
        // the first had cut off — the case the old wording got wrong.
        expect(regained).toBeGreaterThanOrEqual(8);
        expect(errors).toEqual([]);
    });
});

// ══════════════════════════════════════════════════════════════════════
test.describe('bus section isolation: reachable without a mouse or colour', () => {

    // Press `key` until the focused element matches; fail rather than spin.
    async function tabTo(page, selector, key) {
        for (let i = 0; i < 160; i++) {
            if (await page.evaluate((s) => Boolean(document.activeElement &&
                document.activeElement.matches(s)), selector)) return i;
            await page.keyboard.press(key || 'Tab');
        }
        throw new Error('focus never reached ' + selector);
    }
    const focusedRoom = (page) => page.evaluate(() =>
        document.activeElement && document.activeElement.getAttribute('data-bsi-room'));
    const focusRing = (page) => page.evaluate(() => {
        const cs = getComputedStyle(document.activeElement);
        return {
            style: cs.outlineStyle,
            width: parseFloat(cs.outlineWidth),
            ringed: document.activeElement.matches(':focus-visible'),
        };
    });

    test('keyboard only: job 3 chosen, split four times and found, focus never lost', async ({ page }) => {
        const { errors } = await open(page);
        await tabTo(page, '[data-bsi-job="flaky"]');
        await page.keyboard.press('Enter');
        await expect(jobBtn(page, 'flaky')).toHaveAttribute('aria-pressed', 'true');
        await expect(jobBtn(page, 'flaky')).toBeFocused();
        expect(await focusRing(page)).toEqual({ style: 'solid', width: 2, ringed: true });

        // New job is next, then the controllers in room order.
        expect(await tabTo(page, '#bsi-new')).toBe(1);
        expect(await tabTo(page, '[data-bsi-room="201"]')).toBe(1);

        expect(await tabTo(page, '[data-bsi-room="208"]')).toBe(7);
        expect(await focusRing(page)).toEqual({ style: 'solid', width: 2, ringed: true });
        await page.keyboard.press('Enter');
        await expect(feedback(page)).toHaveText(/^Trunk split past 208: .* May still hold the fault: 209 to 216\.$/);
        expect(await focusedRoom(page), 'the plan is updated in place, so focus stays put').toBe('208');

        expect(await tabTo(page, '[data-bsi-room="212"]')).toBe(4);
        await page.keyboard.press('Space');
        await expect(feedback(page)).toHaveText(/May still hold the fault: 209 to 212\.$/);
        expect(await focusedRoom(page)).toBe('212');

        expect(await tabTo(page, '[data-bsi-room="210"]', 'Shift+Tab')).toBe(2);
        await page.keyboard.press('Enter');
        await expect(feedback(page)).toHaveText(/May still hold the fault: 211 to 212\.$/);

        expect(await tabTo(page, '[data-bsi-room="211"]')).toBe(1);
        await page.keyboard.press('Space');
        await expect(feedback(page)).toHaveText(/One controller left: 212 is the troublemaker\. Found in 4 splits\./);
        await expect(count(page)).toHaveText('4');
        expect(await focusedRoom(page)).toBe('211');

        // And a new deal, still from the keyboard.
        expect(await tabTo(page, '#bsi-new', 'Shift+Tab')).toBe(11);
        await page.keyboard.press('Enter');
        await expect(feedback(page)).toHaveText(/^New job\. All 16 controllers are flaky\./);
        await expect(page.locator('#bsi-new')).toBeFocused();
        expect(errors).toEqual([]);
    });

    test('keyboard only: jobs 1 and 2 chosen, a stop that misses and the stop that finds, focus never lost', async ({ page }) => {
        const { errors } = await open(page);
        await tabTo(page, '[data-bsi-job="layout"]');
        await page.keyboard.press('Enter');
        await expect(jobBtn(page, 'layout')).toHaveAttribute('aria-pressed', 'true');
        await expect(jobBtn(page, 'layout')).toBeFocused();
        expect(await focusRing(page)).toEqual({ style: 'solid', width: 2, ringed: true });

        // The other two jobs, New job, then the controllers in room order.
        expect(await tabTo(page, '[data-bsi-room="201"]')).toBe(4);
        expect(await tabTo(page, '[data-bsi-room="213"]')).toBe(12);
        expect(await focusRing(page)).toEqual({ style: 'solid', width: 2, ringed: true });
        await page.keyboard.press('Enter');
        await expect(feedback(page)).toHaveText(/^Dead trunk on both sides of 213\. The break is not here\./);
        await expect(count(page)).toHaveText('1');
        expect(await focusedRoom(page), 'the plan is updated in place, so focus stays put').toBe('213');

        expect(await tabTo(page, '[data-bsi-room="210"]', 'Shift+Tab')).toBe(3);
        await page.keyboard.press('Space');
        await expect(feedback(page)).toHaveText(/^Found it\. The break is between 209 and 210\. .* Found in 2 stops\./);
        await expect(count(page)).toHaveText('2');
        expect(await focusedRoom(page)).toBe('210');

        // Job 2 from the keyboard: back up to its button.
        expect(await tabTo(page, '[data-bsi-job="no-layout"]', 'Shift+Tab')).toBe(12);
        await page.keyboard.press('Enter');
        await expect(jobBtn(page, 'no-layout')).toHaveAttribute('aria-pressed', 'true');
        await expect(jobBtn(page, 'no-layout')).toBeFocused();
        await expect(count(page)).toHaveText('0');

        expect(await tabTo(page, '[data-bsi-room="201"]')).toBe(3);
        await page.keyboard.press('Space');
        await expect(feedback(page)).toHaveText(/^201 is the end of the trunk: dead trunk toward 202, and nothing past it\./);
        await expect(count(page)).toHaveText('1');
        expect(await focusedRoom(page)).toBe('201');

        expect(await tabTo(page, '[data-bsi-room="205"]')).toBe(4);
        await page.keyboard.press('Enter');
        await expect(feedback(page)).toHaveText(/^Found it\. The break is between 205 and 206\. .* Found in 2 stops\./);
        await expect(count(page)).toHaveText('2');
        expect(await focusedRoom(page)).toBe('205');
        await expect(page.locator('#bsi-end'), 'found: the route is drawn').toBeVisible();
        expect(errors).toEqual([]);
    });

    // codebase-issues #345: the trunk line (.bsi-link, z-index 2) runs over
    // a room along its corridor side, and painted over that edge of the
    // focus ring: the ring sits 3 to 5px in from the border edge, and the
    // line's 3px reached over its inner half. Read off the screen at a
    // phone's width and pixel ratio (at a ratio of 1 the 2px ring lands
    // across pixel edges and reads as a blend): on the corridor side of a room on each side of the
    // plan, both halves of the ring's band are the ring's colour, and at
    // least one point read lies on a trunk line, so the read is not of
    // bare floor.
    test.describe('at a phone pixel ratio', () => {
    test.use({ deviceScaleFactor: 3 });
    test('at phone width the focus ring is drawn over the trunk line', async ({ page }) => {
        const { errors } = await open(page, { width: 390 });
        await expect(jobBtn(page, 'layout')).toHaveAttribute('aria-pressed', 'true');
        const rgb = (page, token) => page.evaluate((t) => {
            const probe = document.createElement('span');
            probe.style.color = 'var(' + t + ')';
            document.body.appendChild(probe);
            const c = getComputedStyle(probe).color.match(/\d+/g).slice(0, 3).map(Number);
            probe.remove();
            return c;
        }, token);
        const ring = await rgb(page, '--accent');
        const line = await rgb(page, '--teal');
        const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        let onLine = 0;
        for (const n of ['203', '208', '212', '202']) {
            await tabTo(page, `.bsi-room[data-bsi-room="${n}"]`);
            expect(await focusRing(page)).toEqual({ style: 'solid', width: 2, ringed: true });
            // The card fades up into place on load: a read during that is
            // dimmed, and a place measured during it is off by the time
            // the picture is taken.
            await page.evaluate(() => Promise.all(document.getAnimations()
                .filter((a) => a.effect && a.effect.getTiming().iterations !== Infinity)
                .map((a) => a.finished.catch(() => null))));
            const geo = await page.evaluate(() => {
                const el = document.activeElement;
                const r = el.getBoundingClientRect();
                const side = el.getAttribute('data-bsi-sn');
                const pts = [];
                for (const f of [0.2, 0.35, 0.5, 0.65, 0.8]) {
                    for (const d of [3.5, 4.5]) {    // the ring's outer and inner half
                        pts.push(side === 'l' ? [r.right - d, r.top + f * r.height]
                            : side === 'r' ? [r.left + d, r.top + f * r.height]
                            : side === 't' ? [r.left + f * r.width, r.bottom - d]
                            : [r.left + f * r.width, r.top + d]);
                    }
                }
                // Where each drawn trunk line is: 3px along one edge of its link's box.
                const lines = Array.from(document.querySelectorAll('#bsi-plan .bsi-link'))
                    .filter((l) => !l.matches('.is-break, .is-split, .is-tail'))
                    .map((l) => {
                        const b = l.getBoundingClientRect();
                        const e = l.getAttribute('data-bsi-ln');
                        return e === 't' ? [b.left, b.top - 1, b.right, b.top + 2]
                            : e === 'b' ? [b.left, b.bottom - 2, b.right, b.bottom + 1]
                            : e === 'l' ? [b.left - 1, b.top, b.left + 2, b.bottom]
                            : [b.right - 2, b.top, b.right + 1, b.bottom];
                    });
                const inside = (p, q) => p[0] > q[0] && p[0] < q[2] && p[1] > q[1] && p[1] < q[3];
                // Whole CSS pixels, so the picture's origin is exactly the clip's.
                const x0 = Math.floor(r.left + scrollX) - 8;
                const y0 = Math.floor(r.top + scrollY) - 8;
                return {
                    side,
                    clip: { x: x0, y: y0, width: Math.ceil(r.right + scrollX) + 8 - x0, height: Math.ceil(r.bottom + scrollY) + 8 - y0 },
                    pts: pts.map((p) => ({ x: p[0] + scrollX - x0, y: p[1] + scrollY - y0, onLine: lines.some((q) => inside(p, q)) })),
                };
            });
            const png = await page.screenshot({ fullPage: true, clip: geo.clip });
            const px = await page.evaluate(async ({ b64, pts }) => {
                const img = new Image();
                img.src = 'data:image/png;base64,' + b64;
                await img.decode();
                const c = document.createElement('canvas');
                c.width = img.width;
                c.height = img.height;
                const g = c.getContext('2d');
                g.drawImage(img, 0, 0);
                const k = img.width / pts.w;
                return pts.list.map((p) => Array.from(g.getImageData(Math.floor(p.x * k), Math.floor(p.y * k), 1, 1).data.slice(0, 3)));
            }, { b64: png.toString('base64'), pts: { w: geo.clip.width, list: geo.pts } });
            geo.pts.forEach((p, i) => {
                if (p.onLine) onLine += 1;
                const where = `room ${n} (${geo.side}) point ${i}: rgb(${px[i]}), ring rgb(${ring}), line rgb(${line})`;
                expect(dist(px[i], ring) < dist(px[i], line) && dist(px[i], ring) < 60, where).toBe(true);
            });
        }
        expect(onLine, 'some of the points read lie on a trunk line').toBeGreaterThan(0);
        expect(errors).toEqual([]);
    });
    });

    test('every control is a real button with a name that carries room, MAC and status', async ({ page }) => {
        await open(page);
        // Read through the accessibility tree, not the attribute.
        await expect(page.getByRole('button', { name: 'Room 201, MAC 1, online', exact: true })).toHaveCount(1);
        await expect(page.getByRole('button', { name: 'Room 216, MAC 16, offline', exact: true })).toHaveCount(1);
        await expect(page.getByRole('button', { name: /^Room 2\d\d, MAC \d{1,2}, (online|offline|flaky)/ })).toHaveCount(16);
        await expect(page.getByRole('button', { name: 'New job', exact: true })).toHaveCount(1);
        await expect(page.getByRole('group', { name: 'Job' }).getByRole('button')).toHaveCount(3);
        await expect(page.getByRole('group', { name: 'Floor plan · pick a controller' }).getByRole('button')).toHaveCount(16);

        // Nothing clickable in the widget is anything but a <button>.
        expect(await game(page).evaluate((g) => Array.from(g.querySelectorAll('*')).filter((el) =>
            el.tagName !== 'BUTTON' && (el.hasAttribute('tabindex') || el.hasAttribute('onclick') ||
                el.getAttribute('role') === 'button' || el.tagName === 'A')).length)).toBe(0);
        expect(await game(page).locator('button').evaluateAll((bs) => bs.every((b) => b.type === 'button'))).toBe(true);

        // Exactly one job pressed, and it is the one whose call is shown.
        for (const kind of KINDS) {
            await selectJob(page, kind);
            await expect(game(page).locator('[data-bsi-job][aria-pressed="true"]')).toHaveCount(1);
            await expect(jobBtn(page, kind)).toHaveAttribute('aria-pressed', 'true');
            await expect(game(page).locator('[data-bsi-brief]:not([hidden])')).toHaveCount(1);
            await expect(game(page).locator(`[data-bsi-brief="${kind}"]`)).toBeVisible();
        }
    });

    test('results go through one polite live region', async ({ page }) => {
        await open(page);
        const live = page.locator('main [aria-live], main [role="status"], main [role="alert"]');
        await expect(live).toHaveCount(1);
        await expect(live).toHaveAttribute('id', 'bsi-feedback');
        await expect(live).toHaveAttribute('aria-live', 'polite');
        await expect(live).toHaveAttribute('role', 'status');
        // The node is updated, never replaced — a swapped node is a region
        // a screen reader has stopped listening to.
        await page.evaluate(() => { document.getElementById('bsi-feedback').dataset.same = 'yes'; });
        await room(page, 213).click();
        await selectJob(page, 'flaky');
        await dealSeed(page, 3);
        await expect(live).toHaveAttribute('data-same', 'yes');
        await expect(live).toHaveText(/^New job\. /);
    });

    test('status is a word, a shape and a border, not only a colour', async ({ page }) => {
        await open(page);
        const cue = (sel) => page.locator(sel).first().evaluate((b) => {
            const glyph = getComputedStyle(b.querySelector('.bsi-glyph'));
            return {
                word: b.querySelector('.bsi-room-word').textContent,
                wordShown: b.querySelector('.bsi-room-word').getClientRects().length > 0,
                border: getComputedStyle(b).borderTopStyle,
                // filled dot / hollow ring / turned square
                shape: [glyph.borderTopLeftRadius, glyph.borderTopWidth, glyph.transform !== 'none'].join('|'),
            };
        });
        const online = await cue('#bsi-plan .bsi-room.is-online');
        const offline = await cue('#bsi-plan .bsi-room.is-offline');
        await selectJob(page, 'flaky');
        const flaky = await cue('#bsi-plan .bsi-room.is-flaky');

        expect([online.word, offline.word, flaky.word]).toEqual(['Online', 'Offline', 'Flaky']);
        expect([online.wordShown, offline.wordShown, flaky.wordShown]).toEqual([true, true, true]);
        expect([online.border, offline.border, flaky.border]).toEqual(['solid', 'dashed', 'dotted']);
        expect(new Set([online.shape, offline.shape, flaky.shape]).size, 'three different glyph shapes').toBe(3);

        // The marks on the trunk differ in shape too: a split is a bordered
        // square, a break is a borderless cross.
        await room(page, 208).click();
        const split = await page.locator('#bsi-plan .bsi-link.is-split').evaluate((el) =>
            getComputedStyle(el, '::after').borderTopWidth);
        // What may still hold the fault is the "?" on a solid tile, and
        // nothing drawn along a wall: a bar there would read as a stretch
        // of trunk, which is a line along a wall too.
        const suspects = await page.locator('#bsi-plan .bsi-room.is-suspect').evaluateAll((els) => els.map((b) => {
            const badge = b.querySelector('.bsi-badge');
            return {
                bar: getComputedStyle(b).boxShadow,
                before: getComputedStyle(b, '::before').content,
                glyph: badge.textContent,
                tile: getComputedStyle(badge).backgroundColor === getComputedStyle(badge).borderTopColor,
            };
        }));
        expect(suspects).toHaveLength(8);
        for (const s of suspects) expect(s).toEqual({ bar: 'none', before: 'none', glyph: '?', tile: true });
        await selectJob(page, 'layout');
        await room(page, 210).click();
        const brk = await page.locator('#bsi-plan .bsi-link.is-break').evaluate((el) =>
            getComputedStyle(el, '::after').borderTopWidth);
        expect([split, brk]).toEqual(['2px', '0px']);
        // And the pressed job is marked by more than its border colour.
        expect(await jobBtn(page, 'layout').evaluate((b) => getComputedStyle(b).boxShadow)).not.toBe('none');
        expect(await jobBtn(page, 'flaky').evaluate((b) => getComputedStyle(b).boxShadow)).toBe('none');
    });

    test('nothing in the game moves: no transition, no animation', async ({ page }) => {
        await open(page);
        await selectJob(page, 'flaky');
        await room(page, 208).click();
        const moving = await game(page).evaluate((g) => {
            const out = [];
            for (const el of [g].concat(Array.from(g.querySelectorAll('*')))) {
                for (const pseudo of [null, '::before', '::after']) {
                    const cs = getComputedStyle(el, pseudo);
                    const timed = cs.transitionDuration.split(',').some((d) => parseFloat(d) > 0);
                    if (timed || cs.animationName !== 'none') out.push(el.className + (pseudo || ''));
                }
            }
            const running = document.getAnimations().filter((a) => a.effect && g.contains(a.effect.target));
            return { out, running: running.length, scanned: g.querySelectorAll('*').length };
        });
        expect(moving.scanned).toBeGreaterThan(100);
        expect(moving.out).toEqual([]);
        expect(moving.running).toBe(0);
    });

    // Asked for reduced motion, the site's global rule gives every property
    // a 0.01ms transition. The game has to keep working under it, and
    // still have nothing of its own that moves.
    test('with reduced motion asked for, the jobs play the same and nothing animates', async ({ page }) => {
        const { errors } = await open(page, { motion: 'reduce' });
        expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
        await room(page, 213).click();
        await expect(feedback(page)).toHaveText('Dead trunk on both sides of 213. The break is not here. ' +
            'The trunk was already dead when it got to 213, so the break is back along the route, toward ' +
            'the supervisor or router.');
        await room(page, 210).click();
        await expect(feedback(page)).toHaveText('Found it. The break is between 209 and 210. ' + JOB1_WHY +
            ' Found in 2 stops. Reading the layout first gets it in 1.');
        await expect(page.locator('#bsi-plan .bsi-link.is-break')).toHaveCount(1);

        await selectJob(page, 'no-layout');
        await expect(page.locator('#bsi-end')).toBeHidden();
        await room(page, 205).click();
        await expect(page.locator('#bsi-end')).toBeVisible();

        await selectJob(page, 'flaky');
        const B = loadEngine();
        expect(await playByMethod(page, B, B.newJob('flaky', B.OPENING.flaky))).toBe(4);

        const motion = await game(page).evaluate((g) => {
            let longest = 0;
            const named = [];
            for (const el of [g].concat(Array.from(g.querySelectorAll('*')))) {
                const cs = getComputedStyle(el);
                for (const d of cs.transitionDuration.split(',')) longest = Math.max(longest, parseFloat(d));
                if (cs.animationName !== 'none') named.push(el.className);
            }
            return { longest, named };
        });
        // 0.01ms, as seconds — the site's rule and nothing longer.
        expect(motion.longest).toBeLessThanOrEqual(0.00001);
        expect(motion.named).toEqual([]);
        expect(errors).toEqual([]);
    });
});

// ══════════════════════════════════════════════════════════════════════
test.describe('bus section isolation: the floor plan', () => {

    // Everything the plan draws, measured from its own corner (see
    // installGeometry). Rooms in room order, links in room order (link i
    // joins 201 + i and 202 + i), then the two ends of the trunk.
    async function geometry(page) {
        return page.evaluate(async () => {
            const geo = window.__bsiGeo;
            const plan = document.getElementById('bsi-plan');
            // The card's entrance animation moves the plan on load. Let
            // every finite animation on the plan, on anything that holds
            // it or on anything in it land before the plan is measured.
            await Promise.all(document.getAnimations()
                .filter((a) => a.effect && a.effect.target &&
                    (a.effect.target.contains(plan) || plan.contains(a.effect.target)) &&
                    a.effect.getComputedTiming().endTime !== Infinity)
                .map((a) => a.finished.catch(() => null)));
            const q = (sel) => plan.querySelector(sel);
            const ends = (el) => geo.line(el).ends.map(geo.roomAt);
            return {
                plan: geo.box(plan),
                rooms: geo.rooms().map((r) => r.box),
                links: Array.from(plan.querySelectorAll('.bsi-link:not(.is-cap)')).map((el) => ({
                    line: geo.line(el), ends: ends(el) })),
                headLink: { line: geo.line(q('.bsi-link.is-cap:not(.is-tail)')),
                    ends: ends(q('.bsi-link.is-cap:not(.is-tail)')) },
                tailLink: { line: geo.line(q('.bsi-link.is-tail')), ends: ends(q('.bsi-link.is-tail')) },
                head: geo.box(document.getElementById('bsi-head')),
                end: geo.box(document.getElementById('bsi-end')),
                hall: geo.box(q('.bsi-space.is-hall')),
                core: geo.box(q('.bsi-space.is-core')),
            };
        });
    }

    const overlaps = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0.5 &&
        Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0.5;
    const inBox = (p, r) => p[0] > r.l + 0.5 && p[0] < r.r - 0.5 && p[1] > r.t + 0.5 && p[1] < r.b - 0.5;

    // What makes the two plan sentences of the no-layout job true of the
    // page: consecutive rooms are neighbours on the plan and on the trunk;
    // 201 and 216 are neighbours on the plan and NOT on the trunk; and that
    // is the only pair of plan neighbours the trunk does not join.
    function expectPlan(g, headEnd, where) {
        const [first, last] = headEnd === 'low' ? [201, 216] : [216, 201];
        const R = (n) => g.rooms[n - 201];
        expect(g.rooms, where).toHaveLength(16);
        expect(g.links, where).toHaveLength(15);
        for (let i = 0; i < 15; i++) {
            const pair = `${201 + i}-${202 + i}`;
            const wall = sharedWall(g.rooms[i], g.rooms[i + 1]);
            expect(wall, `${where}: ${pair} share a wall`).not.toBeNull();
            expect(wall.to - wall.from, `${where}: ${pair}, a real length of wall`).toBeGreaterThan(20);
            // Its own link: one end of the drawn line in each room.
            expect(g.links[i].ends.slice().sort(), `${where}: link ${i} joins ${pair}`)
                .toEqual([201 + i, 202 + i]);
        }
        // 201 and 216: one wall between them, a long one...
        const wall = sharedWall(R(201), R(216));
        expect(wall, `${where}: 201 and 216 share a wall`).not.toBeNull();
        expect(wall.to - wall.from, where).toBeGreaterThan(20);
        // ...and nothing the trunk draws joins them. No line has an end in
        // each, and no line so much as crosses into both.
        const every = g.links.concat([g.headLink, g.tailLink]);
        for (const [k, l] of every.entries()) {
            expect(l.ends.slice().sort(), `${where}: line ${k} joins 201 and 216`).not.toEqual([201, 216]);
            expect(overlaps(l.line, R(201)) && overlaps(l.line, R(216)), `${where}: line ${k} crosses both`)
                .toBe(false);
        }
        // The one false neighbour: no other two rooms that are not
        // consecutive share a wall.
        const extra = [];
        for (let a = 201; a <= 216; a++) {
            for (let b = a + 2; b <= 216; b++) {
                if (sharedWall(R(a), R(b)) && !(a === 201 && b === 216)) extra.push(`${a}|${b}`);
            }
        }
        expect(extra, `${where}: plan neighbours the trunk does not join`).toEqual([]);

        // The drop from the supervisor or router: from inside its box into
        // the first room on the trunk.
        const [top, bottom] = g.headLink.line.ends;
        expect(inBox(top, g.head), `${where}: the drop starts in the supervisor or router's box`).toBe(true);
        expect(g.headLink.ends[1], `${where}: the drop lands in ${first}`).toBe(first);
        expect(bottom[1]).toBeGreaterThan(top[1]);
        // The box sits over both drops, so its place says nothing about
        // which one is in use: over the middle of 201 and of 216.
        expect(g.head.l < R(201).cx && g.head.r > R(216).cx, `${where}: the box spans both drops`).toBe(true);
        // The stub that ends the trunk lies in the last room, and stops
        // short of the 201 | 216 wall.
        expect(g.tailLink.ends, `${where}: the stub lies in ${last}`).toEqual([last, last]);
        const gap = Math.min(...g.tailLink.line.ends.map((p) => Math.abs(p[0] - wall.at)));
        expect(gap, `${where}: the stub stops short of the wall`).toBeGreaterThan(6);
        // The tag: in the corridor, clear of the core, all on the last
        // room's side of the wall.
        expect(g.end.l >= g.hall.l - 0.5 && g.end.r <= g.hall.r + 0.5 &&
            g.end.t >= g.hall.t - 0.5 && g.end.b <= g.hall.b + 0.5, `${where}: the end tag is in the corridor`)
            .toBe(true);
        expect(overlaps(g.end, g.core), `${where}: the end tag is clear of the core`).toBe(false);
        expect(last === 216 ? g.end.l >= wall.at - 0.5 : g.end.r <= wall.at + 0.5,
            `${where}: the end tag is on ${last}'s side`).toBe(true);
    }

    for (const width of [1280, 768, 375, 320]) {
        test(`${width}px: neighbours share a wall and a link, 201 and 216 share a wall and nothing else, both ends`, async ({ page }) => {
            const { errors } = await open(page, { width });
            // Job 1 opening: the supervisor or router feeds 201.
            const low = await geometry(page);
            expectPlan(low, 'low', `${width}px job 1`);
            // Job 3 opening: also the 201 end, nothing found yet.
            await selectJob(page, 'flaky');
            const three = await geometry(page);
            expectPlan(three, 'low', `${width}px job 3`);
            // Job 2 open: route hidden, the ends parked at the 201 end.
            await selectJob(page, 'no-layout');
            const parked = await geometry(page);
            expectPlan(parked, 'low', `${width}px job 2, unsolved`);
            // Job 2 solved: it feeds 216, so the drop, the stub and the tag
            // move, and nothing else does.
            await room(page, 205).click();
            await expect(page.locator('#bsi-end')).toBeVisible();
            const high = await geometry(page);
            expectPlan(high, 'high', `${width}px job 2, solved`);

            for (const [name, g] of [['job 3', three], ['job 2 unsolved', parked], ['job 2 solved', high]]) {
                expect(g.rooms, `${width}px ${name}: the rooms do not move`).toEqual(low.rooms);
                expect(g.head, `${width}px ${name}: the supervisor or router's box does not move`).toEqual(low.head);
                expect(g.plan.b - g.plan.t, `${width}px ${name}: the plan is the same height`)
                    .toBeCloseTo(low.plan.b - low.plan.t, 1);
                expect(g.hall, `${width}px ${name}`).toEqual(low.hall);
            }
            expect(errors).toEqual([]);
        });
    }

    // While job 2 is unsolved, two deals that feed opposite ends must draw
    // the same plan. They cannot be identical — their offline rooms differ —
    // so every room's status (its class, its name, its word and its badge) is
    // set aside, and the rest of the plan must match to the character: no
    // class, attribute, inline style or position may say which way the trunk
    // leaves the electrical room. The drop, the stub and the tag must also be
    // exactly what job 1's opening (the 201 end) has, and hidden.
    test('job 2, unsolved: nothing on the plan says which way the trunk leaves the electrical room', async ({ page }) => {
        const { errors } = await open(page);
        const B = loadEngine();
        const ends = () => page.evaluate(() => {
            const plan = document.getElementById('bsi-plan');
            return ['.bsi-link.is-cap:not(.is-tail)', '.bsi-link.is-tail', '#bsi-end', '#bsi-head']
                .map((sel) => plan.querySelector(sel).outerHTML);
        });
        const look = () => page.evaluate(() => {
            const plan = document.getElementById('bsi-plan');
            const copy = plan.cloneNode(true);
            for (const el of copy.querySelectorAll('.bsi-room')) {
                el.removeAttribute('class');
                el.removeAttribute('aria-label');
            }
            for (const el of copy.querySelectorAll('.bsi-room-word')) el.textContent = '';
            for (const el of copy.querySelectorAll('.bsi-badge')) {
                el.removeAttribute('hidden');
                el.textContent = '';
            }
            const geo = window.__bsiGeo;
            const vis = (sel) => getComputedStyle(plan.querySelector(sel)).visibility;
            return {
                dom: copy.outerHTML,
                boxes: Array.from(plan.children).filter((el) => !el.classList.contains('bsi-room'))
                    .map((el) => geo.box(el)),
                hidden: ['.bsi-link.is-cap:not(.is-tail)', '.bsi-link.is-tail', '#bsi-end'].map(vis),
                links: Array.from(plan.querySelectorAll('.bsi-link')).map((el) => getComputedStyle(el).visibility),
                head: vis('#bsi-head'),
                routeless: plan.classList.contains('is-routeless'),
            };
        });

        const fromJob1 = await ends();
        await selectJob(page, 'no-layout');
        let job = B.newJob('no-layout', B.OPENING['no-layout']);
        expect(job.headEnd, 'the opening job feeds 216').toBe('high');
        const high = await look();
        expect(await ends(), 'parked exactly where job 1 has them').toEqual(fromJob1);
        // A stop that finds nothing does not unpark anything.
        await room(page, 210).click();
        expect((await look()).dom).toBe(high.dom);

        // A deal that feeds 201.
        const seed = SEEDS.find((s) => B.nextJob('no-layout', s, job).headEnd === 'low');
        expect(seed, 'a seed among SEEDS deals a job fed from 201').toBeDefined();
        await dealSeed(page, seed);
        job = B.nextJob('no-layout', seed, job);
        expect(job.headEnd).toBe('low');
        const low = await look();
        expect(low.dom, 'the plan, statuses set aside, is the same for both ends').toBe(high.dom);
        expect(low.boxes, 'and every space, link, box and tag is in the same place').toEqual(high.boxes);
        expect(await ends()).toEqual(fromJob1);
        for (const v of [high, low]) {
            expect(v.routeless).toBe(true);
            expect(v.hidden, 'the drop, the stub and the tag are hidden').toEqual(['hidden', 'hidden', 'hidden']);
            expect(v.links.every((x) => x === 'hidden'), 'no link is visible').toBe(true);
            expect(v.links).toHaveLength(17);
            expect(v.head, 'the box itself stays drawn').toBe('visible');
        }
        // Anti-vacuity: the comparison reads what it should (the places of
        // the rooms and links are in it), and it does see the ends move
        // once a job fed from 216 is solved.
        expect(high.dom).toContain('data-bsi-room="216"');
        expect(high.dom).toContain('--bsi-cw: 6 / 8');
        expect(high.dom.match(/class="bsi-link/g)).toHaveLength(17);
        await dealSeed(page, B.OPENING['no-layout']);
        job = B.nextJob('no-layout', B.OPENING['no-layout'], job);
        expect(job.headEnd).toBe('high');
        expect((await look()).dom).toBe(high.dom);
        for (let guard = 0; guard < 2 && !job.solved; guard++) {
            const pick = B.method(job)[0];
            await room(page, pick).click();
            B.pick(job, pick);
        }
        expect(job.solved).toBe(true);
        expect(await ends(), 'solved and fed from 216: the ends are no longer parked').not.toEqual(fromJob1);
        expect(errors).toEqual([]);
    });

    test('the spaces that are not rooms are aria-hidden, unfocusable and not picks', async ({ page }) => {
        const { errors } = await open(page);
        const spaces = page.locator('#bsi-plan .bsi-space');
        await expect(spaces).toHaveCount(7);
        const facts = await spaces.evaluateAll((els) => els.map((el) => {
            el.focus();
            return {
                kind: el.className,
                tag: el.tagName,
                hidden: el.getAttribute('aria-hidden'),
                tabindex: el.getAttribute('tabindex'),
                role: el.getAttribute('role'),
                focused: document.activeElement === el,
                focusables: el.querySelectorAll('a, button, input, select, textarea, [tabindex]').length,
                label: el.textContent,
            };
        }));
        expect(facts.map((f) => f.kind)).toEqual(['bsi-space is-hall', 'bsi-space is-core', 'bsi-space is-stair',
            'bsi-space is-elev', 'bsi-space is-wc', 'bsi-space is-stair', 'bsi-space is-elec']);
        expect(facts.map((f) => f.label)).toEqual(['Corridor', '', 'Stair', 'Elev.', 'Restrooms', 'Stair', 'Elec.']);
        for (const f of facts) {
            expect([f.tag, f.hidden, f.tabindex, f.role, f.focused, f.focusables], f.kind)
                .toEqual(['SPAN', 'true', null, null, false, 0]);
        }
        // The links are decoration to a screen reader too.
        expect(await page.locator('#bsi-plan .bsi-link').evaluateAll((els) =>
            els.every((el) => el.getAttribute('aria-hidden') === 'true'))).toBe(true);
        // Out of the accessibility tree: the plan's group holds the box,
        // the sixteen rooms and nothing a space says. The two short labels
        // are matched without their full stop, so a label spelt out in full
        // ("Elevator") is still caught (codebase-issues #291).
        const tree = await page.getByRole('group', { name: 'Floor plan · pick a controller' }).ariaSnapshot();
        for (const word of ['Corridor', 'Stair', 'Elev', 'Restrooms', 'Elec']) expect(tree).not.toContain(word);
        expect(tree).toContain('Supervisor or router');
        // Clicking a space is not a pick.
        const before = await feedback(page).textContent();
        await page.locator('#bsi-plan .bsi-space.is-elec').click({ position: { x: 6, y: 6 } });
        await page.locator('#bsi-plan .bsi-space.is-hall').click({ position: { x: 4, y: 4 } });
        await expect(count(page)).toHaveText('0');
        await expect(feedback(page)).toHaveText(before);
        expect(errors).toEqual([]);
    });

    // A break or a split is drawn ON the partition between the two rooms the
    // link joins, at every width: not at the middle of the link's box, which
    // on a link beside a corner room is off the wall. On a job 3 fed from
    // 201 a split past room r marks the link between r and r + 1. With the
    // troublemaker in 216 every one of those splits leaves it cut off, so
    // the job stays open until the last of them, and fifteen picks put a
    // mark on every link in turn. (The opening job's troublemaker is in 212:
    // the split past 212 would solve it and stop the walk there.)
    for (const width of [1280, 768, 375, 320]) {
        test(`${width}px: every mark sits on the wall between the two rooms its link joins`, async ({ page }) => {
            const { errors } = await open(page, { width });
            await selectJob(page, 'flaky');
            const B = loadEngine();
            const seed = 24;
            const job = B.nextJob('flaky', seed, B.newJob('flaky', B.OPENING.flaky));
            expect([job.headEnd, B.roomAt(job, job.fault.index)], 'fed from 201, troublemaker in 216')
                .toEqual(['low', 216]);
            await dealSeed(page, seed);
            for (let r = 201; r <= 215; r++) {
                await room(page, r).click();
                const said = B.pick(job, r);
                expect(said.solved, `split past ${r}`).toBe(r === 215);
                const m = await page.evaluate(() => {
                    const geo = window.__bsiGeo;
                    const el = document.querySelector('#bsi-plan .bsi-link.is-split');
                    const links = Array.from(document.querySelectorAll('#bsi-plan .bsi-link:not(.is-cap)'));
                    return { index: links.indexOf(el), at: geo.mark(el), rooms: geo.rooms().map((x) => x.box) };
                });
                expect(m.index, `${width}px split past ${r}`).toBe(r - 201);
                const wall = sharedWall(m.rooms[r - 201], m.rooms[r - 200]);
                expect(onWall(m.at, wall), `${width}px: the mark for ${r}-${r + 1} at ` +
                    `${m.at.map((n) => n.toFixed(1))} is on their wall ${JSON.stringify(wall)}`).toBe(true);
            }
            expect(errors).toEqual([]);
        });
    }

    // Does everything in the game fit at the current viewport width? The
    // margins measured here are sub-pixel, so the fonts are waited for
    // first, every time: a fallback face has other advances.
    async function expectFits(page, width, state) {
        const m = await page.evaluate(async () => {
            await document.fonts.ready;
            const doc = document.documentElement;
            const g = document.getElementById('bsi-game').getBoundingClientRect();
            const shown = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
            const all = Array.from(document.querySelectorAll('#bsi-game *')).filter(shown);
            const rect = (el) => el.getBoundingClientRect();
            const inside = (a, b) => a.left >= b.left - 0.5 && a.right <= b.right + 0.5 &&
                a.top >= b.top - 0.5 && a.bottom <= b.bottom + 0.5;
            const head = document.getElementById('bsi-head');
            const px = (v) => parseFloat(v) || 0;
            // An element's text, measured on a Range: the glyphs' own boxes,
            // which a block's box cannot show (a block is as wide as its
            // parent whatever its text does, and a flex item's overflow
            // into its parent's padding stays inside the border).
            const text = (el) => {
                const range = document.createRange();
                range.selectNodeContents(el);
                return range.getBoundingClientRect();
            };
            const content = (el) => {
                const r = el.getBoundingClientRect();
                const cs = getComputedStyle(el);
                return { left: r.left + px(cs.borderLeftWidth) + px(cs.paddingLeft),
                    right: r.right - px(cs.borderRightWidth) - px(cs.paddingRight) };
            };
            // How far a run of text goes past a content box, across. Across
            // only: a text Range's height is the font's ascent and descent,
            // which this mono face sets taller than the line it sits on.
            const past = (t, c) => Math.max(c.left - t.left, t.right - c.right);
            const fmt = (n) => n.toFixed(2);
            // The end tag, the corridor it sits in, the 201 | 216 wall, and
            // which side of that wall the trunk ends on: the side the stub
            // that ends it lies on.
            const end = document.getElementById('bsi-end');
            const hall = document.querySelector('#bsi-plan .bsi-space.is-hall');
            const wall = (rect(document.querySelector('#bsi-plan [data-bsi-room="201"]')).right +
                rect(document.querySelector('#bsi-plan [data-bsi-room="216"]')).left) / 2;
            const stub = rect(document.querySelector('#bsi-plan .bsi-link.is-tail'));
            const endRight = (stub.left + stub.right) / 2 > wall;
            return {
                scrollWidth: doc.scrollWidth,
                clientWidth: doc.clientWidth,
                bodyScroll: document.body.scrollWidth,
                widget: [g.left, g.right],
                // Anything poking out of the widget's own box.
                outside: all.filter((el) => {
                    const r = el.getBoundingClientRect();
                    return r.left < g.left - 0.5 || r.right > g.right + 0.5;
                }).map((el) => el.className || el.id || el.tagName),
                // A controller whose own text does not stay inside its
                // border, with a hair to spare: text that only just
                // touches the border reads as clipped.
                clipped: Array.from(document.querySelectorAll('#bsi-plan .bsi-room')).filter((b) => {
                    const r = b.getBoundingClientRect();
                    return b.scrollWidth > b.clientWidth || Array.from(b.children).some((c) => {
                        if (c.getClientRects().length === 0) return false;
                        const cr = c.getBoundingClientRect();
                        return cr.right > r.right - 1.5 || cr.bottom > r.bottom - 1.5 || cr.left < r.left + 1.5;
                    });
                }).map((b) => b.getAttribute('data-bsi-room')),
                // Each controller's own text (its number, its MAC, and its
                // glyph with its status word) inside the room's CONTENT box,
                // the padding's inner edge. On the trunk-lane side the
                // padding is the lane plus a clearance, so text past it is
                // text on the trunk line; on the other side it is text on
                // the wall. The glyph is in the Range, turned diamond
                // included (a Range counts an element's transformed box).
                textOut: Array.from(document.querySelectorAll('#bsi-plan .bsi-room')).flatMap((b) => {
                    const c = content(b);
                    return ['.bsi-room-no', '.bsi-room-mac', '.bsi-room-state'].map((sel) => {
                        const over = past(text(b.querySelector(sel)), c);
                        return over > 0.5 ? `${b.getAttribute('data-bsi-room')} ${sel} ${fmt(over)}px` : null;
                    }).filter(Boolean);
                }),
                // Where a corner badge is shown, it clears the text beside it
                // by a pixel: the number and the MAC, wherever the line each
                // sits on (its own box, not its Range, which runs taller)
                // shares any height with the badge.
                badgeOnText: Array.from(document.querySelectorAll('#bsi-plan .bsi-room')).flatMap((b) => {
                    const badge = b.querySelector('.bsi-badge');
                    if (!shown(badge)) return [];
                    const g = badge.getBoundingClientRect();
                    return ['.bsi-room-no', '.bsi-room-mac'].map((sel) => {
                        const el = b.querySelector(sel);
                        const line = el.getBoundingClientRect();
                        if (Math.min(g.bottom, line.bottom) - Math.max(g.top, line.top) <= 0) return null;
                        const clear = g.left - text(el).right;
                        return clear < 1 ? `${b.getAttribute('data-bsi-room')} ${sel} ${fmt(clear)}px` : null;
                    }).filter(Boolean);
                }),
                badgesShown: Array.from(document.querySelectorAll('#bsi-plan .bsi-room .bsi-badge')).filter(shown).length,
                // Every label of a space, both ways. Across, its TEXT inside
                // the space's content box: the label itself is a block, as
                // wide as its space whatever its text does, so across its box
                // would prove nothing. Down, its own BOX inside the space,
                // top and bottom: the box is the line the text sits on (a
                // text Range runs taller than the line, see `past`).
                labels: Array.from(document.querySelectorAll('#bsi-plan .bsi-space-label')).flatMap((el) => {
                    const out = [];
                    const over = past(text(el), content(el.parentElement));
                    if (over > 0.5) out.push(`${el.textContent}: text ${fmt(over)}px past across`);
                    const lb = rect(el);
                    const sb = rect(el.parentElement);
                    if (lb.top < sb.top - 0.5) out.push(`${el.textContent}: box ${fmt(sb.top - lb.top)}px above its space`);
                    if (lb.bottom > sb.bottom + 0.5) {
                        out.push(`${el.textContent}: box ${fmt(lb.bottom - sb.bottom)}px below its space`);
                    }
                    return out;
                }),
                labelCount: document.querySelectorAll('#bsi-plan .bsi-space-label').length,
                // The supervisor or router's name inside its box; the end tag
                // inside the corridor and clear of the core (hidden or not:
                // it has the same place either way), and all of it on the
                // side of the 201 | 216 wall where the trunk ends, the side
                // the stub that ends it lies on.
                headFits: head.scrollWidth <= head.clientWidth && head.scrollHeight <= head.clientHeight,
                endInHall: inside(rect(end), rect(hall)),
                endOnItsSide: endRight ? rect(end).left >= wall - 0.5 : rect(end).right <= wall + 0.5,
                endClearOfCore: (() => {
                    const a = rect(end);
                    const b = rect(document.querySelector('#bsi-plan .bsi-space.is-core'));
                    return a.top >= b.bottom - 0.5 || a.bottom <= b.top + 0.5;
                })(),
                // ...and short of the corridor's far wall, by 3px at least.
                // The tag starts at the 201 | 216 wall and runs along the
                // corridor toward the far end of its run; past the
                // corridor's own padding edge it paints over the wall, and
                // then over the next room. The 3px is room for a renderer
                // whose glyph advances are neither walk's: one that rounds
                // them to device pixels at a real ratio of 2 draws 0.55rem
                // mono 5.5px a character, which makes the twelve-character
                // tag 2.64px wider than the phone walk below draws it
                // (5.28px a character).
                endFloor: (() => {
                    const e = rect(end);
                    const h = rect(hall);
                    const cs = getComputedStyle(hall);
                    return endRight ? h.right - px(cs.borderRightWidth) - e.right : e.left - h.left - px(cs.borderLeftWidth);
                })(),
                // The status word of every controller is on screen.
                words: Array.from(document.querySelectorAll('#bsi-plan .bsi-room-word')).filter(shown).length,
                measured: all.length,
            };
        });
        const where = `${width}px, ${state}`;
        expect(m.measured, where).toBeGreaterThan(80);
        expect(m.words, where).toBe(16);
        expect(m.scrollWidth, `${where}: page scrolls sideways`).toBeLessThanOrEqual(m.clientWidth);
        expect(m.bodyScroll, `${where}: body scrolls sideways`).toBeLessThanOrEqual(width);
        expect(m.widget[0], where).toBeGreaterThanOrEqual(0);
        expect(m.widget[1], where).toBeLessThanOrEqual(width);
        expect(m.outside, `${where}: outside the widget`).toEqual([]);
        expect(m.clipped, `${where}: controller text clipped`).toEqual([]);
        expect(m.textOut, `${where}: controller text past its room's content box`).toEqual([]);
        expect(m.badgeOnText, `${where}: a corner badge within a pixel of the text beside it`).toEqual([]);
        expect(m.labelCount, where).toBe(6);
        expect(m.labels, `${where}: a space's label past its space (text across, box down)`).toEqual([]);
        expect(m.headFits, `${where}: the supervisor or router's name fits its box`).toBe(true);
        expect([m.endInHall, m.endClearOfCore, m.endOnItsSide], `${where}: the end tag fits its run of corridor`)
            .toEqual([true, true, true]);
        expect(m.endFloor, `${where}: corridor floor between the end tag and the far wall, px`).toBeGreaterThanOrEqual(3);
        return m;
    }

    test('375px: no sideways scroll and nothing clipped, in every job, before and after it is found', async ({ page }) => {
        const { errors } = await open(page, { width: 375, height: 800 });
        const B = loadEngine();
        for (const kind of KINDS) {
            await selectJob(page, kind);
            const job = B.newJob(kind, B.OPENING[kind]);
            await expectFits(page, 375, `${kind} opening`);
            // The longest sentences and every mark: a miss, then the find.
            await room(page, kind === 'no-layout' ? 201 : 216).click();
            B.pick(job, kind === 'no-layout' ? 201 : 216);
            await expectFits(page, 375, `${kind} after a miss`);
            await playByMethod(page, B, job);
            await expectFits(page, 375, `${kind} found`);
        }
        expect(errors).toEqual([]);
    });

    // OFFLINE is the widest word a controller carries, and the side rooms
    // are the narrowest, so the layout is walked across every breakpoint
    // (700/701 for the two plans, 480/481 and 359/360 for the phone rules),
    // not checked at one width. 360px to 375px gets four widths of its own:
    // it is the narrowest band where the glyph still shows, and glyph and
    // OFFLINE once ran 2.8px past a side room's content box there, onto the
    // trunk line, at 360px and less at each width up to 370px. At each width
    // the plan is checked fed from 201 (jobs 1 and 3) and from 216 (job 2,
    // solved on the first width and solved from then on), which puts the
    // end tag on both sides of the 201 | 216 wall (at 320px it has only the
    // corridor beside that wall) and OFFLINE in both side columns (job 1
    // has 210 to 216 offline, job 2 201 to 205). Job 3 opens with a "?" on
    // every room, so every badge is checked against its room's number.
    const WALK = [320, 340, 359, 360, 362, 365, 369, 375, 414, 480, 481, 600, 700, 701, 720, 768, 900,
        901, 1024, 1280, 1920];
    async function walk(page, widths, how) {
        for (const width of widths) {
            await page.setViewportSize({ width, height: 900 });
            for (const kind of ['layout', 'flaky', 'no-layout']) {
                await selectJob(page, kind);
                if (kind === 'no-layout' && width === widths[0]) await room(page, 205).click();
                await expect(page.locator('#bsi-plan')).not.toHaveClass(/is-routeless/);
                const m = await expectFits(page, width, `${how}, ` + (kind === 'no-layout' ? 'job 2 solved' : `${kind} opening`));
                if (kind === 'flaky') expect(m.badgesShown, `${width}px: job 3 opens with a badge on every room`).toBe(16);
            }
            // Which plan is in force: four rooms along the top at 700px and
            // below, six above.
            const top = await page.evaluate(() => {
                const rooms = Array.from(document.querySelectorAll('#bsi-plan .bsi-room'));
                const first = Math.min(...rooms.map((b) => b.getBoundingClientRect().top));
                return rooms.filter((b) => Math.abs(b.getBoundingClientRect().top - first) < 1)
                    .map((b) => Number(b.getAttribute('data-bsi-room')));
            });
            expect(top, `${width}px: the rooms along the top`)
                .toEqual(width <= 700 ? [207, 208, 209, 210] : [206, 207, 208, 209, 210, 211]);
        }
    }

    test('every width from 320px up: the plan fits, with the widest status word showing', async ({ page }) => {
        // Sixty-three measurements: about 14s where this was written, in a
        // run of the two bus-isolation spec files. Three times that.
        test.setTimeout(45_000);
        await open(page);
        await walk(page, WALK, 'test browser, ratio 1');
    });

    // ── The same walk, with a phone's glyph advances ───────────────────
    // The walk above runs in the browser Playwright starts, and that
    // browser (the headless shell) hints its fonts in full: it rounds every
    // glyph advance to a whole CSS pixel, and Playwright's deviceScaleFactor
    // does not change that. Measured: ten glyphs of the bundled mono at
    // 8.8px (0.55rem) are 50px wide at ratios 1, 2, 2.625 and 3 alike,
    // where their true width is 52.8px. A phone does not round them to
    // whole CSS pixels, so its mono type can be up to about 6 percent wider
    // than anything the walk above has measured (and at some sizes
    // narrower: 4.8px rounds UP to 5), and a fit that walk passes by a
    // pixel can be over by two on a phone. The "End of trunk" tag was: half
    // a pixel inside its run of corridor at 360px in the test browser, and
    // nearly 3px past the far wall with the advances unrounded. The two
    // walks together see both directions.
    //
    // So every width is walked again (a phone held sideways reaches the
    // wide plan) at deviceScaleFactor 3, in a browser launched with
    // --font-render-hinting=none, which lays text out on unrounded advances
    // (the same 52.8px). deviceScaleFactor 3 alone would walk the rounded
    // layout again. The browser is checked before the walk, so a Chromium
    // that stops honouring the switch fails here instead of quietly
    // walking rounded type.
    test('every width again, at a phone\'s ratio and glyph advances', async ({ playwright, baseURL }) => {
        // A browser of its own and sixty-three measurements: about 11s
        // where this was written, in a run of the two spec files. Three
        // times that.
        test.setTimeout(35_000);
        const browser = await playwright.chromium.launch({ args: ['--font-render-hinting=none'] });
        try {
            const context = await browser.newContext({ baseURL, deviceScaleFactor: 3 });
            const page = await context.newPage();
            const { errors } = await open(page, { width: 360 });
            const probe = await page.evaluate(async () => {
                await document.fonts.ready;
                const s = document.createElement('span');
                s.style.cssText = 'position: absolute; white-space: pre; font-family: var(--mono); font-size: 8.8px;';
                s.textContent = 'MMMMMMMMMM';
                document.body.appendChild(s);
                const w = s.getBoundingClientRect().width;
                s.remove();
                return { ratio: devicePixelRatio, w };
            });
            expect(probe.ratio, 'the walk runs at ratio 3').toBe(3);
            expect(probe.w, 'ten mono glyphs at 8.8px, advances not rounded').toBeCloseTo(52.8, 1);
            await walk(page, WALK, 'phone advances, ratio 3');
            expect(errors).toEqual([]);
        } finally {
            await browser.close();
        }
    });

    // ── One plan at every width ────────────────────────────────────────
    // The two plans once sat in (max-width: 700px) and (min-width: 701px),
    // and a width between the two (browser zoom makes them) matched
    // neither: the plan lost its grid and every room fell into one column.
    // The narrow plan is now the unconditional default and the wide one an
    // override above 700px; the phone steps at 480px and 359px refine the
    // narrow one only. A test viewport is a whole number of pixels, so the
    // fractional widths are judged on a rebuilt copy of the page's style
    // sheet (installSheetLab), which is first shown to give back the page
    // exactly at the whole width beside each.
    const NARROW_RULES = 'data-bsi-(?:sn|dn|ln|mn)\\b';
    const WIDE_RULES = 'data-bsi-(?:sw|dw|lw|mw)\\b';
    const lab = (page, w, strip) => page.evaluate(([x, s]) => window.__bsiSheet.under(x, s), [w, strip || null]);
    const measured = (page) => page.evaluate(() => window.__bsiSheet.measure());

    test('every width has exactly one plan, the widths between 700 and 701px included', async ({ page }) => {
        const { errors } = await open(page, { width: 700 });
        await page.evaluate(() => document.fonts.ready);
        await page.evaluate(installSheetLab);
        // The sheet's width conditions: the wide override starts at 701px,
        // and every max-width step sits below it, so a phone step never
        // meets the wide plan.
        const widths = (await page.evaluate(() => window.__bsiSheet.conditions()))
            .map((c) => /^\((min|max)-width: (\d+)px\)$/.exec(c)).filter(Boolean).map((m) => [m[1], Number(m[2])]);
        expect(widths.filter(([k]) => k === 'min').map(([, v]) => v), 'every min-width is the wide override')
            .toEqual(widths.filter(([k]) => k === 'min').map(() => 701));
        expect(widths.filter(([k]) => k === 'max').map(([, v]) => v).every((v) => v < 701), 'every max-width step is narrow')
            .toBe(true);
        expect(widths.length, 'the sheet has width conditions to judge').toBeGreaterThan(2);

        // [a whole viewport, the fractional width judged at it, the plan's
        // track count and its rooms along the top]
        const NARROW_TOP = [207, 208, 209, 210];
        const WIDE_TOP = [206, 207, 208, 209, 210, 211];
        for (const [viewport, fraction, tracks, alongTop] of [[700, 700.5, 10, NARROW_TOP],
            [701, 700.5, 10, NARROW_TOP], [360, 359.5, 10, NARROW_TOP], [481, 480.5, 10, NARROW_TOP]]) {
            await page.setViewportSize({ width: viewport, height: 900 });
            const real = await measured(page);
            // The judge reads every condition as the browser does here, and
            // the rebuilt sheet, decided by the browser or by the judge, is
            // the page to the browser's own 1/64px.
            const disagree = await page.evaluate((w) => window.__bsiSheet.conditions()
                .filter((c) => window.__bsiSheet.judge(c, w) !== matchMedia(c).matches), viewport);
            expect(disagree, `${viewport}px: conditions the judge reads differently`).toEqual([]);
            expect(await lab(page, null), `${viewport}px: the rebuilt sheet is the page`).toEqual(real);
            expect(await lab(page, viewport), `${viewport}px: judged, the rebuilt sheet is the page`).toEqual(real);
            expect([real.tracks, real.alongTop], `${viewport}px`)
                .toEqual(viewport >= 701 ? [14, WIDE_TOP] : [10, NARROW_TOP]);
            // The fractional width: a whole plan, with every room placed on
            // grid lines and every link drawn.
            const between = await lab(page, fraction);
            expect([between.tracks, between.placed, between.drawn, between.alongTop],
                `${fraction}px judged at a ${viewport}px viewport: one plan`).toEqual([tracks, 16, 17, alongTop]);
            // Below the 701px seam the fraction decides every rule as the
            // viewport it is judged at does, so its plan is that viewport's
            // exactly: a max-width step is off at x.5, so 359.5px and
            // 480.5px take the plan of the next whole width up (360px,
            // 481px), and 700.5px, which no step reaches, the plan of the
            // next whole width down (700px, the narrow default).
            if (viewport < 701) expect(between, `${fraction}px: the ${viewport}px plan`).toEqual(real);
        }
        expect(errors).toEqual([]);
    });

    // With the narrow plan as the default, its per-layout rules (on the -n
    // attributes) are in force at every width, the wide ones included. The
    // wide block puts back the boxes they set, and its own -w rules set the
    // marks' custom properties again. That only holds
    // while the wide block covers every property the narrow rules touch,
    // so it is measured: at a wide width, the page with every
    // narrow-attribute rule stripped out must be the page, to the browser's
    // own 1/64px, in every room's padding, door and badge and every link's
    // line, mark and mark properties. The same the other way at narrow
    // widths.
    //
    // The title says per-layout ATTRIBUTE rules because that is all this
    // strips. The narrow plan's grid tracks, its placement on --bsi-cn and
    // eight of its twelve tokens are the unconditional default on purpose,
    // in force under the wide override and replaced by it, so there is
    // nothing to strip there. The other four tokens (--bsi-clear,
    // --bsi-pad-y, --bsi-pad-x, --bsi-stub-gap) are shared by both plans
    // on purpose: a change to one of them in the default reaches the wide
    // plan too, and this test does not see it. The phone steps are held to
    // the narrow plan by their media conditions, which the test above
    // checks (every max-width step sits below 701px).
    test('neither plan\'s per-layout attribute rules change the other plan', async ({ page }) => {
        const { isDeepStrictEqual } = require('node:util');
        // The frame can still fold or open the tree after a resize.
        async function settledPlan(width) {
            await page.setViewportSize({ width, height: 900 });
            const deadline = Date.now() + 2000;
            let previous = await measured(page);
            while (Date.now() < deadline) {
                await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
                const current = await measured(page);
                if (isDeepStrictEqual(previous, current)) return current;
                previous = current;
            }
            return previous;
        }

        const { errors } = await open(page, { width: 1280 });
        await page.evaluate(() => document.fonts.ready);
        await page.evaluate(installSheetLab);
        // Badges on half the rooms and a split mark on the trunk.
        await selectJob(page, 'flaky');
        await room(page, 208).click();
        for (const [width, strip, name] of [[1280, NARROW_RULES, 'narrow'], [701, NARROW_RULES, 'narrow'],
            [700, WIDE_RULES, 'wide'], [375, WIDE_RULES, 'wide'], [320, WIDE_RULES, 'wide']]) {
            const real = await settledPlan(width);
            expect(await lab(page, null, strip), `${width}px: the ${name} plan's rules change nothing here`).toEqual(real);
        }
        // Anti-vacuity: stripping the rules of the plan in force does move
        // things, at both widths.
        expect(await lab(page, null, NARROW_RULES), '320px without its own rules').not.toEqual(await measured(page));
        const wide = await settledPlan(1280);
        expect(await lab(page, null, WIDE_RULES), '1280px without its own rules').not.toEqual(wide);
        expect(errors).toEqual([]);
    });

    test('touch: every control in the game is at least 44px tall', async ({ browser }) => {
        // isMobile + hasTouch is what makes (hover: none) match.
        const context = await browser.newContext({
            isMobile: true, hasTouch: true, viewport: { width: 412, height: 883 }, colorScheme: 'dark',
        });
        const page = await context.newPage();
        await page.goto(URL_PATH);
        await expect(page.locator('#bsi-plan .bsi-room')).toHaveCount(16);
        expect(await page.evaluate(() => matchMedia('(hover: none)').matches)).toBe(true);
        const controls = page.locator('#bsi-game button');
        await expect(controls).toHaveCount(20);
        for (let i = 0; i < 20; i++) {
            const box = await controls.nth(i).boundingBox();
            expectTouchFloorHeight(box, await controls.nth(i).evaluate((b) => b.getAttribute('aria-label') || b.textContent));
        }
        await context.close();
    });
});

// ══════════════════════════════════════════════════════════════════════
test.describe('bus section isolation: the ink is readable in both themes', () => {

    // Every element in the widget that paints its own text, measured the
    // way contrast-sweep.spec.js and quiz-numeric-input.spec.js measure:
    // opacity composited up the ancestor chain, backdrop found by walking
    // out to the first opaque background. The shared contrast-sweep.spec.js
    // walks this page too, but only as it loads; this sweep measures the
    // game in the states a reader's clicks put it in.
    //
    // With { marks: true } it also measures the drawn marks a player reads
    // (WCAG 1.4.11, 3:1 for a graphic needed to understand the content):
    // each mark's paint, opacity composited the same way, against what lies
    // beneath it. For a mark inside what it is drawn on (a status glyph, a
    // corner badge, a room's border, the found box, the key's marks, the
    // pressed job button) that is the same walk out to the first opaque
    // background: from the mark's parent for a fill, from the mark itself
    // for a border or an inset shadow, which paint over its own background.
    // The trunk's marks are not inside what they cross: each link is a
    // sibling of the rooms, laid over them by the grid, so the walk from a
    // link reaches only the plan's own fill (the walls). For those, every
    // point sampled along the mark is resolved against the plan's other
    // children that hold it: all are positioned siblings in one stacking
    // context, so the one painted last over a point is the one with the
    // highest z-index (auto counts as 0), then the later in the document. A
    // point under something stacked above the link is not seen and is
    // skipped; a point on that child's border, or on the plan's own fill,
    // is on a WALL; any other point is on that child's FLOOR.
    async function sweep(page, opts) {
        return page.evaluate(async (withMarks) => {
            await Promise.all(document.getAnimations()
                .filter((a) => a.effect && a.effect.getComputedTiming().endTime !== Infinity)
                .map((a) => a.finished.catch(() => null)));
            const parse = (s) => {
                const m = /rgba?\(([^)]+)\)/.exec(s || '');
                if (!m) return null;
                const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
                if (p.length < 3 || p.some((n) => !isFinite(n))) return null;
                return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
            };
            const over = (fg, bg) => ({
                r: fg.r * fg.a + bg.r * (1 - fg.a),
                g: fg.g * fg.a + bg.g * (1 - fg.a),
                b: fg.b * fg.a + bg.b * (1 - fg.a),
                a: 1,
            });
            const lum = (c) => {
                const f = (v) => {
                    const s = v / 255;
                    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
                };
                return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
            };
            const ratio = (a, b) => {
                const la = lum(a), lb = lum(b);
                return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
            };
            const hex = (c) => '#' + [c.r, c.g, c.b]
                .map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

            const opacityOf = (el) => {
                let opacity = 1;
                for (let n = el; n; n = n.parentElement) opacity *= parseFloat(getComputedStyle(n).opacity);
                return opacity;
            };
            const backdropOf = (el) => {
                const layers = [];
                for (let n = el; n; n = n.parentElement) {
                    const bg = parse(getComputedStyle(n).backgroundColor);
                    if (bg && bg.a > 0) { layers.push(bg); if (bg.a >= 1) break; }
                }
                let backdrop = { r: 255, g: 255, b: 255, a: 1 };
                for (let i = layers.length - 1; i >= 0; i--) backdrop = over(layers[i], backdrop);
                return backdrop;
            };
            const measure = (el) => {
                const opacity = opacityOf(el);
                const backdrop = backdropOf(el);
                const raw = parse(getComputedStyle(el).color);
                const ink = over(Object.assign({}, raw, { a: raw.a * opacity }), backdrop);
                return {
                    what: (el.className || el.id || el.tagName) + ' "' + el.textContent.trim().slice(0, 24) + '"',
                    ratio: Math.round(ratio(ink, backdrop) * 100) / 100,
                    ink: hex(ink),
                    backdrop: hex(backdrop),
                    px: parseFloat(getComputedStyle(el).fontSize),
                };
            };
            const g = document.getElementById('bsi-game');
            const owners = Array.from(g.querySelectorAll('*')).filter((el) =>
                el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden' &&
                Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim() !== ''));

            const marks = [];
            if (withMarks) {
                const plan = document.getElementById('bsi-plan');
                const cs = (el, pseudo) => getComputedStyle(el, pseudo);
                const px = (v) => parseFloat(v) || 0;
                const shown = (el) => el.getClientRects().length > 0 && cs(el).visibility !== 'hidden';
                const take = (kind, el, paint, under, on, pseudo) => {
                    if (!paint || !(paint.a > 0)) throw new Error(kind + ': nothing painted to measure');
                    const own = pseudo ? parseFloat(cs(el, pseudo).opacity) : 1;
                    const ink = over(Object.assign({}, paint, { a: paint.a * own * opacityOf(el) }), under);
                    marks.push({ kind, on, ratio: Math.round(ratio(ink, under) * 100) / 100, paint: hex(ink), backdrop: hex(under) });
                };
                // A border's colour, refused where no border is drawn, and
                // refused where its four sides are not drawn alike.
                const edgeOf = (s, kind) => {
                    if (s.borderTopStyle === 'none' || !(px(s.borderTopWidth) > 0)) throw new Error(kind + ': no border drawn');
                    for (const side of ['Right', 'Bottom', 'Left']) {
                        for (const what of ['Style', 'Width', 'Color']) {
                            if (s['border' + side + what] !== s['borderTop' + what]) {
                                throw new Error(kind + ': the ' + side.toLowerCase() + ' side is not drawn like the top');
                            }
                        }
                    }
                    return parse(s.borderTopColor);
                };
                // The break's cross is two gradient stripes: its paint is
                // their one colour, refused if the stops ever hold two.
                const stripeOf = (image, kind) => {
                    const inks = (image.match(/rgba?\([^)]*\)/g) || []).map(parse).filter((c) => c && c.a > 0);
                    const keys = new Set(inks.map((c) => [c.r, c.g, c.b, c.a].join()));
                    if (keys.size !== 1) throw new Error(kind + ': the stripes are not one colour: ' + image);
                    return inks[0];
                };

                // The trunk's marks, sampled point by point (see above).
                const kids = Array.from(plan.children).map((el, i) => ({ el, i, s: cs(el) }))
                    .filter((k) => !k.el.classList.contains('bsi-link') && k.s.display !== 'none' && k.s.visibility !== 'hidden')
                    .map((k) => Object.assign(k, { z: parseInt(k.s.zIndex, 10) || 0, r: k.el.getBoundingClientRect() }));
                const onEdge = (p, k) => {
                    const w = (side) => (k.s['border' + side + 'Style'] === 'none' ? 0 : px(k.s['border' + side + 'Width']));
                    return p[0] < k.r.left + w('Left') || p[0] > k.r.right - w('Right') ||
                        p[1] < k.r.top + w('Top') || p[1] > k.r.bottom - w('Bottom');
                };
                const beneath = (p, z) => {
                    const under = kids.filter((k) => p[0] >= k.r.left && p[0] <= k.r.right && p[1] >= k.r.top && p[1] <= k.r.bottom)
                        .sort((a, b) => b.z - a.z || b.i - a.i);
                    if (under.length && under[0].z > z) return null;
                    for (const k of under) {
                        if (onEdge(p, k)) return { on: 'wall', colour: over(parse(k.s.borderTopColor), backdropOf(k.el)) };
                        const bg = parse(k.s.backgroundColor);
                        if (bg && bg.a >= 1) return { on: 'floor', colour: backdropOf(k.el) };
                    }
                    return { on: 'wall', colour: backdropOf(plan) };
                };
                const boxOf = (el, pseudo) => {
                    const b = el.getBoundingClientRect();
                    const s = cs(el, pseudo);
                    return { l: b.left + px(s.left) + px(s.marginLeft), t: b.top + px(s.top) + px(s.marginTop), w: px(s.width), h: px(s.height) };
                };
                // Every whole pixel along a box's long axis, on its centre line.
                const along = (r) => {
                    const pts = [];
                    if (r.w >= r.h) for (let x = r.l + 0.5; x < r.l + r.w; x += 1) pts.push([x, r.t + r.h / 2]);
                    else for (let y = r.t + 0.5; y < r.t + r.h; y += 1) pts.push([r.l + r.w / 2, y]);
                    return pts;
                };
                // The two diagonals of a box, where the cross's stripes run.
                const diagonals = (r) => {
                    const pts = [];
                    for (let i = 1; i < 10; i++) pts.push([r.l + i / 10 * r.w, r.t + i / 10 * r.h], [r.l + i / 10 * r.w, r.t + (1 - i / 10) * r.h]);
                    return pts;
                };
                // Half a pixel outside a box, all the way round.
                const around = (r) => {
                    const pts = [];
                    for (let x = r.l + 0.5; x < r.l + r.w; x += 1) pts.push([x, r.t - 0.5], [x, r.t + r.h + 0.5]);
                    for (let y = r.t + 0.5; y < r.t + r.h; y += 1) pts.push([r.l - 0.5, y], [r.l + r.w + 0.5, y]);
                    return pts;
                };
                for (const el of plan.querySelectorAll('.bsi-link')) {
                    if (!shown(el)) continue;                      // the route is not drawn on job 2
                    const z = parseInt(cs(el).zIndex, 10) || 0;
                    const each = (kind, pts, paint, pseudo) => pts.forEach((p) => {
                        const u = beneath(p, z);
                        if (u) take(kind, el, paint, u.colour, u.on, pseudo);
                    });
                    const line = parse(cs(el, '::before').backgroundColor);
                    if (line && line.a > 0) each('trunk line', along(boxOf(el, '::before')), line, '::before');
                    const after = cs(el, '::after');
                    if (after.content === 'none' || after.content === 'normal') continue;
                    const box = boxOf(el, '::after');
                    if (el.classList.contains('is-break')) {
                        each('break cross', diagonals(box), stripeOf(after.backgroundImage, 'break cross'), '::after');
                    } else if (el.classList.contains('is-split')) {
                        const edge = edgeOf(after, 'split mark');
                        each('split mark', around(box), edge, '::after');
                        const mid = beneath([box.l + box.w / 2, box.t + box.h / 2], z);
                        take('split mark on its own fill', el, edge, over(parse(after.backgroundColor), mid.colour), 'floor', '::after');
                    } else if (el.classList.contains('is-tail')) {
                        each('end of trunk', along(box), parse(after.backgroundColor), '::after');
                    } else {
                        throw new Error('a link draws an ::after this sweep does not know: ' + el.className);
                    }
                }

                // Marks inside what they are drawn on.
                for (const room of plan.querySelectorAll('.bsi-room')) {
                    const s = cs(room);
                    take('room border', room, edgeOf(s, 'room border'), backdropOf(room), 'floor');
                    if (room.matches('.is-found, .is-beside')) take('found box', room, parse(s.boxShadow), backdropOf(room), 'floor');
                    const glyph = room.querySelector('.bsi-glyph');
                    if (!shown(glyph)) continue;
                    const status = ['online', 'offline', 'flaky'].filter((w) => room.classList.contains('is-' + w));
                    if (status.length !== 1) throw new Error('room ' + room.getAttribute('data-bsi-room') + ': status ' + status);
                    const gs = cs(glyph);
                    const fill = parse(gs.backgroundColor);
                    if (fill && fill.a > 0) take('status glyph, ' + status[0], glyph, fill, backdropOf(glyph.parentElement), 'floor');
                    else take('status glyph, ' + status[0], glyph, edgeOf(gs, 'status glyph'), backdropOf(glyph), 'floor');
                }
                for (const badge of g.querySelectorAll('.bsi-badge')) {
                    if (!shown(badge)) continue;
                    const s = cs(badge);
                    const where = badge.closest('.bsi-key') ? 'key: ' : '';
                    if (badge.matches('.is-suspect, .is-suspect .bsi-badge')) {
                        take(where + 'suspect tile', badge, parse(s.backgroundColor), backdropOf(badge.parentElement), 'floor');
                    } else {
                        take(where + 'mark tile', badge, edgeOf(s, 'mark tile'), backdropOf(badge.parentElement), 'floor');
                        take(where + 'mark tile on its own fill', badge, edgeOf(s, 'mark tile'), backdropOf(badge), 'floor');
                    }
                }
                const key = g.querySelector('ul.bsi-key');
                for (const el of key.querySelectorAll('.bsi-key-line')) {
                    take('key: trunk line', el, parse(cs(el).backgroundColor), backdropOf(el.parentElement), 'floor');
                }
                for (const el of key.querySelectorAll('.bsi-key-mark.is-break')) {
                    take('key: break cross', el, stripeOf(cs(el).backgroundImage, 'key: break cross'), backdropOf(el.parentElement), 'floor');
                }
                for (const el of key.querySelectorAll('.bsi-key-mark.is-split')) {
                    take('key: split mark', el, edgeOf(cs(el), 'key: split mark'), backdropOf(el.parentElement), 'floor');
                    take('key: split mark on its own fill', el, edgeOf(cs(el), 'key: split mark'), backdropOf(el), 'floor');
                }
                for (const btn of g.querySelectorAll('.bsi-job-btn[aria-pressed="true"]')) {
                    const s = cs(btn);
                    take('pressed job: frame', btn, edgeOf(s, 'pressed job'), backdropOf(btn.parentElement), 'floor');
                    take('pressed job: frame on its own fill', btn, edgeOf(s, 'pressed job'), backdropOf(btn), 'floor');
                    take('pressed job: underline', btn, parse(s.boxShadow), backdropOf(btn), 'floor');
                }
            }
            return {
                theme: document.documentElement.getAttribute('data-theme'),
                sanity: ratio({ r: 255, g: 255, b: 255, a: 1 }, { r: 0, g: 0, b: 0, a: 1 }),
                widget: hex(parse(getComputedStyle(g).backgroundColor)),
                rows: owners.map(measure),
                marks,
            };
        }, !!(opts && opts.marks));
    }

    // The states both ink tests measure, in this order: each job's opening,
    // two misses and a find, a split and a find on the flaky job, and the
    // three hovers. take(state) is called in each.
    async function walkInkStates(page, take) {
        await take('job 1 opening');
        await room(page, 213).click();                 // × on a dead controller
        await room(page, 204).click();                 // × on a live one
        await take('job 1 after two misses');
        await room(page, 210).click();
        await take('job 1 found');
        await selectJob(page, 'no-layout');
        await take('job 2 opening');
        await selectJob(page, 'flaky');
        await take('job 3 opening');                   // flaky words
        await room(page, 208).click();
        await take('job 3 after a split');             // ? marks, cut-off words
        await room(page, 212).click();
        await room(page, 210).click();
        await room(page, 211).click();
        await take('job 3 found');                     // ! mark
        await jobBtn(page, 'flaky').hover();
        await take('job button hovered');
        await page.locator('#bsi-new').hover();
        await take('New job hovered');
        await room(page, 205).hover();
        await take('controller hovered');
    }

    for (const theme of ['dark', 'light']) {
        test(`${theme}: every piece of text in the game clears 4.5:1 on its real background`, async ({ page }) => {
            await open(page, { theme });
            const seenWords = new Set();
            const seenMarks = new Set();
            const seenClasses = new Set();
            const seenTexts = new Set();
            const failures = [];
            let measured = 0;
            let smallest = Infinity;
            const take = async (state) => {
                const s = await sweep(page);
                expect(s.theme, state).toBe(theme);
                expect(s.sanity).toBeCloseTo(21, 5);
                for (const row of s.rows) {
                    measured += 1;
                    smallest = Math.min(smallest, row.ratio);
                    seenClasses.add(row.what.split(' ')[0]);
                    const text = /"(.*)"$/.exec(row.what)[1];
                    seenTexts.add(text);
                    if (['Online', 'Offline', 'Flaky'].includes(text)) seenWords.add(text);
                    if (['×', '?', '!'].includes(text)) seenMarks.add(text);
                    // One floor for everything: nothing here is claimed as
                    // large text, so nothing gets the 3:1 allowance.
                    if (!(row.ratio >= 4.5)) failures.push(`${state}: ${row.what} ${row.ratio}:1 (${row.ink} on ${row.backdrop}, ${row.px}px)`);
                }
            };

            await walkInkStates(page, take);

            expect(failures).toEqual([]);
            // Anti-vacuity: the sweep saw the things it exists to measure.
            expect(measured).toBeGreaterThan(600);
            expect([...seenWords].sort()).toEqual(['Flaky', 'Offline', 'Online']);
            expect([...seenMarks].sort()).toEqual(['!', '?', '×']);
            for (const cls of ['bsi-room-no', 'bsi-room-mac', 'bsi-room-word', 'bsi-badge', 'bsi-job-btn',
                'bsi-new', 'bsi-job-title', 'bsi-feedback', 'bsi-head', 'bsi-end', 'bsi-space-label',
                'widget-readout-label', 'widget-readout-value']) {
                expect([...seenClasses], 'the sweep should have measured .' + cls).toContain(cls);
            }
            // The plan's own words: every space's label, the box, the tag,
            // and the key's item for the trunk line.
            for (const text of ['Corridor', 'Stair', 'Elev.', 'Restrooms', 'Elec.', 'Supervisor or router',
                'End of trunk', 'the trunk, where it is d']) {
                expect([...seenTexts], 'the sweep should have measured "' + text + '"').toContain(text);
            }
            expect(smallest).toBeGreaterThanOrEqual(4.5);
        });
    }

    // Every kind of mark the sweep measures, each of which must be measured
    // at least once in the walk: the trunk, its end and the two marks on it,
    // each room's border, the found box and the three status glyphs, the
    // corner tiles, the key's marks, and the pressed job button. Not
    // measured, among others: the stair and lift symbols, the doors, the
    // outlines of the spaces and of the supervisor or router's box, and the
    // frames a hover or a focus draws.
    const MARK_KINDS = ['trunk line', 'end of trunk', 'break cross', 'split mark', 'split mark on its own fill',
        'room border', 'found box', 'status glyph, online', 'status glyph, offline', 'status glyph, flaky',
        'mark tile', 'mark tile on its own fill', 'suspect tile',
        'key: trunk line', 'key: break cross', 'key: split mark', 'key: split mark on its own fill',
        'key: mark tile', 'key: mark tile on its own fill', 'key: suspect tile',
        'pressed job: frame', 'pressed job: frame on its own fill', 'pressed job: underline'];

    for (const theme of ['dark', 'light']) {
        test(`${theme}: the marks a player reads clear 3:1 where they lie on a floor`, async ({ page }) => {
            await open(page, { theme });
            const held = {};
            const walls = {};
            const failures = [];
            await walkInkStates(page, async (state) => {
                const s = await sweep(page, { marks: true });
                expect(s.theme, state).toBe(theme);
                expect(s.sanity).toBeCloseTo(21, 5);
                for (const row of s.marks) {
                    if (!MARK_KINDS.includes(row.kind)) failures.push(`${state}: a kind this test does not list: ${row.kind}`);
                    if (row.on === 'wall') {
                        if (!(row.ratio >= 3)) walls[row.kind] = (walls[row.kind] || 0) + 1;
                        continue;
                    }
                    held[row.kind] = (held[row.kind] || 0) + 1;
                    if (!(row.ratio >= 3)) failures.push(`${state}: ${row.kind} ${row.ratio}:1 (${row.paint} on ${row.backdrop})`);
                }
            });
            expect(failures).toEqual([]);
            for (const kind of MARK_KINDS) expect(held[kind] || 0, 'measured on a floor: ' + kind).toBeGreaterThan(0);
            // Not held here: where the trunk line, the break's cross or the split
            // mark's edge runs over a partition, it is drawn on the wall's own ink
            // and is under 3:1 today (codebase-issues #345 records the first two).
            // This names exactly those three kinds, so another kind newly under 3:1
            // on a wall fails here, and so does a fix that lifts every crossing of
            // one of them: hold it then.
            expect(Object.keys(walls).sort(), 'marks under 3:1 where they cross a wall')
                .toEqual(['break cross', 'split mark', 'trunk line']);
        });
    }

    test('the two themes really are two backgrounds', async ({ page }) => {
        const seen = {};
        for (const theme of ['dark', 'light']) {
            await open(page, { theme });
            seen[theme] = await game(page).evaluate((g) => getComputedStyle(g).backgroundColor);
        }
        expect(seen.dark).not.toBe(seen.light);
    });
});

// ══════════════════════════════════════════════════════════════════════
test.describe('bus section isolation: what the page keeps, and what it says', () => {

    test('playing writes nothing to localStorage, sessionStorage or cookies', async ({ page }) => {
        // Record every write, not just what is left afterwards: a key set
        // and then removed would leave both stores empty.
        await page.addInitScript(() => {
            window.__bsiWrites = [];
            for (const method of ['setItem', 'removeItem', 'clear']) {
                const real = Storage.prototype[method];
                Storage.prototype[method] = function (...args) {
                    window.__bsiWrites.push((this === window.sessionStorage ? 'session.' : 'local.') +
                        method + '(' + (args[0] === undefined ? '' : args[0]) + ')');
                    return real.apply(this, args);
                };
            }
        });
        await open(page);
        const B = loadEngine();
        for (const kind of KINDS) {
            await selectJob(page, kind);
            await playByMethod(page, B, B.newJob(kind, B.OPENING[kind]));
            await dealSeed(page, 99);
            await room(page, 207).click();
        }
        const kept = await page.evaluate(() => ({
            hooked: Array.isArray(window.__bsiWrites),
            writes: window.__bsiWrites,
            local: Object.keys(localStorage),
            session: Object.keys(sessionStorage),
            cookie: document.cookie,
        }));
        expect(kept).toEqual({ hooked: true, writes: [], local: [], session: [], cookie: '' });
        // Anti-vacuity: the hook does see a write when one happens.
        await page.evaluate(() => sessionStorage.setItem('bsi-probe', '1'));
        expect(await page.evaluate(() => window.__bsiWrites)).toEqual(['session.setItem(bsi-probe)']);

        // And the source asks for none, nor for a timer, other storage or
        // the network (comments aside).
        const code = fs.readFileSync(SOURCE, 'utf8').split('{% block scripts %}')[1]
            .split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
        for (const banned of ['localStorage', 'sessionStorage', 'cookie', 'setTimeout', 'setInterval',
            'requestAnimationFrame', 'fetch', 'XMLHttpRequest', 'indexedDB', 'sendBeacon']) {
            expect(code.includes(banned), 'the page script must not use ' + banned).toBe(false);
        }
    });

    test('a reload starts over: nothing was remembered', async ({ page }) => {
        await open(page);
        await room(page, 213).click();
        await dealSeed(page, 5);
        await page.reload();
        await expect(page.locator('#bsi-plan .bsi-room')).toHaveCount(16);
        await expect(count(page)).toHaveText('0');
        await expect(feedback(page)).toHaveText(
            'Rooms 210 to 216 are offline. Pick the controller where you would stop first.');
    });

    // The owner's rules for this page, pinned where a later edit would
    // otherwise have nothing to stop it. His story is told once, in his
    // words; the page never explains what the meter showed or why; and the
    // head of the trunk is only ever "the supervisor or router". (A brand
    // slipping in is not something a word list can catch without naming
    // brands in a public repo, so that one is pinned from the other side:
    // the engine's HEAD_NAME, and the phrase's count in the prose.)
    //
    // WHAT IS SWEPT. Not the text on screen at one moment — that leaves
    // out the two calls that are hidden, every result sentence not being
    // shown, and every accessible name. Four things, which between them are
    // everything the page and the engine CAN say:
    //   1. the lesson's textContent (hidden calls included);
    //   2. the text and the accessible names in <main>, gathered at every
    //      step of all three jobs played through a miss, a repeat, the
    //      find, a pick after the find and a new deal;
    //   3. every sentence the engine returns, enumerated in Node over
    //      every fault it can deal;
    //   4. the two source files themselves, comments and all — the closure:
    //      a string neither file contains cannot reach the reader.
    const BANNED = [/capacit/i, /\bvolt/i, /\bohm/i, /resistan/i, /\bmillivolt/i, /\breading of\b/i,
        /multimeter/i, /oscilloscope/i, /plain.english/i, /coming soon/i,
        /\bcustomers?\b/i, /\bschool\b/i, /\bhospital\b/i];
    const offenders = (text) => BANNED.filter((re) => re.test(text)).map(String);

    // Every sentence the engine can hand the page, by playing every fault:
    // each first pick and its repeat, each second pick and its repeat, the
    // method to the end, the slowest way to the end, and a pick after each.
    function everyEngineSentence(B) {
        const said = new Set();
        const codes = new Set();
        const pick = (job, room) => {
            const r = B.pick(job, room);
            said.add(r.text);
            // The reason is inside the text; listed on its own as well, so
            // the checks below see it as the page lays it out.
            if (r.reason !== undefined) said.add(r.reason);
            codes.add(job.fault.type + ':' + r.code);
            return r;
        };
        for (const kind of B.KINDS) {
            const flaky = kind === 'flaky';
            for (const headEnd of B.HEAD_ENDS) {
                for (let at = flaky ? 0 : B.BREAK_MIN; at <= (flaky ? B.ROOM_COUNT - 1 : B.BREAK_MAX); at++) {
                    const fresh = () => B.makeJob(kind, headEnd, at);
                    said.add(B.view(fresh()).prompt);
                    said.add('New job. ' + B.view(fresh()).prompt);
                    for (let a = B.FIRST_ROOM; a <= B.LAST_ROOM; a++) {
                        for (let b = B.FIRST_ROOM; b <= B.LAST_ROOM; b++) {
                            const job = fresh();
                            pick(job, a);
                            pick(job, a);
                            pick(job, b);
                            pick(job, b);
                        }
                    }
                    const byMethod = fresh();
                    while (!byMethod.solved) pick(byMethod, B.method(byMethod)[0]);
                    pick(byMethod, B.FIRST_ROOM);
                    // The long way round: every controller in turn, from the
                    // far end of the trunk inward.
                    const slow = fresh();
                    for (let i = B.ROOM_COUNT - 1; i >= 0 && !slow.solved; i--) pick(slow, B.roomAt(slow, i));
                    pick(slow, B.LAST_ROOM);
                }
            }
        }
        return { said: [...said], codes: [...codes].sort() };
    }

    test('the story is told once, and nothing the page or the engine can say goes past his words', async ({ page }) => {
        await open(page);
        const lesson = page.locator('main .tool-card');
        await expect(lesson.locator('.callout')).toHaveCount(1);
        await expect(lesson.locator('.callout strong')).toHaveText('True story.');
        // textContent, not innerText: the calls that are hidden right now
        // are still things the page says.
        const prose = (await lesson.evaluate((el) => el.textContent)).replace(/\s+/g, ' ');
        expect(prose.match(/True story\./g)).toHaveLength(1);
        expect(prose.match(/\bDMM\b/g), 'his word, used once, in his story').toHaveLength(1);
        expect(prose.match(/A made-up call:/g), 'all three calls are in the text swept').toHaveLength(3);
        expect(offenders(prose), 'the lesson text').toEqual([]);
        expect(await page.evaluate(() => window.BusIsolation.HEAD_NAME)).toBe('the supervisor or router');
        expect(prose.match(/supervisor or router/gi).length).toBeGreaterThanOrEqual(5);
        // The made-up job is called made up, in the prose and in each call.
        expect(prose).toMatch(/One made-up floor/);
        const briefs = await page.locator('#bsi-game [data-bsi-brief]').evaluateAll((els) =>
            els.map((el) => el.textContent.replace(/\s+/g, ' ').trim()));
        expect(briefs).toHaveLength(3);
        for (const brief of briefs) expect(brief).toMatch(/A made-up call:/);

        // 2. Everything <main> shows or names, at every step of every job.
        const everything = () => page.evaluate(() => {
            const main = document.querySelector('main');
            const named = [];
            for (const el of main.querySelectorAll('*')) {
                for (const name of ['aria-label', 'title', 'alt', 'placeholder']) {
                    if (el.hasAttribute(name)) named.push(el.getAttribute(name));
                }
            }
            return (main.textContent + ' ' + named.join(' ')).replace(/\s+/g, ' ');
        });
        const shown = [await everything()];
        for (const kind of KINDS) {
            await selectJob(page, kind);
            shown.push(await everything());
            for (const pick of [216, 216, 203, 201, 208, 208]) {
                await room(page, pick).click();
                shown.push(await everything());
            }
            for (let guard = 0; guard < 8; guard++) {
                const seen = await readPlan(page);
                if (seen.found) break;
                await room(page, readerPick(seen)[0]).click();
                shown.push(await everything());
            }
            expect((await readPlan(page)).found, `${kind}: played to the find`).toBe(true);
            await room(page, 204).click();
            shown.push(await everything());
            await dealSeed(page, 7);
            shown.push(await everything());
        }
        const all = shown.join(' ');
        expect(offenders(all), 'everything shown or named while playing').toEqual([]);
        // Anti-vacuity: the walk reached the states it was sent to.
        for (const reached of ['you stopped here and the break was on neither side', 'beside the break',
            'cut off by your split', 'may still be the troublemaker', 'found: this is the troublemaker',
            'You already stopped at', 'is the end of the trunk', 'is the first controller on the trunk',
            'This job is finished. The break is between', 'is the troublemaker. Found in', 'New job. ',
            'which the earlier splits already told you', 'may still hold the fault)',
            'No layout: route not drawn', 'Key to the marks on the plan',
            // The why on jobs 1 and 2, each kind of it.
            'so the break is farther along the route', 'so the break is back along the route',
            'where the dead section starts', 'Follow the drawn route from the supervisor or router',
            'are one section', 'The trunk ends at 201 or at 216, so the end of the trunk is the offline one,',
            'cannot say which way the supervisor or router is',
            'is not next to that section', 'The first offline room it reaches',
            'through the offline section, so the break is at the other edge of the section',
            'On the plan 201 is next to 216, but the trunk does not join them.',
            'On the plan 216 is next to 201, but the trunk does not join them.']) {
            expect(all, 'the walk should have shown: ' + reached).toContain(reached);
        }

        // 3. Every sentence the engine can return.
        const engine = everyEngineSentence(loadEngine());
        expect(engine.codes).toEqual([
            'break:dead-both', 'break:done', 'break:end-of-run', 'break:first-on-trunk', 'break:found',
            'break:live-both', 'break:repeat',
            'talker:connected-part', 'talker:cut-off-part', 'talker:done', 'talker:found',
            'talker:known-flaky', 'talker:known-stable', 'talker:nothing-past', 'talker:repeat']);
        expect(engine.said.length, 'distinct engine sentences').toBeGreaterThan(1500);
        const bad = engine.said.filter((text) => offenders(text).length > 0);
        expect(bad, 'engine sentences past his words').toEqual([]);
        // On top of the word list, and for the engine's sentences only (the
        // lesson prose legitimately says what to check at the spot is a
        // different question): every result describes THIS made-up floor.
        // No claim about how real jobs tend to go, nothing about what to do
        // at a controller, no meter, no cause, no building or site. And the
        // plain shape the results keep: no dashes, no semicolons.
        const OFF_FLOOR = [/\busually\b/i, /\btypically\b/i, /\boften\b/i, /\bin the field\b/i,
            /\bmeters?\b/i, /\bcauses?\b/i, /\bcheck/i, /\bbuildings?\b/i, /\bsites?\b/i, /[—–;]/];
        const offFloor = (text) => OFF_FLOOR.filter((re) => re.test(text)).map(String);
        expect(engine.said.filter((text) => offFloor(text).length > 0), 'engine sentences off this floor')
            .toEqual([]);
        // Anti-vacuity for that list: a sample for every pattern, in the
        // list's own order, and each pattern fires on its own sample. A
        // pattern added without a sample fails the length check. (The last
        // pattern is a character class, so each of its three characters
        // gets a sample.)
        const OFF_FLOOR_SAMPLES = [
            ['A good tech usually finds it.'],
            ['The break is typically near the end.'],
            ['Seen often enough.'],
            ['Learned in the field.'],
            ['Read it with the meter.', 'Two meters.'],
            ['The cause of a dead trunk.', 'Two causes.'],
            ['Check the wiring at the controller.'],
            ['The whole building went dark.', 'Two buildings.'],
            ['Walk the site first.', 'Two sites.'],
            ['Live trunk — dead trunk.', 'Live trunk – dead trunk.', 'Live trunk; dead trunk.'],
        ];
        expect(OFF_FLOOR_SAMPLES, 'one row of samples per pattern').toHaveLength(OFF_FLOOR.length);
        OFF_FLOOR.forEach((re, i) => {
            for (const sample of OFF_FLOOR_SAMPLES[i]) {
                expect(offFloor(sample), String(re) + ' fires on: ' + sample).toContain(String(re));
            }
        });
        // The reasons themselves were in the list swept.
        for (const part of ['so it had to be in the span between those two.',
            'are one section, and a break cuts off every controller past it, out to the end of the trunk.',
            'The trunk ends at 201 or at 216, so the end of the trunk is the offline one,',
            'and the break is at the section\'s other edge, at',
            'A stop at either edge of it,', 'so the break is next to',
            'through the offline section, so the break is at the other edge of the section, next to',
            'On the plan 201 is next to 216, but the trunk does not join them.',
            'On the plan 216 is next to 201, but the trunk does not join them.']) {
            expect(engine.said.some((text) => text.includes(part)), 'swept: ' + part).toBe(true);
        }
        // The same list, held to the one-split rule: nothing the engine says
        // about a split claims a room's connection or status carried over.
        expect(engine.said.filter((text) => /still connected|still flaky|still stable|went stable|\bstays?\b/.test(text)))
            .toEqual([]);
        // Every score line the engine can print, by its tail.
        for (const tail of [', the fewest this job takes.', 'Reading the layout first gets it in 1.',
            'Reading the pattern first gets it in 1.', 'Splitting at the midpoint each time gets it in 4.',
            'on a lucky cut. Splitting at the midpoint each time takes 4, wherever the troublemaker is.',
            'splits. Splitting at the midpoint each time takes 4, wherever the troublemaker is.']) {
            expect(engine.said.some((text) => text.endsWith(tail)), 'a finding sentence ends: ' + tail).toBe(true);
            expect(engine.said.some((text) => text.endsWith(tail + ' New job deals another.')),
                'a finished-job sentence carries: ' + tail).toBe(true);
        }

        // 4. The sources, comments and all.
        const sources = {
            page: fs.readFileSync(SOURCE, 'utf8'),
            engine: fs.readFileSync(ENGINE, 'utf8'),
        };
        for (const [name, text] of Object.entries(sources)) {
            expect(text.length, name + ' source was read').toBeGreaterThan(20000);
            expect(offenders(text), name + ' source').toEqual([]);
        }
        // Anti-vacuity for the word list itself.
        expect(offenders('volt / reading of / customer'))
            .toEqual([String(/\bvolt/i), String(/\breading of\b/i), String(/\bcustomers?\b/i)]);
        expect(offenders('his customers'), 'the plural is caught too').toEqual([String(/\bcustomers?\b/i)]);
    });

    // What review took OUT of the prose, pinned so it stays out. Each of
    // these said more than the owner did, or said something the page's own
    // next paragraph contradicted.
    test('the method section gives one split, and the made-up floor owns the arithmetic', async ({ page }) => {
        await open(page);
        // The three steps: the paragraphs between the two subheads.
        const steps = await page.locator('main .tool-body').evaluate((body) => {
            const heads = Array.from(body.querySelectorAll('h2.subhead'));
            const from = heads.find((h) => h.textContent.trim() === 'The order of attack');
            const out = [];
            for (let el = from.nextElementSibling; el && el.tagName !== 'H2'; el = el.nextElementSibling) {
                if (el.tagName === 'P') out.push(el.textContent.replace(/\s+/g, ' ').trim());
            }
            return out;
        });
        expect(steps).toHaveLength(3);
        expect(steps[0]).toMatch(/^First, try to find a bus layout/);
        expect(steps[1]).toMatch(/^No layout\? /);
        // His one split, with both of his hedges, and nothing after it: no
        // repeat, no count, no floor the reader has not met yet.
        expect(steps[2]).toBe('Whole trunk flaky? Break it at the midpoint and see whether the half nearer ' +
            'the supervisor or router becomes stable, since sometimes a device can be transmitting ' +
            'when it should not and take others down.');
        for (const step of steps) expect(step).not.toMatch(/\b(sixteen|four|halve[sd]?|each)\b/i);
        // Step 2 calls the dead rooms a section, the one word the first step
        // and the game use for them, not a "run".
        expect(steps[1]).toContain('and the break is at the other edge of the dead section.');
        expect(steps[1]).not.toMatch(/dead run/);

        // The floor is introduced without pointing out that 201 and 216 are
        // neighbours on the plan: the reader is left to see it, and the
        // results explain it to whoever falls for it.
        const floor = await page.locator('main .tool-body').evaluate((body) => {
            const head = Array.from(body.querySelectorAll('h2.subhead')).find((h) => h.textContent.trim() === 'Work the floor');
            return head.nextElementSibling.textContent.replace(/\s+/g, ' ').trim();
        });
        expect(floor).toBe('One made-up floor: sixteen zone controllers in rooms 201 to 216, around a core that ' +
            'holds the stairs, the elevator, the restrooms and an electrical room. All sixteen are on one ' +
            'daisy-chained MS/TP trunk that starts at the supervisor or router, in the electrical room. The ' +
            'trunk leaves the electrical room into 201 or into 216, runs in room-number order, and ends at the ' +
            'other of the two; which way round is part of each job. The MAC addresses were handed out in the ' +
            'same order, MAC 1 in room 201 through MAC 16 in room 216. What you see is what the supervisor or ' +
            'router reports: each controller online, offline, or flaky (dropping in and out).');
        expect(floor).not.toMatch(/next to each other|neighbou?rs?/i);

        // The arithmetic lives in the Job 3 call, scoped to the made-up
        // floor in so many words, beside the rule that makes it true.
        const call = (await page.locator('[data-bsi-brief="flaky"]').evaluate((el) => el.textContent))
            .replace(/\s+/g, ' ');
        expect(call).toContain('On this made-up floor, where one controller is the whole cause, splitting ' +
            'what may still hold the fault at its midpoint halves it each time: sixteen controllers, four splits.');
        expect(call).toContain('Only one split is open at a time: a new pick rejoins the trunk and splits ' +
            'it at the new spot.');
        expect(call).not.toMatch(/stay connected|still connected|still flaky|went stable/);

        // "Simpler than a real one", with no count of the ways, and the
        // room-number order named as a given of the made-up floor.
        const prose = (await page.locator('main .tool-body').evaluate((el) => el.textContent)).replace(/\s+/g, ' ');
        expect(prose).toContain('The floor in the game below is made up, and it is simpler than a real one. ');
        expect(prose).not.toMatch(/\b(?:two|three|four|\d+) ways\b/i);
        expect(prose).toContain('that order is a given of this made-up floor, and the job with no layout depends on it.');
        expect(prose).toContain('the score is how many stops or splits it took');
        // The report list is named by its caption.
        await expect(page.locator('#bsi-report')).toHaveAttribute('aria-labelledby', 'bsi-report-lbl');
        await expect(page.locator('#bsi-report-lbl')).toHaveText('What you have to go on');
    });

    test('every link out of the lesson lands on a real page and a real anchor', async ({ page, request }) => {
        await open(page);
        const hrefs = await page.locator('main a[href]').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
        expect(hrefs).toContain('/education/bacnet-mstp.html#two-wires');
        expect(hrefs).toContain('/education/bacnet-mstp.html#symptom-layer');
        expect(hrefs).toContain('/bacnet/');
        expect(hrefs).toContain('/practice/bacnet-mstp.html');
        for (const href of new Set(hrefs)) {
            const [file, anchor] = href.split('#');
            const res = await request.get(file);
            expect(res.status(), href).toBe(200);
            if (anchor) expect(await res.text(), href).toContain(`id="${anchor}"`);
        }
    });
});
