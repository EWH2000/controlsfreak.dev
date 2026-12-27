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

for (const [width, height] of [[390, 844], [1440, 900]]) {
    test(`The BACnet guide's "Jump to the tools" lands on the tools heading at ${width}×${height}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto('/bacnet/');
        const link = page.locator('main .landing-intro a', { hasText: /^Jump to the tools$/ });
        await expect(link).toHaveCount(1);
        const href = await link.getAttribute('href');
        expect(href).toMatch(/^#[a-z0-9-]+$/);
        const target = page.locator(href);
        await expect(target).toHaveCount(1);
        await expect(target).toHaveText('The tools');
        expect(await target.evaluate((el) => el.matches('h2.hub-group'))).toBe(true);

        await link.click();
        const bottom = await frameBottom(page);
        const gap = () => target.evaluate((el, b) => el.getBoundingClientRect().top - b, bottom);
        await expect.poll(gap).toBeLessThanOrEqual(48);
        expect(await gap()).toBeGreaterThanOrEqual(0);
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

for (const path of [LESSON, '/tools/signal-scaling.html', '/']) {
    test('Tab never leaves a focused control under a frame strip on ' + path, async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 720 });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto(path);
        await page.evaluate(() => document.fonts.ready);
        await expect(page.locator('#wk-status')).toBeVisible();
        await expect(page.locator('main .tool-card').first()).toHaveCSS('opacity', '1');
        const regions = 'body > :is(.hero, main, .lesson-seq, footer)';
        const seen = await page.evaluateHandle(() => new Set());
        const top = await frameBottom(page);
        // The skip link bypasses Home's hero. Start there on Home.
        if (path === '/') await page.locator('#hero-jump a').first().focus();
        else await page.locator('.skip-link').press('Enter');
        for (let i = 0; ; i++) {
            if (path !== '/' || i > 0) await page.keyboard.press('Tab');
            const focus = await page.evaluate(({ seen, regions, top }) => {
                const el = document.activeElement;
                if (!el.closest(regions) || seen.has(el)) return null;
                seen.add(el);
                // A wrapped link's union box can have empty space in the middle.
                const floor = document.querySelector('#wk-status').getBoundingClientRect().top;
                const rects = [...el.getClientRects()].filter(r => r.width && r.height);
                const visible = rects.some(r => {
                    const y = r.top + r.height / 2;
                    return y < floor && el.contains(document.elementFromPoint(r.left + r.width / 2, y));
                });
                return {
                    name: el.id || el.textContent.trim(),
                    covered: !visible,
                    clear: rects.every(r => r.top >= top && r.bottom <= floor),
                };
            }, { seen, regions, top });
            if (!focus) break;
            expect(focus.clear, focus.name).toBe(true);
            expect(focus.covered, focus.name).toBe(false);
        }
        expect(await seen.evaluate(set => set.size)).toBeGreaterThan(0);
        for (const region of await page.locator(regions).all()) {
            const last = region.locator(':is(a[href], button, input, select, textarea, summary, [tabindex]):visible:not(:disabled, [tabindex="-1"])').last();
            expect(await last.evaluate((el, seen) => seen.has(el), seen), `reached ${await last.textContent()}`).toBe(true);
        }
    });
}

test('Shift+Tab up a block palette that is partly under the strips keeps each button clear of them', async ({ page }) => {
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/simulators/function-block-editor.html');
    await page.evaluate(() => document.fonts.ready);
    // The cards have risen into place (fadeUp). A scroll the browser works
    // out while a card is still held low lands the button that rise short.
    await page.evaluate(() => Promise.all(document.getAnimations()
        .filter((a) => a instanceof CSSAnimation && a.effect.getComputedTiming().endTime !== Infinity)
        .map((a) => a.finished.catch(() => null))));
    await page.addStyleTag({ content: 'html { scroll-behavior: auto !important; }' });
    const buttons = page.locator('#fbe-palette button');
    await buttons.nth(9).evaluate((el) => el.focus({ preventScroll: true }));
    const rail = await page.locator('#fbe-palette').evaluate((el) => {
        el.scrollTop = 0;
        window.scrollBy(0, el.getBoundingClientRect().top + 200);
        return { top: Math.round(el.getBoundingClientRect().top), scrolls: el.scrollHeight > el.clientHeight };
    });
    expect(rail).toEqual({ top: -200, scrolls: true });
    for (let i = 8; i >= 0; i--) {
        await page.keyboard.press('Shift+Tab');
        await expect(buttons.nth(i)).toBeFocused();
        const gap = await buttons.nth(i).evaluate((el) =>
            el.getBoundingClientRect().top - document.querySelector('.wk-view').getBoundingClientRect().bottom);
        expect(gap, 'button ' + (i + 1)).toBeGreaterThanOrEqual(0);
    }
});
