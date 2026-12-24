'use strict';
// A heading inside a card that rises into place after fragment navigation.
const { test, expect } = require('@playwright/test');

const LESSON = '/education/duct-static-control.html';
const TARGET = '#the-loop';

// The frame parts pinned to the top of the window: the strips, the view
// strip and, on a phone page that has one, the live line under the bar.
async function frameBottom(page) {
    return page.locator('#wk-top, #wk-view, #wk-status').evaluateAll((parts) => Math.max(
        ...parts.filter((el) => {
            const pos = getComputedStyle(el).position;
            const box = el.getBoundingClientRect();
            return (pos === 'sticky' || pos === 'fixed') && box.height > 0 && box.top < window.innerHeight / 2;
        }).map((el) => el.getBoundingClientRect().bottom)
    ));
}

for (const [width, height, reduce] of [
    [390, 844], [900, 800], [1440, 900], [1440, 900, true]
]) {
    test(`Deep link clears the sticky frame at ${width}×${height}${reduce ? ' with reduced motion' : ''}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        if (reduce) await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto(LESSON + TARGET);

        // A delayed fadeUp can hold the heading still before it starts.
        await expect(page.locator('.tool-card').filter({ has: page.locator(TARGET) })).toHaveCSS('opacity', '1');
        const target = page.locator(TARGET);
        const top = () => target.evaluate(el => el.getBoundingClientRect().top);
        await expect.poll(async () => {
            const before = await top();
            await page.waitForTimeout(150);
            return await top() === before;
        }).toBe(true);

        const bottom = await frameBottom(page);
        const gap = await top() - bottom;
        expect.soft(gap).toBeGreaterThanOrEqual(0);
        expect.soft(gap).toBeLessThanOrEqual(48);
        // Resolve the phone's calc() as a length before comparing pixels.
        const navHeight = await page.evaluate(() => {
            const probe = document.createElement('div');
            probe.style.position = 'absolute';
            probe.style.height = 'var(--nav-h)';
            document.body.appendChild(probe);
            const height = probe.getBoundingClientRect().height;
            probe.remove();
            return height;
        });
        const phone = await page.evaluate(() => matchMedia('(max-width: 620px)').matches);
        expect(navHeight).toBe(bottom + (phone ? 8 : 0));
    });
}

test('Find a Fault reserves its own space for the frame', async ({ page }) => {
    await page.goto('/simulators/find-a-fault.html#main');
    await expect(page.locator('main')).toHaveCSS('scroll-margin-top', '0px');
});

test('Focusing a control in the frame does not scroll the page', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(LESSON);
    await page.evaluate(() => {
        document.documentElement.style.scrollBehavior = 'auto';
        window.scrollTo(0, 2000);
    });
    const before = await page.evaluate(() => window.scrollY);
    expect(before).toBeGreaterThan(0);
    await page.evaluate(() => document.querySelector('#wk-top #nav-search-btn').focus());
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
});

for (const path of [LESSON, '/tools/signal-scaling.html']) {
    test('Tab never leaves a focused control\'s middle under a frame strip on ' + path, async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 720 });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto(path);
        await page.evaluate(() => document.fonts.ready);
        await expect(page.locator('#wk-status')).toBeVisible();
        await expect(page.locator('main .tool-card').first()).toHaveCSS('opacity', '1');
        await page.locator('.skip-link').press('Enter');
        const seen = new Set();
        const controls = page.locator('main :is(a[href], button, input, select, textarea, summary, [tabindex])');
        const count = await controls.count();
        for (let i = 0; i < count; i++) {
            await page.keyboard.press('Tab');
            const focus = await controls.evaluateAll(nodes => {
                const el = document.activeElement;
                if (!el.closest('main')) return null;
                // A wrapped inline link can have empty space at the
                // centre of its union box. Hit-test its text lines.
                const floor = document.querySelector('#wk-status').getBoundingClientRect().top;
                const visible = [...el.getClientRects()].some(r => {
                    const y = r.top + r.height / 2;
                    return y < floor && el.contains(document.elementFromPoint(r.left + r.width / 2, y));
                });
                return {
                    index: nodes.indexOf(el),
                    name: el.id || el.textContent.trim(),
                    covered: !visible,
                };
            });
            if (!focus || seen.has(focus.index)) break;
            seen.add(focus.index);
            expect(focus.covered, focus.name).toBe(false);
        }
        expect(seen.size).toBeGreaterThan(0);
    });
}
