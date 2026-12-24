// Behaviour of the continuous PID tuner (simulators/pid-tuner.html): the
// running loop, Pause and the holds, the load and setpoint buttons, the
// readouts, the closed folds, the sensor-noise adjuster, the season,
// units and reduced motion. The loop's arithmetic, the noise sizes and the
// prose about the running loop are pinned engine-direct in
// pid-engine.spec.js; the trend's history in pid-strip.spec.js; the season
// table and the summer valve's mirror in pid-season.spec.js.
//
// Ground rules:
//  * page.clock.install() before goto puts Date.now() on a fixed day.
//    Installing the clock does NOT stop it: it runs through the page load,
//    so the Date.now()-seeded noise is a different path on every run
//    (Date.now() just after goto was 0.5 to 1.7 s past the installed time
//    over sixteen loads), and a test of a noisy loop cannot count on one
//    path. A test that counts samples calls pauseAt() once the page is
//    running, reads data-sample, and only then uses runFor().
//  * The loop holds while #pid-sim is off screen (the state at load on a
//    short viewport), so a test that needs it running scrolls the trend
//    into view and waits for data-run="running".
//  * A test whose claim depends on the noise sets the stop itself.
//  * "Paused" tests click Pause first; then each change runs the loop
//    exactly one chart width (600 samples) ahead and needs no clock.

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test, expect } = require('@playwright/test');

const URL = '/simulators/pid-tuner.html';
const FIXED = Date.parse('2026-12-15T12:00:00Z');

function watchErrors(page) {
    const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    return errors;
}

async function open(page) {
    await page.clock.install({ time: FIXED });
    await page.goto(URL);
}

async function toRunning(page) {
    await page.locator('#pid-canvas').scrollIntoViewIfNeeded();
    await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'running');
}

async function pause(page) {
    await page.click('#pid-run');
    await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'paused');
}

async function setNoise(page, stop) {
    if (await page.locator('#pid-settings').getAttribute('open') === null) {
        await page.click('#pid-settings > summary');
    }
    await page.locator('#pid-noise').fill(String(stop));
    await expect(page.locator('#pid-noise-val'))
        .toHaveText(['Perfect', 'Clean', 'Typical', 'Noisy', 'Rough'][stop]);
}

// A fresh loop on `key` at the current noise stop: picking another
// equipment and back restarts it at setpoint with a new prefill.
async function freshLoop(page, key) {
    const other = key === 'slow' ? 'med' : 'slow';
    await page.selectOption('#pid-proc', other);
    await page.selectOption('#pid-proc', key);
}

const sample = async (page) => Number(await page.locator('#pid-canvas').getAttribute('data-sample'));
// A button at its limit carries aria-disabled (it stays focusable and says
// why it did nothing), which Playwright's click() reads as not enabled, so
// press it from the keyboard as a reader would.
async function press(page, sel) {
    await page.locator(sel).focus();
    await page.keyboard.press('Enter');
}
const pctOut = async (page) => parseFloat(await page.locator('#pid-now-out').textContent());
const particles = (page, key) => page.locator(`#pid-eq-scene-${key} g.flow-particles circle`);

test('the trend is live: the sample count advances and the canvas repaints', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await toRunning(page);
    await page.clock.pauseAt(FIXED + 60000);
    const a = await sample(page);
    const pic = () => page.locator('#pid-canvas').evaluate((c) => c.toDataURL());
    const before = await pic();
    await page.clock.runFor(2000);
    const b = await sample(page);
    expect(b - a, '30 samples a second').toBeGreaterThanOrEqual(59);
    expect(b - a).toBeLessThanOrEqual(61);
    expect(await pic(), 'the canvas repainted').not.toBe(before);
    await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'running');
    expect(errors).toEqual([]);
});

test('Pause stops the loop and Run resumes it', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await page.selectOption('#pid-proc', 'fast');
    await toRunning(page);
    await expect.poll(() => particles(page, 'fast').count(), 'the fan scene carries flow while running')
        .toBeGreaterThan(0);

    await pause(page);
    await expect(page.locator('#pid-run')).toHaveText('Run');
    await expect(page.locator('#pid-now-time')).toHaveText(/ · paused$/);
    const n = await sample(page);
    const fill = () => page.locator('#pid-eq-out-fill').evaluate((el) => el.style.getPropertyValue('--pct'));
    const f = await fill();
    await page.waitForTimeout(1000);
    expect(await sample(page), 'no sample while paused').toBe(n);
    expect(await fill(), 'the gauge holds still').toBe(f);
    await expect(particles(page, 'fast')).toHaveCount(0);

    await page.click('#pid-run');
    await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'running');
    await expect(page.locator('#pid-run')).toHaveText('Pause');
    await expect.poll(() => sample(page)).toBeGreaterThan(n);
    await expect.poll(() => particles(page, 'fast').count()).toBeGreaterThan(0);
    expect(errors).toEqual([]);
});

test('a change made while paused does not restart the picture', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await toRunning(page);
    await pause(page);
    await page.selectOption('#pid-proc', 'fast');
    await page.click('#pid-load-add');
    await page.waitForTimeout(500);
    await expect(particles(page, 'fast')).toHaveCount(0);
    await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'paused');
    expect(errors).toEqual([]);
});

test('a hidden tab holds the loop and a visible one resumes it', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await toRunning(page);
    const setHidden = (hidden) => page.evaluate((h) => {
        Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (h ? 'hidden' : 'visible') });
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => h });
        document.dispatchEvent(new Event('visibilitychange'));
    }, hidden);

    await setHidden(true);
    await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'held');
    await page.clock.pauseAt(FIXED + 60000);
    const n = await sample(page);
    await page.clock.runFor(1000);
    expect(await sample(page), 'loop time does not advance while hidden').toBe(n);
    await expect(page.locator('#pid-run'), 'a hold is not a pause').toHaveText('Pause');

    await setHidden(false);
    await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'running');
    await page.clock.runFor(1000);
    expect(await sample(page)).toBeGreaterThan(n);
    expect(errors).toEqual([]);
});

test('scrolled out of view the loop holds; back in view it runs', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await toRunning(page);
    await page.locator('#pid-sg-dco').scrollIntoViewIfNeeded();
    await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'held');
    const n = await sample(page);
    await page.waitForTimeout(600);
    expect(await sample(page), 'held off screen').toBe(n);
    await page.locator('#pid-canvas').scrollIntoViewIfNeeded();
    await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'running');
    await expect.poll(() => sample(page)).toBeGreaterThan(n);
    expect(errors).toEqual([]);
});

test('Add load raises the output and Subtract load lowers it', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await toRunning(page);
    await pause(page);
    await setNoise(page, 0);
    const ago = { fast: '80 s', med: '8 min', slow: '40 min', vhigh: '10 min' };
    for (const key of ['fast', 'med', 'slow', 'vhigh']) {
        await freshLoop(page, key);
        await expect(page.locator('#pid-now-out')).toHaveText('62.5 %');
        await page.click('#pid-load-add');
        // measured 72.5 % on all four one chart width after the press
        expect(await pctOut(page), `${key}: Add load`).toBeGreaterThanOrEqual(65.5);
        await expect(page.locator('#pid-load-level')).toHaveText('Load +1 (needs +10 % output)');
        await expect(page.locator('#pid-load-pips i.on')).toHaveCount(1);
        await expect(page.locator('#pid-last-change')).toHaveText(`Last change: load added, ${ago[key]} ago.`);
        await page.click('#pid-load-sub');
        await page.click('#pid-load-sub');
        await expect(page.locator('#pid-load-level')).toHaveText('Load −1 (needs −10 % output)');
        expect(await pctOut(page), `${key}: Subtract load twice`).toBeLessThanOrEqual(59.5);
        await expect(page.locator('#pid-last-change')).toHaveText(`Last change: load subtracted, ${ago[key]} ago.`);
    }
    expect(errors).toEqual([]);
});

test('the load buttons stop two steps each way and say so', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await toRunning(page);
    await pause(page);
    const sr = page.locator('#pid-sr-status');

    await page.click('#pid-load-add');
    await page.click('#pid-load-add');
    await expect(page.locator('#pid-load-add')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.locator('#pid-load-level')).toHaveText(/· limit$/);
    await expect(page.locator('#pid-load-pips i.on')).toHaveCount(2);
    await expect(sr).toHaveText('Load added. Load +2 (needs +20 % output) · limit.');
    let n = await sample(page);
    let level = await page.locator('#pid-load-level').textContent();
    let last = await page.locator('#pid-last-change').textContent();
    await press(page, '#pid-load-add');
    await expect(sr).toHaveText('Load is at its limit.');
    expect(await sample(page)).toBe(n);
    await expect(page.locator('#pid-load-level')).toHaveText(level);
    await expect(page.locator('#pid-last-change')).toHaveText(last);

    for (let i = 0; i < 4; i++) await press(page, '#pid-load-sub');
    await expect(page.locator('#pid-load-sub')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.locator('#pid-load-add')).toHaveAttribute('aria-disabled', 'false');
    await expect(page.locator('#pid-load-level')).toHaveText('Load −2 (needs −20 % output) · limit');
    await expect(sr).toHaveText('Load subtracted. Load −2 (needs −20 % output) · limit.');
    n = await sample(page);
    level = await page.locator('#pid-load-level').textContent();
    last = await page.locator('#pid-last-change').textContent();
    await press(page, '#pid-load-sub');
    await expect(sr).toHaveText('Load is at its limit.');
    expect(await sample(page)).toBe(n);
    await expect(page.locator('#pid-load-level')).toHaveText(level);
    await expect(page.locator('#pid-last-change')).toHaveText(last);
    expect(errors).toEqual([]);
});

test('Raise and Lower setpoint move once each way', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await toRunning(page);
    await pause(page);
    const sr = page.locator('#pid-sr-status');
    await expect(page.locator('#pid-sp-level')).toHaveText('Setpoint 70.0 °F (as started) · one nudge = 1.5 °F');

    await page.click('#pid-sp-up');
    await expect(page.locator('#pid-sp-level')).toHaveText('Setpoint 71.5 °F (+1.5) · limit');
    await expect(page.locator('#pid-sp-up')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.locator('#pid-now-sp')).toHaveText('71.5 °F');
    await expect(sr).toHaveText('Setpoint raised. Setpoint 71.5 °F (+1.5) · limit.');
    const n = await sample(page);
    await press(page, '#pid-sp-up');
    await expect(sr).toHaveText('Setpoint is at its limit.');
    expect(await sample(page)).toBe(n);
    await expect(page.locator('#pid-sp-level')).toHaveText('Setpoint 71.5 °F (+1.5) · limit');

    await page.click('#pid-sp-down');
    await page.click('#pid-sp-down');
    await expect(page.locator('#pid-now-sp')).toHaveText('68.5 °F');
    await expect(page.locator('#pid-sp-level')).toHaveText('Setpoint 68.5 °F (−1.5) · limit');
    await expect(page.locator('#pid-sp-down')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.locator('#pid-sp-up')).toHaveAttribute('aria-disabled', 'false');
    expect(errors).toEqual([]);
});

test('the Since readouts start empty and count from the last change', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await expect(page.locator('#pid-last-change')).toHaveText('No change yet.');
    await expect(page.locator('#pid-peak')).toHaveText('—');
    await expect(page.locator('#pid-back')).toHaveText('—');
    await expect(page.locator('#pid-back-lbl')).toHaveText('Back inside ±0.30 °F');

    await toRunning(page);
    await pause(page);
    await setNoise(page, 0);
    await freshLoop(page, 'med');
    await page.click('#pid-load-add');
    await expect(page.locator('#pid-peak')).toHaveText('0.73 °F');
    await expect(page.locator('#pid-back')).toHaveText('after 90 s');
    await expect(page.locator('#pid-back')).not.toHaveClass(/warn/);

    await page.selectOption('#pid-proc', 'slow');
    await expect(page.locator('#pid-last-change')).toHaveText('No change yet.');
    await expect(page.locator('#pid-peak')).toHaveText('—');
    await expect(page.locator('#pid-back')).toHaveText('—');
    await expect(page.locator('#pid-back-lbl')).toHaveText('Back inside ±0.14 °F');
    expect(errors).toEqual([]);
});

test('Back inside reports while the loop runs', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await toRunning(page);
    await setNoise(page, 0);
    await freshLoop(page, 'med');
    await toRunning(page);
    await page.clock.pauseAt(FIXED + 60000);
    await page.click('#pid-load-add');
    await page.clock.runFor(3000);
    await expect(page.locator('#pid-back')).toHaveText(/^still outside/);
    await expect(page.locator('#pid-back')).toHaveClass(/warn/);
    await page.clock.runFor(17000);
    await expect(page.locator('#pid-back')).toHaveText('after 90 s');
    await expect(page.locator('#pid-back')).not.toHaveClass(/warn/);
    expect(errors).toEqual([]);
});

test('an unstable tuning hunts at Typical', async ({ page }) => {
    // Too Hot pressed on a loop holding setpoint on Decent PI at the
    // starting load, on the reheat coil and on the fan: the output reaches
    // both limits within two chart widths (the fan showed both within 1.29
    // widths on 800 engine runs), and the test checks that Back inside
    // reports no return from the first poll that finds the output at a
    // limit. Not before then: on some noise paths the process leaves the
    // band soon after the press and then stays inside it for the tile's
    // hold (the scene's time constant plus its dead time) before the swing
    // grows, and the tile reads "after ..." (codebase-issues #386). Not
    // "never left": the tile truthfully says that for a moment after the
    // press on some seeds. And not after an Add load, where "after ..."
    // can appear between swings.
    // The limits are read from every sample the trend holds, through the
    // history the page hands to drawPidStrip, and not from the output
    // read-out sampled every 0.5 s. The fan's hunt repeats about every 45
    // samples, which is three polls, so a poll keeps landing on the same
    // three points of the swing, and the output sits at 0 % for only a few
    // samples of it. On sixteen runs with the pause delayed as host load
    // delays it, the poll saw no 0 % in two widths on five; the history
    // showed both limits on all sixteen, within 20 polls.
    // Two scenes of up to 80 polls each took 23 s alone on a quiet box and
    // passed 30 s under a full-suite load once, so the budget is wider.
    test.setTimeout(90000);
    const errors = watchErrors(page);
    await open(page);
    await page.evaluate(() => {
        const draw = window.drawPidStrip;
        window.drawPidStrip = function (canvas, hist) {
            window.pidHistSeen = hist;
            return draw.apply(this, arguments);
        };
    });
    const outRange = () => page.evaluate(() => {
        const h = window.pidHistSeen;
        let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < h.size; i++) {
            const u = h.at(i).u;
            if (u < lo) lo = u;
            if (u > hi) hi = u;
        }
        return [lo, hi];
    });
    await setNoise(page, 2);
    await toRunning(page);
    await page.clock.pauseAt(FIXED + 60000);
    for (const key of ['vhigh', 'fast']) {
        await page.click('#pid-preset-decent');
        await page.selectOption('#pid-proc', key);
        await toRunning(page);
        await page.click('#pid-preset-hot');
        // A poll is 15 samples and the history holds 601, so no sample is
        // lost between reads.
        let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < 80 && !(lo <= 0 && hi >= 100); i++) {
            await page.clock.runFor(500);
            const [a, b] = await outRange();
            lo = Math.min(lo, a);
            hi = Math.max(hi, b);
            if (lo <= 0 || hi >= 100) {
                expect(await page.locator('#pid-back').textContent(), `${key}, poll ${i}`).not.toMatch(/^after/);
            }
        }
        expect(lo <= 0 && hi >= 100, `${key} output ran ${lo.toFixed(1)} to ${hi.toFixed(1)} %`).toBe(true);
    }
    expect(errors).toEqual([]);
});

test('Step from rest: closed, summarised, and still the live three figures', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    const step = page.locator('#pid-step');
    expect(await step.getAttribute('open')).toBeNull();
    const composed = async () => 'overshoot ' + await page.locator('#pid-over').textContent()
        + ' · settling ' + await page.locator('#pid-settle').textContent()
        + ' · error ' + await page.locator('#pid-err').textContent();
    await expect(page.locator('#pid-step-state')).toHaveText(await composed());
    await expect(page.locator('#pid-step-state')).toContainText('settling 2:17 min');

    await page.click('#pid-preset-aggr');
    await expect(page.locator('#pid-step-state')).toContainText('settling 66 s');
    await expect(page.locator('#pid-step-state')).toHaveText(await composed());

    const three = async () => [
        await page.locator('#pid-over').textContent(),
        await page.locator('#pid-settle').textContent(),
        await page.locator('#pid-err').textContent(),
    ];
    const before = await three();
    await setNoise(page, 4);
    expect(await three(), 'the step figures ignore the noise').toEqual(before);

    await page.click('#pid-step > summary');
    for (const id of ['#pid-over', '#pid-settle', '#pid-err', '#pid-step-note']) {
        await expect(page.locator(id)).toBeVisible();
    }

    // A response the rule marks reads "never" and no error. The words
    // are not red on the error tile. The summary's visible line is hidden
    // from a screen reader, and its twin says the signs and N/A in words.
    await page.selectOption('#pid-proc', 'fast');
    await page.click('#pid-preset-hot');
    await expect(page.locator('#pid-settle')).toHaveText('never');
    await expect(page.locator('#pid-settle')).toHaveClass(/warn/);
    await expect(page.locator('#pid-over')).toHaveText('7.3%');
    await expect(page.locator('#pid-err')).toHaveText('N/A');
    await expect(page.locator('#pid-err')).not.toHaveClass(/warn/);
    await expect(page.locator('#pid-step-state')).toHaveText('overshoot 7.3% · settling never · error N/A');
    await expect(page.locator('#pid-step-state')).toHaveAttribute('aria-hidden', 'true');
    await expect(page.locator('#pid-step-said'))
        .toHaveText('overshoot 7.3%, settling time never, steady-state error not applicable');
    await expect(page.locator('#pid-step-said')).toHaveClass('sr-only');
    // The live region says the same, once the tuning has been at rest for
    // a beat.
    await expect(page.locator('#pid-sr-status'))
        .toHaveText('Step from rest. Overshoot 7.3%, settling time never, steady-state error not applicable.');
    // A response that settles late in the window and stays settled keeps
    // its time: the 2-way valve at Gain 5, Reset 0.5 enters the band at
    // 7:16 of its 8 minutes and does not leave it. It moves by more than a
    // quarter of the band after the window, so it is not read at rest and
    // its error reads "≈ 0", in the units in force.
    await page.selectOption('#pid-proc', 'med');
    await page.locator('#pid-kc').evaluate((el) => { el.value = '5'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.locator('#pid-ki').evaluate((el) => { el.value = '0.5'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await expect(page.locator('#pid-settle')).toHaveText('7:16 min');
    await expect(page.locator('#pid-settle')).not.toHaveClass(/warn/);
    await expect(page.locator('#pid-err')).toHaveText('≈ 0 °F');
    await expect(page.locator('#pid-err')).not.toHaveClass(/warn/);
    await expect(page.locator('#pid-step-state')).toHaveText(await composed());
    await expect(page.locator('#pid-step-said'))
        .toHaveText(/, settling time 7:16 min, steady-state error about 0 °F$/);
    await page.click('.wk-tool .units-btn[data-units="metric"]');
    await expect(page.locator('#pid-err')).toHaveText('≈ 0 °C');
    await expect(page.locator('#pid-step-state')).toHaveText(await composed());
    await expect(page.locator('#pid-step-said')).toHaveText(/, steady-state error about 0 °C$/);
    // A response the rule cannot mark, outside the band in the run's last
    // window, reads ">>"; the twin says the sign in words.
    await page.locator('#pid-kc').evaluate((el) => { el.value = '16.1'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.locator('#pid-ki').evaluate((el) => { el.value = '12.4'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.locator('#pid-kd').evaluate((el) => { el.value = '0.09'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await expect(page.locator('#pid-settle')).toHaveText('>> 8 min');
    await expect(page.locator('#pid-step-said')).toHaveText(/, settling time much more than 8 min, steady-state error not applicable$/);
    expect(errors).toEqual([]);
});

test('Simulator settings: closed, summarised, and Parameter Style still relabels', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    expect(await page.locator('#pid-settings').getAttribute('open')).toBeNull();
    await expect(page.locator('#pid-settings-state'))
        .toHaveText('sensor noise: Typical · style: Gain · Reset · Rate (field) · season: Winter · day: off');
    await page.click('#pid-settings > summary');
    const kiBefore = await page.locator('#pid-ki-lbl').textContent();
    await page.selectOption('#pid-conv', 'timeSec');
    await expect(page.locator('#pid-ki-lbl')).not.toHaveText(kiBefore);
    await expect(page.locator('#pid-ki-lbl')).toHaveText('Integral time (Ti, s)');
    await expect(page.locator('#pid-sg-ti-lbl')).toHaveText('Integral time (Ti, s)');
    await expect(page.locator('#pid-settings-state')).toHaveText(/Gain · Ti · Td \(seconds\) · season: Winter · day: off$/);
    await page.selectOption('#pid-season', 'summer');
    await expect(page.locator('#pid-settings-state')).toHaveText(/Gain · Ti · Td \(seconds\) · season: Summer · day: off$/);
    expect(errors).toEqual([]);
});

test('sensor noise: each stop says what it means', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    const names = ['Perfect', 'Clean', 'Typical', 'Noisy', 'Rough'];
    for (let stop = 0; stop < 5; stop++) {
        await setNoise(page, stop);
        await expect(page.locator('#pid-noise')).toHaveAttribute('aria-valuetext', new RegExp('^' + names[stop] + ' — '));
        await expect(page.locator('#pid-noise-sub')).toHaveText(new RegExp('^' + names[stop] + ' — '));
        await expect(page.locator('#pid-settings-state')).toHaveText(new RegExp('^sensor noise: ' + names[stop] + ' · '));
        if (stop === 0) await expect(page.locator('#pid-noise-sub')).toContainText('sit still');
        if (stop === 2) {
            await expect(page.locator('#pid-noise-sub')).toContainText('±0.2 °F');
            await expect(page.locator('#pid-noise-sub')).toContainText('0.1 °F steps');
        }
    }
    await page.selectOption('#pid-proc', 'slow');
    await setNoise(page, 1);
    await expect(page.locator('#pid-noise-sub')).toContainText('stays within about one 0.1 °F step of the true value');
    expect(errors).toEqual([]);
});

test('the noise note says what the readouts measure', async ({ page }) => {
    await open(page);
    const note = page.locator('#pid-noise-note');
    await expect(note).toContainText('no input filter');
    await expect(note).toContainText('Since the last change');
    await expect(note.locator('[data-us][data-metric]')).toHaveCount(5);
});

// A figure and its unit do not part at a line end (codebase-issues #387):
// every unit span on the page holds a non-breaking space between them, in
// the markup's fallback and in both values the units walker paints, and so
// do the plain percent figures in About the day.
test('a figure and its unit are joined by a non-breaking space, in both unit systems', async ({ browser, baseURL }) => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'html', 'simulators', 'pid-tuner.html'), 'utf8');
    const spans = [...src.matchAll(/<span data-us="([^"]*)" data-metric="([^"]*)">([\s\S]*?)<\/span>/g)];
    expect(spans.length, 'the page has unit spans').toBeGreaterThan(0);
    for (const [, us, metric, fallback] of spans) {
        for (const t of [us, metric, fallback]) {
            expect(t, 'figure and unit apart in the markup').not.toMatch(/\d\s+(?:°F|°C|Pa|in\.)/);
            expect(t, 'figure and unit joined in the markup').toMatch(/\d&nbsp;(?:°F|°C|Pa|in\.)/);
        }
    }
    for (const units of ['us', 'metric']) {
        const context = await browser.newContext({ baseURL });
        await context.addInitScript((u) => localStorage.setItem('cf_units', u), units);
        const page = await context.newPage();
        const errors = watchErrors(page);
        await page.goto(URL);
        await expect(page.locator('html')).toHaveAttribute('data-units', units);
        const painted = await page.evaluate(() => ({
            spans: [...document.querySelectorAll('#main [data-us][data-metric]')].map((el) => el.textContent),
            about: [...document.getElementById('pid-day-about').querySelectorAll('p')].map((el) => el.textContent),
        }));
        expect(painted.spans.length, units).toBe(spans.length);
        for (const t of painted.spans) {
            expect(t, `${units}: the walker paints a non-breaking space`).toMatch(/\d\u00a0(?:°F|°C|Pa|in\.)/);
            expect(t, `${units}: and no ordinary one`).not.toMatch(/\d[ \t\n]+(?:°F|°C|Pa|in\.)/);
            expect(t, `${units}: not the entity's six characters`).not.toContain('&nbsp;');
        }
        const about = painted.about.join(' ');
        expect(about, `${units}: About the day's percent figures`).toMatch(/\d\u00a0%/);
        expect(about, `${units}: no percent figure apart from its sign`).not.toMatch(/\d[ \t\n]+%/);
        expect(errors).toEqual([]);
        await context.close();
    }
});

// The sensor LCD beside the PV readout, read in one go: the LCD's markup,
// and the readout's number and unit ("21.1 °C" → 21.1, °C).
const lcdAndPv = (page) => page.evaluate(() => {
    const pv = document.getElementById('pid-now-pv').textContent;
    const m = pv.match(/^(-?\d+(?:\.\d+)?) (.+)$/);
    return { lcd: document.getElementById('pid-eq-sensor-v').innerHTML, pv, num: m && m[1], unit: m && m[2] };
});

test('metric units: absolutes convert as absolutes, deltas as deltas; the sensor LCD reads the PV readout\'s number in °C or Pa', async ({ page }) => {
    const errors = watchErrors(page);
    await page.addInitScript(() => localStorage.setItem('cf_units', 'metric'));
    await open(page);
    await toRunning(page);
    await pause(page);
    // 70 °F as an absolute is 21.1 °C; the delta converter would print 38.9.
    await expect(page.locator('#pid-now-sp')).toHaveText('21.1 °C');
    await expect(page.locator('#pid-sp-level')).toContainText('21.1 °C');
    await expect(page.locator('#pid-sp-level')).toContainText('one nudge = 0.8 °C');
    await expect(page.locator('#pid-back-lbl')).toHaveText('Back inside ±0.17 °C');
    await setNoise(page, 2);
    const sub = page.locator('#pid-noise-sub');
    await expect(sub).toContainText('±0.11 °C');
    await expect(sub).toContainText('0.06 °C steps');
    await expect(sub).not.toContainText('°F');
    // The 2-way valve: the LCD shows the readout's number, one decimal of
    // °C, and no °F.
    let r = await lcdAndPv(page);
    expect(r.unit, r.pv).toBe('°C');
    expect(r.num, r.pv).toMatch(/^-?\d+\.\d$/);
    expect(r.lcd).toBe(r.num + '<small>°C</small>');
    // The fan: whole Pa, and no in.wc.
    await page.selectOption('#pid-proc', 'fast');
    await expect(page.locator('#pid-now-sp')).toHaveText('373 Pa');
    r = await lcdAndPv(page);
    expect(r.unit, r.pv).toBe('Pa');
    expect(r.num, r.pv).toMatch(/^-?\d+$/);
    expect(r.lcd).toBe(r.num + '<small>Pa</small>');
    // Back to US while paused: the LCD turns back to its own short unit,
    // the readout's number to two decimals.
    await page.locator('.wk-tool .units-btn[data-units="us"]').click();
    await expect(page.locator('#pid-now-sp')).toHaveText('1.50 in. w.c.');
    r = await lcdAndPv(page);
    expect(r.unit, r.pv).toBe('in. w.c.');
    expect(r.num, r.pv).toMatch(/^-?\d+\.\d\d$/);
    expect(r.lcd).toBe(r.num + '<small>in.wc</small>');
    expect(errors).toEqual([]);
});

test('reduced motion: starts paused; a change runs one chart width ahead', async ({ page }) => {
    const errors = watchErrors(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'paused');
    await expect(page.locator('#pid-run-note')).toContainText('reduced motion');
    await expect(page.locator('#pid-run')).toHaveText('Run');
    expect(await sample(page)).toBe(601);
    await page.waitForTimeout(1000);
    expect(await sample(page), 'frozen').toBe(601);
    await page.click('#pid-load-add');
    expect(await sample(page)).toBe(1201);
    await expect(page.locator('#pid-back')).not.toHaveText('—');
    await page.waitForTimeout(1000);
    expect(await sample(page), 'frozen after the jump').toBe(1201);
    expect(errors).toEqual([]);
});

test('changing equipment restarts at setpoint and re-ranges reset and rate', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await toRunning(page);
    await pause(page);
    const sr = page.locator('#pid-sr-status');
    const n = await sample(page);
    await page.click('#pid-load-add');
    await expect(sr).toHaveText(/^Load added\./);
    expect(await sample(page), 'one chart width ahead').toBe(n + 600);
    await page.selectOption('#pid-proc', 'slow');
    await expect(page.locator('#pid-kd')).toHaveAttribute('max', '2');
    await expect(page.locator('#pid-ki')).toHaveAttribute('max', '2.5');
    await expect(page.locator('#pid-load-level')).toHaveText('Load as started');
    expect(await sample(page)).toBe(601);
    await expect(page.locator('#pid-last-change')).toHaveText('No change yet.');
    await expect(sr).toHaveText('Equipment changed. Decent PI set for this equipment. The loop starts at its setpoint.');
    await expect(sr).toHaveText(/^Step from rest\. Overshoot /);
    expect(errors).toEqual([]);
});

test('each equipment has its own four tunings', async ({ page }) => {
    // The chips set the engine's pidPresets(key) for the equipment selected,
    // and every value lands exactly on its slider's step.
    const errors = watchErrors(page);
    await open(page);
    await page.click('#pid-settings > summary');
    for (const key of ['fast', 'med', 'slow', 'vhigh']) {
        await page.selectOption('#pid-proc', key);
        const want = await page.evaluate((k) => ({ reset: PID_RESET[k], tunings: pidPresets(k) }), key);
        await expect(page.locator('#pid-ki')).toHaveAttribute('max', String(want.reset.max));
        await expect(page.locator('#pid-ki')).toHaveAttribute('step', String(want.reset.step));
        for (const name of ['sluggish', 'decent', 'aggr', 'hot']) {
            await page.click('#pid-preset-' + name);
            const at = `${key} ${name}`;
            expect(Number(await page.locator('#pid-kc').inputValue()), `${at}: gain`).toBe(want.tunings[name].kc);
            expect(Number(await page.locator('#pid-ki').inputValue()), `${at}: reset`).toBe(want.tunings[name].rep);
            expect(Number(await page.locator('#pid-kd').inputValue()), `${at}: rate`).toBe(0);
            await expect(page.locator('#pid-preset-' + name)).toHaveAttribute('aria-pressed', 'true');
            await expect(page.locator('[data-preset][aria-pressed="true"]')).toHaveCount(1);
        }
    }
    // The reset sub-line for each of the fan's tunings and one row of each
    // other scene, in the field style.
    const sub = page.locator('#pid-ki-sub');
    const rows = [
        ['fast', 'sluggish', 'Ti 0.50 min · 30 s · 2.00 rep/min'],
        ['fast', 'decent', 'Ti 0.13 min · 8.0 s · 7.50 rep/min'],
        ['fast', 'aggr', 'Ti 0.067 min · 4.0 s · 15.00 rep/min'],
        ['fast', 'hot', 'Ti 0.017 min · 1.0 s · 60.00 rep/min'],
        ['med', 'hot', 'Ti 0.094 min · 5.6 s · 10.65 rep/min'],
        ['slow', 'sluggish', 'Ti 16.7 min · 1000 s · 0.06 rep/min'],
        ['vhigh', 'hot', 'Ti 0.083 min · 5.0 s · 12.00 rep/min'],
    ];
    for (const [key, name, line] of rows) {
        await page.selectOption('#pid-proc', key);
        await page.click('#pid-preset-' + name);
        await expect(sub, `${key} ${name}`).toHaveText(line);
    }
    // The fan's Too Hot in each Parameter Style's reset read-out.
    await page.selectOption('#pid-proc', 'fast');
    await page.click('#pid-preset-hot');
    await expect(page.locator('#pid-ki-val')).toHaveText('60.00');
    await page.selectOption('#pid-conv', 'timeSec');
    await expect(page.locator('#pid-ki-val')).toHaveText('1.0');
    await page.selectOption('#pid-conv', 'timeMin');
    await expect(page.locator('#pid-ki-val')).toHaveText('0.017');
    expect(errors).toEqual([]);
});

test('changing equipment keeps a named tuning and carries a hand-set one', async ({ page }) => {
    // A pressed chip follows the equipment; a slider move un-presses the
    // chips (codebase-issues #374), and then the reset thumb keeps its
    // share of the range: 15 of the fan's 75 is 0.5 of the radiator's 2.5.
    const errors = watchErrors(page);
    await open(page);
    const sr = page.locator('#pid-sr-status');
    await page.selectOption('#pid-proc', 'fast');
    await expect(page.locator('#pid-kc')).toHaveValue('4.2');
    await expect(page.locator('#pid-ki')).toHaveValue('7.5');
    await expect(page.locator('#pid-preset-decent')).toHaveAttribute('aria-pressed', 'true');
    await expect(sr).toHaveText('Equipment changed. Decent PI set for this equipment. The loop starts at its setpoint.');
    await page.locator('#pid-ki').evaluate((el) => { el.value = '15'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await expect(page.locator('[data-preset][aria-pressed="true"]')).toHaveCount(0);
    await expect(page.locator('[data-preset].active')).toHaveCount(0);
    await page.selectOption('#pid-proc', 'slow');
    await expect(page.locator('#pid-ki')).toHaveValue('0.5');
    await expect(page.locator('#pid-kc')).toHaveValue('4.2');
    await expect(page.locator('[data-preset][aria-pressed="true"]')).toHaveCount(0);
    await expect(sr).toHaveText('Equipment changed. The loop starts at its setpoint.');
    expect(errors).toEqual([]);
});

test('a long run stays error-free', async ({ page }) => {
    // One full chart width per scene (600 samples, so the history ring
    // turns over completely). The fake clock steps every frame, so this
    // costs about real time: a minute of loop time per scene would cost
    // the suite three minutes. That the history stays bounded however long
    // the page runs is pinned in pid-strip.spec.js, where it can fail.
    test.setTimeout(150000);
    const errors = watchErrors(page);
    await open(page);
    await toRunning(page);
    await page.clock.pauseAt(FIXED + 60000);
    for (const key of ['fast', 'med', 'slow', 'vhigh']) {
        await page.selectOption('#pid-proc', key);
        await page.clock.runFor(20000);
        await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'running');
        expect(await sample(page), `${key}: ran one width past the prefill`).toBeGreaterThanOrEqual(1199);
        const out = await pctOut(page);
        expect(out, key).toBeGreaterThanOrEqual(0);
        expect(out, key).toBeLessThanOrEqual(100);
    }
    expect(errors).toEqual([]);
});

// ── The season (pid-season.js) ───────────────────────────────────────
// The owner picked a Summer / Winter switch for the whole page, with each
// loop's action shown as a label that follows the season and cannot be set
// wrong (rulings section 56, question 2). Only the 2-way valve's loop
// changes: in summer it is the engine's loop shown reflected about 62.5 °F,
// a direct-acting chilled-water loop at 55 °F (both the simulator's
// figures).

// Each equipment × season: the caption drawn in the picture (upper-cased
// by .pid-eq-cap) and the Equipment select's description.
const SEASON_CELLS = {
    winter: {
        fast:  ['reverse-acting', 'Reverse-acting in either season.'],
        med:   ['hot water · reverse-acting', 'Winter: hot water, reverse-acting.'],
        slow:  ['hot water · reverse-acting', 'Hot water, reverse-acting.'],
        vhigh: ['hot water · reverse-acting', 'Hot water, reverse-acting.'],
    },
    summer: {
        fast:  ['reverse-acting', 'Reverse-acting in either season.'],
        med:   ['chilled water · direct-acting', 'Summer: chilled water, direct-acting.'],
        slow:  ['hot water · reverse-acting', 'Hot water, reverse-acting: a radiator only heats.'],
        vhigh: ['hot water · reverse-acting', 'Hot water, reverse-acting: a reheat coil only heats.'],
    },
};

async function setSeason(page, season) {
    if (await page.locator('#pid-settings').getAttribute('open') === null) {
        await page.click('#pid-settings > summary');
    }
    await page.selectOption('#pid-season', season);
}

test('the season: a Winter / Summer select in the closed settings fold, Winter at load, and no control for the action', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    expect(await page.locator('#pid-settings').getAttribute('open')).toBeNull();
    const se = page.locator('#pid-settings #pid-season');
    await expect(se).toHaveValue('winter');
    await expect(page.locator('label[for="pid-season"]')).toHaveText('Season');
    expect(await se.locator('option').allTextContents()).toEqual(['Winter', 'Summer']);
    // The action is a label and nothing else: no option, button, label or
    // field anywhere on the page offers to set it.
    const controls = await page.evaluate(() => [...document.querySelectorAll('#main select option, #main button, #main label, #main input, #main select')]
        .map((e) => [e.tagName === 'SELECT' ? '' : e.textContent, e.getAttribute('aria-label') || '', e.getAttribute('name') || '', e.id].join(' ')));
    expect(controls.filter((t) => /acting|direct|reverse/i.test(t))).toEqual([]);
    expect(errors).toEqual([]);
});

test('the season: each picture names its loop\'s action, and the label follows the season', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await expect(page.locator('#pid-proc')).toHaveAttribute('aria-describedby', 'pid-eq-action');
    await expect(page.locator('#pid-eq-action')).toHaveClass('sr-only');
    const sr = page.locator('#pid-sr-status');
    for (const season of ['winter', 'summer', 'winter']) {
        if (!(season === 'winter' && await page.locator('#pid-season').inputValue() === 'winter')) {
            await setSeason(page, season);
            const [, words] = SEASON_CELLS[season][await page.locator('#pid-proc').inputValue()];
            await expect(sr).toHaveText(`Season: ${season === 'summer' ? 'Summer' : 'Winter'}. ${words} The loop starts at its setpoint.`);
        }
        for (const key of ['fast', 'med', 'slow', 'vhigh']) {
            await page.selectOption('#pid-proc', key);
            const [cap, words] = SEASON_CELLS[season][key];
            const at = `${season} ${key}`;
            const caption = page.locator(`#pid-eq-scene-${key} #pid-eq-act-${key}`);
            await expect(caption, at).toBeVisible();
            await expect(caption, at).toHaveText(cap);
            await expect(caption, at).toHaveCSS('text-transform', 'uppercase');
            await expect(page.locator('#pid-eq-action'), at).toHaveText(words);
        }
    }
    expect(errors).toEqual([]);
});

// A season change restarts the loop and its clock, as an equipment change
// does, so the Now line names whichever of the two restarted it. Paused
// (reduced motion), each Load press runs one chart width ahead: 8 min on
// the 2-way valve.
test('the season: a season change restarts the clock, and the Now line says what restarted it', async ({ page }) => {
    const errors = watchErrors(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    const now = page.locator('#pid-now-time');
    await expect(now).toHaveText('Time since the equipment was picked: 0 min · paused');
    await page.click('#pid-load-add');
    await expect(now).toHaveText('Time since the equipment was picked: 8 min · paused');
    await setSeason(page, 'summer');
    await expect(now).toHaveText('Time since the season was changed: 0 min · paused');
    await page.click('#pid-load-add');
    await expect(now).toHaveText('Time since the season was changed: 8 min · paused');
    await page.selectOption('#pid-proc', 'slow');
    await expect(now).toHaveText('Time since the equipment was picked: 0 min · paused');
    await setSeason(page, 'winter');
    await expect(now).toHaveText('Time since the season was changed: 0 min · paused');
    expect(errors).toEqual([]);
});

// The page always starts on its defaults: Winter, the 2-way valve on Decent
// PI, the field Parameter Style, Typical noise and the bump test's seeded
// example. A browser that restores form fields on a history visit would hand
// a field back changed after the page had started from its default, with no
// change event; every field opts out (autocomplete="off"), so each comes
// back on its default with everything else (codebase-issues #380).
// Playwright's Chromium has the back/forward cache off, so going back
// re-runs the page, which is the case that can disagree.
test('after a history visit every field and the page agree, on the page\'s defaults', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    // Every field but the Day select is changed the way a reader changes
    // it before leaving.
    await setSeason(page, 'summer');
    await expect(page.locator('#pid-settings-state')).toHaveText(/ · season: Summer · day: off$/);
    await page.selectOption('#pid-proc', 'slow');
    await page.selectOption('#pid-conv', 'timeSec');
    await setNoise(page, 0);
    for (const [id, v] of [['pid-kc', '7'], ['pid-ki', '1.5'], ['pid-kd', '1']]) {
        await page.locator('#' + id).fill(v);
    }
    await expect(page.locator('#pid-kc-val')).toHaveText('7.0');
    for (const [id, v] of [['pid-sg-dco', '20'], ['pid-sg-dpv', '5'], ['pid-sg-tau', '60'], ['pid-sg-dead', '10']]) {
        await page.fill('#' + id, v);
    }
    await expect(page.locator('#pid-sg-kc')).not.toHaveText('2.00');
    await page.evaluate(() => { window.pidBeforeLeaving = true; });
    await page.goto('/');
    await page.goBack();
    expect(await page.evaluate(() => window.pidBeforeLeaving), 'the page ran again').toBeUndefined();
    // The fields, each on the page's default.
    const DEFAULTS = {
        'pid-season': 'winter', 'pid-day-select': 'off',
        'pid-proc': 'med', 'pid-conv': 'field', 'pid-noise': '2',
        'pid-kc': '3.9', 'pid-ki': '1.35', 'pid-kd': '0',
        'pid-sg-dco': '10', 'pid-sg-dpv': '10', 'pid-sg-tau': '120', 'pid-sg-dead': '15',
    };
    for (const [id, v] of Object.entries(DEFAULTS)) {
        await expect(page.locator('#' + id), id).toHaveValue(v);
        await expect(page.locator('#' + id), id).toHaveAttribute('autocomplete', 'off');
    }
    // And the page agrees with them.
    await expect(page.locator('#pid-settings-state'))
        .toHaveText('sensor noise: Typical · style: Gain · Reset · Rate (field) · season: Winter · day: off');
    await expect(page.locator('#pid-eq-act-med')).toHaveText('hot water · reverse-acting');
    await expect(page.locator('#pid-eq-action')).toHaveText('Winter: hot water, reverse-acting.');
    await expect(page.locator('#pid-speed')).toHaveText('shown at 24× real time');
    await expect(page.locator('#pid-kc-val')).toHaveText('3.9');
    await expect(page.locator('#pid-ki-lbl')).toHaveText('Reset (rep/min)');
    await expect(page.locator('#pid-ki-val')).toHaveText('1.35');
    await expect(page.locator('#pid-kd-val')).toHaveText('0.00');
    await expect(page.locator('#pid-noise-val')).toHaveText('Typical');
    await expect(page.locator('#pid-sg-kc')).toHaveText('2.00');
    await expect(page.locator('#pid-sg-ti')).toHaveText('0.50');
    expect(errors).toEqual([]);
});

// The moving dots take the paint of the water each picture's caption names
// (on the reheat coil they run on down the duct past the coil, in the same
// paint): the site's heating paint, --heat-fill, where the caption says hot
// water, and --blue, the flow engine's own supply paint, where it says
// chilled water and on the fan's air. The owner's pick (2026-12-18) was for
// the 2-way valve, whose dots now change with the season; the rule carries
// it to every picture. Each dot's computed fill is read against the token's
// value resolved in the same page, so no colour is written here.
const DOT_PAINT = {
    winter: { fast: '--blue', med: '--heat-fill', slow: '--heat-fill', vhigh: '--heat-fill' },
    summer: { fast: '--blue', med: '--blue', slow: '--heat-fill', vhigh: '--heat-fill' },
};

// One picture's dots: how many, their distinct computed fills, the two
// tokens and the caption. A fresh probe element per token: a reused one can
// read stale (fill-token-misuse.spec.js, the resolve() note).
function readDots(k) {
    const tok = (name) => {
        const probe = document.createElement('span');
        probe.style.color = `var(${name})`;
        document.body.appendChild(probe);
        const v = getComputedStyle(probe).color;
        probe.remove();
        return v;
    };
    const dots = [...document.querySelectorAll(`#pid-eq-scene-${k} > g.flow-particles > circle`)];
    return {
        n: dots.length,
        fills: [...new Set(dots.map((c) => getComputedStyle(c).fill))],
        '--blue': tok('--blue'),
        '--heat-fill': tok('--heat-fill'),
        caption: document.getElementById(`pid-eq-act-${k}`).textContent,
    };
}
const dotsOf = (page, key) => page.evaluate(`(${readDots})(${JSON.stringify(key)})`);

// Change a select as the page hears it and read the picture's dots in the
// same task, with no frame between: the change handler rebuilds the pools
// before it returns, so a paint that arrived a frame later would be read
// here as the old one. Dispatched, not clicked, so nothing scrolls and the
// simulator stays on screen and running.
const changeThenDots = (page, sel, value, key) => page.evaluate(
    `(() => { const s = document.querySelector(${JSON.stringify(sel)}); s.value = ${JSON.stringify(value)};`
    + ` s.dispatchEvent(new Event('change', { bubbles: true })); return (${readDots})(${JSON.stringify(key)}); })()`);

function expectPaint(d, want, at) {
    expect(d.n, `${at}: the picture carries dots`).toBeGreaterThan(0);
    expect(d['--heat-fill'], 'sanity: the two paints differ').not.toBe(d['--blue']);
    expect(d.fills, `${at}: every dot in ${want}`).toEqual([d[want]]);
    expect(d.caption.startsWith('hot water'), `${at}: the paint follows the caption (${d.caption})`)
        .toBe(want === '--heat-fill');
}

for (const theme of ['dark', 'light']) {
    test(`the season: the dots are heating paint where the caption says hot water, in ${theme}`, async ({ browser, baseURL }) => {
        const context = await browser.newContext({ baseURL, colorScheme: theme });
        await context.addInitScript((t) => {
            try { localStorage.setItem('cf_theme', t); } catch (e) { /* private mode */ }
        }, theme);
        try {
            const page = await context.newPage();
            const errors = watchErrors(page);
            await open(page);
            await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
            await toRunning(page);
            // At load: the 2-way valve in Winter, once its first pool is built.
            await expect.poll(async () => (await dotsOf(page, 'med')).n).toBeGreaterThan(0);
            expectPaint(await dotsOf(page, 'med'), DOT_PAINT.winter.med, 'at load');
            // Each picture in each season, read at once after the change.
            // The season changes on the 2-way valve, the one picture whose
            // paint changes with it; the walk ends back on the valve.
            for (const season of ['summer', 'winter']) {
                expectPaint(await changeThenDots(page, '#pid-season', season, 'med'), DOT_PAINT[season].med,
                    `just after the change to ${season}`);
                for (const key of ['fast', 'slow', 'vhigh', 'med']) {
                    expectPaint(await changeThenDots(page, '#pid-proc', key, key), DOT_PAINT[season][key],
                        `${season} ${key}, just after the equipment change`);
                }
            }
            expect(errors).toEqual([]);
        } finally {
            await context.close();
        }
    });
}

// A pool emptied and built again keeps its paint: Pause empties the valve's
// pool and Run builds it again, in either season.
test('the season: the dots keep their paint when Pause and Run rebuild them', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await toRunning(page);
    for (const season of ['winter', 'summer']) {
        if (season === 'summer') {
            expectPaint(await changeThenDots(page, '#pid-season', 'summer', 'med'), DOT_PAINT.summer.med, 'summer');
        }
        await expect.poll(async () => (await dotsOf(page, 'med')).n).toBeGreaterThan(0);
        expectPaint(await dotsOf(page, 'med'), DOT_PAINT[season].med, `${season}, running`);
        await pause(page);
        await expect(particles(page, 'med')).toHaveCount(0);
        await page.click('#pid-run');
        await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'running');
        await expect.poll(async () => (await dotsOf(page, 'med')).n).toBeGreaterThan(0);
        expectPaint(await dotsOf(page, 'med'), DOT_PAINT[season].med, `${season}, after Pause and Run`);
    }
    expect(errors).toEqual([]);
});

// Two field notes, each in a closed fold (the owner's picks, 2026-12-18).
// The night: in About the day, straight after the freeze-protection
// sentence. The radiator: in the season note, beside its summer loop.
test('the notes: the night facts in About the day and the radiator line in the season note, in closed folds', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    const words = (el) => el.textContent.replace(/\s+/g, ' ').trim();

    const about = page.locator('#pid-day-about');
    await expect(page.locator('#pid-day')).toBeHidden();
    expect(await about.getAttribute('open'), 'About the day is closed').toBeNull();
    const night = about.locator('p', { hasText: 'most air handlers that take in outside air' });
    await expect(night).toHaveCount(1);
    expect(await night.evaluate(words)).toBe(
        'From field experience, not a standard: most air handlers that take in outside air keep the heating '
        + "valve anywhere from 10 % to 30 % open, depending on the unit's design, for freeze protection while "
        + 'the unit is off on a cold night. A fully closed valve is a greater hazard than a part-open one: it '
        + 'makes the coil more likely to freeze. It does isolate the coil, but only until the valve opens at '
        + 'the occupied time, and if the coil freezes, it is burst either way. '
        + 'On a summer night the fan is off, as here, on a job with no unoccupied cooling setpoint; with a '
        + 'setback, the fan would be on. A real discharge-air sensor keeps reading with the unit off, cold in '
        + 'winter and hot in summer, depending on whether the unit is in the building or on the roof and on how '
        + 'well its outdoor-air damper isolates; this model shows “off”.');
    expect(await night.evaluate((el) => el.previousElementSibling.textContent.replace(/\s+/g, ' ').trim()),
        'straight after the freeze-protection sentence').toMatch(/\(see Coil Freeze Protection\)\.$/);

    expect(await page.locator('#pid-settings').getAttribute('open'), 'Simulator settings is closed').toBeNull();
    expect(await page.locator('#pid-season-note').evaluate(words)).toContain(
        "the radiator's loop keeps running here in summer so there is still a loop to tune. From field "
        + "experience, a modulating radiator valve is uncommon; read the radiator's picture as any slow loop that "
        + "controls straight off zone temperature, such as a unit ventilator's valve. Each picture");
    expect(errors).toEqual([]);
});

test('Summer on the 2-way valve: 55 °F, and Add load warms the air so the output rises', async ({ page }) => {
    const errors = watchErrors(page);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    await page.evaluate(() => {
        const draw = window.drawPidStrip;
        window.drawPidStrip = function (canvas, hist, opts) {
            window.pidHistSeen = hist;
            window.pidProcSeen = { sp: opts.proc.sp, bias: opts.proc.bias };
            return draw.apply(this, arguments);
        };
    });
    await setNoise(page, 0);
    await setSeason(page, 'summer');
    await expect(page.locator('#pid-settings-state')).toHaveText(/ · season: Summer · day: off$/);
    await expect(page.locator('#pid-now-sp')).toHaveText('55.0 °F');
    await expect(page.locator('#pid-now-pv')).toHaveText('55.0 °F');
    await expect(page.locator('#pid-now-out')).toHaveText('62.5 %');
    await expect(page.locator('#pid-sp-level')).toHaveText('Setpoint 55.0 °F (as started) · one nudge = 1.5 °F');
    await expect(page.locator('#pid-load-what')).toHaveText('More load = warmer air onto the coil.');
    await expect(page.locator('#pid-loop-detail')).toContainText('process gain K ≈ −0.48 (cooling: the reading falls as the output rises; the tunings use its size).');

    // Add load: warmer air onto the coil. The reading climbs above setpoint
    // while the output rises to carry it (measured: a 55.73 °F peak, the
    // output 62.5 → 72.5 %), then the loop brings it back.
    const n = await sample(page);
    await page.click('#pid-load-add');
    expect(await sample(page), 'one chart width ahead').toBe(n + 600);
    const h = await page.evaluate(() => {
        const hist = window.pidHistSeen, out = [];
        for (let i = 0; i < hist.size; i++) out.push(hist.at(i));
        return out;
    });
    const peak = h.reduce((a, s) => (s.meas > a.meas ? s : a), h[0]);
    expect(peak.meas, 'the reading climbs above setpoint').toBeGreaterThan(55.5);
    expect(peak.u, 'while the output is above where it started').toBeGreaterThan(62.5);
    expect(h[h.length - 1].u, 'and the output settles higher').toBeGreaterThan(72);
    expect(h.every((s) => s.sp === 55), 'the setpoint drawn is the shown one').toBe(true);
    await expect(page.locator('#pid-now-out')).toHaveText('72.5 %');
    // The trend's scale and the Since readouts are in shown terms too: the
    // scene handed to the trend is the 55 °F one resting at 70 °F, and the
    // peak is measured from the shown setpoint (measured: 0.73 °F, back
    // inside after 90 s).
    expect(await page.evaluate(() => window.pidProcSeen)).toEqual({ sp: 55, bias: 70 });
    await expect(page.locator('#pid-peak')).toHaveText('0.73 °F');
    await expect(page.locator('#pid-back')).toHaveText('after 90 s');

    // Raise setpoint raises the shown setpoint.
    await page.click('#pid-sp-up');
    await expect(page.locator('#pid-now-sp')).toHaveText('56.5 °F');
    await expect(page.locator('#pid-sp-level')).toHaveText('Setpoint 56.5 °F (+1.5) · limit');

    // The step from rest's error is SP − PV as shown: with reset off a
    // heating valve stops short below setpoint (+) and a chilled-water one
    // short above it (−). With reset off the settling time reads "never",
    // and the resting error, past 5 % of the step, is red.
    await page.locator('#pid-ki').evaluate((el) => { el.value = '0'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.locator('#pid-kc').evaluate((el) => { el.value = '2'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await expect(page.locator('#pid-err')).toHaveText('-7.7 °F');
    await expect(page.locator('#pid-settle')).toHaveText('never');
    await expect(page.locator('#pid-err')).toHaveClass(/warn/);
    await setSeason(page, 'winter');
    await expect(page.locator('#pid-err')).toHaveText('+7.7 °F');
    await expect(page.locator('#pid-err')).toHaveClass(/warn/);
    await expect(page.locator('#pid-loop-detail')).toContainText('process gain K ≈ 0.48. ');
    expect(errors).toEqual([]);
});

test('Summer in metric: the 55 °F setpoint reads 12.8 °C', async ({ page }) => {
    const errors = watchErrors(page);
    await page.addInitScript(() => localStorage.setItem('cf_units', 'metric'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    await setSeason(page, 'summer');
    await expect(page.locator('#pid-now-sp')).toHaveText('12.8 °C');
    await expect(page.locator('#pid-sp-level')).toHaveText('Setpoint 12.8 °C (as started) · one nudge = 0.8 °C');
    await expect(page.locator('#pid-season-note')).toContainText('at 12.8 °C with chilled water');
    await expect(page.locator('#pid-season-note')).not.toContainText('°F');
    expect(errors).toEqual([]);
});

// The replay. The page and a Node run of the same engine, seeded with the
// page's own seed, take the same five paused changes; after each, the
// page's newest reading and output (data-meas, data-u: full precision, as
// the page shows them) must equal Node's as strings. One displayed reading
// would not do: it misses a loop whose random stream is one draw off about
// nine times in ten, where these five checkpoints miss none in a thousand
// seeds on the valve or the fan (measured for the season's design). In
// winter that makes the page's loop main's loop to the bit; in summer the
// valve's shown reading is 125 − the engine's.
function loadEngine() {
    const src = fs.readFileSync(path.join(__dirname, '..', 'html', 'scripts', 'pid-engine.js'), 'utf8');
    return vm.runInNewContext(src + '\n; ({ PID_PROC, pidNoiseSpec, pidRandom, createPidLoop })', {});
}

async function slidersNow(page) {
    return {
        Kc: parseFloat(await page.locator('#pid-kc').inputValue()),
        rep: parseFloat(await page.locator('#pid-ki').inputValue()),
        rate: parseFloat(await page.locator('#pid-kd').inputValue()),
    };
}

for (const [label, key, season] of [
    ['Winter, the 2-way valve', 'med', 'winter'],
    ['Winter, the fan', 'fast', 'winter'],
    ['Summer, the 2-way valve', 'med', 'summer'],
]) {
    test(`the replay: ${label} is the engine's loop to the bit through five changes`, async ({ page }) => {
        const errors = watchErrors(page);
        const E = loadEngine();
        const mirror = season === 'summer' ? 125 : null;
        // The page loads in Winter; the mirror applies from the season change.
        let inForce = null;
        const shown = (v) => (inForce === null ? v : inForce - v);
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await open(page);
        await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'paused');
        const seed = Number(await page.locator('#pid-canvas').getAttribute('data-seed'));
        expect(Number.isInteger(seed) && seed > 0, 'the page says which seed it drew').toBe(true);
        const random = E.pidRandom(seed);

        // A scene as startScene makes it: a loop settled at setpoint under
        // the sliders' tuning at Typical, and one chart width of prefill.
        let L = null;
        const scene = async (k) => {
            const t = await slidersNow(page);
            L = E.createPidLoop(E.PID_PROC[k], { random });
            L.Kc = t.Kc; L.rep = t.rep; L.rate = t.rate;
            L.setNoise(E.pidNoiseSpec(k, 2));
            L.loadPct = 0;
            L.settleAt(E.PID_PROC[k].sp);
            for (let i = 0; i <= 600; i++) L.step();
        };
        const same = async (at) => {
            const c = page.locator('#pid-canvas');
            expect(await c.getAttribute('data-sample'), at).toBe(String(L.n));
            expect(await c.getAttribute('data-meas'), at + ': the reading').toBe(String(shown(L.meas)));
            expect(await c.getAttribute('data-u'), at + ': the output').toBe(String(L.u));
        };
        await scene('med');                          // the page's load
        await same('at load');
        if (key !== 'med') {
            await page.selectOption('#pid-proc', key);
            await scene(key);
            await same('after the equipment change');
        }
        if (season === 'summer') {
            await setSeason(page, 'summer');
            await scene(key);                        // the season's restart
            inForce = mirror;
            await same('after the season change');
        }
        const proc = E.PID_PROC[key];
        const changes = [
            ['Load +', () => page.click('#pid-load-add'), () => { L.loadPct = 10; }],
            // One nudge of 10 % of the scene's step, in shown terms.
            ['Setpoint ▲', () => page.click('#pid-sp-up'), () => {
                L.sp = mirror === null
                    ? proc.sp + 0.1 * (proc.sp - proc.bias)
                    : mirror - ((mirror - proc.sp) + 0.1 * (proc.sp - proc.bias));
            }],
            ['Aggressive', () => page.click('#pid-preset-aggr'), async () => {
                const t = await slidersNow(page);
                L.Kc = t.Kc; L.rep = t.rep; L.rate = t.rate;
            }],
            ['noise to Noisy', () => setNoise(page, 3), () => { L.setNoise(E.pidNoiseSpec(key, 3)); }],
            ['Load −', () => page.click('#pid-load-sub'), () => { L.loadPct = 0; }],
        ];
        for (const [name, onPage, inNode] of changes) {
            await onPage();
            await inNode();
            for (let i = 0; i < 600; i++) L.step();
            await same('after ' + name);
        }
        expect(L.n).toBe(601 + 5 * 600);
        expect(errors).toEqual([]);
    });
}

// His first screen does not move with the season. Five tops, from the
// trend down to the settings fold, are read in Winter at load and again in
// Summer with the fold shut, in the same browser: dark theme, US units,
// open(), after the fonts and the card's entrance animation have finished.
// They must agree to half a pixel, at a laptop's 1280 × 800 and a phone's
// 390 × 844 (with touch as well: the touch floor makes rows taller). The
// two are compared with each other and not with pixel values written
// here, because a page top depends on the machine's font rendering. That
// Winter's tops are main's (d8b28e2, before the season existed) was
// measured when this was written: equal to 0.000 px at each size.
const FIRST_SCREEN_SELECTORS = ['#pid-canvas', '.pid-controls', '.pid-upset', '#pid-step', '#pid-settings'];
const FIRST_SCREEN_SIZES = [
    { w: 1280, h: 800, touch: false },
    { w: 390, h: 844, touch: false },
    { w: 390, h: 844, touch: true },
];

for (const at of FIRST_SCREEN_SIZES) {
    test(`the first screen holds in both seasons at ${at.w} × ${at.h}${at.touch ? ', touch' : ''}`, async ({ browser, baseURL }) => {
        const context = await browser.newContext({
            baseURL, viewport: { width: at.w, height: at.h }, colorScheme: 'dark',
            ...(at.touch ? { isMobile: true, hasTouch: true } : {}),
        });
        try {
            const page = await context.newPage();
            const errors = watchErrors(page);
            await open(page);
            await page.evaluate(() => document.fonts.ready);
            await page.evaluate(() => Promise.all(document.getAnimations()
                .filter((a) => a.effect && a.effect.getTiming().iterations !== Infinity)
                .map((a) => a.finished)));
            // Page coordinates, so opening the settings fold (which scrolls
            // it into view) cannot move a reading.
            const tops = () => page.evaluate((sels) => sels.map((s) => document.querySelector(s).getBoundingClientRect().top + window.scrollY), FIRST_SCREEN_SELECTORS);
            expect(await page.evaluate(() => window.scrollY)).toBe(0);
            const winter = await tops();
            // The five are in page order, so a reading that came back as
            // zeros or out of order cannot pass as "the same in both".
            winter.forEach((v, i) => expect(v, `Winter: ${FIRST_SCREEN_SELECTORS[i]}`).toBeGreaterThan(i ? winter[i - 1] : 0));
            await setSeason(page, 'summer');
            await page.click('#pid-settings > summary');           // and shut the fold again
            expect(await page.locator('#pid-settings').getAttribute('open')).toBeNull();
            await expect(page.locator('#pid-eq-act-med')).toHaveText('chilled water · direct-acting');
            const summer = await tops();
            summer.forEach((v, i) => {
                expect(Math.abs(v - winter[i]), `${FIRST_SCREEN_SELECTORS[i]}: Summer ${v}, Winter ${winter[i]}`).toBeLessThanOrEqual(0.5);
            });
            expect(errors).toEqual([]);
        } finally {
            await context.close();
        }
    });
}

// The first screen the owner picked (2026-12-16, picture C of three): a
// one-line introduction, Equipment and the four tunings on one row, and
// the three sliders under the trend, inside #pid-sim, just above Load and
// Setpoint. So a laptop opens on the equipment picture and the top of the
// moving trend. Tied to that picture's shape, not to its pixels.
test('the first screen: the equipment picture and the trend, with the sliders under it', async ({ page }) => {
    const errors = watchErrors(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(URL);

    const order = await page.evaluate(() => {
        const sim = document.getElementById('pid-sim');
        const canvas = document.getElementById('pid-canvas');
        const sliders = document.querySelector('.pid-controls');
        const upset = document.querySelector('.pid-upset');
        const before = (a, b) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
        const row = document.getElementById('pid-proc').closest('.form-row');
        return {
            allInsideSim: [canvas, sliders, upset].every((el) => sim.contains(el)),
            canvasBeforeSliders: before(canvas, sliders),
            slidersBeforeUpset: before(sliders, upset),
            tuningsInEquipmentRow: row !== null && [...document.querySelectorAll('[data-preset]')].every((b) => row.contains(b)),
        };
    });
    expect(order).toEqual({ allInsideSim: true, canvasBeforeSliders: true, slidersBeforeUpset: true, tuningsInEquipmentRow: true });

    const at = await page.evaluate(() => {
        const box = (sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return { top: r.top, bottom: r.bottom }; };
        return {
            scrollY: window.scrollY, h: window.innerHeight, strip: box('.pid-eq-strip'), canvasTop: box('#pid-canvas').top,
            proc: box('#pid-proc'), tunings: [...document.querySelectorAll('[data-preset]')].map((b) => b.getBoundingClientRect()).map((r) => ({ top: r.top, bottom: r.bottom })),
        };
    });
    expect(at.scrollY, 'no scroll').toBe(0);
    expect(at.tunings.length, 'four tunings').toBe(4);
    for (const t of at.tunings) {
        expect(t.top, 'a tuning sits beside Equipment, not under it').toBeLessThan(at.proc.bottom);
        expect(t.bottom, 'a tuning sits above the equipment picture').toBeLessThanOrEqual(at.strip.top);
    }
    expect(at.strip.top, 'the whole equipment picture is on screen').toBeGreaterThanOrEqual(0);
    expect(at.strip.bottom, 'the whole equipment picture is on screen').toBeLessThanOrEqual(at.h);
    expect(at.canvasTop, 'the top of the trend is on screen').toBeGreaterThanOrEqual(0);
    expect(at.canvasTop, 'the top of the trend is on screen').toBeLessThan(at.h);

    // The introduction's warning left it but not the page: read without
    // opening anything.
    const realSystem = page.locator('#main p', { hasText: 'not to hand you gains for a real system' });
    await expect(realSystem).toBeVisible();
    expect(await realSystem.evaluate((el) => el.closest('details') === null), 'outside every fold').toBe(true);

    await expect(page.getByRole('heading', { name: /continuous simulator/i })).toHaveCount(0);
    expect(errors).toEqual([]);
});
