// The Controller Wiring simulator, driven on the built page
// (/simulators/controller-wiring.html): what a visitor sees and can do on
// the bench. smoke.spec.js, responsive.spec.js and contrast-sweep.spec.js
// load and sweep the page with every other page, on the empty bench it opens
// on; tests/wiring-engine.spec.js holds the solver, tests/cw-program-host.spec.js
// the program and the room, tests/cw-wire-router.spec.js the wires' paths.
//
// The page's clock is Playwright's: install() before goto, then pauseAt(), so
// runFor() is the only thing that moves it and every timer the page sets
// fires when the test says. The page's own tick is 500 ms.

const fs = require('fs');
const path = require('path');
const { test, expect } = require('@playwright/test');
const { SAMPLES, wire } = require('./cw-samples');
const { wiresTogether } = require('./cw-wires-together');

const URL_PATH = '/simulators/controller-wiring.html';
const FIXED = Date.parse('2026-12-20T12:00:00Z');
const ROOT = path.join(__dirname, '..');
const source = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const PAGE_SRC = 'html/simulators/controller-wiring.html';
const SCRIPT_SRC = ['html/scripts/cw-program-host.js', 'html/scripts/cw-wire-router.js'];

const TICK = '✓ All landings check out — nothing faulted.';
const INVITE = 'Drop a transformer and a sensor, then wire them up. Faults show here.';
const MISSING = 'No electrical fault found. The program is missing a point: see the PROGRAMMED FOR card.';
const FAN_FED = 'Fan: a fan contactor runs even with BO1 and BO2 both OFF. Neither output is switching it.';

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
const PARTS = {
    pick: '.cw-pick', bench: '#cw-canvas', head: '.cw-head', title: '.cw-title', tag: '.cw-head .tool-tag',
    job: '#cw-job', status: '#cw-status', faults: '#cw-faults', strip: '#wk-status',
};
async function parts(page) {
    const found = {};
    for (const k of Object.keys(PARTS)) [found[k]] = await boxes(page, PARTS[k]);
    return found;
}

// codebase-issues #293. A blown fuse flashes its lamp: fireBlownFuse adds
// cw-fuse-flash and its own timer takes it off. The clock paints the panel
// every 500 ms, so paints land inside the flash. A paint must leave the flash
// class for its own timer.
test('the blown-fuse flash outlives the paints inside it, and its own timer still ends it (#293)', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    const led = page.locator('#cw-fuse .led');
    const tag = page.locator('#cw-fuse .tag');
    const classes = () => led.evaluate((el) => Array.from(el.classList).sort());
    expect(await classes(), 'at load the lamp runs').toEqual(['led', 'led--run']);
    await expect(tag).toHaveText('FUSE OK');

    await load(page, 'ahu');
    const before = await cap(page, 'act010').textContent();
    await page.clock.runFor(1000);
    expect(await cap(page, 'act010').textContent(), 'sanity: the clock paints').not.toBe(before);

    await load(page, 'broken-fuse');
    expect(await classes(), 'the short blows the fuse, and the lamp flashes').toEqual(['cw-fuse-flash', 'cw-fuse-led--blown', 'led']);
    await expect(tag).toHaveText('FUSE BLOWN');
    await page.clock.runFor(1000);
    expect(await classes(), 'after two paints inside the flash: still flashing').toEqual(['cw-fuse-flash', 'cw-fuse-led--blown', 'led']);
    await page.clock.runFor(700);
    expect(await classes(), 'the flash ends on its own timer').toEqual(['cw-fuse-led--blown', 'led']);
    await page.clock.runFor(2500);
    expect(await classes(), 'later paints leave the blown lamp as it was').toEqual(['cw-fuse-led--blown', 'led']);

    await page.click('#cw-clear');
    expect(await classes(), 'cleared: the lamp runs').toEqual(['led', 'led--run']);
    await expect(tag).toHaveText('FUSE OK');
    expect(errors).toEqual([]);
});

// content-audit #105. The BACnet MS/TP lesson says of this simulator that
// "its NET terminals are greyed out". The page does that from the engine's
// `disabled` flag: the terminal gets cw-term--disabled, which draws it at
// reduced opacity, and no pin, so nothing can be wired to it.
test('the Network group\'s terminals are greyed out and carry no pin (content-audit #105)', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL_PATH);
    const rows = await page.evaluate(() => Array.from(document.querySelectorAll('.cw-term')).map((row) => ({
        term: row.querySelector('.cw-term-label').textContent,
        group: row.closest('.cw-group').querySelector('.cw-group-label').textContent,
        disabled: row.classList.contains('cw-term--disabled'),
        opacity: parseFloat(getComputedStyle(row).opacity),
        pins: row.querySelectorAll('.cw-pin').length,
        shown: row.getClientRects().length > 0,
    })));
    const net = rows.filter((r) => r.group === 'Network');
    const live = rows.filter((r) => r.group !== 'Network');
    expect(net.map((r) => r.term), 'the Network group\'s terminals').toEqual(['NET+', 'NET−', 'REF']);
    expect(live.length, 'sanity: the other groups have terminals').toBeGreaterThan(0);
    for (const r of live) {
        expect([r.disabled, r.opacity, r.pins], 'terminal ' + r.term + ' is live, at full opacity, with one pin').toEqual([false, 1, 1]);
    }
    for (const r of net) {
        expect(r.shown, r.term + ' is on screen').toBe(true);
        expect(r.disabled, r.term + ' is disabled').toBe(true);
        expect(r.opacity, r.term + ' is greyed (drawn at reduced opacity)').toBeLessThan(1);
        expect(r.pins, r.term + ' has no pin to wire').toBe(0);
    }
    expect(errors).toEqual([]);
});

// ── what the page opens on, and the words it does not have ──────────

test('the page opens on an empty bench that invites a first device', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    expect(await listed(page)).toBe('Pick a panel');
    await expect(page.locator('#cw-status')).toHaveText('Empty panel — add a 24 VAC transformer and land it on 24V~ / 24COM to start.');
    expect(await faults(page), 'an invitation, a neutral edge, no count').toEqual({ head: 'Faults', edge: ['off'], lines: [INVITE] });
    await expect(page.locator('#cw-fuse .led')).toHaveClass('led led--run');
    await expect(page.locator('#cw-ready, #cw-kill, #cw-keys-note, #cw-meter, #cw-panel optgroup')).toHaveCount(0);
    expect(errors).toEqual([]);
});

// Words that would promise or hint at something the page does not have. Each
// is whole: it may not touch a letter, a digit, an underscore or a hyphen.
const GONE = new RegExp('(?<![\\w-])(?:' + ['mock-up', 'does nothing yet', 'job', 'commissioning', 'ready',
    'kill power', 'level', 'meter', 'layout test', 'free bench', 'no check yet', 'check\\s+\\d+'].join('|') + ')(?![\\w-])', 'i');

// Left out of the scan below: the host's JOBS literal, which
// tests/cw-jobs.spec.js reads (this page paints AHU-1's rows and NOW lines out
// of it), and the error for a job that does not exist.
const JOBS_LITERAL = /\n {4}const JOBS = deepFreeze\(\{[\s\S]*?\n {4}\}\);/;
const NO_SUCH_JOB = 'no such job: ';

// Every string literal of a script, comments left out.
function literals(js) {
    const found = [];
    for (let i = 0; i < js.length; i++) {
        const two = js.slice(i, i + 2);
        if (two === '//') i = js.indexOf('\n', i);
        else if (two === '/*') i = js.indexOf('*/', i) + 1;
        else if ('\'"`'.includes(js[i])) {
            let end = i + 1;
            while (js[end] !== js[i]) end += js[end] === '\\' ? 2 : 1;
            found.push(js.slice(i + 1, end));
            i = end;
        }
    }
    return found;
}

// What the page says, seen or spoken: each piece of text in main, the pieces
// run together (a phrase can cross an element), and the labels and titles.
const saidOn = (page) => page.evaluate(() => {
    const main = document.querySelector('main');
    const walk = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
    const text = [];
    while (walk.nextNode()) if (walk.currentNode.nodeValue.trim()) text.push(walk.currentNode.nodeValue.trim());
    const spoken = Array.from(main.querySelectorAll('[aria-label], [title]'),
        (el) => [el.getAttribute('aria-label'), el.getAttribute('title')]).flat().filter(Boolean);
    return [...text, text.join(' ').replace(/\s+/g, ' '), ...spoken, document.title,
        document.querySelector('meta[name="description"]').content];
});

test('the page hints at nothing it does not have, seen or spoken, in any state', async ({ page }) => {
    for (const miss of ['already', 'cw-job', 'cw-meter', 'All landings check out']) expect(miss).not.toMatch(GONE);
    for (const hit of ['Kill power', 'Job: AHU-1', 'Check 3: passed', 'a meter.']) expect(hit).toMatch(GONE);

    const errors = watchErrors(page);
    await open(page);
    const look = async (when) => {
        const said = await saidOn(page);
        expect(said.length, 'sanity: the page has text').toBeGreaterThan(50);
        expect.soft(said.filter((s) => GONE.test(s)).map((s) => s.slice(0, 160)), when).toEqual([]);
    };
    await look('at load');
    for (const key of Object.keys(SAMPLES)) {
        await load(page, key);
        await look(key);
        await page.clock.runFor(12000);          // the program's own sentences
        await look(key + ', running');
    }
    await load(page, 'broken-fuse');
    await expect(page.locator('#cw-fuse .tag')).toHaveText('FUSE BLOWN');
    await look('a blown fuse');
    await load(page, 'safeties');
    await card(page, 'lowLimit').getByRole('button', { name: 'TRIP' }).click();
    await expect(page.locator('#cw-status')).toContainText('in alarm');
    await look('a trip');
    await page.click('#cw-clear');
    await look('Clear');

    // Sentences written at run time that none of the above printed.
    const inline = source(PAGE_SRC).split('<script>').pop().split('</script>')[0];
    const strings = { page: literals(inline) };
    for (const rel of SCRIPT_SRC) strings[rel] = literals(source(rel).replace(JOBS_LITERAL, ''));
    expect(source(SCRIPT_SRC[0]).split(JOBS_LITERAL).length, 'sanity: the host\'s jobs are found once').toBe(2);
    expect(strings[SCRIPT_SRC[0]], 'sanity: the error is still there to leave out').toContain(NO_SUCH_JOB);
    strings[SCRIPT_SRC[0]] = strings[SCRIPT_SRC[0]].filter((s) => s !== NO_SUCH_JOB);
    expect(strings.page, 'sanity: the script is read to its last sentence').toContain(
        'Empty panel — add a 24 VAC transformer and land it on 24V~ / 24COM to start.');
    expect(strings[SCRIPT_SRC[0]], 'sanity: the host\'s sentences are read').toContain('Neither output is switching it.');
    for (const k of Object.keys(strings)) expect.soft(strings[k].filter((s) => GONE.test(s)), 'strings of ' + k).toEqual([]);
    expect(errors).toEqual([]);
});

// ── wiring, samples, faults ─────────────────────────────────────────

test('power comes on as the transformer is wired, with no key to press', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    const xfmr = await add(page, 'xfmr');
    const therm = await add(page, 'therm10k');
    await land(page, [therm, 'l1'], ['ctlr', 'ui1']);
    await land(page, [therm, 'l2'], ['ctlr', 'com-a']);
    await land(page, [xfmr, 'hot'], ['ctlr', '24v']);
    await expect(readout(page, 'ui1'), 'one transformer leg: no power yet').toHaveText('———');
    await land(page, [xfmr, 'com'], ['ctlr', '24com']);
    await expect(readout(page, 'ui1')).toHaveText(/^\d+\.\d°F$/);
    await expect(page.locator('.cw-wire')).toHaveCount(4);
    expect(errors).toEqual([]);
});

test('each sample panel loads to its own state, and Clear empties the bench', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    expect(await page.locator('#cw-panel option').allTextContents()).toEqual([
        'Pick a panel', 'AHU: sensor · damper · fan', '4-20 mA loop + status', 'Safeties: low limit · duct smoke',
        'Broken: blown fuse', 'Broken: dead sensor', 'Broken: room won\'t cool']);
    for (const key of ['ahu', 'loop', 'safeties']) {
        await load(page, key);
        expect(await faults(page), key).toEqual({ head: 'Faults', edge: [], lines: [TICK] });
        await expect(page.locator('#cw-fuse .tag'), key).toHaveText('FUSE OK');
        await expect(page.locator('#cw-status')).toContainText('Loaded: ' + await listed(page) + '. Trace it');
    }
    await load(page, 'broken-fuse');
    await expect(page.locator('#cw-fuse .tag')).toHaveText('FUSE BLOWN');
    expect(await faults(page)).toEqual({ head: 'Faults (1)', edge: ['bad'],
        lines: ['Dead short across the transformer — 24V~ tied straight to COM. The fuse blows.'] });
    await load(page, 'broken-sensor');
    expect(await faults(page)).toEqual({ head: 'Faults (1)', edge: ['bad'],
        lines: ['UI1: thermistor return not landed on COM — open circuit, reads full-scale cold.'] });
    await load(page, 'broken-cool');
    expect(await faults(page)).toEqual({ head: 'Faults', edge: [], lines: [MISSING] });
    await expect(page.locator('[data-point="ao1"]')).toHaveText('nothing landed');
    await page.click('#cw-clear');
    expect(await listed(page)).toBe('Pick a panel');
    expect(await faults(page)).toEqual({ head: 'Faults', edge: ['off'], lines: [INVITE] });
    await expect(page.locator('.cw-dev, .cw-wire')).toHaveCount(0);
    expect(errors).toEqual([]);
});

test('the list lets go of a sample once its wiring changes, so the same one can be picked again', async ({ page }) => {
    await open(page);
    await load(page, 'broken-fuse');
    expect(await listed(page)).toBe('Broken: blown fuse');
    await pin(page, 'p0-xfmr', 'hot').focus();
    await page.keyboard.press('Delete');         // the short was landed there last
    await expect(page.locator('#cw-fuse .tag')).toHaveText('FUSE OK');
    expect(await listed(page), 'a wire lifted').toBe('Pick a panel');
    await load(page, 'broken-fuse');
    await expect(page.locator('#cw-fuse .tag')).toHaveText('FUSE BLOWN');
    await add(page, 'dryContact');
    expect(await listed(page), 'a device added').toBe('Pick a panel');
    await load(page, 'ahu');
    await page.selectOption('.cw-mode[data-ui="ui2"]', 'v');
    expect(await listed(page), 'an input type changed').toBe('Pick a panel');

    // Keys that leave the wiring alone leave the name.
    const name = 'Safeties: low limit · duct smoke';
    await load(page, 'safeties');
    await card(page, 'lowLimit').getByRole('button', { name: 'TRIP' }).click();
    expect(await listed(page), 'a trip').toBe(name);
    await page.click('[data-hand-key="bo1"]');
    expect(await listed(page), 'a HAND key').toBe(name);
});

test('a safety in alarm stops the fan and the damper and is not counted as a fault', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await load(page, 'safeties');
    await page.clock.runFor(12000);
    await expect(cap(page, 'relayFan'), 'the fan was running').toHaveText('fan RUNNING');
    await expect(cap(page, 'act010')).toHaveText(/^damper \d+% open$/);
    const stat = card(page, 'lowLimit');
    const words = () => stat.locator('.cw-set-state').allTextContents();
    expect(await words()).toEqual(['CLOSED', 'CLOSED']);

    await stat.getByRole('button', { name: 'TRIP' }).click();
    expect(await faults(page), 'one alarm line, no count, an amber edge').toEqual({ head: 'Faults', edge: ['warn'],
        lines: ['LOW LIMIT STAT in alarm: contacts 1-2 open, contacts 3-4 open.'] });
    await expect(readout(page, 'bi1')).toHaveText('OPEN');
    await expect(readout(page, 'bi2'), 'the other safety is normal').toHaveText('CLOSED');
    expect(await words()).toEqual(['OPEN', 'OPEN']);
    await expect(cap(page, 'relayFan')).toHaveText('fan stopped');
    await expect(cap(page, 'act010')).toHaveText('no power: fail position');

    await stat.getByRole('button', { name: 'RESET' }).click();
    expect(await faults(page)).toEqual({ head: 'Faults', edge: [], lines: [TICK] });
    await expect(readout(page, 'bi1')).toHaveText('CLOSED');
    expect(await words()).toEqual(['CLOSED', 'CLOSED']);
    await page.clock.runFor(12000);
    await expect(cap(page, 'relayFan')).toHaveText('fan RUNNING');
    await expect(cap(page, 'act010')).toHaveText(/^damper \d+% open$/);
    expect(errors).toEqual([]);
});

test('a fan no output switches is listed, and stays listed whatever the outputs do', async ({ page }) => {
    await open(page);
    await load(page, 'ahu');
    const fan = await add(page, 'relayFan');
    await land(page, [fan, 'l1'], ['p0-xfmr', 'hot']);
    await land(page, [fan, 'l2'], ['p0-xfmr', 'com']);
    const want = { head: 'Faults (1)', edge: ['bad'], lines: [FAN_FED] };
    await expect(cardOf(page, fan).locator('[data-cap]')).toHaveText('fan RUNNING');
    expect(await faults(page)).toEqual(want);
    await page.click('.cw-bo-toggle[data-bo="bo1"]');
    await expect(readout(page, 'bo1')).toHaveText('ON');
    expect(await faults(page), 'BO1 ON by hand').toEqual(want);
    for (let i = 1; i <= 3; i++) {
        await page.clock.runFor(500);
        expect(await faults(page), 'tick ' + i).toEqual(want);
    }
});

// ── the program, with and without its sheet ─────────────────────────

test('the program card says what the controller is doing, and the outputs work by hand, with the sheet shut', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    const sheet = page.locator('#cw-sheet');
    await expect(sheet).toBeHidden();
    await load(page, 'ahu');
    const now = page.locator('#cw-now p');
    await expect(now).toHaveText(['Calling for cooling.', 'Fan told OFF. Starts in 10 s.', 'Damper told 100 %.']);
    await page.clock.runFor(12000);
    await expect(now.nth(1)).toHaveText('Fan told ON.');
    await expect(page.locator('#cw-job-points li b')).toHaveText(['UI1', 'AO1', 'BO1']);
    await expect(page.locator('#cw-job-points [data-point]')).toHaveText([/^\d+\.\d°F$/, 'landed', 'landed']);

    const hand = page.locator('[data-hand-key="bo1"]');
    const status = page.locator('#cw-status');
    await expect(hand).toHaveText('AUTO');
    await hand.click();
    await expect(hand).toHaveText('HAND');
    await expect(hand).toHaveAttribute('aria-label', 'BO1 fan: HAND. Press for AUTO.');
    await expect(status).toHaveText('BO1 in HAND, ON.');
    await page.click('.cw-bo-toggle[data-bo="bo1"]');
    await expect(cap(page, 'relayFan')).toHaveText('fan stopped');
    await hand.click();
    await expect(status).toHaveText('BO1 back to AUTO.');
    await expect(cap(page, 'relayFan')).toHaveText('fan RUNNING');

    await page.locator('.cw-ao-slider[data-ao="ao2"]').fill('40');
    await expect(readout(page, 'ao2')).toHaveText('40%');
    await page.click('.cw-bo-toggle[data-bo="bo2"]');
    await expect(readout(page, 'bo2')).toHaveText('ON');
    await expect(sheet).toBeHidden();
    expect(errors).toEqual([]);
});

test('Show the program opens the sheet clear of the frame\'s strips, and Hide gives the focus back', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await load(page, 'ahu');
    const key = page.locator('#cw-sheet-key');
    await expect(key).toHaveAttribute('aria-expanded', 'false');
    await key.click();
    const bar = page.locator('#cw-sheet-bar');
    await expect(page.locator('#cw-sheet')).toBeVisible();
    await expect(page.locator('#cw-sheet .fbe-block')).toHaveCount(15);
    await expect(key).toHaveAttribute('aria-expanded', 'true');
    await expect(bar).toBeFocused();
    // The page scrolls to the bar smoothly: read it once it has stopped.
    let last = null;
    await expect.poll(async () => {
        const at = await bar.evaluate((el) => el.getBoundingClientRect().top);
        const still = at === last;
        last = at;
        return still;
    }, { intervals: [200] }).toBe(true);
    const where = await bar.evaluate((el) => ({
        top: el.getBoundingClientRect().top,
        nav: parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')),
        scrolled: window.scrollY, high: window.innerHeight,
    }));
    expect(where.scrolled, 'sanity: the page scrolled').toBeGreaterThan(0);
    expect(where.nav, 'sanity: --nav-h is a length').toBeGreaterThan(0);
    expect(where.top, 'the bar is below the strips').toBeGreaterThanOrEqual(where.nav);
    expect(where.top, 'and near the top of the page').toBeLessThan(where.high / 2);

    await page.click('#cw-sheet-hide');
    await expect(page.locator('#cw-sheet')).toBeHidden();
    await expect(key).toHaveAttribute('aria-expanded', 'false');
    await expect(key).toBeFocused();
    // The frame's own margin does this (CLAUDE.md, deep links): the page sets none.
    expect(source(PAGE_SRC)).not.toMatch(/scroll-margin/);
    expect(errors).toEqual([]);
});

// ── rails and cards ─────────────────────────────────────────────────

test('the first upper card moves nothing, and the upper rail runs and fills like the lower one', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await add(page, 'xfmr');
    const read = () => page.evaluate(() => {
        const box = (sel) => document.querySelector(sel).getBoundingClientRect();
        const painted = (sel) => box(sel).right - parseFloat(getComputedStyle(document.querySelector(sel), '::before').right);
        return {
            still: [box('.cw-controller').top, box('#cw-rail-bottom .cw-dev').top],
            tall: box('#cw-rail-top').height, right: box('#cw-rail-top').right,
            paint: [painted('#cw-rail-top'), painted('#cw-rail-bottom')],
        };
    });
    const empty = await read();
    expect(empty.tall, 'the upper rail, empty').toBeGreaterThanOrEqual(126);
    expect(empty.paint[0], 'both rails are painted to one end').toBe(empty.paint[1]);
    const smoke = cardOf(page, await add(page, 'ductSmoke'));
    expect((await read()).still, 'controller and lower card, once an upper card has landed').toEqual(empty.still);

    await smoke.focus();
    await page.keyboard.press('End');
    const end = await smoke.boundingBox();
    expect(Math.abs(end.x + end.width - empty.right), 'End takes a card to the end of the rail').toBeLessThanOrEqual(1);
    expect(overlaps(await boxes(page, '.cw-dev'))).toEqual([]);

    const upper = page.locator('#cw-rail-top .cw-dev');
    for (const type of ['therm10k', 'xmtr010', 'xmtr420', 'dryContact', 'lowLimit']) {
        await add(page, type);
        expect(overlaps(await boxes(page, '.cw-dev')), type).toEqual([]);
    }
    await expect(upper, 'six cards fit').toHaveCount(6);
    await page.click('[data-device="therm10k"]');
    await expect(page.locator('#cw-status')).toHaveText('The upper rail is full. Nothing added.');
    await expect(upper).toHaveCount(6);
    expect(errors).toEqual([]);
});

test('a device added to a sample panel lands clear of every card', async ({ page }) => {
    await open(page);
    for (const key of Object.keys(SAMPLES)) {
        await load(page, key);
        await add(page, 'therm10k');
        await add(page, 'xfmr');
        await expect(page.locator('.cw-dev'), key).toHaveCount(SAMPLES[key].devices.length + 2);
        expect(overlaps(await boxes(page, '.cw-dev')), key).toEqual([]);
    }
});

test('adding a device lets go of a half-made wire', async ({ page }) => {
    await open(page);
    const xfmr = await add(page, 'xfmr');
    const marked = page.locator('.cw-pin--pending');
    for (const [node, term] of [[xfmr, 'hot'], ['ctlr', '24v']]) {
        await pin(page, node, term).click();
        await expect(marked).toHaveCount(1);
        await add(page, 'therm10k');
        await expect(marked).toHaveCount(0);
        // The next terminal starts a wire of its own.
        await pin(page, 'ctlr', '24com').click();
        await expect(page.locator('.cw-wire-hit')).toHaveCount(0);
        await expect(marked).toHaveAttribute('data-term', '24com');
        await page.keyboard.press('Escape');
    }
});

test('a card moves by keyboard and by mouse, and Delete takes it off', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    const it = cardOf(page, await add(page, 'therm10k'));
    const on = (rail) => it.and(page.locator(`#cw-rail-${rail} > *`));
    const start = await it.boundingBox();
    await it.focus();
    await page.keyboard.press('ArrowRight');
    const right = await it.boundingBox();
    expect(right.x, 'the right arrow slides it right').toBeGreaterThan(start.x);
    expect(right.y).toBe(start.y);
    await page.keyboard.press('ArrowLeft');
    expect((await it.boundingBox()).x, 'and the left arrow back').toBeCloseTo(start.x, 1);
    await page.keyboard.press('ArrowDown');
    await expect(on('bottom')).toHaveCount(1);
    await expect(it).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(on('top')).toHaveCount(1);

    const from = await it.boundingBox();
    const head = await it.locator('.cw-dev-head').boundingBox();
    const x = Math.round(head.x + head.width / 2);
    const y = Math.round(head.y + head.height / 2);
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 90, y + 40, { steps: 6 });
    await page.mouse.up();
    const to = await it.boundingBox();
    expect(Math.abs(to.x - from.x - 90), 'a drag moves it along the rail').toBeLessThanOrEqual(1.5);
    expect(to.y, 'and not across it').toBe(from.y);

    await it.focus();
    await page.keyboard.press('Delete');
    await expect(page.locator('.cw-dev')).toHaveCount(0);
    expect(errors).toEqual([]);
});

// ── wires ───────────────────────────────────────────────────────────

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

// The bench as drawn: each wire's path and each pin's centre, in the bench's
// own px (the frame zooms the page on a wide screen).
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
});

// Each end against the terminal the sample lands it on (the page
// numbers a sample's wires w0, w1 … in the sample's order). Wires
// on one terminal stand side by side on it, 6 px apart, 12 px at
// most: each end is held to its own place.
function expectOnPins(routes, pins, key, at) {
    const want = SAMPLES[key].wires.map(wire);
    const landed = {};
    routes.forEach((r) => {
        const w = want[+r.id.slice(1)];
        [[w.a, r.points[0]], [w.b, r.points[r.points.length - 1]]].forEach(([[n, term], end]) => {
            const pinId = (n === 'ctlr' ? n : 'p' + n.slice(1) + '-' + SAMPLES[key].devices[+n.slice(1)].type) + '.' + term;
            (landed[pinId] = landed[pinId] || []).push(end);
        });
    });
    for (const pinId of Object.keys(landed)) {
        const ends = landed[pinId].sort((p, q) => p[0] - q[0]);
        const step = Math.min(6, 12 / Math.max(1, ends.length - 1));
        ends.forEach(([x, y], i) => {
            const off = Math.hypot(x - pins[pinId][0] - (i - (ends.length - 1) / 2) * step, y - pins[pinId][1]);
            expect(off, `${at}: an end on ${pinId}`).toBeLessThanOrEqual(1.5);
        });
    }
}

for (const [width, height] of [[1280, 800], [1310, 737], [1366, 768], [1905, 1000]]) {
    test(`no two wires run together and each ends on its own pins, every sample, at ${width} x ${height}`, async ({ page }) => {
        const errors = watchErrors(page);
        await open(page, { width, height });
        const { title, bench } = await parts(page);
        const layout = title.left >= bench.right ? 'column beside the bench' : 'column under the bench';
        for (const key of Object.keys(SAMPLES)) {
            await load(page, key);
            const at = key + ', ' + layout;
            const { pins, paths } = await drawn(page);
            expect(paths.length, at).toBe(SAMPLES[key].wires.length);
            const routes = paths.map((p) => ({ id: p.id, points: corners(p.d) }));
            expect(wiresTogether(routes), at).toEqual([]);
            expectOnPins(routes, pins, key, at);
        }
        expect(errors).toEqual([]);
    });
}

test('under reduced motion the wires follow a card moved by keyboard and a resized bench', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    await load(page, 'ahu');
    const check = async (at) => {
        const { pins, paths } = await drawn(page);
        expect(paths.length, at).toBe(SAMPLES.ahu.wires.length);
        expectOnPins(paths.map((p) => ({ id: p.id, points: corners(p.d) })), pins, 'ahu', at);
    };
    const act = card(page, 'act010');
    const from = await act.boundingBox();
    await act.focus();
    await page.keyboard.press('End');
    await expect.poll(async () => (await act.boundingBox()).x, 'sanity: End moves the card').toBeGreaterThan(from.x + 20);
    await check('End on the actuator');
    const sent = await act.boundingBox();
    await page.setViewportSize({ width: 1905, height: 1000 });
    await expect.poll(async () => (await act.boundingBox()).x, 'sanity: the resize moves the card').not.toBe(sent.x);
    await expect(() => check('the bench resized')).toPass({ timeout: 5000 });
});

test('a wire takes the colour of what it carries', async ({ page }) => {
    await open(page);
    const role = () => page.locator('.cw-wire').last().getAttribute('class');
    await land(page, ['ctlr', 'boc'], ['ctlr', '24com']);
    expect(await role(), 'BO-C jumpered to a common').toBe('cw-wire cw-wire-com');
    await page.click('#cw-clear');
    await land(page, ['ctlr', 'boc'], ['ctlr', '24v']);
    expect(await role(), 'BO-C jumpered to the hot leg').toBe('cw-wire cw-wire-hot');
    await page.click('#cw-clear');
    const therm = await add(page, 'therm10k');
    await land(page, [therm, 'l2'], ['ctlr', 'ui1']);
    expect(await role(), 'a thermistor\'s C lead on an input').toBe('cw-wire cw-wire-sig');
    await land(page, [therm, 'l1'], ['ctlr', 'com-a']);
    expect(await role(), 'and its S lead on COM').toBe('cw-wire cw-wire-com');
});

// ── the clock ───────────────────────────────────────────────────────

const readings = (page) => page.locator('[data-readout], [data-cap]').evaluateAll((els) => els.map((el) => el.textContent).join('|'));

test('the clock runs with the bench on screen and stands still where the bench is hidden', async ({ page }) => {
    await open(page);
    await load(page, 'ahu');
    const loaded = await readings(page);
    await page.clock.runFor(2000);
    const ran = await readings(page);
    expect(ran, 'at desktop width').not.toBe(loaded);
    await page.setViewportSize({ width: 999, height: 768 });
    await expect(page.locator('#cw-canvas')).toBeHidden();
    await page.clock.runFor(2000);
    expect(await readings(page), 'at 999 px').toBe(ran);
    await page.setViewportSize({ width: 1366, height: 768 });
    await expect(page.locator('#cw-canvas')).toBeVisible();
    await page.clock.runFor(2000);
    expect(await readings(page), 'wide again').not.toBe(ran);
});

test('the clock runs under reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    await load(page, 'ahu');
    const loaded = await readings(page);
    await page.clock.runFor(2000);
    expect(await readings(page)).not.toBe(loaded);
});

// ── layout ──────────────────────────────────────────────────────────

for (const tree of ['shut', 'open']) {
    test(`at 1280 px with the tree ${tree}, the picker and the bench fill the first screen and the title follows`, async ({ page }) => {
        await open(page, { width: 1280, height: 800, tree });
        await expect(page.locator('html[data-tree="shut"]'), 'sanity: the tree is ' + tree).toHaveCount(tree === 'shut' ? 1 : 0);
        const v = await parts(page);
        expect(v.bench.top).toBeGreaterThanOrEqual(v.pick.bottom);
        expect(v.bench.bottom, 'the bench ends above the status strip').toBeLessThanOrEqual(v.strip.top);
        expect(v.strip.top - v.bench.bottom, 'and fills the screen down to it').toBeLessThan(20);
        const below = [v.bench, v.head, v.job, v.status, v.faults];
        below.slice(1).forEach((box, i) => {
            expect(box.top, box.name + ' is under ' + below[i].name).toBeGreaterThanOrEqual(below[i].bottom);
        });
    });
}

test('at 1310 px the column stands beside the bench, and the tag clears the title', async ({ page }) => {
    await open(page, { width: 1310, height: 737 });
    const v = await parts(page);
    for (const part of ['title', 'tag', 'job', 'status', 'faults']) {
        expect(v[part].left, part + ' is right of the bench').toBeGreaterThanOrEqual(v.bench.right);
    }
    expect(overlap(v.title, v.tag), 'title and tag').toBe(false);
});

test('one screen holds the whole bench at 1366 x 768, and nothing on it overlaps', async ({ page }) => {
    await open(page);
    await load(page, 'safeties');
    const v = await parts(page);
    const stage = ['pick', 'bench', 'head', 'job', 'status', 'faults', 'strip'].map((k) => v[k]);
    expect(overlaps(stage)).toEqual([]);
    for (const box of stage) expect(box.bottom, box.name + ' is on the first screen').toBeLessThanOrEqual(768);
    for (const inside of ['.cw-pick > *', '.cw-head > *', '#cw-job > *', '.cw-controller, .cw-dev', '.cw-group, .cw-strip']) {
        const list = await boxes(page, inside);
        expect(list.length, 'sanity: ' + inside).toBeGreaterThan(1);
        expect(overlaps(list), inside).toEqual([]);
    }
});

// ── inks the contrast sweep cannot reach ────────────────────────────
// It measures the empty bench with the sheet hidden, so the cards, the fault
// and alarm lines and the open sheet are measured here, by the sweep's own
// walk (its known-answer test pins the arithmetic).
const SWEEP = source('tests/contrast-sweep.spec.js');
const [WALK] = /^function walk\([\s\S]*?^\}$/m.exec(SWEEP);
const [, EQUIPMENT] = /^const EQUIPMENT = '([^']+)';$/m.exec(SWEEP);

for (const theme of ['dark', 'light']) {
    test(`cards, faults, program card and sheet clear WCAG AA in the ${theme} theme`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await open(page, { theme });
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; }' });
        const measure = async (when, scopes) => {
            for (const scope of scopes) {
                const got = await page.evaluate(`(${WALK})(${JSON.stringify(EQUIPMENT)}, false, ${JSON.stringify(scope)})`);
                // Every element on screen with text of its own, the controller's aside.
                const texts = await page.locator(scope).evaluate((root, skip) => Array.from(root.querySelectorAll('*')).filter((el) =>
                    !el.closest(skip) && el.getClientRects().length > 0 &&
                    Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.nodeValue.trim())).length, EQUIPMENT);
                expect(texts, `sanity: ${scope} has text, ${when}`).toBeGreaterThan(0);
                expect(got.checked, `${scope}: every text element measured, ${when}`).toBeGreaterThanOrEqual(texts);
                expect.soft(got.unresolved, `${scope}, ${when}`).toEqual([]);
                expect.soft(got.fail, `${scope}, ${when}`).toEqual([]);
            }
        };
        const ALL = ['#cw-inner', '#cw-job', '#cw-faults'];
        const line = (cls) => page.locator('#cw-faults .' + cls);

        await load(page, 'safeties');
        await page.clock.runFor(12000);
        await card(page, 'lowLimit').getByRole('button', { name: 'TRIP' }).click();
        await page.click('#cw-sheet-key');         // opening the sheet drops a selection
        await card(page, 'therm10k').focus();
        await page.keyboard.press('Enter');
        await expect(page.locator('.cw-dev--sel')).toHaveCount(1);
        await expect(page.locator('.cw-dev--alarm')).toHaveCount(1);
        await expect(line('cw-alarm')).toHaveCount(1);
        await measure('a safety in alarm, a card selected, the sheet open', [...ALL, '#cw-sheet']);

        await load(page, 'broken-sensor');
        await expect(line('cw-sev-fault')).toHaveCount(1);
        await measure('a fault listed', ALL);
        await load(page, 'broken-fuse');
        await expect(line('cw-sev-short')).toHaveCount(1);
        await measure('the short listed', ALL);
        await load(page, 'ahu');
        await expect(line('cw-ok')).toHaveCount(1);
        await measure('the tick', ALL);

        // The transformer's two leads exchanged: the advisory.
        for (const lead of ['hot', 'com']) {
            await pin(page, 'p0-xfmr', lead).focus();
            await page.keyboard.press('Delete');
        }
        await land(page, ['p0-xfmr', 'hot'], ['ctlr', '24com']);
        await land(page, ['p0-xfmr', 'com'], ['ctlr', '24v']);
        await expect(line('cw-sev-warn')).toHaveCount(1);
        await measure('the advisory listed', ALL);
    });
}

// ── the rest of the page's promises ─────────────────────────────────

test('the page and its scripts keep nothing on the visitor\'s device', () => {
    for (const rel of [PAGE_SRC, ...SCRIPT_SRC, 'html/scripts/wiring-engine.js']) {
        expect(source(rel), rel).not.toMatch(/localStorage|sessionStorage/);
    }
});

test('an arrow key on the closed Panel list opens it and loads nothing', async ({ page }) => {
    await page.addInitScript(() => {
        window.__opened = 0;
        HTMLSelectElement.prototype.showPicker = function () { window.__opened += 1; };
    });
    await open(page);
    await land(page, ['ctlr', 'boc'], ['ctlr', '24v']);
    await page.locator('#cw-panel').focus();
    await page.keyboard.press('ArrowDown');
    expect(await page.evaluate(() => window.__opened), 'the key opened the list once').toBe(1);
    expect(await listed(page)).toBe('Pick a panel');
    await expect(page.locator('.cw-wire'), 'the wire on the bench is still there').toHaveCount(1);
});

test('no two controller terminals share a spoken name', async ({ page }) => {
    await open(page);
    const names = await page.locator('.cw-pin[data-node="ctlr"]').evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
    expect(names.length, 'sanity: the controller has pins').toBeGreaterThan(10);
    expect(names.filter((n, i) => names.indexOf(n) !== i), 'names used twice').toEqual([]);
    expect(names).toContain('Controller terminal COM, input side');
    expect(names).toContain('Controller terminal COM, output side');
});

test('the scope note closes the card on a phone and on a desktop', async ({ page }) => {
    await page.goto(URL_PATH);
    const note = page.locator('.cw-card p.ref-note');
    expect(await note.evaluate((el) => Array.from(el.closest('.tool-card').querySelectorAll('*')).pop() === el),
        'the last element of the card').toBe(true);
    for (const width of [412, 1366]) {
        await page.setViewportSize({ width, height: 800 });
        await expect(note, width + ' px').toBeVisible();
    }
});

// Printed without background graphics, a background becomes a solid white box
// unless its element asks for exact colours. The clips lie over the cards' and
// the controller's words. Only a real PDF shows the box: a print-media
// screenshot does not.
test('the rail clips blank no words on paper printed without backgrounds', async ({ page }) => {
    await open(page);
    await load(page, 'safeties');
    await page.emulateMedia({ media: 'print' });
    const clips = await page.locator('.cw-dev, .cw-strip').evaluateAll((els) => els.map((el) => {
        const css = getComputedStyle(el, '::before');
        return { name: el.dataset.node || el.className, paints: css.backgroundImage !== 'none', adjust: css.printColorAdjust };
    }));
    expect(clips.length, 'sanity: every card and the controller').toBe(SAMPLES.safeties.devices.length + 1);
    expect(clips.filter((c) => c.paints && c.adjust !== 'exact')).toEqual([]);
});
