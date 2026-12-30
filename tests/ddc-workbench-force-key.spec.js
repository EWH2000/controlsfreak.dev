// @ts-check
// The key that forces a sensor, while it is held ("Release"): its label has
// to be readable against the fill the frame gives a held key, in both themes.
// The contrast sweep cannot reach it, because the state only exists after a
// press. Each unit page once set its own amber label on that fill.
const { test, expect } = require('@playwright/test');

const UNITS = [
    { unit: 'ahu', url: '/simulators/ddc-workbench.html' },
    { unit: 'fcu', url: '/simulators/ddc-workbench-fcu.html' },
];

// WCAG relative luminance of an `rgb(r, g, b)` string.
function luminance(rgb) {
    const [r, g, b] = rgb.match(/[\d.]+/g).slice(0, 3).map(Number).map((v) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
}

for (const { unit, url } of UNITS) {
    for (const theme of ['dark', 'light']) {
        test(`${unit}: the held force key's label is readable (${theme})`, async ({ page }) => {
            await page.emulateMedia({ colorScheme: /** @type {'dark' | 'light'} */ (theme) });
            await page.goto(url);
            await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
            const key = page.locator(`#${unit}-ovr-toggle`);
            await key.click();
            await expect(key).toHaveText('Release');
            // Off the key, so the reading is the held state and not a hover.
            await page.mouse.move(2, 2);
            const ink = await key.evaluate((el) => {
                const cs = getComputedStyle(el);
                return { color: cs.color, fill: cs.backgroundColor };
            });
            expect(ink.fill, 'the key has a solid fill to measure against').toMatch(/^rgb\(/);
            expect(contrast(ink.color, ink.fill), `${ink.color} on ${ink.fill}`).toBeGreaterThanOrEqual(4.5);
        });
    }
}
