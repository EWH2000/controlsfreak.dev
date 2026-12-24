// The PID tuner's day in the building (simulators/pid-tuner.html with the
// Day select on): the panel, fast-forward, the night, midnight, the
// readouts and the cells with no day. The day's model, its driver and its
// report text are pinned engine-direct in pid-day.spec.js; the trend's
// day-off drawing in pid-strip.spec.js. The page with the day off is
// tests/pid-tuner-live.spec.js, which this file leaves alone.
//
// Ground rules (as pid-tuner-live.spec.js):
//  * page.clock.install() before goto, and pauseAt() before any count, so
//    runFor() is the only thing that moves the page's clock; rAF then
//    fires every 16 ms of it.
//  * The loop holds while #pid-sim is off screen, and with the day on it
//    also holds at the landing until #pid-day has been on screen once.
//  * The tuner seeds its noise from the clock, so a figure that depends on
//    the noise sets the noise to Perfect first.

const { test, expect } = require('@playwright/test');

// A day takes about a minute of page clock, and each step is a round trip.
test.describe.configure({ timeout: 150000 });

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
    await page.clock.pauseAt(FIXED + 60000);
}
async function openSettings(page) {
    if (await page.locator('#pid-settings').getAttribute('open') === null) {
        await page.click('#pid-settings > summary');
    }
}
// Turn the day on (a swing in °F, as the option values are) and bring the
// day's panel on screen, so the run is not held at the landing.
async function dayOn(page, swing = '20', see = true) {
    await openSettings(page);
    await page.selectOption('#pid-day-select', swing);
    if (see) {
        await page.locator('#pid-day').scrollIntoViewIfNeeded();
        await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', /running|paused/);
    }
}
// A fresh report from an IntersectionObserver on #pid-day, which comes
// after the browser's next frame, not at the scroll. Since
// codebase-issues #385 the page measures the panel itself when the day
// starts again, and its observer only releases the hold; the tests that
// waited here before that fix still do.
async function panelReported(page) {
    await page.evaluate(() => new Promise((resolve) => {
        const io = new IntersectionObserver(() => { io.disconnect(); resolve(); });
        io.observe(document.getElementById('pid-day'));
    }));
}
async function setNoise(page, stop) {
    await openSettings(page);
    await page.locator('#pid-noise').fill(String(stop));
}
const text = (page, id) => page.locator('#' + id).textContent();
const sample = async (page) => Number(await page.locator('#pid-canvas').getAttribute('data-sample'));
const ffLabel = (page) => page.locator('#pid-day-ff-label').textContent();
const secsOf = (t) => {
    const m = t.match(/(\d\d):(\d\d):(\d\d)/);
    return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
};
// Fast-forward from here to its landing; returns the page-clock ms it took.
// Given the landing ('HH:MM'), it steps 250 ms at a time until 20 building
// minutes before it and then one frame at a time, so the test reads the
// page on the landing's own frame, before the loop-pace run moves on.
async function ffToLanding(page, landing = null, coarse = 250) {
    const target = landing ? secsOf(landing + ':00') : null;
    await page.click('#pid-day-ff');
    let ms = 0;
    while (await ffLabel(page) !== 'Fast-forward') {
        let step = coarse;
        if (target !== null && (target - secsOf(await text(page, 'pid-now-time')) + 86400) % 86400 < 1200) step = 16;
        await page.clock.runFor(step);
        ms += step;
        if (ms > 120000) throw new Error('fast-forward never landed');
    }
    return ms;
}

test('day off at load: the select reads Off and the day takes no room', async ({ page }) => {
    await open(page);
    await expect(page.locator('#pid-day-select')).toHaveValue('off');
    for (const id of ['pid-day', 'pid-day-report', 'pid-day-go']) {
        expect(await page.locator('#' + id).boundingBox(), id).toBeNull();
    }
    await expect(page.locator('#pid-settings-state')).toContainText('· day: off');
    for (const id of ['pid-day-select']) {
        await expect(page.locator('#' + id)).toHaveAttribute('autocomplete', 'off');
    }
});

test('day off under reduced motion: paused at load with one chart width drawn', async ({ browser, baseURL }) => {
    const ctx = await browser.newContext({ baseURL, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await open(page);
    await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'paused');
    expect(await sample(page)).toBe(601);
    await ctx.close();
});

// The distance from the live trend's bottom to the sliders' top, day off and
// day on, in the same browser. Measured when this was written: it grows by
// 342 px at 1280 × 800, and at 390 × 844 by 401 px, 433 px with touch
// emulation (the touch floor makes the buttons and the fold's summary
// taller), against the allowance of 360 and 440 px. A narrow phone,
// 360 × 800 with touch emulation, has an allowance of its own
// (codebase-issues #384).
for (const at of [{ w: 1280, h: 800, max: 360 }, { w: 390, h: 844, max: 440 }, { w: 390, h: 844, max: 440, touch: true },
    { w: 360, h: 800, max: 520, touch: true }]) {
    test(`the day on adds at most ${at.max} px between the trend and the sliders at ${at.w} × ${at.h}${at.touch ? ', touch' : ''}`, async ({ browser, baseURL }) => {
        const ctx = await browser.newContext({
            baseURL, viewport: { width: at.w, height: at.h }, isMobile: !!at.touch, hasTouch: !!at.touch,
        });
        const page = await ctx.newPage();
        await open(page);
        const gap = () => page.evaluate(() => document.querySelector('.pid-controls').getBoundingClientRect().top
            - document.getElementById('pid-canvas').getBoundingClientRect().bottom);
        // Measured after a few frames each way, so both sides carry their
        // painted words (the chart bar's speed text, the day line).
        await page.clock.runFor(500);
        const off = await gap();
        await dayOn(page, '20', false);
        await page.clock.runFor(500);
        const on = await gap();
        expect(on - off).toBeGreaterThan(0);
        expect(on - off).toBeLessThanOrEqual(at.max);
        await ffMovesNoBox(page, gap);
        await ctx.close();
    });
}

// Fast-forward moves no box: the button keeps its width and the bar its
// rows when the label swaps, and the speed text beside Pause does not wrap,
// so nothing between the live trend and the sliders moves. `gap` is read
// with the day on, before the press.
async function ffMovesNoBox(page, gap) {
    const on = await gap();
    const ffBox = () => page.locator('#pid-day-ff').boundingBox();
    const before = await ffBox();
    await page.locator('#pid-day').scrollIntoViewIfNeeded();
    await page.click('#pid-day-ff');
    await page.clock.runFor(100);
    await expect(page.locator('#pid-day-ff')).toHaveAttribute('aria-pressed', 'true');
    const during = await ffBox();
    expect(during.width).toBe(before.width);
    expect(during.height).toBe(before.height);
    expect(await gap()).toBe(on);
}

// A narrower phone (codebase-issues #384), with the press made from a
// running loop. The room the day takes is checked by the test above at its
// own sizes; this one checks Fast-forward alone.
test('Fast-forward moves no box at 360 × 800', async ({ browser, baseURL }) => {
    const ctx = await browser.newContext({ baseURL, viewport: { width: 360, height: 800 } });
    const page = await ctx.newPage();
    await open(page);
    const gap = () => page.evaluate(() => document.querySelector('.pid-controls').getBoundingClientRect().top
        - document.getElementById('pid-canvas').getBoundingClientRect().bottom);
    await dayOn(page, '20', false);
    await page.clock.runFor(500);
    await ffMovesNoBox(page, gap);
    await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'running');
    await ctx.close();
});

test('day on (valve): 06:48:00, held until the panel is seen, then the 07:00 start at loop pace', async ({ browser, baseURL }) => {
    // A phone, so the settings fold sits far below the day's panel.
    const ctx = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const errors = watchErrors(page);
    await open(page);
    await openSettings(page);
    await page.locator('#pid-day-select').scrollIntoViewIfNeeded();
    await page.selectOption('#pid-day-select', '20');
    await expect(page.locator('#pid-now-time')).toHaveText('Building time 06:48:00');
    await expect(page.locator('#pid-day-line')).toHaveText('Building time 06:48 · outdoor 20 °F · air handler off until 07:00');
    await page.clock.runFor(200);
    await expect(page.locator('#pid-sr-status')).toHaveText('Day on. The day starts at building time 06:48; the air handler starts at 07:00.');
    expect(await page.locator('#pid-day').boundingBox().then((b) => b.y + b.height < 0)).toBe(true);
    await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'held');
    await page.clock.runFor(3000);
    await expect(page.locator('#pid-now-time')).toHaveText('Building time 06:48:00');
    // the note's link brings the panel on screen; the run goes
    await expect(page.locator('#pid-day-go')).toBeVisible();
    await page.click('#pid-day-go a');
    await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'running');
    // 12 minutes at 24× is 30 s; the start, its words and its announcement
    await page.clock.runFor(30500);
    await expect(page.locator('#pid-now-time')).toContainText('Building time 07:00:');
    await expect(page.locator('#pid-last-change')).toContainText('Last change: the air handler started at 07:00,');
    await expect(page.locator('#pid-sr-status')).toHaveText('07:00: the air handler started.');
    expect(await page.locator('#pid-canvas').getAttribute('data-ticks')).toContain('OCC@07:00:00');
    await expect(page.locator('#pid-day-today')).toContainText('Today: started at 07:00;');
    expect(errors).toEqual([]);
    await ctx.close();
});

test('fast-forward: landing to landing at about a day a minute, through midnight to a Yesterday line', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await dayOn(page);
    expect(await sample(page)).toBe(30600);                         // the run-up from 00:00, 0.8 s a sample
    const day1 = await ffToLanding(page, '17:48');
    expect(day1 / 1000, 'morning to evening').toBeGreaterThan(27.5 * 0.9);
    expect(day1 / 1000).toBeLessThan(27.5 * 1.1);
    await expect(page.locator('#pid-now-time')).toHaveText('Building time 17:48:00');
    expect(await sample(page), 'the live trend ends on the landing').toBe(30600 + 49500);
    await page.clock.runFor(200);
    await expect(page.locator('#pid-sr-status')).toHaveText('Fast-forward stopped at 17:48. The air handler stops at 18:00.');
    await expect(page.locator('#pid-speed')).toHaveText('shown at 24× real time');
    await expect(page.locator('#pid-day-yday')).toHaveText('');
    const day2 = await ffToLanding(page, '06:48');
    expect(day2 / 1000, 'evening to morning').toBeGreaterThan(32.5 * 0.9);
    expect(day2 / 1000).toBeLessThan(32.5 * 1.1);
    await expect(page.locator('#pid-now-time')).toHaveText('Building time 06:48:00');
    await page.clock.runFor(200);
    await expect(page.locator('#pid-sr-status')).toHaveText("Fast-forward stopped at 06:48. The air handler starts at 07:00. The day's trend started again at midnight.");
    await expect(page.locator('#pid-day-yday')).toContainText('Yesterday: started at 07:00; inside ±1 °F after');
    await expect(page.locator('#pid-day-today')).toHaveText('Today: the air handler starts at 07:00.');
    expect(errors).toEqual([]);
});

test('fast-forward: a second press stops it and the loop carries on, same count and clock', async ({ page }) => {
    await open(page);
    await dayOn(page);
    await page.click('#pid-day-ff');
    await expect(page.locator('#pid-day-ff')).toHaveAccessibleName('Stop fast-forward');
    await expect(page.locator('#pid-day-ff')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#pid-speed')).toHaveText('about a day a minute');
    const s0 = await sample(page);
    await page.clock.runFor(5000);
    // The live trend holds, but its count still moves with the words.
    expect(await sample(page) - s0, 'about 1,800 samples a second on the valve').toBeGreaterThan(7000);
    await page.click('#pid-day-ff');
    await expect(page.locator('#pid-day-ff')).toHaveAccessibleName('Fast-forward');
    // The stop paints at once: the count and the clock agree (the day's
    // samples are 0.8 s each, counted from 00:00 on this morning).
    const s1 = await sample(page);
    expect(secsOf(await text(page, 'pid-now-time'))).toBe(Math.floor(s1 * 0.8 + 1e-6));
    await page.clock.runFor(2000);
    // Pause, so the 5 Hz words and the count are read on the same sample.
    await page.click('#pid-run');
    await page.clock.runFor(300);
    const s2 = await sample(page), t2 = await text(page, 'pid-now-time');
    expect(s2 - s1, 'about 30 samples a second, from the same count').toBeGreaterThanOrEqual(59);
    expect(s2 - s1).toBeLessThanOrEqual(62);
    expect(t2).toMatch(/^Building time \d\d:\d\d:\d\d · paused$/);
    expect(secsOf(t2), 'the same building clock, no restart').toBe(Math.floor(s2 * 0.8 + 1e-6));
});

test('fast-forward: Pause stops it and pauses; a hidden tab and off screen hold it', async ({ page }) => {
    await open(page);
    await dayOn(page);
    await page.click('#pid-day-ff');
    await page.clock.runFor(1000);
    // hidden tab
    const setHidden = (h) => page.evaluate((hide) => {
        Object.defineProperty(document, 'hidden', { value: hide, configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
    }, h);
    await setHidden(true);
    await page.clock.runFor(100);
    const a = await text(page, 'pid-now-time');
    await page.clock.runFor(2000);
    expect(await text(page, 'pid-now-time'), 'held while hidden').toBe(a);
    await expect(page.locator('#pid-day-ff')).toHaveAccessibleName('Stop fast-forward');
    await setHidden(false);
    await page.clock.runFor(1000);
    expect(await text(page, 'pid-now-time'), 'and on again').not.toBe(a);
    // off screen
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'held');
    const b = await text(page, 'pid-now-time');
    await page.clock.runFor(2000);
    expect(await text(page, 'pid-now-time'), 'held off screen').toBe(b);
    await page.locator('#pid-day').scrollIntoViewIfNeeded();
    await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'running');
    await page.clock.runFor(1000);
    expect(await text(page, 'pid-now-time')).not.toBe(b);
    // Pause
    await page.click('#pid-run');
    await expect(page.locator('#pid-day-ff')).toHaveAccessibleName('Fast-forward');
    await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'paused');
    const c = await text(page, 'pid-now-time');
    await page.clock.runFor(2000);
    expect(await text(page, 'pid-now-time')).toBe(c);
    expect(c).toMatch(/ · paused$/);
});

test('mid-run: an equipment change restarts at its landing; a units change repaints in °C', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await dayOn(page);
    await page.clock.runFor(2000);
    await page.selectOption('#pid-proc', 'fast');
    await expect(page.locator('#pid-now-time')).toHaveText('Building time 06:58:00');
    await page.clock.runFor(200);
    await expect(page.locator('#pid-sr-status')).toContainText('The day starts at building time 06:58; the air handler starts at 07:00.');
    await page.click('#pid-day-ff');
    await page.clock.runFor(10000);
    await page.locator('.wk-tool .units-btn[data-units="metric"]').click();
    await page.clock.runFor(400);
    await expect(page.locator('#pid-day-line')).toContainText(/outdoor −?\d+\.\d °C/);
    await expect(page.locator('#pid-day-legend')).toContainText('±25 Pa');
    await expect(page.locator('#pid-day-select option[value="20"]')).toHaveText('On · 11.1 °C outdoor swing');
    expect(errors).toEqual([]);
});

// The picture's dots and the readouts change in the same frame at the
// schedule's edges (codebase-issues #390): the readouts are otherwise
// written at 5 Hz, so the dots could empty while the reading still showed
// a number. A MutationObserver on the scene's flow path records the
// readouts when the frame that wrote the density has finished.
test('at 07:00 and at 18:00 the readouts change in the frame the dots do', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await dayOn(page);
    await page.evaluate(() => {
        const path = document.querySelector('#pid-eq-scene-med [data-flow]');
        const read = (id) => document.getElementById(id).textContent;
        let last = path.getAttribute('data-flow-density');
        window.__densLog = [];
        new MutationObserver(() => {
            const d = path.getAttribute('data-flow-density');
            if (d === last) return;
            last = d;
            window.__densLog.push({
                d, pv: read('pid-now-pv'), sp: read('pid-now-sp'), out: read('pid-now-out'),
                face: read('pid-eq-sensor-v'), pct: read('pid-eq-out-pct'),
            });
        }).observe(path, { attributes: true, attributeFilter: ['data-flow-density'] });
    });
    const log = () => page.evaluate(() => window.__densLog.splice(0));
    await expect(page.locator('#pid-now-pv')).toHaveText('off');
    await page.clock.runFor(31000);                                // past 07:00 at loop pace
    const start = await log();
    expect(start.length, 'the dots start at 07:00').toBeGreaterThan(0);
    expect(start[0].d).not.toBe('0.05');
    expect(start[0].pv, 'a reading in the frame the dots start').not.toBe('off');
    expect(start[0].face).not.toBe('----');
    await ffToLanding(page, '17:48');
    await page.clock.runFor(200);
    await log();
    await page.clock.runFor(31000);                                // past 18:00 at loop pace
    const stop = (await log()).filter((r) => r.d === '0.05');
    expect(stop.length, 'the dots empty at 18:00').toBe(1);
    expect(stop[0], 'off in the frame the dots empty').toEqual(expect.objectContaining({
        pv: 'off', sp: '—', out: '0.0 %', face: '----', pct: '0%',
    }));
    expect(errors).toEqual([]);
});

test('the air handler off: no reading, 0 %, and every control still works', async ({ page }) => {
    const errors = watchErrors(page);
    await open(page);
    await dayOn(page);
    await ffToLanding(page, '17:48');
    await page.clock.runFor(31000);                                // past 18:00 at loop pace
    await expect(page.locator('#pid-now-pv')).toHaveText('off');
    await expect(page.locator('#pid-now-sp')).toHaveText('—');
    await expect(page.locator('#pid-now-out')).toHaveText('0.0 %');
    await expect(page.locator('#pid-eq-sensor-v')).toHaveText('----');
    await expect(page.locator('#pid-eq-out-pct')).toHaveText('0%');
    await expect(page.locator('#pid-peak')).toHaveText('—');
    await expect(page.locator('#pid-back')).toHaveText('—');
    await expect(page.locator('#pid-last-change')).toContainText('Last change: the air handler stopped at 18:00,');
    expect(await page.locator('#pid-canvas').getAttribute('data-meas')).toBe('');
    await page.click('#pid-load-add');
    await page.click('#pid-sp-up');
    await page.click('#pid-preset-aggr');
    await page.locator('#pid-kc').fill('2');
    await setNoise(page, 4);
    await page.clock.runFor(1000);
    await expect(page.locator('#pid-last-change'), 'no Since while nothing runs').toContainText('the air handler stopped at 18:00');
    await expect(page.locator('#pid-load-level')).toHaveText('Load +1 (needs +10 % output) · the day: from 07:00');
    await expect(page.locator('#pid-sp-level')).toHaveText('Setpoint 71.5 °F from 07:00 (+1.5) · limit');
    const ticks = await page.locator('#pid-day-canvas').getAttribute('data-ticks');
    for (const c of ['L+@18:0', 'SP@18:0', 'T@18:0']) expect(ticks).toContain(c);
    expect(errors).toEqual([]);
});

test('a change while the day runs ticks both trends on the same building minute, and Since measures it', async ({ page }) => {
    await open(page);
    await dayOn(page);
    await page.clock.runFor(31000);                                // 07:00 and on
    const hhmm = (sec) => String(Math.floor(sec / 3600)).padStart(2, '0') + ':' + String(Math.floor(sec / 60) % 60).padStart(2, '0');
    for (const [sel, code, words] of [
        ['#pid-load-add', 'L+', 'load added'],
        ['#pid-sp-up', 'SP', 'setpoint raised'],
        ['#pid-preset-aggr', 'T', 'tuning set to Aggressive'],
    ]) {
        await page.click(sel);
        await page.clock.runFor(1000);
        const live = await page.locator('#pid-canvas').getAttribute('data-ticks');
        const m = live.match(new RegExp(code.replace('+', '\\+') + '@(\\d\\d:\\d\\d:\\d\\d)'));
        expect(m, live).not.toBeNull();
        // One sample carries both ticks; the live trend stamps it with the
        // sample's end and the day's bins file it by its start, so across
        // a minute boundary the day's minute is the one before.
        const at = secsOf(m[1]);
        const day = await page.locator('#pid-day-canvas').getAttribute('data-ticks');
        expect([hhmm(at), hhmm(at - 1)].some((x) => day.includes(code + '@' + x)), code + ' ' + m[1] + ' / ' + day).toBe(true);
        await expect(page.locator('#pid-last-change')).toContainText('Last change: ' + words + ',');
    }
    await expect(page.locator('#pid-load-level')).toContainText(/^Load \+1 \(needs \+10 % output\) · the day: [+−]\d+\.\d % output$/);
});

test('the radiator: 62 °F set back at night, the readouts say so, and the recovery is reported', async ({ page }) => {
    await open(page);
    await page.selectOption('#pid-proc', 'slow');
    await dayOn(page);
    await expect(page.locator('#pid-now-sp')).toHaveText('62.0 °F');
    await expect(page.locator('#pid-sp-level')).toHaveText('Setpoint 62.0 °F (set back 10 °F until 07:00) · one nudge = 0.7 °F');
    await expect(page.locator('#pid-day-line')).toContainText('· set back to 62.0 °F until 07:00');
    await expect(page.locator('#pid-day-today')).toHaveText('Today: set back to 62.0 °F until 07:00.');
    await expect(page.locator('#pid-day-legend')).toContainText('Shaded: setpoint set back.');
    await page.click('#pid-sp-up');
    await expect(page.locator('#pid-sp-level')).toHaveText('Setpoint 62.7 °F (set back 10 °F until 07:00; nudged +0.7 °F) · limit');
    await page.click('#pid-sp-down');
    await page.clock.runFor(31000);                                // 06:00 + 30 s at 120× is 07:00
    await expect(page.locator('#pid-now-sp')).toHaveText('72.0 °F');
    await page.clock.runFor(200);
    await expect(page.locator('#pid-last-change')).toContainText('setpoint back up from the setback at 07:00');
    await ffToLanding(page, '17:00');
    await expect(page.locator('#pid-day-today')).toContainText(/^Today: setpoint back up at 07:00; inside ±1 °F after \d+ min/);
});

test('cells with no day: the reheat coil and the radiator in summer turn the day off and say why', async ({ page }) => {
    await open(page);
    await dayOn(page);
    await page.selectOption('#pid-proc', 'vhigh');
    await expect(page.locator('#pid-day-select')).toHaveValue('off');
    await expect(page.locator('#pid-day-select')).toBeDisabled();
    await expect(page.locator('#pid-day-sub')).toHaveText('No day for the reheat coil.');
    expect(await page.locator('#pid-day').boundingBox()).toBeNull();
    await page.clock.runFor(200);
    await expect(page.locator('#pid-sr-status')).toContainText('Day off: no day for the reheat coil.');
    await page.selectOption('#pid-proc', 'slow');
    await expect(page.locator('#pid-day-select')).toBeEnabled();
    await expect(page.locator('#pid-day-select'), 'moving back leaves the day off').toHaveValue('off');
    await page.selectOption('#pid-day-select', '30');
    await page.selectOption('#pid-season', 'summer');
    await expect(page.locator('#pid-day-select')).toHaveValue('off');
    await expect(page.locator('#pid-day-select')).toBeDisabled();
    await expect(page.locator('#pid-day-sub')).toHaveText('No day for the radiator in summer: a radiator only heats.');
    await page.clock.runFor(200);
    await expect(page.locator('#pid-sr-status')).toContainText('Day off: no day for the radiator in summer.');
});

test('Turn the day off does what the select\'s Off does', async ({ page }) => {
    await open(page);
    await dayOn(page);
    await page.clock.runFor(1000);
    await page.click('#pid-day-off');
    await expect(page.locator('#pid-day-select')).toHaveValue('off');
    expect(await page.locator('#pid-day').boundingBox()).toBeNull();
    expect(await page.locator('#pid-day-report').boundingBox()).toBeNull();
    await expect(page.locator('#pid-now-time')).toHaveText(/^Time since the day was turned off: /);
    await expect(page.locator('#pid-settings-state')).toContainText('· day: off');
    await page.clock.runFor(200);
    await expect(page.locator('#pid-sr-status')).toHaveText('Day off. The loop starts at its setpoint.');
    expect(await sample(page)).toBeGreaterThanOrEqual(601);
    expect(await sample(page)).toBeLessThan(700);
    await page.selectOption('#pid-day-select', '20');
    await page.selectOption('#pid-day-select', 'off');
    await expect(page.locator('#pid-now-time')).toHaveText(/^Time since the day was turned off: /);
    // From the keyboard the button hides with its panel: focus goes to the
    // Day select, or to the settings fold's summary while the fold is shut.
    await page.selectOption('#pid-day-select', '20');
    await page.focus('#pid-day-off');
    await page.keyboard.press('Enter');
    await expect(page.locator('#pid-day-select')).toHaveValue('off');
    await expect(page.locator('#pid-day-select')).toBeFocused();
    await page.selectOption('#pid-day-select', '20');
    await page.click('#pid-settings > summary');
    expect(await page.locator('#pid-settings').getAttribute('open')).toBeNull();
    await page.focus('#pid-day-off');
    await page.keyboard.press('Enter');
    await expect(page.locator('#pid-settings > summary')).toBeFocused();
});

test('after an equipment change with the day on, the run holds at the landing until the panel is seen (phone)', async ({ browser, baseURL }) => {
    const ctx = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await open(page);
    await dayOn(page);
    await page.locator('#pid-proc').scrollIntoViewIfNeeded();
    const where = () => page.evaluate(() => ({
        day: document.getElementById('pid-day').getBoundingClientRect().top,
        sim: document.getElementById('pid-sim').getBoundingClientRect(),
        vh: innerHeight,
    }));
    const w = await where();
    expect(w.day, 'the day panel is below the screen').toBeGreaterThan(w.vh);
    expect(w.sim.top < w.vh && w.sim.bottom > 0, 'the simulator is on screen').toBe(true);
    await panelReported(page);
    await page.selectOption('#pid-proc', 'fast');
    await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'held');
    await expect(page.locator('#pid-now-time')).toHaveText('Building time 06:58:00');
    await page.clock.runFor(3000);
    await expect(page.locator('#pid-now-time')).toHaveText('Building time 06:58:00');
    await page.locator('#pid-day').scrollIntoViewIfNeeded();
    await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'running');
    await page.clock.runFor(1000);
    await expect(page.locator('#pid-now-time')).not.toHaveText('Building time 06:58:00');
    await ctx.close();
});

// Whether the panel has been seen is decided, when the day starts again,
// from where the panel is at that moment and not from the observer's last
// report, which comes a frame later (codebase-issues #385). So a change made
// in the same task as the scroll that took the panel off screen holds at the
// landing, as one made a frame later does.
test('a day started again in the same task as the scroll that hid the panel holds at the landing (phone)', async ({ browser, baseURL }) => {
    const ctx = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await open(page);
    await dayOn(page);
    await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'running');
    await panelReported(page);
    const at = await page.evaluate(() => {
        const panel = document.getElementById('pid-day');
        window.scrollBy({ top: panel.getBoundingClientRect().bottom + 10, behavior: 'instant' });
        const sel = document.getElementById('pid-proc');
        sel.value = 'fast';
        sel.dispatchEvent(new Event('change', { bubbles: true }));
        return {
            run: document.getElementById('pid-sim').getAttribute('data-run'),
            panelBottom: panel.getBoundingClientRect().bottom,
            simBottom: document.getElementById('pid-sim').getBoundingClientRect().bottom,
        };
    });
    expect(at.panelBottom, 'the panel is above the screen').toBeLessThan(0);
    expect(at.simBottom, 'the simulator is still on screen').toBeGreaterThan(0);
    expect(at.run, 'held at once').toBe('held');
    await expect(page.locator('#pid-now-time')).toHaveText('Building time 06:58:00');
    await page.clock.runFor(3000);
    await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'held');
    await expect(page.locator('#pid-now-time')).toHaveText('Building time 06:58:00');
    await page.locator('#pid-day').scrollIntoViewIfNeeded();
    await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'running');
    await ctx.close();
});

test('a season change that turns the day off while the run was held starts the loop again', async ({ browser, baseURL }) => {
    const ctx = await browser.newContext({ baseURL, viewport: { width: 1280, height: 800 } });
    const page = await ctx.newPage();
    await open(page);
    await page.selectOption('#pid-proc', 'slow');
    await dayOn(page);
    // the simulator's lower part on screen, the day's panel above it off
    await page.evaluate(() => window.scrollBy({ top: document.getElementById('pid-sim').getBoundingClientRect().bottom - 405, behavior: 'instant' }));
    expect(await page.evaluate(() => document.getElementById('pid-day').getBoundingClientRect().bottom)).toBeLessThan(0);
    await panelReported(page);
    await page.selectOption('#pid-day-select', '30');
    await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'held');
    await page.selectOption('#pid-season', 'summer');
    await expect(page.locator('#pid-day-select')).toHaveValue('off');
    await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'running');
    const s0 = await sample(page);
    await page.clock.runFor(1000);
    expect(await sample(page)).toBeGreaterThan(s0);
    await ctx.close();
});

test('fast-forward: the picture holds, its gauge and sensor face too, and catches up at the stop', async ({ page }) => {
    await open(page);
    await dayOn(page);
    await page.clock.runFor(40000);                                // past 07:00 at loop pace
    const face = async () => [await text(page, 'pid-eq-out-pct'), await page.locator('#pid-eq-sensor-v').innerHTML()];
    await page.click('#pid-day-ff');
    const f0 = await face(), out0 = await text(page, 'pid-now-out');
    await page.clock.runFor(5000);
    expect(await text(page, 'pid-now-out'), 'the words run on').not.toBe(out0);
    expect(await face(), 'the faces hold').toEqual(f0);
    // A units flip during the fast-forward redraws the held sensor face
    // in the new units; the reading it shows is still the held one.
    await page.click('.wk-tool .units-btn[data-units="metric"]');
    await expect(page.locator('#pid-eq-sensor-v')).toContainText('°C');
    await page.click('.wk-tool .units-btn[data-units="us"]');
    expect(await face(), 'the held face, back in US').toEqual(f0);
    await page.click('#pid-day-ff');
    const u = Number(await page.locator('#pid-canvas').getAttribute('data-u'));
    await expect(page.locator('#pid-eq-out-pct')).toHaveText(Math.round(u) + '%');
});

test('the report follows the reading into the band and to setpoint at once, not on the next minute', async ({ page }) => {
    // The fan, Perfect: inside ±0.1 in. w.c. a few seconds after 07:00 and
    // at setpoint some seconds later, both inside the first minute.
    await open(page);
    await page.selectOption('#pid-proc', 'fast');
    await setNoise(page, 0);
    await dayOn(page);
    await expect(page.locator('#pid-now-time')).toHaveText('Building time 06:58:00');
    await page.clock.runFor(33750);                                // 2 min 15 s at 4×: 07:00:15
    await expect(page.locator('#pid-now-time')).toHaveText(/^Building time 07:00:1\d$/);
    await expect(page.locator('#pid-day-today')).toHaveText(/^Today: started at 07:00; inside ±0\.1 in\. w\.c\. after \d s; not at setpoint yet\.$/);
    await page.clock.runFor(2500);                                 // 07:00:25
    await expect(page.locator('#pid-now-time')).toHaveText(/^Building time 07:00:2\d$/);
    await expect(page.locator('#pid-day-today')).toContainText('Occupied since the reading reached setpoint: outside the band 0 s of');
    // In its first minute at setpoint the line keeps count each second,
    // so its "of N s" never sits still while the trend shows the loop
    // holding: 5 s here is 20 s of the fan's building time.
    const ofSecs = async () => Number((await text(page, 'pid-day-today')).match(/outside the band 0 s of (\d+) s,/)[1]);
    const before = await ofSecs();
    await page.clock.runFor(5000);
    expect(await ofSecs()).toBeGreaterThanOrEqual(before + 15);
});

test('reduced motion: Fast-forward from the paused load lands with one day-trend paint, still paused', async ({ browser, baseURL }) => {
    const ctx = await browser.newContext({ baseURL, reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await open(page);
    await dayOn(page);
    await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'paused');
    // the run note says what a paused change does with the day on
    await expect(page.locator('#pid-run-note')).toContainText('stopping just before 07:00, 18:00 or midnight; a change made at that stop runs on through it.');
    // a flip of the media query mid-page changes nothing about the run state
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.clock.runFor(200);
    await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'paused');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const paints = Number(await page.locator('#pid-day-canvas').getAttribute('data-day-paints'));
    await page.click('#pid-day-ff');
    // from Paused it goes straight to its stop: the chart bar does not
    // claim a day a minute
    await expect(page.locator('#pid-speed')).toHaveText('fast-forward');
    for (let ms = 0; await ffLabel(page) !== 'Fast-forward'; ms += 50) {
        if (ms > 5000) throw new Error('fast-forward never landed');
        await page.clock.runFor(50);
    }
    expect(Number(await page.locator('#pid-day-canvas').getAttribute('data-day-paints'))).toBe(paints + 1);
    await expect(page.locator('#pid-sim')).toHaveAttribute('data-run', 'paused');
    await expect(page.locator('#pid-now-time')).toHaveText('Building time 17:48:00 · paused');
    // a paused change runs ahead, but stops before 18:00
    await page.click('#pid-load-add');
    await expect(page.locator('#pid-now-time')).toHaveText('Building time 17:56:00 · paused');
    await page.click('#pid-load-sub');
    await expect(page.locator('#pid-now-time')).toHaveText('Building time 18:00:00 · paused');
    // and a change made at that stop runs on through it, a chart width
    await page.click('#pid-load-add');
    await expect(page.locator('#pid-now-time')).toHaveText('Building time 18:08:00 · paused');
    await ctx.close();
});

test('the day trend: two-digit hour labels every 3 hours at a phone\'s width', async ({ browser, baseURL }) => {
    const ctx = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await open(page);
    await dayOn(page);
    // Record the day canvas's text for one repaint (a resize repaints both
    // trends on the next frame).
    await page.evaluate(() => {
        const ctx2 = document.getElementById('pid-day-canvas').getContext('2d');
        const orig = ctx2.fillText.bind(ctx2);
        window.__dayText = [];
        ctx2.fillText = (t, x, y) => { window.__dayText.push([String(t), y]); orig(t, x, y); };
        window.dispatchEvent(new Event('resize'));
    });
    await page.clock.runFor(100);
    const labels = await page.evaluate(() => {
        const seen = window.__dayText;
        const yMax = Math.max(...seen.map((s) => s[1]));
        return { w: document.getElementById('pid-day-canvas').clientWidth, hours: seen.filter((s) => s[1] === yMax).map((s) => s[0]) };
    });
    expect(labels.w).toBeLessThan(330);
    expect(labels.hours).toEqual(['00', '03', '06', '09', '12', '15', '18', '21', '24']);
    await ctx.close();
});

// The canvas labels are --text-dim, on the canvas surface (lane, range and
// hour labels; the live trend's OCC / UNOCC tick text) and on the night's
// --well (OFF / SETBACK). Measured from the tokens the painters read.
for (const theme of ['dark', 'light']) {
    test(`the day's canvas labels clear 4.5:1 in the ${theme} theme`, async ({ page }) => {
        await page.addInitScript((t) => localStorage.setItem('cf_theme', t), theme);
        await open(page);
        const r = await page.evaluate(() => {
            const css = getComputedStyle(document.documentElement);
            const hex = (n) => css.getPropertyValue(n).trim();
            const lum = (h) => {
                const v = h.replace('#', '');
                const c = [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) / 255)
                    .map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
                return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
            };
            const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
            const dim = hex('--text-dim');
            return { surface: ratio(dim, hex('--surface')), well: ratio(dim, hex('--well')), dim };
        });
        expect(r.dim).toMatch(/^#[0-9a-f]{6}$/i);
        expect(r.surface).toBeGreaterThanOrEqual(4.5);
        expect(r.well).toBeGreaterThanOrEqual(4.5);
    });

    // The words the page paints into the panel and the report are empty
    // until a day runs, so contrast-sweep.spec.js cannot measure them:
    // measured here with the day on, each against the first opaque
    // background behind it.
    test(`the day's painted words clear 4.5:1 in the ${theme} theme`, async ({ page }) => {
        await page.addInitScript((t) => localStorage.setItem('cf_theme', t), theme);
        await open(page);
        await dayOn(page);
        await page.clock.runFor(31000);                            // 07:00 and on: a report
        const rows = await page.evaluate(() => {
            const rgb = (c) => (c.match(/[\d.]+/g) || []).map(Number);
            const lum = ([r, g, b]) => {
                const f = (x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
                return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
            };
            const bgOf = (el) => {
                for (let e = el; e; e = e.parentElement) {
                    const c = rgb(getComputedStyle(e).backgroundColor);
                    if (c.length === 3 || (c.length === 4 && c[3] === 1)) return c.slice(0, 3);
                }
                return [255, 255, 255];
            };
            return ['pid-day-line', 'pid-day-legend', 'pid-day-today'].map((id) => {
                const el = document.getElementById(id);
                const ink = rgb(getComputedStyle(el).color).slice(0, 3);
                const [a, b] = [lum(ink), lum(bgOf(el))].sort((x, y) => y - x);
                return { id, text: el.textContent.length, ratio: (a + 0.05) / (b + 0.05) };
            });
        });
        for (const r of rows) {
            expect(r.text, r.id).toBeGreaterThan(0);
            expect(r.ratio, r.id).toBeGreaterThanOrEqual(4.5);
        }
    });
}
