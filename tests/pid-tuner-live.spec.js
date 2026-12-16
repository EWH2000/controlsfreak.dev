// Behaviour of the continuous PID tuner (simulators/pid-tuner.html): the
// running loop, Pause and the holds, the load and setpoint buttons, the
// readouts, the two closed folds, the sensor-noise adjuster, units and
// reduced motion. The loop's arithmetic, the noise sizes and the prose
// about the running loop are pinned engine-direct in pid-engine.spec.js;
// the trend's history in pid-strip.spec.js.
//
// Ground rules:
//  * page.clock.install() before goto, so the Date.now()-seeded noise is
//    the same on every run. Installing the clock does NOT stop it: a test
//    that counts samples calls pauseAt() once the page is running, reads
//    data-sample, and only then uses runFor().
//  * The loop holds while #pid-sim is off screen (the state at load on a
//    short viewport), so a test that needs it running scrolls the trend
//    into view and waits for data-run="running".
//  * A test whose claim depends on the noise sets the stop itself.
//  * "Paused" tests click Pause first; then each change runs the loop
//    exactly one chart width (600 samples) ahead and needs no clock.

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
        // measured 68.8 / 71.9 / 72.5 / 72.2 % one chart width after the press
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
    await expect(page.locator('#pid-peak')).toHaveText('1.08 °F');
    await expect(page.locator('#pid-back')).toHaveText('after 6:01 min');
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
    await expect(page.locator('#pid-back')).toHaveText('after 6:01 min');
    await expect(page.locator('#pid-back')).not.toHaveClass(/warn/);
    expect(errors).toEqual([]);
});

test('an unstable tuning hunts at Typical', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await setNoise(page, 2);
    await page.selectOption('#pid-proc', 'vhigh');
    await toRunning(page);
    await page.clock.pauseAt(FIXED + 60000);
    await page.click('#pid-preset-hot');
    const seen = new Set();
    for (let i = 0; i < 40 && !(seen.has('0%') && seen.has('100%')); i++) {
        await page.clock.runFor(500);
        seen.add((await page.locator('#pid-eq-out-pct').textContent()).trim());
    }
    expect(seen.has('0%') && seen.has('100%'), `output seen: ${[...seen].join(' ')}`).toBe(true);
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
    await expect(page.locator('#pid-step-state')).toContainText('settling > 8 min');

    await page.click('#pid-preset-aggr');
    await expect(page.locator('#pid-step-state')).toContainText('settling 86 s');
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

    // A response still hunting when the window ends prints no settling
    // time: reheat + Too Hot last enters the band 1 s before its 10-minute
    // window closes and leaves it again within one lag plus dead time
    // after it.
    await page.selectOption('#pid-proc', 'vhigh');
    await page.click('#pid-preset-hot');
    await expect(page.locator('#pid-settle')).toHaveText(/^> /);
    await expect(page.locator('#pid-settle')).toHaveClass(/warn/);
    // A response that settles late in the window and stays settled keeps
    // its time: the 2-way valve at Gain 5, Reset 0.5 enters the band at
    // 7:16 of its 8 minutes and does not leave it.
    await page.selectOption('#pid-proc', 'med');
    await page.locator('#pid-kc').evaluate((el) => { el.value = '5'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.locator('#pid-ki').evaluate((el) => { el.value = '0.5'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await expect(page.locator('#pid-settle')).toHaveText('7:16 min');
    await expect(page.locator('#pid-settle')).not.toHaveClass(/warn/);
    await expect(page.locator('#pid-step-state')).toHaveText(await composed());
    expect(errors).toEqual([]);
});

test('Simulator settings: closed, summarised, and Parameter Style still relabels', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    expect(await page.locator('#pid-settings').getAttribute('open')).toBeNull();
    await expect(page.locator('#pid-settings-state'))
        .toHaveText('sensor noise: Typical · style: Gain · Reset · Rate (field)');
    await page.click('#pid-settings > summary');
    const kiBefore = await page.locator('#pid-ki-lbl').textContent();
    await page.selectOption('#pid-conv', 'timeSec');
    await expect(page.locator('#pid-ki-lbl')).not.toHaveText(kiBefore);
    await expect(page.locator('#pid-ki-lbl')).toHaveText('Integral time (Ti, s)');
    await expect(page.locator('#pid-sg-ti-lbl')).toHaveText('Integral time (Ti, s)');
    await expect(page.locator('#pid-settings-state')).toHaveText(/Gain · Ti · Td \(seconds\)$/);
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

test('metric units: absolutes convert as absolutes, deltas as deltas; the sensor LCD stays canonical', async ({ page }) => {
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
    await expect(page.locator('#pid-eq-sensor-v')).toContainText('°F');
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

test('changing equipment restarts at setpoint and re-ranges rate', async ({ page }) => {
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
    await expect(page.locator('#pid-load-level')).toHaveText('Load as started');
    expect(await sample(page)).toBe(601);
    await expect(page.locator('#pid-last-change')).toHaveText('No change yet.');
    await expect(sr).toHaveText('Equipment changed. The loop starts at its setpoint.');
    await expect(sr).toHaveText(/^Step from rest\. Overshoot /);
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
