// The Network Fault Isolation game, driven on the built page.
//
// THIS PAGE IS HIDDEN, AND THAT IS WHY THIS FILE EXISTS. It carries
// `noindex: true`, `eleventyExcludeFromCollections: true` and no
// `canonical`, so it is absent from the sitemap and therefore from
// tests/pages.js, the manifest smoke.spec.js, responsive.spec.js and
// contrast-sweep.spec.js walk. None of them will ever render it (CLAUDE.md,
// Gotchas: "Any new hidden page needs its own hand-written spec"). So this
// file is the page's only cover: a check left out here is a check nobody
// runs. It also pins the hidden status itself, from the build output, so a
// later edit cannot quietly pull the page into the sitemap, the search
// index or the nav before the owner launches it.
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
// THE NUMBERS. Tests are numbered and named 1 to 32 in a fixed order,
// and comments refer to them by number. The strings written out here are
// of three kinds. The page's own: its headings, intro, the legend's fixed
// rows, scope note, readout hints, moves line, the "No. " and "Yes. " it
// puts before a name, its accessible names and its frontmatter. Facts of
// the opening shifts. And some of the engine's sentences, pinned on purpose
// where a test is about what a reader sees: the act button's "Name the
// problem first", "Stop at 105" and "Split the trunk past ...", two name
// buttons' words, the list headings, the openings "Found it. " and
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

const URL_PATH = '/simulators/network-fault-isolation.html';
const SLUG     = 'network-fault-isolation';
const ROOT     = path.join(__dirname, '..');
const SITE     = path.join(ROOT, '_site');
const SOURCE   = path.join(ROOT, 'html', 'simulators', SLUG + '.html');
const BUILT    = path.join(SITE, 'simulators', SLUG + '.html');
const ENGINE   = path.join(ROOT, 'html', 'scripts', 'network-isolation-engine.js');

const NI = vm.runInNewContext(fs.readFileSync(ENGINE, 'utf8') + '\n; NetworkIsolation;', {});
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

// The strings the page owns, and its hidden-page frontmatter, written out
// so the page is held to them, not to itself.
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
const FRONTMATTER = [
    'title: Network Fault Isolation — controlsfreak.dev',
    'description: A made-up building with one router, three MS/TP trunks and two IP runs. Read the offline list ' +
        'against the drawings, name the problem, then go and find it.',
    'nav: simulators',
    'noindex: true',
    'eleventyExcludeFromCollections: true',
].join('\n');
const HIDDEN_COMMENT = "{# HIDDEN: noindex, no canonical, excluded from collections. Do not add to tests/pages.js. Launch is the owner's call. #}";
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
const PAGE_ENGINE_MEMBERS = ['BUILDING', 'LEVELS', 'OPENING', 'act', 'againText', 'describe', 'name', 'newShift',
    'nextCall', 'nextShift', 'notes', 'printText', 'view'];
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
// as `const NI = window.NetworkIsolation;`, and every other NI must be a
// member access, NI.name. Anything else (NI['read'], an alias such as
// `= NI`, a destructuring from NI, NI passed along) is reported as bad,
// since it could reach a member the list below never sees.
function engineUses(script) {
    const code = codeOnly(script);
    const bad = [];
    const members = new Set();
    let uses = 0;
    const globals = (code.match(/NetworkIsolation/g) || []).length;
    const bind = /\bconst NI = window\.NetworkIsolation;/.exec(code);
    if (globals !== 1 || !bind) bad.push('the engine global is named ' + globals + ' times, not once as const NI = window.NetworkIsolation;');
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
    // The site font swaps in after load and reflows the page (the nav
    // grows): every geometry read waits for it.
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
        (n.state === 'wrong' ? 'No. ' : n.state === 'right' ? 'Yes. ' : '') + n.label,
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
// start with one row a drawing it offers: one at Level 1, four after.
async function expectLegend(page, level, off, where) {
    const lg = await readLegend(page);
    const prints = PRINTS_OF[level].map((id) => 'nfi-lg-' + id);
    if (level !== 3) {
        expect(lg.ids, where + ': the legend rows').toEqual(prints.concat(['nfi-lg-states']));
        expect(lg.states, where + ': the fixed row').toEqual({ text: LEGEND_L1, swatches: 1, hatch: 1, flake: 0, suspect: 0, bars: 0,
            silent: true, on: off, shown: true });
        expect(lg.split, where + ': no second fixed row').toBeNull();
        expect(lg.flakyInk, where + ': no flaky swatch anywhere in the legend').toBe(0);
        expect(lg.text, where + ': no flaky words in the legend').not.toMatch(/flaky|Dotted|Dashed|split/i);
    } else {
        expect(lg.ids, where + ': the legend rows').toEqual(prints.concat(['nfi-lg-states', 'nfi-lg-split']));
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
// Level 3 with a split open: six rows, every swatch inside its cell, and
// every row's words starting at one x, past the cell.
async function expectOneLegendColumn(page, where) {
    const rows = await legendColumn(page);
    expect(rows.map((r) => r.id), where + ': the legend rows').toEqual(PRINT_IDS.map((id) => 'nfi-lg-' + id).concat(['nfi-lg-states', 'nfi-lg-split']));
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
            if (el.closest('[hidden], .skip-link, .palette, .nav-menu, .schematic-bg, .sr-only, .nfi-defs')) continue;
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
    expect(b.map((x) => x.id), where).toEqual(['nfi-level-1', 'nfi-level-2', 'nfi-level-3']);
    for (const x of b) {
        expect(x.clipped, where + ': ' + x.text + ' clipped').toBe(false);
        expect(x.lines, where + ': ' + x.text + ' on one line').toBe(1);
        expect(x.left >= 0 && x.right <= x.vw, where + ': ' + x.text + ' inside the window').toBe(true);
        expect(Math.abs(x.left - x.groupLeft) <= 0.5 && Math.abs(x.right - x.groupRight) <= 0.5, where + ': ' + x.text + ' the full width').toBe(true);
    }
    expect(b[1].top, where + ': stacked').toBeGreaterThanOrEqual(b[0].bottom);
    expect(b[2].top, where + ': stacked').toBeGreaterThanOrEqual(b[1].bottom);
    return b;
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
                ink0.a *= parseFloat(tcs.fillOpacity) * parseFloat(tcs.opacity);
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
        return {
            theme: document.documentElement.getAttribute('data-theme'),
            sanity: ratio({ r: 255, g: 255, b: 255, a: 1 }, { r: 0, g: 0, b: 0, a: 1 }),
            rows,
            draw,
        };
    });
}

function walkHtml(dir) {
    const out = [];
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) out.push(...walkHtml(p));
        else if (e.name.endsWith('.html')) out.push(p);
    }
    return out;
}

// ══════════════════════════════════════════════════════════════════════
test.describe('network fault isolation: the hidden page, against its engine', () => {

    test('1 hidden in the built page', () => {
        expect(fs.existsSync(BUILT), 'the page is built').toBe(true);
        const html = fs.readFileSync(BUILT, 'utf8');
        expect(html).toContain('<meta name="robots" content="noindex">');
        expect(html).not.toContain('rel="canonical"');
        expect(html).not.toContain('og:url');
        expect(html).not.toContain('application/ld+json');
    });

    test('2 hidden in the source', () => {
        const fm = /^---\n([\s\S]*?)\n---\n/.exec(SOURCE_TEXT);
        expect(fm, 'the source opens with frontmatter').not.toBeNull();
        expect(fm[1], 'the frontmatter is exactly the hidden page\'s, as written out above').toBe(FRONTMATTER);
        // The description guard never sees an excluded page, so 140 to 160
        // is held here.
        const desc = /^description: (.*)$/m.exec(fm[1])[1];
        expect(desc.length).toBeGreaterThanOrEqual(140);
        expect(desc.length).toBeLessThanOrEqual(160);
        // The HIDDEN comment at the top of the content block.
        const content = SOURCE_TEXT.split('{% block content %}')[1];
        expect(content.trimStart().startsWith(HIDDEN_COMMENT), 'the HIDDEN comment opens the content block').toBe(true);
    });

    test('3 hidden everywhere else', () => {
        const sitemap = fs.readFileSync(path.join(SITE, 'sitemap.xml'), 'utf8');
        expect(sitemap, 'sanity: the sitemap lists the simulators').toContain('/simulators/staging-sequencer');
        expect(sitemap).not.toContain(SLUG);

        const index = JSON.parse(fs.readFileSync(path.join(SITE, 'search-index.json'), 'utf8'));
        const urls = index.map((e) => e.url);
        expect(urls, 'sanity: the search index lists the simulators').toContain('/simulators/staging-sequencer.html');
        expect(urls.filter((u) => u.includes(SLUG))).toEqual([]);
        expect(JSON.stringify(index)).not.toContain(SLUG);

        const pages = walkHtml(SITE);
        expect(pages.length, 'sanity: the build has pages').toBeGreaterThan(100);
        const linking = [];
        let others = 0;
        for (const p of pages) {
            if (p === BUILT) continue;
            others += 1;
            const html = fs.readFileSync(p, 'utf8');
            if (html.includes(SLUG)) linking.push(path.relative(SITE, p));
        }
        expect(others).toBe(pages.length - 1);
        expect(linking, 'no other built page names the page, in an href, a nav menu or anywhere').toEqual([]);

        const landing = fs.readFileSync(path.join(SITE, 'simulators', 'index.html'), 'utf8');
        expect(landing, 'sanity: the landing lists a simulator').toContain('/simulators/staging-sequencer.html');
        expect(landing).not.toContain(SLUG);
        // No entry in the shared manifest: the omission is correct and must
        // not be "fixed".
        const PAGES = require('./pages');
        expect(PAGES.length).toBeGreaterThan(100);
        expect(PAGES.filter((p) => p.url.includes(SLUG))).toEqual([]);
    });

    test('4 loads', async ({ page }) => {
        const { response, errors } = await open(page);
        expect(response.status()).toBe(200);
        await expect(page).toHaveTitle('Network Fault Isolation — controlsfreak.dev');
        await expect(page.locator('h1')).toHaveCount(1);
        await expect(page.locator('h1.tool-card-title')).toHaveText('Network Fault Isolation');
        await expect(page.locator('.section-label')).toHaveText('Simulators · Network Fault Isolation');
        await expect(page.locator('main#main')).toHaveCount(1);
        expect(await page.evaluate(() => typeof window.NetworkIsolation === 'object' &&
            typeof window.NetworkIsolation.view === 'function' && window.NetworkIsolation.OPENING[1] === 9)).toBe(true);
        const active = page.locator('.site-nav a.active');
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
                const navBottom = r(document.querySelector('.site-nav')).bottom;
                const H = innerHeight;
                const W = innerWidth;
                const within = (el) => { const b = r(el); return b.width > 0 && b.top >= navBottom - 0.5 && b.bottom <= H + 0.5 && b.left >= -0.5 && b.right <= W + 0.5; };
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

        // Every device button sits on its box in the drawing, within 1px.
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
        expect(measured).toBe(48);
        expect(off).toEqual([]);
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
        await expect(page.getByRole('group', { name: 'Level', exact: true }).getByRole('button')).toHaveCount(3);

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
        await expect(names).toHaveCount(4);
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
        expect(await floor('.nfi-level-btn')).toBe(3);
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
        expect(await floor('.nfi-name')).toBe(4);
        expect(measured).toBe(3 + 6 + 2 + 2 + 2 + 5 + 48 + 5 + 4);
        await context.close();
    });

    test('25 contrast, both themes', async ({ page }) => {
        test.setTimeout(120_000);
        for (const theme of ['dark', 'light']) {
            const { m, errors } = await open(page, { theme, width: 1440 });
            const failures = [];
            const seenClasses = new Set();
            let rows = 0;
            let drawn = 0;
            let washed = 0;
            const take = async (state) => {
                const s = await contrastSweep(page);
                expect(s.theme, state).toBe(theme);
                expect(s.sanity).toBeCloseTo(21, 5);
                expect(s.rows.length, state + ': text measured').toBeGreaterThan(40);
                expect(s.draw.length, state + ': drawing words measured').toBeGreaterThanOrEqual(92 + 4);
                for (const row of s.rows) {
                    rows += 1;
                    seenClasses.add(row.cls);
                    if (!(row.ratio >= 4.5)) failures.push(`${theme} ${state}: ${row.what} ${row.ratio}:1 (${row.ink} on ${row.backdrop}, ${row.px}px)`);
                }
                for (const row of s.draw) {
                    drawn += 1;
                    if (row.washed) washed += 1;
                    if (!(row.ratio >= 4.5)) failures.push(`${theme} ${state}: ${row.what} ${row.ratio}:1 (${row.ink} on ${row.backdrop})`);
                }
            };
            await take('opening');
            await stopAt(page, m, '308');
            await take('after a miss');
            await stopAt(page, m, '111');
            await take('after a find');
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
            expect(failures).toEqual([]);
            expect(rows).toBeGreaterThan(300);
            expect(drawn).toBeGreaterThan(600);
            expect(washed, 'washed words were measured').toBeGreaterThan(20);
            for (const cls of ['nfi-level-btn', 'nfi-level-text', 'nfi-eyebrow', 'nfi-job-text', 'nfi-name', 'nfi-tab',
                'nfi-readout b', 'nfi-st-offline', 'nfi-act', 'nfi-next', 'nfi-result', 'nfi-moves', 'nfi-chip-off-text span',
                'nfi-offl li', 'nfi-offl span', 'nfi-flak li', 'nfi-flak span', 'nfi-rules li', 'nfi-notes li',
                'nfi-score-list li', 'nfi-lg-states span', 'nfi-lg-split span', 'nfi-onl', 'nfi-shift', 'nfi-shift-btn', 'ref-note',
                'page-intro', 'nfi-hint', 'nfi-mid']) {
                expect([...seenClasses], `${theme}: the sweep should have measured .${cls}`).toContain(cls);
            }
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
            const hide = ['#nfi-level-1', '#nfi-level-2', '#nfi-level-3', '.nfi-tab', '.nfi-chip', '#nfi-act', '#nfi-next', '#nfi-new', '#nfi-again'];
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
        expect(SOURCE_TEXT).not.toContain('-fill)');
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
        // display only alongside a [hidden] rule, and hidden really hides it.
        const content = SOURCE_TEXT.split('{% block content %}')[1].split('{% endblock %}')[0];
        const toggled = new Set();
        for (const mm of content.matchAll(/<[a-z0-9]+\s[^>]*\bhidden(?=[\s>])[^>]*>/g)) {
            const id = /\bid="([^"]+)"/.exec(mm[0]);
            if (id) toggled.add(id[1]);
        }
        for (const mm of INLINE_SCRIPT.matchAll(/\$\('(nfi-[a-z0-9-]+)'\)\.hidden\s*=/g)) toggled.add(mm[1]);
        if (/\$\('nfi-devs-' \+ lower\(\w+\)\)\.hidden\s*=/.test(INLINE_SCRIPT)) LEVEL_IDS.forEach((L) => toggled.add('nfi-devs-' + lower(L)));
        expect([...toggled].sort()).toEqual(['nfi-devs-b', 'nfi-devs-f1', 'nfi-devs-f2', 'nfi-devs-f3', 'nfi-devs-r',
            'nfi-flak', 'nfi-flak-hd', 'nfi-names', 'nfi-offl', 'nfi-view-all', 'nfi-view-lvl']);
        const hides = await page.evaluate((list) => list.map((id) => {
            const el = document.getElementById(id);
            const was = el.hidden;
            el.hidden = true;
            const display = getComputedStyle(el).display;
            el.hidden = was;
            return [id, display, Array.from(el.classList)];
        }), [...toggled]);
        for (const [id, display] of hides) expect(display, '#' + id + ' hidden').toBe('none');
        // And in the source: a class that sets display carries its [hidden] rule.
        const rules = [];
        for (const mm of STYLE_BLOCK.matchAll(/([^{}]+)\{([^{}]*)\}/g)) rules.push({ sel: mm[1].trim(), body: mm[2] });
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
        const levelWords = NI.LEVELS.flatMap((row) => [row.title, row.button, row.intro, row.chip, ...row.rules]);
        expect(levelWords.filter((t) => COUNTED.test(t))).toEqual([]);
        await expect(page.locator('.nfi-level-btn')).toHaveCount(NI.LEVELS.length);

        // A device's place on both drawings comes from its wing, row and
        // col, and a line's stops from the engine's routes, never from a
        // room number: the rooms were renumbered (odd north, even south)
        // with nothing on either drawing moving, and a number must never
        // drive geometry again.
        expect(INLINE_SCRIPT).not.toMatch(/%\s*100\b/);
        expect(INLINE_SCRIPT).not.toMatch(/Number\(\s*d\.id\s*\)/);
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
});
