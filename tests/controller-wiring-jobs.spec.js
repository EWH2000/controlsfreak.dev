// The jobs of the Controller Wiring simulator, driven on the built page
// (/simulators/controller-wiring.html): what a job opens with, how it waits and
// comes back, what Clear does, where its card's links go, and that a right bench
// passes its check.
// controller-wiring.spec.js has the free bench, cw-jobs.spec.js the jobs' program
// and its lines, and cw-page-data.spec.js the host facts the check reads. The
// helpers, and how the page's clock is held, are in cw-page.js.

const { test, expect } = require('@playwright/test');
const { SAMPLES, JOB_LANDINGS, eachLanding } = require('./cw-samples');
const { wiresTogether } = require('./cw-wires-together');
const { watchErrors, open, load, pin, land, add, card, cap, readout, faults, listed,
    boxes, overlaps, drawn, expectOnPins, openJob, landAll } = require('./cw-page');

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
