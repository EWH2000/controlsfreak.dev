'use strict';
// The Find a Fault game, driven on the built page.
//
// THE PAGE WAS BUILT HIDDEN, AND THIS FILE WAS ITS ONLY COVER. Launched,
// it carries a `canonical` and sits in tests/pages.js, so smoke.spec.js,
// responsive.spec.js and contrast-sweep.spec.js render it with every
// other page: they load it and sweep it, they do not play it. Playing
// the page is still held here and nowhere else, so a check left out
// here is a check nobody runs. Tests 1 to 3 pin the launched status
// itself, from the source and the build output: the canonical, no
// noindex, the sitemap, the search index, the Simulators tree, the
// landing and the shared manifest.
//
// THE MIRROR. Every rule, and every sentence the game says but the page's
// own words listed under THE NUMBERS, is the engine's
// (/scripts/network-isolation-engine.js). This file loads that same engine
// file in Node, plays each move on the page AND on the engine loaded here,
// and then holds the page to that engine's view() with expectPageShows():
// the result line, the call, every device button's spoken name, which box
// carries which mark on both drawings, the dots, the lists, the moves
// line, the act bar and the score. So it proves the page shows what the
// engine says, and it cannot catch a wrong engine sentence: the engine's
// rules and words are held to a written-out copy in
// tests/network-isolation-engine.spec.js, not here. The page marks every
// drawn mark, wash, pattern, dot and device word with
// `data-nfi-of="<device id>"`, which is how a check here knows which box
// a mark is on, rather than only how many there are.
//
// LEVEL 4, THE DEPOTS (tests 33 on). The fourth level is not the
// building: its row carries `plan: 'depot'`, and its rules and words are
// the facade's (/scripts/network-trace-engine.js, window.NetworkTrace),
// which hands Levels 1 to 3 straight through to the engine above. The
// page reaches only the facade. This file keeps `NI`, the building's
// engine loaded alone, for the mirror of Levels 1 to 3, so a facade that
// bent one of those levels would show here as a page that no longer
// matches; and it loads both files into one realm as `NT`, the way the
// page does, for Level 4. Its helpers are under "Level 4: the depots".
// The facade's own rules and sentences are held to a written-out copy in
// tests/network-trace-engine.spec.js, not here.
//
// THE NUMBERS. Tests are numbered in their names, in a fixed order,
// and comments refer to them by number. The strings written out here are
// of three kinds. The page's own: its headings, intro, the legend's fixed
// rows, scope note, readout hints, moves line, the "No. ", "Yes. " and
// "Maybe. " it puts before a name, its accessible names and its
// frontmatter. Facts of the opening shifts. And some of the engine's
// sentences, pinned on purpose where a test is about what a reader sees:
// the act button's "Name the problem first", "Stop at 105" and "Split the
// trunk past ...", three name buttons' words, the list headings, the
// openings "Found it. " and
// "Shift done", a score row's "Call N: N moves." opening, the two-stop
// line's "The list and the drawing pointed here in one move." on Level
// 1, two of Level 1's notes ("Trunk A drawing: only passes through the
// riser on this floor." and "Trunk A drawing: nothing on this floor."),
// the again line, room 111's spoken name and the spoken suffixes ",
// stopped here" and ", suspect"; and, in test 12, two engine phrases
// ("Found it", "The break is") the page's script must never hold.
// Everything else is read from the engine.
//
// The theme comes from prefers-color-scheme, which the head bootstrap
// uses when nothing is stored, so no test writes cf_theme and the storage
// test can demand an untouched store. Tests run with no motion preference
// unless they ask for reduced motion (test 28): the site's reduced-motion
// rule gives every property a 0.01ms transition, and the page has no
// motion of its own (test 27), so "no preference" is the mode in which a
// computed style read straight after a click is exact.

const fs   = require('node:fs');
const path = require('node:path');
const vm   = require('node:vm');
const { test, expect } = require('@playwright/test');
const { expectTouchFloorHeight } = require('./touch-floor');

const URL_PATH = '/simulators/find-a-fault.html';
const SLUG     = 'find-a-fault';
const ROOT     = path.join(__dirname, '..');
const SITE     = path.join(ROOT, '_site');
const SOURCE   = path.join(ROOT, 'html', 'simulators', SLUG + '.html');
const BUILT    = path.join(SITE, 'simulators', SLUG + '.html');
const ENGINE   = path.join(ROOT, 'html', 'scripts', 'network-isolation-engine.js');

const TRACE    = path.join(ROOT, 'html', 'scripts', 'network-trace-engine.js');
const NI = vm.runInNewContext(fs.readFileSync(ENGINE, 'utf8') + '\n; NetworkIsolation;', {});
// The facade the page reaches, loaded as the page loads it: the building's
// engine first, then the facade, in one realm.
const NT = (() => {
    const realm = vm.createContext({});
    vm.runInContext(fs.readFileSync(ENGINE, 'utf8'), realm);
    vm.runInContext(fs.readFileSync(TRACE, 'utf8'), realm);
    return vm.runInContext('NetworkTrace', realm);
})();
// Objects made inside the vm carry that realm's prototypes; a JSON round
// trip makes them plain for toEqual.
const plain = (v) => JSON.parse(JSON.stringify(v));

const BLD = NI.BUILDING;
const LEVEL_IDS = BLD.levels.map((l) => l.id);              // R F3 F2 F1 B
const VIEWS = ['ALL'].concat(LEVEL_IDS);
const LEVEL_OF = {};
BLD.heads.forEach((h) => { LEVEL_OF[h.id] = h.level; });
BLD.controllers.forEach((c) => { LEVEL_OF[c.id] = c.level; });
const ROW_OF = {};
BLD.controllers.forEach((c) => { ROW_OF[c.id] = c.row; });
const CONTROLLERS = new Set(BLD.controllers.map((c) => c.id));
const DEVICE_IDS = Object.keys(LEVEL_OF);
// The drawings each level offers: Trunk A's alone at Level 1, all four
// at Levels 2 and 3. PRINT_IDS is the four.
const PRINTS_OF = {};
NI.LEVELS.forEach((row) => { PRINTS_OF[row.id] = row.evidence.filter((id) => Object.prototype.hasOwnProperty.call(BLD.prints, id)); });
const PRINT_IDS = PRINTS_OF[2];
const LEVEL_NUMS = NI.LEVELS.map((row) => row.id);
const PRINT_OF_NET = {};
PRINT_IDS.forEach((id) => BLD.prints[id].runs.forEach((r) => { if (!PRINT_OF_NET[r.net]) PRINT_OF_NET[r.net] = id; }));
const DESK = 1100;

const lower = (s) => s.toLowerCase();
const devSel = (id) => '#nfi-dev-' + lower(id);
const tabSel = (v) => (v === 'ALL' ? '#nfi-tab-all' : '#nfi-tab-' + lower(v));

// The strings the page owns, and its frontmatter, written out so the
// page is held to them, not to itself.
const HINT_ALL = (verb) => verb + ' a floor to open it.';
const HINT_LEVEL = (verb, L) => verb + (L === 'R' ? ' a unit to see its controller.'
    : L === 'B' ? ' a panel to see its controller.' : ' a room to see its controller.');
// More of the page's own strings: the intro, the chips heading, the
// scope note, the fixed legend row (its words and its swatches depend on
// the level) and the second fixed row, Level 3 only.
const INTRO = 'A made-up building with one router, three trunks and two IP runs. Calls come in. Read what is offline ' +
    'against the drawings, decide where to go, and see how few moves a shift takes you.';
const CHIPS_HEAD = 'Show on the plan';
const SCOPE = 'The building is made up and simpler than a real one. One thing is wrong on each call, the drawings are ' +
    'complete and right, and only a short list of things can ever be wrong. A real call can have more than one fault, ' +
    'no drawings at all, and causes this page does not model. Here a break only cuts controllers off. On a real trunk a ' +
    'break also leaves the still-connected section without the terminator that sat at the far end. It is practice at ' +
    'reading a list against a drawing, not a procedure.';
const LEGEND_L1 = 'Hatched boxes: offline.';
const LEGEND_L2 = 'Hatched boxes: offline. Dotted boxes: flaky, dropping offline and coming back.';
const LEGEND_SPLIT = 'Dashed box: may still hold the fault. Two bars across the line: where the trunk is split.';
// The legend's mark rows, last in the legend: the break's cross on the
// building's levels, the heavy box on a level that asks for a name, and
// the stopped mark and the picked frame on every level, the depot's too.
const LEGEND_CROSS = 'Cross on the line: the break.';
const LEGEND_FOUND = 'Heavy box: where the fault was found.';
const LEGEND_STOP = 'Slashed square in a corner: a box you stopped at.';
const LEGEND_SEL = 'Solid frame: the box you picked.';
const MARK_ROWS_OF = { 1: ['nfi-lg-x', 'nfi-lg-stop', 'nfi-lg-sel'], 2: ['nfi-lg-x', 'nfi-lg-stop', 'nfi-lg-sel'],
    3: ['nfi-lg-x', 'nfi-lg-found', 'nfi-lg-stop', 'nfi-lg-sel'], 4: ['nfi-lg-stop', 'nfi-lg-sel'] };
const FRONTMATTER = [
    'title: Find a Fault — BACnet Network Troubleshooting Game — controlsfreak.dev',
    'navLabel: Find a Fault',
    'description: A BACnet network troubleshooting game. Controllers drop offline on MS/TP trunks and IP runs; ' +
        'read the list, go and find the fault, with drawings and without.',
    'canonical: https://controlsfreak.dev/simulators/find-a-fault.html',
    'keywords: MS/TP trunk offline controllers dead trunk network fault isolation BACnet IP router switch cable ' +
        'break troubleshooting game practice',
    'nav: simulators',
    'applicationCategory: GameApplication',
    'frameTree: rail',
].join('\n');
// Where the page is, once launched: the clean form every crawl signal
// carries, its title as the search index lists it, and its label in the
// Simulators tree. (URL_PATH, above, is the .html form the site's own
// links and search index use.)
const CLEAN_URL = 'https://controlsfreak.dev/simulators/find-a-fault';
const TITLE_CLEAN = 'Find a Fault — BACnet Network Troubleshooting Game';
const NAV_LABEL = 'Find a Fault';
// The button over each head is its room, not its box.
const HEAD_HIT = { ROUTER: [120, 16, 48, 70], SWITCH: [120, 16, 96, 70] };

const SOURCE_TEXT = fs.readFileSync(SOURCE, 'utf8');
const STYLE_BLOCK = /<style>([\s\S]*?)<\/style>/.exec(SOURCE_TEXT)[1];
const INLINE_SCRIPT = (() => {
    const scripts = SOURCE_TEXT.split('{% block scripts %}')[1];
    const m = /<script>([\s\S]*?)<\/script>/.exec(scripts);
    return m[1];
})();

// The engine members the page's inline script uses today, and the only
// ones it may use (test 12). The specs-only members are never on it.
const PAGE_ENGINE_MEMBERS = ['BUILDING', 'LEVELS', 'OPENING', 'PLAN', 'act', 'againText', 'boss', 'describe', 'marks', 'name', 'newShift',
    'nextCall', 'nextShift', 'notes', 'printText', 'settle', 'view'];
const SPEC_ONLY_MEMBERS = ['deals', 'shiftFrom', 'read', 'player', 'truth'];

// A script with its comments and the text of its string and template
// literals blanked out, so a search of what is left sees code only. A
// template's ${...} parts are code and stay. A `/` after an operator, an
// opening bracket or a keyword starts a regex literal.
function codeOnly(src) {
    let i = 0;
    let out = '';
    let last = '';
    const regexMayFollow = () => last === '' || /[(,=:[!&|?{};+\-*%<>~^]/.test(last) ||
        /\b(return|typeof|case|of|in|void|delete|throw|new)\s*$/.test(out);
    function template() {
        while (i < src.length) {
            const c = src[i];
            if (c === '\\') { i += 2; continue; }
            if (c === '`') { i += 1; return; }
            if (c === '$' && src[i + 1] === '{') { i += 2; out += ' ('; last = '('; code(true); out += ') '; continue; }
            i += 1;
        }
    }
    function code(untilBrace) {
        let depth = 0;
        while (i < src.length) {
            const c = src[i];
            const n = src[i + 1];
            if (c === '/' && n === '/') { while (i < src.length && src[i] !== '\n') i += 1; out += ' '; continue; }
            if (c === '/' && n === '*') { const j = src.indexOf('*/', i + 2); i = j < 0 ? src.length : j + 2; out += ' '; continue; }
            if (c === '"' || c === "'") {
                i += 1;
                while (i < src.length && src[i] !== c) i += src[i] === '\\' ? 2 : 1;
                i += 1;
                out += ' "" ';
                last = '"';
                continue;
            }
            if (c === '`') { i += 1; template(); out += ' "" '; last = '"'; continue; }
            if (c === '/' && regexMayFollow()) {
                let inClass = false;
                i += 1;
                while (i < src.length && src[i] !== '\n') {
                    const ch = src[i];
                    if (ch === '\\') { i += 2; continue; }
                    if (ch === '[') inClass = true;
                    else if (ch === ']') inClass = false;
                    else if (ch === '/' && !inClass) { i += 1; break; }
                    i += 1;
                }
                while (i < src.length && /[a-z]/i.test(src[i])) i += 1;
                out += ' /r/ ';
                last = '/';
                continue;
            }
            if (c === '{') depth += 1;
            if (c === '}') {
                if (untilBrace && depth === 0) { i += 1; return; }
                depth -= 1;
            }
            out += c;
            if (!/\s/.test(c)) last = c;
            i += 1;
        }
    }
    code(false);
    return out;
}

// Every use of the engine in a script's code. The global is reached once,
// as `const NI = window.NetworkTrace;` (the facade: the building's engine
// is never named), and every other NI must be a
// member access, NI.name. Anything else (NI['read'], an alias such as
// `= NI`, a destructuring from NI, NI passed along) is reported as bad,
// since it could reach a member the list below never sees.
function engineUses(script) {
    const code = codeOnly(script);
    const bad = [];
    const members = new Set();
    let uses = 0;
    const globals = (code.match(/NetworkTrace/g) || []).length;
    const bind = /\bconst NI = window\.NetworkTrace;/.exec(code);
    if (globals !== 1 || !bind) bad.push('the engine global is named ' + globals + ' times, not once as const NI = window.NetworkTrace;');
    const under = (code.match(/NetworkIsolation/g) || []).length;
    if (under) bad.push('the engine under the facade is named ' + under + ' times: the page reaches the facade only');
    if (/\b(window|globalThis|self)\s*\[/.test(code)) bad.push('bracket access on the global object');
    const declAt = bind ? bind.index + 'const '.length : -1;
    for (const mm of code.matchAll(/(?<![\w$.])NI(?![\w$])/g)) {
        if (mm.index === declAt) continue;
        uses += 1;
        const before = code.slice(0, mm.index);
        const rest = code.slice(mm.index + 2);
        const member = /^\s*\.\s*([A-Za-z_$][\w$]*)/.exec(rest);
        if (member) { members.add(member[1]); continue; }
        let what = 'a bare NI';
        if (/^\s*(\?\.\s*)?\[/.test(rest)) what = 'bracket access';
        else if (/\}\s*=\s*$/.test(before)) what = 'a destructuring from NI';
        else if (/=\s*$/.test(before)) what = 'an alias of NI';
        bad.push(what + ': ' + code.slice(Math.max(0, mm.index - 30), mm.index + 30).replace(/\s+/g, ' ').trim());
    }
    return { bad, members: [...members].sort(), uses };
}

// ── Opening the page ───────────────────────────────────────────────────
async function open(page, opts) {
    const o = Object.assign({ theme: 'dark', width: 1440, height: 900, motion: 'no-preference' }, opts);
    const errors = [];
    page.on('console', (msg) => { if (msg.type() === 'error') errors.push('console: ' + msg.text()); });
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('requestfailed', (r) => errors.push('requestfailed: ' + r.url()));
    await page.setViewportSize({ width: o.width, height: o.height });
    await page.emulateMedia({ colorScheme: o.theme, reducedMotion: o.motion });
    const response = await page.goto(URL_PATH);
    await expect(page.locator('.nfi-dev')).toHaveCount(48);
    await expect(page.locator('html')).toHaveAttribute('data-theme', o.theme);
    // Wait for the site font to settle before reading geometry.
    await page.evaluate(() => document.fonts.ready.then(() => true));
    return { errors, response, m: mirror(o.width) };
}

// ── The mirror: the engine's shift, and the page state the page should
// hold, kept move for move beside the page ───────────────────────────
// Where a level opens, written out from the page's rule: a level that
// offers one drawing opens on the floor where that drawing's run starts
// (Level 1: Trunk A starts at the router, on Floor 1), on a phone also
// moving a floor already open there. A level that offers more drawings
// leaves the floor open as it is (Floor 2 before any level is applied).
const OPEN_FLOOR = {};
NI.LEVELS.forEach((row) => {
    const ids = PRINTS_OF[row.id];
    if (ids.length !== 1) return;
    const net = BLD.nets.find((n) => n.id === BLD.prints[ids[0]].runs[0].net);
    OPEN_FLOOR[row.id] = LEVEL_OF[net.head];
});
function openFloor(m, level) {
    const L = OPEN_FLOOR[level];
    if (!L) return;
    m.lvl = L;
    if (m.view !== 'ALL') m.view = L;
}
function mirror(width, level, seed) {
    const lv = level || 1;
    const m = {
        desk: width >= DESK,
        level: lv,
        shift: NI.newShift(lv, seed === undefined ? NI.OPENING[lv] : seed),
        sel: null,
        off: true,
        prints: {},
        view: 'ALL',
        lvl: 'F2',
        last: {},
        again: '',
    };
    openFloor(m, lv);
    return m;
}
const shownOf = (m) => (m.desk ? m.lvl : m.view);

async function show(page, m, v) {
    if (m.desk && v === 'ALL') return;
    if (shownOf(m) === v) return;
    await page.locator(tabSel(v)).click();
    m.view = v;
    if (v !== 'ALL') m.lvl = v;
}

async function pick(page, m, id) {
    await show(page, m, LEVEL_OF[id]);
    await page.locator(devSel(id)).click();
    m.sel = id;
}

// After a name, an act or a Next call: the page stores the count of a
// shift just finished.
function settle(m, wasDone) {
    const v = NI.view(m.shift);
    if (v.shift.done && !wasDone) {
        const key = m.level + ':' + v.seed;
        m.again = NI.againText(v.shift.moves, m.last[key]);
        m.last[key] = v.shift.moves;
    }
    return v;
}

async function pressAct(page, m) {
    const wasDone = NI.view(m.shift).shift.done;
    await page.locator('#nfi-act').click();
    const r = NI.act(m.shift, m.sel);
    const v = settle(m, wasDone);
    if (r.code === 'found' && v.marks.length && v.marks[0].net) m.prints[PRINT_OF_NET[v.marks[0].net]] = true;
    return r;
}
async function stopAt(page, m, id) {
    await pick(page, m, id);
    return pressAct(page, m);
}
async function pressName(page, m, id) {
    const wasDone = NI.view(m.shift).shift.done;
    await page.locator('#nfi-name-' + id).click();
    const r = NI.name(m.shift, id);
    settle(m, wasDone);
    return r;
}
async function pressNext(page, m) {
    const wasDone = NI.view(m.shift).shift.done;
    await page.locator('#nfi-next').click();
    const r = NI.nextCall(m.shift);
    m.sel = null;
    settle(m, wasDone);
    return r;
}
async function pressLevel(page, m, level) {
    await page.locator('#nfi-level-' + level).click();
    if (m.level !== level) openFloor(m, level);
    m.level = level;
    m.shift = NI.newShift(level, NI.OPENING[level]);
    m.sel = null;
    m.again = '';
    return NI.view(m.shift).startText;
}
// Pin the one random draw, then press New shift. (seed + 0.5) / 2^32
// survives the page's floor(random * 2^32) exactly.
async function pressNew(page, m, seed) {
    await page.evaluate((x) => { Math.random = () => x; }, (seed + 0.5) / 4294967296);
    await page.locator('#nfi-new').click();
    m.shift = NI.nextShift(m.level, seed, m.shift);
    m.sel = null;
    m.again = '';
    return NI.view(m.shift).startText;
}
async function pressAgain(page, m) {
    await page.locator('#nfi-again').click();
    m.shift = NI.newShift(m.level, NI.view(m.shift).seed);
    m.sel = null;
    m.again = '';
    return NI.view(m.shift).startText;
}
async function playMove(page, m, move) {
    if (move.type === 'name') return pressName(page, m, move.id);
    if (move.type === 'act') return stopAt(page, m, move.device);
    if (move.type === 'next') return pressNext(page, m);
    throw new Error('no such move: ' + JSON.stringify(move));
}
// The mirror's player plays through the page's own buttons until `until`
// holds or the shift is done; `after(result, move)` runs after each move.
async function play(page, m, opts) {
    const o = Object.assign({ kind: 'evidence', until: () => false, after: null }, opts);
    for (let guard = 0; guard < 200; guard++) {
        const v = NI.view(m.shift);
        if (o.until(v)) return v;
        const move = NI.player(o.kind, plain(v));
        if (!move) return v;
        const r = await playMove(page, m, move);
        if (o.after) await o.after(r, move);
    }
    throw new Error('the player never finished the shift');
}
const untilCall = (call, phase) => (v) => v.call === call && (!phase || v.phase === phase);
// The same player on a shift in Node alone, no page: for a comparison.
function playInNode(shift) {
    for (let guard = 0; guard < 300; guard++) {
        const move = NI.player('evidence', plain(NI.view(shift)));
        if (!move) return NI.view(shift);
        if (move.type === 'name') NI.name(shift, move.id);
        else if (move.type === 'act') NI.act(shift, move.device);
        else NI.nextCall(shift);
    }
    throw new Error('the player never finished the shift in Node');
}

// ── What a reader of the page can see ──────────────────────────────────
async function readPage(page) {
    return page.evaluate(() => {
        const $ = (id) => document.getElementById(id);
        const text = (id) => $(id).textContent;
        const ofs = (root, sel) => Array.from(root.querySelectorAll(sel)).map((e) => e.getAttribute('data-nfi-of')).sort();
        const drawing = (root) => ({
            wash: ofs(root, '.nfi-wash'),
            hatch: ofs(root, '.nfi-pat-off'),
            flake: ofs(root, '.nfi-pat-flk'),
            stopped: ofs(root, '.nfi-stop'),
            suspect: ofs(root, '.nfi-sus'),
            found: ofs(root, '.nfi-found:not(.nfi-talk)'),
            foundTalker: ofs(root, '.nfi-found.nfi-talk'),
            selected: ofs(root, '.nfi-sel'),
            cross: ofs(root, '.nfi-x'),
            split: ofs(root, '.nfi-split'),
            dots: Array.from(root.querySelectorAll('.nfi-dot')).map((e) => e.getAttribute('data-nfi-of') + ' ' +
                (e.classList.contains('nfi-off') ? 'offline' : e.classList.contains('nfi-flk') ? 'flaky' : 'plain')).sort(),
        });
        // "Carries" is geometry, not only the attribute: every mark, wash,
        // pattern, dot and word that names a device must sit on that
        // device's own box in the same drawing (its centre inside the box;
        // the cross and the split bars, which sit on the line just past
        // the dot, within 12 units of it).
        const placement = (root) => {
            const svg = root.ownerSVGElement;
            if (!(svg.getBoundingClientRect().width > 0)) return { checked: 0, off: [] };
            const anchor = {};
            root.querySelectorAll('rect.nfi-room[data-nfi-of], rect.nfi-head[data-nfi-of]').forEach((r) => {
                const b = r.getBBox();
                anchor[r.getAttribute('data-nfi-of')] = [b.x, b.y, b.width, b.height];
            });
            const off = [];
            let checked = 0;
            root.querySelectorAll('[data-nfi-of]').forEach((el) => {
                if (el.matches('rect.nfi-room, rect.nfi-head')) return;
                const of = el.getAttribute('data-nfi-of');
                const a = anchor[of];
                const b = el.getBBox();
                const cx = b.x + b.width / 2;
                const cy = b.y + b.height / 2;
                const g = el.matches('.nfi-x, .nfi-split') ? 12 : 0.5;
                checked += 1;
                if (!a || cx < a[0] - g || cx > a[0] + a[2] + g || cy < a[1] - g || cy > a[1] + a[3] + g) {
                    off.push(`${root.id} .${(el.getAttribute('class') || el.tagName).split(' ')[0]} of ${of} at ` +
                        `(${Math.round(cx)}, ${Math.round(cy)})` + (a ? ` off its box [${a.map(Math.round).join(', ')}]` : ', which has no box here'));
                }
            });
            return { checked, off };
        };
        const items = (id) => Array.from($(id).children).map((e) => e.textContent);
        const lvlShown = !$('nfi-view-lvl').hidden;
        const devices = {};
        document.querySelectorAll('.nfi-dev').forEach((b) => {
            devices[b.getAttribute('data-nfi-dev')] = [b.getAttribute('aria-label'), b.getAttribute('aria-pressed')];
        });
        return {
            verb: matchMedia('(min-width: 700px)').matches && matchMedia('(pointer: fine)').matches ? 'Click' : 'Tap',
            result: text('nfi-result'),
            job: text('nfi-job-text'),
            namesHidden: $('nfi-names').hidden,
            names: Array.from(document.querySelectorAll('#nfi-names .nfi-name')).map((b) =>
                [b.getAttribute('data-nfi-name'), b.textContent, b.getAttribute('aria-pressed')]),
            deviceCount: document.querySelectorAll('.nfi-dev').length,
            devices,
            open: Array.from(document.querySelectorAll('.nfi-devs')).filter((g) => !g.hidden).map((g) => g.id),
            lvlShown,
            allShown: !$('nfi-view-all').hidden,
            readout: text('nfi-readout'),
            act: [text('nfi-act'), $('nfi-act').getAttribute('aria-disabled')],
            next: $('nfi-next').getAttribute('aria-disabled'),
            again: $('nfi-again').getAttribute('aria-disabled'),
            moves: text('nfi-moves'),
            offHead: text('nfi-offl-hd'),
            offItems: items('nfi-offl'),
            offHidden: $('nfi-offl').hidden,
            flkHead: text('nfi-flak-hd'),
            flkHeadHidden: $('nfi-flak-hd').hidden,
            flkItems: items('nfi-flak'),
            flkHidden: $('nfi-flak').hidden,
            online: text('nfi-onl'),
            score: items('nfi-score-list'),
            shift: text('nfi-shift'),
            againText: text('nfi-again-text'),
            chips: Array.from(document.querySelectorAll('#nfi-chips .nfi-chip')).map((b) => [b.id, b.getAttribute('aria-pressed')]),
            all: drawing($('nfi-all-g')),
            lvl: lvlShown ? drawing($('nfi-lvl-g')) : null,
            placedAll: placement($('nfi-all-g')),
            placedLvl: lvlShown ? placement($('nfi-lvl-g')) : null,
        };
    });
}

// What one drawing must carry, from the mirror's view and page state.
// L is a level id for the level drawing, or null for All floors.
function expectedDrawing(v, m, L) {
    const devs = v.devices.filter((d) => L === null || d.level === L);
    const ctrls = devs.filter((d) => CONTROLLERS.has(d.id));
    const ids = (list) => list.map((d) => d.id).sort();
    const offline = m.off ? ctrls.filter((d) => d.status === 'offline') : [];
    const flaky = m.off ? ctrls.filter((d) => d.status === 'flaky') : [];
    const mk = v.marks.length ? v.marks[0] : null;
    const talker = !!mk && mk.type === 'talker';
    const found = devs.filter((d) => d.mark === 'found');
    const onHere = (id) => L === null || LEVEL_OF[id] === L;
    return {
        wash: ids(offline),
        hatch: ids(offline),
        flake: ids(flaky),
        stopped: L === null ? [] : ids(devs.filter((d) => d.stopped)),
        suspect: ids(devs.filter((d) => d.mark === 'suspect')),
        found: talker ? [] : ids(found),
        foundTalker: talker ? ids(found) : [],
        selected: m.sel && onHere(m.sel) ? [m.sel] : [],
        cross: mk && mk.type === 'break' && onHere(mk.down) ? [mk.down] : [],
        split: v.split && onHere(v.split.past) ? [v.split.past, v.split.past] : [],
        dots: ctrls.map((d) => d.id + ' ' + (m.off && d.status === 'offline' ? 'offline'
            : m.off && d.status === 'flaky' ? 'flaky' : 'plain')).sort(),
    };
}

// The page must show exactly what the mirror's view() says for a shift
// that has had the same moves. `said` is what the result line should hold.
async function expectPageShows(page, m, said, where) {
    const v = NI.view(m.shift);
    const seen = await readPage(page);
    const at = (where ? where + ': ' : '') + `level ${m.level} seed ${v.seed} call ${v.call} after ${v.moves.total} move(s)`;
    const shown = shownOf(m);

    expect(seen.result, at + ': the result line').toBe(said);
    expect(seen.job, at + ': the call').toBe(v.jobText);
    expect(seen.namesHidden, at + ': the names group').toBe(v.names.length === 0);
    expect(seen.names, at + ': the name buttons').toEqual(v.names.map((n) => [n.id,
        (n.state === 'wrong' ? 'No. ' : n.state === 'right' ? 'Yes. ' : n.state === 'maybe' ? 'Maybe. ' : '') + n.label,
        n.state === 'right' ? 'true' : 'false']));

    expect(seen.deviceCount, at).toBe(48);
    const wantDevices = {};
    v.devices.forEach((d) => { wantDevices[d.id] = [d.aria, d.id === m.sel ? 'true' : 'false']; });
    expect(seen.devices, at + ': every device button\'s name and pressed state').toEqual(wantDevices);

    expect(seen.open, at + ': the level open').toEqual(shown === 'ALL' ? [] : ['nfi-devs-' + lower(shown)]);
    expect(seen.lvlShown, at + ': the level view').toBe(shown !== 'ALL');
    expect(seen.allShown, at + ': the All floors view').toBe(m.desk || shown === 'ALL');

    let readout;
    if (shown === 'ALL') readout = HINT_ALL(seen.verb);
    else if (m.sel) {
        const r = NI.describe(m.shift, m.sel);
        readout = r.strong + r.rest + r.status;
    } else readout = HINT_LEVEL(seen.verb, shown);
    expect(seen.readout, at + ': the readout').toBe(readout);
    const act = NI.describe(m.shift, m.sel).act;
    expect(seen.act, at + ': the act button').toEqual([act.label, act.enabled ? 'false' : 'true']);
    expect(seen.next, at + ': Next call').toBe(v.phase === 'closed' ? 'false' : 'true');
    expect(seen.again, at + ': Same shift again').toBe(v.phase === 'done' ? 'false' : 'true');
    expect(seen.moves, at + ': the moves line').toBe(`Moves on this call: ${v.moves.total}. This shift: ${v.shift.moves}.`);

    const cells = (list) => list.map((it) => it.short + ' ' + it.address);
    expect(seen.offHead, at + ': the offline heading').toBe(v.lists.offline.head);
    expect(seen.offItems, at + ': the offline cells').toEqual(cells(v.lists.offline.items));
    expect(seen.offHidden, at).toBe(v.lists.offline.items.length === 0);
    const flaky = v.lists.flaky.items.length > 0;
    expect([seen.flkHeadHidden, seen.flkHidden], at + ': the flaky group').toEqual([!flaky, !flaky]);
    expect(seen.flkHead, at + ': the flaky heading').toBe(v.lists.flaky.head);
    expect(seen.flkItems, at + ': the flaky cells').toEqual(cells(v.lists.flaky.items));
    expect(seen.online, at + ': the online line').toBe(v.lists.online);

    expect(seen.score, at + ': the score rows').toEqual(v.score.map((r) => r.text));
    expect(seen.shift, at + ': the shift line').toBe(v.shift.text);
    expect(seen.againText, at + ': the again line').toBe(m.again);
    expect(seen.chips, at + ': the chips').toEqual(PRINTS_OF[m.level].map((id) => ['nfi-chip-' + id, m.prints[id] ? 'true' : 'false'])
        .concat([['nfi-chip-off', m.off ? 'true' : 'false']]));

    expect(seen.all, at + ': marks on the All floors drawing').toEqual(expectedDrawing(v, m, null));
    if (shown !== 'ALL') expect(seen.lvl, at + ': marks on the level drawing').toEqual(expectedDrawing(v, m, shown));
    // Each of those sits on its own box. On a phone the All floors drawing
    // is out of view while a level is open, and nothing there can be measured.
    if (m.desk || shown === 'ALL') {
        expect(seen.placedAll.off, at + ': on the All floors drawing, every mark on its own box').toEqual([]);
        expect(seen.placedAll.checked, at).toBeGreaterThanOrEqual(46 * 3);
    }
    if (shown !== 'ALL') {
        const here = v.devices.filter((d) => d.level === shown && CONTROLLERS.has(d.id)).length;
        expect(seen.placedLvl.off, at + ': on the level drawing, every mark on its own box').toEqual([]);
        expect(seen.placedLvl.checked, at).toBeGreaterThanOrEqual(here * 3);
    }
    return { v, seen };
}

// The legend's fixed rows: their order, words and swatches. A swatch is
// counted by the class it is drawn with, the same classes the drawings use.
async function readLegend(page) {
    return page.evaluate(() => {
        const legend = document.getElementById('nfi-legend');
        const row = (id) => {
            const li = document.getElementById(id);
            if (!li) return null;
            const svgs = Array.from(li.querySelectorAll('svg'));
            return {
                text: li.textContent,
                swatches: svgs.length,
                hatch: li.querySelectorAll('svg .nfi-pat-off').length,
                flake: li.querySelectorAll('svg .nfi-pat-flk').length,
                suspect: li.querySelectorAll('svg .nfi-sus').length,
                bars: li.querySelectorAll('svg .nfi-split').length,
                silent: svgs.every((s) => s.getAttribute('aria-hidden') === 'true'),
                on: li.classList.contains('nfi-on'),
                shown: li.getClientRects().length > 0,
            };
        };
        return {
            ids: Array.from(legend.children).map((li) => li.id),
            states: row('nfi-lg-states'),
            split: row('nfi-lg-split'),
            flakyInk: legend.querySelectorAll('.nfi-pat-flk, .nfi-sw-edge-flk').length,
            text: legend.textContent,
        };
    });
}
// Levels 1 and 2 show the offline row alone, with the hatch swatch only
// and no word of flaky boxes, suspects or splits. Level 3 shows both
// swatches on that row and the second row under it. Each level's rows
// start with one row a drawing it offers: one at Level 1, four after,
// and end with the level's mark rows (MARK_ROWS_OF, held in test 69).
async function expectLegend(page, level, off, where) {
    const lg = await readLegend(page);
    const prints = PRINTS_OF[level].map((id) => 'nfi-lg-' + id);
    if (level !== 3) {
        expect(lg.ids, where + ': the legend rows').toEqual(prints.concat(['nfi-lg-states'], MARK_ROWS_OF[level]));
        expect(lg.states, where + ': the fixed row').toEqual({ text: LEGEND_L1, swatches: 1, hatch: 1, flake: 0, suspect: 0, bars: 0,
            silent: true, on: off, shown: true });
        expect(lg.split, where + ': no second fixed row').toBeNull();
        expect(lg.flakyInk, where + ': no flaky swatch anywhere in the legend').toBe(0);
        expect(lg.text, where + ': no flaky words in the legend').not.toMatch(/flaky|Dotted|Dashed|split/i);
    } else {
        expect(lg.ids, where + ': the legend rows').toEqual(prints.concat(['nfi-lg-states', 'nfi-lg-split'], MARK_ROWS_OF[3]));
        expect(lg.states, where + ': the fixed row').toEqual({ text: LEGEND_L2, swatches: 2, hatch: 1, flake: 1, suspect: 0, bars: 0,
            silent: true, on: off, shown: true });
        expect(lg.split, where + ': the second fixed row').toEqual({ text: LEGEND_SPLIT, swatches: 2, hatch: 0, flake: 0, suspect: 1, bars: 2,
            silent: true, on: true, shown: true });
    }
    return lg;
}

// The legend's column: where each row's words start, and whether its
// swatches sit inside the row's fixed cell. One read, so no reflow can
// land between two rows.
async function legendColumn(page) {
    return page.evaluate(() => Array.from(document.getElementById('nfi-legend').children).map((li) => {
        const cell = li.querySelector(':scope > .nfi-lg-sw');
        const words = Array.from(li.children).find((e) => e.tagName === 'SPAN' &&
            !e.classList.contains('nfi-lg-sw') && !e.classList.contains('sr-only'));
        const range = document.createRange();
        if (words) range.selectNodeContents(words);
        const first = words ? range.getClientRects()[0] : null;
        const c = cell ? cell.getBoundingClientRect() : null;
        const svgs = Array.from(li.querySelectorAll('svg'));
        return {
            id: li.id,
            text: first ? first.left : null,
            cell: c ? [c.left, c.right] : null,
            swatches: svgs.length,
            inCell: !!c && svgs.every((s) => cell.contains(s) && s.getBoundingClientRect().left >= c.left - 0.5 &&
                s.getBoundingClientRect().right <= c.right + 0.5),
        };
    }));
}
// Level 3 with a split open: ten rows, every swatch inside its cell, and
// every row's words starting at one x, past the cell.
async function expectOneLegendColumn(page, where) {
    const rows = await legendColumn(page);
    expect(rows.map((r) => r.id), where + ': the legend rows').toEqual(PRINT_IDS.map((id) => 'nfi-lg-' + id).concat(['nfi-lg-states', 'nfi-lg-split'], MARK_ROWS_OF[3]));
    for (const r of rows) {
        expect(r.swatches, where + ': ' + r.id + ' has swatches').toBeGreaterThan(0);
        expect(r.inCell, where + ': ' + r.id + "'s swatches inside its cell").toBe(true);
        expect(r.text, where + ': ' + r.id + "'s words start past its cell").toBeGreaterThanOrEqual(r.cell[1]);
    }
    const xs = rows.map((r) => r.text);
    expect(Math.max(...xs) - Math.min(...xs), where + ': every row\'s words start at one x, ' + xs.join(', ')).toBeLessThanOrEqual(0.5);
    return rows;
}

// No sideways scroll: the document, and no element past either edge.
async function sideways(page) {
    return page.evaluate(() => {
        const vw = document.documentElement.clientWidth;
        const over = [];
        let checked = 0;
        for (const el of document.querySelectorAll('body *')) {
            const cs = getComputedStyle(el);
            if (cs.display === 'none' || cs.visibility === 'hidden') continue;
            if (el.closest('[hidden], .skip-link, .palette, #wk-nav, #wk-sheet, .sr-only, .nfi-defs')) continue;
            const r = el.getBoundingClientRect();
            if (r.width === 0 && r.height === 0) continue;
            checked += 1;
            if (r.right > vw + 0.5 || r.left < -0.5) {
                over.push(`${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''} ${Math.round(r.left)}..${Math.round(r.right)}`);
            }
            if (/(auto|scroll)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 1) {
                over.push(`scrolls: ${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''} ${el.scrollWidth}>${el.clientWidth}`);
            }
        }
        return { vw, doc: document.documentElement.scrollWidth, body: document.body.scrollWidth, over, checked };
    });
}
// Walk every view the width offers and collect any sideways scroll.
async function sidewaysInEveryView(page, m, label, opts) {
    const o = Object.assign({ minLevelWidth: 0 }, opts);
    const problems = [];
    let views = 0;
    for (const v of (m.desk ? LEVEL_IDS : VIEWS)) {
        await show(page, m, v);
        const r = await sideways(page);
        views += 1;
        if (r.doc > r.vw || r.body > r.vw || r.over.length || r.checked < 100) {
            problems.push(`${label}, ${v}: doc ${r.doc} body ${r.body} vw ${r.vw}, checked ${r.checked}, ${r.over.join('; ')}`);
        }
        if (v !== 'ALL' && o.minLevelWidth) {
            const w = await page.locator('#nfi-lvl-svg').evaluate((s) => s.getBoundingClientRect().width);
            if (w < o.minLevelWidth) problems.push(`${label}, ${v}: the level drawing is ${w}px wide`);
        }
    }
    return { problems, views };
}

// The level buttons on a phone: one under another, each the full width of
// the group, every label on one line and none clipped.
async function expectLevelButtonsFit(page, where) {
    const b = await page.evaluate(() => {
        const group = document.querySelector('.nfi-levels').getBoundingClientRect();
        return Array.from(document.querySelectorAll('.nfi-level-btn')).map((el) => {
            const r = el.getBoundingClientRect();
            const range = document.createRange();
            range.selectNodeContents(el);
            const lines = new Set(Array.from(range.getClientRects()).map((x) => Math.round(x.top)));
            return { id: el.id, text: el.textContent, left: r.left, right: r.right, top: r.top, bottom: r.bottom,
                groupLeft: group.left, groupRight: group.right, vw: document.documentElement.clientWidth,
                clipped: el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1, lines: lines.size };
        });
    });
    expect(b.map((x) => x.id), where).toEqual(NT.LEVELS.map((row) => 'nfi-level-' + row.id));
    expect(b.map((x) => x.id), where).toEqual(['nfi-level-1', 'nfi-level-2', 'nfi-level-3', 'nfi-level-4']);
    for (const x of b) {
        expect(x.clipped, where + ': ' + x.text + ' clipped').toBe(false);
        expect(x.lines, where + ': ' + x.text + ' on one line').toBe(1);
        expect(x.left >= 0 && x.right <= x.vw, where + ': ' + x.text + ' inside the window').toBe(true);
        expect(Math.abs(x.left - x.groupLeft) <= 0.5 && Math.abs(x.right - x.groupRight) <= 0.5, where + ': ' + x.text + ' the full width').toBe(true);
    }
    for (let i = 1; i < b.length; i++) expect(b[i].top, where + ': stacked').toBeGreaterThanOrEqual(b[i - 1].bottom);
    return b;
}

// Every device button sits on its box in the level drawing, within 1px:
// the room's own rect, or for the router and the switch the room their
// button covers (HEAD_HIT). Opens each floor in turn.
async function expectDevicesOnBoxes(page, m, where) {
    let measured = 0;
    const off = [];
    for (const L of LEVEL_IDS) {
        await show(page, m, L);
        const rows = await page.evaluate(([lvl, hit]) => {
            const svg = document.getElementById('nfi-lvl-svg');
            const ctm = svg.getScreenCTM();
            const toScreen = (b) => {
                const p1 = new DOMPoint(b[0], b[1]).matrixTransform(ctm);
                const p2 = new DOMPoint(b[0] + b[2], b[1] + b[3]).matrixTransform(ctm);
                return [p1.x, p1.y, p2.x, p2.y];
            };
            return Array.from(document.querySelectorAll('#nfi-devs-' + lvl + ' .nfi-dev')).map((b) => {
                const id = b.getAttribute('data-nfi-dev');
                const q = b.getBoundingClientRect();
                const room = document.querySelector('#nfi-lvl-g rect.nfi-room[data-nfi-of="' + id + '"]');
                let box;
                if (room) { const s = room.getBoundingClientRect(); box = [s.left, s.top, s.right, s.bottom]; } else box = toScreen(hit[id]);
                return { id, btn: [q.left, q.top, q.right, q.bottom], box };
            });
        }, [lower(L), HEAD_HIT]);
        for (const row of rows) {
            measured += 1;
            if (row.btn.some((n, i) => Math.abs(n - row.box[i]) > 1)) off.push(`${row.id}: button ${fmt(row.btn)} box ${fmt(row.box)}`);
        }
    }
    expect(measured, where).toBe(48);
    expect(off, where).toEqual([]);
}

// The five bands of All floors, each a button laid over its floor: from
// the top of the drawing to its foot, edge to edge with no gap between
// them, each as wide as the drawing, and each holding every box its floor
// has in the drawing, within half a pixel. A box is read from the drawing
// itself and its floor from the engine.
async function expectBandsOverFloors(page, m, where) {
    await show(page, m, 'ALL');
    const r = await page.evaluate(() => {
        const box = (el) => { const b = el.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; };
        return {
            svg: box(document.getElementById('nfi-all-svg')),
            bands: Array.from(document.querySelectorAll('.nfi-band')).map((b) => ({ of: b.getAttribute('data-nfi-view'), box: box(b) })),
            boxes: Array.from(document.querySelectorAll('#nfi-all-g rect.nfi-room[data-nfi-of], #nfi-all-g rect.nfi-head[data-nfi-of]'))
                .map((el) => ({ id: el.getAttribute('data-nfi-of'), box: box(el) })),
        };
    });
    expect(r.bands.map((b) => b.of), where + ': a band a floor, top down').toEqual(LEVEL_IDS);
    expect(r.svg[2] - r.svg[0], where + ': the drawing is drawn').toBeGreaterThan(100);
    const near = (a, b) => Math.abs(a - b) <= 0.5;
    const off = [];
    r.bands.forEach((b, i) => {
        if (!near(b.box[0], r.svg[0]) || !near(b.box[2], r.svg[2])) off.push(`${b.of}: band ${fmt(b.box)} not as wide as the drawing ${fmt(r.svg)}`);
        const top = i === 0 ? r.svg[1] : r.bands[i - 1].box[3];
        if (!near(b.box[1], top)) off.push(`${b.of}: band starts at ${fmt([b.box[1]])}, not at ${fmt([top])}`);
    });
    const last = r.bands[r.bands.length - 1];
    if (!near(last.box[3], r.svg[3])) off.push(`${last.of}: the last band ends at ${fmt([last.box[3]])}, the drawing at ${fmt([r.svg[3]])}`);
    const bandOf = {};
    r.bands.forEach((b) => { bandOf[b.of] = b.box; });
    for (const d of r.boxes) {
        const b = bandOf[LEVEL_OF[d.id]];
        if (!(d.box[1] >= b[1] - 0.5 && d.box[3] <= b[3] + 0.5 && d.box[0] >= b[0] - 0.5 && d.box[2] <= b[2] + 0.5)) {
            off.push(`${d.id} (${LEVEL_OF[d.id]}): box ${fmt(d.box)} outside its band ${fmt(b)}`);
        }
    }
    expect(new Set(r.boxes.map((d) => d.id)).size, where + ': boxes read').toBe(48);
    expect(r.boxes, where + ': one box a device').toHaveLength(48);
    expect(off, where).toEqual([]);
}

// The controllers a drawn line meets, in the order it meets them: each
// controller's dot within half a unit of one of its segments, by the
// distance along the line to the nearest point.
function visitsOf(points, dots) {
    const P = points.trim().split(/\s+/).map((pt) => pt.split(',').map(Number));
    const hits = [];
    let run = 0;
    for (let i = 0; i < P.length - 1; i++) {
        const [ax, ay] = P[i];
        const [bx, by] = P[i + 1];
        const len = Math.hypot(bx - ax, by - ay);
        for (const id of Object.keys(dots)) {
            const [x, y] = dots[id];
            const t = len ? Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / (len * len))) : 0;
            if (Math.hypot(ax + t * (bx - ax) - x, ay + t * (by - ay) - y) <= 0.5) hits.push([run + t * len, id]);
        }
        run += len;
    }
    hits.sort((a, b) => a[0] - b[0]);
    const out = [];
    for (const [, id] of hits) if (out[out.length - 1] !== id) out.push(id);
    return out;
}

async function tabGrid(page) {
    return page.$$eval('.nfi-tab', (ts) => ts.map((t) => {
        const r = t.getBoundingClientRect();
        return { id: t.id, left: Math.round(r.left), top: Math.round(r.top), shown: r.width > 0 && r.height > 0 };
    }));
}
function expectThreeByTwo(tabs, where) {
    expect(tabs.map((t) => t.id), where).toEqual(['nfi-tab-all', 'nfi-tab-r', 'nfi-tab-f3', 'nfi-tab-f2', 'nfi-tab-f1', 'nfi-tab-b']);
    expect(tabs.every((t) => t.shown), where + ': all six tabs shown').toBe(true);
    expect(new Set(tabs.map((t) => t.left)).size, where + ': three columns').toBe(3);
    expect(new Set(tabs.map((t) => t.top)).size, where + ': two rows').toBe(2);
    expect([tabs[0].top, tabs[1].top, tabs[2].top].every((y) => y === tabs[0].top), where + ': the first row').toBe(true);
    expect([tabs[3].top, tabs[4].top, tabs[5].top].every((y) => y === tabs[3].top && y > tabs[0].top), where + ': the second row').toBe(true);
}

// Several boxes read in ONE evaluate, so a reflow or the site's smooth
// scrolling (html { scroll-behavior: smooth }) cannot land between them.
const rectsOf = (page, sels) => page.evaluate((list) => list.map((sel) => {
    const r = document.querySelector(sel).getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
}), sels);

// ── Geometry of the two drawings, for test 19 ──────────────────────────
// Installed on every page of that test's context. All boxes are getBBox()
// in the drawing's own user units.
function installGeo() {
    const bb = (el) => { const b = el.getBBox(); return [b.x, b.y, b.width, b.height]; };
    const marksOf = (root) => {
        const out = [];
        [['sel', '.nfi-sel'], ['sus', '.nfi-sus'], ['found', '.nfi-found'], ['stop', '.nfi-stop'], ['x', '.nfi-x']]
            .forEach(([kind, sel]) => root.querySelectorAll(sel).forEach((el) => out.push({
                kind, of: el.getAttribute('data-nfi-of'), box: bb(el), sw: parseFloat(getComputedStyle(el).strokeWidth) || 0,
            })));
        return out;
    };
    window.__nfiGeo = (rootId, withWords) => {
        const root = document.getElementById(rootId);
        const svg = root.ownerSVGElement;
        const out = { shown: svg.getBoundingClientRect().width > 0, marks: marksOf(root) };
        if (withWords) {
            out.words = Array.from(root.querySelectorAll('text')).map((t) => ({
                of: t.getAttribute('data-nfi-of'), cls: t.getAttribute('class') || '', text: t.textContent, box: bb(t),
            }));
            out.rooms = {};
            root.querySelectorAll('rect.nfi-room').forEach((r) => { out.rooms[r.getAttribute('data-nfi-of')] = bb(r); });
            out.pats = Array.from(root.querySelectorAll('.nfi-pat-off, .nfi-pat-flk')).map((r) => ({
                of: r.getAttribute('data-nfi-of'), box: bb(r),
            }));
        }
        return out;
    };
}
const EPS = 1e-6;
const overlaps = (a, b) => a[0] < b[0] + b[2] - EPS && b[0] < a[0] + a[2] - EPS &&
    a[1] < b[1] + b[3] - EPS && b[1] < a[1] + a[3] - EPS;
const grow = (b, d) => [b[0] - d, b[1] - d, b[2] + 2 * d, b[3] + 2 * d];
const inside = (a, b) => a[0] >= b[0] - EPS && a[1] >= b[1] - EPS &&
    a[0] + a[2] <= b[0] + b[2] + EPS && a[1] + a[3] <= b[1] + b[3] + EPS;
const depth = (a, b) => Math.min(Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]),
    Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]));
const fmt = (b) => '[' + b.map((n) => Math.round(n * 100) / 100).join(', ') + ']';
// The words a mark may not touch: every id and tag, the router and switch
// labels, and the headings.
const isMarkWord = (w) => (w.of && /\bnfi-t-(id|tag)\b/.test(w.cls)) ||
    /^(router|switch|Router|Switch)$/.test(w.text) || /\bnfi-t-(hd|hd2|band)\b/.test(w.cls);
// How far a word's box goes into a mark, 0 when it is clear. A mark that
// encloses the words (selection, suspect, found box) is measured by its
// stroke band, as four edge strips of the stroke's width; the stopped
// square and the cross by the mark's whole box, its getBBox.
const ENCLOSING = new Set(['sel', 'sus', 'found']);
function markContact(mk, w) {
    if (ENCLOSING.has(mk.kind)) {
        const o = grow(mk.box, mk.sw / 2);
        const s = mk.sw;
        const strips = [[o[0], o[1], o[2], s], [o[0], o[1] + o[3] - s, o[2], s],
            [o[0], o[1], s, o[3]], [o[0] + o[2] - s, o[1], s, o[3]]];
        let d = 0;
        for (const st of strips) if (overlaps(w.box, st)) d = Math.max(d, depth(w.box, st));
        return d;
    }
    return overlaps(w.box, mk.box) ? depth(w.box, mk.box) : 0;
}
// The contacts this test names, each accepted after review. The first
// was found when the page was reviewed; the other three were measured by
// this test (at 360; none of them at 1440 but E2), and each is a heading
// or a head's label against the stroke band of a mark that encloses
// words, by line box. E2 cannot be cleared by moving a mark's
// inset or shrinking the unit ids (the heading's line box reaches into
// the rooms themselves), and E3 and E4 would each need a mark inset
// moved. Each entry bounds a quantity that grows as the word moves
// further into the mark, at the largest value measured. For E1, E3 and
// E4 that is the contact's depth: E1's mark is measured by its whole
// box, and E3's and E4's bound (0.5) sits below the stroke width (3)
// that caps a depth into a stroke band. E2 cannot use the depth. Its
// contacts already reach the full width of the stroke band they meet
// (2.5, 1.5 or 3, by mark), the most a depth can be, so a bound on the
// depth would pass a heading moved further down into the rooms. E2
// bounds its `reach` instead: how far the heading's line box reaches
// below the top edge of the mark's own box, for a mark directly under
// that heading (their x ranges overlap). Each entry must still occur,
// so it cannot decay into a silent permanent exemption.
const xOverlaps = (a, b) => a[0] < b[0] + b[2] - EPS && b[0] < a[0] + a[2] - EPS;
const NAMED_CONTACTS = [
    { id: 'E1', bound: 1.0,
      why: 'on All floors, the cross of a horizontal break in a north row meets the next room\'s tag box by about one unit',
      test: (c) => c.view === 'ALL' && c.mk.kind === 'x' && /\bnfi-t-tag\b/.test(c.w.cls) && c.w.of === c.down && ROW_OF[c.down] === 'N' },
    { id: 'E2', bound: 2.25,
      why: 'All floors: a floor\'s heading line box reaches below the top edge of the rooms under it (the band heading\'s 15px chevron takes it 2 units into them, and 2.25 below the top of a selection or suspect box, drawn a quarter unit outside the room), so a mark drawn on such a room\'s edge meets it',
      test: (c) => c.view === 'ALL' && ENCLOSING.has(c.mk.kind) && /\bnfi-t-(band|hd2)\b/.test(c.w.cls) &&
          xOverlaps(c.w.box, c.mk.box) && c.w.box[1] + c.w.box[3] <= c.mk.box[1] + c.mk.box[3] / 2,
      reach: (c) => c.w.box[1] + c.w.box[3] - c.mk.box[1] },
    { id: 'E3', bound: 0.5,
      why: 'level view: the found box is drawn on the box edge, width 3, so its outer edge (y 14.5) is half a unit inside the line box of the heading above (ends at y 15)',
      test: (c) => c.view !== 'ALL' && c.mk.kind === 'found' && /\bnfi-t-hd\b/.test(c.w.cls) },
    { id: 'E4', bound: 0.5,
      why: 'All floors: the router\'s found box (width 3 on its own edge) and the Router label inside it: the label\'s line box ends at y 378, the band\'s inner edge is at 377.5',
      test: (c) => c.view === 'ALL' && c.mk.kind === 'found' && c.mk.of === 'ROUTER' && c.w.text === 'Router' },
];

// ── The contrast helper ────────────────────────────────────────────────
// The helper the specs of two listed tools use (trend-capacity-planner
// and bacnet-addressing-planner, where it is named sweep), extended to
// the drawings.
async function contrastSweep(page) {
    return page.evaluate(async () => {
        await Promise.all(document.getAnimations()
            .filter((a) => a.effect && a.effect.getComputedTiming().endTime !== Infinity)
            .map((a) => a.finished.catch(() => null)));
        const parse = (s) => {
            const mm = /rgba?\(([^)]+)\)/.exec(s || '');
            if (!mm) return null;
            const p = mm[1].split(/[,\s/]+/).filter(Boolean).map(Number);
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
            const f = (x) => {
                const s = x / 255;
                return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
            };
            return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
        };
        const ratio = (a, b) => {
            const la = lum(a);
            const lb = lum(b);
            return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
        };
        const hex = (c) => '#' + [c.r, c.g, c.b].map((x) => Math.round(x).toString(16).padStart(2, '0')).join('');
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
        const measure = (el, pseudo) => {
            let opacity = 1;
            for (let n = el; n; n = n.parentElement) opacity *= parseFloat(getComputedStyle(n).opacity);
            const backdrop = backdropOf(el);
            const cs = getComputedStyle(el, pseudo);
            const raw = parse(cs.color);
            const ink = over(Object.assign({}, raw, { a: raw.a * opacity }), backdrop);
            const field = el.tagName === 'INPUT' || el.tagName === 'TEXTAREA';
            const label = pseudo ? cs.content : (field ? el.value : el.textContent.trim()).slice(0, 28);
            // An element with a class is known by its first class; one
            // without, by the nearest id and its tag ("nfi-offl li").
            const holder = el.closest('[id]');
            return {
                what: (el.id || el.getAttribute('class') || el.tagName) + (pseudo || '') + ' "' + label + '"',
                cls: (el.getAttribute('class') || '').split(/\s+/)[0] ||
                    ((holder ? holder.id : 'main') + ' ' + el.tagName.toLowerCase()),
                ratio: Math.round(ratio(ink, backdrop) * 100) / 100,
                ink: hex(ink),
                backdrop: hex(backdrop),
                px: parseFloat(cs.fontSize),
            };
        };
        const shown = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
        const rows = [];
        for (const el of document.querySelector('main').querySelectorAll('*')) {
            if (el.closest('svg') || el.closest('.sr-only') || !shown(el)) continue;
            if (Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim() !== '')) rows.push(measure(el, null));
            for (const p of ['::before', '::after']) {
                const c = getComputedStyle(el, p).content;
                if (c && c !== 'none' && c !== 'normal' && /[A-Za-z0-9]/.test(c)) rows.push(measure(el, p));
            }
            if ((el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && el.value) rows.push(measure(el, null));
            if ((el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && el.placeholder && !el.value) rows.push(measure(el, '::placeholder'));
        }
        // The drawings: each id and tag against its own box's fill, with the
        // wash composited over it where the box is washed.
        const draw = [];
        for (const gid of ['nfi-all-g', 'nfi-lvl-g']) {
            const g = document.getElementById(gid);
            if (!shown(g.ownerSVGElement)) continue;
            const svgBack = backdropOf(g.ownerSVGElement);
            for (const t of g.querySelectorAll('text[data-nfi-of]')) {
                const of = t.getAttribute('data-nfi-of');
                const box = g.querySelector('rect.nfi-room[data-nfi-of="' + of + '"]');
                const wash = g.querySelector('rect.nfi-wash[data-nfi-of="' + of + '"]');
                const bcs = getComputedStyle(box);
                let bg = parse(bcs.fill);
                bg.a *= parseFloat(bcs.fillOpacity);
                bg = over(bg, svgBack);
                if (wash) {
                    const wcs = getComputedStyle(wash);
                    const w = parse(wcs.fill);
                    w.a *= parseFloat(wcs.fillOpacity);
                    bg = over(w, bg);
                }
                const tcs = getComputedStyle(t);
                const ink0 = parse(tcs.fill);
                let o = 1;
                for (let n = t; n; n = n.parentElement) o *= parseFloat(getComputedStyle(n).opacity);
                ink0.a *= parseFloat(tcs.fillOpacity) * o;
                const ink = over(ink0, bg);
                draw.push({
                    what: gid + ' ' + of + ' "' + t.textContent + '"' + (wash ? ' (washed)' : ''),
                    washed: !!wash,
                    ratio: Math.round(ratio(ink, bg) * 100) / 100,
                    ink: hex(ink),
                    backdrop: hex(bg),
                });
            }
        }
        // The drawings' other words (headings, labels, the router and the
        // switch, END), each run of its own ink measured on its own: a
        // word's own glyphs with its fill, and each tspan in it with its
        // own. Against what lies under it: the filled rects drawn before
        // it whose box holds the point, composited in drawing order over
        // the drawing's background. Read at the middle and near each end,
        // and the lowest of the three is kept, with the classes of the
        // rects under that point.
        const words = [];
        for (const gid of ['nfi-all-g', 'nfi-lvl-g']) {
            const g = document.getElementById(gid);
            if (!shown(g.ownerSVGElement)) continue;
            const svgBack = backdropOf(g.ownerSVGElement);
            const fills = Array.from(g.querySelectorAll('rect')).map((r) => {
                const cs = getComputedStyle(r);
                const c = parse(cs.fill);
                if (!c || cs.display === 'none' || cs.visibility === 'hidden') return null;
                let o = 1;
                for (let n = r; n; n = n.parentElement) o *= parseFloat(getComputedStyle(n).opacity);
                c.a *= parseFloat(cs.fillOpacity) * o;
                if (!(c.a > 0)) return null;
                const b = r.getBBox();
                return { el: r, c, cls: (r.getAttribute('class') || '').split(/\s+/)[0], b: [b.x, b.y, b.x + b.width, b.y + b.height] };
            }).filter(Boolean);
            const runs = [];
            for (const t of g.querySelectorAll('text:not([data-nfi-of])')) {
                const tb = t.getBBox();
                const kids = Array.from(t.querySelectorAll('tspan'));
                const own = kids.length ? kids[0].getBBox().x - tb.x : tb.width;
                runs.push({ el: t, of: t, x: tb.x, w: own, y: tb.y + tb.height / 2 });
                for (const k of kids) {
                    const kb = k.getBBox();
                    runs.push({ el: k, of: t, x: kb.x, w: kb.width, y: kb.y + kb.height / 2 });
                }
            }
            for (const u of runs) {
                const cs = getComputedStyle(u.el);
                let worst = null;
                for (const x of [u.x + Math.min(1, u.w / 2), u.x + u.w / 2, u.x + u.w - Math.min(1, u.w / 2)]) {
                    let bg = svgBack;
                    const under = [];
                    for (const f of fills) {
                        if (!(f.el.compareDocumentPosition(u.el) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
                        if (x >= f.b[0] && x <= f.b[2] && u.y >= f.b[1] && u.y <= f.b[3]) { bg = over(f.c, bg); under.push(f.cls); }
                    }
                    const ink0 = parse(cs.fill);
                    let o = 1;
                    for (let n = u.el; n; n = n.parentElement) o *= parseFloat(getComputedStyle(n).opacity);
                    ink0.a *= parseFloat(cs.fillOpacity) * o;
                    const ink = over(ink0, bg);
                    const r = Math.round(ratio(ink, bg) * 100) / 100;
                    if (!worst || r < worst.ratio) worst = { ratio: r, ink: hex(ink), backdrop: hex(bg), under };
                }
                const text = u.el === u.of ? Array.from(u.el.childNodes).filter((n) => n.nodeType === 3).map((n) => n.textContent).join('') : u.el.textContent;
                words.push(Object.assign({
                    what: gid + ' "' + text + '"' + (u.el === u.of ? '' : ' in "' + u.of.textContent + '"'),
                    text,
                    cls: (u.el.getAttribute('class') || '').split(/\s+/)[0],
                }, worst));
            }
        }
        return {
            theme: document.documentElement.getAttribute('data-theme'),
            sanity: ratio({ r: 255, g: 255, b: 255, a: 1 }, { r: 0, g: 0, b: 0, a: 1 }),
            rows,
            draw,
            words,
        };
    });
}

// The states both contrast tests (25 and the phone's) measure, in this
// order: Level 1's opening, a miss and a find, Floor 3 after the find,
// Level 3 after a wrong name, a split open on the talker call of a
// Level 3 deal, and that shift done. take(state) is called in each.
async function walkContrastStates(page, m, take) {
    await take('opening');
    await stopAt(page, m, '308');
    await take('after a miss');
    await stopAt(page, m, '111');
    await take('after a find');
    // Floor 3, where the drawing the find turned on ends, with its END.
    await show(page, m, 'F3');
    await take('after a find, Floor 3');
    await pressLevel(page, m, 3);
    await pressName(page, m, 'break');
    await take('after a wrong name');
    await pressNew(page, m, 291);
    await pressName(page, m, 'talker');
    // Split past 201, which leaves the troublemaker (212) in the
    // connected part: the flaky list and the offline list both show.
    await stopAt(page, m, '201');
    const vs = NI.view(m.shift);
    expect(vs.split).not.toBeNull();
    expect(vs.lists.offline.items.length > 0 && vs.lists.flaky.items.length > 0).toBe(true);
    await take('a split open');
    await play(page, m);
    expect(NI.view(m.shift).shift.done).toBe(true);
    await take('shift done');
}

// Every reading contrastSweep returns, held to 4.5:1 and counted. A
// drawing word under 4.5:1 that notHeld(row) names is kept apart in
// notHeld, by its text, for the test to check.
function contrastTally(theme, notHeld) {
    const t = { failures: [], notHeld: new Set(), seenClasses: new Set(), wordClasses: new Set(), rows: 0, drawn: 0, washed: 0, words: 0 };
    t.add = (s, state) => {
        for (const row of s.rows) {
            t.rows += 1;
            t.seenClasses.add(row.cls);
            if (!(row.ratio >= 4.5)) t.failures.push(`${theme} ${state}: ${row.what} ${row.ratio}:1 (${row.ink} on ${row.backdrop}, ${row.px}px)`);
        }
        for (const row of s.draw) {
            t.drawn += 1;
            if (row.washed) t.washed += 1;
            if (!(row.ratio >= 4.5)) t.failures.push(`${theme} ${state}: ${row.what} ${row.ratio}:1 (${row.ink} on ${row.backdrop})`);
        }
        for (const row of s.words) {
            t.words += 1;
            t.wordClasses.add(row.cls);
            if (row.ratio >= 4.5) continue;
            if (notHeld && notHeld(row)) { t.notHeld.add(row.text); continue; }
            t.failures.push(`${theme} ${state}: ${row.what} ${row.ratio}:1 (${row.ink} on ${row.backdrop})`);
        }
    };
    return t;
}
// The text the contrast tests must have measured, by class.
const CONTRAST_CLASSES = ['nfi-level-btn', 'nfi-level-text', 'nfi-eyebrow', 'nfi-job-text', 'nfi-name', 'nfi-tab',
    'nfi-readout b', 'nfi-st-offline', 'nfi-act', 'nfi-next', 'nfi-result', 'nfi-moves', 'nfi-chip-off-text span',
    'nfi-offl li', 'nfi-offl span', 'nfi-flak li', 'nfi-flak span', 'nfi-rules li', 'nfi-notes li',
    'nfi-score-list li', 'nfi-lg-states span', 'nfi-lg-split span', 'nfi-onl', 'nfi-shift', 'nfi-shift-btn', 'ref-note',
    'page-intro', 'nfi-hint', 'nfi-mid'];
// The drawings' other words they must have measured, by class: band and
// floor headings (with a band's chevron and its wing), labels, the router
// and the switch, and END.
const DRAWING_WORD_CLASSES = ['nfi-t-band', 'nfi-t-chev', 'nfi-t-wing', 'nfi-t-hd', 'nfi-t-hd2', 'nfi-t-lbl', 'nfi-t-head', 'nfi-t-end'];

// ── Level 4: the depots ────────────────────────────────────────────────
// The level whose row carries `plan: 'depot'`, mirrored on NT. The page's
// own words for this level are written out here: the plan's words, the
// place it gives each box, the headings, the key, and the scope note.
// The engine's words are read from the engine, but for the few pinned in
// the tests below where a test is about what a reader sees.
const DEPOT_ROW = NT.LEVELS.find((row) => row.plan === 'depot');
const DEPOT = DEPOT_ROW.id;
const PLAN = plain(NT.PLAN);
const BOX_IDS = PLAN.boxes.map((b) => b.id);
const boxSel = (id) => '#nfi-box-' + lower(id);
const SIDE_WORD = { N: 'north', E: 'east', S: 'south', W: 'west' };
const placeOf = (id) => {
    const b = PLAN.boxes.find((x) => x.id === id);
    if (b.kind === 'room') return SIDE_WORD[b.side] + ' side';
    return PLAN.heaterHall[id] ? SIDE_WORD[PLAN.heaterHall[id]] + ' hall' : 'mezzanine';
};
const boxName = (d) => d.label + ', ' + placeOf(d.id) + ', ' + d.address + ', ' + d.status + (d.stopped ? ', stopped here' : '');
const PLAN_WORDS = ['North side', 'South side', 'West side', 'East side', 'north hall', 'south hall', 'west hall', 'east hall',
    'west end', 'Mezzanine', 'east end', 'Vehicle bay', 'Panel', 'Lobby'];
const LEGEND_IP = 'Triangle: a room with an IP controller.';
const SKETCH_HEAD = ' · how the trunk ran: the sketch you leave on site';
// The key's rows; its last row says what the cross marks on this call.
const SKETCH_KEY = ['Wire order from the panel', 'Colours only tell one stretch from the next', "Splice, or the trunk's end, that shows",
    "Splice, or the trunk's end, well hidden"];
const KEY_TONES = 'Colours only tell one stretch from the next';
const KEY_CABLE = 'The break, somewhere in the dashed cable';
const KEY_SPLICE = 'The break: a splice come apart';
const PLAN_FOLD = 'The plan in words';
const SCOPE_DEPOT = 'The depots are made up and simpler than real ones. One thing is wrong on each call, and it is always a ' +
    'break in the trunk. A real call can have more than one fault, and faults of kinds this page does not model. Here ' +
    'a break only cuts controllers off. On a real trunk a break also leaves the still-connected section without the ' +
    'terminator that sat at the far end. It is practice at tracing a trunk with no drawing, not a procedure.';
// What the live region says as a depot call opens: the call, then each
// person on site, in the words the page shows for them.
const openingSaid = (v) => v.jobText + v.says.map((q) => ' ' + q.who + ': ' + q.text).join('');
// The counter under the plan, in the page's own words: the stops of the
// call and of the shift, and, once the boss has been called on the shift,
// his calls and what both come to. The engine's view keeps no count of
// the calls to the boss made on calls already closed, so the mirror
// keeps one here (BOSS_PAST, filled by callBoss).
const BOSS_PAST = new WeakMap();
const bossPast = (shift) => { if (!BOSS_PAST.has(shift)) BOSS_PAST.set(shift, []); return BOSS_PAST.get(shift); };
const countWord = (n, one, many) => n + ' ' + (n === 1 ? one : many);
const stopsLine = (v, shift) => {
    const past = shift ? bossPast(shift) : [];
    const stops = v.notes.reduce((n, c) => n + c.log.length + 1, 0) + v.moves.stops;
    const boss = v.notes.reduce((n, c, i) => n + (past[i] || 0), 0) + v.moves.boss;
    if (!boss) return 'Stops on this call: ' + v.moves.stops + '. This shift: ' + stops + '.';
    return 'Stops on this call: ' + v.moves.stops + '.' + (v.moves.boss ? ' Calls to the boss: ' + v.moves.boss + '. In all: ' + v.moves.total + '.' : '') +
        ' This shift: ' + countWord(stops, 'stop', 'stops') + ', ' + countWord(boss, 'call to the boss', 'calls to the boss') + ', ' +
        (stops + v.boss.price * boss) + ' in all.';
};
// The page's own words for the boss's button, the waiting line, the word
// on a new paragraph of the rules, the key to the open plan's marks and
// the same marks in words.
const BOSS_BUTTON = 'Call the boss';
// The words beside his button, from the view's phase, which boss the call
// has, his price, what he has said on this call and whether he has anyone
// left to name: none on a closed call; a boss who draws costs the price and
// nothing when he has nothing new; a boss who names costs it until he has
// been called on the call, nothing to hear him again after, and nothing
// where he has nobody left to name (BOSS_NOWHERE_LABEL, test 70).
// NO_CHARGE: the page's own words after a free answer on an open call.
const BOSS_NOWHERE_LABEL = 'No charge';
const bossLabel = (v) => {
    if (v.phase !== 'work') return '';
    const cost = 'Costs ' + countWord(v.boss.price, 'stop', 'stops');
    if (v.boss.knows) return cost + ', nothing if he has nothing new';
    if (v.boss.calls.length) return 'Already called: no charge to hear it again';
    return v.boss.nowhere ? BOSS_NOWHERE_LABEL : cost;
};
const NO_CHARGE = 'No charge.';
const WAIT_LINE = 'Working out what a careful trace takes here.';
const RULE_NEW = 'New';
const MARKS_KEY = {
    live: 'Stop: the trunk read live', dead: 'Stop: the trunk read dead', nothing: 'Stop: nothing to see', end: 'Second ring: the trunk ends here',
    line: 'Solid: read from your own stop', boss: 'Dash and dot: drawn by the boss', hop: 'Arrowhead: away from the panel',
    named: 'Bubble: named by the boss', fits: "Dotted frame: where the last stop's line could lead",
};
const MARKS_HEAD = 'Marked on the plan on this call.';
const MARKS_NONE = 'Nothing yet.';
// The boxes framed on the open plan: the ones the LATEST stop's line fits,
// where it fits several, and no other stop's. A call to the boss is not a
// stop, so it leaves them; a stop whose line gives a hop or fits nothing
// leaves none.
const framedBy = (m) => {
    const last = m.stops[m.stops.length - 1];
    return last && last.fits.length > 1 ? last : null;
};
// The marks in words, as the page writes them: the engine's words for a
// place and for each box between the page's own labels; the boxes framed
// on the latest stop's row alone, as the plan frames them. Each hop's two
// ends, and each name the boss gives, are taken to be boxes: on an open
// call the engine gives no other (codebase-issues #362), and expectMarks
// fails on one that is not before it compares these words.
const marksInWords = (m, v) => {
    const label = Object.fromEntries(v.devices.map((d) => [d.id, d.label]));
    const name = (id) => label[id];
    const read = { live: 'trunk live', dead: 'trunk dead', nothing: 'nothing to see' };
    const by = { line: 'Read from your own stop', boss: 'Drawn by the boss' };
    const framed = framedBy(m);
    const rows = m.stops.map((st) => 'Stop at ' + name(st.id) + ': ' + read[st.state] + '.' + (st.end ? ' The trunk ends here.' : '') +
        (st.place ? (st.dir === 'out' ? ' The wire goes on ' : ' The wire comes in ') + st.place + '.' : '') +
        (st === framed ? ' That fits ' + st.fits.map(name).join(', ') + '.' : ''));
    m.hops.forEach((h) => rows.push(by[h.by] + ': ' + name(h.from) + ' to ' + name(h.to) + ', away from the panel.'));
    m.named.forEach((id) => rows.push('Named by the boss: ' + name(id) + '.'));
    return rows.length ? rows : [MARKS_NONE];
};
// Spec-only: the wire as dealt, and a box whose stop closes the call (the
// last live box before the break). The page may use neither (test 12).
const dealtWire = (shift) => plain(NT.truth(shift)).W.map((i) => BOX_IDS[i]);
const findStop = (shift) => BOX_IDS[NT.truth(shift).lNode];
// The break in words for the two places it lies between, worked out here
// from the engine's reveal (view().reveal, the same thing the page is
// given), so it checks the page's wording and not the reveal itself.
// breakPhrase is in the engine's order, live end first, as the engine's
// own find line says it. pagePhrase is the page's: where only one end is
// a splice, the plain box comes first.
const breakPhrase = (rv) => {
    const spliced = new Set(rv.splices.map((sp) => sp.id));
    const end = (id) => (spliced.has(id) ? 'the splice above ' + id : id);
    return rv.break.at ? 'at the splice above ' + rv.break.at : 'between ' + end(rv.break.up) + ' and ' + end(rv.break.down);
};
const pagePhrase = (rv) => {
    const spliced = new Set(rv.splices.map((sp) => sp.id));
    if (rv.break.at) return 'at the splice above ' + rv.break.at;
    const up = spliced.has(rv.break.up);
    const down = spliced.has(rv.break.down);
    if (up && down) return 'between the splice above ' + rv.break.up + ' and the splice above ' + rv.break.down;
    if (up) return 'between ' + rv.break.down + ' and the splice above ' + rv.break.up;
    if (down) return 'between ' + rv.break.up + ' and the splice above ' + rv.break.down;
    return 'between ' + rv.break.up + ' and ' + rv.break.down;
};

async function openDepot(page, opts) {
    const o = await open(page, opts);
    await page.locator('#nfi-level-' + DEPOT).click();
    await expect(page.locator('#nfi-level-' + DEPOT)).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#nfi-view-depot')).toBeVisible();
    const shift = NT.newShift(DEPOT, NT.OPENING[DEPOT]);
    await expect(page.locator('#nfi-job-text')).toHaveText(NT.view(shift).jobText);
    return { errors: o.errors, shift };
}
// A stop at a box, on the page and on the mirror. The result line is the
// engine's whole line, every time.
async function stopBox(page, shift, id) {
    await page.locator(boxSel(id)).click();
    await page.locator('#nfi-act').click();
    const r = plain(NT.act(shift, id));
    await expect(page.locator('#nfi-result')).toHaveText(r.text);
    expect(await page.locator('#nfi-result').evaluate((el) => el.textContent)).toBe(r.text);
    return r;
}
// A call to the boss, on the page and on the mirror: his words in the
// result line, whole, and after a free answer on an open call the page's
// NO_CHARGE in an element of its own; after a counted one, his words alone.
async function callBoss(page, shift) {
    await page.locator('#nfi-boss').click();
    const r = plain(NT.boss(shift));
    const v = NT.view(shift);
    bossPast(shift)[v.call - 1] = v.moves.boss;
    const free = !r.counted && !r.solved;
    await expect(page.locator('#nfi-result')).toHaveText(free ? r.text + ' ' + NO_CHARGE : r.text);
    expect(await page.locator('#nfi-result').evaluate((el) => [el.textContent, Array.from(el.children).map((c) => [c.tagName, c.className, c.textContent])]))
        .toEqual([free ? r.text + ' ' + NO_CHARGE : r.text, free ? [['SPAN', 'nfi-free', NO_CHARGE]] : []]);
    return r;
}
// The open plan's marks, read back from the page.
async function readMarks(page) {
    return page.evaluate(() => {
        const g = document.getElementById('nfi-depot-g');
        const all = (sel) => Array.from(g.querySelectorAll(sel));
        const at = (el) => [Number(el.getAttribute('cx')), Number(el.getAttribute('cy'))];
        const under = document.getElementById('nfi-marks-under');
        const over = document.getElementById('nfi-marks-over');
        const box = document.getElementById('nfi-plan-marks-box');
        const nums = (d) => (d.match(/-?\d+(\.\d+)?/g) || []).map(Number);
        return {
            groups: [!!under, !!over],
            inUnder: under ? under.children.length : 0,
            inOver: over ? over.children.length : 0,
            stops: all('#nfi-marks-over g.nfi-mk').map((el) => ({ id: el.getAttribute('data-nfi-mk'), state: el.getAttribute('data-nfi-state'),
                end: el.getAttribute('data-nfi-end') === 'true', cls: el.getAttribute('class'), at: at(el.querySelector('.nfi-mk-face')),
                shape: Array.from(el.children).map((c) => c.tagName + '.' + c.getAttribute('class')).join(' ') })),
            hops: all('#nfi-marks-under path.nfi-hop').map((el) => {
                const len = el.getTotalLength();
                const pt = (l) => { const q = el.getPointAtLength(l); return [q.x, q.y]; };
                const edge = el.previousElementSibling;
                const head = el.nextElementSibling && el.nextElementSibling.classList.contains('nfi-arr-edge') ? el.nextElementSibling.nextElementSibling : null;
                let along = null;
                if (head) {
                    // the arrowhead's back, its middle and its tip, each as how far along the hop's line it lies
                    const n = nums(head.getAttribute('d'));
                    const back = [(n[0] + n[4]) / 2, (n[1] + n[5]) / 2];
                    const tip = [n[2], n[3]];
                    const mid = [(back[0] + tip[0]) / 2, (back[1] + tip[1]) / 2];
                    const where = (q) => {
                        let best = 0;
                        let bd = Infinity;
                        for (let l = 0; l <= len; l += 0.25) { const c = pt(l); const d = Math.hypot(c[0] - q[0], c[1] - q[1]); if (d < bd) { bd = d; best = l; } }
                        return [best, bd];
                    };
                    along = [where(back), where(tip), where(mid)];
                }
                return { from: el.getAttribute('data-nfi-from'), to: el.getAttribute('data-nfi-to'), by: el.getAttribute('data-nfi-by'), cls: el.getAttribute('class'),
                    edge: edge.getAttribute('class'), sameLine: edge.getAttribute('d') === el.getAttribute('d'), len, start: pt(0), end: pt(len),
                    arrow: head ? head.getAttribute('class') : null, arrowEdge: head ? head.previousElementSibling.getAttribute('d') === head.getAttribute('d') : null, along };
            }),
            named: all('#nfi-marks-over g.nfi-named').map((el) => el.getAttribute('data-nfi-named')),
            // each bubble: how far its middle lies from its own box, and from the nearest other box (in the drawing's units)
            badges: all('#nfi-marks-over g.nfi-named').map((el) => {
                const svg = g.ownerSVGElement;
                const unit = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
                const r = el.getBoundingClientRect();
                const c = [r.left + r.width / 2, r.top + r.height / 2];
                const far = (b) => { const q = b.getBoundingClientRect(); return Math.hypot(Math.max(q.left - c[0], 0, c[0] - q.right), Math.max(q.top - c[1], 0, c[1] - q.bottom)) / unit; };
                const id = el.getAttribute('data-nfi-named');
                const boxes = Array.from(document.querySelectorAll('#nfi-view-depot [data-nfi-box]'));
                return { id, own: far(boxes.filter((b) => b.getAttribute('data-nfi-box') === id)[0]),
                    other: Math.min(...boxes.filter((b) => b.getAttribute('data-nfi-box') !== id).map(far)) };
            }),
            fits: all('#nfi-marks-under rect.nfi-fit').map((el) => el.getAttribute('data-nfi-fit')),
            pins: all('#nfi-marks-over circle.nfi-pin').map((el) => ({ id: el.getAttribute('data-nfi-pin'), at: at(el), cls: el.getAttribute('class') })),
            key: Array.from(document.querySelectorAll('#nfi-marks-key li')).map((li) => [li.getAttribute('data-nfi-key'), li.textContent, li.querySelectorAll('svg[aria-hidden="true"]').length]),
            keyHidden: document.getElementById('nfi-marks-cap').hidden,
            words: box ? [box.hidden, box.querySelector('p').textContent, Array.from(box.querySelectorAll('ul > li')).map((li) => li.textContent)] : null,
        };
    });
}
// The page's marks against the engine's marks(view), which is all the
// page may draw of the wire while a call is open: the same stops in the
// same states, the same hops by the same hand, the same boxes named, the
// boxes the latest stop's line fits framed (framedBy) and no others, and
// nothing else in the two groups that hold them; the key one row for each
// kind of mark on the plan; and the same in words at the foot of the plan
// in words. On a closed call the plan carries none of them (the sketch has
// the plan).
async function expectMarks(page, v, where) {
    const m = plain(NT.marks(v));
    const got = await readMarks(page);
    if (v.reveal) {
        expect([got.groups, got.inUnder, got.inOver, got.keyHidden, got.key, got.words && got.words[0], got.words && got.words[2]], where + ': no marks on a closed call')
            .toEqual([[false, false], 0, 0, true, [], true, []]);
        return m;
    }
    expect(m.found, where + ': an open call has no find').toBeNull();
    expect(m.hops.flatMap((h) => [h.from, h.to]).concat(m.named).filter((id) => !BOX_IDS.includes(id)),
        where + ': every hop end and every name is a box').toEqual([]);
    expect(got.groups, where).toEqual([true, true]);
    expect(got.stops.map((st) => [st.id, st.state, st.end]), where + ': the stops, as marks(view) gives them')
        .toEqual(m.stops.map((st) => [st.id, st.state, !!st.end]));
    expect(got.stops.map((st) => st.cls), where).toEqual(m.stops.map((st) => 'nfi-mk nfi-mk-' + st.state));
    expect(got.hops.map((h) => [h.from, h.to, h.by]), where + ': the hops, as marks(view) gives them').toEqual(m.hops.map((h) => [h.from, h.to, h.by]));
    expect(got.named, where + ': the boxes the boss named').toEqual(m.named);
    // a bubble reads as its own box's: on that box, or within a hair of it, and nearer it than any other
    for (const b of got.badges) {
        expect(b.own, where + ': the bubble of ' + b.id + ' is on its own box').toBeLessThanOrEqual(3);
        expect(b.other, where + ': the bubble of ' + b.id + ' is nearer its own box than any other').toBeGreaterThan(b.own + 2);
    }
    const framed = framedBy(m);
    const fits = new Set(framed ? framed.fits : []);
    expect(got.fits.slice().sort(), where + ': the boxes the latest stop\'s line fits, where it fits several, and no others').toEqual([...fits].sort());
    // a hop's end at a box not stopped at lands on a dot
    const stopped = new Set(m.stops.map((st) => st.id));
    const pins = new Set(m.hops.flatMap((h) => [h.from, h.to]).filter((id) => !stopped.has(id)));
    expect(got.pins.map((q) => q.id).sort(), where + ': the dots').toEqual([...pins].sort());
    // and nothing else is drawn in the two groups
    expect(got.inOver, where + ': nothing else over the plan (each dot on its border)').toBe(got.stops.length + 2 * got.pins.length + got.named.length);
    expect(got.inUnder, where + ': nothing else under the words').toBe(got.fits.length + 2 * got.hops.length + 2 * got.hops.filter((h) => h.arrow).length);
    // each hop: a stroke on its own border, from its first box's place to
    // its second's, with an arrowhead in its own look that points along it
    const place = Object.fromEntries(got.stops.map((st) => [st.id, st.at]).concat(got.pins.map((q) => [q.id, q.at])));
    for (const h of got.hops) {
        const what = where + ': the hop ' + h.from + ' to ' + h.to;
        expect([h.cls, h.edge, h.sameLine], what).toEqual(['nfi-hop nfi-hop-' + h.by, 'nfi-hop-edge', true]);
        expect(Math.hypot(h.start[0] - place[h.from][0], h.start[1] - place[h.from][1]), what + ' starts at its first box').toBeLessThan(0.05);
        expect(Math.hypot(h.end[0] - place[h.to][0], h.end[1] - place[h.to][1]), what + ' ends at its second box').toBeLessThan(0.05);
        expect([h.arrow, h.arrowEdge], what + ' carries its arrowhead, on a border').toEqual(['nfi-arr nfi-arr-' + h.by, true]);
        // (its middle is a point of the line; its back and its tip lie on the
        // line's tangent there, so a little off a line that bends)
        expect(h.along[2][1], what + ': the arrowhead\'s middle is on the line').toBeLessThan(0.15);
        expect(Math.max(h.along[0][1], h.along[1][1]), what + ': the arrowhead lies along the line').toBeLessThan(2);
        expect(h.along[1][0], what + ': the arrowhead points from the first box to the second').toBeGreaterThan(h.along[0][0]);
    }
    // the key: a row for each kind of mark the plan holds, and no other
    const has = { live: m.stops.some((st) => st.state === 'live'), dead: m.stops.some((st) => st.state === 'dead'),
        nothing: m.stops.some((st) => st.state === 'nothing'), end: m.stops.some((st) => st.end),
        line: m.hops.some((h) => h.by === 'line'), boss: m.hops.some((h) => h.by === 'boss'), hop: m.hops.length > 0,
        named: m.named.length > 0, fits: fits.size > 0 };
    const rows = Object.keys(MARKS_KEY).filter((k) => has[k]);
    expect(got.key, where + ': the key to the marks').toEqual(rows.map((k) => [k, MARKS_KEY[k], 1]));
    expect(got.keyHidden, where).toBe(rows.length === 0);
    // and in words
    expect(got.words, where + ': the marks in words').toEqual([false, MARKS_HEAD, marksInWords(m, v)]);
    return m;
}
async function nextDepot(page, shift) {
    await page.locator('#nfi-next').click();
    const r = plain(NT.nextCall(shift));
    await expect(page.locator('#nfi-next')).not.toHaveAttribute('aria-busy', 'true');
    await expect(page.locator('#nfi-job-text')).toHaveText(NT.view(shift).jobText);
    return r;
}
// New shift with the seed the page will draw, as pressNew does for the
// building: the mirror's next shift from the same seed.
async function newDepotShift(page, shift, seed) {
    await page.evaluate((x) => { Math.random = () => x; }, (seed + 0.5) / 4294967296);
    await page.locator('#nfi-new').click();
    const next = NT.nextShift(DEPOT, seed, shift);
    await expect(page.locator('#nfi-new')).not.toHaveAttribute('aria-busy', 'true');
    await expect(page.locator('#nfi-job-text')).toHaveText(NT.view(next).jobText);
    await expect(page.locator('#nfi-moves')).toHaveText('Stops on this call: 0. This shift: 0.');
    return next;
}
// To call `call` of the shift dealt from `seed`, open: a new shift, and
// each call before it closed at its find.
async function depotCall(page, shift, seed, call) {
    const next = await newDepotShift(page, shift, seed);
    for (let c = 1; c < call; c++) {
        const r = await stopBox(page, next, findStop(next));
        expect(r.code, 'seed ' + seed + ', call ' + c).toBe('found');
        await nextDepot(page, next);
    }
    return next;
}
// The page against the engine's view of a depot call: the call, its card,
// what is said, the list, the log, the stops line, the boss's button,
// every box's spoken name, which box carries which mark, and the open
// plan's marks against the engine's marks(view).
async function expectDepotShows(page, shift, where) {
    const v = plain(NT.view(shift));
    const got = await page.evaluate(() => {
        const txt = (id) => document.getElementById(id).textContent;
        const of = (sel) => Array.from(document.querySelectorAll('#nfi-depot-g ' + sel)).map((e) => e.getAttribute('data-nfi-of')).sort();
        return {
            job: txt('nfi-job-text'),
            says: document.getElementById('nfi-says').hidden ? [] : Array.from(document.querySelectorAll('#nfi-says .nfi-says-one'))
                .map((d) => ({ who: d.querySelector('p.nfi-says-who').textContent, text: d.querySelector('blockquote.nfi-says-text').textContent })),
            head: txt('nfi-offl-hd'),
            offline: Array.from(document.querySelectorAll('#nfi-offl li')).map((li) => li.textContent),
            online: txt('nfi-onl'),
            log: Array.from(document.querySelectorAll('#nfi-log-list li')).map((li) => ({ text: li.textContent,
                boss: li.classList.contains('nfi-log-boss'), n: li.classList.contains('nfi-log-boss') ? null : li.value })),
            none: document.getElementById('nfi-log-none').hidden,
            card: [document.getElementById('nfi-call-card').hidden, txt('nfi-call-card')],
            intro: [document.getElementById('nfi-level-text').hidden, txt('nfi-level-text')],
            boss: [document.getElementById('nfi-boss-row').hidden, document.getElementById('nfi-boss').getAttribute('aria-disabled'), txt('nfi-boss'), txt('nfi-boss-price')],
            moves: txt('nfi-moves'),
            hd: txt('nfi-depot-hd'),
            names: Array.from(document.querySelectorAll('.nfi-box')).map((b) => b.getAttribute('aria-label')),
            hatch: of('.nfi-pat-off'),
            wash: of('.nfi-wash'),
            tri: of('.nfi-ip-mark'),
            stop: of('.nfi-stop'),
            ids: Array.from(document.querySelectorAll('#nfi-depot-g text.nfi-t-id, #nfi-depot-g text.nfi-t-eq')).map((t) => [t.getAttribute('data-nfi-of'), t.textContent]),
            tags: Array.from(document.querySelectorAll('#nfi-depot-g text.nfi-t-tag')).map((t) => [t.getAttribute('data-nfi-of'), t.textContent]),
            next: document.getElementById('nfi-next').getAttribute('aria-disabled'),
            chip: document.getElementById('nfi-chip-off').getAttribute('aria-pressed'),
        };
    });
    const offline = v.devices.filter((d) => d.status === 'offline').map((d) => d.id).sort();
    const on = got.chip === 'true';
    expect(got.job, where).toBe(v.jobText);
    expect(got.says, where).toEqual(v.says.map((q) => ({ who: q.who + ':', text: q.text })));
    expect(got.head, where).toBe(v.lists.offline.head);
    expect(got.offline, where).toEqual(v.lists.offline.items.map((it) => it.short + ' ' + it.address));
    expect(got.online, where).toBe(v.lists.online);
    expect(got.moves, where).toBe(stopsLine(v, shift));
    expect(got.hd, where).toBe('Depot ' + v.depot + (v.reveal ? SKETCH_HEAD : ''));
    expect(got.names, where).toEqual(v.devices.map(boxName));
    expect(got.hatch, where + ': hatched').toEqual(on ? offline : []);
    expect(got.wash, where + ': washed').toEqual(on ? offline : []);
    expect(got.tri, where + ': triangles').toEqual(v.devices.filter((d) => d.ip).map((d) => d.id).sort());
    expect(got.stop, where + ': stopped marks').toEqual(v.devices.filter((d) => d.stopped).map((d) => d.id).sort());
    expect(Object.fromEntries(got.ids), where).toEqual(Object.fromEntries(v.devices.map((d) => [d.id, d.short])));
    expect(Object.fromEntries(got.tags), where).toEqual(Object.fromEntries(v.devices.map((d) => [d.id, d.ip ? d.address.replace(/^IP\s+/, '') : d.address])));
    // The log: the engine's misses, whole, in order and numbered as stops;
    // each counted call to the boss where it was made, in his words, with
    // no number of its own; on a closed call the find's whole line last.
    const rows = [];
    const said = (k) => v.boss.calls.filter((b) => b.after === k).forEach((b) => rows.push({ text: b.text, boss: true, n: null }));
    v.log.forEach((row, k) => { said(k); rows.push({ text: row.text, boss: false, n: k + 1 }); });
    said(v.log.length);
    expect(got.log.slice(0, rows.length), where).toEqual(rows);
    expect(got.log.length, where).toBe(rows.length + (v.reveal ? 1 : 0));
    if (v.reveal) {
        const last = got.log[got.log.length - 1];
        expect([last.text.startsWith('Found it. '), last.boss, last.n], where + ': the find, last').toEqual([true, false, v.log.length + 1]);
    }
    expect(got.none, where).toBe(got.log.length > 0);
    expect(got.next, where).toBe(v.phase === 'closed' ? 'false' : 'true');
    // The card on every call, the level's own words on the first alone;
    // the boss's button usable while the call is open, his price beside it.
    expect(got.card, where + ': the card').toEqual([false, v.card]);
    expect(got.intro[0], where + ': the level\'s words stand on the first call only').toBe(v.call > 1);
    if (v.call === 1) expect(got.intro[1], where).toBe(v.intro);
    expect(got.boss, where + ': the boss\'s button').toEqual([false, v.phase === 'work' ? 'false' : 'true', BOSS_BUTTON, bossLabel(v)]);
    await expectMarks(page, v, where);
    return v;
}

// Everything in the card that could carry a box's name, in document
// order: each element's attribute values (but the ones that are geometry)
// and then its own text. From it, the longest run of boxes that is also a
// run of the wire as dealt.
async function wireRun(page, wire) {
    const stream = await page.evaluate((ids) => {
        const esc = (s) => s.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
        const rx = new RegExp('(?<![\\w.-])(' + ids.map(esc).join('|') + ')(?![\\w-]|\\.\\d)', 'g');
        const GEOMETRY = new Set(['x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'd', 'points', 'width', 'height', 'transform', 'viewBox', 'style']);
        const out = [];
        const take = (str) => { for (const m of String(str).matchAll(rx)) out.push(m[1]); };
        for (const el of document.getElementById('nfi-card').querySelectorAll('*')) {
            for (const a of el.attributes) if (!GEOMETRY.has(a.name)) take(a.value);
            for (const n of el.childNodes) if (n.nodeType === 3) take(n.textContent);
        }
        return out;
    }, BOX_IDS);
    return { stream, run: longestRun(stream, wire) };
}
// the boxes named in a string, in order (the same match as wireRun's)
function idsIn(str) {
    const esc = (x) => x.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
    const rx = new RegExp('(?<![\\w.-])(' + BOX_IDS.map(esc).join('|') + ')(?![\\w-]|\\.\\d)', 'g');
    return Array.from(String(str).matchAll(rx)).map((mm) => mm[1]);
}
function longestRun(stream, wire) {
    let best = 0;
    for (const dir of [wire, wire.slice().reverse()]) {
        for (let i = 0; i < stream.length; i++) {
            const at = dir.indexOf(stream[i]);
            let n = 0;
            while (at + n < dir.length && i + n < stream.length && stream[i + n] === dir[at + n]) n += 1;
            if (n > best) best = n;
        }
    }
    return best;
}

// A point inside one of the sketch's marks, as read back from the page: a
// circle's radius, or a diamond's reach along its diagonals.
const inSketchMark = (p, m) => (m.tag === 'circle' ? Math.hypot(p[0] - m.at[0], p[1] - m.at[1]) < m.reach
    : Math.abs(p[0] - m.at[0]) + Math.abs(p[1] - m.at[1]) < m.reach);

// how far p is from the piece of line a to b
const segDist = (p, a, b) => {
    const len2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
    const t = len2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / len2)) : 0;
    return Math.hypot(p[0] - (a[0] + t * (b[0] - a[0])), p[1] - (a[1] + t * (b[1] - a[1])));
};

// The sketch as drawn, read back from the page in the plan's units: the
// marks (each with its ink: its box grown by half its outline's stroke,
// and at a diamond's mitred points by √2 times that), each stroke as
// points a quarter unit apart along it with its paint and the element
// drawn just before it, the cross, the numbers, every word of the plan
// (its ink: its line box with a fifth of the line's height off each side,
// turned with the word), the heaters' and air handlers' boxes, the
// colours of the page's floor and of the break, and the key's rows.
async function readStrokes(page) {
    return page.evaluate(() => {
        const g = document.getElementById('nfi-depot-g');
        const box = (el) => { const b = el.getBBox(); return [b.x, b.y, b.width, b.height]; };
        const mid = (el) => { const b = el.getBBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
        const paint = (el) => { const cs = getComputedStyle(el); return { stroke: cs.stroke, sw: parseFloat(cs.strokeWidth), dashed: cs.strokeDasharray !== 'none' }; };
        // a token's colour, as the plan would paint it
        const token = (name) => {
            const probe = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
            probe.style.fill = 'var(' + name + ')';
            g.appendChild(probe);
            const c = getComputedStyle(probe).fill;
            probe.remove();
            return c;
        };
        return {
            marks: Array.from(g.querySelectorAll('#nfi-sketch-marks [data-nfi-seq]')).map((el) => {
                const b = box(el);
                const out = parseFloat(getComputedStyle(el).strokeWidth) / 2 * (el.tagName.toLowerCase() === 'circle' ? 1 : Math.SQRT2);
                return { seq: Number(el.getAttribute('data-nfi-seq')), of: el.getAttribute('data-nfi-of'), tag: el.tagName.toLowerCase(),
                    at: mid(el), reach: el.getBBox().width / 2, box: b, ink: [b[0] - out, b[1] - out, b[2] + 2 * out, b[3] + 2 * out] };
            }),
            wires: Array.from(g.querySelectorAll('#nfi-sketch-wire > .nfi-wire')).map((p) => {
                const len = p.getTotalLength();
                const n = Math.max(1, Math.ceil(len / 0.25));
                const under = p.previousElementSibling;
                return Object.assign({ brk: p.classList.contains('nfi-wire-brk'), d: p.getAttribute('d'),
                    pts: Array.from({ length: n + 1 }, (x, k) => { const q = p.getPointAtLength(len * k / n); return [q.x, q.y]; }),
                    under: under ? Object.assign({ cls: under.getAttribute('class'), d: under.getAttribute('d') }, paint(under)) : null }, paint(p));
            }),
            layer: Array.from(g.querySelectorAll('#nfi-sketch-wire > *')).map((el) => el.getAttribute('class')),
            others: g.querySelectorAll('#nfi-sketch-wire > :not(.nfi-wire):not(.nfi-wire-edge)').length,
            // the marks, their numbers and the cross are all drawn after the whole wire
            marksAfter: !!(g.querySelector('#nfi-sketch-wire').compareDocumentPosition(g.querySelector('#nfi-sketch-marks')) & Node.DOCUMENT_POSITION_FOLLOWING) &&
                !g.querySelector('#nfi-sketch-wire .nfi-node, #nfi-sketch-wire .nfi-t-seq, #nfi-sketch-wire .nfi-x'),
            floor: token('--bg'),
            red: token('--red'),
            key: Array.from(document.querySelectorAll('#nfi-sketch-key > li')).map((li) => ({ text: li.querySelector(':scope > span').textContent,
                parts: Array.from(li.querySelectorAll(':scope > svg > *')).map((el) => Object.assign({ cls: el.getAttribute('class') }, paint(el))) })),
            cross: Array.from(g.querySelectorAll('#nfi-sketch-marks .nfi-x')).map((x) => ({ of: x.getAttribute('data-nfi-of'), at: mid(x),
                box: box(x), sw: parseFloat(getComputedStyle(x).strokeWidth) })),
            nums: Array.from(g.querySelectorAll('#nfi-sketch-marks .nfi-t-seq')).map((t) => ({ text: t.textContent, box: box(t) })),
            words: Array.from(g.querySelectorAll('text')).filter((t) => !t.closest('#nfi-sketch-marks')).map((t) => {
                const b = t.getBBox();
                const trim = 0.2 * b.height;
                const tf = t.transform.baseVal.consolidate();
                const mx = tf ? tf.matrix : { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
                const pts = [[b.x, b.y + trim], [b.x + b.width, b.y + trim], [b.x, b.y + b.height - trim], [b.x + b.width, b.y + b.height - trim]]
                    .map((q) => [mx.a * q[0] + mx.c * q[1] + mx.e, mx.b * q[0] + mx.d * q[1] + mx.f]);
                const xs = pts.map((q) => q[0]);
                const ys = pts.map((q) => q[1]);
                return { text: t.textContent, ink: [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)] };
            }),
            boxes: Array.from(g.querySelectorAll('.nfi-room.nfi-eq[data-nfi-of]')).map((r) => ({ of: r.getAttribute('data-nfi-of'), box: box(r) })),
            panel: box(g.querySelector('.nfi-head')),
        };
    });
}
// Every call of the opening Level 4 shift at each of `widths` (1440 and
// 390 wide unless it says): the call closed at its find, and `check`
// handed the sketch as drawn, the engine's reveal and where it is.
// `more` adds calls of other shifts, each as [seed, call], looked at after
// the opening shift's at each width.
async function eachOpeningSketch(page, check, widths, more) {
    for (const width of widths || [1440, 390]) {
        const { errors, shift } = await openDepot(page, { width, height: width < 700 ? 844 : 900 });
        for (let call = 1; call <= 6; call++) {
            const where = width + ' wide, call ' + call;
            const r = await stopBox(page, shift, findStop(shift));
            expect(r.code, where).toBe('found');
            const rv = plain(NT.view(shift)).reveal;
            check(await readStrokes(page), rv, where);
            if (call < 6) await nextDepot(page, shift);
        }
        let last = shift;
        for (const [seed, call] of more || []) {
            const where = width + ' wide, seed ' + seed + ' call ' + call;
            last = await depotCall(page, last, seed, call);
            const r = await stopBox(page, last, findStop(last));
            expect(r.code, where).toBe('found');
            check(await readStrokes(page), plain(NT.view(last)).reveal, where);
        }
        expect(errors, width + ' wide').toEqual([]);
    }
}

// The colours of the sketch's stretches, worked out here from the drawn
// lines alone. A stretch is one hop of the wire; two stretches are CLOSE
// where their drawn lines come within TONE_NEAR of each other anywhere (a
// crossing counts, and so does TONE_NEAR itself), measured on the points
// read back a quarter unit apart and the pieces between them. The page
// counts a pair exactly TONE_NEAR apart on its unrounded lines as close,
// and draws each line with its points rounded to 0.01, so such a pair can
// be drawn a hair inside TONE_NEAR (5.9975 is the common case): that pair
// is close here too.
const TONE_NEAR = 6;
const TONE_FILE = TONE_NEAR + 1;    // more than TONE_NEAR and one piece, so nearLine is exact out to TONE_NEAR
// a line's pieces filed by the square (of TONE_FILE) their first point is in
function filed(pts) {
    const cells = new Map();
    for (let k = 1; k < pts.length; k++) {
        const key = Math.floor(pts[k - 1][0] / TONE_FILE) * 4096 + Math.floor(pts[k - 1][1] / TONE_FILE);
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(k);
    }
    return { pts, cells };
}
// how near the point p comes to the line filed in F
function nearLine(p, F) {
    let best = Infinity;
    const cx = Math.floor(p[0] / TONE_FILE);
    const cy = Math.floor(p[1] / TONE_FILE);
    for (let x = cx - 1; x <= cx + 1; x++) {
        for (let y = cy - 1; y <= cy + 1; y++) {
            for (const k of F.cells.get(x * 4096 + y) || []) best = Math.min(best, segDist(p, F.pts[k - 1], F.pts[k]));
        }
    }
    return best;
}
// the live stretches of a sketch read back, their close pairs, and for each
// pair the length of either line that lies within TONE_NEAR of the other
function closeStretches(s) {
    const live = s.wires.map((wr, i) => (wr.brk ? -1 : i)).filter((i) => i >= 0);
    const F = s.wires.map((wr) => filed(wr.pts));
    const along = (a, b) => {
        let len = 0;
        const A = s.wires[a].pts;
        let was = nearLine(A[0], F[b]) <= TONE_NEAR;
        for (let k = 1; k < A.length; k++) {
            const is = nearLine(A[k], F[b]) <= TONE_NEAR;
            if (is && was) len += Math.hypot(A[k][0] - A[k - 1][0], A[k][1] - A[k - 1][1]);
            was = is;
        }
        return len;
    };
    const pairs = [];
    for (let x = 0; x < live.length; x++) {
        for (let y = x + 1; y < live.length; y++) {
            const a = live[x];
            const b = live[y];
            const near = Math.min(...s.wires[a].pts.map((p) => nearLine(p, F[b])), ...s.wires[b].pts.map((p) => nearLine(p, F[a])));
            if (near <= TONE_NEAR) pairs.push({ a, b, near, len: along(a, b) + along(b, a) });
        }
    }
    return { live, pairs };
}
// The least total length of close lines that share a tone, over every way
// to give each live stretch one of four tones in which no stretch has the
// tone of the stretch before it (0 where four tones keep every close pair
// apart): each step tones the stretch with the most tones round it,
// trying each tone it may take; a way is given up once what it has and
// the least each stretch left must add cannot beat the best found.
function leastClash(n, pairs, before) {
    const nb = Array.from({ length: n }, () => []);
    pairs.forEach((p) => { nb[p.a].push(p); nb[p.b].push(p); });
    const t = new Array(n).fill(-1);
    const other = (p, a) => (p.a === a ? p.b : p.a);
    const adds = (a, k) => {
        let sum = 0;
        for (const p of nb[a]) {
            if (t[other(p, a)] !== k) continue;
            if (before(p.a, p.b)) return Infinity;
            sum += p.len;
        }
        return sum;
    };
    let best = Infinity;
    const go = (cost) => {
        let pick = -1;
        let most = -1;
        let bound = cost;
        for (let a = 0; a < n; a++) {
            if (t[a] >= 0) continue;
            const seen = new Set(nb[a].map((p) => t[other(p, a)]).filter((k) => k >= 0));
            bound += Math.min(...[0, 1, 2, 3].map((k) => adds(a, k)));
            if (seen.size > most) { most = seen.size; pick = a; }
        }
        if (pick < 0) { best = Math.min(best, cost); return; }
        if (bound >= best) return;
        const top = Math.min(3, Math.max(...t) + 1);
        for (let k = 0; k <= top; k++) {
            const add = adds(pick, k);
            if (add === Infinity) continue;
            t[pick] = k;
            go(cost + add);
            t[pick] = -1;
        }
    };
    go(0);
    return best;
}

// The sketch on a closed call, against the wire as dealt.
async function expectSketch(page, shift, where) {
    const v = plain(NT.view(shift));
    const rv = v.reveal;
    const wire = dealtWire(shift);
    expect(rv, where + ': the engine has revealed the wire').toBeTruthy();
    expect(rv.wire, where + ': sanity, the revealed wire is the dealt wire').toEqual(wire);
    const s = await page.evaluate(() => {
        const g = document.getElementById('nfi-depot-g');
        const mid = (el) => { const b = el.getBBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
        const box = (el) => { const b = el.getBBox(); return [b.x, b.y, b.width, b.height]; };
        const marks = Array.from(g.querySelectorAll('#nfi-sketch-marks [data-nfi-seq]')).map((el) => ({
            seq: Number(el.getAttribute('data-nfi-seq')), of: el.getAttribute('data-nfi-of'), tag: el.tagName.toLowerCase(),
            reach: el.getBBox().width / 2,
            cls: Array.from(el.classList).sort().join(' '), at: mid(el), dashed: getComputedStyle(el).strokeDasharray !== 'none',
            stroke: getComputedStyle(el).stroke }));
        const rooms = {};
        g.querySelectorAll('rect.nfi-room[data-nfi-of]').forEach((r) => { rooms[r.getAttribute('data-nfi-of')] = { box: box(r), room: !r.classList.contains('nfi-eq') }; });
        const words = document.getElementById('nfi-sketch-words');
        return {
            marks,
            nums: Array.from(g.querySelectorAll('#nfi-sketch-marks text.nfi-t-seq')).map((t) => ({ text: t.textContent, at: mid(t), box: box(t) })),
            // each hop's stroke as drawn, read back as points a quarter unit apart along it
            wires: Array.from(g.querySelectorAll('#nfi-sketch-wire > .nfi-wire')).map((p) => ({ brk: p.classList.contains('nfi-wire-brk'),
                dashed: getComputedStyle(p).strokeDasharray !== 'none', stroke: getComputedStyle(p).stroke,
                pts: (() => {
                    const len = p.getTotalLength();
                    const n = Math.max(1, Math.ceil(len / 0.25));
                    return Array.from({ length: n + 1 }, (x, k) => { const q = p.getPointAtLength(len * k / n); return [q.x, q.y]; });
                })() })),
            edges: g.querySelectorAll('#nfi-sketch-wire > .nfi-wire-edge').length,
            others: g.querySelectorAll('#nfi-sketch-wire > :not(.nfi-wire):not(.nfi-wire-edge)').length,
            cross: Array.from(g.querySelectorAll('#nfi-sketch-marks path.nfi-x')).map((x) => ({ of: x.getAttribute('data-nfi-of'), at: mid(x),
                box: box(x), sw: parseFloat(getComputedStyle(x).strokeWidth) })),
            rooms,
            // every word on the plan but the sketch's numbers: a box's name
            // and address, the plan's own words. Its ink in the plan's units:
            // its line box with a fifth of the line's height off each side
            // (as depotGeo takes it), turned with the word where it is turned.
            words: Array.from(g.querySelectorAll('text')).filter((t) => !t.closest('#nfi-sketch-marks')).map((t) => {
                const b = t.getBBox();
                const trim = 0.2 * b.height;
                const tf = t.transform.baseVal.consolidate();
                const mx = tf ? tf.matrix : { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
                const pts = [[b.x, b.y + trim], [b.x + b.width, b.y + trim], [b.x, b.y + b.height - trim], [b.x + b.width, b.y + b.height - trim]]
                    .map((p) => [mx.a * p[0] + mx.c * p[1] + mx.e, mx.b * p[0] + mx.d * p[1] + mx.f]);
                const xs = pts.map((p) => p[0]);
                const ys = pts.map((p) => p[1]);
                return { text: t.textContent, cls: t.getAttribute('class'),
                    ink: [Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)] };
            }),
            panel: box(g.querySelector('rect.nfi-head')),
            hall: box(g.querySelector('rect.nfi-d-hall')),
            hd: document.getElementById('nfi-depot-hd').textContent,
            capShown: document.getElementById('nfi-sketch-cap').getClientRects().length > 0,
            key: Array.from(document.querySelectorAll('#nfi-sketch-key > li')).map((li) => ({ text: li.querySelector(':scope > span').textContent, swatches: li.querySelectorAll(':scope > svg[aria-hidden="true"]').length })),
            keyBreak: (() => {
                const parts = Array.from(document.querySelectorAll('#nfi-sketch-key > li:last-child > svg > *'));
                return { cls: parts.map((el) => Array.from(el.classList).sort().join(' ')),
                    dashed: getComputedStyle(parts[0]).strokeDasharray !== 'none' };
            })(),
            summary: words.querySelector(':scope > summary').textContent.trim(),
            open: words.open,
            lead: document.getElementById('nfi-sketch-lead').textContent,
            list: Array.from(document.querySelectorAll('#nfi-sketch-list > li')).map((li) => li.textContent),
            listTag: document.getElementById('nfi-sketch-list').tagName,
        };
    });
    const dev = Object.fromEntries(v.devices.map((d) => [d.id, d]));
    const splice = Object.fromEntries(rv.splices.map((sp) => [sp.id, sp]));
    // In wire order from the panel: one mark a box, numbered from 1, each
    // on its own box and numbered with its place on the wire.
    expect(s.marks.map((m) => m.seq), where).toEqual(wire.map((id, i) => i + 1));
    expect(s.marks.map((m) => m.of), where + ': the order drawn is the order dealt').toEqual(wire);
    expect(s.nums.map((n) => n.text), where).toEqual(wire.map((id, i) => String(i + 1)));
    s.marks.forEach((m, i) => {
        expect(Math.hypot(m.at[0] - s.nums[i].at[0], m.at[1] - s.nums[i].at[1]), where + ': number ' + (i + 1) + ' sits in its mark').toBeLessThan(2.5);
        // the mark stands on its box or within a mark's width of it
        const b = s.rooms[m.of].box;
        const dx = Math.max(b[0] - m.at[0], 0, m.at[0] - (b[0] + b[2]));
        const dy = Math.max(b[1] - m.at[1], 0, m.at[1] - (b[1] + b[3]));
        expect(Math.hypot(dx, dy), where + ': mark ' + (i + 1) + ' stands at ' + m.of).toBeLessThanOrEqual(11);
    });
    for (let i = 0; i < s.marks.length; i++) {
        for (let j = i + 1; j < s.marks.length; j++) {
            expect(Math.hypot(s.marks[i].at[0] - s.marks[j].at[0], s.marks[i].at[1] - s.marks[j].at[1]),
                where + ': marks ' + (i + 1) + ' and ' + (j + 1) + ' stand apart').toBeGreaterThanOrEqual(14);
        }
    }
    // Shapes: a round mark for a box on the trunk, a diamond where the
    // trunk is spliced through or ends above a replaced room; the diamond
    // dashed where the engine says the splice is well hidden, solid where
    // it shows. The shape and the dash carry it, not a colour.
    s.marks.forEach((m) => {
        const sp = splice[m.of];
        const here = where + ': the mark at ' + m.of;
        if (!sp) {
            expect([m.tag, m.cls, m.dashed], here).toEqual(['circle', 'nfi-node', false]);
        } else {
            const brk = rv.break.at === m.of ? ['nfi-node-brk'] : [];
            expect(m.tag, here).toBe('path');
            expect(m.cls, here).toBe(['nfi-node', sp.hidden ? 'nfi-node-hid' : 'nfi-node-shown'].concat(brk).sort().join(' '));
            expect(m.dashed, here + ' is dashed only if well hidden').toBe(sp.hidden);
        }
        expect(Boolean(sp), here).toBe(Boolean(dev[m.of].ip));
    });
    // The wire: one stroke a hop, each on its own border, the first from
    // inside the panel, each from the mark before to its own mark, and
    // never off the hall floor where it shows (under its own two marks it
    // may start out over a room's wall).
    expect(s.others, where).toBe(0);
    expect(s.wires.length, where).toBe(wire.length);
    expect(s.edges, where + ': a border under each stroke').toBe(wire.length);
    s.wires.forEach((wr, i) => {
        const a = wr.pts[0];
        const b = wr.pts[wr.pts.length - 1];
        const here = where + ': hop ' + (i + 1);
        if (i === 0) {
            expect(a[0] >= s.panel[0] && a[0] <= s.panel[0] + s.panel[2] && a[1] >= s.panel[1] && a[1] <= s.panel[1] + s.panel[3], here + ' starts in the panel').toBe(true);
        } else {
            expect(Math.hypot(a[0] - s.marks[i - 1].at[0], a[1] - s.marks[i - 1].at[1]), here + ' starts at the mark before').toBeLessThan(0.6);
        }
        expect(Math.hypot(b[0] - s.marks[i].at[0], b[1] - s.marks[i].at[1]), here + ' ends at its mark').toBeLessThan(0.6);
        const own = [s.marks[i]].concat(i ? [s.marks[i - 1]] : []);
        const inRoom = wr.pts.filter((p) => !own.some((m) => inSketchMark(p, m))).flatMap((p) => BOX_IDS.filter((id) => {
            if (!s.rooms[id].room) return false;
            const r = s.rooms[id].box;
            return p[0] > r[0] + 0.6 && p[0] < r[0] + r[2] - 0.6 && p[1] > r[1] + 0.6 && p[1] < r[1] + r[3] - 0.6;
        }));
        expect([...new Set(inRoom)], here + ' runs inside these rooms').toEqual([]);
    });
    // The break: a splice that came apart is its own red diamond; a break
    // in a cable is every hop between the two ends, dashed. Either way one
    // cross, and the dash and the cross carry it beside the colour.
    const iu = wire.indexOf(rv.break.up);
    const idn = wire.indexOf(rv.break.down);
    const broken = s.wires.map((wr, i) => (wr.brk ? i : -1)).filter((i) => i >= 0);
    if (rv.break.at) {
        expect(broken, where + ': no hop is the break').toEqual([]);
        expect(s.marks.filter((m) => m.cls.includes('nfi-node-brk')).map((m) => m.of), where).toEqual([rv.break.at]);
        expect(s.cross.map((x) => x.of), where).toEqual([rv.break.at]);
        const m = s.marks.find((x) => x.of === rv.break.at);
        // The cross stands on a corner of its own mark, its centre 10 out
        // from the mark's each way (to the page's rounding to 0.01), and
        // its ink (its box and half its stroke past the arms' ends) covers
        // no other mark's number (the middle 0.62 of its line box, as
        // below), no box's name or address and no word of the plan.
        const c = s.cross[0];
        expect([c.at[0] - m.at[0], c.at[1] - m.at[1]].map((d) => Math.abs(Math.abs(d) - 10) <= 0.02),
            where + ': the cross is on a corner of the splice\'s mark').toEqual([true, true]);
        const ink = grow(c.box, c.sw * 0.3536);
        const own = wire.indexOf(rv.break.at);
        const covered = s.nums.filter((n, i) => i !== own && overlaps(ink, [n.box[0], n.box[1] + n.box[3] * 0.19, n.box[2], n.box[3] * 0.62])).map((n) => n.text);
        expect(covered, where + ': other marks\' numbers the cross covers').toEqual([]);
        expect(s.words.filter((w) => /\bnfi-t-(id|eq|tag)\b/.test(w.cls)).length, where + ': sanity, every name and address is read').toBe(46);
        expect(PLAN_WORDS.filter((t) => !s.words.some((w) => w.text === t)), where + ': sanity, every plan word is read').toEqual([]);
        const under = s.words.filter((w) => overlaps(ink, w.ink)).map((w) => w.text + ' (' + w.cls + ')');
        expect(under, where + ': names, addresses and plan words the cross covers').toEqual([]);
        expect(c.box[2], where + ': the cross is never smaller than 3 across').toBeGreaterThanOrEqual(2.99);
    } else {
        expect(iu, where + ': the live end comes first on the wire').toBeLessThan(idn);
        expect(broken, where + ': the hops between the two ends').toEqual(Array.from({ length: idn - iu }, (x, k) => iu + 1 + k));
        expect(s.marks.filter((m) => m.cls.includes('nfi-node-brk')), where).toEqual([]);
        expect(s.cross.length, where + ': one cross').toBe(1);
        // The cross's centre lies on the broken cable's own drawn line,
        // always (to the page's rounding of its numbers to 0.01, and the
        // read-back's points a quarter unit apart on a curve).
        const toPiece = (c, a, b) => {
            const len2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2;
            const t = len2 ? Math.max(0, Math.min(1, ((c[0] - a[0]) * (b[0] - a[0]) + (c[1] - a[1]) * (b[1] - a[1])) / len2)) : 0;
            return Math.hypot(c[0] - (a[0] + t * (b[0] - a[0])), c[1] - (a[1] + t * (b[1] - a[1])));
        };
        const off = Math.min(...broken.flatMap((i) => s.wires[i].pts.slice(1).map((p, k) => toPiece(s.cross[0].at, s.wires[i].pts[k], p))));
        expect(off, where + ': the cross\'s centre is on the broken cable').toBeLessThanOrEqual(0.05);
        // The cross never covers a mark's number: its ink (its box and half
        // its stroke past the arms' ends) against each number's ink (the
        // number's own width, and the middle 0.62 of its line box's height,
        // which holds a digit). Where no point of the broken cable has room
        // for a whole cross it is drawn to fit, but never under 4.5 from its
        // centre each way (the page's floor), so never under 9 across.
        const c = s.cross[0];
        const ink = grow(c.box, c.sw * 0.3536);
        const covered = s.nums.filter((n) => overlaps(ink, [n.box[0], n.box[1] + n.box[3] * 0.19, n.box[2], n.box[3] * 0.62])).map((n) => n.text);
        expect(covered, where + ': numbers the cross covers').toEqual([]);
        expect(c.box[2], where + ': the cross is never smaller than 9 across').toBeGreaterThanOrEqual(9 - 0.01);
    }
    s.wires.forEach((wr, i) => expect(wr.dashed, where + ': hop ' + (i + 1) + ' is dashed only if broken').toBe(wr.brk));
    const live = s.wires.find((wr) => !wr.brk);
    for (const wr of s.wires.filter((x) => x.brk)) expect(wr.stroke, where).not.toBe(live.stroke);
    // The caption, the key and the same sketch in words.
    expect(s.hd, where).toBe('Depot ' + v.depot + SKETCH_HEAD);
    expect(s.capShown, where).toBe(true);
    expect(s.key.map((k) => k.text), where).toEqual(SKETCH_KEY.concat([rv.break.at ? KEY_SPLICE : KEY_CABLE]));
    expect(s.key.every((k) => k.swatches === 1), where + ': each key row has its swatch').toBe(true);
    expect(s.keyBreak, where + ': the last row\'s swatch is the break as drawn').toEqual(rv.break.at
        ? { cls: ['nfi-node nfi-node-brk nfi-node-shown', 'nfi-x'], dashed: false }
        : { cls: ['nfi-wire nfi-wire-brk', 'nfi-x'], dashed: true });
    expect(s.summary, where).toBe('The sketch in words');
    expect(s.listTag, where).toBe('OL');
    expect(s.lead, where).toBe('From ' + PLAN.panel.label + ', in wire order. Break ' + pagePhrase(rv) + '.');
    expect(s.list, where).toEqual(wire.map((id, i) => {
        const sp = splice[id];
        const end = i === wire.length - 1;
        const what = !sp ? '' : sp.hidden ? (end ? "the trunk's end, well hidden" : 'well-hidden splice')
            : (end ? "the trunk's end, which shows" : 'splice that shows');
        return dev[id].label + ' · ' + dev[id].address + (sp ? ' · ' + what : '');
    }));
    return { v, s };
}

// The depot plan on the screen: where its rooms, words and buttons are,
// for what is drawn where and what overlaps what.
async function depotGeo(page) {
    return page.evaluate(() => {
        const g = document.getElementById('nfi-depot-g');
        const svg = document.getElementById('nfi-depot-svg');
        const scr = (el) => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
        const rooms = {};
        g.querySelectorAll('rect.nfi-room[data-nfi-of]').forEach((r) => { rooms[r.getAttribute('data-nfi-of')] = scr(r); });
        // a word's ink: its box with the line's leading taken off
        const ink = (t) => {
            const r = t.getBoundingClientRect();
            const turned = (t.getAttribute('transform') || '').includes('rotate');
            const trim = 0.2 * (turned ? r.width : r.height);
            return turned ? [r.left + trim, r.top, r.right - trim, r.bottom] : [r.left, r.top + trim, r.right, r.bottom - trim];
        };
        const scale = svg.getBoundingClientRect().width / 336;
        return {
            svg: scr(svg),
            scale,
            hall: scr(g.querySelector('rect.nfi-d-hall')),
            bay: scr(g.querySelector('rect.nfi-d-bay')),
            mezz: scr(g.querySelector('rect.nfi-d-mezz')),
            panel: scr(g.querySelector('rect.nfi-head')),
            rooms,
            texts: Array.from(g.querySelectorAll('text')).map((t) => ({ text: t.textContent, of: t.getAttribute('data-nfi-of'),
                cls: t.getAttribute('class'), ink: ink(t), px: parseFloat(getComputedStyle(t).fontSize) * scale })),
            buttons: Array.from(document.querySelectorAll('.nfi-box')).map((b) => ({ id: b.getAttribute('data-nfi-box'), scr: scr(b) })),
        };
    });
}
const midOf = (r) => [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2];
const overlap = (a, b, slack) => a[0] < b[2] - slack && b[0] < a[2] - slack && a[1] < b[3] - slack && b[1] < a[3] - slack;
// No two words on the plan run into each other, and each box's name and
// address stay inside the box.
function expectPlanReads(geo, where) {
    const words = geo.texts.filter((t) => !/nfi-t-seq/.test(t.cls));
    const clashes = [];
    for (let i = 0; i < words.length; i++) {
        for (let j = i + 1; j < words.length; j++) {
            if (overlap(words[i].ink, words[j].ink, 0.5)) clashes.push(words[i].text + ' on ' + words[j].text);
        }
    }
    expect(clashes, where + ': words that run into each other').toEqual([]);
    const out = [];
    for (const t of words) {
        if (!t.of) continue;
        const r = geo.rooms[t.of];
        if (t.ink[0] < r[0] + 0.5 || t.ink[2] > r[2] - 0.5 || t.ink[1] < r[1] || t.ink[3] > r[3]) out.push(t.of + ' "' + t.text + '"');
    }
    expect(out, where + ': words that leave their box').toEqual([]);
    expect(words.filter((t) => t.of).length, where).toBe(46);
    return words;
}

// The depot plan's ink, measured: every word against what it lies on (a
// box's fill with its wash, the hall floor, the bay, a mark's fill), and
// the marks the sketch and the plan draw against the floor they cross.
async function depotInk(page) {
    return page.evaluate(() => {
        const parse = (s) => {
            const mm = /rgba?\(([^)]+)\)/.exec(s || '');
            if (!mm) return null;
            const p = mm[1].split(/[,\s/]+/).filter(Boolean).map(Number);
            if (p.length < 3 || p.some((n) => !isFinite(n))) return null;
            return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
        };
        const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
        const lum = (c) => {
            const f = (x) => { const s = x / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
            return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
        };
        const ratio = (a, b) => Math.round((Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05) * 100) / 100;
        const g = document.getElementById('nfi-depot-g');
        const svg = g.ownerSVGElement;
        let page0 = { r: 255, g: 255, b: 255, a: 1 };
        const layers = [];
        for (let n = svg; n; n = n.parentElement) {
            const bg = parse(getComputedStyle(n).backgroundColor);
            if (bg && bg.a > 0) { layers.push(bg); if (bg.a >= 1) break; }
        }
        for (let i = layers.length - 1; i >= 0; i--) page0 = over(layers[i], page0);
        const paint = (el, prop, under) => {
            const cs = getComputedStyle(el);
            const c = parse(cs[prop]);
            if (!c) return null;
            c.a *= parseFloat(cs[prop + 'Opacity']) * parseFloat(cs.opacity);
            return over(c, under);
        };
        const one = (sel) => g.querySelector(sel);
        const floor = paint(one('rect.nfi-d-hall'), 'fill', page0);
        const bay = paint(one('rect.nfi-d-bay'), 'fill', floor);
        const boxFill = (id) => {
            let bg = paint(one('rect.nfi-room[data-nfi-of="' + id + '"]'), 'fill', floor);
            const wash = one('rect.nfi-wash[data-nfi-of="' + id + '"]');
            if (wash) bg = paint(wash, 'fill', bg);
            return bg;
        };
        const mid = (el) => { const r = el.getBoundingClientRect(); return [(r.left + r.right) / 2, (r.top + r.bottom) / 2]; };
        const inside = (p, el) => { const r = el.getBoundingClientRect(); return p[0] > r.left && p[0] < r.right && p[1] > r.top && p[1] < r.bottom; };
        const under = (el) => {
            const p = mid(el);
            if (inside(p, one('rect.nfi-d-bay'))) return ['the bay', bay];
            if (inside(p, one('rect.nfi-d-hall'))) return ['the floor', floor];
            return ['the page', page0];
        };
        const words = [];
        g.querySelectorAll('text').forEach((t) => {
            const of = t.getAttribute('data-nfi-of');
            let on;
            if (t.classList.contains('nfi-t-seq')) on = ['its mark', paint(one('#nfi-sketch-marks .nfi-node'), 'fill', floor)];
            else if (of) on = ['box ' + of + (one('rect.nfi-wash[data-nfi-of="' + of + '"]') ? ' (washed)' : ''), boxFill(of)];
            else on = under(t);
            words.push({ what: '"' + t.textContent + '" (' + t.getAttribute('class') + ') on ' + on[0], cls: t.getAttribute('class').split(/\s+/)[0],
                washed: / \(washed\)$/.test(on[0]), ratio: ratio(paint(t, 'fill', on[1]), on[1]) });
        });
        const marks = [];
        const stroke = (el, name, grounds) => grounds.forEach((gr) => marks.push({ what: name + ' on ' + gr[0], kind: name, ratio: ratio(paint(el, 'stroke', gr[1]), gr[1]) }));
        const both = [['the floor', floor], ['the bay', bay]];
        const first = (sel, name, grounds) => { const el = one(sel); if (el) stroke(el, name, grounds); };
        // each stroke of the wire on the floor, the bay and its own border.
        // Not measured: a stroke against a hatch line, or against a tinted
        // box (an offline box's wash over its fill), where the wire runs
        // over an offline box. The stroke's border lies between them;
        // codebase-issues #362 records those pairs.
        const onBorder = (sel, name) => {
            const el = one(sel);
            if (el) stroke(el, name, both.concat([['its border', paint(el.previousElementSibling, 'stroke', floor)]]));
        };
        ['a', 'b', 'c', 'd'].forEach((t) => onBorder('.nfi-wire.nfi-tone-' + t, 'the wire in tone ' + t));
        onBorder('.nfi-wire-brk', 'the broken cable');
        first('.nfi-node:not(.nfi-node-brk):not(.nfi-node-hid)', 'a mark', both);
        first('.nfi-node-hid', 'a well-hidden splice', both);
        first('.nfi-node-brk', 'the splice that came apart', both);
        first('path.nfi-x', 'the cross', both);
        first('rect.nfi-sel', 'the picked outline', both);
        first('rect.nfi-d-mezz', 'the mezzanine outline', [['the bay', bay]]);
        g.querySelectorAll('path.nfi-ip-mark').forEach((el) => stroke(el, 'the triangle', [['box ' + el.getAttribute('data-nfi-of'), boxFill(el.getAttribute('data-nfi-of'))]]));
        // The open plan's marks. Each lies on the floor or the bay, beside
        // or over a box: so each is held against those two and against
        // every fill a box has on this call (plain, washed, a heater's),
        // and against the border or the face it is drawn on.
        const fills = [];
        g.querySelectorAll('rect.nfi-room[data-nfi-of]').forEach((r) => {
            const f = boxFill(r.getAttribute('data-nfi-of'));
            if (!fills.some((x) => x[1].r === f.r && x[1].g === f.g && x[1].b === f.b)) fills.push(['the fill of box ' + r.getAttribute('data-nfi-of'), f]);
        });
        const grounds = both.concat(fills);
        const paintOf = (el, name, list) => {
            const prop = getComputedStyle(el).fill === 'none' ? 'stroke' : 'fill';
            list.forEach((gr) => marks.push({ what: name + ' on ' + gr[0], kind: name, ratio: ratio(paint(el, prop, gr[1]), gr[1]) }));
        };
        [['line', 'a hop read from a stop'], ['boss', 'a hop drawn by the boss']].forEach((row) => {
            const el = one('#nfi-marks-under .nfi-hop-' + row[0]);
            if (!el) return;
            stroke(el, row[1], grounds.concat([['its border', paint(el.previousElementSibling, 'stroke', floor)]]));
            const head = one('#nfi-marks-under .nfi-arr-' + row[0]);
            if (head) paintOf(head, 'the arrowhead of ' + row[1], grounds.concat([['its border', paint(head.previousElementSibling, 'stroke', floor)]]));
            // the dot stands on a border of its own
            const pin = one('#nfi-marks-over .nfi-pin.nfi-pin-' + row[0]);
            if (pin) stroke(pin, 'the dot at the end of ' + row[1], [['its border', paint(pin.previousElementSibling, 'fill', floor)]]);
        });
        [['live', 'a stop read live'], ['dead', 'a stop read dead'], ['nothing', 'a stop with nothing to see']].forEach((row) => {
            const face = one('#nfi-marks-over .nfi-mk-' + row[0] + ' .nfi-mk-face');
            if (!face) return;
            const own = [['its own face', paint(face, 'fill', floor)]];
            stroke(face, row[1], grounds.concat(own));
            const sign = one('#nfi-marks-over .nfi-mk-' + row[0] + ' .nfi-mk-sign');
            if (sign) stroke(sign, 'the sign of ' + row[1], own);
        });
        const bubble = one('#nfi-marks-over .nfi-badge');
        if (bubble) {
            // the bubble stands on a border of its own, round it and under it
            const own = [['its own fill', paint(bubble, 'fill', floor)], ['its border', paint(bubble.previousElementSibling, 'stroke', floor)]];
            stroke(bubble, 'the bubble', both.concat(own));
            stroke(one('#nfi-marks-over .nfi-badge-dots'), 'the dots of the bubble', own);
        }
        g.querySelectorAll('#nfi-marks-under rect.nfi-fit').forEach((el) => {
            const id = el.getAttribute('data-nfi-fit');
            stroke(el, 'the frame of a box a line fits', [['box ' + id + ' under the frame\'s own wash', paint(el, 'fill', boxFill(id))]]);
        });
        return { theme: document.documentElement.getAttribute('data-theme'), sanity: ratio({ r: 255, g: 255, b: 255, a: 1 }, { r: 0, g: 0, b: 0, a: 1 }), words, marks };
    });
}

// ── The offline hatch, measured ────────────────────────────────────────
// codebase-issues #358 found the hatch at 1.65 to 1.86:1 against the wash
// it lies on, under WCAG 1.4.11's 3:1 for graphics. hatchInk(page, svgSel,
// ids) measures it on the offline boxes `ids` of one drawing, and returns
// one row a box:
//   line      the hatch line's paint (its stroke at its stroke-opacity)
//             over the wash over the box's fill: the line at full coverage;
//   rendered  the drawing shot at one image pixel per CSS px, with the
//             hatch and without it (its rects hidden: they hold nothing
//             but the lines). A pixel the two shots differ on is a line
//             pixel, and the shot without is the exact wash under it. The
//             95th percentile of those pixels' contrast, so a line too thin
//             to fill a pixel fails here even where its colour would pass;
//   labels    each of the box's words against the wash;
//   ink       a third shot with the drawing's words hidden: the pixels in
//             the hatch strip that the words change. The strip is drawn
//             clear of the words, so a word is never read against a line.
// A shot taken again at the end must match the first, and the drawing's
// place on the screen must be the same after the shots as before them, or
// the capture is taken again: a repaint between shots would read as hatch,
// and a drawing that moved would put the strips somewhere else.
async function hatchInk(page, svgSel, ids) {
    await page.mouse.move(0, 0);
    for (let attempt = 1; ; attempt++) {
        // centred, so the sticky frame is never over it; then the
        // drawing's place is read until five reads running agree (it can
        // move a dozen pixels in the first frames after the scroll)
        await page.evaluate(async (sel) => {
            const el = document.querySelector(sel);
            el.scrollIntoView({ block: 'center', behavior: 'instant' });
            const at = () => { const r = el.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].join(); };
            const frame = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 40))));
            let last = at();
            for (let i = 0, same = 0; i < 50 && same < 5; i++) {
                await frame();
                const now = at();
                same = now === last ? same + 1 : 0;
                last = now;
            }
        }, svgSel);
        const measure = () => page.evaluate(({ svgSel, ids }) => {
            const parse = (s) => {
                const mm = /rgba?\(([^)]+)\)/.exec(s || '');
                const p = mm[1].split(/[,\s/]+/).filter(Boolean).map(Number);
                return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
            };
            const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
            const lum = (c) => {
                const f = (x) => { const s = x / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
                return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
            };
            const ratio = (a, b) => Math.round((Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05) * 100) / 100;
            const paint = (el, prop, under) => {
                const cs = getComputedStyle(el);
                const c = parse(cs[prop]);
                c.a *= parseFloat(cs[prop + 'Opacity']) * parseFloat(cs.opacity);
                return over(c, under);
            };
            const svg = document.querySelector(svgSel);
            let back = { r: 255, g: 255, b: 255, a: 1 };
            const layers = [];
            for (let n = svg; n; n = n.parentElement) {
                const bg = parse(getComputedStyle(n).backgroundColor);
                if (bg.a > 0) { layers.push(bg); if (bg.a >= 1) break; }
            }
            for (let i = layers.length - 1; i >= 0; i--) back = over(layers[i], back);
            const hatch = document.querySelector('#nfi-hatch line');
            const sr = svg.getBoundingClientRect();
            const clip = { x: Math.floor(sr.left), y: Math.floor(sr.top), width: Math.ceil(sr.right) - Math.floor(sr.left), height: Math.ceil(sr.bottom) - Math.floor(sr.top) };
            const rows = ids.map((id) => {
                const q = (sel) => svg.querySelector(sel + '[data-nfi-of="' + id + '"]');
                const box = q('rect.nfi-room');
                const wash = paint(q('rect.nfi-wash'), 'fill', paint(box, 'fill', back));
                const cls = box.getAttribute('class');
                const kind = /^UH-/.test(id) ? 'a heater' : /^RTU-/.test(id) ? 'a rooftop unit' : /^AHU?-/.test(id) ? 'an air handler'
                    : /^B-\d/.test(id) ? 'a basement panel' : cls === 'nfi-room' ? 'a room' : 'equipment';
                const pr = q('rect.nfi-pat-off').getBoundingClientRect();
                return {
                    id, kind,
                    line: ratio(paint(hatch, 'stroke', wash), wash),
                    labels: Array.from(svg.querySelectorAll('text[data-nfi-of="' + id + '"]')).map((t) => [t.textContent, ratio(paint(t, 'fill', wash), wash)]),
                    strip: [Math.ceil(pr.left) - clip.x, Math.ceil(pr.top) - clip.y, Math.floor(pr.right) - clip.x, Math.floor(pr.bottom) - clip.y],
                };
            });
            return { clip, rows, inView: sr.top >= 0 && sr.bottom <= innerHeight && sr.left >= 0 && sr.right <= innerWidth };
        }, { svgSel, ids });
        const geo = await measure();
        expect(geo.inView, svgSel + ' is whole in the window').toBe(true);
        const shot = async (css) => {
            await page.evaluate((c) => {
                let el = document.getElementById('nfi-test-hatch');
                if (!el) { el = document.createElement('style'); el.id = 'nfi-test-hatch'; document.head.appendChild(el); }
                el.textContent = c;
                return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
            }, css);
            return (await page.screenshot({ clip: geo.clip })).toString('base64');
        };
        const shots = [
            await shot(''),
            await shot(svgSel + ' .nfi-pat-off { visibility: hidden !important; }'),
            await shot(svgSel + ' text { visibility: hidden !important; }'),
            await shot(''),
        ];
        await page.evaluate(() => document.getElementById('nfi-test-hatch').remove());
        const out = await page.evaluate(async ({ shots, rows }) => {
            const decode = async (b64) => {
                const bin = atob(b64);
                const bytes = new Uint8Array(bin.length);
                for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
                const bmp = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
                const canvas = document.createElement('canvas');
                canvas.width = bmp.width;
                canvas.height = bmp.height;
                const ctx = canvas.getContext('2d');
                ctx.drawImage(bmp, 0, 0);
                return { w: bmp.width, h: bmp.height, d: ctx.getImageData(0, 0, bmp.width, bmp.height).data };
            };
            const [A, B, C, A2] = await Promise.all(shots.map(decode));
            const steady = A.d.every((v, i) => v === A2.d[i]);
            const lum = (d, i) => {
                const f = (x) => { const s = x / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
                return 0.2126 * f(d[i]) + 0.7152 * f(d[i + 1]) + 0.0722 * f(d[i + 2]);
            };
            const same = (P, Q, i) => P.d[i] === Q.d[i] && P.d[i + 1] === Q.d[i + 1] && P.d[i + 2] === Q.d[i + 2];
            return {
                steady, w: A.w,
                rows: rows.map((r) => {
                    const [x0, y0, x1, y1] = r.strip;
                    const ks = [];
                    let ink = 0;
                    let total = 0;
                    for (let y = y0; y < y1; y++) {
                        for (let x = x0; x < x1; x++) {
                            const i = (y * A.w + x) * 4;
                            total += 1;
                            if (!same(A, C, i)) { ink += 1; continue; }
                            if (same(A, B, i)) continue;
                            const la = lum(A.d, i);
                            const lb = lum(B.d, i);
                            ks.push((Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05));
                        }
                    }
                    ks.sort((a, b) => a - b);
                    return { rendered: ks.length ? Math.round(ks[Math.floor(0.95 * (ks.length - 1))] * 100) / 100 : 0, share: ks.length / total, ink };
                }),
            };
        }, { shots, rows: geo.rows });
        expect(out.w, svgSel + ': one image pixel per CSS px').toBe(geo.clip.width);
        const still = JSON.stringify(await measure()) === JSON.stringify(geo);
        if ((!out.steady || !still) && attempt < 5) continue;
        expect(out.steady, svgSel + ': the drawing painted the same at the end of the shots').toBe(true);
        expect(still, svgSel + ': the drawing held its place through the shots').toBe(true);
        return geo.rows.map((r, i) => Object.assign({}, r, out.rows[i]));
    }
}

// ══════════════════════════════════════════════════════════════════════
test.describe('find a fault: the page, against its engine', () => {

    test('1 launched in the built page', () => {
        expect(fs.existsSync(BUILT), 'the page is built').toBe(true);
        const html = fs.readFileSync(BUILT, 'utf8');
        // A robots meta matched on its attribute, whatever its quotes or
        // spacing (codebase-issues #291).
        expect(html, 'no noindex, in any form').not.toMatch(/<meta[^>]+name\s*=\s*["']?robots\b/i);
        expect(html).not.toContain('noindex');
        // the canonical and og:url, in the clean form
        expect(html.match(/<link rel="canonical"[^>]*>/g)).toEqual(['<link rel="canonical" href="' + CLEAN_URL + '">']);
        expect(html.match(/<meta property="og:url"[^>]*>/g)).toEqual(['<meta property="og:url" content="' + CLEAN_URL + '">']);
        // the structured data calls it a game, from its applicationCategory
        // frontmatter, where a simulator's default is UtilityApplication
        const apps = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
            .map((m) => JSON.parse(m[1])).filter((b) => b['@type'] === 'SoftwareApplication');
        expect(apps.map((b) => [b.url, b.applicationCategory])).toEqual([[CLEAN_URL, 'GameApplication']]);
    });

    test('2 launched in the source', () => {
        const fm = /^---\n([\s\S]*?)\n---\n/.exec(SOURCE_TEXT);
        expect(fm, 'the source opens with frontmatter').not.toBeNull();
        expect(fm[1], 'the frontmatter is exactly the launched page\'s, as written out above').toBe(FRONTMATTER);
        const desc = /^description: (.*)$/m.exec(fm[1])[1];
        expect(desc.length).toBeGreaterThanOrEqual(140);
        expect(desc.length).toBeLessThanOrEqual(160);
        // The HIDDEN comment went with the hidden status. Matched on the
        // comment's opening and the word, whatever the spacing between.
        expect(SOURCE_TEXT).not.toMatch(/\{#-?\s*HIDDEN/);
    });

    test('3 launched everywhere else', () => {
        const sitemap = fs.readFileSync(path.join(SITE, 'sitemap.xml'), 'utf8');
        expect(sitemap.split('<loc>' + CLEAN_URL + '</loc>').length - 1, 'the sitemap lists the page once, clean').toBe(1);

        const index = JSON.parse(fs.readFileSync(path.join(SITE, 'search-index.json'), 'utf8'));
        const mine = index.filter((e) => e.url.includes(SLUG));
        expect(mine.map((e) => [e.url, e.title, e.section]), 'the search index lists the page once')
            .toEqual([['/simulators/find-a-fault.html', TITLE_CLEAN, 'simulators']]);

        // The Simulators tree, on the page itself and on another page
        for (const file of [BUILT, path.join(SITE, 'index.html')]) {
            const html = fs.readFileSync(file, 'utf8');
            const branch = /<ul class="nt-kids" id="nt-simulators"[^>]*>([\s\S]*?)<\/ul>/.exec(html);
            expect(branch, path.relative(SITE, file) + ': the Simulators tree').not.toBeNull();
            const items = Array.from(branch[1].matchAll(/<a class="nt-row" href="([^"]+)"[^>]*>.*?<span class="nt-lbl">([^<]*)<\/span><\/a>/g)).map((x) => [x[1], x[2]]);
            expect(items.filter((x) => x[0].includes(SLUG)), path.relative(SITE, file) + ': the tree row').toEqual([['/simulators/find-a-fault.html', NAV_LABEL]]);
        }

        const landing = fs.readFileSync(path.join(SITE, 'simulators', 'index.html'), 'utf8');
        expect(landing.match(/<a class="nav-card[^"]*"[^>]*href="\/simulators\/find-a-fault\.html">/g), 'the landing carries one card, under Panel & Wiring')
            .toEqual(['<a class="nav-card nav-card--simulators" data-category="panel-wiring" href="/simulators/find-a-fault.html">']);
        // In the shared manifest, so the site-wide sweeps render it.
        const PAGES = require('./pages');
        expect(PAGES.filter((p) => p.url.includes(SLUG)).map((p) => p.url)).toEqual(['/simulators/find-a-fault.html']);
    });

    test('4 loads', async ({ page }) => {
        const { response, errors } = await open(page);
        expect(response.status()).toBe(200);
        await expect(page).toHaveTitle('Find a Fault — BACnet Network Troubleshooting Game — controlsfreak.dev');
        await expect(page.locator('h1')).toHaveCount(1);
        await expect(page.locator('h1.tool-card-title')).toHaveText('Find a Fault');
        await expect(page.locator('.section-label')).toHaveText('Simulators · Find a Fault');
        await expect(page.locator('main#main')).toHaveCount(1);
        expect(await page.evaluate(() => typeof window.NetworkIsolation === 'object' &&
            typeof window.NetworkIsolation.view === 'function' && window.NetworkIsolation.OPENING[1] === 9)).toBe(true);
        // The facade is loaded after it, and opens Levels 1 to 3 where the
        // engine under it does.
        expect(await page.evaluate(() => typeof window.NetworkTrace === 'object' && typeof window.NetworkTrace.view === 'function' &&
            [1, 2, 3].every((n) => window.NetworkTrace.OPENING[n] === window.NetworkIsolation.OPENING[n]))).toBe(true);
        expect(await page.evaluate(() => Array.from(document.scripts).map((sc) => sc.getAttribute('src')).filter((src) => /network-/.test(src || ''))))
            .toEqual(['/scripts/network-isolation-engine.js', '/scripts/network-trace-engine.js']);
        const active = page.locator('#wk-nav .nt-sec:has(a.nt-row[aria-current="page"]) > .nt-split > a.nt-lnk');
        await expect(active).toHaveCount(1);
        await expect(active).toHaveAttribute('href', '/simulators/');
        await expect(active).toHaveText('Simulators');
        await expect(page.locator('main a.back-link[href="/simulators/"]')).toHaveCount(1);
        expect(errors).toEqual([]);
    });

    test('5 no errors, start to finish', async ({ page }) => {
        const { errors, m } = await open(page);
        let moves = 0;
        await play(page, m, { after: () => { moves += 1; } });
        let v = NI.view(m.shift);
        expect(v.shift.done).toBe(true);
        await expect(page.locator('#nfi-shift')).toHaveText(v.shift.text);
        for (const level of [2, 3]) {
            await pressLevel(page, m, level);
            await play(page, m, { after: () => { moves += 1; } });
            v = NI.view(m.shift);
            expect(v.shift.done).toBe(true);
            await expect(page.locator('#nfi-shift')).toHaveText(v.shift.text);
        }
        // Levels 1 and 2: six finds and five Next calls each. Level 3: six
        // names, nine acts (four of them splits) and five Next calls.
        expect(moves).toBe(11 + 11 + 20);
        expect(errors).toEqual([]);
    });

    test('6 the opening call', async ({ page }) => {
        const { m } = await open(page);
        const v = NI.view(m.shift);
        // The page opens on Level 1, the break between 112 and 111 on Trunk A.
        expect(v.level).toBe(1);
        await expect(page.locator('#nfi-level-1')).toHaveAttribute('aria-pressed', 'true');
        expect(v.jobText).toBe('Call 1 of 6. 9 controllers are offline.');
        await expect(page.locator('#nfi-job-text')).toHaveText(v.jobText);
        await expect(page.locator('#nfi-offl-hd')).toHaveText('Supervisor: offline now (9)');
        await expect(page.locator('#nfi-offl li')).toHaveCount(9);
        // The nine offline rooms are washed on All floors, on Floors 1 and 3.
        // Floor 1 is open on a desktop window (Level 1 opens where Trunk A
        // starts), and its three offline rooms are washed there.
        await expect(page.locator('#nfi-devs-f1')).toBeVisible();
        expect(await page.$$eval('#nfi-lvl-g .nfi-wash', (els) => els.map((e) => e.getAttribute('data-nfi-of')).sort()))
            .toEqual(['107', '109', '111']);
        const washed = await page.$$eval('#nfi-all-g .nfi-wash', (els) => els.map((e) => e.getAttribute('data-nfi-of')).sort());
        expect(washed).toEqual(v.lists.offline.items.map((it) => it.id).sort());
        expect(washed).toHaveLength(9);
        expect(washed.every((id) => LEVEL_OF[id] === 'F1' || LEVEL_OF[id] === 'F3')).toBe(true);
        // One drawing on offer: one chip for it and the Offline chip.
        await expect(page.locator('#nfi-chip-off')).toHaveAttribute('aria-pressed', 'true');
        expect(PRINTS_OF[1]).toEqual(['asbuilt-a']);
        await expect(page.locator('#nfi-chips .nfi-chip')).toHaveCount(2);
        await expect(page.locator('#nfi-chip-asbuilt-a')).toHaveAttribute('aria-pressed', 'false');
        for (const id of PRINT_IDS.slice(1)) await expect(page.locator('#nfi-chip-' + id)).toHaveCount(0);
        await expect(page.locator('#nfi-level-text')).toHaveText(NI.LEVELS[0].intro);
        expect(await page.$$eval('#nfi-rules li', (els) => els.map((e) => e.textContent))).toEqual(plain(NI.LEVELS[0].rules));
        await expect(page.locator('#nfi-result')).toHaveText('');
        await expect(page.locator('#nfi-next')).toHaveAttribute('aria-disabled', 'true');
        await expect(page.locator('#nfi-again')).toHaveAttribute('aria-disabled', 'true');
        await expectPageShows(page, m, '', 'opening');
        // The page's own words, and the Level 1 legend: no flaky
        // words, no flaky swatch, no row for the split marks.
        await expect(page.locator('#nfi-card p.page-intro')).toHaveText(INTRO);
        await expect(page.locator('#nfi-chips-hd')).toHaveText(CHIPS_HEAD);
        await expect(page.locator('.nfi-outro p.ref-note')).toHaveText(SCOPE);
        await expectLegend(page, 1, true, 'Level 1 opening');

        // Level 2 opens on the break between 212 and 211 on Trunk B. Its
        // button leaves the floor open as it is (Floor 1 here); its nine
        // offline rooms are on Floor 2, and its four drawings each have a
        // chip.
        await pressLevel(page, m, 2);
        await expect(page.locator('#nfi-tab-f1')).toHaveAttribute('aria-selected', 'true');
        await show(page, m, 'F2');
        const v2 = NI.view(m.shift);
        const washed2 = await page.$$eval('#nfi-lvl-g .nfi-wash', (els) => els.map((e) => e.getAttribute('data-nfi-of')).sort());
        expect(washed2).toEqual(v2.lists.offline.items.map((it) => it.id).sort());
        expect(washed2).toHaveLength(9);
        expect(washed2.every((id) => LEVEL_OF[id] === 'F2')).toBe(true);
        for (const id of PRINT_IDS) await expect(page.locator('#nfi-chip-' + id)).toHaveAttribute('aria-pressed', 'false');
        expect(PRINT_IDS).toHaveLength(4);
        await expectLegend(page, 2, true, 'Level 2 opening');
        await expectPageShows(page, m, v2.startText, 'Level 2 opening');
    });

    test('7 a miss, then a find', async ({ page }) => {
        const { m, errors } = await open(page);
        // Level 1's opening call: 308 is the end of Trunk A's run, and 111
        // the first controller past the break.
        let r = await stopAt(page, m, '308');
        expect(r.code).toBe('downstream');
        await expectPageShows(page, m, r.text, 'stop at 308');
        await expect(page.locator('#nfi-moves')).toHaveText('Moves on this call: 1. This shift: 1.');
        expect(await page.$$eval('#nfi-lvl-g .nfi-stop', (els) => els.map((e) => e.getAttribute('data-nfi-of')))).toEqual(['308']);
        expect(await page.locator(devSel('308')).getAttribute('aria-label')).toMatch(/, stopped here$/);

        r = await pressAct(page, m);
        expect([r.code, r.counted]).toEqual(['repeat', false]);
        await expectPageShows(page, m, r.text, 'stop at 308 again');
        await expect(page.locator('#nfi-moves')).toHaveText('Moves on this call: 1. This shift: 1.');

        r = await stopAt(page, m, '111');
        expect(r.code).toBe('found');
        expect(r.text.startsWith('Found it. ')).toBe(true);
        // two stops on Level 1, where one drawing is on offer
        expect(r.text).toContain(' 2 moves. The list and the drawing pointed here in one move.');
        await expectPageShows(page, m, r.text, 'stop at 111');
        for (const g of ['#nfi-all-g', '#nfi-lvl-g']) {
            expect(await page.$$eval(g + ' .nfi-x', (els) => els.map((e) => e.getAttribute('data-nfi-of'))), g).toEqual(['111']);
        }
        await expect(page.locator('#nfi-chip-asbuilt-a')).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator('#nfi-next')).toHaveAttribute('aria-disabled', 'false');

        // One drawing on offer: its notes on every floor, and no other
        // drawing's line, even with that drawing's chip left on at Level 2.
        const notes = async (L) => {
            await show(page, m, L);
            return page.$$eval('#nfi-notes li', (els) => els.map((e) => e.textContent));
        };
        for (const L of LEVEL_IDS) expect(await notes(L), L).toEqual(plain(NI.notes(L, ['asbuilt-a'])));
        expect(await notes('F2')).toEqual(['Trunk A drawing: only passes through the riser on this floor.']);
        expect(await notes('R')).toEqual(['Trunk A drawing: nothing on this floor.']);
        await pressLevel(page, m, 2);
        await page.locator('#nfi-chip-asbuilt-b').click();
        m.prints['asbuilt-b'] = true;
        const lines = () => page.$$eval('#nfi-all-g polyline', (els) => els.map((e) => e.getAttribute('class')).sort());
        expect(await lines()).toEqual(['nfi-r-a', 'nfi-r-b']);
        // On Floor 1, where Trunks A and B both run, Level 2 draws both.
        await show(page, m, 'F1');
        const floorLines = () => page.$$eval('#nfi-lvl-g polyline', (els) => els.map((e) => e.getAttribute('class')).sort());
        expect(await floorLines()).toEqual(['nfi-r-a', 'nfi-r-b']);
        await show(page, m, 'R');
        await pressLevel(page, m, 1);
        expect(await lines(), 'Level 1 draws Trunk A alone').toEqual(['nfi-r-a']);
        // and on the floor open in the stage, Floor 1 at this width
        expect(shownOf(m)).toBe('F1');
        expect(await floorLines(), 'Level 1 draws Trunk A alone on Floor 1').toEqual(['nfi-r-a']);
        await expect(page.locator('#nfi-chip-asbuilt-b')).toHaveCount(0);
        await expectLegend(page, 1, true, 'back on Level 1');
        await expectPageShows(page, m, NI.view(m.shift).startText, 'back on Level 1');
        expect(errors).toEqual([]);
    });

    test('8 a whole Level 1 shift', async ({ page }) => {
        const { m, errors } = await open(page);
        let checked = 0;
        await play(page, m, {
            after: async (r) => { await expectPageShows(page, m, r.text); checked += 1; },
        });
        const v = NI.view(m.shift);
        expect(checked).toBe(11);
        expect(v.shift.moves).toBe(6);
        await expect(page.locator('#nfi-moves')).toHaveText('Moves on this call: 1. This shift: 6.');
        expect(v.shift.text.startsWith('Shift done: ')).toBe(true);
        await expect(page.locator('#nfi-shift')).toHaveText(v.shift.text);
        await expect(page.locator('#nfi-result')).toContainText(v.shift.text);
        await expect(page.locator('#nfi-score-list li')).toHaveCount(6);
        await expect(page.locator('#nfi-again')).toHaveAttribute('aria-disabled', 'false');
        expect(errors).toEqual([]);
    });

    test('9 Level 3 opens on a name', async ({ page }) => {
        const { m } = await open(page);
        const start = await pressLevel(page, m, 3);
        await expect(page.locator('#nfi-result')).toHaveText(start);
        await expect(page.locator('#nfi-level-text')).toHaveText(NI.LEVELS[2].intro);
        expect(await page.$$eval('#nfi-rules li', (els) => els.map((e) => e.textContent))).toEqual(plain(NI.LEVELS[2].rules));
        await expect(page.locator('#nfi-level-3')).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator('#nfi-level-2')).toHaveAttribute('aria-pressed', 'false');
        await expect(page.locator('#nfi-level-1')).toHaveAttribute('aria-pressed', 'false');
        await expect(page.locator('#nfi-names')).toBeVisible();
        expect(await page.$$eval('#nfi-names .nfi-name', (els) => els.map((e) => e.textContent)))
            .toEqual(plain(NI.NAMES).map((n) => n.label));
        await expect(page.locator('#nfi-act')).toHaveText('Name the problem first');
        await expect(page.locator('#nfi-act')).toHaveAttribute('aria-disabled', 'true');
        await expectPageShows(page, m, start, 'Level 3 dealt');
        // The Level 3 legend: both swatches on the fixed row, and the row
        // for the split marks under it.
        await expectLegend(page, 3, true, 'Level 3 dealt');

        // The opening call is one controller offline on its own (room 105,
        // without power), so a break is wrong.
        let r = await pressName(page, m, 'break');
        expect([r.code, r.counted]).toEqual(['name-wrong', true]);
        await expectPageShows(page, m, r.text, 'a wrong name');
        await expect(page.locator('#nfi-name-break')).toHaveText('No. A break in the cable');
        await expect(page.locator('#nfi-moves')).toHaveText('Moves on this call: 1. This shift: 1.');
        const firstWrong = r;

        r = await pressName(page, m, 'break');
        expect([r.code, r.counted]).toEqual(['name-repeat', false]);
        expect(r.text).toContain(firstWrong.reason);
        expect(firstWrong.reason.length).toBeGreaterThan(0);
        await expectPageShows(page, m, r.text, 'the same wrong name again');
        await expect(page.locator('#nfi-moves')).toHaveText('Moves on this call: 1. This shift: 1.');

        r = await pressName(page, m, 'alone');
        expect([r.code, r.counted]).toEqual(['name-right', false]);
        await expectPageShows(page, m, r.text, 'the right name');
        await expect(page.locator('#nfi-name-alone')).toHaveText('Yes. One controller offline on its own');
        await expect(page.locator('#nfi-name-alone')).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator('#nfi-act')).not.toHaveText('Name the problem first');
        await pick(page, m, '105');
        await expect(page.locator('#nfi-act')).toHaveText('Stop at 105');
        await expect(page.locator('#nfi-act')).toHaveAttribute('aria-disabled', 'false');
        await expectPageShows(page, m, r.text, 'a controller selected after the name');

        // Call 2 is Trunk A's failed port: one whole trunk offline. A break
        // may be its cause, so naming one is free, the button reads
        // "Maybe. " in its own colours and is not pressed, and the call
        // still waits for the whole-trunk name. Once the router has found
        // the port, the maybe still reads "Maybe. ": it was never a wrong
        // name, and the score never counted it as one.
        r = await pressAct(page, m);
        expect(r.code).toBe('found');
        r = await pressNext(page, m);
        expect(plain(NI.truth(m.shift))).toEqual([{ kind: 'port', net: 'A', at: 0 }]);
        await expectPageShows(page, m, r.text, 'call 2');
        r = await pressName(page, m, 'break');
        expect([r.code, r.counted]).toEqual(['name-maybe', false]);
        await expectPageShows(page, m, r.text, 'a maybe');
        await expect(page.locator('#nfi-name-break')).toHaveText('Maybe. A break in the cable');
        await expect(page.locator('#nfi-name-break')).not.toHaveClass(/nfi-wrong/);
        await expect(page.locator('#nfi-name-break')).not.toHaveClass(/nfi-right/);
        await expect(page.locator('#nfi-name-break')).toHaveAttribute('aria-pressed', 'false');
        await expect(page.locator('#nfi-moves')).toHaveText('Moves on this call: 0. This shift: 2.');
        await expect(page.locator('#nfi-act')).toHaveText('Name the problem first');
        r = await pressName(page, m, 'whole');
        expect([r.code, r.counted]).toEqual(['name-right', false]);
        await expectPageShows(page, m, r.text, 'the whole-trunk name');
        await expect(page.locator('#nfi-name-whole')).toHaveText('Yes. One whole trunk offline: its port or its cable');
        await expect(page.locator('#nfi-name-whole')).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator('#nfi-name-break')).toHaveText('Maybe. A break in the cable');
        r = await stopAt(page, m, 'ROUTER');
        expect(r.code).toBe('found');
        await expectPageShows(page, m, r.text, 'the failed port found at the router');
        await expect(page.locator('#nfi-name-break')).toHaveText('Maybe. A break in the cable');
        await expect(page.locator('#nfi-name-break')).not.toHaveClass(/nfi-wrong/);
        await expect(page.locator('#nfi-names button.nfi-wrong')).toHaveCount(NI.view(m.shift).moves.wrongNames);
        await expect(page.locator('#nfi-moves')).toHaveText('Moves on this call: 1. This shift: 3.');

        // A break before Trunk A's first controller, with a break named
        // first: a maybe, then the whole-trunk name. The stop that finds
        // the break turns the maybe to "Yes. ", so the closed call shows
        // two names marked "Yes. " (codebase-issues #360). Seed 16's first
        // call is that break (test 19).
        const start16 = await pressNew(page, m, 16);
        expect(NI.view(m.shift).seed).toBe(16);
        expect(plain(NI.truth(m.shift))).toEqual([{ kind: 'trunk-dark', net: 'A', at: 0 }]);
        await expectPageShows(page, m, start16, 'seed 16 dealt');
        r = await pressName(page, m, 'break');
        expect([r.code, r.counted]).toEqual(['name-maybe', false]);
        await expectPageShows(page, m, r.text, 'seed 16: a maybe');
        await expect(page.locator('#nfi-name-break')).toHaveText('Maybe. A break in the cable');
        r = await pressName(page, m, 'whole');
        expect([r.code, r.counted]).toEqual(['name-right', false]);
        await expectPageShows(page, m, r.text, 'seed 16: the whole-trunk name');
        r = await stopAt(page, m, 'ROUTER');
        expect(r.code).toBe('found');
        await expectPageShows(page, m, r.text, 'seed 16: the break found at the router');
        for (const [id, words] of [['break', 'Yes. A break in the cable'], ['whole', 'Yes. One whole trunk offline: its port or its cable']]) {
            await expect(page.locator('#nfi-name-' + id)).toHaveText(words);
            await expect(page.locator('#nfi-name-' + id)).toHaveAttribute('aria-pressed', 'true');
        }
        await expect(page.locator('#nfi-names button.nfi-right')).toHaveCount(2);
        await expect(page.locator('#nfi-names button.nfi-wrong')).toHaveCount(0);
    });

    test('10 a talker call', async ({ page }) => {
        const { m, errors } = await open(page);
        await pressLevel(page, m, 3);
        // A drawn 291 is stepped to 292, whose first call is a troublemaker on Trunk B.
        const start = await pressNew(page, m, 291);
        let v = NI.view(m.shift);
        expect(v.seed).toBe(292);
        expect(plain(NI.truth(m.shift))[0].kind).toBe('talker');
        await expectPageShows(page, m, start, 'a talker call dealt');
        await expect(page.locator('#nfi-flak-hd')).toBeVisible();
        await expect(page.locator('#nfi-flak-hd')).toHaveText(v.lists.flaky.head);
        await expect(page.locator('#nfi-flak li')).toHaveCount(20);
        await expect(page.locator('#nfi-offl')).toBeHidden();

        let r = await pressName(page, m, 'talker');
        expect(r.code).toBe('name-right');
        v = NI.view(m.shift);
        expect(v.unit).toBe('split');
        await expectPageShows(page, m, r.text, 'named');

        let splits = 0;
        let bothLists = 0;
        let swatchesSeen = 0;
        let columnAt360 = 0;
        for (let guard = 0; guard < 12 && !NI.view(m.shift).phase.match(/closed|done/); guard++) {
            const move = NI.player('evidence', plain(NI.view(m.shift)));
            await pick(page, m, move.device);
            const label = NI.describe(m.shift, move.device).act.label;
            expect(label).toBe('Split the trunk past ' + move.device);
            await expect(page.locator('#nfi-act')).toHaveText(label);
            r = await pressAct(page, m);
            splits += 1;
            v = NI.view(m.shift);
            await expectPageShows(page, m, r.text, 'split ' + splits);
            if (v.phase === 'work') {
                // The cut-off part is offline under the open split, so washed.
                const washed = await page.$$eval('#nfi-all-g .nfi-wash', (els) => els.map((e) => e.getAttribute('data-nfi-of')).sort());
                expect(washed, 'split ' + splits + ': the cut-off boxes').toEqual(v.split.cutOff.slice().sort());
                expect(washed.length).toBeGreaterThan(0);
                expect(await page.$$eval('#nfi-all-g .nfi-split', (els) => els.map((e) => e.getAttribute('data-nfi-of'))))
                    .toEqual([v.split.past, v.split.past]);
                // Suspects are marked and spoken.
                expect(v.suspects.length).toBeGreaterThan(1);
                const sus = await page.$$eval('#nfi-all-g .nfi-sus', (els) => els.map((e) => e.getAttribute('data-nfi-of')).sort());
                expect(sus).toEqual(v.suspects.slice().sort());
                for (const id of v.suspects) {
                    expect(await page.locator(devSel(id)).getAttribute('aria-label'), id).toMatch(/, suspect$/);
                }
                // The legend's second row draws the two marks now on the
                // plan as the plan draws them: the same stroke, width, dash
                // and fill, and bars of the same length.
                const look = await page.evaluate(() => {
                    const paint = (el) => { const cs = getComputedStyle(el); return [cs.stroke, cs.strokeWidth, cs.strokeDasharray, cs.fill].join(' | '); };
                    const lens = (sel) => Array.from(document.querySelectorAll(sel)).map((el) => el.getTotalLength());
                    return {
                        sus: [paint(document.querySelector('#nfi-lg-split .nfi-sus')), paint(document.querySelector('#nfi-all-g .nfi-sus'))],
                        bar: [paint(document.querySelector('#nfi-lg-split .nfi-split')), paint(document.querySelector('#nfi-all-g .nfi-split'))],
                        legendBars: lens('#nfi-lg-split .nfi-split'),
                        planBars: lens('#nfi-all-g .nfi-split'),
                    };
                });
                expect(look.sus[0], 'split ' + splits + ': the dashed swatch is drawn as the suspect box').toBe(look.sus[1]);
                expect(look.bar[0], 'split ' + splits + ': the bar swatch is drawn as the split bars').toBe(look.bar[1]);
                expect(look.legendBars).toHaveLength(2);
                expect(look.planBars).toHaveLength(2);
                for (const len of look.legendBars.concat(look.planBars)) expect(len).toBeCloseTo(10, 1);
                // Every legend row's words start at one x: here at 1440, and
                // on the first open split at 360 too. The window then goes
                // back to 1440 and the page is held to the mirror again, so
                // the trip changed nothing. The page answers a resize from a
                // media-query listener, which runs on a later frame than the
                // resize itself, so each read first waits for the All floors
                // drawing to reach where that listener puts it: into the
                // tabbed panel under 1100px, back into the navigator, shown,
                // from 1100px.
                await expectOneLegendColumn(page, 'split ' + splits + ', 1440');
                if (swatchesSeen === 0) {
                    await page.setViewportSize({ width: 360, height: 740 });
                    await expect(page.locator('#nfi-plan > #nfi-view-all')).toBeAttached();
                    await expectOneLegendColumn(page, 'split ' + splits + ', 360');
                    await page.setViewportSize({ width: 1440, height: 900 });
                    await expect(page.locator('#nfi-ov-frame > #nfi-view-all')).toBeVisible();
                    await expectPageShows(page, m, r.text, 'split ' + splits + ', back at 1440');
                    columnAt360 += 1;
                }
                swatchesSeen += 1;
                if (v.lists.flaky.items.length && v.lists.offline.items.length) {
                    bothLists += 1;
                    // The flaky list has its own heading and its own rule.
                    await expect(page.locator('#nfi-flak-hd')).toBeVisible();
                    await expect(page.locator('#nfi-flak-hd')).toHaveText(/^Supervisor: flaky now \(\d+\)$/);
                    await expect(page.locator('#nfi-offl-hd')).toHaveText(/^Supervisor: offline now \(\d+\)$/);
                    const rules = await page.evaluate(() => ({
                        off: getComputedStyle(document.querySelector('#nfi-offl li')).borderLeftStyle,
                        flk: getComputedStyle(document.querySelector('#nfi-flak li')).borderLeftStyle,
                    }));
                    expect(rules).toEqual({ off: 'solid', flk: 'dashed' });
                }
            }
        }
        v = NI.view(m.shift);
        expect(r.code).toBe('found');
        expect(v.phase).toBe('closed');
        expect(v.moves.splits).toBe(splits);
        expect(splits, 'found within the bound').toBeLessThanOrEqual(v.par);
        expect(v.par).toBe(NI.splitsFor(20));
        expect(bothLists, 'a split with the troublemaker in the connected part was seen').toBeGreaterThan(0);
        expect(swatchesSeen, 'the legend swatches were held to the marks on an open split').toBeGreaterThan(0);
        expect(columnAt360, 'the legend column was measured at 360 on an open split').toBe(1);
        await expectLegend(page, 3, true, 'a talker call closed');
        await expect(page.locator('#nfi-all-g .nfi-found.nfi-talk')).toHaveCount(1);
        expect(errors).toEqual([]);
    });

    test('11 new shift, same shift again', async ({ browser, baseURL }) => {
        test.setTimeout(120_000);
        // Each level's own opening seed is drawn. The engine steps it to
        // the first seed that opens on another call: two steps at Level 1
        // (seed 10 opens on the same break as 9), one at Levels 2 and 3.
        for (const [level, draw, to] of [[1, 9, 11], [2, 36, 37], [3, 291, 292]]) {
            const context = await browser.newContext({ baseURL });
            const page = await context.newPage();
            await page.addInitScript((seed) => { Math.random = () => (seed + 0.5) / 4294967296; }, draw);
            const { m, errors } = await open(page);
            if (level > 1) await pressLevel(page, m, level);
            const opening = NI.newShift(level, NI.OPENING[level]);
            expect(NI.OPENING[level]).toBe(draw);
            // The engine steps the seed: the draw deals the opening call first.
            expect(plain(NI.truth(NI.newShift(level, draw)))[0]).toEqual(plain(NI.truth(opening))[0]);
            const stepped = NI.nextShift(level, draw, opening);
            expect(stepped.seed).toBe(to);

            await page.locator('#nfi-new').click();
            m.shift = NI.nextShift(level, Math.floor(((draw + 0.5) / 4294967296) * 4294967296), m.shift);
            m.sel = null;
            m.again = '';
            expect(NI.view(m.shift).seed).toBe(to);
            await expectPageShows(page, m, NI.view(m.shift).startText, `level ${level}, New shift`);
            // Not the shift of the seed drawn.
            const notDrawn = NI.view(NI.newShift(level, draw));
            const seen = await page.locator('#nfi-job-text').textContent();
            const cellsSeen = await page.$$eval('#nfi-offl li, #nfi-flak li', (els) => els.map((e) => e.textContent));
            const cellsDrawn = notDrawn.lists.offline.items.concat(notDrawn.lists.flaky.items).map((it) => it.short + ' ' + it.address);
            expect(seen + cellsSeen.join(), 'the page did not deal the seed it drew').not.toBe(notDrawn.jobText + cellsDrawn.join());

            // The level already shown, pressed again, keeps its shift: one
            // counted move in, the call, the moves and the seed stay as they
            // were. A deal there would bring back the level's opening shift,
            // which is the shift of the seed drawn, so the page would show
            // that shift's call and lists, and no moves.
            let made = null;
            await play(page, m, {
                until: (v) => v.moves.total > 0,
                after: async (r) => { made = r; await expectPageShows(page, m, r.text); },
            });
            const shown = () => page.evaluate(() => ({
                job: document.getElementById('nfi-job-text').textContent,
                moves: document.getElementById('nfi-moves').textContent,
                cells: Array.from(document.querySelectorAll('#nfi-offl li, #nfi-flak li')).map((e) => e.textContent),
            }));
            const before = await shown();
            expect(before.moves, `level ${level}: one counted move made`).toBe('Moves on this call: 1. This shift: 1.');
            await page.locator('#nfi-level-' + level).click();
            const after = await shown();
            expect(after, `level ${level}: its own button pressed again`).toEqual(before);
            expect(after.job + after.cells.join(), `level ${level}: not dealt again`).not.toBe(notDrawn.jobText + cellsDrawn.join());
            await expect(page.locator('#nfi-level-' + level)).toHaveAttribute('aria-pressed', 'true');
            await expectPageShows(page, m, made.text, `level ${level}, its own button pressed again`);

            await play(page, m, { after: async (r) => { await expectPageShows(page, m, r.text); } });
            const first = NI.view(m.shift);
            expect(first.shift.done).toBe(true);
            const firstScore = await page.$$eval('#nfi-score-list li', (els) => els.map((e) => e.textContent));
            // The same player on the seed drawn, in Node only, scores other calls.
            expect(firstScore.join('|'), 'the score names the stepped shift\'s calls').not.toBe(
                playInNode(NI.newShift(level, draw)).score.map((s) => s.text).join('|'));

            // Same shift again: the same six calls, checked against newShift(level, to).
            const start = await pressAgain(page, m);
            expect(plain(NI.truth(m.shift))).toEqual(plain(NI.truth(NI.newShift(level, to))));
            await expectPageShows(page, m, start, `level ${level}, Same shift again`);
            await expect(page.locator('#nfi-again-text')).toHaveText('');
            // One wasted move on the first call, so the count differs.
            const v0 = NI.view(m.shift);
            let wasted;
            if (v0.names.length) {
                const right = NI.read(plain(v0)).name;
                wasted = await pressName(page, m, v0.names.find((n) => n.id !== right).id);
            } else {
                wasted = await stopAt(page, m, 'SWITCH');
            }
            expect(wasted.counted).toBe(true);
            await expectPageShows(page, m, wasted.text, 'the wasted move');
            const calls = [];
            await play(page, m, {
                after: async (r, move) => {
                    await expectPageShows(page, m, r.text);
                    if (move.type === 'next') calls.push(NI.view(m.shift).jobText);
                },
            });
            const second = NI.view(m.shift);
            expect(second.shift.done).toBe(true);
            expect(second.shift.moves).toBe(first.shift.moves + 1);
            expect(calls).toHaveLength(5);
            const secondScore = await page.$$eval('#nfi-score-list li', (els) => els.map((e) => e.textContent));
            // The same calls: every score row names the same fault, and only
            // the first call's count changed.
            const summary = (t) => t.replace(/^Call \d+: \d+ moves?\. /, '');
            expect(secondScore.map(summary)).toEqual(firstScore.map(summary));
            expect(secondScore.slice(1)).toEqual(firstScore.slice(1));
            const again = NI.againText(second.shift.moves, first.shift.moves);
            expect(again).toBe(`Last time on this shift: ${first.shift.moves} moves. This time: ${second.shift.moves}.`);
            await expect(page.locator('#nfi-again-text')).toHaveText(again);
            expect(errors).toEqual([]);
            await context.close();
        }
    });

    test('12 nothing leaks', () => {
        expect(INLINE_SCRIPT.length, 'sanity: the inline script was found').toBeGreaterThan(5000);
        expect(INLINE_SCRIPT).toContain('NI.view(');
        for (const banned of ['truth(', 'deals(', 'shiftFrom(', 'player(', '.read(', 'Found it', 'The break is']) {
            expect(INLINE_SCRIPT.includes(banned), 'the page script must not hold ' + banned).toBe(false);
        }
        expect(INLINE_SCRIPT.split('Math.random').length - 1, 'Math.random exactly once').toBe(1);
        // Every use of the engine, read from the code: only members on the
        // written list, and no other way in.
        const used = engineUses(INLINE_SCRIPT);
        expect(used.bad, 'every use of the engine is a member access on NI').toEqual([]);
        expect(used.members.filter((name) => !PAGE_ENGINE_MEMBERS.includes(name)), 'engine members off the written list').toEqual([]);
        expect(used.members, 'sanity: the uses were found').toContain('view');
        expect(used.uses, 'sanity: the uses were found').toBeGreaterThan(20);
        expect(PAGE_ENGINE_MEMBERS.filter((name) => SPEC_ONLY_MEMBERS.includes(name)), 'the list holds no specs-only member').toEqual([]);
        expect(SPEC_ONLY_MEMBERS.every((name) => typeof NI[name] === 'function'), 'sanity: the specs-only members exist').toBe(true);
    });

    test('13 phone, 360 by 740, both themes', async ({ page }) => {
        test.setTimeout(120_000);
        for (const theme of ['dark', 'light']) {
            const { m, errors } = await open(page, { theme, width: 360, height: 740 });
            expect(await page.locator('html').getAttribute('data-theme')).toBe(theme);
            const problems = [];
            let views = 0;
            const sweep = async (label) => {
                const r = await sidewaysInEveryView(page, m, theme + ', ' + label, { minLevelWidth: 330 });
                problems.push(...r.problems);
                views += r.views;
            };
            await sweep('Level 1 opening');
            expectThreeByTwo(await tabGrid(page), theme);
            await expectLevelButtonsFit(page, theme + ' 360');
            await pressLevel(page, m, 2);
            await sweep('Level 2 opening');
            await pressLevel(page, m, 3);
            await sweep('Level 3 opening');
            await play(page, m, { until: untilCall(3, 'name') });
            await pressName(page, m, 'router');
            expect(NI.view(m.shift).lists.offline.items).toHaveLength(38);
            await expect(page.locator('#nfi-offl li')).toHaveCount(38);
            await sweep('the router call');
            await play(page, m, { until: untilCall(6, 'work') });
            const move = NI.player('evidence', plain(NI.view(m.shift)));
            await stopAt(page, m, move.device);
            expect(NI.view(m.shift).split).not.toBeNull();
            await sweep('a split open');
            await play(page, m);
            expect(NI.view(m.shift).shift.done).toBe(true);
            await sweep('a shift done');
            expect(views).toBe(36);
            expect(problems).toEqual([]);
            expect(errors).toEqual([]);
        }
    });

    test('14 320 wide', async ({ page }) => {
        const { m, errors } = await open(page, { width: 320, height: 740 });
        const problems = [];
        let views = 0;
        const sweep = async (label) => {
            const r = await sidewaysInEveryView(page, m, label);
            problems.push(...r.problems);
            views += r.views;
        };
        await sweep('Level 1 opening');
        await expectLevelButtonsFit(page, '320');
        await pressLevel(page, m, 2);
        await sweep('Level 2 opening');
        await pressLevel(page, m, 3);
        await sweep('Level 3 opening');
        await play(page, m, { until: untilCall(3, 'name') });
        await sweep('the router call');
        expect(views).toBe(24);
        expect(problems).toEqual([]);
        expect(errors).toEqual([]);
    });

    test('15 in between, 800 by 900', async ({ page }) => {
        const { m, errors } = await open(page, { width: 800, height: 900 });
        const [stage, nav, ev] = await rectsOf(page, ['#nfi-pane-stage', '#nfi-pane-nav', '#nfi-pane-ev']);
        // Two columns, the stage on the left over both rows, the call then
        // the evidence on the right.
        expect(stage.right, 'the stage is left of the call').toBeLessThanOrEqual(nav.left + 1);
        expect(Math.abs(nav.left - ev.left), 'the call and the evidence share the right column').toBeLessThanOrEqual(1);
        expect(ev.top, 'the evidence is under the call').toBeGreaterThanOrEqual(nav.bottom - 1);
        expect(stage.top).toBeLessThanOrEqual(nav.top + 1);
        expectThreeByTwo(await tabGrid(page), '800');
        await expect(page.locator('#nfi-tab-all')).toBeVisible();
        const r = await sidewaysInEveryView(page, m, '800');
        expect(r.views).toBe(6);
        expect(r.problems).toEqual([]);
        expect(errors).toEqual([]);
    });

    test('16 desktop, 1440 by 900', async ({ page }) => {
        const { m, errors } = await open(page, { width: 1440, height: 900 });
        const [nav, stage, ev] = await rectsOf(page, ['#nfi-pane-nav', '#nfi-pane-stage', '#nfi-pane-ev']);
        expect(nav.right).toBeLessThanOrEqual(stage.left + 1);
        expect(stage.right).toBeLessThanOrEqual(ev.left + 1);
        expect([nav.width, stage.width, ev.width].every((w) => w > 300)).toBe(true);
        expect(Math.max(nav.top, stage.top, ev.top) - Math.min(nav.top, stage.top, ev.top), 'side by side').toBeLessThanOrEqual(1);
        await expect(page.locator('#nfi-tab-all')).toBeHidden();
        expect(await page.evaluate(() => document.getElementById('nfi-ov-frame').contains(document.getElementById('nfi-view-all')))).toBe(true);
        await expect(page.locator('#nfi-view-all')).toBeVisible();
        await expect(page.locator('#nfi-band-f1')).toHaveAttribute('aria-current', 'true');
        await expect(page.locator('.nfi-band[aria-current]')).toHaveCount(1);
        await show(page, m, 'F3');
        await expect(page.locator('#nfi-band-f3')).toHaveAttribute('aria-current', 'true');
        await expect(page.locator('.nfi-band[aria-current]')).toHaveCount(1);
        await show(page, m, 'F2');

        // scrollIntoView() on #nfi-game honours its scroll-margin-top.
        // Instant, so the boxes are read where the scroll ends, not on the
        // way there (the site scrolls smoothly). Retried until it holds:
        // a smooth scroll the tab press started can still be moving the
        // page when the instant one lands, and under load this read the
        // boxes mid-way once. A layout that does not fit still fails.
        await expect(async () => {
            await page.locator('#nfi-game').evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
            const fit = await page.evaluate(() => {
                const r = (el) => el.getBoundingClientRect();
                const navBottom = r(document.querySelector('#wk-view')).bottom;
                const floor = r(document.querySelector('#wk-status')).top;
                const left = r(document.querySelector('#wk-side')).right;
                const W = innerWidth;
                const within = (el) => { const b = r(el); return b.width > 0 && b.top >= navBottom - 0.5 && b.bottom <= floor + 0.5 && b.left >= left - 0.5 && b.right <= W + 0.5; };
                const tabs = Array.from(document.querySelectorAll('.nfi-tab')).filter((t) => r(t).width > 0);
                return {
                    tabs: tabs.length,
                    tabsIn: tabs.every(within),
                    drawing: within(document.getElementById('nfi-lvl-svg')),
                    act: within(document.getElementById('nfi-act')),
                };
            });
            expect(fit).toEqual({ tabs: 5, tabsIn: true, drawing: true, act: true });
        }).toPass({ timeout: 10_000 });

        await expectDevicesOnBoxes(page, m, '1440');
        await expectBandsOverFloors(page, m, '1440');
        expect(errors).toEqual([]);
    });

    test('17 1200 by 800', async ({ page }) => {
        const { m, errors } = await open(page, { width: 1200, height: 800 });
        expect(await page.evaluate(() => document.getElementById('nfi-ov-frame').contains(document.getElementById('nfi-view-all')))).toBe(true);
        await expect(page.locator('#nfi-view-all')).toBeVisible();
        await expect(page.locator('#nfi-tab-all')).toBeHidden();
        const [nav, stage, ev] = await rectsOf(page, ['#nfi-pane-nav', '#nfi-pane-stage', '#nfi-pane-ev']);
        expect(nav.right).toBeLessThanOrEqual(stage.left + 1);
        expect(ev.top, 'the evidence sits under the stage').toBeGreaterThanOrEqual(stage.bottom - 1);
        expect(ev.left).toBeGreaterThanOrEqual(stage.left - 1);
        expect(ev.right).toBeLessThanOrEqual(stage.right + 1);
        const r = await sidewaysInEveryView(page, m, '1200');
        expect(r.views).toBe(5);
        expect(r.problems).toEqual([]);
        expect(errors).toEqual([]);
    });

    test('18 a short laptop, 1366 by 650', async ({ page }) => {
        const { m, errors } = await open(page, { width: 1366, height: 650 });
        let levels = 0;
        for (const level of LEVEL_NUMS) {
            if (level > 1) await pressLevel(page, m, level);
            const s = await page.evaluate(() => {
                const svg = document.getElementById('nfi-all-svg');
                const w = svg.getBoundingClientRect().width;
                const tags = Array.from(svg.querySelectorAll('.nfi-t-tag'));
                return {
                    width: w,
                    tags: tags.length,
                    smallest: Math.min(...tags.map((t) => parseFloat(getComputedStyle(t).fontSize) * (w / 336))),
                };
            });
            levels += 1;
            expect(s.width, 'level ' + level).toBeGreaterThanOrEqual(336);
            expect(s.tags).toBe(46);
            expect(s.smallest + 1e-9, 'level ' + level + ': a tag\'s rendered size').toBeGreaterThanOrEqual(9.5);
        }
        expect(levels).toBe(3);
        expect(errors).toEqual([]);
    });

    test('19 words fit, and clear the marks', async ({ playwright, baseURL }) => {
        test.setTimeout(360_000);
        const browser = await playwright.chromium.launch({ args: ['--font-render-hinting=none'] });
        const failures = [];
        const counts = { fit: 0, patterns: 0, sel: 0, sus: 0, found: 0, stop: 0, x: 0 };
        const statesForPatterns = [];
        // Every contact NAMED_CONTACTS allows is recorded, with the largest
        // value of what its entry bounds (the depth, or E2's reach).
        const named = {};
        NAMED_CONTACTS.forEach((e) => { named[e.id] = { seen: 0, deepest: 0 }; });
        try {
            for (const width of [360, 1440]) {
                const context = await browser.newContext({ baseURL });
                await context.addInitScript(installGeo);
                const page = await context.newPage();
                const { m, errors } = await open(page, { width, height: 900 });
                await page.evaluate(() => document.fonts.ready);
                const words = {};
                const rootOf = (view) => (view === 'ALL' ? 'nfi-all-g' : 'nfi-lvl-g');
                const geo = async (view, withWords) => {
                    await show(page, m, view);
                    const g = await page.evaluate(([id, ww]) => window.__nfiGeo(id, ww), [rootOf(view), !!withWords]);
                    expect(g.shown, `${width} ${view} is on screen`).toBe(true);
                    if (withWords) words[view] = g.words;
                    return g;
                };
                const viewsHere = VIEWS;
                const fitAndPatterns = async (state) => {
                    for (const view of viewsHere) {
                        const g = await geo(view, true);
                        const where = `${width} ${view} (${state})`;
                        for (const w of g.words) {
                            if (!w.of || !CONTROLLERS.has(w.of) || !/\bnfi-t-(id|tag)\b/.test(w.cls)) continue;
                            counts.fit += 1;
                            if (!inside(w.box, grow(g.rooms[w.of], -1))) {
                                failures.push(`${where}: "${w.text}" ${fmt(w.box)} is not a unit inside ${w.of}'s box ${fmt(g.rooms[w.of])}`);
                            }
                        }
                        for (const p of g.pats) {
                            for (const w of g.words) {
                                if (/\bnfi-t-end\b/.test(w.cls)) continue;      // END sits on its own opaque box
                                counts.patterns += 1;
                                if (overlaps(p.box, w.box)) failures.push(`${where}: ${p.of}'s pattern ${fmt(p.box)} meets "${w.text}" ${fmt(w.box)}`);
                            }
                        }
                    }
                    statesForPatterns.push(width + ' ' + state);
                };
                const checkMarks = async (view, kinds, state) => {
                    const g = await geo(view, false);
                    const W = words[view].filter(isMarkWord);
                    const mk0 = NI.view(m.shift).marks[0];
                    let n = 0;
                    for (const mk of g.marks) {
                        if (!kinds.includes(mk.kind)) continue;
                        n += 1;
                        for (const w of W) {
                            counts[mk.kind] += 1;
                            const d = markContact(mk, w);
                            if (d <= 0) continue;
                            const c = { view, mk, w, down: mk0 && mk0.type === 'break' ? mk0.down : null };
                            const e = NAMED_CONTACTS.find((x) => x.test(c));
                            // What the entry bounds: the depth, or its own reach.
                            const q = e && e.reach ? e.reach(c) : d;
                            if (e && q <= e.bound + 1e-6) {
                                named[e.id].seen += 1;
                                named[e.id].deepest = Math.max(named[e.id].deepest, q);
                                continue;
                            }
                            failures.push(`${width} ${view} (${state}): ${mk.kind} on ${mk.of} ${fmt(mk.box)} (stroke ${mk.sw}) ` +
                                `meets "${w.text}" (${w.of || w.cls}) ${fmt(w.box)} by ${Math.round(d * 100) / 100}` +
                                (e ? ` (${e.reach ? 'reach ' + Math.round(q * 100) / 100 : 'deeper'}, past ${e.id}'s bound ${e.bound})` : ''));
                        }
                    }
                    return n;
                };
                const marksOnTheirViews = async (state) => {
                    const v = NI.view(m.shift);
                    const mk = v.marks[0];
                    if (mk && mk.type === 'break') {
                        expect(await checkMarks(LEVEL_OF[mk.down], ['x'], state)).toBe(1);
                        expect(await checkMarks('ALL', ['x'], state)).toBe(1);
                    } else if (mk) {
                        expect(await checkMarks(LEVEL_OF[mk.device], ['found'], state)).toBe(1);
                        expect(await checkMarks('ALL', ['found'], state)).toBe(1);
                    }
                    if (v.suspects && v.phase === 'work') {
                        const levels = [...new Set(v.suspects.map((id) => LEVEL_OF[id]))];
                        let n = 0;
                        for (const L of levels) n += await checkMarks(L, ['sus'], state);
                        expect(n).toBe(v.suspects.length);
                        expect(await checkMarks('ALL', ['sus'], state)).toBe(v.suspects.length);
                    }
                };

                // Every word in its box, in both views (the words never move):
                // on Level 1's opening, then the rest on Levels 2 and 3.
                await fitAndPatterns('Level 1 opening');
                await pressLevel(page, m, 2);
                await fitAndPatterns('the opening call');
                // A device selected, every device in turn, in both views.
                for (const L of LEVEL_IDS) {
                    for (const d of NI.view(m.shift).devices.filter((x) => x.level === L)) {
                        await pick(page, m, d.id);
                        expect(await checkMarks(L, ['sel'], d.id + ' selected')).toBe(1);
                        expect(await checkMarks('ALL', ['sel'], d.id + ' selected')).toBe(1);
                    }
                }
                // Stopped at: every device the opening call can miss at.
                const v1 = NI.view(m.shift);
                const finders = ['211', '212'];
                for (const L of LEVEL_IDS) {
                    for (const d of v1.devices.filter((x) => x.level === L && !finders.includes(x.id))) {
                        const r = await stopAt(page, m, d.id);
                        expect(r.code === 'found', d.id).toBe(false);
                    }
                }
                for (const L of LEVEL_IDS) {
                    const n = await checkMarks(L, ['stop'], 'stopped everywhere');
                    expect(n, L).toBe(NI.view(m.shift).devices.filter((x) => x.level === L && x.stopped).length);
                }
                // Found: the cross of each Level 2 break, the IP call's
                // patterns before it is found.
                let r = await stopAt(page, m, '212');
                expect(r.code).toBe('found');
                await marksOnTheirViews('Level 2 call 1 found');
                for (let call = 2; call <= 6; call++) {
                    await pressNext(page, m);
                    if (call === 6) await fitAndPatterns('the IP call');
                    await play(page, m, { until: (v) => v.phase !== 'work' });
                    await marksOnTheirViews('Level 2 call ' + call + ' found');
                }
                // Level 3: the found boxes, the router call's patterns, and a
                // talker call with a split open, its suspects at every split.
                await pressLevel(page, m, 3);
                for (let call = 1; call <= 6; call++) {
                    if (call > 1) await pressNext(page, m);
                    if (call === 3) await fitAndPatterns('the router call');
                    await play(page, m, { until: (v) => v.phase === 'work' });
                    let first = true;
                    while (NI.view(m.shift).phase === 'work') {
                        const move = NI.player('evidence', plain(NI.view(m.shift)));
                        r = await stopAt(page, m, move.device);
                        const v = NI.view(m.shift);
                        if (v.split && v.phase === 'work' && first) { await fitAndPatterns('a talker call with a split open'); first = false; }
                        await marksOnTheirViews(`Level 3 call ${call} after ${r.code}`);
                    }
                }
                expect(NI.view(m.shift).shift.done).toBe(true);
                // The opening shift's whole trunk offline is a failed port,
                // marked by the router's found box, so the cross a break
                // before Trunk A's first controller draws behind 108 is
                // checked on another shift: seed 16, the smallest seed whose
                // first call is that break, found by a sweep of the seeds.
                await pressNew(page, m, 16);
                expect(NI.view(m.shift).seed).toBe(16);
                expect(plain(NI.truth(m.shift))).toEqual([{ kind: 'trunk-dark', net: 'A', at: 0 }]);
                await play(page, m, { until: (v) => v.phase !== 'name' && v.phase !== 'work' });
                expect(plain(NI.view(m.shift).marks)).toEqual([{ type: 'break', net: 'A', up: 'ROUTER', down: '108' }]);
                await marksOnTheirViews('Level 3 seed 16, the break before 108 found');
                expect(errors).toEqual([]);
                await context.close();
            }
        } finally {
            await browser.close();
        }
        expect(failures).toEqual([]);
        // Anti-vacuity: the sweeps saw the words and marks they exist for.
        expect(statesForPatterns).toEqual(['360 Level 1 opening', '360 the opening call', '360 the IP call', '360 the router call',
            '360 a talker call with a split open', '1440 Level 1 opening', '1440 the opening call', '1440 the IP call',
            '1440 the router call', '1440 a talker call with a split open']);
        // Two widths, five states, both drawings, 46 controllers, an id and a tag each.
        expect(counts.fit).toBe(2 * 5 * 2 * 46 * 2);
        for (const k of ['patterns', 'sel', 'sus', 'found', 'stop', 'x']) expect(counts[k], k).toBeGreaterThan(100);
        // Each named contact still occurs, no larger than its bound.
        for (const e of NAMED_CONTACTS) {
            expect(named[e.id].seen, `${e.id} (${e.why}) still occurs`).toBeGreaterThan(0);
            expect(named[e.id].deepest, e.id).toBeLessThanOrEqual(e.bound + 1e-6);
        }
    });

    test('20 names and roles', async ({ page }) => {
        const { m, errors } = await open(page, { width: 1440 });
        const v = NI.view(m.shift);
        const labels = await page.$$eval('.nfi-dev', (bs) => bs.map((b) => [b.getAttribute('data-nfi-dev'), b.getAttribute('aria-label')]));
        expect(Object.fromEntries(labels)).toEqual(Object.fromEntries(v.devices.map((d) => [d.id, d.aria])));
        expect(labels).toHaveLength(48);
        // Through the accessibility tree too, for one device: Level 1's
        // opening has room 111 (MAC 5 on Trunk A) offline, on Floor 1.
        await show(page, m, 'F1');
        await expect(page.getByRole('button', { name: 'Room 111, MAC 5, offline', exact: true })).toHaveCount(1);
        await expect(page.locator('.nfi-dev[aria-pressed="true"]')).toHaveCount(0);
        await pick(page, m, '111');
        await expect(page.locator('.nfi-dev[aria-pressed="true"]')).toHaveCount(1);
        await pick(page, m, '109');
        await expect(page.locator('.nfi-dev[aria-pressed="true"]')).toHaveCount(1);
        await expect(page.locator(devSel('109'))).toHaveAttribute('aria-pressed', 'true');

        for (const row of NI.LEVELS) await expect(page.locator('#nfi-level-' + row.id)).toHaveText(row.button);
        for (const row of NT.LEVELS) await expect(page.locator('#nfi-level-' + row.id)).toHaveText(row.button);
        await expect(page.getByRole('group', { name: 'Level', exact: true }).getByRole('button')).toHaveCount(NT.LEVELS.length);
        expect(NT.LEVELS.length).toBe(NI.LEVELS.length + 1);

        // Tabs at 1440 and at 360: aria-selected, a roving tabindex, and
        // the panel labelled by the selected tab.
        const tabState = () => page.evaluate(() => ({
            tabs: Array.from(document.querySelectorAll('.nfi-tab')).map((t) => [t.id, t.getAttribute('role'),
                t.getAttribute('aria-selected'), t.getAttribute('tabindex'), t.getAttribute('aria-controls')]),
            panel: document.getElementById('nfi-panel').getAttribute('aria-labelledby'),
            panelRole: document.getElementById('nfi-panel').getAttribute('role'),
        }));
        const expectTabs = (s, selected, where) => {
            expect(s.tabs.map((t) => t[0]), where).toEqual(['nfi-tab-all', 'nfi-tab-r', 'nfi-tab-f3', 'nfi-tab-f2', 'nfi-tab-f1', 'nfi-tab-b']);
            for (const t of s.tabs) {
                const on = t[0] === selected;
                expect(t.slice(1), where + ' ' + t[0]).toEqual(['tab', on ? 'true' : 'false', on ? '0' : '-1', 'nfi-panel']);
            }
            expect(s.panel, where).toBe(selected);
            expect(s.panelRole).toBe('tabpanel');
        };
        await expect(page.getByRole('tablist', { name: 'View', exact: true })).toHaveCount(1);
        expectTabs(await tabState(), 'nfi-tab-f1', '1440 opening, after picking on Floor 1');
        await show(page, m, 'R');
        expectTabs(await tabState(), 'nfi-tab-r', '1440 roof');

        await page.setViewportSize({ width: 360, height: 740 });
        m.desk = false;
        m.view = 'R';
        expectTabs(await tabState(), 'nfi-tab-r', '360 roof');
        await show(page, m, 'ALL');
        expectTabs(await tabState(), 'nfi-tab-all', '360 all floors');
        await show(page, m, 'B');
        expectTabs(await tabState(), 'nfi-tab-b', '360 basement');
        await show(page, m, 'ALL');

        // Bands: buttons with full names.
        for (const [id, name] of [['r', 'Open the roof'], ['f3', 'Open floor 3'], ['f2', 'Open floor 2'], ['f1', 'Open floor 1'], ['b', 'Open the basement']]) {
            await expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('id', 'nfi-band-' + id);
        }
        // The plan groups, each named for its level.
        for (const [id, name] of [['r', 'Plan of the roof'], ['f3', 'Plan of floor 3'], ['f2', 'Plan of floor 2'], ['f1', 'Plan of floor 1'], ['b', 'Plan of the basement']]) {
            const g = page.locator('#nfi-devs-' + id);
            await expect(g).toHaveAttribute('role', 'group');
            await expect(g).toHaveAttribute('aria-label', name);
        }
        await show(page, m, 'F2');
        await expect(page.getByRole('group', { name: 'Plan of floor 2', exact: true }).getByRole('button')).toHaveCount(12);
        // Chips: a group under its heading, one pressed-state button a print
        // plus Offline: Level 1 offers one drawing, Levels 2 and 3 four.
        const chips = page.getByRole('group', { name: CHIPS_HEAD, exact: true }).getByRole('button');
        await expect(chips).toHaveCount(2);
        for (const id of PRINTS_OF[1]) {
            await expect(page.getByRole('button', { name: BLD.prints[id].title, exact: true })).toHaveAttribute('aria-pressed', /^(true|false)$/);
        }
        await expect(page.getByRole('button', { name: NI.LEVELS[0].chip, exact: true })).toHaveAttribute('id', 'nfi-chip-off');
        // The status region: one, polite, and the only live region in main.
        const live = page.locator('main [aria-live], main [role="status"], main [role="alert"], main [role="log"]');
        await expect(live).toHaveCount(1);
        await expect(live).toHaveAttribute('id', 'nfi-result');
        await expect(live).toHaveAttribute('role', 'status');
        await expect(live).toHaveAttribute('aria-live', 'polite');
        // Each legend row's hidden text is its drawing in words.
        for (const id of PRINTS_OF[1]) {
            await expect(page.locator(`#nfi-lg-${id} .sr-only`)).toHaveText(NI.printText(id));
        }
        await expect(page.locator('#nfi-legend .sr-only')).toHaveCount(1);
        // The fixed rows carry their words as text and their swatches
        // hidden from a screen reader, on each level.
        await expect(page.locator('#nfi-lg-states')).toHaveText(LEGEND_L1);
        await expectLegend(page, 1, true, '360, Level 1');
        // Level 2: four drawings, four chips, four rows of hidden words.
        await pressLevel(page, m, 2);
        await expect(chips).toHaveCount(5);
        for (const id of PRINT_IDS) {
            await expect(page.getByRole('button', { name: BLD.prints[id].title, exact: true })).toHaveAttribute('aria-pressed', /^(true|false)$/);
            await expect(page.locator(`#nfi-lg-${id} .sr-only`)).toHaveText(NI.printText(id));
        }
        await expect(page.locator('#nfi-legend .sr-only')).toHaveCount(4);
        await expectLegend(page, 2, true, '360, Level 2');
        // Names: a group named by its heading, one button a name.
        await pressLevel(page, m, 3);
        await expect(page.locator('#nfi-lg-states')).toHaveText(LEGEND_L2);
        await expect(page.locator('#nfi-lg-split')).toHaveText(LEGEND_SPLIT);
        await expectLegend(page, 3, true, '360, Level 3');
        await expect(page.locator('#nfi-legend .sr-only'), 'the fixed rows add no hidden text').toHaveCount(4);
        const names = page.getByRole('group', { name: 'Name the problem', exact: true }).getByRole('button');
        await expect(names).toHaveCount(5);
        for (const n of plain(NI.NAMES)) {
            await expect(page.getByRole('button', { name: n.label, exact: true })).toHaveAttribute('aria-pressed', 'false');
        }
        await expect(page.getByRole('button', { name: NI.LEVELS[2].chip, exact: true })).toHaveAttribute('id', 'nfi-chip-off');
        // Back to Level 1: the second row goes and the dotted swatch with
        // it, and three of the four drawings' chips and rows.
        await pressLevel(page, m, 1);
        await expectLegend(page, 1, true, '360, back to Level 1');
        await expect(chips).toHaveCount(2);
        await pressLevel(page, m, 3);
        // Nothing clickable in the game is anything but a <button type=button>.
        const odd = await page.locator('#nfi-card').evaluate((c) => Array.from(c.querySelectorAll('*')).filter((el) =>
            el.tagName !== 'BUTTON' && (el.hasAttribute('tabindex') || el.hasAttribute('onclick') ||
                el.getAttribute('role') === 'button' || el.tagName === 'A' || el.tagName === 'INPUT')).length);
        expect(odd).toBe(0);
        expect(await page.locator('#nfi-card button').evaluateAll((bs) => bs.length > 60 && bs.every((b) => b.type === 'button'))).toBe(true);
        expect(errors).toEqual([]);
    });

    test('21 keyboard only', async ({ page }) => {
        const { m, errors } = await open(page, { width: 1440 });
        const focusedId = () => page.evaluate(() => document.activeElement && document.activeElement.id);
        async function tabTo(id, key) {
            for (let i = 0; i < 200; i++) {
                if (await focusedId() === id) return i;
                await page.keyboard.press(key || 'Tab');
            }
            throw new Error('focus never reached #' + id);
        }
        // Level 2, and Floor 2 where its opening break is (the level button
        // leaves Floor 1 open). Tab to the plan: the roving stop starts at
        // the first device in reading order, 205 on Floor 2 (the north
        // row's far west room).
        const start = await pressLevel(page, m, 2);
        await show(page, m, 'F2');
        await tabTo('nfi-dev-205');
        // The loop's twelve is a guard only. The exact path below pins both
        // how many presses it took and that the last one landed on 211.
        const path = [];
        for (let i = 0; i < 12 && await focusedId() !== 'nfi-dev-211'; i++) {
            await page.keyboard.press('ArrowRight');
            path.push((await focusedId()).replace('nfi-dev-', ''));
        }
        expect(path, 'reading order along the north row').toEqual(['203', '201', '207', '209', '211']);
        await page.keyboard.press('Enter');
        m.sel = '211';
        await expect(page.locator(devSel('211'))).toHaveAttribute('aria-pressed', 'true');
        await expectPageShows(page, m, start, '211 selected by keyboard');
        expect(await tabTo('nfi-act'), 'the act button is the next stop after the plan').toBe(1);
        await page.keyboard.press('Enter');
        const r = NI.act(m.shift, '211');
        m.prints[PRINT_OF_NET.B] = true;
        expect(r.code).toBe('found');
        await expect(page.locator('#nfi-result')).toHaveText(r.text);
        expect(await focusedId()).toBe('nfi-act');
        await expectPageShows(page, m, r.text, 'found by keyboard');

        // Next call, from the keyboard.
        expect(await tabTo('nfi-next')).toBe(1);
        await page.keyboard.press('Enter');
        const n = NI.nextCall(m.shift);
        m.sel = null;
        expect(await focusedId()).toBe('nfi-next');
        await expectPageShows(page, m, n.text, 'Next call by keyboard');

        // Right from 305 lands on 303, the box to its right on screen.
        await tabTo('nfi-tab-f2', 'Shift+Tab');
        await page.keyboard.press('ArrowLeft');
        expect(await focusedId()).toBe('nfi-tab-f3');
        m.lvl = 'F3';
        expect(await tabTo('nfi-dev-305')).toBe(1);
        await page.keyboard.press('ArrowRight');
        expect(await focusedId()).toBe('nfi-dev-303');
        const [a, b] = await rectsOf(page, [devSel('305'), devSel('303')]);
        expect(b.left).toBeGreaterThanOrEqual(a.right - 1);
        expect(Math.abs(b.top - a.top)).toBeLessThanOrEqual(1);
        await expectPageShows(page, m, n.text, 'Floor 3 by keyboard');
        expect(errors).toEqual([]);
    });

    test('22 focus stays put', async ({ page }) => {
        const { m, errors } = await open(page, { width: 1440 });
        const focusedId = () => page.evaluate(() => document.activeElement && document.activeElement.id);
        const snapshot = () => page.evaluate(() => {
            const $ = (id) => document.getElementById(id);
            return {
                result: $('nfi-result').textContent, moves: $('nfi-moves').textContent, job: $('nfi-job-text').textContent,
                act: $('nfi-act').textContent, readout: $('nfi-readout').textContent,
                all: $('nfi-all-g').innerHTML, lvl: $('nfi-lvl-g').innerHTML, lists: $('nfi-offl').textContent + $('nfi-flak').textContent,
                names: $('nfi-names').textContent, score: $('nfi-score-list').textContent,
            };
        });
        await pressLevel(page, m, 3);
        expect(await focusedId()).toBe('nfi-level-3');

        // A press on an aria-disabled act button changes nothing: a device
        // selected before the call is named, and no device selected after.
        await pick(page, m, '101');
        await expect(page.locator('#nfi-act')).toHaveAttribute('aria-disabled', 'true');
        // Playwright will not click an aria-disabled button on its own (it
        // reads it as not enabled); a person can, so the press is forced.
        let before = await snapshot();
        await page.locator('#nfi-act').click({ force: true });
        expect(await focusedId(), 'focus is not dropped by a disabled press').toBe('nfi-act');
        expect(await snapshot()).toEqual(before);
        before = await snapshot();
        await page.locator('#nfi-next').click({ force: true });
        await page.locator('#nfi-again').click({ force: true });
        expect(await snapshot(), 'Next call and Same shift again, both aria-disabled').toEqual(before);
        await expectPageShows(page, m, NI.view(m.shift).startText, 'after the disabled presses');

        const right = NI.read(plain(NI.view(m.shift))).name;
        const wrong = NI.view(m.shift).names.find((x) => x.id !== right).id;
        let r = await pressName(page, m, wrong);
        expect(await focusedId()).toBe('nfi-name-' + wrong);
        r = await pressName(page, m, right);
        expect(await focusedId()).toBe('nfi-name-' + right);
        await expectPageShows(page, m, r.text, 'named');

        r = await stopAt(page, m, '101');
        expect(r.counted).toBe(true);
        expect(await focusedId(), 'after a stop that missed').toBe('nfi-act');
        r = await stopAt(page, m, '105');
        expect(r.code).toBe('found');
        expect(await focusedId(), 'after a find').toBe('nfi-act');
        await expectPageShows(page, m, r.text, 'found');
        r = await pressNext(page, m);
        expect(await focusedId()).toBe('nfi-next');
        // Next call clears the selection: the act button is aria-disabled
        // with nothing selected, and a press changes nothing.
        await expect(page.locator('#nfi-act')).toHaveAttribute('aria-disabled', 'true');
        before = await snapshot();
        await page.locator('#nfi-act').click({ force: true });
        expect(await snapshot()).toEqual(before);

        await page.locator('#nfi-chip-asbuilt-a').click();
        m.prints['asbuilt-a'] = !m.prints['asbuilt-a'];
        expect(await focusedId()).toBe('nfi-chip-asbuilt-a');
        await page.locator('#nfi-chip-off').click();
        m.off = false;
        expect(await focusedId()).toBe('nfi-chip-off');
        await expectPageShows(page, m, r.text, 'chips');
        await page.locator('#nfi-chip-off').click();
        m.off = true;

        let start = await pressNew(page, m, 5);
        expect(await focusedId()).toBe('nfi-new');
        await expectPageShows(page, m, start, 'New shift');
        await play(page, m);
        start = await pressAgain(page, m);
        expect(await focusedId()).toBe('nfi-again');
        await expectPageShows(page, m, start, 'Same shift again');
        start = await pressLevel(page, m, 1);
        expect(await focusedId()).toBe('nfi-level-1');
        await expectPageShows(page, m, start, 'Level 1');
        expect(errors).toEqual([]);
    });

    test('23 the status region', async ({ page }) => {
        const { m, errors } = await open(page, { width: 1440 });
        await page.evaluate(() => {
            window.__nfiWrites = 0;
            window.__nfiObs = new MutationObserver((recs) => { window.__nfiWrites += recs.length; });
            window.__nfiObs.observe(document.getElementById('nfi-result'), { childList: true, characterData: true, subtree: true });
        });
        const writes = () => page.evaluate(() => {
            const n = window.__nfiWrites + window.__nfiObs.takeRecords().length;
            window.__nfiWrites = 0;
            return n;
        });
        const result = () => page.locator('#nfi-result').textContent();
        let moves = 0;
        const once = async (said, what) => {
            expect(await writes(), what + ': written exactly once').toBe(1);
            expect(await result(), what).toBe(said);
            moves += 1;
        };
        const never = async (what) => {
            expect(await writes(), what + ': not written').toBe(0);
        };

        await pick(page, m, '308');
        await never('a selection');
        // a floor other than the picked room's, so the tab is really pressed
        expect(shownOf(m)).toBe('F3');
        await show(page, m, 'F2');
        await expect(page.locator('#nfi-tab-f2')).toHaveAttribute('aria-selected', 'true');
        await never('a tab');
        await page.locator('#nfi-band-f1').click();
        m.lvl = 'F1';
        await never('a band');
        await page.locator('#nfi-chip-asbuilt-a').click();
        m.prints['asbuilt-a'] = true;
        await never('a chip');
        await page.locator('#nfi-chip-off').click();
        await page.locator('#nfi-chip-off').click();
        await never('the Offline chip, twice');

        let r = await stopAt(page, m, '308');
        await once(r.text, 'a stop');
        r = await pressAct(page, m);
        expect(r.code).toBe('repeat');
        await once(r.text, 'a repeated stop');
        r = await stopAt(page, m, '111');
        expect(r.code).toBe('found');
        await once(r.text, 'a find');
        r = await pressNext(page, m);
        await once(r.text, 'Next call');
        let s = await pressLevel(page, m, 3);
        await once(s, 'a level button');
        r = await pressName(page, m, 'break');
        await once(r.text, 'a wrong name');
        r = await pressName(page, m, 'break');
        await once(r.text, 'the same wrong name');
        r = await pressName(page, m, 'alone');
        await once(r.text, 'the right name');
        await play(page, m, { after: async (res) => { await once(res.text, 'a move'); } });
        expect(await result()).toContain('Shift done');
        s = await pressNew(page, m, 7);
        await once(s, 'New shift');
        expect(await result()).not.toContain('Shift done');
        expect(s).toBe(NI.view(m.shift).startText);
        await play(page, m, { after: async (res) => { await once(res.text, 'a move'); } });
        s = await pressAgain(page, m);
        await once(s, 'Same shift again');
        expect(await result()).not.toContain('Shift done');
        await pick(page, m, '101');
        await never('a selection after Same shift again');
        expect(moves).toBeGreaterThan(30);
        await expectPageShows(page, m, s, 'the end');
        expect(errors).toEqual([]);
    });

    test('24 touch', async ({ browser, baseURL }) => {
        const context = await browser.newContext({ baseURL, isMobile: true, hasTouch: true, viewport: { width: 320, height: 740 }, colorScheme: 'dark' });
        const page = await context.newPage();
        await page.goto(URL_PATH);
        await expect(page.locator('.nfi-dev')).toHaveCount(48);
        expect(await page.evaluate(() => matchMedia('(hover: none)').matches)).toBe(true);
        const m = mirror(320);
        let measured = 0;
        const floor = async (sel) => {
            const loc = page.locator(sel);
            const n = await loc.count();
            for (let i = 0; i < n; i++) {
                const el = loc.nth(i);
                await expect(el).toBeVisible();
                const box = await el.boundingBox();
                expectTouchFloorHeight(box, await el.evaluate((b) => b.id + ' ' + (b.getAttribute('aria-label') || b.textContent).trim()));
                measured += 1;
            }
            return n;
        };
        expect(await floor('.nfi-level-btn')).toBe(4);
        expect(await floor('.nfi-tab')).toBe(6);
        expect(await floor('.nfi-chip')).toBe(2);                   // Level 1: one drawing and Offline
        expect(await floor('#nfi-act, #nfi-next')).toBe(2);
        expect(await floor('.nfi-shift-btn')).toBe(2);
        expect(await floor('.nfi-band')).toBe(5);
        let devices = 0;
        for (const L of LEVEL_IDS) {
            await page.locator(tabSel(L)).tap();
            m.view = L;
            devices += await floor('#nfi-devs-' + lower(L) + ' .nfi-dev');
        }
        expect(devices).toBe(48);
        await page.locator('#nfi-level-2').tap();
        expect(await floor('.nfi-chip')).toBe(5);                   // Level 2: four drawings and Offline
        await page.locator('#nfi-level-3').tap();
        expect(await floor('.nfi-name')).toBe(5);
        // Level 4: the plan's twenty-three boxes, the Offline chip alone and
        // the folds of the rules panel (the rules' groups and the plan in
        // words); and, once a call is closed, the fold that holds the sketch
        // in words.
        await page.locator('#nfi-level-4').tap();
        await expect(page.locator('#nfi-view-depot')).toBeVisible();
        await expect(page.locator('#nfi-readout')).toHaveText('Tap a box to see its controller.');
        expect(await floor('.nfi-box')).toBe(23);
        expect(await floor('.nfi-chip')).toBe(1);
        expect(await floor('#nfi-rule-groups summary')).toBe(DEPOT_ROW.ruleGroups.length + 1);
        expect(await floor('#nfi-act, #nfi-next')).toBe(2);
        expect(await floor('#nfi-boss')).toBe(1);
        const depot = NT.newShift(DEPOT, NT.OPENING[DEPOT]);
        await page.locator(boxSel(findStop(depot))).tap();
        await page.locator('#nfi-act').tap();
        await expect(page.locator('#nfi-sketch-cap')).toBeVisible();
        expect(await floor('#nfi-sketch-words > summary')).toBe(1);
        expect(measured).toBe(4 + 6 + 2 + 2 + 2 + 5 + 48 + 5 + 5 + 23 + 1 + DEPOT_ROW.ruleGroups.length + 1 + 2 + 1 + 1);
        await context.close();
    });

    test('25 contrast, both themes', async ({ page }) => {
        test.setTimeout(120_000);
        for (const theme of ['dark', 'light']) {
            const { m, errors } = await open(page, { theme, width: 1440 });
            // Not held here: under 4.5:1 today in the light theme, a defect
            // of the page and not an exception. On a desktop, All floors
            // lays the open floor's highlight (.nfi-cur-bg) under that
            // floor's heading row, and two of its headings (.nfi-t-hd2) sit
            // on it. They are named exactly below, so a fix fails here as
            // surely as another word falling under 4.5:1.
            const tally = contrastTally(theme, (row) => row.cls === 'nfi-t-hd2' && row.under.includes('nfi-cur-bg'));
            await walkContrastStates(page, m, async (state) => {
                const s = await contrastSweep(page);
                expect(s.theme, state).toBe(theme);
                expect(s.sanity).toBeCloseTo(21, 5);
                expect(s.rows.length, state + ': text measured').toBeGreaterThan(40);
                expect(s.draw.length, state + ': drawing words measured').toBeGreaterThanOrEqual(92 + 4);
                tally.add(s, state);
            });
            expect(tally.failures).toEqual([]);
            expect(tally.rows).toBeGreaterThan(300);
            expect(tally.drawn).toBeGreaterThan(600);
            expect(tally.washed, 'washed words were measured').toBeGreaterThan(20);
            for (const cls of CONTRAST_CLASSES) {
                expect([...tally.seenClasses], `${theme}: the sweep should have measured .${cls}`).toContain(cls);
            }
            for (const cls of DRAWING_WORD_CLASSES) {
                expect([...tally.wordClasses], `${theme}: the sweep should have measured a drawing word .${cls}`).toContain(cls);
            }
            expect([...tally.notHeld].sort(), `${theme}: the headings under 4.5:1 on the open floor's highlight`)
                .toEqual(theme === 'light' ? ['Core', 'East wing'] : []);
            expect(errors).toEqual([]);
        }
    });

    test('26 colour is never alone', async ({ page }) => {
        const { m, errors } = await open(page, { width: 1440 });
        // the four drawings are on offer from Level 2
        await pressLevel(page, m, 2);
        for (const id of PRINT_IDS) {
            await page.locator('#nfi-chip-' + id).click();
            m.prints[id] = true;
        }
        const dashes = await page.evaluate(() => ['a', 'b', 'c', 'ip'].map((s) => {
            const el = document.querySelector('#nfi-all-g polyline.nfi-r-' + s);
            return el ? getComputedStyle(el).strokeDasharray : null;
        }));
        expect(dashes.every((d) => d !== null), 'all four lines drawn').toBe(true);
        expect(new Set(dashes).size, 'four different dash patterns: ' + dashes.join(' | ')).toBe(4);

        await pressLevel(page, m, 3);
        expect((await pressName(page, m, 'talker')).code).toBe('name-wrong');
        const wrongName = await page.locator('#nfi-name-talker').textContent();
        await pressNew(page, m, 291);
        await pressName(page, m, 'talker');
        // Split so the troublemaker is in the connected part: both states at once.
        const v0 = NI.view(m.shift);
        const at = plain(NI.truth(m.shift))[0].at;
        const route = BLD.nets.find((n) => n.id === 'B').route;
        await stopAt(page, m, route[at + 4]);
        const v = NI.view(m.shift);
        expect(v0.unit).toBe('split');
        expect(v.lists.offline.items.length > 0 && v.lists.flaky.items.length > 0).toBe(true);
        const paint = await page.evaluate(() => {
            const fillOf = (sel) => { const el = document.querySelector(sel); return el ? getComputedStyle(el).fill : null; };
            return {
                off: fillOf('#nfi-all-g .nfi-pat-off'),
                flk: fillOf('#nfi-all-g .nfi-pat-flk'),
                hatch: document.querySelector('#nfi-hatch').innerHTML.replace(/\s+/g, ' ').trim(),
                flake: document.querySelector('#nfi-flake').innerHTML.replace(/\s+/g, ' ').trim(),
                offRule: getComputedStyle(document.querySelector('#nfi-offl li')).borderLeftStyle,
                flkRule: getComputedStyle(document.querySelector('#nfi-flak li')).borderLeftStyle,
            };
        });
        expect(paint.off).toMatch(/url\(.*#nfi-hatch.*\)/);
        expect(paint.flk).toMatch(/url\(.*#nfi-flake.*\)/);
        expect(paint.hatch).not.toBe(paint.flake);
        expect(paint.offRule).not.toBe(paint.flkRule);
        expect([paint.offRule, paint.flkRule]).toEqual(['solid', 'dashed']);
        // The legend says the same without colour: the offline swatch is
        // hatched with a solid edge, the flaky one dotted with a dashed
        // edge, the suspect swatch a dashed box, and the split two bars.
        const keyPaint = await page.evaluate(() => {
            const cs = (sel) => { const el = document.querySelector(sel); return el ? getComputedStyle(el) : null; };
            return {
                off: cs('#nfi-lg-states .nfi-pat-off').fill,
                flk: cs('#nfi-lg-states .nfi-pat-flk').fill,
                offEdge: cs('#nfi-lg-states .nfi-sw-edge').strokeDasharray,
                flkEdge: cs('#nfi-lg-states .nfi-sw-edge-flk').strokeDasharray,
                sus: cs('#nfi-lg-split .nfi-sus').strokeDasharray,
                bars: document.querySelectorAll('#nfi-lg-split .nfi-split').length,
            };
        });
        expect(keyPaint.off).toMatch(/url\(.*#nfi-hatch.*\)/);
        expect(keyPaint.flk).toMatch(/url\(.*#nfi-flake.*\)/);
        expect(keyPaint.offEdge).toBe('none');
        expect(keyPaint.flkEdge).not.toBe('none');
        expect(keyPaint.sus).not.toBe('none');
        expect(keyPaint.bars).toBe(2);
        const rightName = await page.locator('#nfi-name-talker').textContent();
        expect(wrongName).toBe('No. ' + plain(NI.NAMES).find((n) => n.id === 'talker').label);
        expect(rightName).toBe('Yes. ' + plain(NI.NAMES).find((n) => n.id === 'talker').label);
        expect(wrongName).not.toBe(rightName);
        expect(errors).toEqual([]);
    });

    test('27 nothing moves', async ({ page }) => {
        const { m, errors } = await open(page, { width: 1440 });
        await pressLevel(page, m, 3);
        await pressNew(page, m, 291);
        await pressName(page, m, 'talker');
        await stopAt(page, m, NI.player('evidence', plain(NI.view(m.shift))).device);
        expect(NI.view(m.shift).split).not.toBeNull();
        const moving = await page.locator('#nfi-game').evaluate((g) => {
            const out = [];
            for (const el of [g].concat(Array.from(g.querySelectorAll('*')))) {
                for (const pseudo of [null, '::before', '::after']) {
                    const cs = getComputedStyle(el, pseudo);
                    const timed = cs.transitionDuration.split(',').some((d) => parseFloat(d) > 0);
                    if (timed || cs.animationName !== 'none') out.push((el.id || el.getAttribute('class') || el.tagName) + (pseudo || ''));
                }
            }
            const running = document.getAnimations().filter((a) => a.effect && g.contains(a.effect.target));
            return { out, running: running.length, scanned: g.querySelectorAll('*').length };
        });
        expect(moving.scanned).toBeGreaterThan(500);
        expect(moving.out).toEqual([]);
        expect(moving.running).toBe(0);
        expect(errors).toEqual([]);
    });

    test('28 reduced motion', async ({ page }) => {
        const { m, errors } = await open(page, { width: 1440, motion: 'reduce' });
        expect(await page.evaluate(() => matchMedia('(prefers-reduced-motion: reduce)').matches)).toBe(true);
        let checked = 0;
        const after = async (r) => { await expectPageShows(page, m, r.text, 'reduced motion'); checked += 1; };
        await play(page, m, { until: (v) => v.phase !== 'work', after });
        await pressLevel(page, m, 3);
        await play(page, m, { until: (v) => v.phase === 'closed', after });
        expect(checked).toBe(3);
        const motion = await page.locator('#nfi-game').evaluate((g) => {
            let longest = 0;
            const named = [];
            for (const el of [g].concat(Array.from(g.querySelectorAll('*')))) {
                const cs = getComputedStyle(el);
                for (const d of cs.transitionDuration.split(',')) longest = Math.max(longest, parseFloat(d));
                if (cs.animationName !== 'none') named.push(el.id || el.getAttribute('class') || el.tagName);
            }
            return { longest, named, scanned: g.querySelectorAll('*').length };
        });
        expect(motion.scanned).toBeGreaterThan(500);
        // 0.01ms, as seconds: the site's rule and nothing longer.
        expect(motion.longest).toBeLessThanOrEqual(0.00001);
        expect(motion.named).toEqual([]);
        // The page's own style block declares no motion and overrides nothing.
        expect(STYLE_BLOCK.length).toBeGreaterThan(5000);
        expect(STYLE_BLOCK).not.toMatch(/(^|[{;\s])(transition|animation)(-[a-z-]+)?\s*:/);
        expect(STYLE_BLOCK).not.toMatch(/@keyframes/);
        expect(STYLE_BLOCK).not.toContain('!important');
        expect(errors).toEqual([]);
    });

    test('29 nothing is stored', async ({ page }) => {
        // Every write is recorded, not only what is left afterwards: a key
        // set and then removed would leave the stores empty.
        await page.addInitScript(() => {
            window.__nfiWrites = [];
            for (const method of ['setItem', 'removeItem', 'clear']) {
                const real = Storage.prototype[method];
                Storage.prototype[method] = function (...args) {
                    window.__nfiWrites.push((this === window.sessionStorage ? 'session.' : 'local.') + method + '(' + (args[0] === undefined ? '' : args[0]) + ')');
                    return real.apply(this, args);
                };
            }
            const cookie = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie');
            Object.defineProperty(document, 'cookie', {
                configurable: true,
                get() { return cookie.get.call(document); },
                set(x) { window.__nfiWrites.push('cookie=' + x); cookie.set.call(document, x); },
            });
            const realOpen = indexedDB.open.bind(indexedDB);
            indexedDB.open = (...a) => { window.__nfiWrites.push('indexedDB.open(' + a[0] + ')'); return realOpen(...a); };
        });
        const { m, errors } = await open(page, { width: 1440 });
        await play(page, m);
        expect(NI.view(m.shift).shift.done).toBe(true);
        await page.locator('#nfi-chip-asbuilt-a').click();
        await page.locator('#nfi-chip-off').click();
        await pressLevel(page, m, 2);
        await page.locator('#nfi-chip-asbuilt-c').click();
        await pressNew(page, m, 11);
        const kept = await page.evaluate(async () => ({
            hooked: Array.isArray(window.__nfiWrites),
            writes: window.__nfiWrites,
            local: Object.keys(localStorage),
            session: Object.keys(sessionStorage),
            cookie: document.cookie,
            idb: (await indexedDB.databases()).map((d) => d.name),
        }));
        expect(kept).toEqual({ hooked: true, writes: [], local: [], session: [], cookie: '', idb: [] });
        // Anti-vacuity: the hook does see a write when one happens.
        await page.evaluate(() => sessionStorage.setItem('nfi-probe', '1'));
        expect(await page.evaluate(() => window.__nfiWrites)).toEqual(['session.setItem(nfi-probe)']);
        await page.evaluate(() => sessionStorage.removeItem('nfi-probe'));
        // And the script asks for none.
        for (const banned of ['localStorage', 'sessionStorage', 'cookie', 'indexedDB']) {
            expect(INLINE_SCRIPT.includes(banned), 'the page script must not use ' + banned).toBe(false);
        }
        // A reload starts over: the opening call, every drawing chip off.
        await page.reload();
        await expect(page.locator('.nfi-dev')).toHaveCount(48);
        const fresh = mirror(1440);
        await expectPageShows(page, fresh, '', 'after a reload');
        for (const id of PRINTS_OF[1]) await expect(page.locator('#nfi-chip-' + id)).toHaveAttribute('aria-pressed', 'false');
        await expect(page.locator('#nfi-level-1')).toHaveAttribute('aria-pressed', 'true');
        expect(errors).toEqual([]);
    });

    test('30 print', async ({ page }) => {
        const { m, errors } = await open(page, { width: 1440 });
        await stopAt(page, m, '308');
        await page.emulateMedia({ media: 'print' });
        const s = await page.evaluate(() => {
            const shown = (el) => el.getClientRects().length > 0;
            const all = (sel) => Array.from(document.querySelectorAll(sel));
            const hide = ['#nfi-level-1', '#nfi-level-2', '#nfi-level-3', '#nfi-level-4', '.nfi-tab', '.nfi-chip', '#nfi-act', '#nfi-next', '#nfi-new', '#nfi-again'];
            const keep = ['#nfi-lvl-svg', '#nfi-all-svg', '#nfi-rules li', '#nfi-offl li', '#nfi-offl-hd', '#nfi-job-text',
                '#nfi-result', '#nfi-score-hd', '#nfi-legend li'];
            return {
                printing: matchMedia('print').matches,
                hidden: hide.map((sel) => [sel, all(sel).length, all(sel).filter(shown).length]),
                kept: keep.map((sel) => [sel, all(sel).length > 0 && all(sel).every(shown)]),
            };
        });
        expect(s.printing).toBe(true);
        for (const [sel, n, visible] of s.hidden) {
            expect(n, sel + ' exists').toBeGreaterThan(0);
            expect(visible, sel + ' is not printed').toBe(0);
        }
        for (const [sel, ok] of s.kept) expect(ok, sel + ' is printed').toBe(true);
        // Level 3's two fixed rows print too, swatches and words.
        await page.emulateMedia({ media: 'screen' });
        await pressLevel(page, m, 3);
        await page.emulateMedia({ media: 'print' });
        const rows = await page.evaluate(() => ['#nfi-lg-states', '#nfi-lg-split'].map((sel) => {
            const li = document.querySelector(sel);
            return [sel, !!li && li.getClientRects().length > 0 && Array.from(li.querySelectorAll('svg, span')).every((e) => e.getClientRects().length > 0)];
        }));
        expect(rows).toEqual([['#nfi-lg-states', true], ['#nfi-lg-split', true]]);
        expect(errors).toEqual([]);
    });

    test('31 the page\'s own source', async ({ page }) => {
        // The whole file: CSS, markup attributes and the inline script.
        expect(SOURCE_TEXT.length, 'sanity: the source was read').toBeGreaterThan(50000);
        expect(SOURCE_TEXT).toContain('<style>');
        expect(SOURCE_TEXT).toContain('NI.view(');
        expect(SOURCE_TEXT).not.toMatch(/#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])/i);
        expect(SOURCE_TEXT).not.toMatch(/\b(rgba?|hsla?)\(/i);
        expect(SOURCE_TEXT).not.toMatch(/var\(\s*--[\w-]+\s*,/);
        // a -fill token paints a drawn line, never type: each one the page
        // uses is the whole of a stroke in its style block, and nowhere else
        const fills = SOURCE_TEXT.match(/var\(--[\w-]*-fill\)/g) || [];
        const fillStrokes = STYLE_BLOCK.match(/(?:^|[{;\s])stroke:\s*var\(--[\w-]*-fill\);/g) || [];
        expect(fills.length, 'a -fill token is only a stroke').toBe(fillStrokes.length);
        expect(SOURCE_TEXT).not.toContain('--k');

        // Every id inside the card starts nfi- and is kebab-case, built
        // ones included (the name buttons need Level 3).
        const { m, errors } = await open(page, { width: 1440 });
        await pressLevel(page, m, 3);
        const ids = await page.locator('#nfi-card').evaluate((c) => Array.from(c.querySelectorAll('[id]')).map((e) => e.id));
        expect(ids.length).toBeGreaterThan(100);
        expect(ids.filter((id) => !/^nfi-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))).toEqual([]);
        expect(new Set(ids).size, 'no id twice').toBe(ids.length);

        // Every element the page toggles with `hidden`: its class gives a
        // display only alongside a [hidden] rule, and hidden really hides it,
        // at 1440 wide and at a phone's width, on Level 3 and on the depot
        // level (the box of the marks in words, made when the depot level
        // opens, on the depot level alone).
        const content = SOURCE_TEXT.split('{% block content %}')[1].split('{% endblock %}')[0];
        const toggled = new Set();
        for (const mm of content.matchAll(/<[a-z0-9]+\s[^>]*\bhidden(?=[\s>])[^>]*>/g)) {
            const id = /\bid="([^"]+)"/.exec(mm[0]);
            if (id) toggled.add(id[1]);
        }
        const byId = [...INLINE_SCRIPT.matchAll(/\$\('(nfi-[a-z0-9-]+)'\)\.hidden\s*=(?!=)/g)];
        byId.forEach((mm) => toggled.add(mm[1]));
        if (/\$\('nfi-devs-' \+ lower\(\w+\)\)\.hidden\s*=/.test(INLINE_SCRIPT)) LEVEL_IDS.forEach((L) => toggled.add('nfi-devs-' + lower(L)));
        // the box of this call's marks in words, hidden through its list's parent
        if (/const ul = \$\('nfi-plan-marks'\);[^}]*\bul\.parentNode\.hidden\s*=/.test(INLINE_SCRIPT)) toggled.add('nfi-plan-marks-box');
        // and those are all: each `.hidden =` in the script's code is one of
        // the three shapes read above, and no hidden attribute is set by name
        const code = codeOnly(INLINE_SCRIPT);
        const sets = (re) => (code.match(re) || []).length;
        expect(byId.length, 'each $(id).hidden the code sets is read for its id').toBe(sets(/\$\(\s*""\s*\)\.hidden\s*=(?!=)/g));
        expect(sets(/\$\(\s*""\s*\)\.hidden\s*=(?!=)/g) + sets(/\$\(\s*""\s*\+\s*lower\(\w+\)\s*\)\.hidden\s*=(?!=)/g) + sets(/\bul\.parentNode\.hidden\s*=(?!=)/g),
            'every hidden the script sets is on an element read above').toBe(sets(/\.hidden\s*=(?!=)/g));
        expect(INLINE_SCRIPT).not.toMatch(/(?:set|remove|toggle)Attribute\(\s*['"]hidden['"]/);
        expect([...toggled].sort()).toEqual(['nfi-again', 'nfi-again-text', 'nfi-boss-row', 'nfi-call-card', 'nfi-depot-hd', 'nfi-devs-b', 'nfi-devs-f1', 'nfi-devs-f2', 'nfi-devs-f3', 'nfi-devs-r',
            'nfi-flak', 'nfi-flak-hd', 'nfi-level-text', 'nfi-log', 'nfi-log-none', 'nfi-marks-cap', 'nfi-names', 'nfi-offl', 'nfi-ov', 'nfi-page-intro',
            'nfi-plan-marks-box', 'nfi-rule-groups', 'nfi-rules', 'nfi-says', 'nfi-sketch-cap', 'nfi-tabs', 'nfi-view-all', 'nfi-view-depot',
            'nfi-view-lvl', 'nfi-wait']);
        // each one's display with hidden set, and its classes (null: not on the page now)
        const hiddenDisplay = () => page.evaluate((list) => list.map((id) => {
            const el = document.getElementById(id);
            if (!el) return [id, null, []];
            const was = el.hidden;
            el.hidden = true;
            const display = getComputedStyle(el).display;
            el.hidden = was;
            return [id, display, Array.from(el.classList)];
        }), [...toggled]);
        const hides = [];
        const expectHides = async (where) => {
            for (const width of [1440, 390]) {
                await page.setViewportSize({ width, height: 900 });
                const now = await hiddenDisplay();
                for (const [id, display] of now) if (display !== null) expect(display, '#' + id + ' hidden, ' + where + ', ' + width + ' wide').toBe('none');
                hides.push(...now.filter((h) => h[1] !== null));
            }
            await page.setViewportSize({ width: 1440, height: 900 });
        };
        await expectHides('Level 3');
        // the box of the marks in words is made when the depot level opens
        await page.locator('#nfi-level-' + DEPOT).click();
        await expect(page.locator('#nfi-view-depot')).toBeVisible();
        await expectHides('the depot level');
        expect(new Set(hides.map((h) => h[0])).size, 'each toggled element was looked at').toBe(toggled.size);
        await page.locator('#nfi-level-3').click();
        await expect(page.locator('#nfi-view-depot')).toBeHidden();
        // And in the source: a class that sets display carries its [hidden]
        // rule (read with the style block's comments taken out, so a comment
        // before a declaration or a selector hides neither).
        const rules = [];
        for (const mm of STYLE_BLOCK.replace(/\/\*[\s\S]*?\*\//g, ' ').matchAll(/([^{}]+)\{([^{}]*)\}/g)) rules.push({ sel: mm[1].trim(), body: mm[2] });
        const classes = new Set(hides.flatMap((h) => h[2]).filter((c) => c.startsWith('nfi-')));
        const giveDisplay = [...classes].filter((c) => rules.some((r) => /(^|;)\s*display\s*:\s*(?!none)/.test(r.body) &&
            r.sel.split(',').some((s) => new RegExp('\\.' + c + '(?![\\w-])(?!\\[hidden\\])[^\\s>+~]*$').test(s.trim()))));
        expect(giveDisplay.length, 'sanity: some toggled class sets a display').toBeGreaterThan(0);
        for (const c of giveDisplay) {
            const ok = rules.some((r) => /display\s*:\s*none/.test(r.body) && r.sel.split(',').some((s) => s.trim() === '.' + c + '[hidden]'));
            expect(ok, '.' + c + ' sets a display, so it needs .' + c + '[hidden] { display: none; }').toBe(true);
        }

        // Nothing the page or the level table says counts the levels or
        // names a last one: a level added later must not make a sentence
        // false.
        const COUNTED = /\b(two|three|four|five|2|3|4|5) levels\b|\b(last|final) level\b|\ball (the )?levels\b/i;
        const pageWords = await page.locator('main').evaluate((el) => el.innerText);
        expect(COUNTED.test(pageWords), 'the page counts its levels: ' + (pageWords.match(COUNTED) || [''])[0]).toBe(false);
        expect(COUNTED.test(content), 'the markup counts the levels').toBe(false);
        const levelWords = NT.LEVELS.flatMap((row) => [row.title, row.button, row.intro, row.chip, ...row.rules,
            ...(row.heads || []), ...(row.ruleGroups || []).map((g) => g.label)]);
        expect(levelWords.length).toBeGreaterThan(NI.LEVELS.flatMap((row) => row.rules).length + 12);
        expect(levelWords.filter((t) => COUNTED.test(t))).toEqual([]);
        await expect(page.locator('.nfi-level-btn')).toHaveCount(NT.LEVELS.length);
        // And with the depot level open, the same holds for what is on the page.
        await page.locator('#nfi-level-' + DEPOT).click();
        await expect(page.locator('#nfi-view-depot')).toBeVisible();
        const depotWords = await page.locator('main').evaluate((el) => el.innerText);
        expect(COUNTED.test(depotWords), 'the depot level counts the levels: ' + (depotWords.match(COUNTED) || [''])[0]).toBe(false);
        const depotIds = await page.locator('#nfi-card').evaluate((c) => Array.from(c.querySelectorAll('[id]')).map((e) => e.id));
        expect(depotIds.length).toBeGreaterThan(100);
        expect(depotIds.filter((id) => id.startsWith('nfi-box-'))).toHaveLength(23);
        expect(depotIds.filter((id) => !/^nfi-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id))).toEqual([]);
        expect(new Set(depotIds).size, 'no id twice').toBe(depotIds.length);
        await page.locator('#nfi-level-3').click();
        await expect(page.locator('#nfi-view-depot')).toBeHidden();
        // The page knows the depot level by its row's plan, never by its
        // number: a level put in front of it must not break it.
        expect(codeOnly(INLINE_SCRIPT)).not.toMatch(/\blevel\s*[!=]==?\s*\d/);
        expect(codeOnly(INLINE_SCRIPT)).not.toMatch(/\bid\s*[!=]==?\s*4\b/);
        expect(INLINE_SCRIPT).toContain("state.row.plan === 'depot'");
        // Whether a shift is done is read through doneOf, which reads a
        // building view's shift.done and a depot view's phase: a depot view
        // has no `shift`, so a bare read of shift.done anywhere else would be
        // right on the building's levels only.
        expect(codeOnly(INLINE_SCRIPT).match(/\.shift\.done\b/g), 'shift.done is read in doneOf and nowhere else').toHaveLength(1);
        expect(INLINE_SCRIPT).toContain("const doneOf = (v) => (v.shift ? v.shift.done : v.phase === 'done');");

        // A device's place on both drawings comes from its wing, row and
        // col, and a line's stops from the engine's routes, never from a
        // room number: the rooms were renumbered (odd north, even south)
        // with nothing on either drawing moving, and a number must never
        // drive geometry again.
        expect(INLINE_SCRIPT).not.toMatch(/%\s*100\b/);
        // Any device's id, whatever the variable is called (the script
        // names a device `dev` as well as `d`).
        expect(INLINE_SCRIPT).not.toMatch(/Number\(\s*\w+\.id\s*\)/);
        expect(INLINE_SCRIPT).not.toMatch(/\brun\(\s*\d{3}/);
        // As drawn: on every floor's plan the odd rooms are the north row,
        // above every even room, on both drawings.
        const rows = await page.evaluate(() => {
            const out = [];
            const rooms = (g) => Array.from(document.querySelectorAll('#' + g + ' rect.nfi-room[data-nfi-of]'))
                .filter((r) => /^\d+$/.test(r.getAttribute('data-nfi-of')))
                .map((r) => ({ id: Number(r.getAttribute('data-nfi-of')), y: r.getBBox().y }));
            for (const tab of ['nfi-tab-f3', 'nfi-tab-f2', 'nfi-tab-f1']) {
                document.getElementById(tab).click();
                out.push({ where: tab, rooms: rooms('nfi-lvl-g') });
            }
            out.push({ where: 'all floors', rooms: rooms('nfi-all-g') });
            return out;
        });
        for (const { where, rooms } of rows) {
            const floors = new Set(rooms.map((r) => Math.floor(r.id / 100)));
            expect(rooms.length, where).toBe(floors.size * 12);
            for (const fl of floors) {
                const here = rooms.filter((r) => Math.floor(r.id / 100) === fl);
                const odd = here.filter((r) => r.id % 2 === 1).map((r) => r.y);
                const even = here.filter((r) => r.id % 2 === 0).map((r) => r.y);
                expect(Math.max(...odd), where + ' floor ' + fl + ': odd rooms above even').toBeLessThan(Math.min(...even));
            }
        }
        expect(errors).toEqual([]);
    });

    test('32 where each level opens', async ({ page }) => {
        // Level 1 opens with the stage on Floor 1: Trunk A starts at the
        // router there, and its opening call's first offline controller
        // (111) is there. Levels 2 and 3 leave the floor open as it is, as
        // they always have. Next call, New shift and Same shift again
        // never move the floor.
        expect(OPEN_FLOOR).toEqual({ 1: 'F1' });
        const { m, errors } = await open(page, { width: 1280, height: 800 });
        const floorOpen = async (L, where, mm = m) => {
            await expect(page.locator(tabSel(L)), where).toHaveAttribute('aria-selected', 'true');
            await expect(page.locator('#nfi-devs-' + lower(L)), where).toBeVisible();
            await expect(page.locator('#nfi-band-' + lower(L)), where).toHaveAttribute('aria-current', 'true');
            expect(shownOf(mm), where + ': the mirror').toBe(L);
        };
        await floorOpen('F1', 'Level 1 on load');
        await page.locator('#nfi-game').evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
        await expect(page.locator('#nfi-dev-111')).toBeVisible();
        await expect(page.locator('#nfi-dev-111')).toBeInViewport();
        await expect(page.locator('#nfi-dev-111')).toHaveAttribute('aria-label', 'Room 111, MAC 5, offline');
        expect(await page.$$eval('#nfi-lvl-g rect.nfi-room[data-nfi-of="111"]', (els) => els.length)).toBe(1);
        await expectPageShows(page, m, '', 'Level 1 on load');

        // Levels 2 and 3 open where the floor already is; Level 1's button
        // lands on Floor 1 again, from wherever.
        await pressLevel(page, m, 2);
        await floorOpen('F1', 'Level 2 from Level 1');
        await show(page, m, 'F3');
        await pressLevel(page, m, 3);
        await floorOpen('F3', 'Level 3 from Floor 3');
        await pressLevel(page, m, 1);
        await floorOpen('F1', 'back to Level 1');
        await show(page, m, 'B');
        await pressLevel(page, m, 2);
        await floorOpen('B', 'Level 2 from the basement');
        await pressLevel(page, m, 1);
        await floorOpen('F1', 'Level 1 from the basement');
        await expectPageShows(page, m, NI.view(m.shift).startText, 'Level 1 again');

        // On Level 1 the player's own floor stays open through Next call,
        // New shift and Same shift again: none of them jumps to Floor 2 or
        // back to Floor 1.
        let r = await stopAt(page, m, '111');
        expect(r.code).toBe('found');
        await show(page, m, 'F3');
        r = await pressNext(page, m);
        await floorOpen('F3', 'after Next call');
        await expectPageShows(page, m, r.text, 'after Next call');
        let start = await pressNew(page, m, 5);
        await floorOpen('F3', 'after New shift');
        await expectPageShows(page, m, start, 'after New shift');
        await play(page, m);
        await show(page, m, 'R');
        start = await pressAgain(page, m);
        await floorOpen('R', 'after Same shift again');
        await expectPageShows(page, m, start, 'after Same shift again');

        // A phone opens on All floors, with Floor 1 the floor behind it: the
        // stage a wider window shows. A floor open on a phone moves to Floor
        // 1 when Level 1 opens, and stays when Level 2 or 3 does.
        const phone = await open(page, { width: 360, height: 740 });
        const p = phone.m;
        await expect(page.locator('#nfi-tab-all')).toHaveAttribute('aria-selected', 'true');
        expect([p.view, p.lvl]).toEqual(['ALL', 'F1']);
        await expectPageShows(page, p, '', 'a phone on load');
        await show(page, p, 'F3');
        await pressLevel(page, p, 2);
        await expect(page.locator('#nfi-tab-f3')).toHaveAttribute('aria-selected', 'true');
        await pressLevel(page, p, 1);
        await expect(page.locator('#nfi-tab-f1')).toHaveAttribute('aria-selected', 'true');
        await expectPageShows(page, p, NI.view(p.shift).startText, 'a phone back on Level 1');
        await page.setViewportSize({ width: 1280, height: 800 });
        p.desk = true;
        await expect(page.locator('#nfi-ov-frame > #nfi-view-all')).toBeVisible();
        await floorOpen('F1', 'the phone widened', p);
        await expectPageShows(page, p, NI.view(p.shift).startText, 'the phone widened');
        expect(errors.concat(phone.errors)).toEqual([]);
    });

    // ══ Level 4: the depots ═════════════════════════════════════════════

    test('33 Level 4: the fourth button, and what the page swaps', async ({ page }) => {
        const { errors } = await open(page, { width: 1440 });
        expect(DEPOT_ROW.button).toBe('Level 4 · Trace it out');
        expect(NT.LEVELS.filter((row) => row.plan === 'depot')).toHaveLength(1);
        const btn = page.locator('#nfi-level-' + DEPOT);
        await expect(btn).toHaveText(DEPOT_ROW.button);
        await expect(btn).toHaveAttribute('aria-pressed', 'false');
        const shownOf = (sels) => page.evaluate((list) => list.map((sel) => {
            const el = document.querySelector(sel);
            return !!el && el.getClientRects().length > 0;
        }), sels);
        const buildingOnly = ['#nfi-page-intro', '#nfi-tabs', '#nfi-rules', '#nfi-ov', '#nfi-view-lvl', '#nfi-tab-f1', '.nfi-band'];
        // (the legend's IP row is the depot's too, on a call with an IP room: held below)
        const depotOnly = ['#nfi-view-depot', '#nfi-depot-hd', '#nfi-log', '#nfi-call-card', '#nfi-boss-row', '#nfi-rule-groups', '#nfi-plan-words'];
        const none = (list) => list.map(() => false);
        const all = (list) => list.map(() => true);
        // Level 1 as it opens: nothing of the depot shows.
        expect(await shownOf(buildingOnly)).toEqual(all(buildingOnly));
        expect(await shownOf(depotOnly.concat(['#nfi-sketch-cap']))).toEqual(none(depotOnly).concat([false]));
        await expect(page.locator('#nfi-page-intro')).toHaveText(INTRO);
        await expect(page.locator('#nfi-scope')).toHaveText(SCOPE);
        await expect(page.locator('#nfi-panel')).toHaveAttribute('role', 'tabpanel');

        // The press paints the busy state first and deals after it: the
        // click returns with the button marked busy, Level 1 still pressed
        // and nothing swapped.
        const mid = await page.evaluate((id) => {
            const b = document.getElementById(id);
            b.click();
            return { busy: b.getAttribute('aria-busy'), pressed: b.getAttribute('aria-pressed'),
                depot: document.getElementById('nfi-view-depot').hidden, one: document.getElementById('nfi-level-1').getAttribute('aria-pressed') };
        }, 'nfi-level-' + DEPOT);
        expect(mid).toEqual({ busy: 'true', pressed: 'false', depot: true, one: 'true' });
        await expect(btn).toHaveAttribute('aria-pressed', 'true');
        expect(await btn.getAttribute('aria-busy')).toBeNull();
        await expect(page.locator('#nfi-level-1')).toHaveAttribute('aria-pressed', 'false');

        const shift = NT.newShift(DEPOT, NT.OPENING[DEPOT]);
        const v = await expectDepotShows(page, shift, 'the opening call');
        expect(v.jobText).toBe('Call 1 of 6, Depot A. 14 controllers are offline.');
        // The live region announces the call. Nobody on site says anything
        // on the opening call (the fifth call is the first where somebody
        // does; that is looked at below).
        expect(v.says).toEqual([]);
        await expect(page.locator('#nfi-result')).toHaveText(v.jobText);
        expect(await page.locator('#nfi-result').evaluate((el) => [el.getAttribute('role'), el.getAttribute('aria-live'), el.textContent]))
            .toEqual(['status', 'polite', v.jobText]);
        expect(await shownOf(buildingOnly)).toEqual(none(buildingOnly));
        expect(await shownOf(depotOnly)).toEqual(all(depotOnly));
        expect(await shownOf(['#nfi-view-all', '#nfi-names', '#nfi-flak', '#nfi-flak-hd', '#nfi-sketch-cap', '#nfi-notes li', '#nfi-says', '#nfi-wait', '#nfi-marks-cap']))
            .toEqual(none([1, 2, 3, 4, 5, 6, 7, 8, 9]));
        // The depot's second status line: there on this level only, empty as the call opens.
        expect(await page.evaluate(() => Array.from(document.querySelectorAll('main [aria-live], main [role="status"], main [role="alert"], main [role="log"]'))
            .map((el) => [el.id, el.getAttribute('role'), el.getAttribute('aria-live'), el.textContent])))
            .toEqual([['nfi-result', 'status', 'polite', v.jobText], ['nfi-more', 'status', 'polite', '']]);
        expect(await page.evaluate(() => document.getElementById('nfi-result').nextElementSibling.id)).toBe('nfi-more');
        // Empty, it is rendered (not display: none) with its box collapsed, so
        // it is in the accessibility tree before it first speaks.
        expect(await page.locator('#nfi-more').evaluate((el) => {
            const cs = getComputedStyle(el);
            return [cs.display, el.getClientRects().length, el.getBoundingClientRect().height, cs.marginTop, cs.marginBottom,
                cs.borderTopWidth, cs.borderBottomWidth, cs.paddingTop, cs.paddingBottom];
        }), 'the empty second status line: rendered, its box collapsed').toEqual(['block', 1, 0, '0px', '0px', '0px', '0px', '0px', '0px']);
        expect(await page.locator('main').getByRole('status').evaluateAll((els) => els.map((el) => el.id)), 'both status lines in the tree')
            .toEqual(['nfi-result', 'nfi-more']);
        {
            const cdp = await page.context().newCDPSession(page);
            const doc = await cdp.send('DOM.getDocument', { depth: 0 });
            const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#nfi-more' });
            const { node } = await cdp.send('DOM.describeNode', { nodeId });
            const { nodes } = await cdp.send('Accessibility.getFullAXTree');
            const ax = nodes.find((n) => n.backendDOMNodeId === node.backendNodeId);
            expect(ax && [ax.ignored, ax.role && ax.role.value], 'the empty second status line in Chromium\'s accessibility tree').toEqual([false, 'status']);
            await cdp.detach();
        }
        // The opening call has no room with an IP controller, so the legend has no IP row.
        expect(v.devices.some((d) => d.ip)).toBe(false);
        await expect(page.locator('#nfi-lg-tri')).toHaveCount(0);
        await expect(page.locator('#nfi-scope')).toHaveText(SCOPE_DEPOT);
        await expect(page.locator('#nfi-panel')).toHaveAttribute('role', 'group');
        await expect(page.locator('#nfi-panel')).toHaveAttribute('aria-labelledby', 'nfi-depot-hd');
        await expect(page.getByRole('group', { name: 'Depot ' + v.depot, exact: true })).toHaveCount(1);
        await expect(page.locator('#nfi-readout')).toHaveText('Click a box to see its controller.');
        await expect(page.locator('h1')).toHaveCount(1);
        // The call's card stands straight after the call, and what is said on site after the card.
        expect(await page.evaluate(() => [document.getElementById('nfi-job-text').nextElementSibling.id,
            document.getElementById('nfi-call-card').nextElementSibling.id])).toEqual(['nfi-call-card', 'nfi-says']);

        // The plan's words: the four sides, the four halls, the mezzanine
        // and its two ends, the bay, the panel and the lobby. And each is
        // drawn where it says: every box on the side or in the hall the
        // engine's plan gives it, the bank west end first.
        const geo = await depotGeo(page);
        expectPlanReads(geo, '1440');
        const labels = geo.texts.filter((t) => !t.of);
        expect(labels.map((t) => t.text).sort()).toEqual(PLAN_WORDS.slice().sort());
        const at = Object.fromEntries(labels.map((t) => [t.text, midOf(t.ink)]));
        const inside = (p, r) => p[0] > r[0] && p[0] < r[2] && p[1] > r[1] && p[1] < r[3];
        const beyond = (p, side, r) => ({ N: p[1] < r[1], S: p[1] > r[3], W: p[0] < r[0], E: p[0] > r[2] })[side];
        const rowOf = (side) => PLAN.boxes.filter((b) => b.kind === 'room' && b.side === side).map((b) => geo.rooms[b.id]);
        expect(inside(midOf(geo.mezz), geo.bay) && inside(midOf(geo.panel), geo.bay) && !inside(midOf(geo.panel), geo.mezz)).toBe(true);
        for (const b of PLAN.boxes) {
            const c = midOf(geo.rooms[b.id]);
            if (b.kind === 'room') {
                expect(beyond(c, b.side, geo.bay), b.id + ' is on the ' + SIDE_WORD[b.side] + ' side').toBe(true);
            } else if (PLAN.heaterHall[b.id]) {
                const h = PLAN.heaterHall[b.id];
                expect(beyond(c, h, geo.bay), b.id + ' hangs ' + SIDE_WORD[h] + ' of the bay').toBe(true);
                for (const r of rowOf(h)) expect(beyond(c, h, r), b.id + ' is in the hall, inside the ring of rooms').toBe(false);
            } else {
                expect(inside(c, geo.mezz), b.id + ' is on the mezzanine').toBe(true);
            }
        }
        const bank = PLAN.mezzanine.map((id) => midOf(geo.rooms[id])[0]);
        expect(bank.slice().sort((a, b) => a - b), 'the bank runs west end first').toEqual(bank);
        expect(PLAN.mezzanine).toEqual(['AH-1', 'AH-2', 'AH-3', 'AH-4']);
        expect(at['west end'][0] < at.Mezzanine[0] && at.Mezzanine[0] < at['east end'][0]).toBe(true);
        expect(at['west end'][0]).toBeLessThan(bank[1]);
        expect(at['east end'][0]).toBeGreaterThan(bank[2]);
        for (const w of ['west end', 'Mezzanine', 'east end']) expect(inside(at[w], geo.mezz), w + ' is on the mezzanine').toBe(true);
        for (const w of ['Vehicle bay', 'Panel']) expect(inside(at[w], geo.bay) && !inside(at[w], geo.mezz), w + ' is in the bay').toBe(true);
        for (const [word, side] of [['North side', 'N'], ['South side', 'S'], ['West side', 'W'], ['East side', 'E']]) {
            for (const r of rowOf(side)) expect(beyond(at[word], side, r), word + ' is outside its row of rooms').toBe(true);
        }
        for (const [word, side] of [['north hall', 'N'], ['south hall', 'S'], ['west hall', 'W'], ['east hall', 'E']]) {
            expect(beyond(at[word], side, geo.bay), word + ' is ' + SIDE_WORD[side] + ' of the bay').toBe(true);
            for (const r of rowOf(side)) expect(beyond(at[word], side, r), word + ' is inside the ring of rooms').toBe(false);
            for (const b of PLAN.boxes) expect(inside(at[word], geo.rooms[b.id]), word + ' is in no box').toBe(false);
        }
        expect(beyond(at.Lobby, 'S', geo.bay)).toBe(true);
        for (const b of PLAN.boxes) expect(inside(at.Lobby, geo.rooms[b.id])).toBe(false);

        // What the person on site says, on the opening shift's fifth call, the
        // first where somebody speaks: the live region announces the call and
        // then what is said, in the words the page shows (the job line, then
        // each person's name as shown, with its colon, and what they say);
        // and it is a quotation.
        for (let call = 1; call < 5; call++) {
            await stopBox(page, shift, findStop(shift));
            await nextDepot(page, shift);
        }
        const v5 = await expectDepotShows(page, shift, 'the fifth call');
        expect(v5.call).toBe(5);
        expect(v5.says.length).toBeGreaterThan(0);
        const said = openingSaid(v5);
        await expect(page.locator('#nfi-result')).toHaveText(said);
        const shown = await page.evaluate(() => Array.from(document.querySelectorAll('#nfi-says .nfi-says-one'))
            .map((d) => d.querySelector('.nfi-says-who').textContent + ' ' + d.querySelector('.nfi-says-text').textContent));
        expect(said).toBe(v5.jobText + shown.map((t) => ' ' + t).join(''));
        expect(await shownOf(['#nfi-says'])).toEqual([true]);
        const quote = page.locator('#nfi-says blockquote.nfi-says-text');
        await expect(quote).toHaveText(v5.says.map((x) => x.text));
        await expect(page.locator('#nfi-says p.nfi-says-who')).toHaveText(v5.says.map((x) => x.who + ':'));
        expect(await quote.first().evaluate((el) => [getComputedStyle(el, '::before').content, getComputedStyle(el, '::after').content]))
            .toEqual(['"“"', '"”"']);
        // This call has rooms with an IP controller: the legend's IP row is there.
        expect(v5.devices.some((d) => d.ip)).toBe(true);
        await expect(page.locator('#nfi-lg-tri')).toHaveText(LEGEND_IP);
        // A stop that misses, so the key to the plan's marks shows too.
        const T5 = NT.truth(shift);
        const miss = BOX_IDS.find((id, n) => n !== T5.lNode && n !== T5.fNode);
        expect((await stopBox(page, shift, miss)).solved).toBe(false);
        const depotLines = ['#nfi-says', '#nfi-marks-cap', '#nfi-wait'];
        const hiddenOf = (sels) => page.evaluate((list) => list.map((sel) => document.querySelector(sel).hidden), sels);
        expect(await shownOf(depotLines), 'before the switch: what is said, and the key to the marks').toEqual([true, true, false]);

        // Back to Level 1: the building's own page, as it was, with its one status region.
        await page.locator('#nfi-level-1').click();
        await expect(page.locator('#nfi-level-1')).toHaveAttribute('aria-pressed', 'true');
        expect(await hiddenOf(depotLines), 'what is said and the key to the marks are put away').toEqual([true, true, true]);
        expect(await shownOf(depotLines)).toEqual([false, false, false]);
        await expect(page.locator('#nfi-lg-tri')).toHaveCount(0);
        // And from a closed call whose score has not come (the idle working
        // out held back by the test, so the find shows the waiting line):
        // a find and the switch in one task put the waiting line away too.
        await page.evaluate(() => { window.requestIdleCallback = () => 0; });
        await btn.click();
        await expect(btn).toHaveAttribute('aria-pressed', 'true');
        const again = NT.newShift(DEPOT, NT.OPENING[DEPOT]);
        await expect(page.locator('#nfi-job-text')).toHaveText(NT.view(again).jobText);
        await page.locator(boxSel(findStop(again))).click();
        const waited = await page.evaluate(() => {
            const w = document.getElementById('nfi-wait');
            document.getElementById('nfi-act').click();
            const atFind = [w.hidden, w.getClientRects().length > 0, document.getElementById('nfi-result').textContent.startsWith('Found it. ')];
            document.getElementById('nfi-level-1').click();
            return [atFind, [w.hidden, document.getElementById('nfi-level-1').getAttribute('aria-pressed')]];
        });
        expect(waited, 'the waiting line shown at the find, and put away by the switch').toEqual([[false, true, true], [true, 'true']]);
        expect(await hiddenOf(depotLines)).toEqual([true, true, true]);
        expect(await shownOf(buildingOnly)).toEqual(all(buildingOnly));
        expect(await shownOf(depotOnly.concat(['#nfi-sketch-cap']))).toEqual(none(depotOnly).concat([false]));
        expect(await page.evaluate(() => [document.getElementById('nfi-more'), document.getElementById('nfi-level-text').hidden,
            document.getElementById('nfi-card').classList.contains('nfi-no-intro')])).toEqual([null, false, false]);
        await expect(page.locator('#nfi-level-text')).toHaveText(NI.LEVELS[0].intro);
        await expect(page.locator('#nfi-scope')).toHaveText(SCOPE);
        await expect(page.locator('#nfi-panel')).toHaveAttribute('role', 'tabpanel');
        await expect(page.locator('#nfi-rules li')).toHaveText(plain(NI.LEVELS[0].rules));
        await expect(page.locator('#nfi-dev-111')).toHaveAttribute('aria-label', 'Room 111, MAC 5, offline');
        expect(errors).toEqual([]);
    });

    test('34 Level 4: twenty-three boxes, named', async ({ page }) => {
        const { errors, shift } = await openDepot(page, { width: 1440 });
        let v = plain(NT.view(shift));
        expect(v.devices.map((d) => d.id)).toEqual(BOX_IDS);
        expect(BOX_IDS).toHaveLength(23);
        const read = () => page.$$eval('.nfi-box', (bs) => bs.map((b) => ({ id: b.getAttribute('data-nfi-box'), tag: b.tagName, type: b.getAttribute('type'),
            name: b.getAttribute('aria-label'), pressed: b.getAttribute('aria-pressed'), tab: b.tabIndex, dom: b.id, text: b.textContent })));
        let got = await read();
        // One real button a box, in the plan's own order (round the ring,
        // the heaters, the bank), each named with its name, where it is,
        // its address and its state.
        expect(got.map((b) => b.id)).toEqual(BOX_IDS);
        expect(got.every((b) => b.tag === 'BUTTON' && b.type === 'button' && b.text === '')).toBe(true);
        // A box is easier to hit than it is drawn, and its hover wash
        // covers the drawn box only: inside the button on every side, and
        // smaller than it wherever the button reaches past the box (each
        // air handler's reaches down into the bay).
        const wash = await page.$$eval('.nfi-box', (bs) => bs.map((b) => {
            const st = getComputedStyle(b, '::before');
            const r = b.getBoundingClientRect();
            return { id: b.getAttribute('data-nfi-box'), content: st.content, pos: st.position, events: st.pointerEvents,
                inset: [st.top, st.right, st.bottom, st.left].map(parseFloat), w: r.width, h: r.height, bg: getComputedStyle(b).backgroundColor };
        }));
        for (const w of wash) {
            expect([w.content, w.pos, w.events], w.id).toEqual(['""', 'absolute', 'none']);
            expect(w.inset.every((n) => n >= -0.01), w.id + ' ' + w.inset).toBe(true);
            expect(w.inset[0] + w.inset[2], w.id).toBeLessThan(w.h * 0.6);
            expect(w.inset[1] + w.inset[3], w.id).toBeLessThan(w.w * 0.6);
            expect(w.bg, w.id).toBe('rgba(0, 0, 0, 0)');
        }
        for (const id of PLAN.mezzanine) expect(wash.find((w) => w.id === id).inset[2], id).toBeGreaterThan(20);
        await page.locator(boxSel('AH-2')).hover();
        expect(await page.locator(boxSel('AH-2')).evaluate((b) => [getComputedStyle(b).backgroundColor,
            getComputedStyle(b, '::before').backgroundColor !== 'rgba(0, 0, 0, 0)'])).toEqual(['rgba(0, 0, 0, 0)', true]);
        await page.mouse.move(2, 2);
        expect(got.map((b) => b.dom)).toEqual(BOX_IDS.map((id) => 'nfi-box-' + lower(id)));
        expect(got.map((b) => b.name)).toEqual(v.devices.map(boxName));
        for (const d of v.devices) {
            const name = got.find((b) => b.id === d.id).name;
            expect(name.startsWith(d.label + ', '), name).toBe(true);
            expect(name.includes(', ' + d.address + ', '), name).toBe(true);
            expect(name.endsWith(', ' + d.status), name).toBe(true);
        }
        expect(got.filter((b) => b.tab === 0).map((b) => b.id), 'one tab stop').toEqual([BOX_IDS[0]]);
        expect(got.every((b) => b.pressed === 'false')).toBe(true);
        // Through the accessibility tree, the opening call's facts written out.
        await expect(page.getByRole('group', { name: 'Plan of the depot', exact: true }).getByRole('button')).toHaveCount(23);
        for (const [name, id] of [['Room 105, west side, MAC 18, offline', '105'], ['Room 113, east side, MAC 10, offline', '113'],
            ['Hall heater UH-2, north hall, MAC 22, offline', 'UH-2'],
            ['Air handler AH-1, mezzanine, MAC 4, online', 'AH-1'], ['Room 108, north side, MAC 5, online', '108']]) {
            await expect(page.getByRole('button', { name, exact: true })).toHaveAttribute('id', 'nfi-box-' + lower(id));
        }
        // Each button lies over its own box and holds all of it.
        let geo = await depotGeo(page);
        for (const b of geo.buttons) {
            const r = geo.rooms[b.id];
            expect(b.scr[0] <= r[0] + 0.6 && b.scr[1] <= r[1] + 0.6 && b.scr[2] >= r[2] - 0.6 && b.scr[3] >= r[3] - 0.6, b.id + "'s button holds its box").toBe(true);
        }
        for (let i = 0; i < geo.buttons.length; i++) {
            for (let j = i + 1; j < geo.buttons.length; j++) {
                expect(overlap(geo.buttons[i].scr, geo.buttons[j].scr, 0.6), geo.buttons[i].id + ' and ' + geo.buttons[j].id + ' overlap').toBe(false);
            }
        }
        // The marks: offline is a hatch and a wash, and nothing is stopped or
        // picked yet. No room of the opening call has an IP controller (the
        // triangle and the address of one are looked at on the third call, below).
        v = await expectDepotShows(page, shift, 'the opening call');
        const marks = () => page.evaluate(() => {
            const of = (sel) => Array.from(document.querySelectorAll('#nfi-depot-g ' + sel)).map((e) => e.getAttribute('data-nfi-of')).sort();
            const pat = document.querySelector('#nfi-depot-g .nfi-pat-off');
            return { hatch: of('.nfi-pat-off'), tri: of('.nfi-ip-mark'), stop: of('.nfi-stop'), sel: of('.nfi-sel'),
                hatchFill: pat ? getComputedStyle(pat).fill.slice(0, 4) : '' };
        });
        const offline = v.devices.filter((d) => d.status === 'offline').map((d) => d.id).sort();
        const ip = v.devices.filter((d) => d.ip).map((d) => d.id).sort();
        expect(offline).toHaveLength(14);
        expect(ip).toEqual([]);
        expect(await marks()).toEqual({ hatch: offline, tri: ip, stop: [], sel: [], hatchFill: 'url(' });
        await expect(page.locator('#nfi-lg-states')).toHaveText(LEGEND_L1);
        // the legend's IP row only on a call whose list has a room with an IP controller: not this one
        await expect(page.locator('#nfi-lg-tri')).toHaveCount(0);
        // The Offline chip, the only chip, takes the hatch off and puts it back.
        const chips = page.getByRole('group', { name: CHIPS_HEAD, exact: true }).getByRole('button');
        await expect(chips).toHaveCount(1);
        await expect(page.getByRole('button', { name: DEPOT_ROW.chip, exact: true })).toHaveAttribute('id', 'nfi-chip-off');
        await expect(page.locator('#nfi-chip-off')).toHaveAttribute('aria-pressed', 'true');
        await page.locator('#nfi-chip-off').click();
        await expect(page.locator('#nfi-chip-off')).toHaveAttribute('aria-pressed', 'false');
        expect(await marks()).toEqual({ hatch: [], tri: ip, stop: [], sel: [], hatchFill: '' });
        await expectDepotShows(page, shift, 'the chip off');
        await page.locator('#nfi-chip-off').click();
        expect((await marks()).hatch).toEqual(offline);
        // A pick: pressed, outlined, read out, and the act button named for it.
        await page.locator(boxSel('105')).click();
        got = await read();
        expect(got.filter((b) => b.pressed === 'true').map((b) => b.id)).toEqual(['105']);
        expect((await marks()).sel).toEqual(['105']);
        const dsc = plain(NT.describe(shift, '105'));
        expect(dsc.act.label).toBe('Stop at 105');
        await expect(page.locator('#nfi-act')).toHaveText(dsc.act.label);
        await expect(page.locator('#nfi-readout')).toHaveText(dsc.strong + dsc.rest + dsc.status);
        await page.locator(boxSel('UH-2')).click();
        expect((await read()).filter((b) => b.pressed === 'true').map((b) => b.id)).toEqual(['UH-2']);
        const heater = plain(NT.describe(shift, 'UH-2'));
        await expect(page.locator('#nfi-act')).toHaveText(heater.act.label);
        await expect(page.locator('#nfi-readout')).toHaveText(heater.strong + heater.rest + heater.status);
        // A stop: the stopped mark on that box, and ", stopped here" in its name.
        const r = await stopBox(page, shift, '105');
        expect(r.solved).toBe(false);
        expect((await marks()).stop).toEqual(['105']);
        await expect(page.getByRole('button', { name: 'Room 105, west side, MAC 18, offline, stopped here', exact: true })).toHaveCount(1);
        await expectDepotShows(page, shift, 'after a stop');
        // Nothing clickable in the game is anything but a <button type=button>,
        // but the folds' own summaries.
        const odd = await page.locator('#nfi-card').evaluate((c) => Array.from(c.querySelectorAll('*')).filter((el) =>
            el.tagName !== 'BUTTON' && el.tagName !== 'SUMMARY' && (el.hasAttribute('tabindex') || el.hasAttribute('onclick') ||
                el.getAttribute('role') === 'button' || el.tagName === 'A' || el.tagName === 'INPUT')).length);
        expect(odd).toBe(0);
        expect(await page.locator('#nfi-card button').evaluateAll((bs) => bs.every((b) => b.getAttribute('type') === 'button'))).toBe(true);
        geo = await depotGeo(page);
        expectPlanReads(geo, 'after a stop');
        // An IP room: a triangle and its address. The opening shift's third
        // call is its first with replaced rooms (110 and 111).
        await stopBox(page, shift, findStop(shift));
        await nextDepot(page, shift);
        expect(plain(NT.view(shift)).devices.some((d) => d.ip), 'sanity: the second call has no IP room either').toBe(false);
        await expect(page.locator('#nfi-lg-tri')).toHaveCount(0);
        await stopBox(page, shift, findStop(shift));
        await nextDepot(page, shift);
        v = await expectDepotShows(page, shift, 'the third call');
        const ip3 = v.devices.filter((d) => d.ip).map((d) => d.id).sort();
        expect(ip3).toEqual(['110', '111']);
        expect(v.devices.filter((d) => d.ip).every((d) => d.status === 'online' && /^IP \d+\.\d+\.\d+\.\d+$/.test(d.address))).toBe(true);
        expect((await marks()).tri).toEqual(ip3);
        await expect(page.getByRole('button', { name: 'Room 110, north side, IP 10.0.4.10, online', exact: true })).toHaveAttribute('id', 'nfi-box-110');
        expectPlanReads(await depotGeo(page), 'the third call');
        // and now the legend has its IP row, with the triangle's swatch
        await expect(page.locator('#nfi-lg-tri')).toHaveText(LEGEND_IP);
        expect(await page.locator('#nfi-lg-tri').evaluate((li) => li.querySelectorAll('svg[aria-hidden="true"] .nfi-ip-mark').length)).toBe(1);
        // which goes again on a call with no IP room (a new shift's first)
        const fresh = await newDepotShift(page, shift, 1);
        expect(plain(NT.view(fresh)).devices.some((d) => d.ip), 'sanity: a first call has no IP room').toBe(false);
        await expect(page.locator('#nfi-lg-tri')).toHaveCount(0);
        expect(errors).toEqual([]);
    });

    test('35 Level 4: a stop\'s whole line, and the log', async ({ page }) => {
        const { errors, shift } = await openDepot(page, { width: 1440 });
        const log = page.locator('#nfi-log-list li');
        const whole = (sel) => page.locator(sel).evaluateAll((els) => els.map((el) => {
            const cs = getComputedStyle(el);
            return el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1 && cs.textOverflow !== 'ellipsis' &&
                cs.whiteSpace !== 'nowrap' && (cs.webkitLineClamp === 'none' || cs.webkitLineClamp === '');
        }));
        await expect(page.getByRole('heading', { name: 'Stops on this call', exact: true })).toBeVisible();
        expect(await page.locator('#nfi-log-list').evaluate((el) => el.tagName)).toBe('OL');
        await expect(log).toHaveCount(0);
        await expect(page.locator('#nfi-log-none')).toBeVisible();
        await expect(page.locator('#nfi-log-none')).toHaveText('None yet.');
        await expect(page.locator('#nfi-moves')).toHaveText('Stops on this call: 0. This shift: 0.');
        await expect(page.locator('#nfi-score-list li')).toHaveCount(0);

        // A miss: the engine's whole line in the result, and the log one line longer.
        const r1 = await stopBox(page, shift, '108');
        expect(r1.code).toBe('live');
        expect(r1.text.startsWith('108 is online and the trunk is live on both sides of it, so the break is further along. Above the ceiling the wire goes on ')).toBe(true);
        expect(await log.allTextContents()).toEqual([r1.text]);
        await expect(page.locator('#nfi-log-none')).toBeHidden();
        expect(await whole('#nfi-result')).toEqual([true]);
        expect(await whole('#nfi-log-list li')).toEqual([true]);
        await expect(page.locator('#nfi-moves')).toHaveText('Stops on this call: 1. This shift: 1.');
        // The same box again: the engine's repeat line, whole, and no new line in the log.
        const again = await stopBox(page, shift, '108');
        expect(again.code).toBe('repeat');
        expect(again.text).toBe('You already stopped at 108. ' + r1.text);
        expect(await log.allTextContents()).toEqual([r1.text]);
        await expect(page.locator('#nfi-moves')).toHaveText('Stops on this call: 1. This shift: 1.');
        // A second miss, on the dead side.
        const r2 = await stopBox(page, shift, '116');
        expect(r2.solved).toBe(false);
        expect(r2.code).toBe('dead');
        expect(await log.allTextContents()).toEqual([r1.text, r2.text]);
        expect(plain(NT.view(shift)).log.map((row) => row.text)).toEqual([r1.text, r2.text]);
        expect(await whole('#nfi-log-list li')).toEqual([true, true]);
        await expectDepotShows(page, shift, 'two misses');
        // The find: its whole line in the result, and last in the log.
        const r3 = await stopBox(page, shift, findStop(shift));
        expect(r3.code).toBe('found');
        expect(r3.text.startsWith('Found it. ')).toBe(true);
        expect(await log.allTextContents()).toEqual([r1.text, r2.text, r3.text]);
        await expect(page.locator('#nfi-log-list li.nfi-log-found')).toHaveText([r3.text]);
        expect(await whole('#nfi-result')).toEqual([true]);
        expect(await whole('#nfi-log-list li')).toEqual([true, true, true]);
        await expect(page.locator('#nfi-moves')).toHaveText('Stops on this call: 3. This shift: 3.');
        // the call's row under This shift: the engine's score line for it
        const score1 = plain(NT.settle(shift)).score;
        expect(score1.startsWith('3 stops. A careful trace takes 1 here.')).toBe(true);
        await expect(page.locator('#nfi-score-list li')).toHaveText(['Call 1: ' + score1]);
        await expectDepotShows(page, shift, 'the call closed');
        // A closed call: the act button says so in the engine's words, and
        // picking a box changes neither the log nor the result.
        await page.locator(boxSel('110')).click();
        expect(plain(NT.describe(shift, '110')).act).toEqual({ label: 'This call is closed', enabled: false });
        await expect(page.locator('#nfi-act')).toHaveText('This call is closed');
        await expect(page.locator('#nfi-act')).toHaveAttribute('aria-disabled', 'true');
        expect(await log.allTextContents()).toEqual([r1.text, r2.text, r3.text]);
        await expect(page.locator('#nfi-result')).toHaveText(r3.text);

        // The next call: the press paints its busy state first and deals
        // after it; then the log starts again, and the shift's list keeps the call.
        const before = NT.view(shift).jobText;
        expect(await page.evaluate(() => {
            const b = document.getElementById('nfi-next');
            b.click();
            return [b.getAttribute('aria-busy'), document.getElementById('nfi-job-text').textContent];
        })).toEqual(['true', before]);
        const n = plain(NT.nextCall(shift));
        await expect(page.locator('#nfi-job-text')).toHaveText(NT.view(shift).jobText);
        expect(await page.locator('#nfi-next').getAttribute('aria-busy')).toBeNull();
        expect(n.code).toBe('next');
        expect(n.text).toBe(NT.view(shift).jobText);
        await expect(page.locator('#nfi-result')).toHaveText(openingSaid(plain(NT.view(shift))));
        await expect(log).toHaveCount(0);
        await expect(page.locator('#nfi-log-none')).toBeVisible();
        await expect(page.locator('#nfi-moves')).toHaveText('Stops on this call: 0. This shift: 3.');
        await expect(page.locator('#nfi-score-list li')).toHaveText(['Call 1: ' + score1]);
        await expect(page.locator('#nfi-next')).toHaveAttribute('aria-disabled', 'true');
        const v2 = await expectDepotShows(page, shift, 'the second call');
        expect(v2.says).toEqual([]);
        // One stop is "One stop."
        const r4 = await stopBox(page, shift, findStop(shift));
        expect(r4.code).toBe('found');
        const score2 = plain(NT.settle(shift)).score;
        expect(score2).toBe('One stop. A careful trace takes the same here.');
        await expect(page.locator('#nfi-score-list li')).toHaveText(['Call 1: ' + score1, 'Call 2: ' + score2]);
        await expect(page.locator('#nfi-moves')).toHaveText('Stops on this call: 1. This shift: 4.');
        expect(await log.allTextContents()).toEqual([r4.text]);
        expect(errors).toEqual([]);
    });

    test('36 Level 4: nothing of the wire while a call is open', async ({ page }) => {
        const { errors, shift } = await openDepot(page, { width: 1440 });
        const sketchParts = () => page.evaluate(() => ({
            wire: document.getElementById('nfi-sketch-wire').childNodes.length,
            marks: document.getElementById('nfi-sketch-marks').childNodes.length,
            drawn: document.querySelectorAll('#nfi-card [data-nfi-seq], #nfi-depot-g .nfi-wire, #nfi-depot-g .nfi-wire-edge, #nfi-depot-g .nfi-node, #nfi-depot-g .nfi-x, #nfi-depot-g .nfi-t-seq').length,
            cap: document.getElementById('nfi-sketch-cap').hidden,
            list: document.getElementById('nfi-sketch-list').childNodes.length,
            lead: document.getElementById('nfi-sketch-lead').textContent,
            hd: document.getElementById('nfi-depot-hd').textContent,
            // every element of the plan that carries a box, by layer, in drawing order
            layers: Array.from(document.querySelectorAll('#nfi-depot-g [data-nfi-of]')).map((e) => e.getAttribute('data-nfi-of')),
            buttons: Array.from(document.querySelectorAll('.nfi-box')).map((b) => b.getAttribute('data-nfi-box')),
            picked: document.querySelectorAll('.nfi-box[aria-pressed="true"]').length,
            chip: document.getElementById('nfi-chip-off').getAttribute('aria-pressed') === 'true',
            words: document.getElementById('nfi-card').textContent,
        }));
        const descents = (list) => list.filter((id, i) => i > 0 && BOX_IDS.indexOf(id) < BOX_IDS.indexOf(list[i - 1])).length;
        const expectNoWire = async (where) => {
            const wire = dealtWire(shift);
            const v = plain(NT.view(shift));
            // Sanity: there is a wire to hide, it is not the plan's order,
            // and the engine has handed none of it over.
            expect(wire.slice().sort(), where).toEqual(BOX_IDS.slice().sort());
            expect(wire, where).not.toEqual(BOX_IDS);
            expect(descents(wire), where + ': sanity, the wire doubles back against the plan\'s order').toBeGreaterThanOrEqual(2);
            expect(v.phase, where).toBe('work');
            expect('reveal' in v && v.reveal != null, where).toBe(false);
            const p = await sketchParts();
            // The page's own sketch holders are empty, and nothing of a sketch is drawn.
            expect([p.wire, p.marks, p.drawn, p.list, p.lead, p.cap], where).toEqual([0, 0, 0, 0, '', true]);
            expect(p.hd, where).toBe('Depot ' + v.depot);
            expect(p.words.includes('The break is') || p.words.includes('Found it'), where).toBe(false);
            // The buttons are in the plan's order, and the plan is drawn
            // layer by layer in the plan's order (the boxes, their offline
            // marks, their words, the stopped marks, the picked outline):
            // each layer runs up the plan's list, so the only steps back
            // down it are where one layer ends and the next begins. A
            // layer drawn in the wire's order would add steps of its own.
            expect(p.buttons, where).toEqual(BOX_IDS);
            expect(p.layers.length, where).toBeGreaterThanOrEqual(3 * 23);
            const layers = 2 + (p.chip && v.devices.some((d) => d.status === 'offline') ? 1 : 0) +
                (v.devices.some((d) => d.stopped) ? 1 : 0) + p.picked;
            expect(descents(p.layers), where + ': the plan is drawn in the plan\'s order').toBeLessThanOrEqual(layers - 1);
            // And the wire is nowhere in the card: no run of boxes in any
            // attribute or text is longer than the longest run the wire
            // shares with one thing in view, taken on its own: the plan's
            // order (its layers drawn one after another, so that order
            // twice over), the offline list, the log's stops, and each
            // thing the engine has handed over, in the order it gives it:
            // each of the boss's answers in view(), and from marks(view),
            // which the page draws and says in words, each stop with the
            // boxes its line fits, each hop, the boxes named and each
            // drawing. Taken one at a time, no two of them make a longer
            // run by being joined end to end. The marks on the page are
            // held to marks(view) exactly. Test 76 looks for what runs
            // cannot see, a single box given away, on the opening call as
            // played here and as two other shifts' first calls open.
            const m = await expectMarks(page, v, where);
            const { stream, run } = await wireRun(page, wire);
            expect(stream.length, where).toBeGreaterThan(100);
            const sources = [BOX_IDS.concat(BOX_IDS), v.lists.offline.items.map((it) => it.short), v.log.map((row) => row.device),
                ...v.boss.calls.map((b) => idsIn(JSON.stringify(b))), ...m.stops.map((st) => [st.id].concat(st.fits)),
                ...m.hops.map((h) => [h.from, h.to]), m.named, ...m.drawn.map((d) => d.run)];
            expect(run, where + ': the longest run of the dealt wire in the card')
                .toBeLessThanOrEqual(Math.max(...sources.map((src) => longestRun(src, wire))));
            expect(run, where).toBeLessThan(wire.length);
            // and the engine has handed over no find, no reveal and no score
            expect([m.found, v.marks, v.score, v.par == null], where).toEqual([null, [], null, true]);
            return run;
        };
        await expectNoWire('the opening call');
        await stopBox(page, shift, '105');
        await expectNoWire('after a miss');
        await stopBox(page, shift, '116');
        await page.locator(boxSel('AH-3')).click();
        await expectNoWire('after two misses and a pick');
        // a stop whose line fits one box alone: the plan draws that hop, and no more of the wire
        await stopBox(page, shift, '110');
        expect(plain(NT.marks(NT.view(shift))).hops).toEqual([{ from: '115', to: '116', by: 'line' }, { from: '110', to: '111', by: 'line' }]);
        await expectNoWire('after a stop whose line names the next box');
        // the boss does not know this depot: he names a box, and the plan badges it
        expect((await callBoss(page, shift)).kind).toBe('name');
        await expectNoWire('after a call to the boss');
        await page.locator('#nfi-chip-off').click();
        await expectNoWire('with the chip off');
        await page.locator('#nfi-chip-off').click();

        // The same search finds the wire the moment the call is closed: the
        // check above can see what it says is not there.
        const wire = dealtWire(shift);
        const r = await stopBox(page, shift, findStop(shift));
        expect(r.code).toBe('found');
        expect((await wireRun(page, wire)).run).toBe(wire.length);
        const closed = await sketchParts();
        expect(closed.wire, 'a stroke and its border for each hop').toBe(2 * wire.length);
        expect(closed.drawn).toBeGreaterThan(3 * wire.length);
        expect([closed.cap, closed.list]).toEqual([false, wire.length]);
        await expectSketch(page, shift, 'call 1');
        // It stays through a pick and a press on the closed call ...
        await page.locator(boxSel('110')).click();
        await expectSketch(page, shift, 'call 1, after a pick');
        // ... and is gone when the next call opens, with nothing of the new wire in its place.
        await nextDepot(page, shift);
        expect(dealtWire(shift)).not.toEqual(wire);
        await expectNoWire('the second call');
        await stopBox(page, shift, BOX_IDS.find((id) => ![findStop(shift), BOX_IDS[NT.truth(shift).fNode]].includes(id)));
        await expectNoWire('the second call, after a stop');
        // the boss knows this depot: he draws a stretch, and the plan holds that stretch and no more
        const drew = await callBoss(page, shift);
        expect([drew.kind, drew.counted]).toEqual(['wire', true]);
        expect(plain(NT.marks(NT.view(shift))).hops.filter((h) => h.by === 'boss').length).toBeGreaterThan(0);
        await expectNoWire('the second call, after the boss drew a stretch');
        expect(errors).toEqual([]);
    });

    test('37 Level 4: the sketch left after a call', async ({ page }) => {
        test.setTimeout(180_000);
        const { errors, shift } = await openDepot(page, { width: 1440 });
        // The opening shift's six calls between them hold a break in a
        // cable, a splice that came apart, splices in view and one well
        // hidden. (A break with a hidden splice between its two ends, and
        // a trunk that ends above a replaced room, are on other shifts, below.)
        const seen = { cable: 0, splice: 0, shown: 0, hidden: 0, across: 0, end: 0 };
        for (let call = 1; call <= 6; call++) {
            const where = 'call ' + call;
            const r = await stopBox(page, shift, findStop(shift));
            expect(r.code, where).toBe('found');
            const { v } = await expectSketch(page, shift, where);
            const rv = v.reveal;
            // The engine's own line names the break live end first; the words
            // under the sketch name the same two places, the plain box first
            // where only one of them is a splice.
            expect(r.text.includes('The break is ' + breakPhrase(rv) + '.'), where + ': ' + r.text).toBe(true);
            await expect(page.locator('#nfi-sketch-lead')).toHaveText('From the panel in the bay, in wire order. Break ' + pagePhrase(rv) + '.');
            seen[rv.break.at ? 'splice' : 'cable'] += 1;
            seen.shown += rv.splices.filter((sp) => !sp.hidden).length;
            seen.hidden += rv.splices.filter((sp) => sp.hidden).length;
            if (!rv.break.at && rv.wire.indexOf(rv.break.down) - rv.wire.indexOf(rv.break.up) > 1) seen.across += 1;
            if (rv.splices.some((sp) => sp.id === rv.wire[rv.wire.length - 1])) seen.end += 1;
            // The sketch in words: folded, and it opens with the keyboard.
            if (call === 1) {
                const fold = page.locator('#nfi-sketch-words');
                expect(await fold.evaluate((d) => [d.tagName, d.className, d.open])).toEqual(['DETAILS', 'prose-fold nfi-sketch-words', false]);
                await fold.locator('summary').focus();
                await page.keyboard.press('Enter');
                expect(await fold.evaluate((d) => d.open)).toBe(true);
                await expect(page.locator('#nfi-sketch-list > li').first()).toBeVisible();
                await expect(page.locator('#nfi-sketch-list > li')).toHaveCount(rv.wire.length);
                expectPlanReads(await depotGeo(page), where + ', the sketch drawn');
            }
            if (call < 6) {
                await nextDepot(page, shift);
                expect(await page.evaluate(() => [document.getElementById('nfi-sketch-wire').childNodes.length,
                    document.getElementById('nfi-sketch-marks').childNodes.length, document.getElementById('nfi-sketch-cap').hidden,
                    document.getElementById('nfi-sketch-list').childNodes.length]), where + ': gone when the next call opens').toEqual([0, 0, true, 0]);
            }
        }
        expect(seen.cable, 'a break in a cable was drawn').toBeGreaterThan(0);
        expect(seen.splice, 'a splice that came apart was drawn').toBeGreaterThan(0);
        expect(seen.shown, 'a splice in view was drawn').toBeGreaterThan(0);
        expect(seen.hidden, 'a well-hidden splice was drawn').toBeGreaterThan(0);
        // More wires: the first depot of other shifts, each drawn as dealt.
        let other = shift;
        for (const seed of [5, 4, 23, 150, 297]) {
            other = await newDepotShift(page, other, seed);
            const r = await stopBox(page, other, findStop(other));
            expect(r.code, 'seed ' + seed).toBe('found');
            const { v } = await expectSketch(page, other, 'seed ' + seed);
            expect(r.text.includes('The break is ' + breakPhrase(v.reveal) + '.'), 'seed ' + seed + ': ' + r.text).toBe(true);
            expectPlanReads(await depotGeo(page), 'seed ' + seed);
        }
        // And third calls of other shifts (the first rung with replaced
        // rooms), each picked for its break. Seed 3's break ends at a
        // splice on its far side; seed 27's on its live side, where the
        // page names the plain box first and the engine's own line does
        // not. Seed 42's break has a well-hidden splice between its two
        // ends; seed 19's trunk ends above a replaced room. Seeds 75, 6,
        // 133 and 1 have a splice come apart at 113, 104, 108 and 109,
        // the rooms beside a heater or beside UH-2's name, where the corner
        // of the mark that faces the hall can be taken.
        const cameApart = {};
        for (const seed of [3, 27, 42, 19, 75, 6, 133, 1]) {
            const where = 'seed ' + seed + ', call 3';
            other = await depotCall(page, other, seed, 3);
            const r = await stopBox(page, other, findStop(other));
            expect(r.code, where).toBe('found');
            const { v } = await expectSketch(page, other, where);
            const rv = v.reveal;
            expect(r.text.includes('The break is ' + breakPhrase(rv) + '.'), where + ': ' + r.text).toBe(true);
            expectPlanReads(await depotGeo(page), where);
            if (rv.break.at) cameApart[seed] = rv.break.at;
            if (!rv.break.at && rv.wire.indexOf(rv.break.down) - rv.wire.indexOf(rv.break.up) > 1) seen.across += 1;
            if (rv.splices.some((sp) => sp.id === rv.wire[rv.wire.length - 1])) seen.end += 1;
            if (seed === 3) {
                expect(r.text).toContain('The break is between 108 and the splice above 109.');
                await expect(page.locator('#nfi-sketch-lead')).toHaveText('From the panel in the bay, in wire order. Break between 108 and the splice above 109.');
            }
            if (seed === 27) {
                expect(r.text).toContain('The break is between the splice above 102 and 101.');
                await expect(page.locator('#nfi-sketch-lead')).toHaveText('From the panel in the bay, in wire order. Break between 101 and the splice above 102.');
            }
        }
        expect(seen.across, 'a break across a hidden splice was drawn').toBeGreaterThan(0);
        expect(seen.end, 'a trunk that ends above a replaced room was drawn').toBeGreaterThan(0);
        expect([75, 6, 133, 1].map((seed) => cameApart[seed]), 'splices come apart beside a heater and beside UH-2\'s name').toEqual(['113', '104', '108', '109']);
        expect(errors).toEqual([]);
    });

    test('38 Level 4: the rules panel, folded', async ({ page }) => {
        const { errors, shift } = await openDepot(page, { width: 1440 });
        const v = plain(NT.view(shift));
        const groups = plain(DEPOT_ROW.ruleGroups);
        expect(v.rules).toEqual(plain(DEPOT_ROW.rules));
        expect(v.heads).toEqual(plain(DEPOT_ROW.heads));
        expect(v.rules.length).toBeGreaterThan(8);
        expect(v.heads).toHaveLength(v.rules.length);
        expect(groups.reduce((n, g) => n + g.count, 0)).toBe(v.rules.length);
        // The intro is always in view, whole; the building's flat list is not used.
        await expect(page.locator('#nfi-level-text')).toBeVisible();
        await expect(page.locator('#nfi-level-text')).toHaveText(v.intro);
        expect(v.intro).toBe(DEPOT_ROW.intro);
        await expect(page.getByRole('heading', { name: 'How this level works', exact: true })).toBeVisible();
        await expect(page.locator('#nfi-rules')).toBeHidden();
        // The rules' own folds; the plan in words, the panel's last fold, has test 43.
        const panel = () => page.evaluate(() => Array.from(document.querySelectorAll('#nfi-rule-groups > :not(#nfi-plan-words)')).map((d) => ({
            tag: d.tagName, cls: d.className, open: d.open, label: d.querySelector(':scope > summary').textContent,
            heads: Array.from(d.querySelectorAll('.prose-fold-body > p.nfi-rule > .nfi-rule-hd')).map((b) => b.textContent),
            rules: Array.from(d.querySelectorAll('.prose-fold-body > p.nfi-rule > .nfi-rule-text')).map((x) => x.textContent),
            paras: Array.from(d.querySelectorAll('.prose-fold-body > p.nfi-rule')).map((x) => x.textContent),
            shown: Array.from(d.querySelectorAll('p.nfi-rule')).filter((x) => x.checkVisibility()).length,
            others: d.querySelectorAll('.prose-fold-body > :not(p.nfi-rule)').length + d.querySelectorAll(':scope > :not(summary):not(.prose-fold-body)').length,
        })));
        let p = await panel();
        // The engine's groups, in order, under the engine's labels; every
        // paragraph the engine's text in the engine's order, each under
        // the engine's heading for it, but in a fold of one paragraph,
        // whose own label heads it; and nothing else.
        const countOf = v.rules.map((rule, i) => {
            let at = 0;
            return groups.find((g) => { at += g.count; return i < at; }).count;
        });
        expect(groups.some((g) => g.count === 1), 'sanity: a group of one paragraph').toBe(true);
        expect(groups.some((g) => g.count > 1), 'sanity: a group of more').toBe(true);
        expect(p.map((g) => [g.tag, g.cls, g.others])).toEqual(groups.map(() => ['DETAILS', 'prose-fold', 0]));
        expect(p.map((g) => g.label)).toEqual(groups.map((g) => g.label));
        expect(p.map((g) => g.rules.length)).toEqual(groups.map((g) => g.count));
        expect(p.flatMap((g) => g.rules)).toEqual(v.rules);
        expect(p.flatMap((g) => g.heads)).toEqual(v.heads.filter((h, i) => countOf[i] > 1).map((h) => h + '.'));
        expect(p.map((g, i) => (groups[i].count === 1 ? g.heads.length : null))).toEqual(groups.map((g) => (g.count === 1 ? 0 : null)));
        expect(p.flatMap((g) => g.paras)).toEqual(v.rules.map((rule, i) => (countOf[i] > 1 ? v.heads[i] + '. ' + rule : rule)));
        // Folded as the level opens: no group open, no paragraph showing.
        expect(p.map((g) => [g.open, g.shown])).toEqual(groups.map(() => [false, 0]));
        await expect(page.getByRole('group', { name: 'How this level works', exact: true }).locator('summary'))
            .toHaveText(groups.map((g) => g.label).concat([PLAN_FOLD]));
        // A fold opens from the keyboard and shows its own paragraphs, whole.
        const second = page.locator('#nfi-rule-groups > details').nth(1);
        await second.locator('summary').focus();
        await page.keyboard.press('Enter');
        p = await panel();
        expect(p.map((g) => g.open)).toEqual(groups.map((g, i) => i === 1));
        expect(p.map((g) => g.shown)).toEqual(groups.map((g, i) => (i === 1 ? g.count : 0)));
        await expect(second.locator('p.nfi-rule').first()).toBeVisible();
        // The folds stay as the reader left them through a stop and a next call.
        await stopBox(page, shift, findStop(shift));
        await nextDepot(page, shift);
        expect((await panel()).map((g) => g.open)).toEqual(groups.map((g, i) => i === 1));
        await second.locator('summary').click();
        expect((await panel()).map((g) => g.open)).toEqual(groups.map(() => false));
        // Levels 1 to 3 keep their own plain list.
        await page.locator('#nfi-level-2').click();
        await expect(page.locator('#nfi-rule-groups')).toBeHidden();
        await expect(page.locator('#nfi-rules li')).toHaveText(plain(NI.LEVELS[1].rules));
        await expect(page.locator('#nfi-level-text')).toHaveText(NI.LEVELS[1].intro);
        expect(errors).toEqual([]);
    });

    test('39 Level 4: a whole shift by keyboard alone', async ({ page }) => {
        test.setTimeout(180_000);
        const { errors } = await open(page, { width: 1440 });
        const focusedId = () => page.evaluate(() => document.activeElement && document.activeElement.id);
        const tabTo = async (id, key) => {
            for (let i = 0; i < 250; i++) {
                if (await focusedId() === id) return i;
                await page.keyboard.press(key || 'Tab');
            }
            throw new Error('focus never reached #' + id);
        };
        await tabTo('nfi-level-' + DEPOT);
        await page.keyboard.press('Enter');
        await expect(page.locator('#nfi-view-depot')).toBeVisible();
        expect(await focusedId(), 'the level button keeps the focus').toBe('nfi-level-' + DEPOT);
        const shift = NT.newShift(DEPOT, NT.OPENING[DEPOT]);
        let stops = 0;
        let roving = BOX_IDS[0];
        const rows = [];
        // To a box with the arrow keys from wherever the plan's one tab stop
        // is, pick it with Enter, then Tab on to the act button and press it.
        const visit = async (id, jump) => {
            const to = BOX_IDS.indexOf(id);
            if (jump) { await page.keyboard.press(jump); roving = jump === 'Home' ? BOX_IDS[0] : BOX_IDS[BOX_IDS.length - 1]; }
            const from = BOX_IDS.indexOf(roving);
            for (let i = 0; i < Math.abs(to - from); i++) await page.keyboard.press(to > from ? (i % 2 ? 'ArrowDown' : 'ArrowRight') : (i % 2 ? 'ArrowUp' : 'ArrowLeft'));
            expect(await focusedId()).toBe('nfi-box-' + lower(id));
            roving = id;
            const label = NT.describe(shift, id).act.label;
            await page.keyboard.press('Enter');
            await expect(page.locator(boxSel(id))).toHaveAttribute('aria-pressed', 'true');
            expect(await focusedId(), 'the repaint keeps the focus on the box').toBe('nfi-box-' + lower(id));
            expect(await page.locator('.nfi-box').evaluateAll((bs) => bs.filter((b) => b.tabIndex === 0).map((b) => b.getAttribute('data-nfi-box'))),
                'one tab stop on the plan').toEqual([id]);
            expect(await tabTo('nfi-act'), 'the act button is the next stop after the plan').toBe(1);
            await expect(page.locator('#nfi-act')).toHaveText(label);
            await page.keyboard.press('Enter');
            const r = plain(NT.act(shift, id));
            stops += 1;
            await expect(page.locator('#nfi-result')).toHaveText(r.text);
            expect(await focusedId()).toBe('nfi-act');
            return r;
        };
        for (let call = 1; call <= 6; call++) {
            const where = 'call ' + call;
            await expect(page.locator('#nfi-job-text')).toHaveText(NT.view(shift).jobText);
            await tabTo('nfi-box-' + lower(roving), call === 1 ? 'Tab' : 'Shift+Tab');
            const t = NT.truth(shift);
            const target = findStop(shift);
            let onCall = 0;
            if (call === 1 || call === 4) {
                const miss = BOX_IDS.find((id) => id !== target && id !== BOX_IDS[t.fNode] && (t.at == null || id !== BOX_IDS[t.at]));
                const r0 = await visit(miss, call === 4 ? 'End' : null);
                expect(r0.solved, where).toBe(false);
                onCall += 1;
                await expectDepotShows(page, shift, where + ', after a miss');
                await tabTo('nfi-box-' + lower(roving), 'Shift+Tab');
            }
            if (call === 3) {
                // The boss, by keyboard: Tab on from the plan to his button
                // (the act button and Next call lie between), Enter, and back.
                expect(await tabTo('nfi-boss'), 'the boss is three stops on from the plan').toBe(3);
                await page.keyboard.press('Enter');
                const b = plain(NT.boss(shift));
                bossPast(shift)[call - 1] = NT.view(shift).moves.boss;
                expect([b.code, b.counted], where).toEqual(['boss', true]);
                await expect(page.locator('#nfi-result')).toHaveText(b.text);
                expect(await focusedId(), 'the press keeps the focus on the boss\'s button').toBe('nfi-boss');
                await expectDepotShows(page, shift, where + ', after a call to the boss');
                await tabTo('nfi-box-' + lower(roving), 'Shift+Tab');
            }
            const r = await visit(target, call === 2 ? 'Home' : (call === 3 ? 'End' : null));
            expect(r.code, where).toBe('found');
            onCall += 1;
            // the call's row: the engine's score line for it, which comes once the find is on the screen
            const score = plain(NT.settle(shift)).score;
            expect(score.startsWith(onCall === 1 ? 'One stop' : onCall + ' stops'), where + ': ' + score).toBe(true);
            rows.push('Call ' + call + ': ' + score);
            await expectDepotShows(page, shift, where + ', closed');
            await expectSketch(page, shift, where);
            await expect(page.locator('#nfi-score-list li')).toHaveText(rows);
            await expect(page.locator('#nfi-more > span').first()).toHaveText(score);
            if (call < 6) {
                expect(await tabTo('nfi-next'), 'Next call is the stop after the act button').toBe(1);
                // Next call paints its busy state first, then deals.
                await page.keyboard.press('Enter');
                const n = plain(NT.nextCall(shift));
                expect(n.code, where).toBe('next');
                await expect(page.locator('#nfi-result')).toHaveText(openingSaid(plain(NT.view(shift))));
                expect(await page.locator('#nfi-next').getAttribute('aria-busy')).toBeNull();
                expect(await focusedId()).toBe('nfi-next');
            }
        }
        // The shift is done: the engine's line, the six rows, and Next call off.
        const done = plain(NT.nextCall(shift));
        expect(done.code).toBe('shift-done');
        expect(stops).toBe(8);
        expect(done.text.startsWith('Shift done: 6 calls in 8 stops and a call to the boss, 9 in all: ')).toBe(true);
        await expect(page.locator('#nfi-shift')).toHaveText(done.text);
        await expect(page.locator('#nfi-moves')).toHaveText('Stops on this call: 1. This shift: 8 stops, 1 call to the boss, 9 in all.');
        await expect(page.locator('#nfi-next')).toHaveAttribute('aria-disabled', 'true');
        await expectSketch(page, shift, 'the last call, the shift done');
        // No replay on this level: after six sketches it would be a test of
        // memory. Same shift again and its line are hidden, not merely off,
        // so Tab never lands on the button; New shift stands alone.
        const seed = NT.view(shift).seed;
        expect(seed).toBe(NT.OPENING[DEPOT]);
        await expect(page.locator('#nfi-again')).toBeHidden();
        await expect(page.locator('#nfi-again-text')).toBeHidden();
        await expect(page.locator('#nfi-new')).toBeVisible();
        expect(await page.evaluate(() => ['nfi-again', 'nfi-again-text'].map((id) => document.getElementById(id).hidden))).toEqual([true, true]);
        const tabbed = [];
        for (let i = 0; i < 60; i++) {
            await page.keyboard.press('Tab');
            const at = await page.evaluate(() => {
                const el = document.activeElement;
                return { id: el && el.id, inGame: !!(el && el.closest('#nfi-game')) };
            });
            if (!at.inGame && tabbed.includes('nfi-new')) break;
            tabbed.push(at.id);
        }
        expect(tabbed, 'Tab reaches New shift').toContain('nfi-new');
        expect(tabbed, 'Tab never reaches Same shift again').not.toContain('nfi-again');
        // ... and on Level 1 the button and its line come back.
        await page.locator('#nfi-level-1').click();
        await expect(page.locator('#nfi-level-1')).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator('#nfi-again')).toBeVisible();
        await expect(page.locator('#nfi-again')).toHaveAttribute('aria-disabled', 'true');
        expect(await page.evaluate(() => ['nfi-again', 'nfi-again-text'].map((id) => document.getElementById(id).hidden))).toEqual([false, false]);
        await page.locator('#nfi-level-' + DEPOT).click();
        await expect(page.locator('#nfi-again')).toBeHidden();
        await expect(page.locator('#nfi-job-text')).toHaveText(NT.view(NT.newShift(DEPOT, seed)).jobText);
        // New shift paints a busy state first and deals after it: the click
        // returns with the button marked busy and the old call still on the page.
        const busyOn = (id) => page.evaluate((bid) => {
            const b = document.getElementById(bid);
            b.click();
            return [b.getAttribute('aria-busy'), document.getElementById('nfi-moves').textContent];
        }, id);
        await stopBox(page, NT.newShift(DEPOT, seed), '105');
        // New shift: another six depots, dealt from a seed the page picks,
        // fixed here so the press can be replayed (seed 30 deals in about a
        // millisecond in Node).
        await page.evaluate((x) => { Math.random = () => x; }, (30 + 0.5) / 4294967296);
        expect(await busyOn('nfi-new')).toEqual(['true', 'Stops on this call: 1. This shift: 1.']);
        await expect(page.locator('#nfi-moves')).toHaveText('Stops on this call: 0. This shift: 0.');
        expect(await page.locator('#nfi-new').getAttribute('aria-busy')).toBeNull();
        await expect(page.locator('#nfi-job-text')).toHaveText(/^Call 1 of 6, Depot A\. \d+ controllers? (is|are) offline\.$/);
        await expect(page.locator('#nfi-again')).toBeHidden();
        await expect(page.locator('#nfi-again-text')).toBeHidden();
        await expect(page.locator('.nfi-box')).toHaveCount(23);
        expect(errors).toEqual([]);
    });

    test('40 Level 4: phone widths, both themes', async ({ page }) => {
        test.setTimeout(240_000);
        for (const [theme, width, height] of [['dark', 320, 740], ['light', 320, 740], ['dark', 360, 780], ['dark', 390, 844], ['light', 390, 844]]) {
            const at = theme + ' ' + width;
            const { errors, shift } = await openDepot(page, { theme, width, height });
            expect(await page.locator('html').getAttribute('data-theme')).toBe(theme);
            await expectLevelButtonsFit(page, at);
            const problems = [];
            const check = async (label) => {
                const r = await sideways(page);
                if (r.doc > r.vw || r.body > r.vw || r.over.length || r.checked < 100) {
                    problems.push(`${at}, ${label}: doc ${r.doc} body ${r.body} vw ${r.vw}, checked ${r.checked}, ${r.over.join('; ')}`);
                }
                const geo = await depotGeo(page);
                const words = expectPlanReads(geo, at + ', ' + label);
                expect(geo.svg[2] - geo.svg[0], at + ', ' + label + ': the plan takes the width').toBeGreaterThanOrEqual(width - 26);
                expect(geo.svg[0] >= 0 && geo.svg[2] <= width, at + ', ' + label + ': the plan is inside the window').toBe(true);
                expect(Math.min(...words.map((t) => t.px)), at + ', ' + label + ': the smallest word on the plan, px').toBeGreaterThanOrEqual(8);
                for (const b of geo.buttons) {
                    expect(b.scr[3] - b.scr[1], at + ', ' + label + ': ' + b.id + ' is a touch target tall').toBeGreaterThanOrEqual(44);
                    expect(b.scr[2] - b.scr[0], at + ', ' + label + ': ' + b.id + ' is wide enough to hit').toBeGreaterThanOrEqual(30);
                }
                return geo;
            };
            await check('the opening call');
            // The plan's words are on the page at this width, every one.
            expect((await depotGeo(page)).texts.filter((t) => !t.of).map((t) => t.text).sort()).toEqual(PLAN_WORDS.slice().sort());
            await stopBox(page, shift, '105');
            await check('after a miss');
            await expectDepotShows(page, shift, at + ', after a miss');
            // a stop whose line draws a hop, and a call to the boss: the marks, their key and the boss's row at this width
            await stopBox(page, shift, '110');
            await callBoss(page, shift);
            await check('the marks, their key and the boss');
            await expectDepotShows(page, shift, at + ', after a call to the boss');
            const bossBox = await page.locator('#nfi-boss').boundingBox();
            expect(bossBox.x >= 0 && bossBox.x + bossBox.width <= width, at + ': the boss\'s button is inside the window').toBe(true);
            await stopBox(page, shift, findStop(shift));
            await expect(page.locator('#nfi-more > span').first()).toHaveText(plain(NT.settle(shift)).score);
            await check('closed, the sketch drawn');
            await expectSketch(page, shift, at);
            await page.locator('#nfi-sketch-words > summary').click();
            await expect(page.locator('#nfi-sketch-list > li').first()).toBeVisible();
            await check('the sketch in words open');
            for (const s of await page.locator('#nfi-rule-groups > details > summary').all()) await s.click();
            await expect(page.locator('#nfi-rule-groups p.nfi-rule').last()).toBeVisible();
            // the plan in words is one of those folds, and open now too
            await expect(page.locator('#nfi-plan-words')).toHaveAttribute('open', '');
            await expect(page.locator('#nfi-plan-words p.nfi-rule').last()).toBeVisible();
            await check('every rules group open, the plan in words too');
            await nextDepot(page, shift);
            await check('the next call');
            // The calls that end in a splice that came apart, at this width:
            // each room test 37 draws one in at 1440 wide, measured the same way.
            const cameApart = [];
            await stopBox(page, shift, findStop(shift));
            await nextDepot(page, shift);
            for (let call = 3; call <= 6; call++) {
                await stopBox(page, shift, findStop(shift));
                const apart = plain(NT.view(shift)).reveal.break.at;
                if (call === 4) await check('a splice that came apart');
                if (apart) {
                    cameApart.push(apart);
                    await expectSketch(page, shift, at + ', call ' + call);
                }
                if (call < 6) await nextDepot(page, shift);
            }
            // Another shift, whose third depot has replaced rooms on the
            // narrow west and east sides: the longer addresses fit there too.
            let other = await depotCall(page, shift, 133, 3);
            expect(plain(NT.view(other)).devices.filter((d) => d.ip).map((d) => d.id + ' ' + d.address))
                .toEqual(['104 IP 10.0.4.4', '108 IP 10.0.4.8', '114 IP 10.0.4.14']);
            await check('replaced rooms on the west and east sides');
            await stopBox(page, other, findStop(other));
            await check('their sketch');
            cameApart.push(plain(NT.view(other)).reveal.break.at);
            await expectSketch(page, other, at + ', another shift');
            // and, once at each width (the sketch is placed the same in
            // either theme), the third calls of the other shifts test 37
            // picks for a splice come apart beside a heater or beside UH-2's name
            const more = theme === 'dark' ? [75, 6, 1] : [];
            for (const seed of more) {
                other = await depotCall(page, other, seed, 3);
                await stopBox(page, other, findStop(other));
                cameApart.push(plain(NT.view(other)).reveal.break.at);
                await expectSketch(page, other, at + ', seed ' + seed + ', call 3');
            }
            expect(cameApart, at + ': the rooms whose splice came apart')
                .toEqual(['110', '101', '105', '108'].concat(more.length ? ['113', '104', '109'] : []));
            expect(problems).toEqual([]);
            expect(errors).toEqual([]);
        }
    });

    test('41 Level 4: contrast, both themes', async ({ page }) => {
        test.setTimeout(180_000);
        for (const theme of ['dark', 'light']) {
            const { errors, shift } = await openDepot(page, { theme, width: 1440 });
            const failures = [];
            const seen = new Set();
            const kinds = new Set();
            let rows = 0;
            let words = 0;
            let washed = 0;
            const take = async (state) => {
                const s = await contrastSweep(page);
                expect(s.theme, state).toBe(theme);
                expect(s.sanity).toBeCloseTo(21, 5);
                expect(s.rows.length, state + ': text measured').toBeGreaterThan(40);
                expect(s.draw, state + ': the building\'s drawings are not on show').toEqual([]);
                for (const row of s.rows) {
                    rows += 1;
                    seen.add(row.cls);
                    if (!(row.ratio >= 4.5)) failures.push(`${theme} ${state}: ${row.what} ${row.ratio}:1 (${row.ink} on ${row.backdrop}, ${row.px}px)`);
                }
                const d = await depotInk(page);
                expect(d.sanity).toBe(21);
                expect(d.words.length, state + ': plan words measured').toBeGreaterThanOrEqual(46 + PLAN_WORDS.length);
                for (const row of d.words) {
                    words += 1;
                    seen.add(row.cls);
                    if (row.washed) washed += 1;
                    if (!(row.ratio >= 4.5)) failures.push(`${theme} ${state}: plan word ${row.what} ${row.ratio}:1`);
                }
                for (const row of d.marks) {
                    kinds.add(row.kind);
                    if (!(row.ratio >= 3)) failures.push(`${theme} ${state}: ${row.what} ${row.ratio}:1, a mark under 3:1`);
                }
            };
            for (const s of await page.locator('#nfi-rule-groups > details > summary').all()) await s.click();
            await expect(page.locator('#nfi-plan-words')).toHaveAttribute('open', '');
            await take('the opening call, the rules and the plan in words open');
            // a miss, a stop whose line draws a hop, a call to the boss (the
            // bubble on the box he names), and an offline box picked
            await stopBox(page, shift, '105');
            await stopBox(page, shift, '110');
            await callBoss(page, shift);
            await page.locator(boxSel('106')).click();
            await take('after two misses and a call to the boss, a box picked');
            // through to the fifth call: a well-hidden splice, and the break in a cable
            for (let call = 1; call <= 5; call++) {
                if (call === 2) {
                    // the boss knows this depot: his drawing on the plan
                    await stopBox(page, shift, '107');
                    expect((await callBoss(page, shift)).kind).toBe('wire');
                    await take('the boss\'s drawing on the plan');
                }
                if (call === 3) {
                    // a stop of each kind: live, nothing to see, dead
                    expect([(await stopBox(page, shift, '101')).code, (await stopBox(page, shift, '111')).code, (await stopBox(page, shift, '102')).code])
                        .toEqual(['live', 'nothing', 'dead']);
                    await take('a stop of each kind');
                }
                await stopBox(page, shift, findStop(shift));
                if (call === 1) {
                    await page.locator('#nfi-sketch-words > summary').click();
                    await take('closed, the sketch drawn and in words');
                }
                if (call === 4) await take('a splice that came apart');
                if (call < 5) await nextDepot(page, shift);
            }
            await take('a well-hidden splice');
            await nextDepot(page, shift);
            await stopBox(page, shift, findStop(shift));
            await expect(page.locator('#nfi-shift')).toHaveText(plain(NT.nextCall(shift)).text);
            // the waiting line shows only until a score comes: shown here by the test, to be measured
            await page.evaluate(() => { document.getElementById('nfi-wait').hidden = false; });
            await take('the shift done');
            // the closed takes above leave the fourth tone unmeasured: the second call of seed 5's shift draws in it
            const four = await depotCall(page, shift, 5, 2);
            await stopBox(page, four, findStop(four));
            await take('a sketch in four tones');
            expect(failures).toEqual([]);
            expect(rows).toBeGreaterThan(300);
            expect(words).toBeGreaterThan(350);
            expect(washed, 'washed words were measured').toBeGreaterThan(20);
            for (const cls of ['nfi-level-btn', 'nfi-level-text', 'nfi-eyebrow', 'nfi-job-text', 'nfi-says-who', 'nfi-says-text',
                'nfi-call-card', 'nfi-boss', 'nfi-boss-price', 'nfi-new', 'nfi-more span', 'nfi-wait', 'nfi-log-boss', 'nfi-marks-key span', 'nfi-plan-marks li',
                'nfi-rule-hd', 'nfi-rule-text', 'nfi-depot-hd', 'nfi-readout b', 'nfi-st-offline', 'nfi-act', 'nfi-next', 'nfi-result', 'nfi-moves',
                'nfi-log-list li', 'nfi-log-found', 'nfi-sketch-key span', 'nfi-sketch-lead', 'nfi-sketch-list li', 'nfi-lg-tri span', 'nfi-lg-states span',
                'nfi-offl li', 'nfi-offl span', 'nfi-onl', 'nfi-score-list li', 'nfi-shift', 'nfi-shift-btn', 'ref-note', 'nfi-mid',
                'nfi-t-id', 'nfi-t-eq', 'nfi-t-tag', 'nfi-t-side', 'nfi-t-hall', 'nfi-t-seq']) {
                expect([...seen], `${theme}: the sweep should have measured .${cls}`).toContain(cls);
            }
            for (const kind of ['the wire in tone a', 'the wire in tone b', 'the wire in tone c', 'the wire in tone d', 'the broken cable', 'a mark', 'a well-hidden splice', 'the splice that came apart', 'the cross',
                'the picked outline', 'the mezzanine outline', 'the triangle',
                'a stop read live', 'the sign of a stop read live', 'a stop read dead', 'the sign of a stop read dead', 'a stop with nothing to see',
                'a hop read from a stop', 'the arrowhead of a hop read from a stop', 'the dot at the end of a hop read from a stop',
                'a hop drawn by the boss', 'the arrowhead of a hop drawn by the boss', 'the dot at the end of a hop drawn by the boss',
                'the bubble', 'the dots of the bubble', 'the frame of a box a line fits']) {
                expect([...kinds], `${theme}: the sweep should have measured ${kind}`).toContain(kind);
            }
            expect(errors).toEqual([]);
        }
    });

    test('42 Level 4: a second press on New shift made while the call opens is dropped', async ({ browser, baseURL }) => {
        test.setTimeout(180_000);
        // A phone, its CPU slowed six times through CDP. A press on New
        // shift shows itself taken, and deals one frame and one task later.
        // A second real tap, sent once the first press has been taken and
        // while the frame its deal waits on is held back by the test, lands
        // in that gap, while the call is opening, however fast or slow the
        // machine. The page must drop it, not deal a second shift after the
        // first. (The deal itself is quick now: the figure a call is set
        // against is worked out afterwards, in an idle moment, so no tap
        // waits behind it here. The seeds are the ones whose figure took
        // longest to work out.) The guard's other branch, a press made
        // while the call opened that reaches the page only after the guard
        // is down, is reached below with a synthetic click, not a tap.
        const SLOW = [18975, 11417, 3729, 12045, 2469, 17580];
        const context = await browser.newContext({ baseURL, isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 }, colorScheme: 'dark' });
        const page = await context.newPage();
        const errors = [];
        page.on('console', (msg) => { if (msg.type() === 'error') errors.push('console: ' + msg.text()); });
        page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
        // Spec-side only: note when each of New shift's deals starts and
        // returns, and when each press on New shift was made; and a hold on
        // frames: while it is on, a frame callback asked for waits, and the
        // release hands each one to the browser as asked.
        await page.addInitScript(() => {
            let wrapped;
            window.__nfiDeals = [];
            window.__nfiPresses = [];
            const raf = window.requestAnimationFrame.bind(window);
            const caf = window.cancelAnimationFrame.bind(window);
            let held = null;
            let fake = 0;
            const real = new Map();
            window.requestAnimationFrame = (cb) => {
                if (!held) return raf(cb);
                fake -= 1;
                held.set(fake, cb);
                return fake;
            };
            window.cancelAnimationFrame = (id) => {
                if (held && held.has(id)) held.delete(id);
                else caf(real.has(id) ? real.get(id) : id);
            };
            window.__nfiHold = () => { held = new Map(); };
            window.__nfiHeld = () => (held ? held.size : 0);
            window.__nfiRelease = () => {
                const list = held;
                held = null;
                list.forEach((cb, id) => real.set(id, raf(cb)));
            };
            Object.defineProperty(window, 'NetworkTrace', {
                configurable: true,
                get() { return wrapped; },
                set(v) {
                    wrapped = Object.assign({}, v, {
                        nextShift() {
                            const t0 = performance.now();
                            const out = v.nextShift.apply(v, arguments);
                            window.__nfiDeals.push([t0, performance.now()]);
                            return out;
                        },
                    });
                },
            });
            document.addEventListener('click', (e) => {
                if (e.target && e.target.id === 'nfi-new') window.__nfiPresses.push(e.timeStamp);
            }, true);
        });
        await page.goto(URL_PATH);
        await expect(page.locator('.nfi-dev')).toHaveCount(48);
        await page.locator('#nfi-level-' + DEPOT).tap();
        await expect(page.locator('#nfi-view-depot')).toBeVisible();
        // The lists above New shift change height from call to call, so a
        // deal can move the button out from under a press already on its
        // way. The test (not the page) pins the button's row to the foot of
        // the screen, moved to the body so nothing in the card holds it, so
        // every tap lands on it whatever the deal does. Its own listener
        // goes with it.
        await page.addStyleTag({ content: '.nfi-shift-btns { position: fixed !important; left: 0; right: 0; bottom: 0; z-index: 50; margin: 0 !important; }' });
        await page.evaluate(() => document.body.appendChild(document.querySelector('.nfi-shift-btns')));
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        expect(await page.evaluate(() => {
            const b = document.getElementById('nfi-new').getBoundingClientRect();
            return document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2).id;
        }), 'the pinned button is what a tap there hits').toBe('nfi-new');
        const cdp = await context.newCDPSession(page);
        const box = await page.locator('#nfi-new').boundingBox();
        const pt = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        // A tap, its touch down and up sent together: a finger that comes
        // down and up while the page is frozen does both then, so both
        // carry that moment's time even though the page sees them later.
        const tap = () => Promise.all([
            cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pt] }),
            cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }),
        ]);
        const seedNext = (seed) => page.evaluate((x) => { Math.random = () => x; }, (seed + 0.5) / 4294967296);
        // settled: no busy button, two frames painted, and a task after them
        const settled = async () => {
            await expect(page.locator('#nfi-new')).not.toHaveAttribute('aria-busy', 'true', { timeout: 20_000 });
            await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 0)))));
        };
        const counts = () => page.evaluate(() => ({ deals: window.__nfiDeals.slice(), presses: window.__nfiPresses.slice() }));
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
        const dealt = [];
        let during = 0;
        for (let i = 0; i < 5; i++) {
            const at = 'try ' + (i + 1);
            await seedNext(SLOW[i]);
            const before = await counts();
            // Frames held, the first tap: its press is taken (the button
            // busy) and its deal waits on a held frame. Then the second tap,
            // and once its press has reached the page, the release.
            await page.evaluate(() => window.__nfiHold());
            await tap();
            await expect.poll(() => page.evaluate((n) => [window.__nfiPresses.length - n, window.__nfiDeals.length,
                document.getElementById('nfi-new').getAttribute('aria-busy'), window.__nfiHeld() > 0], before.presses.length), at + ': the first press taken, its deal held')
                .toEqual([1, before.deals.length, 'true', true]);
            await tap();
            await expect.poll(() => page.evaluate(() => window.__nfiPresses.length), at + ': the second press reached the page').toBe(before.presses.length + 2);
            expect((await counts()).deals.length, at + ': no deal while the frames are held').toBe(before.deals.length);
            await page.evaluate(() => window.__nfiRelease());
            await settled();
            const after = await counts();
            const deals = after.deals.slice(before.deals.length);
            const presses = after.presses.slice(before.presses.length);
            dealt.push(deals.length);
            expect(deals.length, 'try ' + (i + 1) + ': shifts dealt by two presses, the second while the first one\'s deal waits').toBe(1);
            expect(presses, 'try ' + (i + 1) + ': both presses reached the page').toHaveLength(2);
            // not vacuous: the second press reached the page before the first one's deal was made
            if (deals.length && presses[1] >= presses[0] && presses[1] < deals[0][0]) during += 1;
        }
        expect(dealt, 'two presses, the second while the first one\'s deal waits, deal one shift, five times').toEqual([1, 1, 1, 1, 1]);
        expect(during, 'each second press was made while the call was opening').toBe(5);
        const moved = Math.abs((await page.locator('#nfi-new').boundingBox()).y - box.y);
        expect(moved, 'the button stayed under the point tapped').toBeLessThan(1);
        await expect(page.locator('#nfi-job-text')).toHaveText(/^Call 1 of 6, Depot A\. /);
        // A click made while the call was opening that reaches the page only
        // after the busy guard is down (one queued behind the engine and
        // handed over late) is dropped by its own time: dropped()'s
        // `e.timeStamp < quiet`, not `busy`. The click is made in the same
        // task as a press, before the deal starts, and handed to the button
        // once the new call is painted and the guard is down. A synthetic
        // click carries the time it was made.
        await seedNext(SLOW[4]);
        const b0 = await counts();
        await page.evaluate(() => {
            document.getElementById('nfi-new').click();
            window.__nfiLate = new MouseEvent('click', { bubbles: true, cancelable: true, view: window });
        });
        await settled();
        const b1 = await counts();
        expect(b1.deals.length - b0.deals.length, 'the press deals').toBe(1);
        const lateAt = await page.evaluate(() => window.__nfiLate.timeStamp);
        expect(lateAt, 'sanity: the late click was made before the deal started').toBeLessThan(b1.deals[b1.deals.length - 1][0]);
        await page.evaluate(() => document.getElementById('nfi-new').dispatchEvent(window.__nfiLate));
        await settled();
        const b2 = await counts();
        expect(b2.presses.slice(b1.presses.length), 'sanity: the late click reached the page, with its own time').toEqual([lateAt]);
        expect(b2.deals.length - b1.deals.length, 'a click made before the deal returned, handed over after the guard is down, deals nothing').toBe(0);
        // the same click made now, after the deal returned, is a press like any other
        await page.evaluate(() => document.getElementById('nfi-new').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window })));
        await settled();
        expect((await counts()).deals.length - b2.deals.length, 'sanity: a click handed over the same way, made now, deals').toBe(1);
        // A press after the new call is painted is a press like any other.
        await seedNext(SLOW[5]);
        const before = await counts();
        await tap();
        await settled();
        const after = await counts();
        expect(after.deals.length - before.deals.length, 'a normal press after the call is painted deals').toBe(1);
        await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
        await expect(page.locator('#nfi-moves')).toHaveText('Stops on this call: 0. This shift: 0.');
        expect(errors).toEqual([]);
        await context.close();
    });

    test('43 Level 4: the plan in words', async ({ page }) => {
        const { errors } = await openDepot(page, { width: 1440 });
        const fold = page.locator('#nfi-plan-words');
        // Made as a rule fold, the panel's last, and closed as the level opens.
        expect(await fold.evaluate((d) => [d.tagName, d.className, d.open, d.parentElement.id, d === d.parentElement.lastElementChild,
            d.querySelector(':scope > summary').textContent,
            Array.from(d.querySelectorAll(':scope > .prose-fold-body > :not(p.nfi-rule)')).map((el) => el.id + (el === el.parentElement.lastElementChild ? ', last' : '')).join(' ')]))
            .toEqual(['DETAILS', 'prose-fold', false, 'nfi-rule-groups', true, PLAN_FOLD, 'nfi-plan-marks-box, last']);
        await expect(fold.locator('p.nfi-rule').first()).toBeHidden();
        const paras = await fold.locator(':scope > .prose-fold-body > p.nfi-rule').allTextContents();
        expect(paras).toHaveLength(4);
        // Every box's short name is in it.
        const all = paras.join(' ');
        const missing = PLAN.boxes.filter((b) => !new RegExp('(^|[^\\w-])' + b.short.replace(/-/g, '\\-') + '(?![\\w-])').test(all)).map((b) => b.short);
        expect(PLAN.boxes).toHaveLength(23);
        expect(missing, 'short names not in the plan in words').toEqual([]);
        // Each side's list, worked out here from the plan's own coordinates
        // (x east, y south): clockwise round the building from the lobby,
        // the gap in the south row. So the west side runs north, the north
        // side east, the east side south and the south side west.
        const rooms = (side) => PLAN.boxes.filter((b) => b.kind === 'room' && b.side === side);
        const xs = rooms('S').map((b) => b.x).sort((a, b) => a - b);
        let gap = 0;
        for (let i = 1; i < xs.length; i++) if (xs[i] - xs[i - 1] > xs[gap + 1] - xs[gap]) gap = i - 1;
        const lobby = (xs[gap] + xs[gap + 1]) / 2;
        const all4 = PLAN.boxes.filter((b) => b.kind === 'room').map((b) => b.x);
        expect(lobby, 'the lobby is in the middle of the south side').toBe((Math.min(...all4) + Math.max(...all4)) / 2);
        const names = (list) => list.map((b) => b.short).join(', ');
        const southWest = rooms('S').filter((b) => b.x < lobby).sort((a, b) => b.x - a.x);
        const west = rooms('W').sort((a, b) => b.y - a.y);
        const north = rooms('N').sort((a, b) => a.x - b.x);
        const east = rooms('E').sort((a, b) => a.y - b.y);
        const southEast = rooms('S').filter((b) => b.x > lobby).sort((a, b) => b.x - a.x);
        // and the rooms are numbered that way round
        const clockwise = southWest.concat(west, north, east, southEast);
        expect(clockwise.map((b) => b.id), 'the ring runs clockwise from the lobby').toEqual(PLAN.ring);
        expect(clockwise.map((b) => Number(b.short)), 'numbered clockwise').toEqual(clockwise.map((b, i) => Number(clockwise[0].short) + i));
        expect(paras[0]).toBe('The lobby is in the middle of the south side. The rooms ring the building, and the room numbers run clockwise from the lobby.');
        expect(paras[1]).toBe('South side, from the lobby heading west: ' + names(southWest) + '. West side, heading north: ' + names(west) +
            '. North side, heading east: ' + names(north) + '. East side, heading south: ' + names(east) +
            '. South side again, heading west back to the lobby: ' + names(southEast) + '.');
        // The heaters: the two rooms of each one's hall side drawn nearest
        // it, worked out from the drawing as it stands on the screen.
        const geo = await depotGeo(page);
        const mid = (id) => midOf(geo.rooms[id]);
        const near = PLAN.boxes.filter((b) => b.kind === 'heater').map((h) => {
            const side = PLAN.heaterHall[h.id];
            const k = side === 'N' || side === 'S' ? 0 : 1;
            const two = rooms(side).sort((a, b) => Math.abs(mid(a.id)[k] - mid(h.id)[k]) - Math.abs(mid(b.id)[k] - mid(h.id)[k])).slice(0, 2)
                .sort((a, b) => PLAN.ring.indexOf(a.id) - PLAN.ring.indexOf(b.id));
            // each of the two has some of its wall beside the heater
            for (const r of two) expect(Math.min(geo.rooms[r.id][k + 2], geo.rooms[h.id][k + 2]) - Math.max(geo.rooms[r.id][k], geo.rooms[h.id][k]),
                h.id + ' hangs beside ' + r.id).toBeGreaterThan(0);
            return { h, side, two };
        });
        expect(paras[2]).toBe('A hall runs inside the rooms on each side. ' + near.map((n, i) => (i ? n.h.short + ' in the ' : 'Hall heater ' + n.h.short +
            ' hangs in the ') + SIDE_WORD[n.side] + ' hall outside ' + n.two.map((r) => r.short).join(' and ')).join(', ') + '.');
        // The bank in its drawn order, west end first, and the panel south of it.
        const bank = PLAN.mezzanine.slice().sort((a, b) => mid(a)[0] - mid(b)[0]);
        expect(geo.panel[1], 'the panel is south of the mezzanine').toBeGreaterThan(geo.mezz[3]);
        expect(PLAN.panel.y).toBeGreaterThan(Math.max(...PLAN.boxes.filter((b) => b.kind === 'bank').map((b) => b.y)));
        expect(paras[3]).toBe('The vehicle bay is in the middle. The air handlers stand on the mezzanine across the bay, from its west end: ' +
            bank.join(', ') + '. The panel is in the bay, south of the mezzanine.');
        // It opens from the keyboard.
        await fold.locator('summary').focus();
        await page.keyboard.press('Enter');
        await expect(fold.locator('p.nfi-rule').last()).toBeVisible();
        // Levels 1 to 3 have no such fold.
        for (const level of [1, 2, 3]) {
            await page.locator('#nfi-level-' + level).click();
            await expect(page.locator('#nfi-level-' + level)).toHaveAttribute('aria-pressed', 'true');
            await expect(page.locator('#nfi-plan-words'), 'Level ' + level).toHaveCount(0);
        }
        expect(errors).toEqual([]);
    });

    test('44 Level 4: a well-hidden splice and one that shows look alike while a call is open', async ({ page }) => {
        // Spec-only: find, with the engine's hidden deal, a call that opens
        // with a replaced room of each kind (the page never calls truth).
        const opening = NT.newShift(DEPOT, NT.OPENING[DEPOT]);
        let seed = 0;
        let pair = null;
        const CALL = 3;         // the first rung with replaced rooms
        for (let s = 1; s < 400 && !pair; s++) {
            const sh = NT.nextShift(DEPOT, s, opening);
            for (let c = 1; c < CALL; c++) { NT.act(sh, findStop(sh)); NT.nextCall(sh); }
            const t = plain(NT.truth(sh));
            const ip = Object.keys(t.ip).map((n) => ({ id: BOX_IDS[Number(n)], hidden: t.ip[n].hidden }));
            const hid = ip.find((x) => x.hidden);
            const shows = ip.find((x) => !x.hidden);
            if (hid && shows) { seed = s; pair = [hid.id, shows.id]; }
        }
        expect(pair, 'a call with one of each').not.toBeNull();
        const { errors } = await openDepot(page, { width: 1440 });
        const shift = await depotCall(page, opening, seed, CALL);
        const v = plain(NT.view(shift));
        expect([v.call, v.phase]).toEqual([CALL, 'work']);
        const t = plain(NT.truth(shift));
        expect(pair.map((id) => t.ip[BOX_IDS.indexOf(id)].hidden), 'sanity: one well hidden, one that shows').toEqual([true, false]);
        const look = (id) => page.evaluate((box) => {
            const b = document.getElementById('nfi-box-' + box.toLowerCase());
            const styles = (el, pseudo) => {
                const cs = getComputedStyle(el, pseudo);
                const out = {};
                for (let i = 0; i < cs.length; i++) out[cs[i]] = cs.getPropertyValue(cs[i]);
                return out;
            };
            const attrs = (el) => Array.from(el.attributes).map((a) => a.name).sort();
            const marks = Array.from(document.querySelectorAll('#nfi-depot-g [data-nfi-of="' + box + '"]')).map((el) => ({
                tag: el.tagName, cls: el.getAttribute('class'), attrs: attrs(el), kids: el.children.length, style: styles(el, null),
            }));
            return {
                button: { tag: b.tagName, cls: b.className, attrs: attrs(b), html: b.innerHTML, kids: b.children.length,
                    styleProps: Array.from(b.style).sort(), style: styles(b, null), before: styles(b, '::before') },
                marks,
                name: b.getAttribute('aria-label'),
            };
        }, id);
        const a = await look(pair[0]);
        const b = await look(pair[1]);
        // Apart from the id, the name and address, and where each stands on the plan.
        const GEOMETRY = /^(left|top|right|bottom|width|height|inset.*|block-size|inline-size|transform-origin|perspective-origin|--nfi-i[trbl]|x|y|d|cx|cy)$/;
        const differ = (p, q) => Object.keys(Object.assign({}, p, q)).filter((k) => p[k] !== q[k] && !GEOMETRY.test(k)).sort();
        expect([a.button.tag, a.button.cls, a.button.attrs, a.button.html, a.button.kids, a.button.styleProps])
            .toEqual([b.button.tag, b.button.cls, b.button.attrs, b.button.html, b.button.kids, b.button.styleProps]);
        expect(a.button.attrs).toEqual(['aria-label', 'aria-pressed', 'class', 'data-nfi-box', 'id', 'style', 'tabindex', 'type']);
        expect(differ(a.button.style, b.button.style), 'the buttons\' computed styles').toEqual([]);
        expect(differ(a.button.before, b.button.before), 'the buttons\' hover wash').toEqual([]);
        expect(a.marks.map((m) => [m.tag, m.cls, m.attrs.join(' '), m.kids])).toEqual(b.marks.map((m) => [m.tag, m.cls, m.attrs.join(' '), m.kids]));
        expect(a.marks.length, 'sanity: each is drawn').toBeGreaterThanOrEqual(4);
        a.marks.forEach((m, i) => expect(differ(m.style, b.marks[i].style), pair[0] + ' and ' + pair[1] + ': ' + m.cls).toEqual([]));
        // Their names have the same shape: label, side, address, online.
        const dev = (id) => v.devices.find((d) => d.id === id);
        expect([a.name, b.name]).toEqual([boxName(dev(pair[0])), boxName(dev(pair[1]))]);
        expect(pair.map((id) => [dev(id).ip, dev(id).status])).toEqual([[true, 'online'], [true, 'online']]);
        expect(errors).toEqual([]);
    });

    // The strokes of the sketch, read back from the page on every call of
    // the opening shift (45 to 48; 48 reads calls of other shifts too). The
    // strokes are worked out in the plan's own units, the same at every
    // width, so 45 to 47 look at 1440 wide alone; 48 looks at both, as the
    // words the cross keeps off are laid out for each width.
    test('45 Level 4: one stroke for each of the engine\'s hops', async ({ page }) => {
        test.setTimeout(180_000);
        await eachOpeningSketch(page, (s, rv, where) => {
            expect(s.marks.map((m) => m.of), where + ': the marks, in wire order').toEqual(rv.wire);
            expect(s.wires.length, where + ': strokes').toBe(rv.wire.length);
            expect(s.others, where + ': nothing else in the wire\'s layer').toBe(0);
        }, [1440]);
    });

    test('46 Level 4: each stroke starts at its own mark and ends at the next', async ({ page }) => {
        test.setTimeout(180_000);
        await eachOpeningSketch(page, (s, rv, where) => {
            s.wires.forEach((wr, i) => {
                const a = wr.pts[0];
                const b = wr.pts[wr.pts.length - 1];
                const here = where + ': hop ' + (i + 1);
                if (i === 0) {
                    expect(a[0] > s.panel[0] && a[0] < s.panel[0] + s.panel[2] && a[1] > s.panel[1] && a[1] < s.panel[1] + s.panel[3], here + ' starts in the panel').toBe(true);
                } else {
                    expect(Math.hypot(a[0] - s.marks[i - 1].at[0], a[1] - s.marks[i - 1].at[1]), here + ' starts at mark ' + i).toBeLessThan(0.6);
                }
                expect(Math.hypot(b[0] - s.marks[i].at[0], b[1] - s.marks[i].at[1]), here + ' ends at mark ' + (i + 1)).toBeLessThan(0.6);
            });
        }, [1440]);
    });

    test('47 Level 4: no stroke passes through a mark it does not stop at', async ({ page }) => {
        test.setTimeout(180_000);
        await eachOpeningSketch(page, (s, rv, where) => {
            const through = [];
            s.wires.forEach((wr, i) => {
                s.marks.forEach((m, k) => {
                    if (k === i || k === i - 1) return;
                    if (wr.pts.some((p) => inSketchMark(p, m))) through.push('hop ' + (i + 1) + ' through mark ' + (k + 1));
                });
            });
            expect(through, where).toEqual([]);
        }, [1440]);
    });

    test('48 Level 4: the cross of a break in a cable is whole, on the broken hop, and clear', async ({ page }) => {
        test.setTimeout(240_000);
        let cables = 0;
        let inForce = 0;
        let wholeRoom = 0;
        const WORD_AIR = 3.25;
        // The cross on a closed call with a break in a cable. Hands back
        // whether some point of the broken hop left room for a cross of the
        // size drawn off the heaters' and air handlers' boxes too, so the
        // clause on the boxes was in force.
        const check = (s, rv, where) => {
            cables += 1;
            expect(s.cross.length, where + ': one cross').toBe(1);
            const c = s.cross[0];
            expect(c.of, where).toBe(rv.break.down);
            // on the line of a broken hop (to the page's rounding, and the
            // read-back's points a quarter unit apart on a curve)
            const iu = rv.wire.indexOf(rv.break.up);
            const idn = rv.wire.indexOf(rv.break.down);
            const off = Math.min(...s.wires.flatMap((wr, i) => (i > iu && i <= idn
                ? wr.pts.slice(1).map((p, k) => segDist(c.at, wr.pts[k], p)) : [Infinity])));
            expect(off, where + ': the cross\'s centre is on the broken hop').toBeLessThanOrEqual(0.05);
            // clear: the ink of a cross `half` out from p each way (its box
            // and half its stroke past the arms' ends) off every mark's ink
            // (with its outline), and off every number and every word, those
            // two grown by `air`; and off the heaters' and air handlers' boxes
            // wherever a point of the broken hop's line leaves room for a
            // cross of the size drawn off them too (where a heater hangs right
            // under a hop along the wall, no point does)
            const inkAt = (p, half) => { const h = half + c.sw * 0.3536; return [p[0] - h, p[1] - h, 2 * h, 2 * h]; };
            const covers = (ink, list, air) => [].concat(
                s.marks.filter((m) => overlaps(ink, m.ink)).map((m) => 'mark ' + m.seq),
                s.nums.filter((n) => overlaps(ink, grow([n.box[0], n.box[1] + n.box[3] * 0.19, n.box[2], n.box[3] * 0.62], air || 0))).map((n) => 'number ' + n.text),
                s.words.filter((w) => overlaps(ink, grow(w.ink, air || 0))).map((w) => '"' + w.text + '"'),
                list.filter((b) => overlaps(ink, b.box)).map((b) => 'box ' + b.of));
            const ink = grow(c.box, c.sw * 0.3536);
            expect(covers(ink, []), where + ': what the cross covers').toEqual([]);
            const own = (i) => [s.marks[i]].concat(i ? [s.marks[i - 1]] : []);
            const onBroken = (fits) => s.wires.some((wr, i) => i > iu && i <= idn &&
                wr.pts.some((p) => !own(i).some((m) => inSketchMark(p, m)) && fits(p)));
            // whole, 6 out from its centre each way (the page's X_HALF),
            // wherever a point of the broken hop leaves room for one; where
            // none does, drawn to fit but never under 4.5 (the page's floor).
            // The page measures that room against each box's words as the
            // full height of their line with half a unit round them, and each
            // number with a quarter unit round it, which reach as much as 3.2
            // past their ink, so room here is room with WORD_AIR round every
            // word and number.
            const whole = onBroken((p) => !covers(inkAt(p, 6), [], WORD_AIR).length);
            if (whole) wholeRoom += 1;
            expect(c.box[2] / 2, where + ': the cross\'s half-size' + (whole ? '' : ', where no point has room for a whole one'))
                .toBeGreaterThanOrEqual((whole ? 6 : 4.5) - 0.01);
            const room = onBroken((p) => !covers(inkAt(p, c.box[2] / 2), s.boxes).length);
            if (room) expect(covers(ink, s.boxes), where + ': the boxes the cross covers, where it need not').toEqual([]);
            if (room) inForce += 1;
            return room;
        };
        // The opening shift (a break in a cable on calls 1, 2 and 5), and
        // three calls of other shifts, each a break in a cable.
        await eachOpeningSketch(page, (s, rv, where) => { if (!rv.break.at) check(s, rv, where); }, undefined, [[5, 2], [150, 2], [3, 3]]);
        expect(cables, 'sanity: calls with a break in a cable').toBeGreaterThanOrEqual(8);
        expect(inForce, 'sanity: calls on which the clause on the boxes was in force').toBeGreaterThan(0);
        expect(wholeRoom, 'sanity: calls on which the cross had to be whole').toBeGreaterThanOrEqual(cables - 2);
        // Seed 5's first call: the clause on the boxes is in force there.
        const { errors, shift } = await openDepot(page, { width: 1440, height: 900 });
        const other = await newDepotShift(page, shift, 5);
        const r = await stopBox(page, other, findStop(other));
        expect(r.code, 'seed 5').toBe('found');
        const rv = plain(NT.view(other)).reveal;
        expect(rv.break.at, 'sanity: seed 5 opens on a break in a cable').toBeFalsy();
        expect(check(await readStrokes(page), rv, 'seed 5, call 1'), 'sanity: on seed 5 the clause on the boxes is in force').toBe(true);
        expect(errors).toEqual([]);
    });

    // The colours of the sketch (49 to 54): each stretch in one of four
    // tones on a border of the page's floor, so the later of two that cross
    // passes over the earlier; a stretch never in the tone of the one before
    // it, nor of one its line comes close to where four tones allow it; the
    // break alone red and dashed; the key saying what the colours are for;
    // and the picked box's frame under the sketch, in a colour none of its
    // stretches takes, and blue while no sketch shows.
    test('49 Level 4: each stretch lies on its own border, drawn just beneath it', async ({ page }) => {
        test.setTimeout(180_000);
        await eachOpeningSketch(page, (s, rv, where) => {
            expect(s.wires.length, where).toBe(rv.wire.length);
            // the wire's layer, in wire order: a border, then its stretch
            expect(s.layer, where + ': the wire\'s layer').toEqual(s.wires.flatMap((wr) => ['nfi-wire-edge', wr.brk ? 'nfi-wire nfi-wire-brk' : expect.stringMatching(/^nfi-wire nfi-tone-[a-d]$/)]));
            s.wires.forEach((wr, i) => {
                const here = where + ': stretch ' + (i + 1);
                expect(wr.under, here + ' has an element beneath it').not.toBeNull();
                expect([wr.under.cls, wr.under.d], here + '\'s border follows its line').toEqual(['nfi-wire-edge', wr.d]);
                expect(wr.under.stroke, here + '\'s border is the page\'s floor').toBe(s.floor);
                expect(wr.under.dashed, here + '\'s border is whole').toBe(false);
                expect([wr.sw, wr.under.sw], here + ': the stretch and its border, wide').toEqual([2.25, 3.25]);
            });
            expect(s.marksAfter, where + ': the marks, numbers and cross are drawn over the wire').toBe(true);
        }, [1440]);
    });

    test('50 Level 4: no stretch is in the tone of the stretch before it', async ({ page }) => {
        test.setTimeout(180_000);
        let pairs = 0;
        await eachOpeningSketch(page, (s, rv, where) => {
            const same = [];
            for (let i = 1; i < s.wires.length; i++) {
                if (s.wires[i].brk || s.wires[i - 1].brk) continue;
                pairs += 1;
                if (s.wires[i].stroke === s.wires[i - 1].stroke) same.push('stretches ' + i + ' and ' + (i + 1));
            }
            expect(same, where + ': stretches in the tone of the one before').toEqual([]);
        }, [1440]);
        expect(pairs, 'sanity: the pairs looked at').toBeGreaterThanOrEqual(6 * 18);
    });

    test('51 Level 4: no stretch is in the tone of a stretch it runs close to, where four tones allow', async ({ page }) => {
        test.setTimeout(240_000);
        // sanity: the cut takes a pair drawn 5.9975 apart and one exactly
        // TONE_NEAR apart, and not one 6.01 apart
        const lane = (y) => ({ brk: false, pts: Array.from({ length: 81 }, (x, k) => [100 + k / 4, y]) });
        expect([5.9975, TONE_NEAR, 6.01].map((gap) => closeStretches({ wires: [lane(160), lane(160 + gap)] }).pairs.length), 'sanity: the cut')
            .toEqual([1, 1, 0]);
        let close = 0;
        const stuck = [];
        await eachOpeningSketch(page, (s, rv, where) => {
            const { live, pairs } = closeStretches(s);
            close += pairs.length;
            const index = new Map(live.map((i, x) => [i, x]));
            const clash = pairs.filter((p) => s.wires[p.a].stroke === s.wires[p.b].stroke);
            const length = clash.reduce((sum, p) => sum + p.len, 0);
            const least = leastClash(live.length, pairs.map((p) => ({ a: index.get(p.a), b: index.get(p.b), len: p.len })),
                (a, b) => live[b] === live[a] + 1);
            if (least === 0) {
                expect(clash.map((p) => 'stretches ' + (p.a + 1) + ' and ' + (p.b + 1) + ', ' + p.near.toFixed(2) + ' apart'),
                    where + ': close stretches in one tone, where four tones keep them apart').toEqual([]);
            } else {
                // no four tones keep every close pair apart: the least length
                // of close line in one tone that four tones allow, no more
                stuck.push(where);
                expect(length, where + ': the length of close line in one tone, against the least four tones allow (' + least.toFixed(1) + ')')
                    .toBeLessThanOrEqual(least + 0.5);
            }
        }, [1440], [[27, 6]]);
        expect(close, 'sanity: the close pairs looked at').toBeGreaterThan(6 * 20);
        // no call of the opening shift is past four tones; the sixth call of
        // seed 27's shift has no colouring in four, so the clause for such
        // a sketch is looked at too
        expect(stuck, 'sanity: calls no four tones can colour').toEqual(['1440 wide, seed 27 call 6']);
    });

    test('52 Level 4: the break is the one red dashed stretch, and the key says what the colours are for', async ({ page }) => {
        test.setTimeout(180_000);
        let cables = 0;
        await eachOpeningSketch(page, (s, rv, where) => {
            const iu = rv.wire.indexOf(rv.break.up);
            const idn = rv.wire.indexOf(rv.break.down);
            const broken = rv.break.at ? [] : Array.from({ length: idn - iu }, (x, k) => iu + 1 + k);
            if (broken.length) cables += 1;
            expect(s.wires.map((wr, i) => (wr.stroke === s.red && wr.dashed ? i : -1)).filter((i) => i >= 0), where + ': the red dashed stretches').toEqual(broken);
            expect(s.wires.map((wr, i) => (wr.brk ? i : -1)).filter((i) => i >= 0), where + ': the broken stretches').toEqual(broken);
            s.wires.forEach((wr, i) => {
                if (broken.includes(i)) return;
                expect([wr.stroke === s.red, wr.dashed], where + ': stretch ' + (i + 1) + ' is neither red nor dashed').toEqual([false, false]);
            });
            // the key's line on the colours, its swatch a short stretch in
            // each of the four tones, on their borders
            const row = s.key.find((k) => k.text === KEY_TONES);
            expect(row, where + ': the key says what the colours are for').toBeTruthy();
            expect(s.key.filter((k) => k.text === KEY_TONES).length, where).toBe(1);
            expect(row.parts.map((p) => p.cls), where + ': its swatch').toEqual(['a', 'b', 'c', 'd'].map(() => 'nfi-wire-edge')
                .concat(['a', 'b', 'c', 'd'].map((t) => 'nfi-wire nfi-tone-' + t)));
            const tones = row.parts.slice(4).map((p) => p.stroke);
            expect(new Set(tones).size, where + ': four tones in the swatch').toBe(4);
            expect(row.parts.slice(0, 4).every((p) => p.stroke === s.floor), where + ': on borders of the floor').toBe(true);
            s.wires.forEach((wr, i) => {
                if (!wr.brk) expect(tones, where + ': stretch ' + (i + 1) + ' is in one of the key\'s tones').toContain(wr.stroke);
            });
        }, [1440], [[42, 3]]);
        expect(cables, 'sanity: calls with a break in a cable').toBeGreaterThanOrEqual(4);
    });

    test('53 Level 4: four tones, four colours apart from the break\'s, in both themes and in print', async ({ page }) => {
        test.setTimeout(120_000);
        for (const [theme, media] of [['dark', 'screen'], ['light', 'screen'], ['dark', 'print']]) {
            const at = theme + ' ' + media;
            const { errors, shift } = await openDepot(page, { theme, width: 1440 });
            const r = await stopBox(page, shift, findStop(shift));
            expect(r.code, at).toBe('found');
            await page.emulateMedia({ media });
            const got = await page.evaluate(() => {
                const g = document.getElementById('nfi-depot-g');
                const paint = (cls) => {
                    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                    p.setAttribute('class', cls);
                    p.setAttribute('d', 'M 0 0 L 1 1');
                    g.appendChild(p);
                    const c = getComputedStyle(p).stroke;
                    p.remove();
                    return c;
                };
                const token = (name) => {
                    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                    p.setAttribute('d', 'M 0 0 L 1 1');
                    p.style.stroke = 'var(' + name + ')';
                    g.appendChild(p);
                    const c = getComputedStyle(p).stroke;
                    p.remove();
                    return c;
                };
                return { tones: ['a', 'b', 'c', 'd'].map((t) => paint('nfi-wire nfi-tone-' + t)), brk: paint('nfi-wire nfi-wire-brk'),
                    edge: paint('nfi-wire-edge'),
                    tokens: ['--teal', '--amber-fill', '--plum', '--blue'].map(token),
                    drawn: Array.from(g.querySelectorAll('#nfi-sketch-wire > .nfi-wire:not(.nfi-wire-brk)')).map((p) => getComputedStyle(p).stroke) };
            });
            // tones a and b take turns along most of the wire, and the owner
            // picked teal and amber for that pair; c and d step in where two
            // stretches run close
            expect(got.tones, at + ': a teal, b amber, c plum, d blue').toEqual(got.tokens);
            expect(new Set(got.tones).size, at + ': four tones, four colours ' + got.tones.join(' ')).toBe(4);
            expect(got.tones, at + ': none is the break\'s').not.toContain(got.brk);
            expect(got.tones, at + ': none is the border\'s').not.toContain(got.edge);
            expect(got.drawn.length, at + ': sanity, stretches drawn').toBeGreaterThan(15);
            expect(got.drawn.filter((c) => !got.tones.includes(c)), at + ': every stretch drawn is in one of the four').toEqual([]);
            await page.emulateMedia({ media: 'screen' });
            expect(errors).toEqual([]);
        }
    });

    test('54 Level 4: the picked box\'s frame lies under the sketch, in an ink no stretch takes', async ({ page }) => {
        test.setTimeout(120_000);
        const frame = () => page.evaluate(() => {
            const g = document.getElementById('nfi-depot-g');
            const wire = document.getElementById('nfi-sketch-wire');
            const sel = Array.from(g.querySelectorAll('rect.nfi-sel'));
            const probe = (cls, prop, value) => {
                const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                p.setAttribute('class', cls);
                p.setAttribute('d', 'M 0 0 L 1 1');
                if (prop) p.style[prop] = value;
                g.appendChild(p);
                const c = getComputedStyle(p)[prop || 'stroke'];
                p.remove();
                return c;
            };
            return {
                of: sel.map((el) => el.getAttribute('data-nfi-of')),
                stroke: sel.length ? getComputedStyle(sel[0]).stroke : null,
                before: sel.length ? !!(sel[0].compareDocumentPosition(wire) & Node.DOCUMENT_POSITION_FOLLOWING) : null,
                drawn: Array.from(wire.querySelectorAll('.nfi-wire')).map((p) => getComputedStyle(p).stroke),
                tones: ['a', 'b', 'c', 'd'].map((t) => probe('nfi-wire nfi-tone-' + t)),
                brk: probe('nfi-wire nfi-wire-brk'),
                blue: probe('', 'stroke', 'var(--blue)'),
            };
        });
        // a closed call: the frame on `id`, before the wire in document
        // order, and in a colour that is none of the four tones' and not
        // the break's
        const expectUnder = (f, id, where) => {
            expect(f.of, where + ': sanity, one frame, on the picked box').toEqual([id]);
            expect(f.drawn.length, where + ': sanity, the sketch is drawn').toBeGreaterThan(15);
            expect(f.drawn.filter((c) => !f.tones.includes(c) && c !== f.brk), where + ': sanity, every stretch in a tone or the break\'s red').toEqual([]);
            expect(f.before, where + ': the frame comes before the sketch\'s wire').toBe(true);
            expect(f.tones.concat([f.brk]).filter((c) => c === f.stroke), where + ': the frame (' + f.stroke + ') is in none of the four tones nor the break\'s red').toEqual([]);
        };
        for (const theme of ['dark', 'light']) {
            const { errors, shift } = await openDepot(page, { theme, width: 1440 });
            // an open call, no sketch: the frame is the selection's blue
            await page.locator(boxSel('105')).click();
            let f = await frame();
            expect(f.of, theme + ', an open call: sanity, one frame, on the picked box').toEqual(['105']);
            expect(f.drawn, theme + ', an open call: sanity, no sketch').toEqual([]);
            expect(f.stroke, theme + ', an open call: the frame is the selection\'s blue').toBe(f.blue);
            // the call closed at its find, and then another box picked
            const stop = findStop(shift);
            const r = await stopBox(page, shift, stop);
            expect(r.code, theme).toBe('found');
            expectUnder(await frame(), stop, theme + ', the call closed');
            const other = BOX_IDS.find((id) => id !== stop);
            await page.locator(boxSel(other)).click();
            expectUnder(await frame(), other, theme + ', the call closed, another box picked');
            // and blue again once the next call opens
            await nextDepot(page, shift);
            await page.locator(boxSel('105')).click();
            f = await frame();
            expect([f.of, f.drawn], theme + ', the next call: sanity').toEqual([['105'], []]);
            expect(f.stroke, theme + ', the next call: the frame is the selection\'s blue').toBe(f.blue);
            expect(errors).toEqual([]);
        }
    });

    // ── Level 4, second version (55 to 64): the card, the rules of each
    // call, the boss, the counter, the five-stops line, the plan filling
    // in, and the score that comes after the find ──────────────────────
    test('55 Level 4: the card on every call, above the list', async ({ page }) => {
        test.setTimeout(120_000);
        for (const width of [1440, 390]) {
            const { errors, shift } = await openDepot(page, { width, height: width < 700 ? 844 : 900 });
            const cards = [];
            for (let call = 1; call <= 6; call++) {
                const where = width + ' wide, call ' + call;
                const v = await expectDepotShows(page, shift, where);
                expect(v.card.length, where + ': the engine gives a card').toBeGreaterThan(40);
                cards.push(v.card);
                await expect(page.locator('#nfi-call-card')).toBeVisible();
                await expect(page.locator('#nfi-call-card')).toHaveText(v.card);
                // the level's own words: above the card on the first call, and gone after it
                if (call === 1) await expect(page.locator('#nfi-level-text')).toHaveText(v.intro);
                expect(await page.locator('#nfi-level-text').isVisible(), where).toBe(call === 1);
                const at = await page.evaluate(() => {
                    const top = (id) => document.getElementById(id).getBoundingClientRect().top;
                    const before = (a, b) => !!(document.getElementById(a).compareDocumentPosition(document.getElementById(b)) & Node.DOCUMENT_POSITION_FOLLOWING);
                    return { card: top('nfi-call-card'), job: top('nfi-job-text'), list: top('nfi-offl-hd'), intro: top('nfi-level-text'),
                        order: [before('nfi-level-text', 'nfi-call-card'), before('nfi-job-text', 'nfi-call-card'), before('nfi-call-card', 'nfi-offl-hd'), before('nfi-call-card', 'nfi-log-list')] };
                });
                expect(at.order, where + ': the level\'s words, the call, its card, then the list and the log').toEqual([true, true, true, true]);
                expect(at.job, where).toBeLessThan(at.card);
                expect(at.card, where + ': the card stands above the list').toBeLessThan(at.list);
                if (call === 1) expect(at.intro, where + ': the level\'s words stand above the card').toBeLessThan(at.card);
                await stopBox(page, shift, findStop(shift));
                // a closed call keeps its card
                await expect(page.locator('#nfi-call-card')).toHaveText(v.card);
                if (call < 6) await nextDepot(page, shift);
            }
            expect(new Set(cards).size, width + ' wide: the card is the call\'s own').toBe(6);
            expect(errors).toEqual([]);
        }
    });

    test('56 Level 4: the rules of each call, and what is new on it', async ({ page }) => {
        test.setTimeout(120_000);
        const { errors, shift } = await openDepot(page, { width: 1440 });
        const panel = () => page.evaluate(() => Array.from(document.querySelectorAll('#nfi-rule-groups > :not(#nfi-plan-words)')).map((d) => {
            const sm = d.querySelector(':scope > summary');
            return { open: d.open, label: sm.firstChild.textContent, tag: Array.from(sm.querySelectorAll('.nfi-new')).map((x) => x.textContent),
                paras: Array.from(d.querySelectorAll('.prose-fold-body > p.nfi-rule')).map((x) => ({
                    text: x.querySelector('.nfi-rule-text').textContent, head: x.querySelector('.nfi-rule-hd') ? x.querySelector('.nfi-rule-hd').textContent : null,
                    tag: Array.from(x.querySelectorAll('.nfi-new')).map((y) => y.textContent), first: x.firstElementChild.className })) };
        }));
        let before = null;
        let marked = 0;
        const changed = [];
        for (let call = 1; call <= 6; call++) {
            const where = 'call ' + call;
            const v = plain(NT.view(shift));
            const p = await panel();
            // the engine's groups for this call, under its labels, each paragraph under its heading
            expect(v.ruleGroups.reduce((n, g) => n + g.count, 0), where).toBe(v.rules.length);
            expect(p.map((g) => [g.label, g.paras.length]), where + ': the folds are this call\'s groups').toEqual(v.ruleGroups.map((g) => [g.label, g.count]));
            expect(p.flatMap((g) => g.paras.map((x) => x.text)), where + ': the paragraphs are this call\'s rules').toEqual(v.rules);
            expect(p.flatMap((g) => g.paras.map((x) => x.head)), where).toEqual(v.rules.map((rule, i) => {
                let at = 0;
                return v.ruleGroups.find((g) => { at += g.count; return i < at; }).count > 1 ? v.heads[i] + '.' : null;
            }));
            // New: on exactly the paragraphs whose words the call before did
            // not have, as a word (not a colour) at the head of the
            // paragraph, and on the fold that holds one. Nothing is new on
            // the first call.
            const isNew = (t) => !!before && !before.includes(t);
            const flat = p.flatMap((g) => g.paras);
            expect(flat.map((x) => x.tag), where + ': which paragraphs carry New').toEqual(v.rules.map((t) => (isNew(t) ? [RULE_NEW] : [])));
            expect(flat.filter((x) => x.tag.length).every((x) => x.first === 'nfi-new'), where + ': New heads its paragraph').toBe(true);
            expect(p.map((g) => g.tag), where + ': which folds carry New').toEqual(p.map((g) => (g.paras.some((x) => isNew(x.text)) ? [RULE_NEW] : [])));
            marked += flat.filter((x) => x.tag.length).length;
            if (before && JSON.stringify(before) !== JSON.stringify(v.rules)) changed.push(call);
            if (call === 1) {
                // a fold the reader opened stays open when the next call's panel is made
                await page.locator('#nfi-rule-groups > details').nth(1).locator('summary').click();
                await page.locator('#nfi-plan-words > summary').click();
            } else {
                expect(p.map((g) => g.open), where + ': the fold opened on the first call is still open').toEqual(p.map((g) => g.label === plain(NT.view(NT.newShift(DEPOT, NT.OPENING[DEPOT]))).ruleGroups[1].label));
                await expect(page.locator('#nfi-plan-words')).toHaveAttribute('open', '');
                if (flat.some((x) => x.tag.length)) await expect(page.locator('#nfi-rule-groups summary .nfi-new').first()).toBeVisible();
            }
            before = v.rules;
            await stopBox(page, shift, findStop(shift));
            // a find does not remake the panel
            expect((await panel()).flatMap((g) => g.paras.map((x) => x.tag)), where + ', closed').toEqual(flat.map((x) => x.tag));
            if (call < 6) await nextDepot(page, shift);
        }
        expect(changed.length, 'sanity: the rules change from call to call').toBeGreaterThanOrEqual(3);
        expect(marked, 'sanity: paragraphs were marked New').toBeGreaterThanOrEqual(changed.length);
        // a new shift: nothing is new on its first call
        const next = await newDepotShift(page, shift, 5);
        expect((await panel()).flatMap((g) => g.tag.concat(g.paras.flatMap((x) => x.tag)))).toEqual([]);
        expect((await panel()).flatMap((g) => g.paras.map((x) => x.text))).toEqual(plain(NT.view(next)).rules);
        expect(errors).toEqual([]);
    });

    test('57 Level 4: the boss, his price, a free answer, and the counter', async ({ page }) => {
        const { errors, shift } = await openDepot(page, { width: 1440 });
        const boss = page.locator('#nfi-boss');
        const state = () => page.evaluate(() => ({
            result: document.getElementById('nfi-result').textContent, moves: document.getElementById('nfi-moves').textContent,
            log: Array.from(document.querySelectorAll('#nfi-log-list li')).map((li) => [li.className, li.textContent, getComputedStyle(li).listStyleType, li.value]),
            marks: document.getElementById('nfi-depot-g').innerHTML, scores: document.getElementById('nfi-score-list').textContent,
        }));
        // There from the start of the call, a real button named for what it
        // does, with the engine's price beside it and tied to it.
        let v = plain(NT.view(shift));
        expect(v.boss.price).toBe(1);
        expect(await boss.evaluate((b) => [b.tagName, b.getAttribute('type'), b.textContent, b.getAttribute('aria-disabled'), b.getAttribute('aria-describedby'),
            document.getElementById('nfi-boss-price').textContent])).toEqual(['BUTTON', 'button', BOSS_BUTTON, 'false', 'nfi-boss-price', 'Costs 1 stop']);
        await expect(page.getByRole('button', { name: BOSS_BUTTON, exact: true })).toHaveAccessibleDescription('Costs 1 stop');
        await expect(page.locator('#nfi-moves')).toHaveText('Stops on this call: 0. This shift: 0.');
        // The words beside his button, in each of their four states, as a
        // reader sees and hears them (written out here, not worked out).
        const label = async (want, what) => {
            await expect(page.locator('#nfi-boss-price'), what).toHaveText(want);
            await expect(page.getByRole('button', { name: BOSS_BUTTON, exact: true }), what).toHaveAccessibleDescription(want);
        };
        // call 1, a boss who names, not yet called
        expect(v.boss.knows).toBe(false);
        await label('Costs 1 stop', 'a boss who names, not yet called');
        // A counted call: his words in the result, and in the log as an
        // entry of its own with no number; the counter gains his call.
        const r1 = await callBoss(page, shift);
        expect([r1.code, r1.counted]).toEqual(['boss', true]);
        expect(r1.text.startsWith('The boss: "')).toBe(true);
        let st = await state();
        expect(st.result, 'a counted answer: his words alone').toBe(r1.text);
        expect(st.log).toEqual([['nfi-log-boss', r1.text, 'none', 0]]);
        expect(st.moves).toBe('Stops on this call: 0. Calls to the boss: 1. In all: 1. This shift: 0 stops, 1 call to the boss, 1 in all.');
        v = await expectDepotShows(page, shift, 'after a counted call');
        expect(v.moves).toEqual({ stops: 0, boss: 1, total: 1 });
        await label('Already called: no charge to hear it again', 'a boss who names, already called');
        // A free answer (the same question again): his words, the page's
        // "No charge." after them in an element of its own, and nothing else changes.
        const r2 = await callBoss(page, shift);
        expect([r2.code, r2.counted]).toEqual(['boss-same', false]);
        expect(r2.text).not.toBe(r1.text);
        const free = await state();
        expect(free.result).toBe(r2.text + ' No charge.');
        expect(await page.locator('#nfi-result > span').evaluateAll((els) => els.map((el) => el.textContent)), 'a repeat from a boss who names').toEqual(['No charge.']);
        expect([free.moves, free.log, free.marks, free.scores], 'a free answer changes no counter, no log and no mark').toEqual([st.moves, st.log, st.marks, st.scores]);
        expect(plain(NT.view(shift)).moves).toEqual({ stops: 0, boss: 1, total: 1 });
        await expectDepotShows(page, shift, 'after a free answer');
        // A stop after it: numbered 1, the boss's entry above it; then
        // another call, free again: a boss who names is counted once a call.
        const miss = await stopBox(page, shift, '105');
        st = await state();
        expect(st.log).toEqual([['nfi-log-boss', r1.text, 'none', 0], ['', miss.text, 'decimal', 1]]);
        expect(st.moves).toBe('Stops on this call: 1. Calls to the boss: 1. In all: 2. This shift: 1 stop, 1 call to the boss, 2 in all.');
        const r3 = await callBoss(page, shift);
        expect(r3.counted, 'a boss who names is counted once a call').toBe(false);
        expect((await state()).log.map((row) => [row[0], row[1]])).toEqual([['nfi-log-boss', r1.text], ['', miss.text]]);
        await expect(page.locator('#nfi-moves')).toHaveText('Stops on this call: 1. Calls to the boss: 1. In all: 2. This shift: 1 stop, 1 call to the boss, 2 in all.');
        await expectDepotShows(page, shift, 'after a stop and another call');
        // The find: the call is closed, the button is off, and a press on it does nothing.
        const found = await stopBox(page, shift, findStop(shift));
        expect(found.code).toBe('found');
        await expect(boss).toHaveAttribute('aria-disabled', 'true');
        // a closed call: no words beside the dimmed button
        await expect(page.locator('#nfi-boss-price')).toHaveText('');
        await expect(page.getByRole('button', { name: BOSS_BUTTON, exact: true })).toHaveAccessibleDescription('');
        const score = plain(NT.settle(shift)).score;
        await expect(page.locator('#nfi-score-list li')).toHaveText(['Call 1: ' + score]);
        const closed = await state();
        await boss.click({ force: true });
        await boss.focus();
        await page.keyboard.press('Enter');
        expect(await state()).toEqual(closed);
        expect(closed.result).toBe(found.text);
        // The next call: his calls are in the shift's count, not the call's.
        const calls = plain(NT.view(shift)).moves.boss;
        await nextDepot(page, shift);
        await expect(boss).toHaveAttribute('aria-disabled', 'false');
        const shiftBefore = 'This shift: 2 stops, ' + countWord(calls, 'call to the boss', 'calls to the boss') + ', ' + (2 + calls) + ' in all.';
        await expect(page.locator('#nfi-moves')).toHaveText('Stops on this call: 0. ' + shiftBefore);
        v = await expectDepotShows(page, shift, 'the next call');
        // call 2, a boss who draws: the price, and nothing when he has nothing new
        expect(v.boss.knows).toBe(true);
        await label('Costs 1 stop, nothing if he has nothing new', 'a boss who draws, not yet called');
        const w1 = await callBoss(page, shift);
        expect([w1.kind, w1.counted]).toEqual(['wire', true]);
        st = await state();
        expect(st.result, 'a counted drawing: his words alone').toBe(w1.text);
        expect(st.moves).toBe('Stops on this call: 0. Calls to the boss: 1. In all: 1. This shift: 2 stops, ' +
            countWord(calls + 1, 'call to the boss', 'calls to the boss') + ', ' + (3 + calls) + ' in all.');
        await label('Costs 1 stop, nothing if he has nothing new', 'a boss who draws, already called');
        // "nothing to add" from a boss who draws: free, with the page's words after his
        const w2 = await callBoss(page, shift);
        expect([w2.code, w2.counted]).toEqual(['boss-same', false]);
        const free2 = await state();
        expect(free2.result).toBe(w2.text + ' No charge.');
        expect(await page.locator('#nfi-result > span').evaluateAll((els) => els.map((el) => el.textContent)), '"nothing to add" from a boss who draws').toEqual(['No charge.']);
        expect([free2.moves, free2.log, free2.marks, free2.scores], 'a free answer changes no counter, no log and no mark').toEqual([st.moves, st.log, st.marks, st.scores]);
        await expectDepotShows(page, shift, 'after "nothing to add"');
        // Calls 3 to 6, written out from the engine's stated rule (he names
        // on calls 3 and 5 and draws on 4 and 6; a counted call costs one
        // stop), not from the page's: the label before and after a call to
        // him, and what the engine says those calls cost, the first and a
        // second straight after it, on the page's counter too.
        for (let call = 3; call <= 6; call++) {
            const where = 'call ' + call;
            const draws = call % 2 === 0;
            await nextDepotAfterFind(page, shift);
            v = plain(NT.view(shift));
            expect([v.call, v.boss.knows, v.moves.total], where).toEqual([call, draws, 0]);
            await label(draws ? 'Costs 1 stop, nothing if he has nothing new' : 'Costs 1 stop', where + ', not yet called');
            const first = await callBoss(page, shift);
            expect([first.kind, first.counted, first.moves], where + ', his first answer').toEqual([draws ? 'wire' : 'name', true, 1]);
            await expect(page.locator('#nfi-moves'), where).toContainText('Stops on this call: 0. Calls to the boss: 1. In all: 1.');
            await label(draws ? 'Costs 1 stop, nothing if he has nothing new' : 'Already called: no charge to hear it again', where + ', called');
            const second = await callBoss(page, shift);
            expect([second.code, second.counted, plain(NT.view(shift)).moves.total], where + ', the same question again').toEqual(['boss-same', false, 1]);
            await expect(page.locator('#nfi-moves'), where).toContainText('Stops on this call: 0. Calls to the boss: 1. In all: 1.');
        }
        // Levels 1 to 3 have no boss; and the key to the open plan's marks
        // (his drawing is on it) goes with the switch.
        expect(await page.locator('#nfi-marks-cap').evaluate((el) => [el.hidden, el.getClientRects().length > 0]), 'before the switch: the key to the marks shows').toEqual([false, true]);
        await page.locator('#nfi-level-1').click();
        await expect(page.locator('#nfi-boss-row')).toBeHidden();
        await expect(page.locator('#nfi-call-card')).toBeHidden();
        const putAway = () => page.evaluate(() => ['nfi-marks-cap', 'nfi-wait'].map((id) => document.getElementById(id).hidden));
        expect(await putAway(), 'the key to the marks and the waiting line, put away').toEqual([true, true]);
        // And the waiting line, from a closed call whose score has not come
        // (the idle working out held back by the test): a find and the
        // switch in one task.
        await page.evaluate(() => { window.requestIdleCallback = () => 0; });
        await page.locator('#nfi-level-' + DEPOT).click();
        const again = NT.newShift(DEPOT, NT.OPENING[DEPOT]);
        await expect(page.locator('#nfi-job-text')).toHaveText(NT.view(again).jobText);
        await page.locator(boxSel(findStop(again))).click();
        const waited = await page.evaluate(() => {
            const w = document.getElementById('nfi-wait');
            document.getElementById('nfi-act').click();
            const atFind = [w.hidden, w.getClientRects().length > 0];
            document.getElementById('nfi-level-1').click();
            return [atFind, w.hidden, document.getElementById('nfi-level-1').getAttribute('aria-pressed')];
        });
        expect(waited, 'the waiting line shown at the find, and put away by the switch').toEqual([[false, true], true, 'true']);
        expect(await putAway()).toEqual([true, true]);
        expect(errors).toEqual([]);
    });

    test('58 Level 4: the five-stops line shows once, under that stop\'s line', async ({ page }) => {
        const { errors, shift } = await openDepot(page, { width: 1440 });
        const more = () => page.evaluate(() => {
            const el = document.getElementById('nfi-more');
            return [el.textContent, el.previousElementSibling.id, el.getAttribute('role'), el.getAttribute('aria-live'), el.getBoundingClientRect().height > 0];
        });
        // Empty again after the line is taken away, the region is still
        // rendered, as test 33 holds it when the call opens: not hidden, not
        // display: none, laid out with its box collapsed by the page's
        // :empty rule, and a status in Chromium's accessibility tree, so
        // what is written into it next is announced. A height of 0 alone
        // would pass a region that had been hidden.
        const rendered = async (where) => {
            expect(await page.locator('#nfi-more').evaluate((el) => {
                const cs = getComputedStyle(el);
                return [el.hidden, cs.display, cs.visibility, el.getClientRects().length, el.getBoundingClientRect().height,
                    cs.marginTop, cs.borderLeftWidth, cs.paddingLeft];
            }), where + ': the empty second status line, rendered with its box collapsed').toEqual([false, 'block', 'visible', 1, 0, '0px', '0px', '0px']);
            expect(await page.locator('main').getByRole('status').evaluateAll((els) => els.map((el) => el.id)), where + ': both status lines in the tree')
                .toEqual(['nfi-result', 'nfi-more']);
            const cdp = await page.context().newCDPSession(page);
            const doc = await cdp.send('DOM.getDocument', { depth: 0 });
            const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector: '#nfi-more' });
            const { node } = await cdp.send('DOM.describeNode', { nodeId });
            const { nodes } = await cdp.send('Accessibility.getFullAXTree');
            const ax = nodes.find((n) => n.backendDOMNodeId === node.backendNodeId);
            expect(ax && [ax.ignored, ax.role && ax.role.value], where + ': the empty second status line in Chromium\'s accessibility tree').toEqual([false, 'status']);
            await cdp.detach();
        };
        // five stops with no find: the engine hands the line over with the fifth, and with no other
        const notes = [];
        for (const id of ['101', '102', '103', '104', '105']) {
            const r = await stopBox(page, shift, id);
            expect(r.solved, id).toBe(false);
            notes.push(r.note || '');
            expect(await more(), 'after the stop at ' + id).toEqual([r.note || '', 'nfi-result', 'status', 'polite', !!r.note]);
        }
        expect(notes).toEqual(['', '', '', '', 'Five stops and no find. A call to the boss costs one stop.']);
        // it is a line of its own: not in the stop's line, and not in the log
        expect(await page.locator('#nfi-result').textContent()).not.toContain('Five stops');
        expect((await page.locator('#nfi-log-list li').allTextContents()).join(' ')).not.toContain('Five stops');
        await expectDepotShows(page, shift, 'after the fifth stop');
        // once: a pick leaves it, the next move takes it away, and it does not come back
        await page.locator(boxSel('110')).click();
        expect((await more())[0]).toBe(notes[4]);
        const sixth = await stopBox(page, shift, '106');
        expect(sixth.note).toBeUndefined();
        expect((await more())[0]).toBe('');
        expect((await more())[4]).toBe(false);
        await rendered('after the sixth stop');
        await stopBox(page, shift, '107');
        expect((await more())[0]).toBe('');
        // and a call to the boss takes it away as a stop does
        await nextDepotAfterFind(page, shift);
        for (const id of ['101', '102', '113', '114', '115']) await stopBox(page, shift, id);
        expect((await more())[0]).toBe('Five stops and no find. A call to the boss costs one stop.');
        await callBoss(page, shift);
        expect((await more())[0]).toBe('');
        await rendered('after a call to the boss');
        expect(errors).toEqual([]);
    });

    test('59 Level 4: the plan fills in from the lines, on whole calls', async ({ page }) => {
        test.setTimeout(240_000);
        const { errors, shift } = await openDepot(page, { width: 1440 });
        // A player who follows the lines, with nothing but view() and
        // marks(view): after every stop the plan is held to marks(view).
        const taken = [];
        let hops = 0;
        let fits = 0;
        // the frame rule's sanity: moments where an earlier stop's line fit
        // several boxes the latest stop's frames leave out (framing every
        // such stop would put more up), and moments where a stop took the
        // frames down because its own line gave a hop or fit nothing
        let older = 0;
        let cleared = 0;
        for (let call = 1; call <= 6; call++) {
            const where = 'call ' + call;
            await expectDepotShows(page, shift, where + ', as it opens');
            let n = 0;
            for (;;) {
                const id = n < 12 ? followLines(shift) : findStop(shift);
                const framedBefore = framedBy(plain(NT.marks(NT.view(shift))));
                const r = await stopBox(page, shift, id);
                n += 1;
                const v = await expectDepotShows(page, shift, where + ', after stop ' + n + ' at ' + id);
                const m = plain(NT.marks(v));
                if (!v.reveal) {
                    hops = Math.max(hops, m.hops.length);
                    const framed = framedBy(m);
                    if (framed) fits += 1;
                    const now = new Set(framed ? framed.fits : []);
                    if (m.stops.slice(0, -1).some((st) => st.fits.length > 1 && st.fits.some((b) => !now.has(b)))) older += 1;
                    if (framedBefore && !framed) cleared += 1;
                }
                if (r.code === 'found') break;
            }
            taken.push(n);
            await expectSketch(page, shift, where);
            if (call < 6) await nextDepot(page, shift);
        }
        expect(taken.every((n) => n <= 12), 'the walker found every call by the lines alone: ' + taken).toBe(true);
        expect(taken.reduce((a, b) => a + b, 0), 'sanity: the walker made stops that were not finds: ' + taken).toBeGreaterThan(6);
        expect(hops, 'sanity: a hop was drawn from a stop\'s line').toBeGreaterThan(0);
        expect(fits, 'sanity: a line that fits several boxes framed them').toBeGreaterThan(0);
        expect(older, 'sanity: an earlier stop\'s line fit boxes that are not framed now').toBeGreaterThan(0);
        expect(cleared, 'sanity: a stop whose line gave a hop or fit nothing took the frames down').toBeGreaterThan(0);
        expect(errors).toEqual([]);
    });

    test('60 Level 4: the plan fills in from the boss, on whole calls', async ({ page }) => {
        test.setTimeout(240_000);
        const { errors, shift } = await openDepot(page, { width: 1440 });
        // A player who calls the boss first on every call, and again after
        // every second stop: after every call and every stop the plan is
        // held to marks(view).
        // framed: calls to the boss made while the latest stop's frames were
        // up, after which expectDepotShows holds them still up
        const seen = { name: 0, wire: 0, free: 0, bossHops: 0, named: 0, framed: 0 };
        for (let call = 1; call <= 6; call++) {
            const where = 'call ' + call;
            let n = 0;
            for (;;) {
                if (n % 2 === 0) {
                    const framedBefore = framedBy(plain(NT.marks(NT.view(shift))));
                    const b = await callBoss(page, shift);
                    seen[b.counted ? b.kind : 'free'] += 1;
                    const v = await expectDepotShows(page, shift, where + ', after a call to the boss with ' + n + ' stops made');
                    const m = plain(NT.marks(v));
                    seen.bossHops = Math.max(seen.bossHops, m.hops.filter((h) => h.by === 'boss').length);
                    seen.named = Math.max(seen.named, m.named.length);
                    if (framedBefore) seen.framed += 1;
                }
                const id = n < 12 ? followLines(shift) : findStop(shift);
                const r = await stopBox(page, shift, id);
                n += 1;
                await expectDepotShows(page, shift, where + ', after stop ' + n + ' at ' + id);
                if (r.code === 'found') break;
            }
            await expectSketch(page, shift, where);
            await expect(page.locator('#nfi-score-list li')).toHaveCount(call);
            await expect(page.locator('#nfi-score-list li').last()).toHaveText('Call ' + call + ': ' + plain(NT.settle(shift)).score);
            if (call < 6) await nextDepot(page, shift);
        }
        expect(seen.name, 'sanity: the boss named a box').toBeGreaterThan(0);
        expect(seen.wire, 'sanity: the boss drew a stretch').toBeGreaterThan(0);
        expect(seen.bossHops, 'sanity: hops drawn by the boss were on the plan').toBeGreaterThan(1);
        expect(seen.named, 'sanity: a box he named was badged').toBeGreaterThan(0);
        expect(seen.framed, 'sanity: the boss was called while a stop\'s frames were up, and they stayed').toBeGreaterThan(0);
        await expect(page.locator('#nfi-shift')).toHaveText(plain(NT.nextCall(shift)).text);
        expect(errors).toEqual([]);
    });

    test('61 Level 4: the looks of a hop and the states of a stop differ in shape, not colour alone', async ({ page }) => {
        test.setTimeout(120_000);
        const { errors, shift } = await openDepot(page, { width: 1440 });
        const look = (sel) => page.evaluate((q) => {
            const el = document.querySelector('#nfi-depot-g ' + q);
            if (!el) return null;
            const cs = getComputedStyle(el);
            return { dash: cs.strokeDasharray, fill: cs.fill === 'none' ? 'none' : 'filled', width: cs.strokeWidth, cap: cs.strokeLinecap };
        }, sel);
        const stops = () => page.evaluate(() => Object.fromEntries(Array.from(document.querySelectorAll('#nfi-marks-over g.nfi-mk')).map((g) => [g.getAttribute('data-nfi-state') +
            (g.getAttribute('data-nfi-end') === 'true' ? '+end' : ''), { shape: Array.from(g.children).map((c) => c.tagName + '.' + c.getAttribute('class')).join(' '),
            face: getComputedStyle(g.querySelector('.nfi-mk-face')).strokeDasharray }])));
        // call 1: a hop read from a stop. The wire's last box reads the trunk's end.
        await stopBox(page, shift, '110');
        const last = dealtWire(shift).slice(-1)[0];
        await stopBox(page, shift, last);
        let m = plain(NT.marks(NT.view(shift)));
        expect(m.hops.length > 0 && m.hops.every((h) => h.by === 'line'), 'sanity: hops read from stops alone').toBe(true);
        expect(m.stops.find((st) => st.id === last).end, 'sanity: the stop at the wire\'s last box reads the trunk\'s end').toBe(true);
        const line = await look('.nfi-hop-line');
        const lineHead = await look('.nfi-arr-line');
        const ended = (await stops())['dead+end'];
        expect(ended.shape, 'the trunk\'s end: a second ring round the stop\'s mark').toBe('circle.nfi-mk-ring circle.nfi-mk-face line.nfi-mk-sign');
        await stopBox(page, shift, findStop(shift));
        await nextDepot(page, shift);
        // call 2: the boss draws a stretch
        await stopBox(page, shift, '107');
        expect((await callBoss(page, shift)).kind).toBe('wire');
        m = plain(NT.marks(NT.view(shift)));
        expect(m.hops.some((h) => h.by === 'boss') && m.hops.some((h) => h.by === 'line'), 'sanity: both hands on one plan').toBe(true);
        const boss = await look('.nfi-hop-boss');
        const bossHead = await look('.nfi-arr-boss');
        expect(await look('.nfi-hop-line')).toEqual(line);
        // the two looks on an open plan: the same weight (the sketch's own), one solid with a filled arrowhead, one dashed with an open one
        expect([line.width, boss.width]).toEqual(['2.25px', '2.25px']);
        expect(line.dash).toBe('none');
        expect(boss.dash).not.toBe('none');
        expect([lineHead.fill, bossHead.fill]).toEqual(['filled', 'none']);
        await stopBox(page, shift, findStop(shift));
        await nextDepot(page, shift);
        // call 3: a stop of each kind
        expect([(await stopBox(page, shift, '101')).code, (await stopBox(page, shift, '111')).code, (await stopBox(page, shift, '103')).code]).toEqual(['live', 'nothing', 'dead']);
        const three = await stops();
        expect(three.live.shape).toBe('circle.nfi-mk-face polyline.nfi-mk-sign');
        expect(three.dead.shape).toBe('circle.nfi-mk-face line.nfi-mk-sign');
        expect(three.nothing.shape).toBe('circle.nfi-mk-face');
        expect([three.live.face, three.dead.face, three.nothing.face !== 'none'], 'live and dead on a whole ring, nothing to see on a dashed one').toEqual(['none', 'none', true]);
        expect(new Set([three.live.shape, three.dead.shape, three.nothing.shape, ended.shape]).size).toBe(4);
        // the two looks a hop has on the open plan, two line patterns (the
        // find is never a hop on screen: the sketch has the plan by then)
        expect(new Set([line.dash, boss.dash]).size, 'two looks, two line patterns').toBe(2);
        expect(errors).toEqual([]);
    });

    test('62 Level 4: the score comes after the find, and no press waits for it', async ({ page }) => {
        test.setTimeout(120_000);
        // Spec-side only: note each call of settle(), whether a click was
        // being handled as it was made, how many frames had been painted,
        // and what the result line said. `hold` makes settle() on an open
        // call a no-op, so a call can be found before its figure is known.
        await page.addInitScript(() => {
            let wrapped;
            window.__nfi = { settles: [], inClick: false, frames: 0, hold: false, clickFrame: 0 };
            const tick = () => { window.__nfi.frames += 1; requestAnimationFrame(tick); };
            requestAnimationFrame(tick);
            Object.defineProperty(window, 'NetworkTrace', {
                configurable: true,
                get() { return wrapped; },
                set(v) {
                    wrapped = Object.assign({}, v, {
                        settle(shift) {
                            const open = !v.view(shift).reveal;
                            const row = { open, inClick: window.__nfi.inClick, frames: window.__nfi.frames - window.__nfi.clickFrame,
                                result: document.getElementById('nfi-result').textContent, held: open && window.__nfi.hold };
                            window.__nfi.settles.push(row);
                            if (row.held) return { par: null, score: null, shift: null };
                            return v.settle.apply(v, arguments);
                        },
                    });
                },
            });
            document.addEventListener('click', () => { window.__nfi.inClick = true; window.__nfi.clickFrame = window.__nfi.frames; }, true);
            window.addEventListener('click', () => { window.__nfi.inClick = false; });
        });
        const { errors, shift } = await openDepot(page, { width: 1440 });
        const settles = () => page.evaluate(() => window.__nfi.settles.slice());
        // As the call opens: once, in an idle moment, on the open call, not inside the press.
        await expect.poll(async () => (await settles()).length, { timeout: 5000 }).toBe(1);
        expect((await settles())[0]).toMatchObject({ open: true, inClick: false });
        // A stop and a call to the boss never call it.
        await stopBox(page, shift, '105');
        await callBoss(page, shift);
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 50)))));
        expect(await settles()).toHaveLength(1);
        // The find: its line is on the page as the press returns, with no
        // score yet; the score's line comes after a frame has been painted.
        const target = findStop(shift);
        await page.locator(boxSel(target)).click();
        const atPress = await page.evaluate(() => {
            document.getElementById('nfi-act').click();
            return { result: document.getElementById('nfi-result').textContent, more: document.getElementById('nfi-more').textContent,
                rows: document.querySelectorAll('#nfi-score-list li').length, settles: window.__nfi.settles.length, cap: document.getElementById('nfi-sketch-cap').hidden };
        });
        const found = plain(NT.act(shift, target));
        expect(found.code).toBe('found');
        expect(found.text).not.toContain('careful trace');
        expect(atPress).toEqual({ result: found.text, more: '', rows: 0, settles: 1, cap: false });
        const score = plain(NT.settle(shift)).score;
        await expect(page.locator('#nfi-more > span').first()).toHaveText(score);
        await expect(page.locator('#nfi-score-list li')).toHaveText(['Call 1: ' + score]);
        await expect(page.locator('#nfi-result')).toHaveText(found.text);
        let all = await settles();
        expect(all).toHaveLength(2);
        expect(all[1]).toMatchObject({ open: false, inClick: false, result: found.text });
        expect(all[1].frames, 'a frame was painted between the find and the working out').toBeGreaterThanOrEqual(1);
        expect(await page.locator('#nfi-wait').isHidden()).toBe(true);
        // A call found before its figure is known shows the page's waiting
        // line with the find, and the score takes its place.
        await page.evaluate(() => { window.__nfi.hold = true; });
        await nextDepot(page, shift);
        await expect.poll(async () => (await settles()).length, { timeout: 5000 }).toBe(3);
        expect((await settles())[2]).toMatchObject({ open: true, inClick: false, held: true });
        const t2 = findStop(shift);
        await page.locator(boxSel(t2)).click();
        const waiting = await page.evaluate(() => {
            document.getElementById('nfi-act').click();
            const w = document.getElementById('nfi-wait');
            return [w.hidden, w.textContent, w.getAttribute('aria-live'), w.getAttribute('role'), document.getElementById('nfi-more').textContent];
        });
        const f2 = plain(NT.act(shift, t2));
        expect(waiting).toEqual([false, WAIT_LINE, null, null, '']);
        const score2 = plain(NT.settle(shift)).score;
        await expect(page.locator('#nfi-more > span').first()).toHaveText(score2);
        await expect(page.locator('#nfi-wait')).toBeHidden();
        await expect(page.locator('#nfi-result')).toHaveText(f2.text);
        // A player who presses Next call in the same task as the find: the
        // find's own score comes first (its frame and task are queued before
        // Next call's, behind its busy state), and the call's row is there.
        // Nothing in Next call fetches a score: a score that came after it
        // would be lost, so a broken order fails the last rows check here.
        await nextDepot(page, shift);
        await expect.poll(async () => (await settles()).length, { timeout: 5000 }).toBe(5);
        const t3 = findStop(shift);
        await page.locator(boxSel(t3)).click();
        const pressedOn = await page.evaluate(() => {
            document.getElementById('nfi-act').click();
            const next = document.getElementById('nfi-next');
            next.click();
            return [next.getAttribute('aria-busy'), document.querySelectorAll('#nfi-score-list li').length, window.__nfi.settles.length];
        });
        expect(pressedOn).toEqual(['true', 2, 5]);
        NT.act(shift, t3);
        const score3 = plain(NT.settle(shift)).score;
        NT.nextCall(shift);
        await expect(page.locator('#nfi-job-text')).toHaveText(NT.view(shift).jobText);
        await expect(page.locator('#nfi-score-list li')).toHaveText(['Call 1: ' + score, 'Call 2: ' + score2, 'Call 3: ' + score3]);
        all = await settles();
        expect(all.filter((row) => row.inClick), 'no call of settle() was made inside a press').toEqual([]);
        expect(errors).toEqual([]);
    });

    test('63 Level 4: each new line is spoken once, and the shift\'s line with the last score', async ({ page }) => {
        test.setTimeout(120_000);
        const { errors, shift } = await openDepot(page, { width: 1440 });
        // every write to the two status lines, as a screen reader is handed them
        await page.evaluate(() => {
            window.__nfiSaid = [];
            for (const id of ['nfi-result', 'nfi-more']) {
                const el = document.getElementById(id);
                new MutationObserver(() => window.__nfiSaid.push([id, el.textContent])).observe(el, { childList: true, characterData: true, subtree: true });
            }
        });
        const said = async () => {
            await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 60)))));
            return page.evaluate(() => window.__nfiSaid.splice(0));
        };
        expect(await page.evaluate(() => ['nfi-result', 'nfi-more'].map((id) => [document.getElementById(id).getAttribute('role'), document.getElementById(id).getAttribute('aria-live')])))
            .toEqual([['status', 'polite'], ['status', 'polite']]);
        await said();
        // a stop's line; the boss's words; a pick says nothing
        const r1 = await stopBox(page, shift, '101');
        expect(await said()).toEqual([['nfi-result', r1.text]]);
        const b = await callBoss(page, shift);
        expect(await said()).toEqual([['nfi-result', b.text]]);
        await page.locator(boxSel('110')).click();
        expect(await said()).toEqual([]);
        // the fifth stop: its line, then the note, each once
        for (const id of ['102', '103', '104']) { const r = await stopBox(page, shift, id); expect(await said()).toEqual([['nfi-result', r.text]]); }
        const r5 = await stopBox(page, shift, '105');
        expect(r5.note).toBeTruthy();
        expect(await said()).toEqual([['nfi-result', r5.text], ['nfi-more', r5.note]]);
        // the next stop: its line, and the note is taken away (an empty line says nothing)
        const r6 = await stopBox(page, shift, '106');
        expect(await said()).toEqual([['nfi-result', r6.text], ['nfi-more', '']]);
        // the find: its line, then the score, each once; a pick after it says nothing more
        const f = await stopBox(page, shift, findStop(shift));
        const score = plain(NT.settle(shift)).score;
        await expect(page.locator('#nfi-more > span').first()).toHaveText(score);
        expect(await said()).toEqual([['nfi-result', f.text], ['nfi-more', score]]);
        await page.locator(boxSel('108')).click();
        expect(await said()).toEqual([]);
        // the last call: the score, and the shift's line with it (shown under This shift, read out here)
        for (let call = 1; call < 6; call++) {
            await nextDepot(page, shift);
            await said();
            if (call < 5) await stopBox(page, shift, findStop(shift));
        }
        const last = await stopBox(page, shift, findStop(shift));
        const end = plain(NT.settle(shift));
        expect(end.shift.startsWith('Shift done: 6 calls in ')).toBe(true);
        await expect(page.locator('#nfi-shift')).toHaveText(end.shift);
        expect(await said()).toEqual([['nfi-result', last.text], ['nfi-more', end.score + ' ' + end.shift]]);
        expect(await page.locator('#nfi-more').evaluate((el) => Array.from(el.children).map((c) => [c.className, c.textContent])))
            .toEqual([['', end.score], ['sr-only', ' ' + end.shift]]);
        expect(plain(NT.nextCall(shift)).text).toBe(end.shift);
        expect(errors).toEqual([]);
    });

    test('64 Level 4: the sketch after a find is, byte for byte, what main draws for the same deal', async ({ page }) => {
        test.setTimeout(120_000);
        // The fifth call of a shift is dealt as main deals it (the rungs
        // before it are new), so main's page and this one draw the same
        // wire there. The two hashes are main's: the plan's drawing, the
        // key, the sketch in words, its lead and the plan's heading, read
        // from main's built page (commit 7ccc16e) at 1440 wide with each
        // call closed at findStop, for the opening seed and for seed 5.
        const MAIN = { [NT.OPENING[DEPOT]]: '856ceda3469179c91505566686a6b2dc8ba457c12c2d38a773c9b06c304aa671',
            5: '6661b1318ba3665302c7ff3022828895c52089805938db312fc56e01594deb47' };
        const { errors, shift } = await openDepot(page, { width: 1440 });
        let sh = shift;
        for (const seed of [NT.OPENING[DEPOT], 5]) {
            if (seed !== NT.OPENING[DEPOT]) sh = await newDepotShift(page, sh, seed);
            for (let call = 1; call <= 5; call++) {
                // On the way the open plan is marked: a call to the boss, who
                // names a box or draws a stretch. (No stop but the find, as
                // on main's page: a stop leaves its own small square on the
                // closed plan, there as here.)
                if (call === 5) {
                    expect((await callBoss(page, sh)).counted).toBe(true);
                    expect(await page.locator('#nfi-marks-over > *, #nfi-marks-under > *').count(), 'the open plan carries his marks').toBeGreaterThan(0);
                }
                await page.locator(boxSel(findStop(sh))).click();
                await page.locator('#nfi-act').click();
                expect(plain(NT.act(sh, findStop(sh))).code, 'seed ' + seed + ', call ' + call).toBe('found');
                await expect(page.locator('#nfi-sketch-cap')).toBeVisible();
                if (call < 5) await nextDepot(page, sh);
            }
            const drawn = await page.evaluate(() => ['nfi-depot-g', 'nfi-sketch-key', 'nfi-sketch-list'].map((id) => document.getElementById(id).innerHTML).join('\n') +
                '\n' + document.getElementById('nfi-sketch-lead').textContent + '\n' + document.getElementById('nfi-depot-hd').textContent);
            expect(drawn.length, 'seed ' + seed).toBeGreaterThan(15000);
            expect(require('node:crypto').createHash('sha256').update(drawn, 'utf8').digest('hex'), 'seed ' + seed + ', call 5: the sketch, against main\'s').toBe(MAIN[seed]);
            await expectSketch(page, sh, 'seed ' + seed + ', call 5');
        }
        expect(errors).toEqual([]);
    });

    test('65 Level 4: print, no motion, nothing stored, and no sideways scroll with the marks on', async ({ page }) => {
        test.setTimeout(120_000);
        const { errors, shift } = await openDepot(page, { width: 390, height: 844, motion: 'reduce' });
        const stored = () => page.evaluate(() => [Object.keys(localStorage).sort(), Object.keys(sessionStorage).sort(), document.cookie]);
        const before = await stored();
        // the busiest open plan of the opening shift: call 6, three stops and the boss's drawing
        for (let call = 1; call < 6; call++) { await stopBox(page, shift, findStop(shift)); await nextDepot(page, shift); }
        for (const id of ['108', '107', '104']) await stopBox(page, shift, id);
        expect((await callBoss(page, shift)).kind).toBe('wire');
        await expectDepotShows(page, shift, 'call 6, marked');
        for (const width of [320, 360, 390]) {
            await page.setViewportSize({ width, height: 800 });
            const r = await sideways(page);
            expect([r.doc <= r.vw, r.body <= r.vw, r.over], width + ' wide, the marks, their key and the boss\'s row').toEqual([true, true, []]);
        }
        // nothing moves: no animation and no transition on anything the second version added
        const moving = await page.evaluate(() => Array.from(document.querySelectorAll('#nfi-marks-under *, #nfi-marks-over *, #nfi-boss, #nfi-boss-row, #nfi-call-card, #nfi-more, #nfi-wait, #nfi-marks-key *, .nfi-new'))
            .filter((el) => {
                // (the site's reduced-motion rule leaves a hundredth of a millisecond on everything: that is no motion)
                const cs = getComputedStyle(el);
                const secs = (list) => Math.max(...list.split(',').map((t) => parseFloat(t) * (/ms\s*$/.test(t) ? 0.001 : 1)));
                return (cs.animationName !== 'none' && secs(cs.animationDuration) > 0.001) || secs(cs.transitionDuration) > 0.001;
            }).length);
        expect(moving).toBe(0);
        // print: the buttons and the waiting line stay off the paper, the card,
        // the marks and their key go on it, in the light theme's inks
        await page.emulateMedia({ media: 'print' });
        const paper = await page.evaluate(() => {
            const shown = (sel) => { const el = document.querySelector(sel); return !!el && el.getClientRects().length > 0; };
            return { off: ['#nfi-boss-row', '#nfi-boss', '#nfi-wait', '#nfi-act'].map(shown), on: ['#nfi-call-card', '#nfi-marks-over .nfi-mk', '#nfi-marks-under .nfi-hop', '#nfi-marks-key li', '#nfi-log-list li.nfi-log-boss'].map(shown) };
        });
        expect(paper).toEqual({ off: [false, false, false, false], on: [true, true, true, true, true] });
        await page.emulateMedia({ media: 'screen', colorScheme: 'dark', reducedMotion: 'reduce' });
        await stopBox(page, shift, findStop(shift));
        await expect(page.locator('#nfi-shift')).toHaveText(plain(NT.settle(shift)).shift);
        expect(await stored(), 'the level keeps nothing on the device').toEqual(before);
        expect(errors).toEqual([]);
    });

    test('66 Level 4: the shift line when the boss was never called', async ({ page }) => {
        test.setTimeout(120_000);
        const { errors, shift } = await openDepot(page, { width: 1440 });
        // A whole shift without him: on each odd call a stop that misses
        // first, then the find; the boss is never called.
        const stops = [];
        for (let call = 1; call <= 6; call++) {
            let n = 0;
            if (call % 2 === 1) {
                const T = NT.truth(shift);
                const miss = BOX_IDS.find((id, i) => i !== T.lNode && i !== T.fNode);
                expect((await stopBox(page, shift, miss)).solved).toBe(false);
                n += 1;
            }
            expect((await stopBox(page, shift, findStop(shift))).code).toBe('found');
            stops.push(n + 1);
            await expect(page.locator('#nfi-boss')).toHaveAttribute('aria-disabled', 'true');
            if (call < 6) await nextDepot(page, shift);
        }
        const end = plain(NT.settle(shift));
        // the line, written out here from the stops made and the careful
        // trace's figure for each call (the mirror's, read once it is known)
        const pars = shift.calls.map((c) => c.par);
        const sum = (a) => a.reduce((x, y) => x + y, 0);
        const pair = (a) => [a[0] + a[1], a[2] + a[3], a[4] + a[5]];
        const sp = pair(stops);
        const pp = pair(pars);
        const want = 'Shift done: 6 calls in ' + sum(stops) + ' stops. ' + sp[0] + ' on calls 1 and 2, ' + sp[1] + ' on calls 3 and 4, ' + sp[2] + ' on calls 5 and 6.' +
            ' A careful trace of these six takes ' + sum(pars) + ': ' + pp[0] + ', ' + pp[1] + ' and ' + pp[2] + '.';
        expect(end.shift, 'the engine\'s own line, as written out here').toBe(want);
        expect(want).not.toContain('boss');
        await expect(page.locator('#nfi-shift')).toHaveText(want);
        // spoken with the last score, and the counter under the plan names no boss either
        await expect(page.locator('#nfi-more')).toHaveText(end.score + ' ' + want);
        await expect(page.locator('#nfi-moves')).toHaveText('Stops on this call: ' + stops[5] + '. This shift: ' + sum(stops) + '.');
        expect(errors).toEqual([]);
    });

    test('67 Level 4: the boss with nowhere left to send you', async ({ page }) => {
        test.setTimeout(180_000);
        const { errors, shift } = await openDepot(page, { width: 1440 });
        // Call 1, a boss who names: a stop at every controller where a stop
        // does not find, and then the boss, who has nobody left to name.
        const T = NT.truth(shift);
        const rest = BOX_IDS.filter((id, i) => i !== T.lNode && i !== T.fNode);
        for (const id of rest) expect((await stopBox(page, shift, id)).solved, id).toBe(false);
        const look = () => page.evaluate(() => ({
            moves: document.getElementById('nfi-moves').textContent,
            log: Array.from(document.querySelectorAll('#nfi-log-list li')).map((li) => [li.className, li.textContent]),
            marks: document.getElementById('nfi-depot-g').innerHTML,
            badged: document.querySelectorAll('#nfi-depot-g g.nfi-named').length,
        }));
        const before = await look();
        expect(plain(NT.view(shift)).moves).toEqual({ stops: rest.length, boss: 0, total: rest.length });
        const r = await callBoss(page, shift);
        expect([r.code, r.counted, r.kind, r.name]).toEqual(['boss-same', false, 'name', null]);
        // his words show, and the page's "No charge." after them
        expect(r.text).toBe('The boss: "I do not know that depot, and you have stopped everywhere I would send you."');
        await expect(page.locator('#nfi-result')).toHaveText(r.text + ' No charge.');
        expect(await page.locator('#nfi-result > span').evaluateAll((els) => els.map((el) => [el.className, el.textContent]))).toEqual([['nfi-free', 'No charge.']]);
        // nothing is badged, and no counter, log row or mark moves
        const after = await look();
        expect(after.badged, 'nothing badged').toBe(0);
        expect(after, 'a free answer changes no counter, no log and no mark').toEqual(before);
        expect(plain(NT.view(shift)).moves).toEqual({ stops: rest.length, boss: 0, total: rest.length });
        await expectDepotShows(page, shift, 'after an answer with nobody to name');
        expect(errors).toEqual([]);
    });

    test('68 the offline hatch holds 3:1 against its wash on every kind of box, both themes', async ({ page }) => {
        test.setTimeout(300_000);
        // The pairs, each held on every offline box measured (hatchInk,
        // above): the hatch line against the wash it lies on, at 3:1, as
        // painted and as rendered; each of the box's words against that
        // wash, at 4.5:1; and no word's ink on the hatch strip at all.
        // The kinds: a room on a floor and in the depot, a rooftop unit
        // (the fill an air handler has too; an air handler is never
        // offline: the building's engine keeps the IP ring healthy, and
        // Level 4's keeps the bank online), a basement panel and a hall
        // heater.
        const failures = [];
        let measured = 0;
        const hold = (where, rows) => {
            for (const r of rows) {
                measured += 1;
                const pair = `${where}: the hatch on ${r.kind} ${r.id}'s wash`;
                if (!(r.line >= 3)) failures.push(`${pair}, painted ${r.line}:1`);
                if (!(r.rendered >= 3)) failures.push(`${pair}, rendered ${r.rendered}:1`);
                if (!(r.share > 0.15)) failures.push(`${pair}: only ${Math.round(r.share * 100)}% of the strip is line`);
                if (r.ink !== 0) failures.push(`${where}: ${r.ink} pixels of ${r.kind} ${r.id}'s words on its hatch strip`);
                for (const [text, k] of r.labels) if (!(k >= 4.5)) failures.push(`${where}: "${text}" on ${r.kind} ${r.id}'s wash ${k}:1`);
            }
            return rows.map((r) => r.kind);
        };
        const offlineOf = (v) => v.devices.filter((d) => d.status === 'offline').map((d) => d.id);
        for (const theme of ['dark', 'light']) {
            for (const width of [1440, 390]) {
                const kinds = new Set();
                const { m, errors } = await open(page, { theme, width });
                // Level 1's opening call: rooms on Floors 1 and 3
                const v1 = NI.view(m.shift);
                const f3 = offlineOf(v1).filter((id) => LEVEL_OF[id] === 'F3');
                expect(f3.length, 'Floor 3 has rooms offline').toBeGreaterThan(2);
                await show(page, m, 'F3');
                hold(`${theme} ${width} Floor 3`, await hatchInk(page, '#nfi-lvl-svg', f3)).forEach((k) => kinds.add(k));
                await show(page, m, 'ALL');
                hold(`${theme} ${width} All floors`, await hatchInk(page, '#nfi-all-svg', offlineOf(v1))).forEach((k) => kinds.add(k));
                // Level 2, a shift whose first call has rooftop units offline
                await pressLevel(page, m, 2);
                await pressNew(page, m, 6);
                const units = offlineOf(NI.view(m.shift));
                expect([...units].sort(), 'seed 6 opens with rooftop units offline').toEqual(['RTU-2', 'RTU-3', 'RTU-4']);
                await show(page, m, 'R');
                hold(`${theme} ${width} the roof`, await hatchInk(page, '#nfi-lvl-svg', units)).forEach((k) => kinds.add(k));
                await show(page, m, 'ALL');
                hold(`${theme} ${width} All floors, the roof`, await hatchInk(page, '#nfi-all-svg', units)).forEach((k) => kinds.add(k));
                // Level 2, a shift whose first call has both basement panels offline
                await pressNew(page, m, 9);
                const panels = offlineOf(NI.view(m.shift)).filter((id) => LEVEL_OF[id] === 'B');
                expect([...panels].sort(), 'seed 9 opens with both basement panels offline').toEqual(['B-1', 'B-2']);
                await show(page, m, 'B');
                hold(`${theme} ${width} the basement`, await hatchInk(page, '#nfi-lvl-svg', panels)).forEach((k) => kinds.add(k));
                await show(page, m, 'ALL');
                hold(`${theme} ${width} All floors, the basement`, await hatchInk(page, '#nfi-all-svg', panels)).forEach((k) => kinds.add(k));
                expect(errors).toEqual([]);
                // Level 4's opening call: rooms and the three heaters
                const d = await openDepot(page, { theme, width });
                await expect(page.locator('#nfi-wait')).toBeHidden();
                hold(`${theme} ${width} the depot`, await hatchInk(page, '#nfi-depot-svg', offlineOf(plain(NT.view(d.shift))))).forEach((k) => kinds.add(k));
                expect([...kinds].sort(), `${theme} ${width}: every kind of box was measured`).toEqual(['a basement panel', 'a heater', 'a rooftop unit', 'a room']);
                expect(d.errors).toEqual([]);
            }
        }
        expect(failures).toEqual([]);
        expect(measured).toBeGreaterThan(100);
    });

    test('69 the key has a row for each mark a find, a stop and a pick leave, on the levels where it is drawn', async ({ page }) => {
        test.setTimeout(180_000);
        const { m, errors } = await open(page, { width: 1440 });
        // Each mark row's words and swatches, and the ink of each swatch: a
        // swatch is drawn with the class its mark is drawn with on the plan,
        // so its computed stroke is the drawn mark's.
        const IDS = ['nfi-lg-x', 'nfi-lg-found', 'nfi-lg-stop', 'nfi-lg-sel'];
        const readRows = () => page.evaluate((ids) => Object.fromEntries(ids.map((id) => {
            const li = document.getElementById(id);
            if (!li) return [id, null];
            const svgs = Array.from(li.querySelectorAll('svg'));
            const ink = (sel) => Array.from(li.querySelectorAll('svg ' + sel)).map((e) => {
                const cs = getComputedStyle(e);
                return [e.getAttribute('class'), cs.stroke, cs.strokeWidth];
            });
            const stop = li.querySelector('svg .nfi-stop');
            return [id, { text: li.textContent, swatches: svgs.length, silent: svgs.every((sv) => sv.getAttribute('aria-hidden') === 'true'),
                on: li.classList.contains('nfi-on'), shown: li.getClientRects().length > 0,
                cross: ink('.nfi-x'), found: ink('.nfi-found'), stop: ink('.nfi-stop'), sel: ink('.nfi-sel'), stopShape: stop ? stop.getAttribute('d') : null }];
        })), IDS);
        // The first drawn mark of each kind on a plan, and its ink.
        const planInk = (sel) => page.evaluate((g) => {
            const root = document.querySelector(g);
            const one = (c) => {
                const e = root.querySelector(c);
                if (!e) return null;
                const cs = getComputedStyle(e);
                return [e.getAttribute('class'), cs.stroke, cs.strokeWidth];
            };
            const stop = root.querySelector('.nfi-stop');
            return { cross: one('.nfi-x'), found: one('.nfi-found'), stop: one('.nfi-stop'), sel: one('.nfi-sel'), stopShape: stop ? stop.getAttribute('d') : null };
        }, sel);
        // The stopped mark's shape, at any size: a square, and one stroke
        // from its bottom-left corner to its top-right.
        const square = (d) => {
            const x = /^M([\d.]+),([\d.]+) h([\d.]+) v([\d.]+) h-([\d.]+) z M([\d.]+),([\d.]+) L([\d.]+),([\d.]+)$/.exec(d || '');
            if (!x) return false;
            const [x0, y0, a, b, c, x1, y1, x2, y2] = x.slice(1).map(Number);
            const near = (p, q) => Math.abs(p - q) < 0.02;
            return near(a, b) && near(b, c) && near(x1, x0) && near(y1, y0 + a) && near(x2, x0 + a) && near(y2, y0);
        };
        const expectRow = (row, text, n, where) => {
            expect(row, where).not.toBeNull();
            expect([row.text, row.swatches, row.silent, row.on, row.shown], where).toEqual([text, n, true, true, true]);
        };

        // Level 1: the cross, the stopped mark and the picked frame, and no heavy box.
        await expectLegend(page, 1, true, 'Level 1');
        let rows = await readRows();
        expectRow(rows['nfi-lg-x'], LEGEND_CROSS, 1, 'Level 1, the cross');
        expectRow(rows['nfi-lg-stop'], LEGEND_STOP, 1, 'Level 1, the stopped mark');
        expectRow(rows['nfi-lg-sel'], LEGEND_SEL, 1, 'Level 1, the picked frame');
        expect(rows['nfi-lg-found'], 'Level 1 deals breaks alone: no heavy box').toBeNull();
        expect(square(rows['nfi-lg-stop'].stopShape), rows['nfi-lg-stop'].stopShape).toBe(true);
        // a miss at Trunk A's first controller, the find, and a box picked: each mark on the floor's drawing
        const f1 = plain(NI.truth(m.shift))[0];
        const routeA = BLD.nets.find((n) => n.id === 'A').route;
        expect(f1.at, 'the opening call\'s break is past the first controller').toBeGreaterThan(1);
        expect((await stopAt(page, m, routeA[0])).code).not.toBe('found');
        expect((await stopAt(page, m, routeA[f1.at - 1])).code).toBe('found');
        await pick(page, m, routeA[1]);
        let drawn = await planInk('#nfi-lvl-g');
        rows = await readRows();
        expect(rows['nfi-lg-x'].cross, 'Level 1: the cross swatch is the drawn cross').toEqual([drawn.cross]);
        expect(rows['nfi-lg-stop'].stop, 'Level 1: the stopped swatch is the drawn mark').toEqual([drawn.stop]);
        expect(rows['nfi-lg-sel'].sel, 'Level 1: the picked swatch is the drawn frame').toEqual([drawn.sel]);
        expect(square(drawn.stopShape), drawn.stopShape).toBe(true);

        // Level 2: the same three rows.
        await pressLevel(page, m, 2);
        await expectLegend(page, 2, true, 'Level 2');

        // Level 3: the heavy box too, red and amber, and the red one is the drawn found box.
        await pressLevel(page, m, 3);
        await expectLegend(page, 3, true, 'Level 3');
        rows = await readRows();
        expectRow(rows['nfi-lg-found'], LEGEND_FOUND, 2, 'Level 3, the heavy box');
        expect(rows['nfi-lg-found'].found.map((x) => x[0]), 'Level 3: red, then amber for a troublemaker').toEqual(['nfi-found', 'nfi-found nfi-talk']);
        expect(rows['nfi-lg-found'].found[0][1]).not.toBe(rows['nfi-lg-found'].found[1][1]);
        const f3 = plain(NI.truth(m.shift))[0];
        expect(['unpowered', 'card'], 'Level 3 opens on one controller offline on its own').toContain(f3.kind);
        const alone = BLD.nets.find((n) => n.id === f3.net).route[f3.at];
        await pressName(page, m, 'alone');
        expect((await stopAt(page, m, alone)).code).toBe('found');
        drawn = await planInk('#nfi-lvl-g');
        expect(drawn.found[0], 'the drawn found box').toBe('nfi-found');
        expect((await readRows())['nfi-lg-found'].found[0], 'Level 3: the red swatch is the drawn found box').toEqual(drawn.found);

        // Level 4: the stopped mark and the picked frame alone (the sketch's key has the cross).
        await page.locator('#nfi-level-' + DEPOT).click();
        const shift = NT.newShift(DEPOT, NT.OPENING[DEPOT]);
        await expect(page.locator('#nfi-job-text')).toHaveText(NT.view(shift).jobText);
        expect((await readLegend(page)).ids, 'Level 4, call 1').toEqual(['nfi-lg-states'].concat(MARK_ROWS_OF[4]));
        rows = await readRows();
        expectRow(rows['nfi-lg-stop'], LEGEND_STOP, 1, 'Level 4, the stopped mark');
        expectRow(rows['nfi-lg-sel'], LEGEND_SEL, 1, 'Level 4, the picked frame');
        const T = NT.truth(shift);
        const miss = BOX_IDS.filter((id, i) => i !== T.lNode && i !== T.fNode);
        expect((await stopBox(page, shift, miss[0])).solved).toBe(false);
        await page.locator(boxSel(miss[1])).click();
        drawn = await planInk('#nfi-depot-g');
        rows = await readRows();
        expect(rows['nfi-lg-stop'].stop, 'Level 4: the stopped swatch is the drawn mark').toEqual([drawn.stop]);
        expect(rows['nfi-lg-sel'].sel, 'Level 4, open: the picked swatch is the drawn frame').toEqual([drawn.sel]);
        expect(drawn.sel[0]).toBe('nfi-sel');
        expect(square(drawn.stopShape), drawn.stopShape).toBe(true);
        // the call closed: the frame in the sketch's ink, on the plan and in its swatch
        expect((await stopBox(page, shift, findStop(shift))).code).toBe('found');
        await page.locator(boxSel(miss[1])).click();
        drawn = await planInk('#nfi-depot-g');
        rows = await readRows();
        expect(drawn.sel[0]).toBe('nfi-sel nfi-sel-sketch');
        expect(rows['nfi-lg-sel'].sel, 'Level 4, closed: the picked swatch is the drawn frame').toEqual([drawn.sel]);
        expect(await page.locator('#nfi-legend .nfi-x').count(), 'no cross row in the legend on the depot').toBe(0);
        expect(await page.locator('#nfi-sketch-key .nfi-x').count(), 'the sketch\'s key has the cross').toBeGreaterThan(0);
        // the next call opens: the frame in the selection's ink again
        await nextDepot(page, shift);
        expect((await readRows())['nfi-lg-sel'].sel.map((x) => x[0])).toEqual(['nfi-sel']);
        // a call with an IP room: its row stays after the offline row, and the mark rows stay last
        await stopBox(page, shift, findStop(shift));
        await nextDepot(page, shift);
        expect(plain(NT.view(shift)).devices.some((d) => d.ip), 'call 3 has a room with an IP controller').toBe(true);
        expect((await readLegend(page)).ids, 'Level 4, call 3').toEqual(['nfi-lg-states', 'nfi-lg-tri'].concat(MARK_ROWS_OF[4]));
        // back to Level 1: the building's rows again
        await pressLevel(page, m, 1);
        await expectLegend(page, 1, true, 'Level 1 again');
        expect(errors).toEqual([]);
    });

    test('70 Level 4: with nobody left to name, the boss\'s button says No charge', async ({ page }) => {
        test.setTimeout(180_000);
        const { errors, shift } = await openDepot(page, { width: 390 });
        // Call 1, a boss who names, reached by play: a stop at every box
        // where a stop does not find. The words beside his button cost a stop
        // while anyone is left for him to name, and nothing once nobody is.
        const T = NT.truth(shift);
        const rest = BOX_IDS.filter((id, i) => i !== T.lNode && i !== T.fNode);
        const price = page.locator('#nfi-boss-price');
        await expect(price).toHaveText('Costs 1 stop');
        for (let i = 0; i < rest.length; i++) {
            expect((await stopBox(page, shift, rest[i])).solved, rest[i]).toBe(false);
            await expect(price, 'after ' + (i + 1) + ' stops').toHaveText(i === rest.length - 1 ? BOSS_NOWHERE_LABEL : 'Costs 1 stop');
        }
        expect(plain(NT.view(shift)).boss.nowhere).toBe(true);
        // pressed, the answer is free, as the words said, and they stay
        const before = plain(NT.view(shift)).moves;
        const r = await callBoss(page, shift);
        expect([r.code, r.counted, r.text]).toEqual(['boss-same', false, 'The boss: "I do not know that depot, and you have stopped everywhere I would send you."']);
        expect(plain(NT.view(shift)).moves).toEqual(before);
        await expect(price).toHaveText(BOSS_NOWHERE_LABEL);
        await expectDepotShows(page, shift, 'nobody left to name');
        // the find closes the call, and the words go with it
        expect((await stopBox(page, shift, findStop(shift))).code).toBe('found');
        await expect(price).toHaveText('');
        expect(errors).toEqual([]);
    });

    test('71 focus stays on its control when the window crosses 1100px, also when the browser takes it off first', async ({ page }) => {
        test.setTimeout(120_000);
        // Narrowing the window hides the navigator, where the All floors
        // drawing and its bands sit, and the browser can take the focus off
        // a band there before the page is told of the change. Spec-side
        // only: a second MediaQueryList on the page's own query, made
        // before the page's, so its change listener is called first. Where
        // the focused element is no longer drawn, it takes the focus off,
        // as the browser can. Either way it notes, while the page has not
        // yet been told, the element focus last left and where the drawing
        // then was.
        await page.addInitScript(() => {
            window.__nfiOff = [];
            let last = null;
            document.addEventListener('focusout', (e) => { last = e.target; }, true);
            window.matchMedia('(min-width: 1100px)').addEventListener('change', () => {
                const a = document.activeElement;
                if (a && a !== document.body && !a.getClientRects().length) a.blur();
                if (document.activeElement === document.body && last) {
                    window.__nfiOff.push([last.id, document.getElementById('nfi-view-all').parentNode.id]);
                }
            });
        });
        const { m, errors } = await open(page, { width: 1440 });
        const active = () => page.evaluate(() => document.activeElement.id);
        const holder = () => page.evaluate(() => document.getElementById('nfi-view-all').parentNode.id);
        const off = () => page.evaluate(() => window.__nfiOff.splice(0));
        const shown = (id) => page.evaluate((i) => document.getElementById(i).getClientRects().length > 0, id);
        for (const level of [1, 2, 3]) {
            if (level !== 1) await pressLevel(page, m, level);
            for (const L of LEVEL_IDS) {
                const band = 'nfi-band-' + lower(L);
                const at = 'Level ' + level + ', ' + band;
                await page.focus('#' + band);
                expect(await active(), at).toBe(band);
                // under 1100px: the drawing moves into the stage, and the
                // band has the focus again there
                await page.setViewportSize({ width: 1000, height: 900 });
                await expect.poll(holder, at + ': the drawing moved into the stage').toBe('nfi-plan');
                expect(await off(), at + ': the focus was off the band before the page was told').toEqual([[band, 'nfi-ov-frame']]);
                expect(await shown(band), at + ': the band is drawn under 1100px').toBe(true);
                expect(await active(), at + ': focus is back on the band under 1100px').toBe(band);
                // and back: the band is drawn all the way, and keeps the focus
                await page.setViewportSize({ width: 1440, height: 900 });
                await expect.poll(holder, at + ': the drawing moved back into the navigator').toBe('nfi-ov-frame');
                expect(await off(), at + ': nothing took the focus on the way back').toEqual([]);
                expect(await active(), at + ': focus stays on the band from 1100px').toBe(band);
            }
        }
        // The depot level moves its log, which holds no control: focus on a
        // control in the game stays where it was, both ways.
        await page.locator('#nfi-level-' + DEPOT).click();
        await expect(page.locator('#nfi-view-depot')).toBeVisible();
        await expect(page.locator('#nfi-level-' + DEPOT)).not.toHaveAttribute('aria-busy', 'true');
        for (const id of ['nfi-box-101', 'nfi-boss', 'nfi-new']) {
            await page.focus('#' + id);
            await page.setViewportSize({ width: 1000, height: 900 });
            await expect.poll(() => page.evaluate(() => document.getElementById('nfi-log').parentNode.id), id + ': the log moved').toBe('nfi-panel');
            expect(await active(), id + ', under 1100px').toBe(id);
            await page.setViewportSize({ width: 1440, height: 900 });
            await expect.poll(() => page.evaluate(() => document.getElementById('nfi-log').parentNode.id), id + ': the log moved back').toBe('nfi-pane-nav');
            expect(await active(), id + ', from 1100px').toBe(id);
        }
        expect(await off(), 'the depot: nothing took the focus').toEqual([]);
        expect(errors).toEqual([]);
    });

    test('72 Level 4: a double click on the stop bar after a miss leaves the miss\'s line, and a press later still repeats', async ({ page }) => {
        // Spec-side only: the detail of each click that reaches the stop bar.
        await page.addInitScript(() => {
            window.__nfiActClicks = [];
            document.addEventListener('click', (e) => {
                if (e.target && e.target.id === 'nfi-act') window.__nfiActClicks.push(e.detail);
            }, true);
        });
        const { errors, shift } = await openDepot(page, { width: 1440 });
        const clicks = () => page.evaluate(() => window.__nfiActClicks.splice(0));
        const settled = () => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 0)))));
        const moves = page.locator('#nfi-moves');
        // On the opening call a stop at 114 misses.
        await page.locator(boxSel('114')).click();
        await page.locator('#nfi-act').dblclick();
        const miss = plain(NT.act(shift, '114'));
        expect(miss.code, 'sanity: a miss').toBe('dead');
        await settled();
        expect(await clicks(), 'sanity: both clicks of the double click reached the stop bar').toEqual([1, 2]);
        await expect(page.locator('#nfi-result')).toHaveText(miss.text);
        await expect(moves).toHaveText('Stops on this call: 1. This shift: 1.');
        expect(await page.locator('#nfi-log-list > li').count(), 'one stop in the log').toBe(1);
        // A press made on its own afterwards is a repeat, as it always was:
        // the mouse, then the keyboard.
        const repeat = plain(NT.act(shift, '114'));
        expect(repeat.code, 'sanity: a repeat').toBe('repeat');
        await page.locator('#nfi-act').click();
        await settled();
        expect(await clicks()).toEqual([1]);
        await expect(page.locator('#nfi-result')).toHaveText(repeat.text);
        await page.locator('#nfi-result').evaluate((el) => { el.textContent = ''; });
        await page.locator('#nfi-act').focus();
        await page.keyboard.press('Enter');
        await settled();
        expect(await clicks(), 'a press from the keyboard has no click count').toEqual([0]);
        await expect(page.locator('#nfi-result')).toHaveText(plain(NT.act(shift, '114')).text);
        await expect(moves).toHaveText('Stops on this call: 1. This shift: 1.');
        // A double click at another box where a stop does not find makes
        // that one stop, and its line stays.
        const T = NT.truth(shift);
        const other = BOX_IDS.find((id, i) => id !== '114' && i !== T.lNode && i !== T.fNode && i !== T.at);
        await page.locator(boxSel(other)).click();
        await page.locator('#nfi-act').dblclick();
        const second = plain(NT.act(shift, other));
        expect(second.code, 'sanity: ' + other + ' does not find').not.toBe('found');
        await settled();
        expect(await clicks()).toEqual([1, 2]);
        await expect(page.locator('#nfi-result')).toHaveText(second.text);
        await expect(moves).toHaveText('Stops on this call: 2. This shift: 2.');
        expect(errors).toEqual([]);
    });
    test('73 each building drawing\'s wiring meets its controllers in its run\'s own order', async ({ page }) => {
        test.setTimeout(120_000);
        const { m, errors } = await open(page, { width: 1440 });
        const read = (gid) => page.evaluate((id) => {
            const g = document.getElementById(id);
            const dots = {};
            g.querySelectorAll('rect.nfi-dot[data-nfi-of]').forEach((r) => {
                dots[r.getAttribute('data-nfi-of')] = [+r.getAttribute('x') + +r.getAttribute('width') / 2,
                    +r.getAttribute('y') + +r.getAttribute('height') / 2];
            });
            return { dots, lines: Array.from(g.querySelectorAll('polyline')).map((p) => ({ cls: p.getAttribute('class'), points: p.getAttribute('points') })) };
        }, gid);
        let compared = 0;
        for (const level of [1, 2, 3]) {
            if (level !== 1) await pressLevel(page, m, level);
            const offered = PRINTS_OF[level];
            for (const id of offered) {
                const chip = page.locator('#nfi-chip-' + id);
                if ((await chip.getAttribute('aria-pressed')) !== 'true') await chip.click();
                await expect(chip).toHaveAttribute('aria-pressed', 'true');
                m.prints[id] = true;
            }
            for (const v of VIEWS) {
                const where = 'Level ' + level + ', ' + v;
                let d;
                if (v === 'ALL') d = await read('nfi-all-g');
                else { await show(page, m, v); d = await read('nfi-lvl-g'); }
                expect(Object.keys(d.dots).length, where + ': dots read').toBeGreaterThan(0);
                // Each run of each drawing on offer, cut to the controllers
                // this drawing shows, in the engine's order for that run.
                const want = [];
                for (const id of offered) {
                    for (const run of BLD.prints[id].runs) {
                        const here = run.stations.filter((st) => typeof st === 'string' && d.dots[st]);
                        if (here.length) want.push(BLD.prints[id].style + ': ' + here.join(' '));
                    }
                }
                const drawn = d.lines.map((l) => ({ style: l.cls.replace(/^nfi-r-/, ''), seq: visitsOf(l.points, d.dots) }));
                // A line that meets no controller only passes through this
                // drawing, up the riser: its run has none on it.
                for (const l of drawn.filter((x) => !x.seq.length)) {
                    expect(want.some((w) => w.startsWith(l.style + ': ')), where + ': a ' + l.style + ' line that meets none of its run\'s controllers').toBe(false);
                }
                expect(drawn.filter((x) => x.seq.length).map((x) => x.style + ': ' + x.seq.join(' ')).sort(), where).toEqual(want.sort());
                compared += want.length;
            }
        }
        // the four drawings' runs on their floors, at Levels 2 and 3, and
        // Trunk A's alone at Level 1
        expect(compared, 'runs compared').toBeGreaterThan(20);
        expect(errors).toEqual([]);
    });

    test('74 phone, 360 by 740: each device button on its box, and each band over its floor', async ({ page }) => {
        const { m, errors } = await open(page, { width: 360, height: 740 });
        await expectDevicesOnBoxes(page, m, '360');
        await expectBandsOverFloors(page, m, '360');
        expect(errors).toEqual([]);
    });

    test('75 contrast on a phone, 360 by 740, both themes', async ({ page }) => {
        test.setTimeout(300_000);
        for (const theme of ['dark', 'light']) {
            const { m, errors } = await open(page, { theme, width: 360, height: 740 });
            const tally = contrastTally(theme);
            await walkContrastStates(page, m, async (state) => {
                // A phone shows one drawing at a time, so in each state every
                // view is opened and measured.
                for (const v of VIEWS) {
                    await show(page, m, v);
                    const s = await contrastSweep(page);
                    const where = state + ', ' + v;
                    expect(s.theme, where).toBe(theme);
                    expect(s.sanity).toBeCloseTo(21, 5);
                    expect(s.rows.length, where + ': text measured').toBeGreaterThan(40);
                    expect(s.draw.length, where + ': drawing words measured').toBeGreaterThan(0);
                    tally.add(s, where);
                }
            });
            expect(tally.failures).toEqual([]);
            expect(tally.washed, 'washed words were measured').toBeGreaterThan(20);
            for (const cls of CONTRAST_CLASSES) {
                expect([...tally.seenClasses], `${theme}: the sweep should have measured .${cls}`).toContain(cls);
            }
            for (const cls of DRAWING_WORD_CLASSES) {
                expect([...tally.wordClasses], `${theme}: the sweep should have measured a drawing word .${cls}`).toContain(cls);
            }
            expect(errors).toEqual([]);
        }
    });

    // Test 36 looks for runs of the wire's order in the card, and so cannot
    // see one box of it given away: a box's place on the wire, or which box
    // comes next. This test holds the whole page to what the engine hands
    // over instead. A twin page is dealt the same calls with the order of
    // the hidden wire changed (the test, not the page, changes the shift the
    // engine hands back), and wherever the engine's view and marks of the
    // two are the same, so must the two pages be, every element, attribute
    // and word in main. On the first call of other shifts, compared as it
    // opens, no box keeps its place and no two boxes stay next to each
    // other. On the opening shift's first call, played as test 36 plays it,
    // the boxes keep their places where a stop, the boss's answer or the
    // break could tell them, and every other box moves.
    test('76 Level 4: an open call\'s page is the same for a wire dealt in another order', async ({ page }) => {
        test.setTimeout(120_000);
        const OTHER = [5, 150];
        const STOPS = ['105', '116', '110'];
        // the opening call's twin: the stops played on a copy find the
        // boss's answer, and the places pinned are each told box's and the
        // break's ends, with their neighbours on the wire
        const opening = NT.newShift(DEPOT, NT.OPENING[DEPOT]);
        const deal = plain(NT.truth(opening));
        const probe = plain(opening);
        STOPS.forEach((id) => NT.act(probe, id));
        const named = plain(NT.boss(probe)).name;
        expect(typeof named, 'sanity: the boss names a box on the opening call').toBe('string');
        const pinned = new Set();
        STOPS.concat([named, BOX_IDS[deal.lNode], BOX_IDS[deal.fNode]]).forEach((id) => {
            const i = deal.W.indexOf(BOX_IDS.indexOf(id));
            [i - 1, i, i + 1].forEach((j) => { if (j >= 0 && j < deal.W.length) pinned.add(j); });
        });
        const free = deal.W.map((n, i) => i).filter((i) => !pinned.has(i));
        const twinW = deal.W.slice();
        free.forEach((i, k) => { twinW[i] = deal.W[free[(k + 1) % free.length]]; });
        expect(twinW.filter((n, i) => n !== deal.W[i]).length, 'sanity: the opening call\'s twin moves every box not pinned').toBe(free.length);
        expect(free.length, 'sanity: most of the wire is free to move').toBeGreaterThan(deal.W.length / 3);
        // the other shifts' first calls: the places taken a third at a time,
        // so no place is kept and no two neighbours stay neighbours
        const n = deal.W.length;
        const third = (r) => [...Array(n).keys()].filter((k) => k % 3 === r);
        const ORDER = third(1).reverse().concat(third(0).reverse(), third(2));
        expect(ORDER.slice().sort((a, b) => a - b)).toEqual([...Array(n).keys()]);
        expect(ORDER.filter((k, j) => k === j || (j > 0 && Math.abs(k - ORDER[j - 1]) === 1)), 'no place kept and no neighbours kept').toEqual([]);
        const twins = { [NT.OPENING[DEPOT]]: twinW };
        let prev = opening;
        for (const seed of OTHER) {
            prev = NT.nextShift(DEPOT, seed, prev);
            const W = plain(NT.truth(prev)).W;
            twins[prev.seed] = ORDER.map((k) => W[k]);
        }
        // the engine's own reading of the twins: the same view and marks
        // wherever the pages are compared, and a different wire
        const twinOf = (shift) => {
            const t = plain(shift);
            t.calls[0].deal.W = twins[t.seed].slice();
            return t;
        };
        const sameReading = (a, b, where) => {
            expect(JSON.stringify(NT.view(b)) === JSON.stringify(NT.view(a)), where + ': the twin\'s view is the same').toBe(true);
            expect(JSON.stringify(NT.marks(NT.view(b))) === JSON.stringify(NT.marks(NT.view(a))), where + ': the twin\'s marks are the same').toBe(true);
            expect(plain(NT.truth(b)).W, where + ': sanity, the twin\'s wire differs').not.toEqual(plain(NT.truth(a)).W);
        };
        const twinPage = await page.context().newPage();
        await twinPage.addInitScript(([depot, byseed]) => {
            let wrapped;
            window.__nfiTwinned = [];
            const twin = (s) => {
                if (s && s.level === depot && byseed[s.seed]) {
                    s.calls[0].deal.W = byseed[s.seed].slice();
                    window.__nfiTwinned.push(s.seed);
                }
                return s;
            };
            Object.defineProperty(window, 'NetworkTrace', {
                configurable: true,
                get() { return wrapped; },
                set(v) {
                    wrapped = Object.assign({}, v, {
                        newShift() { return twin(v.newShift.apply(v, arguments)); },
                        nextShift() { return twin(v.nextShift.apply(v, arguments)); },
                    });
                },
            });
        }, [DEPOT, twins]);
        const { errors, shift } = await openDepot(page, { width: 1440 });
        const t = await openDepot(twinPage, { width: 1440 });
        let real = shift;
        let mirror = twinOf(shift);
        // every element in main, in document order: its tag, its attributes, its words
        const dom = (pg) => pg.evaluate(() => {
            const out = [];
            const walk = (el) => {
                out.push('<' + el.tagName + ' ' + Array.from(el.attributes).map((a) => a.name + '=' + a.value).sort().join(' ') + '>');
                for (const c of el.childNodes) {
                    if (c.nodeType === 1) walk(c);
                    else if (c.nodeType === 3) out.push('#' + c.textContent);
                }
            };
            walk(document.querySelector('main'));
            return out;
        });
        let compared = 0;
        const same = async (where) => {
            sameReading(real, mirror, where);
            await expect(twinPage.locator('#nfi-result')).toHaveText(await page.locator('#nfi-result').textContent());
            const [a, b] = [await dom(page), await dom(twinPage)];
            const at = a.findIndex((x, i) => x !== b[i]);
            expect(at === -1 ? null : [at, a[at], b[at]], where + ': the first difference between the two pages').toBeNull();
            expect(b.length, where).toBe(a.length);
            compared += 1;
        };
        const both = async (fn) => { await fn(page); await fn(twinPage); };
        await same('the opening call');
        for (const id of STOPS) {
            await stopBox(page, shift, id);
            NT.act(mirror, id);
            await both((pg) => pg.locator(boxSel(id)).click());
            await twinPage.locator('#nfi-act').click();
            await same('after a stop at ' + id);
            if (id === '116') {
                await both((pg) => pg.locator(boxSel('AH-3')).click());
                await same('after a pick');
            }
        }
        expect((await callBoss(page, shift)).name).toBe(named);
        NT.boss(mirror);
        await twinPage.locator('#nfi-boss').click();
        await same('after a call to the boss');
        await both((pg) => pg.locator('#nfi-chip-off').click());
        await same('with the chip off');
        await both((pg) => pg.locator('#nfi-chip-off').click());
        // other shifts, each compared as its first call opens
        for (const seed of OTHER) {
            real = await newDepotShift(page, real, seed);
            await twinPage.evaluate((x) => { Math.random = () => x; }, (seed + 0.5) / 4294967296);
            await twinPage.locator('#nfi-new').click();
            await expect(twinPage.locator('#nfi-job-text')).toHaveText(NT.view(real).jobText);
            await expect(twinPage.locator('#nfi-new')).not.toHaveAttribute('aria-busy', 'true');
            mirror = twinOf(real);
            await same('seed ' + seed + ', as its first call opens');
        }
        expect(compared, 'sanity: the pages were compared at each step').toBe(STOPS.length + 4 + OTHER.length);
        expect(await twinPage.evaluate(() => window.__nfiTwinned), 'sanity: the twin page was dealt each twin wire')
            .toEqual([NT.OPENING[DEPOT]].concat(OTHER));
        expect(errors).toEqual([]);
        expect(t.errors).toEqual([]);
    });
});

// A player who follows the lines, with nothing but the engine's view()
// and marks(view): the box the boss named, if he named one not yet
// stopped at; else a box the newest line fits that has not been stopped
// at (an offline one first, the nearest on the plan, the plan's order
// breaking a tie); else, with no line to go on, the offline controller
// with the lowest MAC; else the first box not stopped at.
function followLines(shift) {
    const v = plain(NT.view(shift));
    const m = plain(NT.marks(v));
    const done = new Set(v.devices.filter((d) => d.stopped).map((d) => d.id));
    const offline = new Set(v.devices.filter((d) => d.status === 'offline').map((d) => d.id));
    const at = (id) => PLAN.boxes.find((b) => b.id === id);
    const far = (a, b) => Math.hypot(at(a).x - at(b).x, at(a).y - at(b).y);
    const named = m.named.find((id) => !done.has(id));
    if (named) return named;
    for (let i = m.stops.length - 1; i >= 0; i--) {
        const st = m.stops[i];
        const open = st.fits.filter((id) => !done.has(id));
        if (!open.length) continue;
        const pool = open.some((id) => offline.has(id)) ? open.filter((id) => offline.has(id)) : open;
        return pool.slice().sort((a, b) => far(a, st.id) - far(b, st.id) || BOX_IDS.indexOf(a) - BOX_IDS.indexOf(b))[0];
    }
    const byMac = v.devices.filter((d) => d.status === 'offline' && !done.has(d.id) && d.mac != null).sort((a, b) => a.mac - b.mac);
    if (byMac.length) return byMac[0].id;
    return BOX_IDS.find((id) => !done.has(id));
}
// close the open call at its find, and open the next
async function nextDepotAfterFind(page, shift) {
    await stopBox(page, shift, findStop(shift));
    await nextDepot(page, shift);
}
