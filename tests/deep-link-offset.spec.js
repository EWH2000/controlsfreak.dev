// A heading inside a card that rises into place after fragment navigation.
const { test, expect } = require('@playwright/test');

const LESSON = '/education/duct-static-control.html';
const TARGET = '#the-loop';

async function navHeight(page) {
    return page.locator('.site-nav').evaluate(nav =>
        Math.ceil(nav.getBoundingClientRect().height) + 'px');
}

for (const [width, height, reduce] of [
    [390, 844], [900, 800], [1440, 900], [1440, 900, true]
]) {
    test(`Deep link clears the sticky nav at ${width}×${height}${reduce ? ' with reduced motion' : ''}`, async ({ page }) => {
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

        const bottom = await page.locator('.site-nav').evaluate(nav => nav.getBoundingClientRect().bottom);
        const gap = await top() - bottom;
        expect.soft(gap).toBeGreaterThanOrEqual(0);
        expect.soft(gap).toBeLessThanOrEqual(48);
        await expect(page.locator('html')).toHaveCSS('--nav-h', await navHeight(page));
    });
}

test('The nav height follows the bar when its links wrap', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(LESSON);
    await page.evaluate(() => document.fonts.ready);
    const root = page.locator('html');
    await expect(root).toHaveCSS('--nav-h', await navHeight(page));
    await page.setViewportSize({ width: 900, height: 800 });
    await expect(root).toHaveCSS('--nav-h', await navHeight(page));
});

test('The mobile sheet keeps the closed bar height when opened and closed', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(LESSON);
    await page.evaluate(() => document.fonts.ready);
    const closed = await navHeight(page);
    const root = page.locator('html');
    await expect(root).toHaveCSS('--nav-h', closed);
    for (const expanded of ['true', 'false']) {
        const burger = page.locator('#nav-hamburger');
        await burger.click();
        await expect(burger).toHaveAttribute('aria-expanded', expanded);
        // Let the resize observer run before reading the property.
        await page.evaluate(() => new Promise(resolve =>
            requestAnimationFrame(() => requestAnimationFrame(resolve))));
        await expect(root).toHaveCSS('--nav-h', closed);
    }
});

test('Find a Fault reserves its own space for the nav', async ({ page }) => {
    await page.goto('/simulators/find-a-fault.html#main');
    await expect(page.locator('main')).toHaveCSS('scroll-margin-top', '0px');
});

test('Focusing a control in the bar does not scroll the page', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(LESSON);
    await page.evaluate(() => {
        document.documentElement.style.scrollBehavior = 'auto';
        window.scrollTo(0, 2000);
    });
    const before = await page.evaluate(() => window.scrollY);
    expect(before).toBeGreaterThan(0);
    await page.evaluate(() => document.getElementById('nav-search-btn').focus());
    expect(await page.evaluate(() => window.scrollY)).toBe(before);
});
