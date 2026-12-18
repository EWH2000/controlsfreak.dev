// Engine-direct tests for /scripts/pid-season.js, the PID tuner's
// Summer / Winter switch. Same vm pattern as pid-engine.spec.js: the
// engine and the season script are pure (no DOM), so both load straight
// into one vm context, in the page's order.
//
// What is pinned here:
//  * Winter is the engine to the bit: with no mirror, pidSeasonView hands
//    back the very object it was given and pidShow its argument untouched.
//  * The table: only the 2-way valve's loop changes with the season, the
//    action follows the mirror, and every caption and description names it.
//  * The summer valve is a direct-acting chilled-water loop. A loop
//    written below from the equations in shown terms, with no call into
//    the engine (only the shared random source, so both see the same
//    draws), is run beside 125 − the engine's loop and must match it.
//
// Too Hot at Perfect is compared only up to the first load step plus 200
// samples. Past the stability limit any round-off difference between two
// exact loops grows: the two loops agree to about 1e-11 up to the first
// load step, and after a +20 % step the difference passes 1e-9 about 576
// samples later and reaches about 45 % of output a few thousand samples
// on (measured when this was written). That is the loop amplifying the
// last bit of floating-point arithmetic, which a perfect sensor does not
// mask; with the noise at Typical the same tuning stays within 1e-9 for
// the whole run, and so does every other tuning at either stop.

const fs   = require('node:fs');
const path = require('node:path');
const vm   = require('node:vm');
const { test, expect } = require('@playwright/test');

function load() {
    const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'html', 'scripts', f), 'utf8');
    // Two classic scripts in one context, as the page loads them: their
    // top-level declarations share the context's global scope.
    const ctx = vm.createContext({});
    vm.runInContext(read('pid-engine.js'), ctx);
    vm.runInContext(read('pid-season.js'), ctx);
    return vm.runInContext('({ PID_PROC, pidPresets, pidNoiseSpec, pidRandom, createPidLoop,'
        + ' PID_SEASON, PID_SEASON_MIRROR, pidSeasonView, pidShow })', ctx);
}

const {
    PID_PROC, pidPresets, pidNoiseSpec, pidRandom, createPidLoop,
    PID_SEASON, PID_SEASON_MIRROR, pidSeasonView, pidShow,
} = load();

const KEYS = ['fast', 'med', 'slow', 'vhigh'];
const TUNINGS = ['sluggish', 'decent', 'aggr', 'hot'];
const SEEDS = (n) => Array.from({ length: n }, (_, i) => 1000 + 7919 * i);

test('winter is the engine to the bit: no mirror, no copy and no arithmetic', () => {
    for (const key of KEYS) {
        const cell = PID_SEASON[key].winter;
        expect(cell.mirror, `${key} winter`).toBeNull();
        expect(pidSeasonView(PID_PROC[key], cell.mirror) === PID_PROC[key], `${key}: the same object`).toBe(true);
    }
    for (const m of [null, undefined]) {
        for (const v of [0, -0, 70.30000000000001, 1e-300, -12.5, NaN, Infinity]) {
            expect(Object.is(pidShow(v, m), v), `pidShow(${v}, ${m})`).toBe(true);
        }
    }
});

test('the table: only the 2-way valve\'s loop changes with the season, and every label names the action', () => {
    expect(Object.keys(PID_SEASON).sort()).toEqual(Object.keys(PID_PROC).sort());
    // Main's four load sentences, unchanged in winter.
    const mainLoad = {
        fast:  'More load = more boxes open, so static falls at the same fan speed.',
        med:   'More load = colder air onto the coil.',
        slow:  'More load = colder outside.',
        vhigh: 'More load = colder air from the air handler.',
    };
    for (const key of KEYS) {
        expect(Object.keys(PID_SEASON[key]).sort()).toEqual(['summer', 'winter']);
        expect(PID_SEASON[key].winter.load, `${key} winter load line`).toBe(mainLoad[key]);
        for (const season of ['winter', 'summer']) {
            const c = PID_SEASON[key][season];
            const at = `${key} ${season}`;
            expect(['reverse', 'direct'], at).toContain(c.action);
            // The action follows the mirror: the reflected scene is the
            // direct-acting one, every other scene is the engine's own
            // reverse-acting loop.
            expect(c.action === 'direct', at).toBe(c.mirror !== null);
            const word = c.action + '-acting';
            expect(c.cap, `${at} caption`).toContain(word);
            expect(c.sr.toLowerCase(), `${at} description`).toContain(word);
        }
    }
    const changed = KEYS.filter((k) => JSON.stringify(PID_SEASON[k].winter) !== JSON.stringify(PID_SEASON[k].summer));
    expect(changed.sort()).toEqual(['med', 'slow', 'vhigh']);
    // The radiator and the reheat coil change only their description; the
    // valve changes its loop.
    for (const key of ['slow', 'vhigh']) {
        const { sr: a, ...w } = PID_SEASON[key].winter, { sr: b, ...s } = PID_SEASON[key].summer;
        expect(s, key).toEqual(w);
        expect(b, key).toMatch(/only heats\.$/);
    }
    expect(PID_SEASON.med.winter.mirror).toBeNull();
    expect(PID_SEASON.med.summer.mirror).toBe(PID_SEASON_MIRROR);
    expect(PID_SEASON.med.summer.cap).toBe('chilled water · direct-acting');
    expect(PID_SEASON.med.winter.cap).toBe('hot water · reverse-acting');
    expect(PID_SEASON.med.summer.load).toBe('More load = warmer air onto the coil.');
});

test('the summer valve as shown: setpoint 55 °F, resting air 70 °F, the engine untouched', () => {
    const before = JSON.stringify(PID_PROC);
    const v = pidSeasonView(PID_PROC.med, PID_SEASON_MIRROR);
    expect(v).not.toBe(PID_PROC.med);
    expect(v.sp).toBe(55);
    expect(v.bias).toBe(70);
    for (const k of Object.keys(PID_PROC.med)) {
        if (k !== 'sp' && k !== 'bias') expect(v[k], k).toBe(PID_PROC.med[k]);
    }
    expect(JSON.stringify(PID_PROC), 'PID_PROC is not touched').toBe(before);
    // The reflection is its own inverse, exactly on the setpoints the page
    // can reach (55 and a nudge of 1.5 °F either way).
    for (const x of [55, 53.5, 56.5, 70, 68.5, 71.5]) expect(pidShow(pidShow(x, 125), 125)).toBe(x);
});

test('the summer valve\'s shown readings stay on the sensor\'s 0.1 °F grid', () => {
    // The mirror is a whole number of 0.1 °F steps, so reflecting a
    // quantized reading lands on the same grid.
    let readings = 0;
    for (const stop of [1, 2, 3, 4]) {
        for (const seed of SEEDS(3)) {
            const t = pidPresets('med').decent;
            const L = createPidLoop(PID_PROC.med, { random: pidRandom(seed) });
            L.Kc = t.kc; L.rep = t.rep; L.rate = 0;
            L.setNoise(pidNoiseSpec('med', stop));
            L.settleAt(PID_PROC.med.sp);
            for (let i = 0; i < 2000; i++) {
                if (i === 500) L.loadPct = 10;
                if (i === 1200) L.loadPct = -20;
                L.step();
                const shown = pidShow(L.meas, PID_SEASON_MIRROR) * 10;
                expect(Math.abs(shown - Math.round(shown)), `stop ${stop} seed ${seed} step ${i}`).toBeLessThan(1e-6);
                readings++;
            }
        }
    }
    expect(readings).toBe(24000);
});

// A direct-acting loop on a cooling coil, written from its equations in
// shown terms: error = reading − setpoint; derivative on the reading with
// the direct-acting sign; the air falls as the output rises, toward the
// resting air (70 °F) with the valve shut and no load. The sensor's noise
// is the same draws as the engine's, entering mirrored (the sensor reads
// the true air minus the engine's noise sample).
function directLoop(proc, random, mirror) {
    const dt = proc.win / 600;
    const deadSteps = Math.max(0, Math.round(proc.dead / dt));
    const rest = mirror - proc.bias;               // 70 °F
    const gain = -proc.kproc;                       // the air falls as the output rises
    let spec = null, nz = 0, iOut = 0, yPrev = rest;
    const uQ = new Array(deadSteps).fill(0), lQ = new Array(deadSteps).fill(0);
    const X = { y: rest, reading: rest, u: 0, Kc: 2, rep: 0.5, rate: 0, sp: mirror - proc.sp, loadPct: 0 };
    X.setNoise = (s) => { spec = s || null; nz = 0; };
    X.settleAt = (sp) => {
        X.sp = sp;
        const u = Math.max(0, Math.min(100, (sp - rest) / gain + X.loadPct));
        X.u = u; iOut = u; uQ.fill(u); lQ.fill(X.loadPct);
        X.y = sp; X.reading = sp; yPrev = sp; nz = 0;
    };
    X.step = () => {
        let reading = X.y;
        if (spec) {
            const a = Math.exp(-dt / spec.tauN);
            let g = 0;
            for (let i = 0; i < 6; i++) g += random();
            g = (g - 3) / Math.sqrt(0.5);
            nz = a * nz + Math.sqrt(1 - a * a) * spec.sd * g;
            nz = Math.max(-spec.clamp, Math.min(spec.clamp, nz));
            reading = X.y - nz;
            if (spec.q > 0) reading = Math.round(reading / spec.q) * spec.q;
        }
        const Td = X.rate * 60;
        const e = (reading - X.sp) / proc.range * 100;                    // direct-acting
        const P = X.Kc * e;
        const D = X.Kc * Td * (reading - yPrev) / dt / proc.range * 100;  // on the reading, direct-acting
        const u = Math.max(0, Math.min(100, P + iOut + D));
        const intoRail = (u >= 100 && e > 0) || (u <= 0 && e < 0);
        const braking = D * e < 0 && Math.abs(D) > 2;
        if (!intoRail && !braking) iOut += X.Kc * (X.rep / 60) * e * dt;
        uQ.push(u); const uEff = uQ.shift();
        lQ.push(X.loadPct); const lEff = lQ.shift();
        yPrev = reading; X.reading = reading; X.u = u;
        X.y = X.y + dt * (-(X.y - rest) + gain * (uEff - lEff)) / proc.tau;
        return X;
    };
    return X;
}

test('the summer valve is a direct-acting chilled-water loop: 125 − the engine matches one written on its own', () => {
    const proc = PID_PROC.med, c = PID_SEASON_MIRROR;
    const schedules = [{ 2500: 10 }, { 500: 10, 2500: -10 }, { 100: 20 }];
    const checked = [];
    for (const sc of schedules) {
        const firstLoad = Math.min(...Object.keys(sc).map(Number));
        for (const tn of TUNINGS) {
            for (const stop of [0, 2]) {
                // See the header: past the stability limit with a perfect
                // sensor, Too Hot amplifies round-off after a load step.
                const until = tn === 'hot' && stop === 0 ? firstLoad + 200 : 5000;
                for (const seed of stop === 0 ? [1000] : SEEDS(5)) {
                    const t = pidPresets('med')[tn];
                    const A = createPidLoop(proc, { random: pidRandom(seed) });
                    const B = directLoop(proc, pidRandom(seed), c);
                    for (const L of [A, B]) { L.Kc = t.kc; L.rep = t.rep; L.rate = 0; L.setNoise(pidNoiseSpec('med', stop)); }
                    A.settleAt(proc.sp);
                    B.settleAt(c - proc.sp);
                    expect(B.sp).toBe(55);
                    expect(B.u, 'both settle at the same output').toBe(A.u);
                    let worst = 0;
                    for (let i = 0; i < until; i++) {
                        if (sc[i] !== undefined) { A.loadPct = sc[i]; B.loadPct = sc[i]; }
                        A.step(); B.step();
                        worst = Math.max(worst, Math.abs(pidShow(A.meas, c) - B.reading), Math.abs(A.u - B.u));
                    }
                    expect(worst, `${JSON.stringify(sc)} ${tn} stop ${stop} seed ${seed}`).toBeLessThan(1e-9);
                    checked.push(until);
                }
            }
        }
    }
    expect(checked.length).toBe(3 * 4 * (1 + 5));
});

test('the same holds with derivative action: its sign follows the reading', () => {
    // Every preset has rate 0, so the test above never moves the D term.
    // Decent PI with rate set by hand (0.03 and 0.1 min), a perfect sensor
    // and a typical one: a D of the wrong sign in the reflection, or a
    // braking gate that read its sign wrongly, would part the two loops
    // here.
    const proc = PID_PROC.med, c = PID_SEASON_MIRROR, t = pidPresets('med').decent;
    let runs = 0, dMoved = 0;
    for (const rate of [0.03, 0.1]) {
        for (const stop of [0, 2]) {
            for (const seed of stop === 0 ? [1000] : SEEDS(5)) {
                const A = createPidLoop(proc, { random: pidRandom(seed) });
                const B = directLoop(proc, pidRandom(seed), c);
                for (const L of [A, B]) { L.Kc = t.kc; L.rep = t.rep; L.rate = rate; L.setNoise(pidNoiseSpec('med', stop)); }
                A.settleAt(proc.sp);
                B.settleAt(c - proc.sp);
                let worst = 0, uPI = 0;
                for (let i = 0; i < 5000; i++) {
                    if (i === 500) { A.loadPct = 10; B.loadPct = 10; }
                    if (i === 2500) { A.loadPct = -10; B.loadPct = -10; }
                    A.step(); B.step();
                    worst = Math.max(worst, Math.abs(pidShow(A.meas, c) - B.reading), Math.abs(A.u - B.u));
                }
                // The same run with rate 0 gives a different output, so the
                // derivative term was doing something in this one.
                const Z = createPidLoop(proc, { random: pidRandom(seed) });
                Z.Kc = t.kc; Z.rep = t.rep; Z.rate = 0; Z.setNoise(pidNoiseSpec('med', stop));
                Z.settleAt(proc.sp);
                const A2 = createPidLoop(proc, { random: pidRandom(seed) });
                A2.Kc = t.kc; A2.rep = t.rep; A2.rate = rate; A2.setNoise(pidNoiseSpec('med', stop));
                A2.settleAt(proc.sp);
                for (let i = 0; i < 700; i++) {
                    if (i === 500) { Z.loadPct = 10; A2.loadPct = 10; }
                    Z.step(); A2.step();
                    uPI = Math.max(uPI, Math.abs(Z.u - A2.u));
                }
                if (uPI > 0.01) dMoved++;
                expect(worst, `rate ${rate} stop ${stop} seed ${seed}`).toBeLessThan(1e-9);
                runs++;
            }
        }
    }
    expect(runs).toBe(2 * (1 + 5));
    expect(dMoved, 'the derivative term changed the output in every run').toBe(runs);
});

test('in summer, more load is warmer air onto the coil: the reading climbs above setpoint and the output rises', () => {
    // Decent PI, a perfect sensor, one Add load from settled: the output
    // goes 62.5 → 72.5 % and the shown reading rises past 55 °F while the
    // output is still rising, then settles back at setpoint. Measured
    // when this was written: a peak of 55.73 °F.
    const proc = PID_PROC.med, c = PID_SEASON_MIRROR, t = pidPresets('med').decent;
    const L = createPidLoop(proc, { random: pidRandom(1) });
    L.Kc = t.kc; L.rep = t.rep; L.rate = 0;
    L.setNoise(null);
    L.settleAt(proc.sp);
    expect(L.u).toBe(62.5);
    expect(pidShow(L.sp, c)).toBe(55);
    L.loadPct = 10;
    let peak = -Infinity, uAtPeak = null;
    for (let i = 0; i < 3000; i++) {
        L.step();
        const shown = pidShow(L.meas, c);
        if (shown > peak) { peak = shown; uAtPeak = L.u; }
    }
    expect(peak).toBeGreaterThan(55.5);
    expect(peak).toBeLessThan(56);
    expect(uAtPeak, 'the output was above its old value when the reading peaked').toBeGreaterThan(62.5);
    expect(L.u).toBeCloseTo(72.5, 6);
    expect(pidShow(L.meas, c)).toBeCloseTo(55, 6);
});
