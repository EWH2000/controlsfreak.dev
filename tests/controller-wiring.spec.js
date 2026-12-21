// The Controller Wiring simulator, driven on the built page
// (/simulators/controller-wiring.html). smoke.spec.js, responsive.spec.js
// and contrast-sweep.spec.js load and sweep the page with every other
// page; tests/wiring-engine.spec.js holds the engine it evaluates. This
// file holds what the page itself paints.
//
// The page's clock is Playwright's: page.clock.install() before goto, then
// pauseAt(), so runFor() is the only thing that moves it and every timer
// the page sets fires when the test says.

const { test, expect } = require('@playwright/test');

const URL_PATH = '/simulators/controller-wiring.html';
const FIXED = Date.parse('2026-12-20T12:00:00Z');

function watchErrors(page) {
    const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    return errors;
}

// codebase-issues #293. A blown fuse flashes its lamp: fireBlownFuse adds
// cw-fuse-flash and its own timer takes it off. The cosmetic drift tick
// repaints the panel (refresh) on an interval while a thermistor is on
// the bench, and the broken-fuse preset places one, so a tick can land
// inside the flash. The repaint must leave the flash class for its own
// timer.
test('the blown-fuse flash outlives a repaint inside it, and its own timer still ends it (#293)', async ({ page }) => {
    const errors = watchErrors(page);
    await page.clock.install({ time: FIXED });
    // Spec-side only: note when the drift tick was set up, and count its
    // ticks. Added after the clock, so it wraps the clock's setInterval.
    await page.addInitScript(() => {
        const set = window.setInterval;
        window.__cwDrift = [];
        window.__cwTicks = 0;
        window.setInterval = function (fn, ms) {
            if (ms === 2500) {
                window.__cwDrift.push(Date.now());
                const tick = fn;
                const args = Array.prototype.slice.call(arguments, 2);
                return set.call(this, function () { window.__cwTicks += 1; window.__cwLastTick = Date.now(); return tick.apply(this, args); }, ms);
            }
            return set.apply(this, arguments);
        };
    });
    await page.goto(URL_PATH);
    const now0 = FIXED + 10000;
    await page.clock.pauseAt(now0);
    const drift = await page.evaluate(() => window.__cwDrift);
    expect(drift, 'sanity: the page set up one drift tick').toHaveLength(1);

    // Load the preset 800 ms before a drift tick, so the tick's repaint
    // lands inside the flash. pauseAt() fires a tick that fell due during
    // its jump at now0, and the interval runs on from the tick it last
    // fired, so the next one is that tick plus 2500 ms.
    let tickAt = (await page.evaluate(() => window.__cwLastTick || window.__cwDrift[0])) + 2500;
    if (tickAt - 800 < now0) tickAt += 2500;
    await page.clock.runFor(tickAt - 800 - now0);

    const led = page.locator('#cw-fuse .led');
    const classes = () => led.evaluate((el) => Array.from(el.classList).sort());
    expect(await classes(), 'before the preset: the lamp runs').toEqual(['led', 'led--run']);
    await expect(page.locator('#cw-fuse .tag')).toHaveText('FUSE OK');

    await page.click('.cw-preset[data-preset="broken-fuse"]');
    expect(await classes(), 'the preset blows the fuse, and the lamp flashes').toEqual(['cw-fuse-flash', 'cw-fuse-led--blown', 'led']);
    await expect(page.locator('#cw-fuse .tag')).toHaveText('FUSE BLOWN');

    const ticks = await page.evaluate(() => window.__cwTicks);
    await page.clock.runFor(1000);
    expect(await page.evaluate(() => window.__cwTicks) - ticks, 'sanity: one drift tick repainted the panel inside the flash').toBe(1);
    expect(await classes(), 'after a repaint inside the flash: still flashing').toEqual(['cw-fuse-flash', 'cw-fuse-led--blown', 'led']);
    await expect(page.locator('#cw-fuse .tag')).toHaveText('FUSE BLOWN');

    // The flash's own timer ends it; the lamp is then as a repaint leaves it.
    await page.clock.runFor(700);
    expect(await classes(), 'the flash ends on its own timer').toEqual(['cw-fuse-led--blown', 'led']);
    await page.clock.runFor(2500);
    expect(await classes(), 'a later repaint leaves the blown lamp as it was').toEqual(['cw-fuse-led--blown', 'led']);

    // A panel with no blown fuse paints the running lamp again.
    await page.click('[data-preset="clear"]');
    expect(await classes(), 'cleared: the lamp runs').toEqual(['led', 'led--run']);
    await expect(page.locator('#cw-fuse .tag')).toHaveText('FUSE OK');
    expect(errors).toEqual([]);
});

// content-audit #105. The BACnet MS/TP lesson says of this simulator that
// "its NET terminals are greyed out". The page does that from the engine's
// `disabled` flag: the row gets cw-term--disabled, which draws it at
// reduced opacity, and the row gets no pin, so nothing can be wired to it.
test('the Network group\'s terminals are greyed out and carry no pin (content-audit #105)', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(URL_PATH);
    const rows = await page.evaluate(() => Array.from(document.querySelectorAll('.cw-term')).map((row) => {
        let label = row.previousElementSibling;
        while (label && !label.classList.contains('cw-group-label')) label = label.previousElementSibling;
        return {
            term: row.querySelector('.cw-term-label').textContent,
            group: label ? label.textContent : null,
            disabled: row.classList.contains('cw-term--disabled'),
            opacity: parseFloat(getComputedStyle(row).opacity),
            pins: row.querySelectorAll('.cw-pin').length,
            shown: row.getClientRects().length > 0,
        };
    }));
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
