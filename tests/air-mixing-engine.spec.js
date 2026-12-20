// The Mixed Air Temperature tool mixes through the shared engine
// (codebase-issues #228, step 2 of docs/engine-standardization.md §4):
// both tabs hand their three streams to Psychro.mixAir — the fraction tab
// on a mass basis, the flow tab on a volume basis with the CFM shares —
// and print the result's `exact` state.
//
// Two kinds of pin:
//   • CLEAR OF SATURATION the move changes the mixed dry-bulb and humidity
//     ratio only by floating-point rounding, except for flows so large or so
//     small that the old arithmetic overflowed or lost precision. The
//     literal strings below were read off the built page before the
//     change, from a before/after fixture over both tabs, US and Metric,
//     two altitudes; the page prints the same strings after it.
//   • IN FOG the page now prints the engine's re-solved state (the owner's
//     ruling on codebase-issues #236). Those expected strings are COMPUTED
//     here, in the page, from Psychro.mixAir on the same inputs and
//     formatted the way the page formats its readouts — never typed in —
//     so a page that went back to mixing on its own fails. Relative
//     humidity is left out of the fog checks on purpose: a fogging mix
//     reads 100.0 % either way, so that line cannot tell the two apart.

const { test, expect } = require('@playwright/test');

const OUTS = ['ma-tdb', 'ma-wb', 'ma-dp', 'ma-w', 'ma-rh', 'ma-h', 'ma-v'];

function watchErrors(page) {
    const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
    return errors;
}

async function open(page, units) {
    if (units === 'metric') await page.addInitScript(() => localStorage.setItem('cf_units', 'metric'));
    await page.goto('/tools/air-mixing.html');
}

// Type one case into a tab. `streams` is [share, dry-bulb, mode, second]
// per stream, in the display units of the active system.
async function enter(page, tab, alt, streams) {
    await page.click(`[data-tab="${tab}"]`);
    await page.fill('#am-alt', alt);
    for (let i = 0; i < 3; i++) {
        const p = `#am-${tab}-s${i + 1}`;
        const [w, tdb, mode, second] = streams[i];
        await page.fill(p + '-w', w);
        await page.fill(p + '-tdb', tdb);
        await page.selectOption(p + '-mode', mode);
        await page.fill(p + '-second', second);
    }
}

function readOut(page, tab) {
    return page.evaluate(({ tab, OUTS }) => {
        const o = { status: document.getElementById(`am-${tab}-status`).textContent };
        for (const k of OUTS) o[k] = document.getElementById(`am-${tab}-${k}`).textContent;
        return o;
    }, { tab, OUTS });
}

const CLEAR = [
    {
        name: 'flow tab, the seeded example, US',
        units: 'us', tab: 'flow',
        out: { status: 'Mixed state computed at 14.70 psia.', 'ma-tdb': '77.6 °F', 'ma-wb': '64.8 °F',
               'ma-dp': '57.6 °F', 'ma-w': '70.9 gr/lb', 'ma-rh': '50.3 %', 'ma-h': '29.7 Btu/lb', 'ma-v': '13.76 ft³/lb' },
    },
    {
        name: 'fraction tab, the seeded example, US',
        units: 'us', tab: 'frac',
        out: { status: 'Mixed state computed at 14.70 psia.', 'ma-tdb': '77.8 °F', 'ma-wb': '64.9 °F',
               'ma-dp': '57.7 °F', 'ma-w': '71.2 gr/lb', 'ma-rh': '50.1 %', 'ma-h': '29.8 Btu/lb', 'ma-v': '13.77 ft³/lb' },
    },
    {
        name: 'flow tab, the seeded example, Metric',
        units: 'metric', tab: 'flow',
        out: { status: 'Mixed state computed at 101.3 kPa.', 'ma-tdb': '25.3 °C', 'ma-wb': '18.2 °C',
               'ma-dp': '14.3 °C', 'ma-w': '10.1 g/kg', 'ma-rh': '50.3 %', 'ma-h': '51.3 kJ/kg', 'ma-v': '0.86 m³/kg' },
    },
    {
        name: 'flow tab, a cold morning at 5000 ft, US',
        units: 'us', tab: 'flow', alt: '5000',
        streams: [['1000', '10', 'rh', '50'], ['3000', '75', 'rh', '50'], ['0', '60', 'wb', '55']],
        out: { status: 'Mixed state computed at 12.23 psia.', 'ma-tdb': '57.2 °F', 'ma-wb': '51.2 °F',
               'ma-dp': '47.2 °F', 'ma-w': '57.8 gr/lb', 'ma-rh': '69.2 %', 'ma-h': '22.7 Btu/lb', 'ma-v': '15.87 ft³/lb' },
    },
    {
        name: 'fraction tab, hot dry outdoor air, US',
        units: 'us', tab: 'frac', alt: '0',
        streams: [['30', '105', 'rh', '10'], ['70', '75', 'rh', '50'], ['0', '60', 'wb', '55']],
        out: { status: 'Mixed state computed at 14.70 psia.', 'ma-tdb': '83.9 °F', 'ma-wb': '63.6 °F',
               'ma-dp': '50.8 °F', 'ma-w': '55.1 gr/lb', 'ma-rh': '31.9 %', 'ma-h': '28.8 Btu/lb', 'ma-v': '13.88 ft³/lb' },
    },
    {
        name: 'fraction tab, a cold morning at 1500 m, Metric',
        units: 'metric', tab: 'frac', alt: '1500',
        streams: [['30', '-12', 'rh', '50'], ['70', '23.9', 'rh', '50'], ['0', '15.6', 'wb', '12.8']],
        out: { status: 'Mixed state computed at 84.6 kPa.', 'ma-tdb': '13.3 °C', 'ma-wb': '10.2 °C',
               'ma-dp': '8.0 °C', 'ma-w': '8.0 g/kg', 'ma-rh': '70.6 %', 'ma-h': '33.6 kJ/kg', 'ma-v': '0.98 m³/kg' },
    },
    {
        // Reads 100.0 % but sits just short of the curve, so the engine
        // takes its clear-of-saturation path: the boundary, from below.
        name: 'fraction tab, a mix just short of saturation, US',
        units: 'us', tab: 'frac', alt: '0',
        streams: [['30', '-20', 'rh', '50'], ['60', '75', 'rh', '50'], ['10', '60', 'wb', '55']],
        out: { status: 'Mixed state computed at 14.70 psia.', 'ma-tdb': '45.3 °F', 'ma-wb': '45.3 °F',
               'ma-dp': '45.3 °F', 'ma-w': '44.7 gr/lb', 'ma-rh': '100.0 %', 'ma-h': '17.8 Btu/lb', 'ma-v': '12.86 ft³/lb' },
    },
];

test.describe('air mixing — clear of saturation, these cases print what the page printed before the engine', () => {
    for (const c of CLEAR) {
        test(c.name, async ({ page }) => {
            const errors = watchErrors(page);
            await open(page, c.units);
            if (c.streams) await enter(page, c.tab, c.alt, c.streams);
            expect(await readOut(page, c.tab)).toEqual(c.out);
            expect(errors).toEqual([]);
        });
    }
});

// Cold outdoor air at 40 % RH into 80 °F / 50 % RH return air, mostly
// outdoor air: past the saturation curve on either basis.
const FOG = [
    { tab: 'frac', alt: '0', streams: [['70', '-20', 'rh', '40'], ['30', '80', 'rh', '50'], ['0', '60', 'wb', '55']] },
    { tab: 'flow', alt: '0', streams: [['7000', '-20', 'rh', '40'], ['3000', '80', 'rh', '50'], ['0', '60', 'wb', '55']] },
];

test.describe('air mixing — a fogging mix prints the engine’s re-solved state (#236)', () => {
    for (const c of FOG) {
        test(`${c.tab} tab`, async ({ page }) => {
            await open(page, 'us');
            await enter(page, c.tab, c.alt, c.streams);
            const expected = await page.evaluate(({ tab, alt, streams }) => {
                const U = window.Units;
                const P = pressFromAltitude(U.toCanonical.altitude(parseFloat(alt)));
                const states = streams.map(([, t, mode, sec]) => Psychro.solveState(
                    mode, U.toCanonical.temp(parseFloat(t)), PsyWidget.secondToCanonical(mode, parseFloat(sec)), P));
                const shares = streams.map(([w]) => (tab === 'flow'
                    ? U.toCanonical.airflow(parseFloat(w)) : parseFloat(w)));
                const m = Psychro.mixAir({
                    streams: states.map((s, i) => ({ state: s, share: shares[i] })),
                    basis: tab === 'flow' ? 'volume' : 'mass',
                    P,
                });
                // A precondition, not a check: inputs that stopped fogging
                // would turn this into a clear-of-saturation test.
                if (!m.ok || !m.exact.fogging) throw new Error('the fog inputs no longer fog: ' + JSON.stringify(m));
                const x = m.exact;
                const T = f => U.display.temp(f).toFixed(1) + ' ' + U.suffix.temp();
                return {
                    'ma-tdb': T(x.tdb),
                    'ma-wb':  T(x.twb),
                    'ma-dp':  T(x.tdp),
                    'ma-w':   U.display.humidityRatio(x.W * 7000).toFixed(1) + ' ' + U.suffix.humidityRatio(),
                    'ma-h':   U.display.enthalpy(x.h).toFixed(1) + ' ' + U.suffix.enthalpy(),
                    'ma-v':   U.display.specificVolume(x.v).toFixed(2) + ' ' + U.suffix.specificVolume(),
                };
            }, c);
            const shown = await readOut(page, c.tab);
            for (const k of Object.keys(expected)) expect.soft(shown[k], k).toBe(expected[k]);
        });
    }
});
