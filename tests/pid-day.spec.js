// Engine-direct tests for /scripts/pid-day.js, the PID tuner's day in the
// building. Same vm pattern as pid-engine.spec.js: the engine, the season
// script and the day script are pure (no DOM), so all three load straight
// into one vm context, in the page's order.
//
// What is pinned here, each against the owner's words of 2026-12-17
// (rulings section 56) or the simulator's own choice it rests on:
//  * His 30 %: the winter 2-way valve's steady need moves about 30 points
//    over the occupied hours of a 20 °F day.
//  * His "I think ... bigger than the weather", exactly as far as it holds
//    in the constants, so a later change cannot flip it unnoticed.
//  * The simulator's floor: on the worst reader path the fan and the
//    summer valve are never asked for less than 5 % output.
//  * The night: no loop runs while the air handler is off, and nothing is
//    drawn from the random source; the loop the page reads is never null,
//    and the parked one is never stepped; the 07:00 start is from rest;
//    the radiator's setpoint drops 10 °F at 18:00 and comes back at 07:00
//    on the exact sample.
//  * Fast-forward's landings; midnight; the report's durations, and where
//    its occupied figures start (the reading at setpoint, not the band's
//    edge).

const fs   = require('node:fs');
const path = require('node:path');
const vm   = require('node:vm');
const { test, expect } = require('@playwright/test');

function load() {
    const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'html', 'scripts', f), 'utf8');
    const ctx = vm.createContext({});
    vm.runInContext(read('pid-engine.js'), ctx);
    vm.runInContext(read('pid-season.js'), ctx);
    vm.runInContext(read('pid-day.js'), ctx);
    return vm.runInContext('({ PID_PROC, pidPresets, pidNoiseSpec, pidRandom, createPidLoop, PID_SEASON,'
        + ' DAY_S, DAY_SWINGS, DAY_K_OCC, DAY_K_SUN, DAY_SETBACK, DAY_LAND, DAY_FIELD_BAND,'
        + ' dayOatOff, dayNeed, dayHas, dayKOat, dayClock, dayDur, daySun, dayOcc,'
        + ' createPidDay, createPidDayLog, pidDayReportText, drawPidDay })', ctx);
}

const D = load();
const SEEDS = (n) => Array.from({ length: n }, (_, i) => 1000 + 7919 * i);

// A day as the page makes one: the sliders' tuning, the noise stop, the
// scene's own setpoint (engine terms), no presses.
function makeDay(key, season, o = {}) {
    const proc = D.PID_PROC[key];
    const t = D.pidPresets(key)[o.tuning || 'decent'];
    return D.createPidDay(proc, key, {
        season, random: o.random || D.pidRandom(o.seed || 1000), swing: o.swing || 20,
        Kc: o.Kc !== undefined ? o.Kc : t.kc, rep: o.rep !== undefined ? o.rep : t.rep, rate: 0,
        noise: D.pidNoiseSpec(key, o.stop === undefined ? 2 : o.stop),
        spOcc: proc.sp, user: o.user || 0,
    });
}

// The occupied hours' steady need, every second.
function needSpan(key, season, swing, extra) {
    let lo = Infinity, hi = -Infinity;
    for (let t = 7 * 3600; t < 18 * 3600; t++) {
        const v = D.dayNeed(key, season, t, swing) + (extra || 0);
        lo = Math.min(lo, v); hi = Math.max(hi, v);
    }
    return { lo, hi, span: hi - lo };
}

test('his 30 %: the winter 2-way valve\'s day moves its output about 30 points at a 20 °F swing', () => {
    // "right around 30%" for a heating valve over a cold day with about a
    // 20-degree swing (question 10). Occupied hours, steady need.
    const s = needSpan('med', 'winter', 20);
    expect(s.span).toBeGreaterThan(29.1 - 0.5);
    expect(s.span).toBeLessThan(29.1 + 0.5);
});

test('his "bigger than the weather", exactly as far as the constants carry it', () => {
    // Weather = K × swing (coldest to warmest); occupancy and sun = their
    // constants where the loop's sign uses them.
    const weather = (key, season, swing) => D.dayKOat(key, season) * swing;
    for (const swing of D.DAY_SWINGS) {
        // fan (either season) and the summer valve: the sun beats the weather
        for (const [key, season] of [['fast', 'winter'], ['fast', 'summer'], ['med', 'summer']]) {
            expect(D.DAY_K_SUN, `${key} ${season} ${swing}`).toBeGreaterThan(weather(key, season, swing));
        }
    }
    expect([10, 15, 17.5]).toEqual(D.DAY_SWINGS.map((s) => weather('fast', 'winter', s)));
    // the radiator: occupancy + sun (35) beat the weather only at 20 °F
    const both = D.DAY_K_OCC + D.DAY_K_SUN;
    expect(both).toBe(35);
    expect(both).toBeGreaterThan(weather('slow', 'winter', 20));
    expect(both).toBeLessThan(weather('slow', 'winter', 30));
    expect(both).toBeLessThan(weather('slow', 'winter', 35));
    // the winter valve's day has no occupancy or sun term at all
    for (let t = 0; t < D.DAY_S; t += 600) {
        const off = D.dayOatOff(t, 20);
        expect(D.dayNeed('med', 'winter', t, 20)).toBeCloseTo(50 - 1.5 * off, 9);
    }
});

test('the worst reader path never asks the fan or the summer valve for less than 5 % output', () => {
    // Two Load − presses (−20 %) and the setpoint nudge toward less output
    // (−6.25 % on every scene), over the occupied hours, at every swing.
    for (const swing of D.DAY_SWINGS) {
        for (const [key, season] of [['fast', 'winter'], ['fast', 'summer'], ['med', 'summer']]) {
            const s = needSpan(key, season, swing, -20 - 6.25);
            expect(s.lo, `${key} ${season} ${swing}`).toBeGreaterThanOrEqual(5);
        }
    }
});

test('which cells have a day: not the reheat coil, and not the radiator in summer', () => {
    expect(D.dayHas('fast', 'winter') && D.dayHas('fast', 'summer')).toBe(true);
    expect(D.dayHas('med', 'winter') && D.dayHas('med', 'summer')).toBe(true);
    expect(D.dayHas('slow', 'winter')).toBe(true);
    expect(D.dayHas('slow', 'summer')).toBe(false);
    expect(D.dayHas('vhigh', 'winter') || D.dayHas('vhigh', 'summer')).toBe(false);
});

test('fast-forward lands 30 s of watching before each 07:00 and 18:00', () => {
    const want = { fast: ['06:58:00', '17:58:00'], med: ['06:48:00', '17:48:00'], slow: ['06:00:00', '17:00:00'] };
    for (const key of Object.keys(want)) {
        const d = makeDay(key, 'winter');
        const k0 = d.K_OCC - D.DAY_LAND;
        const k1 = d.nextLanding(k0), k2 = d.nextLanding(k1), k3 = d.nextLanding(k2);
        expect([k1, k2, k3].map((k) => D.dayClock(k * d.dt, true)), key)
            .toEqual([want[key][1], want[key][0], want[key][1]]);
        expect(D.DAY_LAND * d.dt / (d.dt * 30), `${key}: 900 samples is 30 s at 30 a second`).toBe(30);
        expect(k2 - k1 > d.N - (d.K_UNOCC - d.K_OCC) - 1, `${key}: the evening landing runs through midnight`).toBe(true);
        // 11 hours and 13 hours at a day a minute: 27.5 s and 32.5 s
        expect((k1 - k0) / d.N * 60).toBeCloseTo(27.5, 9);
        expect((k2 - k1) / d.N * 60).toBeCloseTo(32.5, 9);
    }
});

test('while the air handler is off no loop runs and nothing is drawn from the random source', () => {
    for (const key of ['fast', 'med']) {
        for (const season of ['winter', 'summer']) {
            let draws = 0;
            const base = D.pidRandom(4242);
            const random = () => { draws++; return base(); };
            const d = makeDay(key, season, { random, stop: 2 });
            const land = d.K_OCC - D.DAY_LAND;
            const seen = [];
            let nulls = 0;
            d.runUp(land, (s) => {
                seen.push(s.on);
                if (d.current() === null) nulls++;
            });
            expect(nulls, 'the page always has a loop to read').toBe(0);
            expect(seen.length, `${key} ${season}: the run-up steps from midnight`).toBe(land);
            expect(seen.every((on) => on === false)).toBe(true);
            expect(draws, `${key} ${season}: no draws before 07:00`).toBe(0);
            const parked = d.current();
            expect(parked.n, 'the parked loop is never stepped').toBe(0);
            // on to 07:00: still nothing drawn, the parked loop still unstepped
            let lit = 0;
            while (d.k < d.K_OCC) {
                const s = d.step();
                if (s.on || s.meas !== null || s.u !== 0) lit++;
            }
            expect(lit, 'off, no reading and 0 % output up to 07:00').toBe(0);
            expect(draws).toBe(0);
            expect(parked.n).toBe(0);
            // 07:00: a fresh loop, which draws
            const s7 = d.step();
            expect(s7.code).toBe('OCC');
            expect(s7.on).toBe(true);
            expect(d.current()).not.toBe(parked);
            expect(draws).toBeGreaterThan(0);
            // 18:00: the loop stops and is parked; the night draws nothing
            while (d.k < d.K_UNOCC) d.step();
            const before = draws;
            const running = d.current();
            const n18 = running.n;
            const s18 = d.step();
            expect(s18.code).toBe('UNOCC');
            expect(s18.on).toBe(false);
            expect(d.current(), 'the stopped loop is the parked one').toBe(running);
            for (let i = 0; i < 1000; i++) d.step();
            expect(draws, `${key} ${season}: nothing drawn after 18:00`).toBe(before);
            expect(running.n, 'and it is not stepped').toBe(n18);
            // a tuning or noise change while off reaches the parked loop and draws nothing
            d.setTuning(1.5, 0.75, 0);
            d.setNoise(D.pidNoiseSpec(key, 4));
            expect([running.Kc, running.rep, running.rate]).toEqual([1.5, 0.75, 0]);
            expect(draws).toBe(before);
        }
    }
});

test('the 07:00 start is from rest: the reading at the resting value and no integral', () => {
    // Gain 1 and a perfect sensor, so the first output is the
    // proportional term alone if the integral starts at 0: 30 % on the
    // 2-way valve (15 °F of error on its 50 °F span) and the fan.
    for (const key of ['fast', 'med']) {
        const proc = D.PID_PROC[key];
        const d = makeDay(key, 'winter', { Kc: 1, rep: 0.5, stop: 0 });
        d.runUp(d.K_OCC, null);
        const s = d.step();
        expect(s.code).toBe('OCC');
        expect(s.pv, `${key}: the true process starts at rest`).toBe(proc.bias);
        expect(s.meas).toBe(proc.bias);
        expect(s.u, `${key}: proportional only`).toBeCloseTo((proc.sp - proc.bias) / proc.range * 100, 9);
    }
});

test('the radiator: set back 10 °F from 18:00, back up at 07:00, on the exact sample', () => {
    const d = makeDay('slow', 'winter', { stop: 0 });
    d.runUp(d.K_OCC - D.DAY_LAND, null);
    expect(D.DAY_SETBACK).toBe(10);
    let s;
    while (d.k < d.K_OCC - 1) s = d.step();
    s = d.step();
    expect([s.kd, s.sp]).toEqual([d.K_OCC - 1, 62]);
    s = d.step();
    expect([s.kd, s.sp, s.code]).toEqual([d.K_OCC, 72, 'OCC']);
    while (d.k < d.K_UNOCC - 1) d.step();
    s = d.step();
    expect([s.kd, s.sp]).toEqual([d.K_UNOCC - 1, 72]);
    s = d.step();
    expect([s.kd, s.sp, s.code]).toEqual([d.K_UNOCC, 62, 'UNOCC']);
    expect(s.on, 'the radiator runs all night').toBe(true);
});

test('the fan\'s day is the same loop to the bit in winter and in summer', () => {
    for (const tuning of ['sluggish', 'decent', 'aggr', 'hot']) {
        for (const swing of [20, 35]) {
            const a = makeDay('fast', 'winter', { tuning, swing, seed: 77 });
            const b = makeDay('fast', 'summer', { tuning, swing, seed: 77 });
            a.runUp(a.K_OCC - 10, null);
            b.runUp(b.K_OCC - 10, null);
            for (let i = 0; i < 20000; i++) {
                const x = a.step(), y = b.step();
                if (x.u !== y.u || x.meas !== y.meas) throw new Error(`${tuning} ${swing}: differ at ${i}`);
            }
        }
    }
});

// The page's shown values for one sample, as the page makes them.
const shownOf = (s, mirror) => ({
    on: s.on,
    meas: s.on ? (mirror ? mirror - s.meas : s.meas) : null,
    sp: s.on ? (mirror ? mirror - s.sp : s.sp) : null,
    u: s.u,
});

test('midnight clears the day and keeps a Yesterday; the run-up\'s midnight keeps none', () => {
    // The radiator's run-up starts at 18:00 the evening before and crosses
    // midnight: no occupied day was watched, so no Yesterday.
    const d = makeDay('slow', 'winter', { stop: 0 });
    const log = D.createPidDayLog({ mode: d.mode, band: 1, dt: d.dt, K_OCC: d.K_OCC, K_UNOCC: d.K_UNOCC });
    let crossed = 0;
    d.runUp(d.K_OCC - D.DAY_LAND, (s) => { if (log.add(s, shownOf(s, null), true)) crossed++; });
    expect(crossed, 'the run-up crossed one midnight').toBe(1);
    expect(log.yesterday).toBeNull();
    // the bins hold today only: nothing after 06:00 yet
    const m6 = 6 * 60;
    expect(log.bins.has[m6 - 1]).toBe(1);
    expect(log.bins.has.slice(m6 + 1).every((v) => v === 0)).toBe(true);
    // run on through a watched day and past the next midnight
    while (d.k < d.N) { const x = d.step(); log.add(x, shownOf(x, null), false); }
    expect(log.yesterday, 'the day before 00:00 is still today').toBeNull();
    const s = d.step();
    expect(s.kd).toBe(0);
    expect(log.add(s, shownOf(s, null), false)).toBe(true);
    expect(log.yesterday).not.toBeNull();
    expect(log.yesterday.started).toBe(true);
    expect(log.bins.has.slice(1).every((v) => v === 0), 'today starts empty after the first minute').toBe(true);
    expect(log.bins.ticks).toEqual([]);
});

test('the air handler\'s run-up fills today from midnight with the off flag', () => {
    const d = makeDay('med', 'winter');
    const log = D.createPidDayLog({ mode: d.mode, band: 1, dt: d.dt, K_OCC: d.K_OCC, K_UNOCC: d.K_UNOCC });
    d.runUp(d.K_OCC - D.DAY_LAND, (s) => log.add(s, shownOf(s, null), true));
    const lastM = Math.floor((d.K_OCC - D.DAY_LAND - 1) * d.dt / 60);
    for (let m = 0; m <= lastM; m++) {
        expect(log.bins.off[m] && !log.bins.has[m] && log.bins.uHi[m] === 0, `minute ${m}`).toBeTruthy();
    }
    expect(D.pidDayReportText(log.report.state(), 'Today', { band: '±1 °F' }, false))
        .toBe('Today: the air handler starts at 07:00.');
});

test('the report: his band, the start, and the default day on the 2-way valve', () => {
    // Decent PI, Perfect, 20 °F, the winter valve, run from the landing to
    // 18:00 (the design's figures: inside ±1 °F after 1 min 29 s, output
    // 35–64 % once the reading has reached setpoint, and the start on
    // 100 % for about 11 s).
    const d = makeDay('med', 'winter', { stop: 0 });
    const log = D.createPidDayLog({ mode: d.mode, band: D.DAY_FIELD_BAND.med, dt: d.dt, K_OCC: d.K_OCC, K_UNOCC: d.K_UNOCC });
    d.runUp(d.K_OCC - D.DAY_LAND, (s) => log.add(s, shownOf(s, null), true));
    let at100 = 0, entered = false;
    while (d.k < d.K_UNOCC) {
        const s = d.step();
        log.add(s, shownOf(s, null), false);
        if (!entered && s.on && Math.abs(s.meas - s.sp) <= 1) entered = true;
        if (!entered && s.u >= 100) at100++;
    }
    const st = log.report.state();
    expect(st.inK * d.dt).toBeCloseTo(89, -0.5);
    expect(Math.round(st.uLo)).toBeGreaterThanOrEqual(34);
    expect(Math.round(st.uLo)).toBeLessThanOrEqual(36);
    expect(Math.round(st.uHi)).toBeGreaterThanOrEqual(63);
    expect(Math.round(st.uHi)).toBeLessThanOrEqual(65);
    expect(at100 * d.dt, 'on 100 % for about 11 s from 07:00').toBeGreaterThan(9);
    expect(at100 * d.dt).toBeLessThan(13);
    const text = D.pidDayReportText(st, 'Today', { band: '±1 °F', dist: (v) => v.toFixed(2) + ' °F' }, true);
    expect(text).toMatch(/^Today: started at 07:00; inside ±1 °F after 1 min 29 s\. Occupied since the reading reached setpoint: outside the band 0 s of 10 h 5\d min, largest 0\.0\d °F from setpoint, output 3[456]–6[345] %\.$/);
});

test('the report\'s largest is how far the reading wandered once at setpoint, not the band\'s edge', () => {
    // Decent PI, Perfect, 20 °F: each loop holds setpoint all day once it
    // is there, so its largest distance is well under half the band. Read
    // from the band's edge, the figure was about the whole band every day.
    for (const key of ['fast', 'med', 'slow']) {
        const d = makeDay(key, 'winter', { stop: 0 });
        const band = D.DAY_FIELD_BAND[key];
        const log = D.createPidDayLog({ mode: d.mode, band, dt: d.dt, K_OCC: d.K_OCC, K_UNOCC: d.K_UNOCC });
        d.runUp(d.K_OCC - D.DAY_LAND, (s) => log.add(s, shownOf(s, null), true));
        while (d.k < d.K_UNOCC) { const s = d.step(); log.add(s, shownOf(s, null), false); }
        const st = log.report.state();
        expect(st.atK, `${key}: the reading reached setpoint`).not.toBeNull();
        expect(st.atK, `${key}: no sooner than it came inside the band`).toBeGreaterThanOrEqual(st.inK);
        expect(st.maxD / band, `${key}: largest, as a share of the band`).toBeLessThan(0.25);
        expect(st.outN, `${key}: never outside the band once there`).toBe(0);
    }
});

test('the report: inside the band but not yet at setpoint says so, and "did not" once the day is over', () => {
    const st = { mode: 'ahu', started: true, inK: 11, atK: null, dt: 0.8, cnt: 0, outN: 0, maxD: 0, uLo: Infinity, uHi: -Infinity };
    expect(D.pidDayReportText(st, 'Today', { band: '±1 °F' }, false))
        .toBe('Today: started at 07:00; inside ±1 °F after 9 s; not at setpoint yet.');
    expect(D.pidDayReportText(st, 'Yesterday', { band: '±1 °F' }, true))
        .toBe('Yesterday: started at 07:00; inside ±1 °F after 9 s; did not reach setpoint by 18:00.');
});

test('the report: the Sluggish radiator\'s recovery takes over an hour, and says so', () => {
    const d = makeDay('slow', 'winter', { tuning: 'sluggish', stop: 0 });
    const log = D.createPidDayLog({ mode: d.mode, band: 1, dt: d.dt, K_OCC: d.K_OCC, K_UNOCC: d.K_UNOCC });
    d.runUp(d.K_OCC - D.DAY_LAND, (s) => log.add(s, shownOf(s, null), true));
    expect(D.pidDayReportText(log.report.state(), 'Today', { band: '±1 °F', setback: '62 °F' }, false))
        .toBe('Today: set back to 62 °F until 07:00.');
    while (d.k < d.K_OCC + Math.round(1800 / d.dt)) { const s = d.step(); log.add(s, shownOf(s, null), false); }
    expect(D.pidDayReportText(log.report.state(), 'Today', { band: '±1 °F' }, false))
        .toBe('Today: setpoint back up at 07:00; not inside ±1 °F yet.');
    while (d.k < d.K_UNOCC) { const s = d.step(); log.add(s, shownOf(s, null), false); }
    const st = log.report.state();
    expect(st.inK * d.dt).toBeGreaterThan(3600);
    expect(D.pidDayReportText(st, 'Today', { band: '±1 °F', dist: (v) => v.toFixed(2) + ' °F' }, true))
        .toMatch(/^Today: setpoint back up at 07:00; inside ±1 °F after 1 h \d+ min\. /);
});

test('the honest note: two Load + presses on a 35 °F day hold the radiator at about 100 % from 07:00', () => {
    // The page's note: "it sits at 100 % ... and the reading stays off
    // setpoint until the load eases". The PI output dips a few tenths
    // under 100 % as the error shrinks and the clamped integral catches
    // up, so the bound is 99.5 %, not 100.
    const d = makeDay('slow', 'winter', { swing: 35, stop: 0, user: 20 });
    d.runUp(d.K_OCC, null);
    let s;
    let below = 0;
    for (let i = 0; i < Math.round(1800 / d.dt); i++) {
        s = d.step();
        if (s.u < 99.5) below++;
    }
    expect(below, 'samples under 99.5 % from 07:00 to 07:30').toBe(0);
    expect(s.meas, 'the room still short of 72 °F at 07:30').toBeLessThan(72);
});

test('durations come from one rounded total: never "60 min" or "60 s"', () => {
    expect(D.dayDur(0)).toBe('0 s');
    expect(D.dayDur(8.4)).toBe('8 s');
    expect(D.dayDur(59.6)).toBe('1 min');
    expect(D.dayDur(89)).toBe('1 min 29 s');
    expect(D.dayDur(500)).toBe('8 min 20 s');
    expect(D.dayDur(3599.4)).toBe('59 min 59 s');
    expect(D.dayDur(3599.6)).toBe('1 h');
    expect(D.dayDur(39540)).toBe('10 h 59 min');
    expect(D.dayDur(39591)).toBe('11 h');
    for (let s = 0; s < 2 * 86400; s += 0.7) {
        const t = D.dayDur(s);
        if (/\b60 (min|s)\b/.test(t)) throw new Error(`${s}: ${t}`);
    }
});

test('the day trend: hour labels every 3 hours at a phone\'s width, and nothing to the right of now', () => {
    const d = makeDay('med', 'winter');
    const log = D.createPidDayLog({ mode: d.mode, band: 1, dt: d.dt, K_OCC: d.K_OCC, K_UNOCC: d.K_UNOCC });
    d.runUp(d.K_OCC - D.DAY_LAND, (s) => log.add(s, shownOf(s, null), true));
    for (let i = 0; i < 20000; i++) { const s = d.step(); log.add(s, shownOf(s, null), false); }
    const nowSec = d.kdOf(d.k - 1) * d.dt;
    for (const W of [330, 1100]) {
        const calls = [];
        const ctx = new Proxy({}, {
            get: (o, p) => (p in o ? o[p] : p === 'measureText' ? (t) => ({ width: 6 * String(t).length })
                : (...a) => calls.push([p, a])),
            set: (o, p, v) => { o[p] = v; calls.push(['=' + String(p), [v]]); return true; },
        });
        const canvas = { clientWidth: W, clientHeight: 200, width: 0, height: 0, getContext: () => ctx };
        D.drawPidDay(canvas, log.bins, { procKey: 'med', season: 'winter', swing: 20, now: nowSec, mode: 'ahu', tokens: {} });
        // the hour labels are the texts along the bottom: the largest y
        const texts = calls.filter(([p]) => p === 'fillText').map(([, a]) => a);
        const yHours = Math.max(...texts.map((a) => a[2]));
        const hours = texts.filter((a) => a[2] === yHours).map((a) => a[0]);
        expect(hours, `${W} px`).toEqual(['00', '03', '06', '09', '12', '15', '18', '21', '24']);
        const xNow = 50 + nowSec / 86400 * (W - 60);
        const rects = calls.filter(([p]) => p === 'rect').map(([, a]) => a);
        // the first rect is the clip; the rest are the reading and output bars
        expect(rects.length).toBeGreaterThan(10);
        for (const r of rects.slice(1)) expect(r[0], `${W} px: a bar right of now`).toBeLessThanOrEqual(xNow + 1);
    }
});
