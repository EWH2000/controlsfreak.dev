// Engine-direct tests for /scripts/psychro-engine.js. Lives under
// tests/*.spec.js so the same `npm test` (Playwright) runner picks it
// up — Playwright workers are Node processes, the `page` fixture is
// just unused here. No second runner to install or configure.
//
// The engine is a classic browser script: top-level function
// declarations + a `const Psychro = (function(){…})()` IIFE at the
// bottom. Top-level `function` / `const` declarations don't attach
// to a `vm.runInNewContext` context bag, so we append a trailing
// expression that bundles every named export and rely on
// `runInNewContext` returning the script's last completion value.

const fs   = require('node:fs');
const path = require('node:path');
const vm   = require('node:vm');
const { test, expect } = require('@playwright/test');

function loadEngine() {
    const src = fs.readFileSync(
        path.join(__dirname, '..', 'html', 'scripts', 'psychro-engine.js'),
        'utf8',
    );
    // Leading `;` defends against ASI gluing this onto the previous
    // line — `})();` followed by `({…})` would otherwise parse as
    // calling the IIFE's return value with `({…})` as its argument.
    const trailer = `
        ; ({
            P_STD, GR_PER_LB, MW_RATIO, R_DA,
            satPress, satHumRatio, humRatioFromVapPress, vapPressFromHumRatio,
            humRatioFromRH, rhFromHumRatio, enthalpy, specificVolume,
            humRatioFromWetBulb, wetBulbFromHumRatio, dewPointFromVapPress,
            pressFromAltitude, Psychro,
        });
    `;
    return vm.runInNewContext(src + trailer, {});
}

test.describe('psychro-engine: pure-math invariants', () => {

    test('ASHRAE reference point — 80 °F / 60 % RH at sea level', () => {
        const { Psychro, P_STD, GR_PER_LB } = loadEngine();
        const state = Psychro.solveState('rh', 80, 60, P_STD);
        expect(state.ok).toBe(true);
        // ASHRAE 2017 Fundamentals Ch. 1 reference: W ≈ 92.1 gr/lb,
        // h ≈ 33.6 Btu/lb (per PR #29 review transcript).
        expect(state.W * GR_PER_LB).toBeCloseTo(92.1, 0);
        expect(state.h).toBeCloseTo(33.6, 1);
    });

    test('ASHRAE reference point — 95 °F / 75 °F WB at sea level', () => {
        const { Psychro, P_STD, GR_PER_LB } = loadEngine();
        const state = Psychro.solveState('wb', 95, 75, P_STD);
        expect(state.ok).toBe(true);
        // ASHRAE 2017 Fundamentals Ch. 1 reference: W ≈ 98.5 gr/lb,
        // h ≈ 38.3 Btu/lb (per PR #29 review transcript).
        expect(state.W * GR_PER_LB).toBeCloseTo(98.5, 0);
        expect(state.h).toBeCloseTo(38.3, 1);
    });

    test('5-mode round-trip identity — same point, five Define-by paths', () => {
        const { Psychro, P_STD, GR_PER_LB } = loadEngine();

        // Define the reference point via WB.
        const ref = Psychro.solveState('wb', 80, 70, P_STD);
        expect(ref.ok).toBe(true);

        // Re-solve the same point via each of the other four modes,
        // using the reference state's properties as the second input.
        const variants = {
            wb: Psychro.solveState('wb', 80, ref.twb,           P_STD),
            rh: Psychro.solveState('rh', 80, ref.rh,            P_STD),
            dp: Psychro.solveState('dp', 80, ref.tdp,           P_STD),
            w:  Psychro.solveState('w',  80, ref.W * GR_PER_LB, P_STD),
            h:  Psychro.solveState('h',  80, ref.h,             P_STD),
        };

        for (const [mode, v] of Object.entries(variants)) {
            expect(v.ok, `mode=${mode}`).toBe(true);
            // Two decimals is comfortably looser than the engine's
            // actual precision (bisection runs 70 iterations on a
            // 10s-of-°F interval ⇒ ~1e-19 °F) but tolerant to any
            // future formula tweaks that shift the LSB.
            expect(v.W,   `W   mode=${mode}`).toBeCloseTo(ref.W,   4);
            expect(v.h,   `h   mode=${mode}`).toBeCloseTo(ref.h,   2);
            expect(v.twb, `twb mode=${mode}`).toBeCloseTo(ref.twb, 2);
            expect(v.rh,  `rh  mode=${mode}`).toBeCloseTo(ref.rh,  2);
            expect(v.tdp, `tdp mode=${mode}`).toBeCloseTo(ref.tdp, 2);
        }
    });

    test('dewPointFromVapPress signals out-of-range above the saturation ceiling (#103)', () => {
        const { dewPointFromVapPress, satPress } = loadEngine();
        // A normal sea-level vapor pressure resolves to a finite dew point.
        expect(isFinite(dewPointFromVapPress(0.5))).toBe(true);
        // Above satPress(250) the bisection can't converge — it returns
        // Infinity (mirroring the pw<=0 → -Infinity low end) so a caller's
        // isFinite guard catches it instead of a clamped ~250 that looks real.
        const ceiling = satPress(250);
        expect(dewPointFromVapPress(ceiling + 5)).toBe(Infinity);
        expect(dewPointFromVapPress(-1)).toBe(-Infinity);   // low-end convention, unchanged
    });

});

test.describe('psychro-engine: computeProcess / invertProcess (#125)', () => {

    // computeProcess returns SIGNED loads (qSens = mDot·cpIn·ΔTdb, negative
    // for cooling); invertProcess takes positive magnitudes. So the
    // round-trip feeds back |qSens| / |qLat|.
    test('compute → invert recovers the leaving state (cooling)', () => {
        const { Psychro, P_STD } = loadEngine();
        const cfm = 400;
        const inlet  = Psychro.solveState('rh', 80, 50, P_STD);   // warm, humid
        const outlet = Psychro.solveState('rh', 55, 90, P_STD);   // cooled + dehumidified
        const cp = Psychro.computeProcess({ inlet, outlet, type: 'cool' }, cfm);
        expect(Object.is(cp.mDot, cfm * 60 / inlet.v)).toBe(true);
        const inv = Psychro.invertProcess(inlet, {
            type: 'cool', cfm, qSens: -cp.qSens, qLat: -cp.qLat,
        });
        expect(inv.ok).toBe(true);
        expect(inv.tdb).toBeCloseTo(outlet.tdb, 6);
        expect(inv.W).toBeCloseTo(outlet.W, 8);
    });

    test('compute → invert recovers the leaving state (sensible heating)', () => {
        const { Psychro, P_STD } = loadEngine();
        const cfm = 600;
        const inlet  = Psychro.solveState('rh', 60, 40, P_STD);
        const outlet = Psychro.buildState(95, inlet.W, P_STD);    // heated, W unchanged
        const cp = Psychro.computeProcess({ inlet, outlet, type: 'heat' }, cfm);
        expect(Object.is(cp.mDot, cfm * 60 / inlet.v)).toBe(true);
        const inv = Psychro.invertProcess(inlet, { type: 'heat', cfm, qSens: cp.qSens });
        expect(inv.ok).toBe(true);
        expect(inv.tdb).toBeCloseTo(outlet.tdb, 6);
        expect(inv.W).toBeCloseTo(inlet.W, 8);
    });

    test('SHR: between 0 and 1 for a mixed cool, ≈1 for pure-sensible cool', () => {
        const { Psychro, P_STD } = loadEngine();
        const inlet = Psychro.solveState('rh', 80, 50, P_STD);
        // Mixed (sensible + latent) cooling.
        const stage = { inlet, outlet: Psychro.solveState('rh', 55, 90, P_STD), type: 'cool' };
        expect(Psychro.computeProcess(stage).mDot).toBeNull();
        const wet = Psychro.computeProcess(stage, 400);
        expect(wet.shr).toBeGreaterThan(0);
        expect(wet.shr).toBeLessThan(1);
        // Pure-sensible cooling (W held) → SHR ≈ 1.
        const dry = Psychro.computeProcess(
            { inlet, outlet: Psychro.buildState(65, inlet.W, P_STD), type: 'cool' }, 400);
        expect(dry.shr).toBeCloseTo(1, 6);
    });

    test('invertProcess rejects bad inputs', () => {
        const { Psychro, P_STD } = loadEngine();
        const inlet = Psychro.solveState('rh', 80, 50, P_STD);
        expect(Psychro.invertProcess(inlet, { type: 'cool', cfm: 0,   qSens: 100 }).ok).toBe(false);
        expect(Psychro.invertProcess(inlet, { type: 'cool', cfm: 400, qSens: -1 }).ok).toBe(false);
        expect(Psychro.invertProcess(inlet, { type: 'cool', cfm: 400, qSens: 100, qLat: -1 }).ok).toBe(false);
        // A huge latent removal drives the leaving point past bone-dry.
        expect(Psychro.invertProcess(inlet, { type: 'cool', cfm: 400, qSens: 100, qLat: 5e6 }).ok).toBe(false);
    });

    test('the saturated flag fires when the leaving point lands on the curve', () => {
        const { Psychro, P_STD } = loadEngine();
        const inlet = Psychro.solveState('rh', 80, 50, P_STD);
        // Cool hard (high sensible) with no dehumidification: tdb drops below
        // the entering dew point, so the held W now exceeds saturation at the
        // colder leaving tdb — buildState clamps it and flags saturated.
        const inv = Psychro.invertProcess(inlet, { type: 'cool', cfm: 400, qSens: 200000, qLat: 0 });
        expect(inv.ok).toBe(true);
        expect(inv.saturated).toBe(true);
    });

});

test.describe('psychro-engine: buildState boiling-point guard (#238)', () => {

    // Above the boiling point for the pressure, satPress(tdb) ≥ P and the
    // saturation humidity ratio degenerates (±Infinity or negative).
    // buildState used to clamp W against that and hand back an ok:true,
    // bone-dry state; it must now refuse the point with ok:false.

    test('just below boiling at sea level stays a valid state', () => {
        const { Psychro, P_STD, satHumRatio } = loadEngine();
        // The entry's measured sanity value: still positive, just huge.
        expect(satHumRatio(211.9, P_STD)).toBeCloseTo(584.96, 1);
        const state = Psychro.buildState(211.9, 0.006, P_STD);
        expect(state.ok).toBe(true);
        expect(state.W).toBe(0.006);
        expect(state.rh).toBeGreaterThan(0);
        expect(Number.isFinite(state.tdp)).toBe(true);
    });

    test('212 °F at sea level is refused, not returned bone-dry', () => {
        const { Psychro, P_STD, satHumRatio } = loadEngine();
        expect(satHumRatio(212, P_STD)).toBeLessThan(0);
        const state = Psychro.buildState(212, 0.006, P_STD);
        expect(state.ok).toBe(false);
        expect(state.error).toMatch(/boiling point/);
        expect(state.W).toBeUndefined();
    });

    test('altitude lowers the threshold — 205 °F at 12.2 psia is refused', () => {
        const { Psychro, P_STD, satPress } = loadEngine();
        // Water boils near 202.7 °F at 12.2 psia (satPress(200) ≈ 11.54,
        // satPress(205) ≈ 12.78), so 200 °F is still valid there and
        // 205 °F — fine at sea level — is past boiling.
        expect(satPress(200)).toBeLessThan(12.2);
        expect(satPress(205)).toBeGreaterThan(12.2);
        expect(Psychro.buildState(200, 0.006, 12.2).ok).toBe(true);
        expect(Psychro.buildState(205, 0.006, P_STD).ok).toBe(true);
        const state = Psychro.buildState(205, 0.006, 12.2);
        expect(state.ok).toBe(false);
        expect(state.error).toMatch(/boiling point/);
    });

});

test.describe('psychro-engine: buildState refuses a bad input in solveState’s shape (#336)', () => {

    // buildState opens with solveState's own guard: a non-finite dry-bulb
    // or humidity ratio, or a pressure that is not a finite positive
    // number, returns solveState's "Enter numeric values." Without it a
    // bad pressure came back as the boiling-point refusal (a message about
    // the dry-bulb for a fault in the pressure), a non-finite dry-bulb came
    // back as the same refusal, and a non-finite humidity ratio came back
    // ok:true. One test, one assertion, per refusal.
    const REFUSAL = { ok: false, error: 'Enter numeric values.' };
    const CASES = [
        ['pressure NaN',             [70, 0.008, NaN]],
        ['pressure null',            [70, 0.008, null]],
        ['pressure undefined',       [70, 0.008, undefined]],
        ['pressure 0',               [70, 0.008, 0]],
        ['pressure negative',        [70, 0.008, -14.696]],
        ['pressure non-numeric',     [70, 0.008, 'abc']],
        ['pressure empty string',    [70, 0.008, '']],
        ['pressure Infinity',        [70, 0.008, Infinity]],
        ['dry-bulb NaN',             [NaN, 0.008, 14.696]],
        ['dry-bulb Infinity',        [Infinity, 0.008, 14.696]],
        ['dry-bulb -Infinity',       [-Infinity, 0.008, 14.696]],
        ['humidity ratio NaN',       [70, NaN, 14.696]],
        ['humidity ratio undefined', [70, undefined, 14.696]],
        ['humidity ratio Infinity',  [70, Infinity, 14.696]],
        ['humidity ratio -Infinity', [70, -Infinity, 14.696]],
    ];
    for (const [label, args] of CASES) {
        test(label, () => {
            const { Psychro } = loadEngine();
            expect(Psychro.buildState(...args)).toEqual(REFUSAL);
        });
    }

});

test.describe('psychro-engine: near 32 °F, the wet-bulb is the liquid-water root wherever one exists (#397)', () => {

    // Wa: humRatioFromWetBulb at a wet-bulb of 32 °F. Wb: humRatioFromWetBulb
    // at the largest double below 32. "The band" at a dry-bulb: W from Wa up
    // to (not including) Wb.
    const ICE_TOP = 32 - 2 ** -48;
    const Wa = (E, tdb, P) => E.humRatioFromWetBulb(32, tdb, P);
    const Wb = (E, tdb, P) => E.humRatioFromWetBulb(ICE_TOP, tdb, P);

    test('14 gr/lb at 40.06 / 40.07 °F and 7 gr/lb at 44.41 / 44.42 °F read at or above 32 °F, each pair within 0.01 °F', () => {
        const { wetBulbFromHumRatio, P_STD, GR_PER_LB } = loadEngine();
        // [gr/lb, the two dry-bulbs, the two wet-bulbs], sea level.
        [[14, [40.06, 40.07], [32.0831, 32.0891]],
         [7,  [44.41, 44.42], [32.0020, 32.0079]]].forEach(([gr, tdbs, twbs]) => {
            const label = gr + ' gr/lb at ' + tdbs.join(' / ') + ' °F';
            const got = tdbs.map(t => wetBulbFromHumRatio(gr / GR_PER_LB, t, P_STD));
            got.forEach((t, i) => {
                expect(t, label + ': at or above 32 °F').toBeGreaterThanOrEqual(32);
                expect(t, label).toBeCloseTo(twbs[i], 4);
            });
            expect(Math.abs(got[0] - got[1]), label + ': the pair within 0.01 °F').toBeLessThan(0.01);
        });
    });

    test('in the band the wet-bulb is at or above 32 °F and reproduces W to 1e-15', () => {
        // Dry-bulb 33 to 66 °F by 1, sea level and 15,000 ft; 40 humidity
        // ratios evenly spaced inside the band from max(Wa, 0) to Wb.
        const E = loadEngine();
        let n = 0;
        const misses = [];
        for (const ft of [0, 15000]) {
            const P = E.pressFromAltitude(ft);
            for (let tdb = 33; tdb <= 66; tdb++) {
                const lo = Math.max(Wa(E, tdb, P), 0);
                const hi = Wb(E, tdb, P);
                if (!(hi > lo)) continue;
                for (let i = 0; i < 40; i++) {
                    const W = lo + (hi - lo) * (i + 0.5) / 40;
                    const t = E.wetBulbFromHumRatio(W, tdb, P);
                    const resid = Math.abs(E.humRatioFromWetBulb(t, tdb, P) - W);
                    n++;
                    if (!(t >= 32 && resid <= 1e-15)) misses.push({ ft, tdb, W, t, resid });
                }
            }
        }
        expect(n, 'the sweep reached the band').toBeGreaterThan(0);
        expect(misses.slice(0, 5), misses.length + ' band states below 32 °F or off W').toEqual([]);
    });

    test('the wet-bulb does not fall as W rises in 0.01 gr/lb steps, at eight dry-bulbs, sea level and 15,000 ft', () => {
        // W from 0 to saturation or 60 gr/lb, whichever is lower. A fall of
        // more than 1e-9 °F between neighbouring steps counts.
        test.setTimeout(180_000);
        const E = loadEngine();
        let n = 0;
        const falls = [];
        for (const ft of [0, 15000]) {
            const P = E.pressFromAltitude(ft);
            for (const tdb of [36, 40, 44, 48, 50, 56, 60, 64]) {
                const top = Math.min(E.satHumRatio(tdb, P) * E.GR_PER_LB, 60);
                let prev = -Infinity;
                for (let k = 0; k / 100 <= top; k++) {
                    const t = E.wetBulbFromHumRatio(k / 100 / E.GR_PER_LB, tdb, P);
                    n++;
                    if (t < prev - 1e-9) falls.push({ ft, tdb, gr: k / 100, from: prev, to: t });
                    prev = t;
                }
            }
        }
        expect(n, 'the sweep ran').toBeGreaterThan(0);
        expect(falls.slice(0, 5), falls.length + ' falls').toEqual([]);
    });

    test('at 40 °F the answer steps at Wa: just below it the ice root 31.42996 °F, at it 32 °F', () => {
        const { wetBulbFromHumRatio, humRatioFromWetBulb, P_STD, GR_PER_LB } = loadEngine();
        const wa = humRatioFromWetBulb(32, 40, P_STD);
        expect(wa * GR_PER_LB, 'Wa at 40 °F, gr/lb').toBeCloseTo(13.8754, 4);
        const wBelow = wa * (1 - 1e-9);
        const below = wetBulbFromHumRatio(wBelow, 40, P_STD);
        expect(below).toBeCloseTo(31.42996, 5);
        expect(Math.abs(humRatioFromWetBulb(below, 40, P_STD) - wBelow), 'a root of that W')
            .toBeLessThanOrEqual(1e-15);
        expect(Math.abs(wetBulbFromHumRatio(wa, 40, P_STD) - 32), 'at Wa').toBeLessThanOrEqual(1e-9);
    });

    test('a wet-bulb of 32 °F typed at 40 °F reads back within 1e-9 °F of 32', () => {
        const { Psychro, humRatioFromWetBulb, P_STD } = loadEngine();
        const s = Psychro.solveState('wb', 40, 32, P_STD);
        expect(s.ok).toBe(true);
        expect(s.W, 'W is the liquid form at 32 °F, above zero and not clamped')
            .toBe(humRatioFromWetBulb(32, 40, P_STD));
        expect(s.W).toBeGreaterThan(0);
        expect(Math.abs(s.twb - 32)).toBeLessThanOrEqual(1e-9);
    });

    test('a wet-bulb of 31.5 °F typed at 40 °F is read with the ice form and reported as the liquid root, 32.06835 °F', () => {
        const { Psychro, humRatioFromWetBulb, P_STD } = loadEngine();
        const s = Psychro.solveState('wb', 40, 31.5, P_STD);
        expect(s.ok).toBe(true);
        expect(s.W, 'W is the ice form at 31.5 °F').toBe(humRatioFromWetBulb(31.5, 40, P_STD));
        expect(s.twb, 'at or above 32 °F').toBeGreaterThanOrEqual(32);
        expect(Math.abs(humRatioFromWetBulb(s.twb, 40, P_STD) - s.W), 'a root of that W')
            .toBeLessThanOrEqual(1e-15);
        expect(s.twb).toBeCloseTo(32.06835, 5);
    });

    test('a 25 % / 75 % mass mix of bone-dry 38 °F and 55 °F air reads 33.0882 °F, as buildState(50.75, 0) does', () => {
        const { Psychro, P_STD } = loadEngine();
        const a = Psychro.solveState('rh', 38, 0, P_STD);
        const b = Psychro.solveState('rh', 55, 0, P_STD);
        const m = Psychro.mixAir({
            streams: [{ state: a, share: 25 }, { state: b, share: 75 }], basis: 'mass', P: P_STD,
        });
        expect(m.ok).toBe(true);
        expect(m.exact.W).toBe(0);
        expect(m.exact.tdb, 'the mix lands within 5e-13 of 50.75 °F').toBeCloseTo(50.75, 12);
        expect(m.exact.tdb, 'and not on it').not.toBe(50.75);
        const direct = Psychro.buildState(50.75, 0, P_STD);
        expect(Math.abs(m.exact.twb - direct.twb), 'the two wet-bulbs within 1e-9 °F').toBeLessThanOrEqual(1e-9);
        expect(m.exact.twb).toBeCloseTo(33.0882, 4);
    });

    test('a state moved down its own wet-bulb line reports that wet-bulb, to 1e-6 °F', () => {
        // Starting states: dry-bulb 33 to 66 °F by 1 and 1 to 30 gr/lb by 1
        // (up to saturation), sea level and 15,000 ft. Each is moved to the
        // dry-bulbs a quarter, half and three quarters of the way from its
        // wet-bulb to its dry-bulb, with W from humRatioFromWetBulb at its
        // wet-bulb.
        test.setTimeout(90_000);
        const E = loadEngine();
        let n = 0;
        const off = [];
        for (const ft of [0, 15000]) {
            const P = E.pressFromAltitude(ft);
            for (let tdb = 33; tdb <= 66; tdb++) {
                for (let gr = 1; gr <= 30; gr++) {
                    const W = gr / E.GR_PER_LB;
                    if (W > E.satHumRatio(tdb, P)) continue;
                    const s = E.Psychro.buildState(tdb, W, P);
                    for (const f of [0.25, 0.5, 0.75]) {
                        const t = s.twb + (tdb - s.twb) * f;
                        const moved = E.Psychro.buildState(t, E.humRatioFromWetBulb(s.twb, t, P), P);
                        n++;
                        if (!(Math.abs(moved.twb - s.twb) <= 1e-6)) off.push({ ft, tdb, gr, f, line: s.twb, read: moved.twb });
                    }
                }
            }
        }
        expect(n, 'the sweep ran').toBeGreaterThan(0);
        expect(off.slice(0, 5), off.length + ' moved states off their line').toEqual([]);
    });

    test('outside the rule’s trigger the wet-bulb is the first bisection’s, bit for bit', () => {
        // firstBisection is a copy of the bisection wetBulbFromHumRatio runs
        // first, bracket included. Grid: dry-bulb -30 to 120 °F by 1.3, W at
        // 0/40 to 40/40 of saturation, at 0, 5,000 and 15,000 ft. Skipped:
        // states where firstBisection lands below 32 °F with the dry-bulb at
        // least 32 °F and W at least Wa (the rule's trigger). The compared
        // states include band states where firstBisection lands at or above
        // 32 °F.
        test.setTimeout(120_000);
        const E = loadEngine();
        const firstBisection = (W, tdb, P) => {
            let lo = E.dewPointFromVapPress(E.vapPressFromHumRatio(Math.max(W, 0), P));
            let hi = tdb;
            if (!isFinite(lo) || lo > hi) lo = Math.min(-148, hi - 200);
            for (let i = 0; i < 70; i++) {
                const mid = (lo + hi) / 2;
                if (E.humRatioFromWetBulb(mid, tdb, P) > W) hi = mid; else lo = mid;
            }
            return (lo + hi) / 2;
        };
        let compared = 0, bandCompared = 0;
        const differ = [];
        for (const ft of [0, 5000, 15000]) {
            const P = E.pressFromAltitude(ft);
            for (let tdb = -30; tdb <= 120; tdb += 1.3) {
                const ws = E.satHumRatio(tdb, P);
                for (let k = 0; k <= 40; k++) {
                    const W = ws * k / 40;
                    const ref = firstBisection(W, tdb, P);
                    const wa = Wa(E, tdb, P);
                    if (ref < 32 && tdb >= 32 && W >= wa) continue;
                    compared++;
                    if (tdb >= 32 && W >= wa && W < Wb(E, tdb, P)) bandCompared++;
                    const got = E.wetBulbFromHumRatio(W, tdb, P);
                    if (!Object.is(got, ref)) differ.push({ ft, tdb, k, ref, got });
                }
            }
        }
        expect(compared, 'the sweep compared states').toBeGreaterThan(0);
        expect(bandCompared, 'including band states').toBeGreaterThan(0);
        expect(differ.slice(0, 5), differ.length + ' states differ').toEqual([]);
    });

    test('points on the wet-bulb lines −10 to 40 °F by 10 and −20 to 5 °C by 5 read their own line, to 1e-6 °F', () => {
        // Each line's points run from its wet-bulb to 121 °F by 1 °F, with W
        // from humRatioFromWetBulb (points where that is below zero are
        // left out), at sea level and 15,000 ft.
        const E = loadEngine();
        const lines = [-10, 0, 10, 20, 30, 40, ...[-20, -15, -10, -5, 0, 5].map(c => c * 9 / 5 + 32)];
        let n = 0;
        const off = [];
        for (const ft of [0, 15000]) {
            const P = E.pressFromAltitude(ft);
            for (const twb of lines) {
                for (let t = twb; t <= 121; t += 1) {
                    const W = E.humRatioFromWetBulb(twb, t, P);
                    if (W < 0) continue;
                    n++;
                    const read = E.Psychro.buildState(t, W, P).twb;
                    if (!(Math.abs(read - twb) <= 1e-6)) off.push({ ft, line: twb, tdb: t, read });
                }
            }
        }
        expect(n, 'the sweep ran').toBeGreaterThan(0);
        expect(off.slice(0, 5), off.length + ' points off their line').toEqual([]);
    });

});
