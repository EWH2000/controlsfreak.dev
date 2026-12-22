const { test, expect } = require('@playwright/test');

test('inspector number inputs reflect catalog bounds and allow fractional values', async ({ page }) => {
    await page.goto('/simulators/function-block-editor.html');
    await expect(page.locator('.fbe-block').first()).toBeVisible();

    await page.click('#fbe-palette button:text-is("TON")');
    const preset = page.getByLabel('Preset (s)', { exact: true });
    expect.soft(await preset.getAttribute('min')).toBe('0');
    expect.soft(await preset.getAttribute('step')).toBe('any');
    expect.soft(await preset.getAttribute('max')).toBeNull();

    await page.click('#fbe-palette button:text-is("CONSTANT")');
    const value = page.getByLabel('Value', { exact: true });
    expect.soft(await value.getAttribute('min')).toBeNull();
    expect.soft(await value.getAttribute('step')).toBe('any');
});
