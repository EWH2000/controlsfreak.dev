// Regression test for /scripts/ui.js copyText() (codebase-issues #105).
// All copy buttons route through copyText (copyReadouts calls it), exposed
// as window.copyText. We drive it directly with a STUBBED
// navigator.clipboard.writeText whose promise we control, so we can land a
// second click inside the race window (before the first write resolves)
// deterministically — no clipboard permission needed.

const { test, expect } = require('@playwright/test');

test('copyText latches synchronously: a fast double-click never sticks (#105)', async ({ page }) => {
    await page.goto('/tools/signal-scaling.html');

    const result = await page.evaluate(async () => {
        // Stub writeText with a controllable pending promise.
        const resolvers = [];
        navigator.clipboard.writeText = () => new Promise((res) => resolvers.push(res));

        const btn = document.getElementById('ss-copy-scaling');
        const original = btn.textContent;

        // Two clicks before the first write resolves. With the fix, the
        // first call adds `copied` synchronously, so the second hits the
        // entry guard and no-ops → only ONE writeText fires. Without it,
        // both fire and the second's callback captures orig='copied!',
        // sticking the button.
        window.copyText(btn, 'AAA');
        window.copyText(btn, 'BBB');
        const calls = resolvers.length;

        resolvers.forEach((r) => r());                       // resolve the write(s)
        await new Promise((r) => setTimeout(r, 0));           // let .then() run
        const duringFlash = btn.textContent;
        await new Promise((r) => setTimeout(r, 1850));        // past the 1.8s flash
        return { calls, original, duringFlash, afterFlash: btn.textContent };
    });

    expect(result.calls, 'second click no-ops → only one writeText').toBe(1);
    expect(result.duringFlash).toBe('copied!');              // success path still flashes
    expect(result.afterFlash, 'reverts to original, not stuck on copied!').toBe(result.original);
});

// codebase-issues #350: on an insecure page navigator.clipboard is
// undefined, so the call throws before any promise exists — before the
// .catch() that unlatches a rejected write. The button must not stay
// latched and nothing may throw. Driven through a real click on a real
// copy button, the path a reader takes.
async function clickCopyWith(page, installClipboard) {
    const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    await page.addInitScript(installClipboard);
    await page.goto('/tools/signal-scaling.html');
    const btn = page.locator('#ss-copy-scaling');
    await expect(page.locator('#scaling-out'), 'sanity: there is a value to copy').not.toHaveText(/^(—)?$/);
    const before = await btn.textContent();
    await btn.click();
    await btn.click();
    // Let any promise callback and the flash timer's first tick run.
    await page.evaluate(() => new Promise((r) => setTimeout(r, 50)));
    return { errors, before, after: await btn.textContent(), latched: await btn.evaluate((b) => b.classList.contains('copied')) };
}

test('copyText with no clipboard API: no throw, and the button does not stay latched (#350)', async ({ page }) => {
    const r = await clickCopyWith(page, () => {
        Object.defineProperty(Navigator.prototype, 'clipboard', { configurable: true, get: () => undefined });
    });
    expect(r.errors).toEqual([]);
    expect(r.latched, 'unlatched').toBe(false);
    expect(r.after, 'no false "copied!"').toBe(r.before);
});

test('copyText when writeText throws synchronously: no throw, unlatched, the next click tries again (#350)', async ({ page }) => {
    const r = await clickCopyWith(page, () => {
        window.__copyCalls = 0;
        Object.defineProperty(Navigator.prototype, 'clipboard', {
            configurable: true,
            get: () => ({ writeText: () => { window.__copyCalls += 1; throw new Error('blocked'); } }),
        });
    });
    expect(r.errors).toEqual([]);
    expect(r.latched, 'unlatched').toBe(false);
    expect(r.after, 'no false "copied!"').toBe(r.before);
    expect(await page.evaluate(() => window.__copyCalls), 'both clicks reached writeText').toBe(2);
});
