// Both Economizer Ratio tabs name the volume basis of the outdoor-air
// percentage. The enthalpy tab also shows the engine's linear mix, with
// the mixed state clamped to the nearest stream for an unreachable target.

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');

const URL_PATH = '/tools/economizer-ratio.html';

test('both tabs label the outdoor-air figure by volume', async ({ page }) => {
    await page.goto(URL_PATH);
    const label = 'Required outdoor air (% by volume)';
    const labels = page.locator('.ps-row.primary .ps-label');
    expect(await labels.allTextContents()).toEqual([label, label]);
});

test('every basis the page names is volume', () => {
    // The label and the basis arguments must not drift apart. The linear
    // arithmetic alone gives the same answer on either basis.
    const src = fs.readFileSync(path.join(__dirname, '..', 'html', URL_PATH), 'utf8');
    const bases = [...src.matchAll(/\bbasis\s*:\s*([^,}]*)/g)];
    expect(bases.length).toBeGreaterThanOrEqual(2);
    for (const [, value] of bases) expect(value.trim()).toBe("'volume'");
});

test("the enthalpy tab shows the engine's linear mix", async ({ page }) => {
    await page.goto(URL_PATH);
    await page.click('[data-tab="h"]');
    await page.fill('#er-h-oa-second', '59');
    await page.fill('#er-h-ra-tdb', '75');
    await page.fill('#er-h-ra-second', '63');

    for (const [outdoor, target] of [['60', '65'], ['60', '55'], ['90', '65']]) {
        await page.fill('#er-h-oa-tdb', outdoor);
        await page.fill('#er-h-ma', target);
        const expected = await page.evaluate(() => {
            function readState(prefix) {
                const mode = document.getElementById(prefix + '-mode').value;
                const tdbD = parseFloat(document.getElementById(prefix + '-tdb').value);
                const secD = parseFloat(document.getElementById(prefix + '-second').value);
                return Psychro.solveState(mode, Units.toCanonical.temp(tdbD),
                    PsyWidget.secondToCanonical(mode, secD), P_STD);
            }
            const oa = readState('er-h-oa');
            const ra = readState('er-h-ra');
            const maTarget = Units.toCanonical.temp(parseFloat(document.getElementById('er-h-ma').value));
            const inverse = Psychro.mixFraction({
                oa, ra, targetTdb: maTarget, basis: 'volume', recovery: 'linear', P: P_STD,
            });
            if (!inverse.ok) throw new Error(inverse.error);
            const pct = inverse.fraction * 100;
            const ratio = Math.max(0, Math.min(1, pct / 100));
            const mix = Psychro.mixAir({
                streams: [{ state: oa, share: ratio }, { state: ra, share: 1 - ratio }],
                basis: 'volume', P: P_STD,
            });
            if (!mix.ok) throw new Error(mix.error);
            return {
                pct: inverse.within ? pct.toFixed(1) + ' %' : '—',
                rh: mix.linear.state.rh.toFixed(1) + ' %',
            };
        });
        await expect(page.locator('#er-h-pct')).toHaveText(expected.pct);
        await expect(page.locator('#er-h-ma-rh')).toHaveText(expected.rh);
    }

    // A finite display input can overflow on the way to canonical units.
    await page.evaluate(() => Units.set('metric'));
    await page.fill('#er-h-ma', '1e308');
    await expect(page.locator('#er-h-pct')).toHaveText('—');
    await expect(page.locator('#er-h-feas')).toHaveText('Enter values to see feasibility.');
});

test('equal dry-bulbs clear the mixed state an earlier input left', async ({ page }) => {
    await page.goto(URL_PATH);
    await page.click('[data-tab="h"]');
    await page.fill('#er-h-oa-tdb', '60');
    await page.fill('#er-h-oa-second', '55');
    await page.fill('#er-h-ma', '65');
    await expect(page.locator('#er-h-ma-db')).toHaveText('65.0 °F');

    // Return air loads at 75, so this makes the two dry-bulbs equal.
    await page.fill('#er-h-oa-tdb', '75');
    await expect(page.locator('#er-h-formula')).toHaveText('OA and RA have identical dry-bulb — no unique %OA.');
    for (const id of ['er-h-ma-db', 'er-h-ma-wb', 'er-h-ma-w', 'er-h-ma-rh', 'er-h-ma-h']) {
        await expect(page.locator('#' + id)).toHaveText('—');
    }
});
