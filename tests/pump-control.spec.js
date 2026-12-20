// /education/pump-control.html: its section headings can be linked to.
// The closing "Tying It Together" heading had no id, so nothing could
// point a reader at it (codebase-issues #348). Every h2.subhead on the
// page now carries one, unique on the page and kebab-case like every id
// on the site (CLAUDE.md, Conventions).

const { test, expect } = require('@playwright/test');

test('every section heading has a unique kebab-case id, the closing one included', async ({ page }) => {
    await page.goto('/education/pump-control.html');
    const heads = await page.locator('h2.subhead').evaluateAll((els) => els.map((el) => ({ id: el.id, text: el.textContent.trim() })));
    expect(heads.length, 'sanity: the headings were read').toBeGreaterThan(1);
    for (const h of heads) expect(h.id, h.text).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    const ids = await page.evaluate(() => Array.from(document.querySelectorAll('[id]'), (el) => el.id));
    for (const h of heads) expect(ids.filter((id) => id === h.id), h.id + ' is unique on the page').toHaveLength(1);
    await expect(page.locator('h2.subhead#tying-it-together')).toHaveText('Tying It Together');
});
