// The jobs of the Controller Wiring simulator, driven on the built page
// (/simulators/controller-wiring.html): what a job opens with, how it waits and
// comes back, what Clear does, where its card's links go, what it says in metric
// units, the arrow keys from terminal to terminal, the contrast of its words in each
// state of its check, what the check says from Ready to Kill power, and that a right
// bench passes it and a wrong one does not.
// controller-wiring.spec.js has the free bench, cw-jobs.spec.js the jobs' program
// and its lines, and cw-page-data.spec.js the host facts the check reads. The
// helpers, and how the page's clock is held, are in cw-page.js.

const { test, expect } = require('@playwright/test');
const { SAMPLES, JOB_LANDINGS, eachLanding, wire } = require('./cw-samples');
const { wiresTogether } = require('./cw-wires-together');
const { watchErrors, open, load, pin, land, add, card, cap, readout, faults, listed,
    boxes, overlaps, cardId, drawn, expectOnPins, EQUIPMENT, sweep, ratio, kit, openJob, landAll } = require('./cw-page');

const JOBS = ['ahu-1', 'ahu-2', 'ahu-3'];
const NAME = { 'ahu-1': 'Job: AHU-1', 'ahu-2': 'Job: AHU-2', 'ahu-3': 'Job: AHU-3' };
// The cards as they are spoken, which is also where they stand.
const LOWER = ['24 VAC XFMR, lower rail, 1 of 3', 'FAN CONTACTOR, lower rail, 2 of 3', '0-10V ACTUATOR, lower rail, 3 of 3'];
const CARDS = {
    'ahu-1': ['10K THERMISTOR, upper rail, 1 of 1', ...LOWER],
    'ahu-2': ['4-20mA XMTR, upper rail, 1 of 1', ...LOWER],
    'ahu-3': ['LOW LIMIT STAT, upper rail, 1 of 3', 'DRY CONTACT, upper rail, 2 of 3', '10K THERMISTOR, upper rail, 3 of 3', ...LOWER],
};
const KIT_IDS = {
    'ahu-1': ['p1-therm10k', 'p0-xfmr', 'p3-relayFan', 'p2-act010'],
    'ahu-2': ['p1-xmtr420', 'p0-xfmr', 'p3-relayFan', 'p2-act010'],
    'ahu-3': ['p4-lowLimit', 'p5-dryContact', 'p1-therm10k', 'p0-xfmr', 'p3-relayFan', 'p2-act010'],
};
const UNWIRED = (job) => NAME[job] + '. Power is off. This job\'s devices are on the rails, unwired. ' +
    'Wire them, then press Ready for commissioning.';
const AS_LEFT = (job) => NAME[job] + ', as you left it. Power is off.';
const CLEARED = 'Cleared. Power is off. This job\'s devices are on the rails, unwired. The check count starts again.';
const POWER_OFF = { head: 'Faults', edge: ['off'],
    lines: ['Power is off. Press Ready for commissioning to check your wiring; faults are named here.'] };

const status = (page) => page.locator('#cw-status');
const note = (page) => page.locator('#cw-keys-note');
const cards = (page) => page.locator('.cw-dev');
const ids = (page) => cards(page).evaluateAll((els) => els.map((el) => el.dataset.node));
const spoken = (page) => cards(page).evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
const wires = (page) => page.locator('.cw-wire');
const key = (page, type, name) => card(page, type).getByRole('button', { name });
const mode = (page, ui) => page.locator(`.cw-mode[data-ui="${ui}"]`);
async function takeOff(page, type) {
    await card(page, type).focus();
    await page.keyboard.press('Delete');
    await expect(card(page, type)).toHaveCount(0);
}
async function landPower(page, xfmr = 'p0-xfmr') {
    await land(page, [xfmr, 'hot'], ['ctlr', '24v']);
    await land(page, [xfmr, 'com'], ['ctlr', '24com']);
}

// ── a job opens with its devices ────────────────────────────────────

for (const [width, height] of [[1366, 768], [1920, 1080]]) {
    test(`each job opens with its own devices on the rails, unwired, with power off, at ${width} x ${height}`, async ({ page }) => {
        const errors = watchErrors(page);
        await open(page, { width, height });
        for (const job of JOBS) {
            await page.locator('#cw-panel').focus();
            await openJob(page, job);
            expect(await listed(page)).toBe(NAME[job]);
            expect(await spoken(page), job).toEqual(CARDS[job]);
            expect(await ids(page), job).toEqual(KIT_IDS[job]);
            await expect(wires(page), job).toHaveCount(0);
            await expect(status(page)).toHaveText(UNWIRED(job));
            await expect(page.locator('#cw-job-title')).toHaveText('PROGRAMMED FOR: ' + NAME[job].slice(5));
            await expect(note(page)).toHaveText('No check yet. Power is off.');
            await expect(page.locator('#cw-ready')).not.toHaveAttribute('aria-disabled');
            await expect(page.locator('#cw-kill')).toHaveAttribute('aria-disabled', 'true');
            await expect(page.locator('#cw-panel'), 'the focus stays on the list').toBeFocused();

            expect(overlaps(await boxes(page, '.cw-dev, .cw-controller')), job + ': the cards').toEqual([]);
            const stage = await boxes(page, '.cw-pick, #cw-canvas, .cw-head, #cw-job, .cw-keys, #cw-status, #cw-faults, #wk-status');
            expect(stage.length, 'sanity: every part is measured').toBe(8);
            expect(overlaps(stage), job + ': the parts of the screen').toEqual([]);
            for (const box of stage) expect(box.bottom, job + ': ' + box.name + ' is on the first screen').toBeLessThanOrEqual(height);
        }
        expect(errors).toEqual([]);
    });
}

test('a device of each kind added to a job lands clear of the job\'s own', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    for (const job of JOBS) {
        await openJob(page, job);
        const types = await page.locator('[data-device]').evaluateAll((els) => els.map((el) => el.dataset.device));
        expect(types.length, 'sanity: the page offers devices').toBeGreaterThan(8);
        for (const type of types) {
            const id = await add(page, type);
            expect((await ids(page)).filter((i) => i !== id).sort(), job + ', ' + type).toEqual([...KIT_IDS[job]].sort());
            expect(overlaps(await boxes(page, '.cw-dev')), job + ', ' + type).toEqual([]);
            await page.click('#cw-clear');
        }
    }
    expect(errors).toEqual([]);
});

// ── a job waits, and comes back ─────────────────────────────────────

test('a job that has been worked on is kept and comes back as it was left; one that has not says neither', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    const BENCH = 'Free bench, empty. Power comes on as you wire.';
    const KEPT = (job) => ' ' + NAME[job] + ' is kept.';

    // not touched, and a card slid along its rail: nothing to keep
    await openJob(page, 'ahu-1');
    await card(page, 'therm10k').focus();
    await page.keyboard.press('ArrowRight');
    await openJob(page, 'ahu-2');
    await expect(status(page)).toHaveText(UNWIRED('ahu-2'));
    await load(page, 'bench');
    await expect(status(page)).toHaveText(BENCH);
    await openJob(page, 'ahu-1');
    await expect(status(page)).toHaveText(UNWIRED('ahu-1'));

    // a wire
    await landPower(page);
    await openJob(page, 'ahu-2');
    await expect(status(page)).toHaveText(UNWIRED('ahu-2') + KEPT('ahu-1'));
    await openJob(page, 'ahu-1');
    await expect(status(page)).toHaveText(AS_LEFT('ahu-1'));
    await expect(wires(page)).toHaveCount(2);
    await load(page, 'bench');
    await expect(status(page)).toHaveText(BENCH + ' The job is kept.');
    await expect(cards(page), 'the free bench is its own').toHaveCount(0);

    // each of these alone, on a job of its own
    const ALONE = {
        'an input type': ['ahu-2', () => page.selectOption('.cw-mode[data-ui="ui1"]', 'ma')],
        'a device taken off': ['ahu-2', () => takeOff(page, 'relayFan')],
        'a device added': ['ahu-2', () => add(page, 'dryContact')],
        'a card\'s own key': ['ahu-3', () => key(page, 'lowLimit', 'TRIP').click()],
        'a wire run and lifted': ['ahu-2', async () => {
            await land(page, ['ctlr', 'boc'], ['ctlr', '24v']);
            await pin(page, 'ctlr', 'boc').focus();
            await page.keyboard.press('Delete');
            await expect(wires(page)).toHaveCount(0);
        }],
    };
    for (const [what, [job, doIt]] of Object.entries(ALONE)) {
        await openJob(page, job);
        await page.click('#cw-clear');
        await load(page, 'bench');
        await expect(status(page), what + ', before it').toHaveText(BENCH);
        await openJob(page, job);
        await doIt();
        const left = await ids(page);
        await load(page, 'bench');
        await expect(status(page), what).toHaveText(BENCH + ' The job is kept.');
        await openJob(page, job);
        await expect(status(page), what).toHaveText(AS_LEFT(job));
        expect(await ids(page), what).toEqual(left);
        if (what === 'an input type') await expect(mode(page, 'ui1')).toHaveValue('ma');
    }
    await openJob(page, 'ahu-3');
    await expect(page.locator('.cw-dev--alarm'), 'the stat is still tripped').toHaveCount(1);
    expect(errors).toEqual([]);
});

test('leaving a job in its check kills the power, and its check count is kept', async ({ page }) => {
    await open(page);
    await openJob(page, 'ahu-1');
    await landPower(page);
    await page.click('#cw-ready');
    await expect(page.locator('#cw-inner')).toHaveClass(/cw-locked/);
    await openJob(page, 'ahu-3');
    await expect(status(page)).toHaveText(UNWIRED('ahu-3') + ' Job: AHU-1 is kept.');
    await openJob(page, 'ahu-1');
    await expect(status(page)).toHaveText(AS_LEFT('ahu-1'));
    await expect(note(page)).toHaveText('1 check so far. Power is off.');
    await expect(page.locator('#cw-inner')).not.toHaveClass(/cw-locked/);
    expect((await faults(page)).head, 'what the check named is still listed').toMatch(/^Faults on check 1 \(\d+\)$/);
});

// ── Clear ───────────────────────────────────────────────────────────

test('Clear starts a job over: its own devices, unwired, with power off, whatever was done to them', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await openJob(page, 'ahu-3');
    const change = async () => {
        await add(page, 'ductSmoke');
        await takeOff(page, 'therm10k');
        await page.selectOption('.cw-mode[data-ui="ui1"]', 'ma');
        await landPower(page);
        await key(page, 'lowLimit', 'TRIP').click();
        await expect(page.locator('.cw-dev--alarm')).toHaveCount(1);
        expect(await ids(page)).not.toEqual(KIT_IDS['ahu-3']);
    };
    const startedOver = async (when) => {
        await expect(status(page), when).toHaveText(CLEARED);
        expect(await listed(page), when).toBe('Job: AHU-3');
        expect(await ids(page), when).toEqual(KIT_IDS['ahu-3']);
        expect(await spoken(page), when).toEqual(CARDS['ahu-3']);
        await expect(wires(page), when).toHaveCount(0);
        await expect(page.locator('.cw-dev--alarm'), when).toHaveCount(0);
        await expect(mode(page, 'ui1'), when).toHaveValue('r');
        await expect(note(page), when).toHaveText('No check yet. Power is off.');
        await expect(page.locator('#cw-inner'), when).not.toHaveClass(/cw-locked/);
        expect(await faults(page), when).toEqual(POWER_OFF);
    };

    await change();
    await page.click('#cw-clear');
    await startedOver('with power off');

    await change();
    await page.click('#cw-ready');
    await expect(page.locator('#cw-inner'), 'sanity: power is on').toHaveClass(/cw-locked/);
    const before = await ids(page);
    await page.click('[data-device="dryContact"]');
    await expect(status(page)).toHaveText('Power is on. Kill power before you add a device.');
    expect(await ids(page), 'nothing added').toEqual(before);
    await page.click('#cw-clear');
    await startedOver('with power on');
    // and the lock is off: a wire lands
    await land(page, ['ctlr', 'boc'], ['ctlr', '24v']);
    await expect(wires(page)).toHaveCount(1);
    expect(errors).toEqual([]);
});

test('a job with its transformer taken off is not checked, is kept that way, and takes a new one', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await openJob(page, 'ahu-1');
    await takeOff(page, 'xfmr');
    await expect(status(page)).toHaveText('Removed.');
    await page.click('#cw-ready');
    await expect(status(page)).toHaveText('No transformer on the bench, so no power to apply. Not counted as a check.');
    await expect(note(page)).toHaveText('No check yet. Power is off.');

    await load(page, 'ahu');
    await openJob(page, 'ahu-1');
    await expect(status(page)).toHaveText(AS_LEFT('ahu-1'));
    await expect(card(page, 'xfmr')).toHaveCount(0);

    const id = await add(page, 'xfmr');
    expect(KIT_IDS['ahu-1'], 'a card of its own').not.toContain(id);
    expect(await spoken(page), 'in the place the first one had').toEqual(CARDS['ahu-1']);
    const [rail] = await boxes(page, '#cw-rail-bottom');
    const [box] = await boxes(page, '.cw-dev[data-type="xfmr"]');
    expect(Math.abs(box.left - rail.left), 'at the left end of the rail').toBeLessThanOrEqual(1);
    await landPower(page, id);
    await page.click('#cw-ready');
    await expect(note(page)).toHaveText('Check 1: not passed. See Faults below.');
    expect(errors).toEqual([]);
});

// ── power off ───────────────────────────────────────────────────────
// The solver is not given the transformer until Ready, and says so in a fault
// of its own. On a bench that has one, wired, the page must not repeat it.

test('with power off a job lists no fault, with its devices unwired and with them wired right', async ({ page }) => {
    await open(page);
    for (const landing of eachLanding()) {
        await openJob(page, landing.job);
        await page.click('#cw-clear');           // AHU-3 comes round a second time
        expect(await faults(page), landing.name + ', unwired').toEqual(POWER_OFF);
        await page.clock.runFor(1000);
        expect(await faults(page), landing.name + ', unwired, a second on').toEqual(POWER_OFF);
        await landAll(page, landing);
        await expect(wires(page), 'sanity').toHaveCount(landing.wires.length);
        expect(await faults(page), landing.name + ', wired').toEqual(POWER_OFF);
        await page.clock.runFor(1000);
        expect(await faults(page), landing.name + ', wired, a second on').toEqual(POWER_OFF);
    }
});

// ── from the free bench to a job, and back ──────────────────────────
// The free bench and Job: AHU-1 share a host and not a solver.

test('nothing of the free bench is on a job that is picked after it, nor of a job on the free bench', async ({ page, browser }) => {
    const AHU1 = JOB_LANDINGS['job-ahu-1'];
    // All the stage says but the status line, and where its controls stand.
    const read = (p) => p.evaluate(() => [
        ...Array.from(document.querySelectorAll('#cw-canvas, #cw-job, .cw-keys, #cw-faults'), (el) => el.textContent),
        ...Array.from(document.querySelectorAll('#cw-canvas select, #cw-canvas input'), (el) => el.value),
    ]);
    // A page of its own context: pages of one context share a clock.
    const contexts = [];
    const fresh = async () => {
        contexts.push(await browser.newContext());
        const p = await contexts[contexts.length - 1].newPage();
        await open(p);
        return p;
    };
    const started = async (p) => { await p.clock.runFor(4000); return read(p); };

    await open(page);
    // a free bench at work: the damper on its way, the fan about to start
    await load(page, 'ahu');
    await page.clock.runFor(4000);
    await expect(cap(page, 'act010')).toHaveText(/^damper \d\d?% open$/);
    await page.click('[data-hand-key="bo1"]');
    await openJob(page, 'ahu-1');
    const other = await fresh();
    await openJob(other, 'ahu-1');
    expect(await read(page), 'the job, as it opens').toEqual(await read(other));

    for (const p of [page, other]) await landAll(p, AHU1);
    const wired = await read(page);
    await load(page, 'loop');
    await page.clock.runFor(4000);
    await openJob(page, 'ahu-1');
    expect(await read(page), 'the job, wired, as it was left').toEqual(wired);
    for (const p of [page, other]) await p.click('#cw-ready');
    expect(await started(page), 'the job, in its check').toEqual(await started(other));

    // a job at work, and then the free bench
    await expect(readout(page, 'ui1')).toHaveText(/^\d+\.\d°F$/);
    await load(page, 'ahu');
    const bench = await fresh();
    await load(bench, 'ahu');
    expect(await read(page), 'the free bench, as it loads').toEqual(await read(bench));
    expect(await started(page), 'the free bench, running').toEqual(await started(bench));
    await expect(wires(page)).toHaveCount(SAMPLES.ahu.wires.length);
    for (const c of contexts) await c.close();
});

// ── the lesson parts the job card opens ─────────────────────────────

// Each link by the name a screen reader says, and where it goes.
const IN_NEW_TAB = (words, lesson) => `${words} (${lesson} lesson, opens in a new tab)`;
const WIRING_PART = (words, id) => [IN_NEW_TAB(words, 'Controller Wiring'), '/education/controller-wiring.html#' + id];
const FREEZE_STAT = (words) => [IN_NEW_TAB(words, 'Coil Freeze Protection'), '/education/coil-freeze-protection.html#freeze-stat'];
const AHU1_LINKS = [
    WIRING_PART('Room sensor, 10K, type R', 'landing-thermistor'),
    WIRING_PART('Damper actuator, 0-10 V', 'landing-actuator'),
    WIRING_PART('Fan contactor', 'landing-binary-output'),
];
const LESSON_LINKS = {
    bench: AHU1_LINKS,
    'job-ahu-1': AHU1_LINKS,
    'job-ahu-2': [
        WIRING_PART('Pressure xmtr, type mA', 'landing-loop-transmitter'),
        WIRING_PART('Bypass damper, 0-10 V', 'landing-actuator'),
        WIRING_PART('Fan contactor', 'landing-binary-output'),
    ],
    'job-ahu-3': [
        FREEZE_STAT('in series with the fan contactor'),
        FREEZE_STAT('Low limit stat'),
        [IN_NEW_TAB('Fan status, dry contact', 'Status & Proof'), '/education/status-and-proof.html#sap-sources'],
        WIRING_PART('Mixed air, 10K, type R', 'landing-thermistor'),
        WIRING_PART('OA damper, 0-10 V', 'landing-actuator'),
        WIRING_PART('Fan contactor', 'landing-binary-output'),
        [IN_NEW_TAB('The check has a step for you', 'Controls Commissioning'), '/education/controls-commissioning.html#ccx-interlocks'],
    ],
};
const lessonLinks = (page) => page.locator('a.cw-lesson');

for (const [width, height] of [[1366, 768], [1920, 1080]]) {
    test(`the names on the job card open the lesson part behind them in a new tab, at ${width} x ${height}`, async ({ page }) => {
        const errors = watchErrors(page);
        await open(page, { width, height });
        for (const [key, links] of Object.entries(LESSON_LINKS)) {
            await load(page, key);
            expect(await lessonLinks(page).evaluateAll((els) => els.map((a) => [a.getAttribute('href'), a.target, a.rel])), key)
                .toEqual(links.map(([, href]) => [href, '_blank', 'noopener']));
            for (const [name] of links) {
                await expect(page.getByRole('link', { name, exact: true }), key + ': ' + name).toHaveCount(1);
            }
            await expect(page.locator('#cw-job-links')).toBeVisible();
            await expect(page.locator('#cw-job-links')).toHaveText('This card\'s links open a lesson in a new tab.');

            // WCAG 2.5.8: 24 px from name to name, less what the zoom rounds off.
            const mids = (await boxes(page, '#cw-job-points a')).map((b) => (b.top + b.bottom) / 2);
            expect(mids.length, 'sanity: the names are measured').toBeGreaterThan(2);
            for (let i = 1; i < mids.length; i++) expect(mids[i] - mids[i - 1], `${key}: name ${i} to the next`).toBeGreaterThan(23.9);
        }
        expect(errors).toEqual([]);
    });
}

test('a lesson link opens its part in a tab of its own and leaves the bench as it was', async ({ page, context }) => {
    await open(page);
    for (const job of JOBS) {
        await openJob(page, job);
        await landPower(page);
        const before = await page.locator('.cw-stage').textContent();
        // the first name on each card, and on AHU-3 the links in its two sentences too
        const names = LESSON_LINKS['job-' + job].map(([name]) => name);
        for (const name of job === 'ahu-3' ? [names[0], names[1], names[6]] : [names[0]]) {
            const [, href] = LESSON_LINKS['job-' + job].find(([n]) => n === name);
            const link = page.getByRole('link', { name, exact: true });
            const [lesson] = await Promise.all([context.waitForEvent('page'), link.click()]);
            await lesson.waitForLoadState('domcontentloaded');
            expect(lesson.url().endsWith(href), lesson.url() + ' is ' + href).toBe(true);
            await expect(lesson.locator('#' + href.split('#')[1]), href).toHaveCount(1);
            await lesson.close();
            expect(await page.locator('.cw-stage').textContent(), name).toBe(before);
            await expect(link, 'the focus is on the link').toBeFocused();
        }
        await expect(wires(page), job).toHaveCount(2);
    }
});

// ── metric units ────────────────────────────────────────────────────

const setUnits = (page, units) => page.locator(`.units-btn[data-units="${units}"]`).first().click();
const nowLine = (page) => page.locator('#cw-now p').first();
const sheetNumber = (page, id) => page.locator(`#cw-sheet .fbe-block[data-id="${id}"] .fbe-block-val`);

// To metric and back in one task, by the page's own keys, so that no tick comes
// between. Returns what was wrong: each piece of text on the stage and in WHAT
// IT DOES, in metric, is the US one put through the formatter; the US text comes
// back whole; and the status line is not written at all.
const thereAndBack = (page) => page.evaluate(() => {
    const read = () => {
        const text = [];
        for (const box of document.querySelectorAll('.cw-stage, #cw-does')) {
            const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
            while (walk.nextNode()) text.push(walk.currentNode.nodeValue);
        }
        return text;
    };
    const key = (units) => document.querySelector(`.units-btn[data-units="${units}"]`);
    const spoken = new MutationObserver(() => {});
    spoken.observe(document.getElementById('cw-status'), { childList: true, characterData: true, subtree: true });
    const us = read();
    key('metric').click();
    const metric = read();
    key('us').click();
    const back = read();
    const wrong = [];
    const want = us.map((t) => CWProgram.metric(t, Util.f2c));
    if (String(want) === String(us)) wrong.push('sanity: no unit on the stage');
    if (metric.length !== us.length) wrong.push(us.length + ' pieces of text, ' + metric.length + ' in metric');
    want.forEach((t, i) => { if (metric[i] !== t) wrong.push('metric: ' + metric[i] + ', not ' + t); });
    us.forEach((t, i) => { if (back[i] !== t) wrong.push('back in US: ' + back[i] + ', not ' + t); });
    if (spoken.takeRecords().length) wrong.push('the status line was written');
    spoken.disconnect();
    return wrong;
});

for (const landing of eachLanding()) {
    test(`${landing.name}: a units switch at any tick of the check changes the units and nothing else`, async ({ page }) => {
        const errors = watchErrors(page);
        await open(page);
        await openJob(page, landing.job);
        expect(await thereAndBack(page), 'as it opens').toEqual([]);
        await landAll(page, landing);
        expect(await thereAndBack(page), 'wired').toEqual([]);
        await page.click('#cw-ready');
        const asks = { 'Check 1: press TRIP on the low limit stat.': 'TRIP', 'Check 1: press RESET on the low limit stat.': 'RESET' };
        const pressed = [];
        let tick = 0;
        for (; tick < 200; tick++) {
            expect(await thereAndBack(page), 'tick ' + tick).toEqual([]);
            const said = await note(page).textContent();
            if (said === 'Passed on check 1. Wiring is locked.') break;
            const ask = asks[said];
            if (ask && !pressed.includes(ask)) {
                await key(page, 'lowLimit', ask).click();
                pressed.push(ask);
                expect(await thereAndBack(page), ask).toEqual([]);
            }
            await page.clock.runFor(500);
        }
        expect(tick, 'sanity: the check took its time').toBeGreaterThan(10);
        await expect(note(page)).toHaveText('Passed on check 1. Wiring is locked.');
        expect(pressed).toEqual(landing.job === 'ahu-3' ? ['TRIP', 'RESET'] : []);
        expect(errors).toEqual([]);
    });
}

test('the same number stands on the sensor, the read-out, the card and the NOW line, in both units', async ({ page }) => {
    test.slow();
    await open(page);
    // AHU-1's NOW lines give no live reading. AHU-2's transmitter is left out: its
    // own caption is a step ahead of what the controller has read.
    for (const landing of eachLanding().filter((l) => l.job !== 'ahu-2')) {
        await openJob(page, landing.job);
        await page.click('#cw-clear');
        await landAll(page, landing);
        await page.click('#cw-ready');
        const seen = { us: new Set(), metric: new Set(), now: 0 };
        for (let tick = 0; tick < 100; tick++) {
            for (const units of ['metric', 'us']) {
                const at = `${landing.name}, tick ${tick}, ${units}`;
                const [shown, sensed, row, now] = await page.evaluate((u) => {
                    document.querySelector(`.units-btn[data-units="${u}"]`).click();
                    return ['[data-readout="ui1"]', '.cw-dev[data-type="therm10k"] [data-cap]', '[data-point="ui1"]', '#cw-now p']
                        .map((s) => document.querySelector(s).textContent);
                }, units);
                expect(shown, at).toMatch(units === 'us' ? /^\d+\.\d°F$/ : /^\d+\.\d°C$/);
                expect([sensed, row], at).toEqual(['sensing ' + shown, shown]);
                if (now.startsWith('Mixed air at')) {
                    expect(now, at).toBe('Mixed air at ' + shown.replace('°', ' °') + '.');
                    seen.now++;
                }
                seen[units].add(shown);
            }
            await page.clock.runFor(500);
        }
        expect(Math.min(seen.us.size, seen.metric.size), 'sanity: the reading moved').toBeGreaterThan(10);
        if (landing.job === 'ahu-3') expect(seen.now, 'sanity: the NOW line gave it').toBeGreaterThan(10);
    }
});

test('the program sheet\'s temperatures and pressures follow the units, and its other numbers do not', async ({ page }) => {
    test.slow();
    await open(page);
    const FIXED = {
        'ahu-1': { start: ['78', '25.6'], stop: ['74', '23.3'] },
        'ahu-2': { 'open-at': ['1.5', '375'] },
        'ahu-3': { 'mix-sp': ['55', '12.8'] },
    };
    await page.click('#cw-sheet-key');
    for (const landing of eachLanding()) {
        await openJob(page, landing.job);
        await page.click('#cw-clear');
        await landAll(page, landing);
        await page.click('#cw-ready');
        await page.clock.runFor(15000);
        const values = () => page.locator('#cw-sheet .fbe-block').evaluateAll((els) =>
            Object.fromEntries(els.map((el) => [el.dataset.id, el.querySelector('.fbe-block-val').textContent])));
        const reading = async () => parseFloat((landing.job === 'ahu-2' ? (await nowLine(page).textContent()).slice(8)
            : await readout(page, 'ui1').textContent()));
        const us = await values();
        expect(parseFloat(us.ui1), landing.name + ', the reading').toBe(await reading());
        await setUnits(page, 'metric');
        const metric = await values();
        expect(parseFloat(metric.ui1), landing.name + ', the reading in metric').toBe(await reading());
        expect(metric.ui1).not.toBe(us.ui1);
        for (const [id, [inUs, inMetric]] of Object.entries(FIXED[landing.job])) {
            expect([us[id], metric[id]], landing.name + ', ' + id).toEqual([inUs, inMetric]);
        }
        const changed = Object.keys(us).filter((id) => us[id] !== metric[id]).sort();
        expect(changed, landing.name).toEqual([...Object.keys(FIXED[landing.job]), 'ui1'].sort());
        await expect(page.locator('#cw-sheet-state'), 'the sheet\'s top line is the NOW line').toHaveText(await nowLine(page).textContent());
        await setUnits(page, 'us');
        expect(await values(), landing.name + ', back').toEqual(us);
    }
    await expect(sheetNumber(page, 'mix-sp')).toHaveText('55');
});

test('with metric stored the page is in metric from the start, on the free bench and on a job', async ({ page }) => {
    const errors = watchErrors(page);
    await page.addInitScript(() => localStorage.setItem('cf_units', 'metric'));
    await open(page);
    const does = page.locator('#cw-does');
    await expect(does).toContainText('Room above 25.6 °C: opens');
    await expect(does).toContainText('Outdoor air is 12.8 °C here.');
    await expect(does).not.toContainText('°F');
    await load(page, 'ahu');
    await expect(readout(page, 'ui1')).toHaveText(/^\d+\.\d°C$/);
    await expect(cap(page, 'therm10k')).toHaveText('sensing ' + await readout(page, 'ui1').textContent());

    await openJob(page, 'ahu-2');
    await expect(cap(page, 'xmtr420')).toHaveText('sensing 0 Pa');
    await expect(does).toContainText('After those ten seconds, duct above 375 Pa: opens');
    expect(errors).toEqual([]);
});

test('on the free bench a units switch changes the units and nothing else', async ({ page }) => {
    await open(page);
    expect(await thereAndBack(page), 'empty').toEqual([]);
    for (const key of Object.keys(SAMPLES)) {
        await load(page, key);
        for (let tick = 0; tick < 40; tick++) {
            expect(await thereAndBack(page), key + ', tick ' + tick).toEqual([]);
            await page.clock.runFor(500);
        }
    }
});

test('a units switch leaves the link in a job\'s sentence, and the focus on it', async ({ page }) => {
    await open(page);
    await openJob(page, 'ahu-3');
    const link = page.locator('#cw-job-line a');
    await link.focus();
    const was = await link.elementHandle();
    for (const units of ['metric', 'us']) {
        await page.evaluate((u) => Units.set(u), units);
        expect(await link.evaluate((a, b) => a === b, was), units).toBe(true);
        await expect(link, units).toBeFocused();
    }
});

for (const [width, height] of [[1310, 737], [1366, 768], [1920, 1080]]) {
    test(`the first NOW line stays on one line in metric, at ${width} x ${height}`, async ({ page }) => {
        await open(page, { width, height });
        await setUnits(page, 'metric');
        const LONGEST = 'Waiting for the room to reach 25.6 °C.';
        await load(page, 'ahu');
        await page.clock.runFor(12000);
        for (let i = 0; i < 60 && await nowLine(page).textContent() !== LONGEST; i++) await page.clock.runFor(5000);
        await expect(nowLine(page)).toHaveText(LONGEST);
        expect(await nowLine(page).evaluate((p) => {
            const range = document.createRange();
            range.selectNodeContents(p);
            return range.getClientRects().length;
        })).toBe(1);
    });
}

// ── the arrow keys between terminals ────────────────────────────────

const spot = ([node, term]) => node + '.' + term;
const focused = (page) => page.evaluate(() => {
    const { node, term } = document.activeElement.dataset;
    return node + '.' + term;
});
const scrolled = (page) => page.evaluate(() => window.scrollY);
// At this window the page has room to scroll, so a key it lets through shows.
const canScroll = (page) => page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 200);

test('the arrow keys, Home and End go from terminal to terminal, with the wiring open and locked, and the page stays put', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await openJob(page, 'ahu-3');
    expect(await canScroll(page), 'sanity').toBe(true);
    const STAT = 'p4-lowLimit';
    const THERM = 'p1-therm10k';
    const DAMPER = 'p2-act010';
    const GOES = [
        // along a row, which runs on from card to card
        [['ctlr', 'ui2'], 'ArrowRight', ['ctlr', 'ui3']],
        [['ctlr', 'ui2'], 'ArrowLeft', ['ctlr', 'ui1']],
        [[STAT, 'd'], 'ArrowRight', ['p5-dryContact', 'a']],
        [['p3-relayFan', 'l1'], 'ArrowLeft', ['p0-xfmr', 'com']],
        // to the nearest one of the next row, over all four rows
        [[THERM, 'l2'], 'ArrowDown', ['ctlr', 'ui2']],
        [['ctlr', 'ui2'], 'ArrowDown', ['ctlr', 'ao1']],
        [['ctlr', 'ao1'], 'ArrowDown', [DAMPER, 'pwr']],
        [[DAMPER, 'scom'], 'ArrowUp', ['ctlr', 'ao2']],
        [['ctlr', 'ao2'], 'ArrowUp', ['ctlr', 'ui3']],
        [['ctlr', 'bi1'], 'ArrowUp', [STAT, 'b']],
        // the ends
        [['ctlr', 'ui2'], 'Home', ['ctlr', 'bi1']],
        [['ctlr', 'ui2'], 'End', ['ctlr', 'loop']],
        [['p5-dryContact', 'a'], 'Home', [STAT, 'a']],
        [['ctlr', 'ao1'], 'End', ['ctlr', 'com-b']],
        // and past them: nothing
        [['ctlr', 'bi1'], 'ArrowLeft', ['ctlr', 'bi1']],
        [['ctlr', 'loop'], 'ArrowRight', ['ctlr', 'loop']],
        [[STAT, 'a'], 'ArrowUp', [STAT, 'a']],
        [[DAMPER, 'sig'], 'ArrowDown', [DAMPER, 'sig']],
    ];
    const walk = async (when) => {
        for (const [from, press, to] of GOES) {
            await pin(page, ...from).focus();
            await page.keyboard.press(press);
            expect(await focused(page), `${when}: ${press} from ${spot(from)}`).toBe(spot(to));
            expect(await scrolled(page), `${when}: ${press} from ${spot(from)}, the page`).toBe(0);
        }
    };
    const where = await boxes(page, '.cw-dev');
    await walk('power off');
    await landPower(page);
    await page.click('#cw-ready');
    await expect(page.locator('#cw-inner')).toHaveClass(/cw-locked/);
    await walk('power on');
    expect(await boxes(page, '.cw-dev'), 'no card has moved').toEqual(where);

    // a row with no terminal on it
    await load(page, 'bench');
    await pin(page, 'ctlr', 'ui2').focus();
    await page.keyboard.press('ArrowUp');
    expect(await focused(page), 'an empty rail').toBe('ctlr.ui2');
    expect(await scrolled(page)).toBe(0);
    expect(errors).toEqual([]);
});

test('with a modifier the arrow keys are the browser\'s, and on a card they still slide the card', async ({ page }) => {
    await open(page);
    await openJob(page, 'ahu-3');
    // dispatchEvent() is false when a listener took the key for itself.
    const passes = (press, held) => page.evaluate(([k, h]) => document.activeElement.dispatchEvent(
        new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...(h && { [h]: true }) })), [press, held]);
    await pin(page, 'ctlr', 'ui2').focus();
    for (const press of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']) {
        for (const held of ['shiftKey', 'ctrlKey', 'altKey', 'metaKey']) {
            expect(await passes(press, held), held + ' ' + press).toBe(true);
            expect(await focused(page), held + ' ' + press).toBe('ctlr.ui2');
        }
    }
    expect(await passes('ArrowRight'), 'sanity: alone, the page takes it').toBe(false);
    expect(await focused(page)).toBe('ctlr.ui3');

    const [before] = await boxes(page, '.cw-dev[data-type="therm10k"]');
    await card(page, 'therm10k').focus();
    await page.keyboard.press('ArrowRight');
    const [after] = await boxes(page, '.cw-dev[data-type="therm10k"]');
    expect(after.left - before.left, 'the card slid').toBeGreaterThan(10);
    await expect(card(page, 'therm10k')).toBeFocused();
});

test('the bench is a named group, described by what the arrow keys do', async ({ page }) => {
    await open(page);
    const bench = page.getByRole('group', { name: 'Wiring bench', exact: true });
    await expect(bench).toHaveAttribute('id', 'cw-canvas');
    await expect(bench).toHaveAccessibleDescription('With the focus on a terminal, the arrow keys go to another one: ' +
        'left and right along a row, up and down to the next row, Home and End to the ends of the row. ' +
        'Enter on one terminal and then on another runs a wire, except on a job with power on, when the wiring is locked.');
});

test('a job with a safety is wired, tripped, reset and passed with the keyboard alone', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    const landing = eachLanding().find((l) => l.job === 'ahu-3');
    await openJob(page, landing.job);       // the browser's own list, held elsewhere
    await page.locator('#cw-panel').focus();
    const press = async (k) => {
        await page.keyboard.press(k);
        expect(await scrolled(page), k).toBe(0);
    };
    // Tab, or Shift+Tab, until the focus is on what the selector names.
    const tabTo = async (selector, by = 'Tab') => {
        const there = () => page.evaluate((s) => document.activeElement.matches(s), selector);
        for (let i = 0; i < 80 && !await there(); i++) await press(by);
        expect(await there(), by + ' reaches ' + selector).toBe(true);
    };
    // From the terminal that has the focus to this one: to its row, then along it.
    const ROWS = ['#cw-rail-top', '.cw-edge--top', '.cw-edge--bottom', '#cw-rail-bottom'];
    const goTo = async ([node, term]) => {
        const at = (sel) => page.evaluate(([rows, s]) => {
            const el = s ? document.querySelector(s) : document.activeElement;
            const row = rows.findIndex((r) => el.closest(r));
            return { row, i: Array.from(document.querySelectorAll(rows[row] + ' .cw-pin')).indexOf(el) };
        }, [ROWS, sel]);
        const to = await at(`.cw-pin[data-node="${node}"][data-term="${term}"]`);
        for (let now = await at(); now.row !== to.row; now = await at()) await press(now.row < to.row ? 'ArrowDown' : 'ArrowUp');
        for (let now = await at(); now.i !== to.i; now = await at()) await press(now.i < to.i ? 'ArrowRight' : 'ArrowLeft');
        await expect(pin(page, node, term)).toBeFocused();
    };

    const devices = await kit(page, landing.job);
    const real = ([n, term]) => [n === 'ctlr' ? n : cardId(devices, n), term];
    await tabTo('.cw-pin');
    for (const w of landing.wires.map(wire)) {
        await goTo(real(w.a));
        await press('Enter');
        await goTo(real(w.b));
        await press('Enter');
    }
    await expect(wires(page)).toHaveCount(landing.wires.length);
    await tabTo('#cw-ready');
    await press('Enter');
    await page.clock.runFor(12000);
    await expect(note(page)).toHaveText('Check 1: press TRIP on the low limit stat.');
    await tabTo('[aria-label="LOW LIMIT STAT, TRIP"]', 'Shift+Tab');
    await press('Enter');
    await expect(note(page)).toHaveText('Check 1: press RESET on the low limit stat.');
    await tabTo('[aria-label="LOW LIMIT STAT, RESET"]');
    await press('Enter');
    await page.clock.runFor(60000);
    await expect(note(page)).toHaveText('Passed on check 1. Wiring is locked.');
    expect(errors).toEqual([]);
});

// ── inks the contrast sweep cannot reach ────────────────────────────
// It measures the page as it opens, on the free bench. This is a job with a
// safety, in each state its words and its keys have.

for (const theme of ['dark', 'light']) {
    test(`a job's card, keys, lines and sheet clear WCAG AA in each state of its check, in the ${theme} theme`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await open(page, { theme });
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; }' });
        // What the sweep leaves out, and so must this count.
        const SKIP = EQUIPMENT + ', [aria-disabled="true"], :disabled, [hidden], svg';
        const measure = async (when, scopes) => {
            for (const scope of scopes) {
                const got = await sweep(page, scope);
                const texts = await page.locator(scope).evaluate((root, skip) => Array.from(root.querySelectorAll('*')).filter((el) =>
                    !el.closest(skip) && el.getClientRects().length > 0 &&
                    Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.nodeValue.trim())).length, SKIP);
                expect(texts, `sanity: ${scope} has text, ${when}`).toBeGreaterThan(0);
                expect(got.checked, `${scope}: every text element measured, ${when}`).toBeGreaterThanOrEqual(texts);
                expect.soft(got.unresolved, `${scope}, ${when}`).toEqual([]);
                expect.soft(got.fail, `${scope}, ${when}`).toEqual([]);
            }
        };
        // The sweep leaves out a key that is off. Here its words still have to be read.
        const offKeys = async (when, want) => {
            const off = await page.locator('.cw-keys .cw-key[aria-disabled="true"]').evaluateAll((els) => els.map((el) => {
                const css = getComputedStyle(el);
                return { id: el.id, ink: css.color, on: css.backgroundColor };
            }));
            expect(off.map((k) => k.id), when).toEqual(want);
            for (const k of off) expect.soft(ratio(k.ink, k.on), `${k.id}, ${when}`).toBeGreaterThanOrEqual(4.5);
        };
        const ALL = ['.cw-stage', '#cw-does'];
        const landing = eachLanding().find((l) => l.job === 'ahu-3');

        await offKeys('on the free bench', ['cw-ready', 'cw-kill']);
        await openJob(page, 'ahu-3');
        await offKeys('with power off', ['cw-kill']);
        await measure('as the job opens', ALL);
        await page.click('#cw-sheet-key');
        ALL.push('#cw-sheet');

        await landPower(page);
        await page.click('#cw-ready');
        await expect(note(page)).toHaveText('Check 1: not passed. See Faults below.');
        await offKeys('with power on', ['cw-ready']);
        await measure('faults listed', ALL);
        await page.click('#cw-kill');
        await expect(page.locator('#cw-faults .cw-sev-fault'), 'the lines are kept').not.toHaveCount(0);
        await measure('faults kept, power off', ALL);

        await page.click('#cw-clear');
        await landAll(page, landing);
        await page.click('#cw-ready');
        await page.clock.runFor(12000);
        await expect(note(page)).toHaveText('Check 1: press TRIP on the low limit stat.');
        await measure('the check asks for TRIP', ALL);
        await key(page, 'lowLimit', 'TRIP').click();
        await expect(page.locator('#cw-faults .cw-alarm')).toHaveCount(1);
        await measure('tripped', ALL);
        await key(page, 'lowLimit', 'RESET').click();
        await page.clock.runFor(60000);
        await expect(note(page)).toHaveText('Passed on check 1. Wiring is locked.');
        await measure('passed and locked', ALL);

        // the ring on a name the keyboard has reached
        const names = page.locator('#cw-job-points a');
        await names.first().focus();
        await page.keyboard.press('Tab');
        await expect(names.nth(1)).toBeFocused();
        const ring = await names.nth(1).evaluate((a) => {
            const css = getComputedStyle(a);
            const probe = document.body.appendChild(document.createElement('i'));
            probe.style.color = 'var(--focus)';
            const want = getComputedStyle(probe).color;
            probe.remove();
            return { got: [css.outlineStyle, css.outlineWidth, css.outlineColor], want: ['solid', '2px', want] };
        });
        expect(ring.got).toEqual(ring.want);
    });
}

test('a job worked to its verdict keeps nothing on the visitor\'s device', async ({ page }) => {
    await open(page);
    const kept = () => page.evaluate(() => [localStorage, sessionStorage].map((s) => JSON.stringify(s)));
    const before = await kept();
    await openJob(page, 'ahu-1');
    await landAll(page, JOB_LANDINGS['job-ahu-1']);
    await page.click('#cw-ready');
    await page.clock.runFor(60000);
    await expect(note(page)).toHaveText('Passed on check 1. Wiring is locked.');
    await openJob(page, 'ahu-2');
    expect(await kept()).toEqual(before);
});

// ── a check, from Ready to Kill power ───────────────────────────────

const AHU1 = JOB_LANDINGS['job-ahu-1'];
const LOCKED = 'Power is on. Kill power before you change the wiring.';
const less = (landing, ...off) => ({ ...landing, wires: landing.wires.filter(([a, b]) => !off.includes(a + '>' + b)) });
const more = (landing, ...on) => ({ ...landing, wires: [...landing.wires, ...on] });

test('a check that fails is mended with power off, and the next check passes', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await openJob(page, 'ahu-1');
    await landAll(page, less(AHU1, 'D3.l1>bo1'));
    await page.click('#cw-ready');
    await expect(status(page)).toHaveText('Check 1: power is on. 1 fault named below.');
    await expect(note(page)).toHaveText('Check 1: not passed. See Faults below.');
    const NAMED = ['BO1: nothing landed.'];
    expect(await faults(page)).toEqual({ head: 'Faults (1)', edge: ['bad'], lines: NAMED });

    // the wiring is locked, by mouse and by keyboard
    await land(page, ['p3-relayFan', 'l1'], ['ctlr', 'bo1']);
    await expect(status(page)).toHaveText(LOCKED);
    await expect(wires(page)).toHaveCount(10);
    await page.click('#cw-job-title');
    await pin(page, 'ctlr', 'ui1').focus();
    await page.keyboard.press('Delete');
    await expect(status(page)).toHaveText(LOCKED);
    await expect(wires(page)).toHaveCount(10);
    await card(page, 'relayFan').focus();
    await page.keyboard.press('Delete');
    await expect(status(page)).toHaveText('Power is on. Kill power before you remove a device.');
    await expect(card(page, 'relayFan')).toHaveCount(1);

    await page.click('#cw-kill');
    await expect(status(page)).toHaveText('Power off. The bench is open to wire.');
    await expect(note(page)).toHaveText('1 check so far. Power is off.');
    expect(await faults(page)).toEqual({ head: 'Faults on check 1 (1)', edge: ['bad'], lines: NAMED });
    await land(page, ['p3-relayFan', 'l1'], ['ctlr', 'bo1']);
    await expect(wires(page)).toHaveCount(11);

    await page.click('#cw-ready');
    await expect(status(page)).toHaveText('Check 2: power is on. No fault so far. Passes when the damper opens and the fan runs.');
    expect(await faults(page)).toEqual({ head: 'Faults', edge: ['off'],
        lines: ['No fault so far. Waiting for the damper to open and the fan to run.'] });
    await page.clock.runFor(60000);
    await expect(note(page)).toHaveText('Passed on check 2. Wiring is locked.');

    // a later check says its own number; the note keeps the first pass
    await page.click('#cw-kill');
    await expect(note(page)).toHaveText('Passed on check 2. Power is off.');
    await page.click('#cw-ready');
    await expect(note(page), 'not the verdict on this bench').toHaveText('Check 3: power is on. Wiring is locked.');
    const said = new Set();
    for (let i = 0; i < 120; i++) { await page.clock.runFor(500); said.add(await status(page).textContent()); }
    expect([...said].filter((t) => /passed/i.test(t))).toEqual(['Check 3 passed.']);
    await expect(note(page)).toHaveText('Passed on check 2. Wiring is locked.');
    await page.click('#cw-kill');
    await pin(page, 'ctlr', 'bo1').focus();
    await page.keyboard.press('Delete');
    await page.click('#cw-ready');
    await expect(note(page), 'a later check that fails').toHaveText('Passed on check 2. There are faults now.');
    await page.click('#cw-kill');
    expect((await faults(page)).head).toBe('Faults on check 4 (1)');
    await page.click('#cw-clear');
    await expect(note(page)).toHaveText('No check yet. Power is off.');
    expect(errors).toEqual([]);
});

test('Kill power keeps a wrong input type in the list only as it still stands', async ({ page }) => {
    await open(page);
    await openJob(page, 'ahu-2');
    const wrongType = { ...JOB_LANDINGS['job-ahu-2'], uiMode: {} };
    await landAll(page, wrongType);
    await page.click('#cw-ready');
    await expect(note(page)).toHaveText('Check 1: not finished. See Faults below.');
    await mode(page, 'ui1').selectOption('ma');
    await page.clock.runFor(60000);
    await expect(note(page)).toHaveText('Passed on check 1. Wiring is locked.');
    await page.click('#cw-kill');
    await expect(note(page)).toHaveText('Passed on check 1. Power is off.');
    expect(await faults(page), 'put right').toEqual(POWER_OFF);

    // wrong in two ways in one check: the one it is left on is listed
    await page.click('#cw-clear');
    await landAll(page, wrongType);
    await page.click('#cw-ready');
    await mode(page, 'ui1').selectOption('v');
    await page.click('#cw-kill');
    expect(await faults(page), 'left wrong').toEqual({ head: 'Faults on check 1 (1)', edge: ['bad'],
        lines: ['UI1 is set to Voltage but this is a 4-20mA loop — set the input to Current.'] });
});

test('Kill power keeps a wiring line beside an input type that was put right', async ({ page }) => {
    await open(page);
    await openJob(page, 'ahu-2');
    await landAll(page, { ...less(JOB_LANDINGS['job-ahu-2'], 'D3.l1>bo1'), uiMode: {} });
    await page.click('#cw-ready');
    expect((await faults(page)).lines.length).toBe(2);
    await mode(page, 'ui1').selectOption('ma');
    await page.click('#cw-kill');
    expect((await faults(page)).lines).toEqual(['BO1: nothing landed.']);
});

test('a double click on Show the program opens the sheet and leaves it open, and Enter still opens and shuts it', async ({ page }) => {
    await open(page);
    await openJob(page, 'ahu-1');
    const sheet = page.locator('#cw-sheet');
    await expect(sheet).toBeHidden();
    await page.dblclick('#cw-sheet-key');
    await expect(sheet).toBeVisible();
    await page.locator('#cw-sheet-key').focus();
    await page.keyboard.press('Enter');
    await expect(sheet).toBeHidden();
    await page.locator('#cw-sheet-key').focus();
    await page.keyboard.press('Enter');
    await expect(sheet).toBeVisible();
    await page.dblclick('#cw-sheet-key');
    await expect(sheet, 'a double click shuts it and leaves it shut').toBeHidden();
});

test('an input type left wrong holds the check, and set right with power on lets it pass', async ({ page }) => {
    await open(page);
    await openJob(page, 'ahu-2');
    await landAll(page, { ...JOB_LANDINGS['job-ahu-2'], uiMode: {} });
    await page.click('#cw-ready');
    const WRONG = { head: 'Faults (1)', edge: ['bad'],
        lines: ['UI1 is set to Resistance but this is a 4-20mA loop — set the input to Current.'] };
    await page.clock.runFor(20000);
    await expect(note(page)).toHaveText('Check 1: not finished. See Faults below.');
    expect(await faults(page)).toEqual(WRONG);
    await page.selectOption('.cw-mode[data-ui="ui1"]', 'ma');
    await expect(status(page)).toHaveText('Check 1: no fault now.');
    await expect(note(page)).toHaveText('Check 1: power is on. Wiring is locked.');
    await page.clock.runFor(60000);
    await expect(note(page)).toHaveText('Passed on check 1. Wiring is locked.');
    await page.selectOption('.cw-mode[data-ui="ui1"]', 'r');
    await expect(note(page)).toHaveText('Passed on check 1. There are faults now.');
    expect(await faults(page)).toEqual(WRONG);

    // on an input the job does not use it holds the check too
    await openJob(page, 'ahu-1');
    await landAll(page, AHU1);
    const id = await add(page, 'xmtr420');
    await land(page, [id, 'plus'], ['ctlr', 'loop']);
    await land(page, [id, 'minus'], ['ctlr', 'ui2']);
    await page.click('#cw-ready');
    await page.clock.runFor(60000);
    await expect(note(page)).toHaveText('Check 1: not finished. See Faults below.');
});

test('an output in HAND holds the check until it is back in AUTO', async ({ page }) => {
    await open(page);
    await openJob(page, 'ahu-1');
    await landAll(page, AHU1);
    for (const [n, out, take] of [[1, 'BO1', () => page.click('[data-hand-key="bo1"]')], [2, 'AO1', () => page.click('[data-hand-key="ao1"]')]]) {
        await page.click('#cw-ready');
        await page.clock.runFor(8000);              // the damper told open, the fan not yet on
        await take();
        await expect(status(page)).toContainText(`Check ${n}: put it back in AUTO to finish the check.`);
        if (out === 'BO1') await page.click('[data-bo="bo1"]');
        await page.clock.runFor(60000);
        await expect(note(page), out).toHaveText(`Check ${n}: not finished. See Faults below.`);
        expect((await faults(page)).lines, out).toEqual([`No fault so far. ${out} is in HAND: put it back in AUTO to finish the check.`]);
        await page.click(`[data-hand-key="${out.toLowerCase()}"]`);
        await page.clock.runFor(60000);
        await expect(note(page), out).toHaveText('Passed on check 1. Wiring is locked.');
        await page.click('#cw-kill');
    }
});

test('on AHU-3 a stat tripped before the fan runs proves nothing, and another safety in alarm is told apart', async ({ page }) => {
    await open(page);
    await openJob(page, 'ahu-3');
    const smoke = await add(page, 'ductSmoke');
    await landAll(page, JOB_LANDINGS['job-ahu-3']['stat-after-output']);
    await land(page, [smoke, 'a'], [smoke, 'c']);
    await key(page, 'lowLimit', 'TRIP').click();
    await page.click('#cw-ready');
    await page.clock.runFor(20000);
    await expect(note(page)).toHaveText('Check 1: press RESET on the low limit stat.');
    await key(page, 'lowLimit', 'RESET').click();
    await page.clock.runFor(60000);
    await expect(note(page)).toHaveText('Check 1: press TRIP on the low limit stat.');
    await expect(note(page)).toHaveClass(/cw-keys-note--ask/);
    await key(page, 'ductSmoke', 'TRIP').click();
    await expect(note(page)).toHaveText('Check 1: a safety is in alarm. See Faults below.');
    expect((await faults(page)).lines.at(-1)).toBe('No fault so far. A safety that is not the low limit stat is in alarm. Reset it to go on.');
    await key(page, 'lowLimit', 'TRIP').click();
    expect((await faults(page)).lines.at(-1)).toBe('No fault so far. More than one safety is in alarm. Reset them all, then trip one at a time.');
});

test('a blown fuse, reversed power leads and a bench with no wire are each said at Ready', async ({ page }) => {
    await open(page);
    await openJob(page, 'ahu-1');
    await page.click('#cw-ready');
    await expect(status(page)).toHaveText('Nothing is wired yet. Not counted as a check.');
    await expect(note(page)).toHaveText('No check yet. Power is off.');

    await landAll(page, more(AHU1, ['D0.hot', 'D0.com']));
    await page.click('#cw-ready');
    await expect(status(page)).toHaveText('Check 1: fuse blown. Kill power to replace the fuse.');
    await expect(note(page)).toHaveText('Check 1: fuse blown. Kill power to rewire.');
    await page.click('#cw-kill');
    await expect(status(page)).toHaveText('Power off. Fuse replaced. The bench is open to wire.');

    await page.click('#cw-clear');
    await landAll(page, more(less(AHU1, 'D0.hot>24v', 'D0.com>24com'), ['D0.hot', '24com'], ['D0.com', '24v']));
    await page.click('#cw-ready');
    await expect(status(page)).toHaveText('Check 1: the power leads are reversed. Fix that first; the other landings were not checked.');
    const { head, lines } = await faults(page);
    expect([head, lines.length]).toEqual(['Faults (1)', 1]);
    expect(lines[0]).toMatch(/^Power leads reversed — 24V~ and 24COM are swapped\./);
});

test('with a job\'s power off the lamp is dark, the keys do nothing, and a loop landed backwards looks like one landed right', async ({ page }) => {
    await open(page);
    await openJob(page, 'ahu-2');
    await expect(page.locator('#cw-fuse .led')).toHaveClass('led led--off');
    await page.locator('[data-hand-key="bo1"]').focus();      // aria-disabled: a mouse click waits for ever
    await page.keyboard.press('Enter');
    await expect(status(page)).toHaveText('Power is off. The controller\'s keys do nothing.');
    await expect(page.locator('[data-hand-key="bo1"]')).toHaveText('AUTO');
    // a transmitter landed right and one landed backwards, in one colour
    const colours = async () => (await wires(page).evaluateAll((els) => els.map((p) => p.getAttribute('class').split(' ')[1]))).sort();
    await land(page, ['p1-xmtr420', 'plus'], ['ctlr', 'loop']);
    await land(page, ['p1-xmtr420', 'minus'], ['ctlr', 'ui1']);
    const right = await colours();
    await page.click('#cw-clear');
    await land(page, ['p1-xmtr420', 'minus'], ['ctlr', 'loop']);
    await land(page, ['p1-xmtr420', 'plus'], ['ctlr', 'ui1']);
    expect(right).toEqual(['cw-wire-loop', 'cw-wire-sig']);
    expect(await colours()).toEqual(right);
});

test('a double click on Ready or Kill power is one press', async ({ page }) => {
    await open(page);
    await openJob(page, 'ahu-1');
    await landAll(page, AHU1);
    await page.dblclick('#cw-ready');
    await expect(status(page)).toHaveText('Check 1: power is on. No fault so far. Passes when the damper opens and the fan runs.');
    await page.dblclick('#cw-kill');
    await expect(status(page)).toHaveText('Power off. The bench is open to wire.');
});

test('a job that comes back takes a new wire as one of its own', async ({ page }) => {
    await open(page);
    await openJob(page, 'ahu-1');
    await landAll(page, less(AHU1, 'D3.l2>24com'));
    await load(page, 'bench');
    await openJob(page, 'ahu-1');
    await land(page, ['p3-relayFan', 'l2'], ['ctlr', '24com']);
    await expect(wires(page)).toHaveCount(11);
    const ids = await wires(page).evaluateAll((els) => els.map((p) => p.dataset.wire));
    expect(new Set(ids).size, 'each wire has an id of its own').toBe(11);
});

test('a free bench picked after a job has its own power and its own solver', async ({ page }) => {
    await open(page);
    await openJob(page, 'ahu-1');
    await load(page, 'ahu');
    await land(page, ['ctlr', '24v'], ['ctlr', 'bi1']);          // a job would name this wire
    await page.clock.runFor(3000);
    expect(await faults(page)).toEqual({ head: 'Faults', edge: [], lines: ['✓ All landings check out — nothing faulted.'] });
    // and its fuse is whole again as soon as the short is off: no key to press
    await land(page, ['p0-xfmr', 'hot'], ['p0-xfmr', 'com']);
    await expect(page.locator('#cw-fuse .tag')).not.toHaveText('FUSE OK');
    await pin(page, 'p0-xfmr', 'hot').focus();
    await page.keyboard.press('Delete');
    await expect(page.locator('#cw-fuse .tag')).toHaveText('FUSE OK');
});

test('a line the check has named stays listed, though the step that showed it has passed', async ({ page }) => {
    await open(page);
    const AHU3 = JOB_LANDINGS['job-ahu-3']['stat-after-output'];
    // each fault shows only for a while: the fan's until BO1 is ON, the status
    // contact's while the fan is told OFF or is stopped
    for (const [landing, line] of [
        [more(AHU1, ['24v', 'bo1']), /^Fan: a fan contactor runs/],
        [more(AHU3, ['bi2', 'com-a']), /^BI2/]]) {
        await openJob(page, landing.job);
        await landAll(page, landing);
        await page.click('#cw-ready');
        await page.clock.runFor(20000);
        if (landing.job === 'ahu-3') {
            await key(page, 'lowLimit', 'TRIP').click();
            await page.clock.runFor(3000);
            await key(page, 'lowLimit', 'RESET').click();
            await page.clock.runFor(60000);
        } else await expect(readout(page, 'bo1'), 'sanity: its step has passed').toHaveText('ON');
        await expect(note(page), landing.job).toHaveText('Check 1: not passed. See Faults below.');
        const { lines } = await faults(page);
        expect(lines.length, landing.job).toBe(1);
        expect(lines[0], landing.job).toMatch(line);
    }
});

// ── a wrong bench does not pass ─────────────────────────────────────
// On each of these every row of the card says its point is landed, and the
// fault is on a terminal the rows do not speak of, or in how one is landed.

test('a bench with every row landed and a fault beside it does not pass, before or after the stat is tripped', async ({ page }) => {
    test.slow();
    const errors = watchErrors(page);
    await open(page);
    const AHU3 = JOB_LANDINGS['job-ahu-3'];
    const also = (landing, ...wires) => ({ ...landing, wires: [...landing.wires, ...wires] });
    const benches = [
        ['24V~ on BI1', also(JOB_LANDINGS['job-ahu-1'], ['24v', 'bi1']),
            '24V~ and BI1 are tied together by wire. Take off the wire that joins them.'],
        ['BO2 on COM, the stat ahead of the output', also(AHU3['stat-ahead-of-output'], ['bo2', '24com']),
            'COM and BO2 are tied together by wire. Take off the wire that joins them.'],
        ['BI1 on COM', also(AHU3['stat-after-output'], ['bi1', 'com-a']),
            'LOW LIMIT STAT: contacts 1-2 are jumped out — BI1 and COM are joined by wire around the set.'],
        // the contactor on BO-C, its other lead on 24V~: BO2 would run the fan too
        ['BO1 and BO2 both on COM', also(less(JOB_LANDINGS['job-ahu-1'], 'boc>24v', 'D3.l1>bo1', 'D3.l2>24com'),
            ['bo1', '24com'], ['D3.l1', 'boc'], ['D3.l2', '24v'], ['bo2', 'com-a']),
            'COM and BO2 are tied together by wire. Take off the wire that joins them.'],
    ];
    for (const [at, landing, line] of benches) {
        await openJob(page, landing.job);
        await page.click('#cw-clear');
        await landAll(page, landing);
        await page.click('#cw-ready');
        const rows = await page.locator('[data-point]').allTextContents();
        for (const r of rows) expect(r, at + ', sanity: the rows find nothing wrong').toMatch(/^(?:landed|\d+\.\d°F)$/);
        expect((await faults(page)).lines, at + ', at Ready').toEqual([line]);

        const said = new Set();
        const watch = async (ticks) => {
            for (let i = 0; i < ticks; i++) {
                await page.clock.runFor(500);
                said.add(await status(page).textContent()).add(await note(page).textContent());
            }
        };
        await watch(40);
        await expect(cap(page, 'relayFan'), at + ', sanity: the job runs').toHaveText('fan RUNNING');
        if (landing.job === 'ahu-3') {
            await key(page, 'lowLimit', 'TRIP').click();
            await watch(6);
            await key(page, 'lowLimit', 'RESET').click();
        }
        await watch(80);
        expect([...said].filter((t) => /passed/i.test(t) && !/not passed/.test(t)), at).toEqual([]);
        await expect(note(page), at).toHaveText('Check 1: not passed. See Faults below.');
        expect((await faults(page)).lines, at + ', after it has run').toContain(line);
        await page.click('#cw-kill');
    }
    expect(errors).toEqual([]);
});

// ── a right bench passes ────────────────────────────────────────────

for (const [width, height] of [[1310, 737], [1366, 768], [1905, 1000]]) {
    for (const landing of eachLanding()) {
        test(`${landing.name}, wired by mouse, passes on check 1 with its wires apart, at ${width} x ${height}`, async ({ page }) => {
            const errors = watchErrors(page);
            await open(page, { width, height });
            await openJob(page, landing.job);
            const panel = await landAll(page, landing);
            const { pins, routes } = await drawn(page);
            expect(wiresTogether(routes), 'wires that run together').toEqual([]);
            expectOnPins(routes, pins, panel, landing.name);

            await page.click('#cw-ready');
            await page.clock.runFor(12000);
            if (landing.job === 'ahu-3') {
                await expect(note(page)).toHaveText('Check 1: press TRIP on the low limit stat.');
                await key(page, 'lowLimit', 'TRIP').click();
                await expect(status(page)).toHaveText('LOW LIMIT STAT in alarm: contacts 1-2 open, contacts 3-4 open. ' +
                    'Check 1: the fan stopped while it was told ON, and BI1 reads OPEN. Now press RESET.');
                await expect(cap(page, 'relayFan')).toHaveText('fan stopped');
                await key(page, 'lowLimit', 'RESET').click();
            }
            // The status line says it on the tick that passes the check.
            const said = [];
            for (let i = 0; i < 120 && !said.includes('Passed on check 1.'); i++) {
                if (i) await page.clock.runFor(500);
                said.push(await status(page).textContent());
            }
            expect(said[said.length - 1]).toBe('Passed on check 1.');
            await expect(note(page)).toHaveText('Passed on check 1. Wiring is locked.');
            expect(await faults(page)).toEqual({ head: 'Faults', edge: [], lines: ['✓ All landings check out — nothing faulted.'] });
            expect(errors).toEqual([]);
        });
    }
}
