// Engine-direct tests for /scripts/pid-engine.js (audit-2026-06 #42,
// pid half). Same vm pattern as psychro-engine.spec.js — the engine is
// pure (no DOM, no Units), so it loads straight into a vm context.
// Prior coverage was "readouts not '—'" through the page; the u/uEff
// dead-time queue the process-visual equipment scenes depend on was
// pinned nowhere.

const fs     = require('node:fs');
const path   = require('node:path');
const vm     = require('node:vm');
const crypto = require('node:crypto');
const { test, expect } = require('@playwright/test');

function loadEngine() {
    const src = fs.readFileSync(
        path.join(__dirname, '..', 'html', 'scripts', 'pid-engine.js'),
        'utf8',
    );
    // Classic script with top-level declarations — bundle the exports
    // as the script's completion value (psychro-engine.spec.js
    // pattern).
    return vm.runInNewContext(
        src + '\n; ({ PID_PROC, PID_DMAX, simulatePid, fmtDur, PID_NOISE, PID_NOISE_STOPS,'
            + ' pidNoiseSpec, pidRandom, createPidLoop, createPidSince,'
            + ' pidNeverSettles, pidNeverByCycle, pidNeverByProof,'
            + ' PID_RESET, pidStartRule, PID_PRESET_MULT, PID_GAIN_STEP, pidPresets, pidStepRead, pidSettleText })', {});
}

const {
    PID_PROC, PID_DMAX, simulatePid, fmtDur, PID_NOISE, PID_NOISE_STOPS,
    pidNoiseSpec, pidRandom, createPidLoop, createPidSince,
    pidNeverSettles, pidNeverByCycle, pidNeverByProof,
    PID_RESET, pidStartRule, PID_PRESET_MULT, PID_GAIN_STEP, pidPresets, pidStepRead, pidSettleText,
} = loadEngine();

// The Step-from-rest read-out (pidStepRead) for one tuning, and the time it
// shows (null for every form but a time).
const stepRead = (key, kc, rep, rate) => pidStepRead(simulatePid(PID_PROC[key], kc, rep, rate), PID_PROC[key], kc, rep, rate);
const shownTime = (sim, proc, kc, rep, rate) => {
    const r = pidStepRead(sim, proc, kc, rep, rate);
    return r.settle === 'time' ? r.sec : null;
};

// The pages' own figure formatter, pid-chart.js's formatPidDelta and
// pidUnit, over the real units.js in either unit system. units.js wires DOM
// listeners, so its context stubs just enough for it to run
// (units-engine.spec.js's pattern); the stored choice picks the system.
function loadFormatter(state) {
    const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'html', 'scripts', file), 'utf8');
    const ctx = {
        localStorage: { getItem: () => (state === 'metric' ? 'metric' : null), setItem: () => {} },
        document: {
            documentElement: { dataset: {} },
            addEventListener: () => {},
            dispatchEvent: () => {},
            querySelectorAll: () => [],
            body: null,
        },
        CustomEvent: function CustomEvent() {},
    };
    ctx.window = ctx;
    vm.runInNewContext(read('units.js'), ctx);
    return vm.runInNewContext(read('pid-chart.js') + '\n; ({ formatPidDelta, pidUnit })', { window: { Units: ctx.window.Units } });
}
const FMT = { us: loadFormatter('us'), metric: loadFormatter('metric') };

test('P-only leaves the analytic steady-state offset (med, Kc=2)', () => {
    // Closed-form: pv_ss = (bias + 2·Kc·SP/ ... ) — for med (bias 55,
    // SP 70, range 50, kproc 0.24), Kc=2 ⇒ ssErr = 15/1.96 ≈ 7.6531.
    const r = simulatePid(PID_PROC.med, 2, 0, 0);
    expect(r.ssErr).toBeCloseTo(15 / 1.96, 2);
    expect(r.overshoot).toBe(0);
});

// Pins the pid-basics "P only" (Sim 1) caption to the engine (#154,
// content-audit #45). The Education mini-sim exposes only the fast / med
// / slow chips — all low dead-time (dead÷τ ≈ 0.13). At high gain pure P
// does swing about its own resting value on them, but the measurement
// never passes setpoint at any slider position, which is what the caption
// says; it must promise a tightening offset, not overshoot. On a step from
// rest at any gain the sliders reach, passing setpoint under P alone needs
// the dead-time-dominant loop (vhigh, dead÷τ = 0.5), which lives only on
// the full tuner. Same root cause as content-audit #34, one surface
// further.
test('pure P never passes setpoint on the Sim 1 loops but overshoots on the dead-time loop (#154)', () => {
    for (const key of ['fast', 'med', 'slow']) {
        for (let i = 0; i <= 200; i++) {             // every Sim 1 slider position, gain 0 to 20
            const Kc = Number((i * 0.1).toFixed(1));
            const r = simulatePid(PID_PROC[key], Kc, 0, 0);
            expect(r.overshoot, `${key} Kc=${Kc} must not pass setpoint under pure P`).toBe(0);
        }
    }
    // The dead-time-dominant loop the caption points at (the full tuner's)
    // does overshoot/ring once gain climbs — that's why it's the one to use.
    expect(simulatePid(PID_PROC.vhigh, 20, 0, 0).overshoot).toBeGreaterThan(5);
});

test('adding integral removes the offset (med, Kc=2, 1 repeat/min)', () => {
    const r = simulatePid(PID_PROC.med, 2, 1, 0);
    expect(Math.abs(r.ssErr)).toBeLessThan(0.1);
});

test('output clamp invariant: u and uEff stay in [0,100] under aggressive tuning', () => {
    for (const key of Object.keys(PID_PROC)) {
        const r = simulatePid(PID_PROC[key], 20, 6, PID_DMAX[key]);
        for (const arr of [r.u, r.uEff]) {
            for (const v of arr) {
                expect(v).toBeGreaterThanOrEqual(0);
                expect(v).toBeLessThanOrEqual(100);
            }
        }
    }
});

test('dead-time queue: uEff is u delayed by exactly deadSteps samples', () => {
    // The equipment scenes lean on this contract — the actuator moves
    // on u immediately while the plant sees uEff `dead` seconds later.
    const proc = PID_PROC.med;
    const r = simulatePid(proc, 2, 1, 0);
    const dt = proc.win / 600;
    const deadSteps = Math.round(proc.dead / dt);
    expect(deadSteps).toBe(8);
    // Before any command can propagate, the plant sees zeros.
    for (let k = 0; k < deadSteps; k++) expect(r.uEff[k]).toBe(0);
    // And from there on, uEff is u shifted by deadSteps, sample-exact.
    for (let k = 0; k + deadSteps < r.u.length; k++) {
        expect(r.uEff[k + deadSteps]).toBe(r.u[k]);
    }
});

test('ringing twin: same tuning is tame on med and rings unstable on vhigh', () => {
    // The dead-time-dominant preset exists so "too much P" is reachable
    // (ux-audit #6). Same aggressive tuning on both: med settles with
    // minor overshoot; vhigh overshoots hard, crosses setpoint over and
    // over, and never settles in the window. (Asserting crossings +
    // settled:null instead of a bare >20% overshoot bar — the audit
    // verifier flagged that margin as too thin at 21.3 vs 20.)
    const tame = simulatePid(PID_PROC.med, 20, 2, 0);
    const ringing = simulatePid(PID_PROC.vhigh, 20, 2, 0);

    expect(tame.overshoot).toBeLessThan(5);
    expect(tame.settled).not.toBeNull();

    expect(ringing.overshoot).toBeGreaterThan(15);
    expect(ringing.settled).toBeNull();
    let crossings = 0;
    for (let i = 1; i < ringing.pv.length; i++) {
        if ((ringing.pv[i] - ringing.sp) * (ringing.pv[i - 1] - ringing.sp) < 0) crossings++;
    }
    expect(crossings).toBeGreaterThanOrEqual(6);
});

test('fmtDur switches to min:sec past 100 s', () => {
    expect(fmtDur(45)).toBe('45 s');
    expect(fmtDur(263)).toBe('4:23 min');
    expect(fmtDur(240)).toBe('4 min');
});

// ── The tuner's continuous loop (createPidLoop and friends) ───────────
// The live tuner runs createPidLoop one sample at a time. These pin it to
// simulatePid, pin the noise table to the owner's own limits for what a
// healthy loop shows, and pin every "do X and watch Y" sentence the tuner
// and the duct-static lesson print about it. Seeds: 1000 + 7919·i for
// i = 0..11, each through its own pidRandom. "The prefill" is what the
// page does when an equipment is picked: settleAt(sp), then 601 steps.

const SEEDS = Array.from({ length: 12 }, (_, i) => 1000 + 7919 * i);
const WIDTH = 600;                         // samples per chart width

function makeLoop(key, { kc = 2, rep = 0.5, rate = 0, stop = 0, seed = 1, prefill = true } = {}) {
    const proc = PID_PROC[key];
    const L = createPidLoop(proc, { random: pidRandom(seed) });
    L.Kc = kc;
    L.rep = rep;
    L.rate = rate;
    L.setNoise(pidNoiseSpec(key, stop));
    L.settleAt(proc.sp);
    if (prefill) for (let i = 0; i < 601; i++) L.step();
    return L;
}

// Run n steps, pushing the true process into a since-readout the way the
// page does (the value BEFORE each step, with the setpoint in force).
function runSince(L, proc, n, onStep) {
    const s = createPidSince(proc, L.dt);
    for (let i = 0; i < n; i++) {
        const pv = L.pv;
        L.step();
        s.push(pv, L.sp);
        if (onStep) onStep(pv, s, i);
    }
    return s;
}

test('createPidLoop from rest matches simulatePid on 576 cases', () => {
    let worst = 0;
    let cases = 0;
    for (const key of Object.keys(PID_PROC)) {
        for (const Kc of [0, 0.5, 2, 6, 14, 20]) {
            for (const rep of [0, 0.1, 0.5, 2, 4, 6]) {
                for (const rf of [0, 0.1, 0.5, 1]) {
                    const proc = PID_PROC[key];
                    const rate = rf * PID_DMAX[key];
                    const r = simulatePid(proc, Kc, rep, rate);
                    const L = createPidLoop(proc);
                    L.Kc = Kc; L.rep = rep; L.rate = rate;
                    for (let k = 0; k <= 600; k++) {
                        const pv = L.pv;
                        L.step();
                        worst = Math.max(worst, Math.abs(pv - r.pv[k]),
                            Math.abs(L.u - r.u[k]), Math.abs(L.uEff - r.uEff[k]));
                    }
                    cases++;
                }
            }
        }
    }
    expect(cases).toBe(576);
    expect(worst).toBeLessThanOrEqual(1e-6);      // measured 1.87e-9
});

test('fmtDur rounds before it splits', () => {
    const cases = [
        [45, '45 s'], [99.4, '99 s'], [99.5, '1:40 min'], [119.6, '2 min'],
        [179.5, '3 min'], [240, '4 min'], [263, '4:23 min'], [3599.6, '60 min'],
        [3725, '62:05 min'],
    ];
    for (const [sec, want] of cases) expect(fmtDur(sec), `fmtDur(${sec})`).toBe(want);
    for (const sec of [119.6, 179.5, 3599.6]) expect(fmtDur(sec)).not.toContain(':60');
});

test('fmtDur agrees with the old formatter on every value simulatePid can produce', () => {
    // The formatter as it shipped before the fix, inlined. PID Basics only
    // ever feeds fmtDur a sample time, τ, a dead time or a window, so the
    // fix must change none of those strings.
    const oldFmtDur = (sec) => {
        if (sec < 100) return Math.round(sec) + ' s';
        const m = Math.floor(sec / 60), s = Math.round(sec - m * 60);
        return s ? `${m}:${String(s).padStart(2, '0')} min` : `${m} min`;
    };
    let values = 0;
    const diffs = [];
    for (const proc of Object.values(PID_PROC)) {
        const dt = proc.win / 600;
        const vals = [proc.tau, proc.dead, proc.win];
        for (let k = 0; k <= 600; k++) vals.push(k * dt);
        for (const v of vals) {
            values++;
            if (fmtDur(v) !== oldFmtDur(v)) diffs.push(v);
        }
    }
    expect(values).toBe(2416);
    expect(diffs).toEqual([]);
});

test('load reaches the process through the dead time, and the output settles 10 % away', () => {
    for (const key of Object.keys(PID_PROC)) {
        const proc = PID_PROC[key];
        for (const dir of [1, -1]) {
            const L = makeLoop(key, { prefill: false });
            const deadSteps = Math.round(proc.dead / L.dt);
            const pv0 = L.pv, u0 = L.u;
            L.loadPct = 10 * dir;
            for (let k = 1; k <= deadSteps; k++) {
                L.step();
                expect(Math.abs(L.pv - pv0), `${key}: PV must not move on step ${k}`).toBeLessThan(1e-9);
            }
            L.step();                                  // step deadSteps + 1
            // More load drives the process DOWN (it needs more output).
            expect((pv0 - L.pv) * dir, `${key}: PV moves on step ${deadSteps + 1}, the right way`)
                .toBeGreaterThan(1e-6);
            for (let i = 0; i < 10 * WIDTH; i++) L.step();
            // measured: med, slow, vhigh 10.000; fast 9.817
            expect(Math.abs((L.u - u0) * dir - 10), `${key}: output settles 10 % away`).toBeLessThan(0.5);
        }
    }
    // The design's step counts: 9 on the fan, the 2-way valve and the
    // radiator; 21 on the reheat coil.
    expect(['fast', 'med', 'slow', 'vhigh'].map((k) => Math.round(PID_PROC[k].dead / (PID_PROC[k].win / 600)) + 1))
        .toEqual([9, 9, 9, 21]);
});

test('P-only droop after a load step matches the closed form', () => {
    const proc = PID_PROC.med;
    const L = makeLoop('med', { kc: 2, rep: 0, prefill: false });
    L.loadPct = 10;
    for (let i = 0; i < 20 * WIDTH; i++) L.step();
    const closed = proc.kproc * 10 / (1 + proc.kproc * 2 * 100 / proc.range);
    expect(closed).toBeCloseTo(1.22449, 5);
    expect(L.sp - L.pv).toBeCloseTo(closed, 5);
});

test('noise: Perfect is exact, and readings land on the input step above it', () => {
    for (const key of Object.keys(PID_PROC)) {
        const q = PID_NOISE[key].q;
        for (let stop = 0; stop < PID_NOISE_STOPS.length; stop++) {
            const L = makeLoop(key, { stop, seed: 7, prefill: false });
            L.loadPct = 10;                            // keep the process moving
            for (let i = 0; i < 2 * WIDTH; i++) {
                const pv = L.pv;
                L.step();
                if (stop === 0) {
                    expect(L.meas, `${key} Perfect`).toBe(pv);
                } else {
                    const k = L.meas / q;
                    expect(Math.abs(k - Math.round(k)), `${key} stop ${stop}: on the input step`).toBeLessThan(1e-9);
                }
            }
        }
    }
});

test('noise: the spec clamps inside his limits at every stop', () => {
    const bound = (key, stop) => {
        const s = pidNoiseSpec(key, stop);
        return s ? s.clamp + s.q / 2 : 0;
    };
    for (let stop = 0; stop <= 4; stop++) {
        expect(bound('fast', stop), `fast stop ${stop}`).toBeLessThan(0.5);    // in. w.c.
        expect(bound('med', stop), `med stop ${stop}`).toBeLessThan(1.0);      // °F
        expect(bound('vhigh', stop), `vhigh stop ${stop}`).toBeLessThan(3.0);  // °F
        expect(bound('slow', stop), `slow stop ${stop}`).toBeLessThanOrEqual(0.5 + 1e-12);
    }
    expect(bound('fast', 2), 'fast Typical').toBeLessThan(0.1);
    expect(pidNoiseSpec('med', 0)).toBeNull();
    expect(() => pidNoiseSpec('nope', 2)).toThrow();
    for (const bad of [-1, 5, 1.5]) expect(() => pidNoiseSpec('med', bad), `stop ${bad}`).toThrow();
});

test('noise: the loop applies the clamp, so the reading never leaves the process by more than clamp + q/2', () => {
    // The test above checks the numbers pidNoiseSpec returns; this one
    // checks that step() applies them. A random source stuck at either
    // end drives the lagged noise as hard as it can go in one direction,
    // so without the clamp line the reading walks far past the bound
    // (measured 0.82 in. w.c. on the fan, 23.2 °F on the reheat coil).
    // Measured with the clamp: fan Rough 0.2500 against 0.2525, 2-way
    // valve 0.9000 against 0.9500, radiator 0.5000 against 0.5000, reheat
    // 2.5000 against 2.5500.
    for (const key of Object.keys(PID_PROC)) {
        const proc = PID_PROC[key];
        for (let stop = 1; stop <= 4; stop++) {
            const spec = pidNoiseSpec(key, stop);
            for (const r of [0.999999, 0]) {
                const L = createPidLoop(proc, { random: () => r });
                L.settleAt(proc.sp);
                L.setNoise(spec);
                L.Kc = 0; L.rep = 0; L.rate = 0;
                let worst = 0;
                for (let i = 0; i < 3000; i++) {
                    const pv = L.pv;
                    L.step();
                    worst = Math.max(worst, Math.abs(L.meas - pv));
                }
                expect(worst, `${key} stop ${stop}, r = ${r}`).toBeLessThanOrEqual(spec.clamp + spec.q / 2 + 1e-9);
            }
        }
    }
});

test('noise: output held, the stops behave as his limits and the noise note say', () => {
    // Kc 0, reset 0 holds the output — his "override fan speed and watch
    // static". 12 seeds × 50 chart widths.
    const heldPeak = (key, stop, seed) => {
        const proc = PID_PROC[key];
        const L = makeLoop(key, { kc: 0, rep: 0, stop, seed, prefill: false });
        let m = 0;
        for (let i = 0; i < 50 * WIDTH; i++) {
            L.step();
            m = Math.max(m, Math.abs(L.meas - proc.sp));
        }
        return m;
    };
    for (const seed of SEEDS) {
        expect(heldPeak('fast', 2, seed), `fast Typical, seed ${seed}`).toBeLessThanOrEqual(0.1);     // measured ≤ 0.075
        expect(heldPeak('fast', 3, seed), `fast Noisy, seed ${seed}`).toBeGreaterThan(0.1 + 1e-9);    // measured ≥ 0.120
        expect(heldPeak('fast', 4, seed), `fast Rough, seed ${seed}`).toBeGreaterThan(0.1 + 1e-9);    // measured ≥ 0.185
        expect(heldPeak('vhigh', 4, seed), `vhigh Rough, seed ${seed}`).toBeGreaterThan(1.0 + 1e-9);  // measured ≥ 1.70
    }
});

test('noise: at Typical a well-tuned discharge-air loop reads within ±0.1 °F most of the time', () => {
    // His words: "I get mine within 0.1 most of the time if I have a good
    // sensor and time with the PID". "Most" is read as more than half.
    // Well-tuned is the scene's own Decent PI.
    for (const key of ['med', 'vhigh']) {
        for (const seed of SEEDS) {
            const L = makeLoop(key, { ...pidPresets(key).decent, stop: 2, seed });
            let inside = 0;
            for (let i = 0; i < 20 * WIDTH; i++) {
                L.step();
                if (Math.abs(L.meas - L.sp) <= 0.1 + 1e-9) inside++;
            }
            // measured 97.3–98.7 % (med), 87.3–92.7 % (vhigh)
            expect(inside / (20 * WIDTH), `${key}, seed ${seed}`).toBeGreaterThan(0.5);
        }
    }
});

// Steps until the output first sits at 0 % or 100 %, within n steps; null
// if it does not.
function stepsToLimit(L, n) {
    for (let i = 1; i <= n; i++) {
        L.step();
        if (L.u <= 0 || L.u >= 100) return i;
    }
    return null;
}

test('Too Hot starts on its own at Typical and can wait at Perfect, on every scene', () => {
    // Pins the Loop Speed paragraph's "with the sensor noise at Typical it
    // starts to hunt on its own, and at Perfect it can sit still on
    // setpoint until something disturbs it, then hunts; a leftover error
    // too small to see is enough to start it".
    for (const key of Object.keys(PID_PROC)) {
        const proc = PID_PROC[key];
        const { hot, decent } = pidPresets(key);
        // (a) Typical, from settleAt with no prefill: at a limit within one
        // width (measured 0.07–0.61 width over the scenes).
        for (const seed of SEEDS) {
            expect(stepsToLimit(makeLoop(key, { ...hot, stop: 2, seed, prefill: false }), WIDTH),
                `${key} Too Hot at Typical, seed ${seed}`).not.toBeNull();
        }
        // (b) Perfect, an exact start: still for two widths, then at a limit
        // within half a width of Add load (measured 0.08–0.11).
        let L = makeLoop(key, { ...hot, stop: 0, prefill: false });
        for (let i = 0; i < 2 * WIDTH; i++) {
            L.step();
            expect(Math.abs(L.pv - proc.sp), `${key}: an exact start sits still`).toBeLessThan(1e-9);
        }
        L.loadPct = 10;
        expect(stepsToLimit(L, WIDTH / 2), `${key}: Add load starts it`).not.toBeNull();
        // (c) Perfect, an exact start, a load of one billionth of a percent
        // of output: at a limit within two widths (measured 1.28–1.40).
        // This leg sets the disturbance itself.
        L = makeLoop(key, { ...hot, stop: 0 });
        L.loadPct = 1e-9;
        expect(stepsToLimit(L, 2 * WIDTH), `${key}: a disturbance too small to see starts it`).not.toBeNull();
        // (d) The reader's path: Perfect, Decent PI, Add load, six widths,
        // then Too Hot with nothing else touched. The rounding residue the
        // load change leaves behind (4.0e-15 to 9.9e-14) starts it: at a
        // limit within two widths (measured 1.55–1.72). If a change to
        // createPidLoop fails this leg while (c) passes, the residue has
        // changed: re-read the tuner's sentence before touching the test.
        L = makeLoop(key, { ...decent, stop: 0 });
        L.loadPct = 10;
        for (let i = 0; i < 6 * WIDTH; i++) L.step();
        L.Kc = hot.kc; L.rep = hot.rep; L.rate = hot.rate;
        expect(stepsToLimit(L, 2 * WIDTH), `${key}: a leftover residue starts it`).not.toBeNull();
    }
    // The reheat coil also hunts at Typical on gain alone (20, reset off):
    // measured 0.15–0.26 width.
    for (const seed of SEEDS) {
        expect(stepsToLimit(makeLoop('vhigh', { kc: 20, rep: 0, stop: 2, seed, prefill: false }), WIDTH),
            `vhigh Kc 20 reset 0, seed ${seed}`).not.toBeNull();
    }
});

test('noise: at Rough the loop chases the reading and moves the real process', () => {
    // On each scene's Decent PI. Measured: larger at Rough on 12 of 12
    // seeds on every scene, by 1.9 to 5.2 times.
    const swing = (key, stop, seed) => {
        const L = makeLoop(key, { ...pidPresets(key).decent, stop, seed });
        let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < 4 * WIDTH; i++) {
            L.step();
            lo = Math.min(lo, L.pv);
            hi = Math.max(hi, L.pv);
        }
        return hi - lo;
    };
    for (const key of Object.keys(PID_PROC)) {
        for (const seed of SEEDS) {
            expect(swing(key, 4, seed), `${key}, seed ${seed}`).toBeGreaterThan(swing(key, 2, seed));
        }
    }
});

test('braking is judged on the reading: with a little rate the noise trips the pause, far more on the fan', () => {
    // Pins the tuner's modelling note. Each scene's Decent PI, Add load,
    // six widths, rate at a fifth of each slider on its 0.01-min step
    // (0.03 / 0.10 / 0.40 / 0.10 min).
    const paused = (key, rate, stop, seed) => {
        const L = makeLoop(key, { ...pidPresets(key).decent, rate, stop, seed });
        L.gatePaused = 0;
        L.loadPct = 10;
        for (let i = 0; i < 6 * WIDTH; i++) L.step();
        return L.gatePaused;
    };
    const fifth = (key) => Number((0.2 * PID_DMAX[key]).toFixed(2));
    for (const seed of SEEDS) {
        // At Typical: measured fast 887–959; med 20–44; slow 2–9; vhigh 0.
        // The reheat coil's 0 holds at Clean and Typical only: at Noisy
        // and Rough the noise trips it there too.
        const c = {};
        for (const key of Object.keys(PID_PROC)) c[key] = paused(key, fifth(key), 2, seed);
        expect(c.fast, `seed ${seed}: the fan pauses`).toBeGreaterThan(0);
        expect(c.fast, `seed ${seed}: far more on the fan`).toBeGreaterThan(5 * Math.max(c.med, c.slow, c.vhigh));
        expect(c.vhigh, `seed ${seed}: the reheat coil not at all`).toBe(0);
        // With rate at zero it never trips.
        for (const key of Object.keys(PID_PROC)) expect(paused(key, 0, 2, seed), `${key} rate 0, seed ${seed}`).toBe(0);
    }
    // With a perfect sensor nothing pauses at a fifth of the slider: the
    // counts above are the noise. (Higher up the fan's slider the pause
    // trips without noise: 1,597 at 0.07 min, codebase-issues #370.)
    for (const key of Object.keys(PID_PROC)) expect(paused(key, fifth(key), 0, 1), `${key} Perfect`).toBe(0);
});

test('createPidSince: the since-the-last-change states', () => {
    const proc = PID_PROC.med;                          // band 0.30 °F, hold τ + θ = 51 s
    const dt = proc.win / 600;                          // 0.8 s
    const holdN = Math.ceil((proc.tau + proc.dead) / dt);
    const sp = proc.sp;

    let s = createPidSince(proc, dt);
    expect(s.read()).toEqual({ peak: 0, state: 'none', sec: null });

    // stays inside: 'inside' until τ + θ of pushes, then 'never-left'
    s = createPidSince(proc, dt);
    for (let i = 0; i < holdN - 1; i++) s.push(sp + 0.1, sp);
    expect(s.read().state).toBe('inside');
    s.push(sp + 0.1, sp);
    expect(s.read().state).toBe('never-left');
    expect(s.read().peak).toBeCloseTo(0.1, 9);

    // leaves and returns: 'outside', 'inside', then 'back' at (lastOut + 1)·dt
    s = createPidSince(proc, dt);
    for (let i = 0; i < 5; i++) s.push(sp - 1, sp);
    expect(s.read().state).toBe('outside');
    s.push(sp - 0.1, sp);
    expect(s.read().state).toBe('inside');
    for (let i = 0; i < holdN; i++) s.push(sp, sp);
    let r = s.read();
    expect(r.state).toBe('back');
    expect(r.sec).toBeCloseTo(5 * dt, 9);
    expect(r.peak).toBeCloseTo(1, 9);

    // leaves again after 'back': the verdict is withdrawn, then a later,
    // longer one
    s.push(sp + 2, sp);
    expect(s.read().state).toBe('outside');
    for (let i = 0; i < holdN; i++) s.push(sp, sp);
    r = s.read();
    expect(r.state).toBe('back');
    expect(r.sec).toBeCloseTo((5 + 1 + holdN + 1) * dt, 9);
    expect(r.peak).toBeCloseTo(2, 9);

    // peak uses the setpoint passed with each push
    s = createPidSince(proc, dt);
    s.push(70, 71.5);
    expect(s.read().peak).toBeCloseTo(1.5, 9);

    // On the real loop: med, the valve's Decent PI, Perfect, after the
    // prefill.
    let L = makeLoop('med', pidPresets('med').decent);
    L.loadPct = 10;
    r = runSince(L, proc, WIDTH).read();
    expect(r.state).toBe('back');
    expect(fmtDur(r.sec)).toBe('90 s');
    expect(r.peak.toFixed(2)).toBe('0.73');

    L = makeLoop('med', pidPresets('med').decent);
    L.sp = proc.sp + 0.1 * (proc.sp - proc.bias);       // one Raise setpoint
    r = runSince(L, proc, WIDTH).read();
    expect(r.state).toBe('back');
    expect(fmtDur(r.sec)).toBe('34 s');
    expect(r.peak.toFixed(2)).toBe('1.50');
});

// ── The per-equipment tunings and the settling rule ───────────────────
// Each equipment has its own four tunings (pidPresets) and its own reset
// range (PID_RESET), worked out by one rule from that scene's model; the
// tuner's Step-from-rest settling time goes through pidStepRead. The
// tuner reads all of these from the engine, so these tests pin what the
// reader is given. pid-basics.html reads only that read-out: its three
// mini-sims print through pidStepRead too.

// The sixteen tunings, as pidPresets gives them: gain / reset (rep/min) /
// rate (min). Decent PI is the bump-test rule fed the scene's own model;
// Sluggish is a quarter of that gain and reset, Aggressive twice both,
// Too Hot four times the gain and eight times the reset, each rounded once
// to the slider's steps after the multiplying.
const tunerSource = () => fs.readFileSync(
    path.join(__dirname, '..', 'html', 'simulators', 'pid-tuner.html'), 'utf8');

const TUNINGS = {
    fast:  { sluggish: { kc: 1,   rep: 2,    rate: 0 }, decent: { kc: 4.2, rep: 7.5,  rate: 0 }, aggr: { kc: 8.3, rep: 15,   rate: 0 }, hot: { kc: 16.7, rep: 60,    rate: 0 } },
    med:   { sluggish: { kc: 1,   rep: 0.35, rate: 0 }, decent: { kc: 3.9, rep: 1.35, rate: 0 }, aggr: { kc: 7.8, rep: 2.65, rate: 0 }, hot: { kc: 15.6, rep: 10.65, rate: 0 } },
    slow:  { sluggish: { kc: 0.9, rep: 0.06, rate: 0 }, decent: { kc: 3.6, rep: 0.25, rate: 0 }, aggr: { kc: 7.1, rep: 0.5,  rate: 0 }, hot: { kc: 14.3, rep: 2,     rate: 0 } },
    vhigh: { sluggish: { kc: 0.3, rep: 0.4,  rate: 0 }, decent: { kc: 1,   rep: 1.5,  rate: 0 }, aggr: { kc: 2.1, rep: 3,    rate: 0 }, hot: { kc: 4.2,  rep: 12,    rate: 0 } },
};
const RESET = { fast: { max: 75, step: 0.5 }, med: { max: 15, step: 0.05 }, slow: { max: 2.5, step: 0.01 }, vhigh: { max: 15, step: 0.1 } };

test('the sixteen tunings and the reset ranges are the stated rule\'s', () => {
    expect(JSON.parse(JSON.stringify(PID_RESET))).toEqual(RESET);
    expect(JSON.parse(JSON.stringify(PID_PRESET_MULT)))
        .toEqual({ sluggish: [0.25, 0.25], decent: [1, 1], aggr: [2, 2], hot: [4, 8] });
    const pairs = new Set();
    for (const key of Object.keys(PID_PROC)) {
        const t = pidPresets(key);
        expect(JSON.parse(JSON.stringify(t)), key).toEqual(TUNINGS[key]);
        for (const name of Object.keys(t)) {
            const { kc, rep } = t[name];
            const nRep = rep / PID_RESET[key].step, nKc = kc / PID_GAIN_STEP;
            expect(Math.abs(nRep - Math.round(nRep)), `${key} ${name}: reset on its slider's step`).toBeLessThan(1e-9);
            expect(Math.abs(nKc - Math.round(nKc)), `${key} ${name}: gain on its slider's step`).toBeLessThan(1e-9);
            expect(rep, `${key} ${name}`).toBeGreaterThan(0);
            expect(rep, `${key} ${name}`).toBeLessThanOrEqual(PID_RESET[key].max);
            expect(kc, `${key} ${name}: inside the gain slider`).toBeLessThanOrEqual(20);
            pairs.add(kc + ' / ' + rep);
        }
    }
    expect(pairs.size, 'sixteen different tunings, four per equipment').toBe(16);
    // The tuner reads them from here and keeps no table of its own.
    const page = tunerSource();
    expect(page).not.toContain('PID_PRESETS');
    expect(page).toContain('pidPresets(');
});

test('Decent PI is the bump-test rule\'s answer for the scene\'s own model', () => {
    // Rule's answers (Kc, rep/min): fan 4.1667 / 7.5, valve 3.9063 /
    // 1.3333, radiator 3.5714 / 0.25, reheat 1.0417 / 1.5.
    for (const key of Object.keys(PID_PROC)) {
        const p = PID_PROC[key];
        const r = pidStartRule(p.kproc * 100 / p.range, p.tau / 60, p.dead / 60);
        const d = pidPresets(key).decent;
        expect(Math.abs(r.kc - d.kc), `${key}: gain within half a step`).toBeLessThanOrEqual(PID_GAIN_STEP / 2 + 1e-9);
        expect(Math.abs(1 / r.ti - d.rep), `${key}: reset within half a step`).toBeLessThanOrEqual(PID_RESET[key].step / 2 + 1e-9);
        // The rule keeps the integral time at the time constant here.
        expect(Math.abs(r.ti * 60 - p.tau), `${key}: Ti = tau`).toBeLessThan(1e-9);
    }
    // The calculator's seeded example (τ 120 s, θ 15 s, K = 1, in minutes).
    const s = pidStartRule(1, 2, 0.25);
    expect(s.kc).toBeCloseTo(2, 12);
    expect(s.ti).toBeCloseTo(2, 12);
});

// The same step as simulatePid's, carried on to twenty windows by
// createPidLoop from rest (no noise, no load): does the process stay inside
// the ±2 % band from the sample simulatePid named to the end? The reference
// runs well past pidStepRead's own run-on of ten more windows, so it can
// see a departure the rule does not.
function keepsSettled(key, kc, rep, rate, settled) {
    const proc = PID_PROC[key];
    const L = createPidLoop(proc);
    L.Kc = kc; L.rep = rep; L.rate = rate;
    const band = 0.02 * Math.abs(proc.sp - proc.bias);
    const from = Math.round(settled / L.dt);
    for (let k = 0; k <= 20 * WIDTH; k++) {
        if (k >= from && Math.abs(L.pv - proc.sp) > band) return false;
        L.step();
    }
    return true;
}

test('the settling read-out shows a time only if the loop keeps it through the run-on, and a pinned tuning leaves later', () => {
    // The rule and the reference both run a loop over a grid in a vm
    // context, so it is given more than the default time.
    test.setTimeout(120_000);
    const held = (key, kc, rep, rate) => {
        const sim = simulatePid(PID_PROC[key], kc, rep, rate);
        return { sim, held: shownTime(sim, PID_PROC[key], kc, rep, rate) };
    };
    // (a) The sixteen presets. Measured: 8 shown and kept; 7 with
    // `settled` null; one, the fan's Too Hot, withheld and not kept.
    let shown = 0;
    for (const key of Object.keys(PID_PROC)) {
        for (const [name, t] of Object.entries(pidPresets(key))) {
            const { sim, held: h } = held(key, t.kc, t.rep, t.rate);
            const keeps = sim.settled !== null && keepsSettled(key, t.kc, t.rep, t.rate, sim.settled);
            expect(h !== null, `${key} ${name}: shown exactly when kept`).toBe(keeps);
            if (h !== null) { shown++; expect(h).toBe(sim.settled); }
        }
    }
    expect(shown).toBe(8);
    // (b) The fan's Too Hot is inside the band only for its last three
    // samples (79.73 s of an 80 s window) and outside again at sample 601.
    let c = held('fast', 16.7, 60, 0);
    expect(Math.abs(c.sim.settled - 79.73)).toBeLessThan(0.01);
    expect(c.held).toBeNull();
    // (c) The 2-way valve at 5 / 0.5 enters the band at 7:16 of its 8
    // minutes and stays: the time is kept.
    c = held('med', 5, 0.5, 0);
    expect(c.sim.settled).toBeCloseTo(436, 9);
    expect(c.held).toBeCloseTo(436, 9);
    // (d) The reheat coil at the first pass's Too Hot (14 / 4) reports 599 s
    // of 600 and is outside again at sample 601.
    c = held('vhigh', 14, 4, 0);
    expect(c.sim.settled).toBeCloseTo(599, 9);
    expect(c.held).toBeNull();
    // (e) Rate 0, gain 0 to 20 in steps of 1, reset 0 to each top in steps
    // of 5 / 1 / 0.25 / 1. Measured: 1,239 positions, 426 shown, none of
    // them not kept, no kept time withheld.
    const STEP = { fast: 5, med: 1, slow: 0.25, vhigh: 1 };
    let positions = 0, gridShown = 0;
    const bad = [];
    for (const key of Object.keys(PID_PROC)) {
        for (let kc = 0; kc <= 20; kc++) {
            for (let i = 0; i * STEP[key] <= PID_RESET[key].max + 1e-9; i++) {
                const rep = i * STEP[key];
                positions++;
                const { sim, held: h } = held(key, kc, rep, 0);
                const keeps = sim.settled !== null && keepsSettled(key, kc, rep, 0, sim.settled);
                if (h !== null) gridShown++;
                if ((h !== null) !== keeps) bad.push(`${key} ${kc} / ${rep}`);
            }
        }
    }
    expect(positions).toBe(1239);
    expect(gridShown).toBe(426);
    expect(bad).toEqual([]);
    // (f) The tuner calls this function and no longer carries the rule inline.
    const page = tunerSource();
    expect(page).toContain('pidStepRead(');
    // The inline rule ran a second loop from the process alone, a
    // createPidLoop call with one argument; the live loop always passes its
    // options too. Matched on that call whatever the argument is called
    // (codebase-issues #291).
    expect(page).not.toMatch(/createPidLoop\(\s*[^,()]+\)/);
    expect(page).not.toMatch(/\bstayed\b/);
    // (g) With rate above zero a swing still inside the band when the window
    // closes can grow past its edge afterwards.
    // Each of these enters the band inside the window, which simulatePid
    // reports, and leaves it again during the run-on: no time is shown, and
    // the reference agrees the loop does not keep it.
    for (const [key, kc, rep, rate, raw] of [
        ['vhigh', 3, 7, 0.25, '2:56 min'],
        ['vhigh', 3.2, 5.9, 0.16, '2:03 min'],
        ['vhigh', 4.4, 14.2, 0.34, '9:37 min'],
        ['med', 6.6, 10.6, 0.02, '62 s'],
        ['fast', 8.8, 11.5, 0.03, '45 s'],
    ]) {
        const at = `${key} ${kc} / ${rep} / ${rate}`;
        c = held(key, kc, rep, rate);
        expect(fmtDur(c.sim.settled), `${at}: simulatePid's own figure`).toBe(raw);
        expect(c.held, `${at}: no time shown`).toBeNull();
        expect(keepsSettled(key, kc, rep, rate, c.sim.settled), `${at}: not kept`).toBe(false);
    }
    // (h) The bound, tested rather than asserted: the run-on sees only what
    // it runs. The reheat coil at 2.8 / 11.3 / 0.49 stays inside the band
    // through the run-on, so its time is shown, and it leaves the band
    // before the reference run ends.
    c = held('vhigh', 2.8, 11.3, 0.49);
    expect(c.held).not.toBeNull();
    expect(fmtDur(c.held)).toBe('9:27 min');
    expect(keepsSettled('vhigh', 2.8, 11.3, 0.49, c.sim.settled), 'leaves the band after the run-on').toBe(false);
});

test('simulatePid, PID_PROC and PID_DMAX are what main has', () => {
    // Taken on main before the per-equipment tunings were added. The two
    // long decimals are what the engine's `1.6 * 1.5 / 100`-style
    // expressions evaluate to.
    expect(JSON.stringify({ PID_PROC, PID_DMAX })).toBe(
        '{"PID_PROC":{"fast":{"tau":8,"dead":1,"win":80,"sp":1.5,"bias":0,"range":5,"kproc":0.024000000000000004,"dec":2},'
        + '"med":{"tau":45,"dead":6,"win":480,"sp":70,"bias":55,"range":50,"kproc":0.24,"dec":1},'
        + '"slow":{"tau":240,"dead":30,"win":2400,"sp":72,"bias":65,"range":20,"kproc":0.11200000000000002,"dec":1},'
        + '"vhigh":{"tau":40,"dead":20,"win":600,"sp":70,"bias":55,"range":50,"kproc":0.24,"dec":1}},'
        + '"PID_DMAX":{"fast":0.15,"med":0.5,"slow":2,"vhigh":0.5}}');
    // simulatePid uses arithmetic and Math.max / min / round / abs only,
    // so the digest does not vary by machine.
    const h = crypto.createHash('sha256');
    for (const key of Object.keys(PID_PROC)) {
        for (const kc of [0, 0.5, 2, 6, 14, 20]) {
            for (const rep of [0, 0.1, 0.5, 2, 4, 6]) {
                for (const rate of [0, 0.02, PID_DMAX[key]]) {
                    h.update(JSON.stringify(simulatePid(PID_PROC[key], kc, rep, rate)));
                }
            }
        }
    }
    expect(h.digest('hex')).toBe('adcd3ddf51d80e0f614dec4f30ca3734389e920f6dcef5a7118c84a53bb28a1b');
    expect(Object.keys(simulatePid(PID_PROC.med, 2, 0.5, 0)))
        .toEqual(['t', 'pv', 'sp', 'bias', 'win', 'dec', 'u', 'uEff', 'step', 'overshoot', 'ssErr', 'settled']);
    // PID Basics loads the same engine and reads none of the tuner's names
    // but the Step-from-rest read-out, which its mini-sims share.
    const basics = fs.readFileSync(path.join(__dirname, '..', 'html', 'education', 'pid-basics.html'), 'utf8');
    expect(basics).not.toMatch(/\b(PID_RESET|pidStartRule|PID_PRESET_MULT|PID_GAIN_STEP|pidPresets)\b/);
    expect(basics).toContain('pidStepRead(');
});

// PID Basics' Sim 3 (gain 2, reset 4, the Rate slider live) prints its
// settling time through pidStepRead. Every Rate position each chip's
// slider can reach: the time is shown exactly where the reference keeps
// it, and the only positions the rule withholds that simulatePid alone
// would have shown are these on the Slow chip.
test('PID Basics Sim 3 withholds the slow loop\'s late settling times the loop does not keep', () => {
    // The rule runs its cycle search on the slow chip's unsettled
    // positions in a vm context, so it is given more than the default time.
    test.setTimeout(120_000);
    const WITHHELD = {
        fast: [],
        med: [],
        slow: [
            '0.28', '0.29', '0.30', '0.31', '0.32',
            '0.64', '0.65', '0.66', '0.67', '0.68', '0.69', '0.70', '0.71', '0.72', '0.73',
            '1.00', '1.01', '1.02', '1.03', '1.04', '1.05', '1.06', '1.07', '1.08', '1.09', '1.10',
            '1.11', '1.12', '1.13', '1.14', '1.15', '1.16', '1.17', '1.18', '1.19', '1.20', '1.21', '1.22',
            '1.24', '1.25',
        ],
    };
    for (const key of ['fast', 'med', 'slow']) {
        const proc = PID_PROC[key];
        const withheld = [];
        let early = Infinity, late = -Infinity;
        for (let i = 0; i <= Math.round(PID_DMAX[key] / 0.01); i++) {
            const rate = Number((i * 0.01).toFixed(2));
            const sim = simulatePid(proc, 2, 4, rate);
            const h = shownTime(sim, proc, 2, 4, rate);
            const at = `${key} rate ${rate.toFixed(2)}`;
            if (sim.settled === null) {
                expect(h, `${at}: no time`).toBeNull();
                continue;
            }
            const keeps = keepsSettled(key, 2, 4, rate, sim.settled);
            expect(h !== null, `${at}: shown exactly when kept`).toBe(keeps);
            if (h === null) {
                withheld.push(rate.toFixed(2));
                early = Math.min(early, sim.settled);
                late = Math.max(late, sim.settled);
            }
        }
        expect(withheld, key).toEqual(WITHHELD[key]);
        if (key === 'slow') {
            expect(fmtDur(early)).toBe('38:40 min');
            expect(fmtDur(late)).toBe('40 min');
        }
    }
});

// ── The Step-from-rest read-out's other forms (the page's rule) ───────
// pidStepRead's forms beyond a time, its at-rest flag and its error, each
// beside a reference: the same step run on from rest by createPidLoop for
// far more windows than the read's own run, so it can see what the read
// cannot.

// A reference run of `wins` windows from rest, sample 0 to wins·WIDTH: the
// last sample outside the ±2 % band (-1 if none), the error at its end,
// and over samples a to b the process's movement (max − min) and its
// furthest distance from setpoint, both in bands. Sample WIDTH ends
// simulatePid's window, 11·WIDTH the read's run.
function reference(key, kc, rep, rate, wins) {
    const proc = PID_PROC[key];
    const L = createPidLoop(proc);
    L.Kc = kc; L.rep = rep; L.rate = rate;
    const band = 0.02 * Math.abs(proc.sp - proc.bias);
    const pv = new Float64Array(wins * WIDTH + 1);
    let lastOut = -1;
    for (let i = 0; i <= wins * WIDTH; i++) {
        pv[i] = L.pv;
        if (Math.abs(L.pv - proc.sp) > band) lastOut = i;
        if (i === wins * WIDTH) break;
        L.step();
    }
    const span = (a, b) => pv.subarray(a, b + 1);
    return {
        lastOut,
        err: proc.sp - pv[wins * WIDTH],
        moved: (a, b) => (Math.max(...span(a, b)) - Math.min(...span(a, b))) / band,
        far: (a, b) => Math.max(...span(a, b).map((v) => Math.abs(v - proc.sp))) / band,
    };
}
// The reference's last window, samples (wins − 1)·WIDTH + 1 to wins·WIDTH.
const lastWindow = (wins) => [(wins - 1) * WIDTH + 1, wins * WIDTH];

// The tuner's Steady-State Error tile as the page's rule words it: the
// error at the end of the run once the step is at rest, "≈ 0" beside a
// kept time, N/A otherwise. pid-tuner.html's stepErrText is the page's own
// copy; pid-tuner-live.spec.js pins it on the page.
const errWords = (read, sim, key, units) => (read.atRest
    ? FMT[units].formatPidDelta(read.err, sim, key)
    : read.settle === 'time' ? '≈ 0 ' + FMT[units].pidUnit(key) : 'N/A');
// One tuning's two Step-from-rest tiles, in either unit system.
function tiles(key, kc, rep, rate, units = 'us') {
    const sim = simulatePid(PID_PROC[key], kc, rep, rate);
    const read = pidStepRead(sim, PID_PROC[key], kc, rep, rate);
    return { sim, read, settle: pidSettleText(read, sim.win), err: errWords(read, sim, key, units) };
}
const WINDOW_WORDS = { fast: '80 s', med: '8 min', slow: '40 min', vhigh: '10 min' };

test('pidSettleText: a time, "> " or ">> " before the window, or never; spelled out for a screen reader', () => {
    for (const key of Object.keys(PID_PROC)) {
        const win = PID_PROC[key].win, len = WINDOW_WORDS[key];
        expect(pidSettleText({ settle: 'later', sec: null }, win), key).toBe('> ' + len);
        expect(pidSettleText({ settle: 'much', sec: null }, win), key).toBe('>> ' + len);
        expect(pidSettleText({ settle: 'later', sec: null }, win, true), key).toBe('more than ' + len);
        expect(pidSettleText({ settle: 'much', sec: null }, win, true), key).toBe('much more than ' + len);
        expect(pidSettleText({ settle: 'never', sec: null }, win), key).toBe('never');
        expect(pidSettleText({ settle: 'never', sec: null }, win, true), key).toBe('never');
    }
    expect(pidSettleText({ settle: 'time', sec: 137 }, 480)).toBe('2:17 min');
    expect(pidSettleText({ settle: 'time', sec: 137 }, 480, true)).toBe('2:17 min');
    expect(pidSettleText({ settle: 'time', sec: 25 }, 80)).toBe('25 s');
});

test("the cycle search steps the engine's own arithmetic", () => {
    test.setTimeout(60_000);
    const random = pidRandom(1729);
    for (const [key, proc] of Object.entries(PID_PROC)) {
        const { max, step } = PID_RESET[key];
        const tunings = Object.values(pidPresets(key));
        for (const kc of [0, 20]) {
            for (const rep of [0, max]) {
                for (const rate of [0, PID_DMAX[key]]) tunings.push({ kc, rep, rate });
            }
        }
        for (let i = 0; i < 8; i++) {
            tunings.push({
                kc: Math.floor(random() * 201) / 10,
                rep: Number((Math.floor(random() * (Math.round(max / step) + 1)) * step).toFixed(2)),
                rate: (1 + Math.floor(random() * Math.round(PID_DMAX[key] * 100))) / 100,
            });
        }
        for (const { kc, rep, rate } of tunings) {
            const L = createPidLoop(proc);
            L.Kc = kc; L.rep = rep; L.rate = rate;
            let samples = 0, mismatches = 0;
            pidNeverByCycle(proc, kc, rep, rate, (n, pv, u) => {
                L.step();
                samples++;
                if (!(Object.is(L.pv, pv) && Object.is(L.u, u))) mismatches++;
            });
            const at = `${key} ${kc} / ${rep} / ${rate}`;
            expect(samples, at).toBeGreaterThan(0);
            expect(mismatches, at).toBe(0);
        }
    }
});

test('what settles late is not marked', () => {
    for (const [key, kc, rep, rate] of [
        ['fast', 2.1, 0.5, 0.13],
        ['med', 16.1, 12.4, 0.09],
        ['med', 16.3, 14.15, 0.09],
        ['med', 16.3, 14.25, 0.09],
        ['med', 6.9, 5.4, 0.22],
        ['med', 16.4, 14.9, 0.09],
        ['slow', 12.8, 2.33, 0.53],
        ['slow', 11.9, 2.04, 0.57],
        ['slow', 10.4, 2.24, 0.67],
        ['slow', 12.2, 1.84, 0.55],
        ['slow', 13.4, 2.19, 0.5],
        ['slow', 12.9, 2.11, 0.52],
        ['slow', 12.2, 2.26, 0.56],
        ['slow', 12.0, 1.85, 0.56],
        ['slow', 9.1, 1.31, 0.75],
        ['slow', 10.9, 1.53, 0.62],
        ['slow', 10.6, 2.27, 0.66],
        ['slow', 10.6, 2.32, 0.66],
        ['slow', 10.9, 2.0, 0.63],
        ['vhigh', 1.7, 8.8, 0.38],
        ['med', 3.8, 15.0, 0.09],
        ['fast', 15.8, 33.5, 0.0],
        ['fast', 6.6, 58.0, 0.0],
        ['med', 11.8, 12.8, 0.13],
    ]) {
        expect(pidNeverSettles(PID_PROC[key], kc, rep, rate), `${key} ${kc} / ${rep} / ${rate}`).toBe(false);
    }
});

test('the proof arm answers only for the rows and ranges it was checked on', () => {
    for (const key of Object.keys(PID_PROC)) {
        const { hot } = pidPresets(key);
        expect(pidNeverByProof(PID_PROC[key], hot.kc, hot.rep), key).toBe(true);
    }

    const p = { ...PID_PROC.med, kproc: (70 - 55) / 97 };
    expect(pidNeverByProof(p, 4.3, 14.5)).toBe(false);
    expect(pidNeverSettles(p, 4.3, 14.5, 0)).toBe(false);
    const L = createPidLoop(p);
    L.Kc = 4.3; L.rep = 14.5; L.rate = 0;
    const band = 0.02 * Math.abs(p.sp - p.bias);
    let lastOut = 0;
    for (let i = 1; i <= 40000; i++) {
        L.step();
        if (Math.abs(L.pv - p.sp) > band) lastOut = i;
    }
    expect(lastOut).toBeLessThan(1000);
    expect(pidNeverByProof(PID_PROC.slow, 2, 4)).toBe(false);
    expect(pidNeverByCycle({ ...PID_PROC.med, dead: 0 }, 5, 5, 0)).toBe(false);
    expect(pidNeverByCycle({ ...PID_PROC.med, sp: 55 }, 2, 1, 0)).toBe(false);
});

test('the named tunings: a time and a figure on Decent PI and Aggressive, ">" on Sluggish and "never" on Too Hot beside N/A', () => {
    const TIME = {
        fast:  { decent: '25 s',      aggr: '12 s' },
        med:   { decent: '2:17 min',  aggr: '66 s' },
        slow:  { decent: '12:32 min', aggr: '6 min' },
        vhigh: { decent: '4:15 min',  aggr: '4:31 min' },
    };
    const ZERO = { fast: '0.00 in. w.c.', med: '0.0 °F', slow: '0.0 °F', vhigh: '0.0 °F' };
    for (const key of Object.keys(PID_PROC)) {
        for (const [name, t] of Object.entries(pidPresets(key))) {
            const at = `${key} ${name}`;
            const x = tiles(key, t.kc, t.rep, t.rate);
            const kept = name === 'decent' || name === 'aggr';
            const want = kept ? TIME[key][name] : name === 'sluggish' ? '> ' + WINDOW_WORDS[key] : 'never';
            expect(x.settle, at).toBe(want);
            expect(x.read.atRest, `${at}: at rest exactly where a time is kept`).toBe(kept);
            expect(x.err, at).toBe(kept ? ZERO[key] : 'N/A');
        }
    }
});

test('the step read-out pins: the settling and error words at named positions, in both units', () => {
    // [scene, gain, reset, rate, settling, error (US), error (metric)]
    for (const [key, kc, rep, rate, settle, us, metric] of [
        ['med',   5,    0.5,  0,    '7:16 min',  '≈ 0 °F',        '≈ 0 °C'],
        ['med',   2,    0,    0,    'never',     '+7.7 °F',       '+4.3 °C'],
        ['med',   0,    4,    0,    'never',     '+15.0 °F',      '+8.3 °C'],
        ['med',   20,   15,   0.5,  'never',     'N/A',           'N/A'],
        ['med',   20,   0,    0.5,  'never',     'N/A',           'N/A'],
        ['vhigh', 20,   6,    0,    'never',     'N/A',           'N/A'],
        ['med',   16.1, 12.4, 0.09, '>> 8 min',  'N/A',           'N/A'],
        ['vhigh', 3.1,  9.5,  0.44, '> 10 min',  'N/A',           'N/A'],
        ['vhigh', 2.8,  8.6,  0.44, '5:31 min',  '≈ 0 °F',        '≈ 0 °C'],
        ['fast',  14,   3,    0,    '48 s',      '0.00 in. w.c.', '0 Pa'],
    ]) {
        const at = `${key} ${kc} / ${rep} / ${rate}`;
        const x = tiles(key, kc, rep, rate);
        expect(x.settle, at).toBe(settle);
        expect(x.err, `${at} US`).toBe(us);
        expect(tiles(key, kc, rep, rate, 'metric').err, `${at} metric`).toBe(metric);
    }
});

// Apart from a 'never' from pidNeverSettles, the read sees only its own
// run, as its comment says. For each form, a tuning on either side of what
// the comment says a longer run can show.
test('the step read-out\'s bounds: a longer run on either side of each form', () => {
    test.setTimeout(120_000);
    const REF = 200;                              // windows in each reference run
    const END = lastWindow(REF);
    for (const key of Object.keys(PID_PROC)) {
        const P = pidPresets(key);
        // '>' that stays: Sluggish does not leave the band again before the
        // reference ends.
        let r = stepRead(key, P.sluggish.kc, P.sluggish.rep, P.sluggish.rate);
        let x = reference(key, P.sluggish.kc, P.sluggish.rep, P.sluggish.rate, REF);
        expect(r.settle, `${key} Sluggish`).toBe('later');
        expect(x.lastOut, `${key} Sluggish: back before the read's last window, and stays to the reference's end`).toBeLessThan(10 * WIDTH);
        // The rule marks Too Hot, and the reference is still outside
        // the band in its last window.
        r = stepRead(key, P.hot.kc, P.hot.rep, P.hot.rate);
        x = reference(key, P.hot.kc, P.hot.rep, P.hot.rate, REF);
        expect(r.settle, `${key} Too Hot`).toBe('never');
        expect(x.lastOut, `${key} Too Hot: outside in the reference's last window`).toBeGreaterThanOrEqual(END[0]);
        // A kept time read at rest that stays so: Decent PI stays inside the
        // band and moves by no more than a quarter of it in the reference's
        // last window.
        r = stepRead(key, P.decent.kc, P.decent.rep, P.decent.rate);
        x = reference(key, P.decent.kc, P.decent.rep, P.decent.rate, REF);
        expect(r.settle === 'time' && r.atRest, `${key} Decent PI: a kept time, at rest`).toBe(true);
        expect(x.lastOut, `${key} Decent PI: inside the band to the reference's end`).toBeLessThanOrEqual(WIDTH);
        expect(x.moved(...END), `${key} Decent PI: still at rest`).toBeLessThanOrEqual(0.25);
    }
    // '>>' that settles: the 2-way valve at 16.1 / 12.4 / 0.09 is outside the
    // band in the read's last window and back inside to the reference's end
    // soon after the read's run ends.
    let r = stepRead('med', 16.1, 12.4, 0.09);
    let x = reference('med', 16.1, 12.4, 0.09, REF);
    expect(r.settle).toBe('much');
    expect(x.lastOut, 'med 16.1 / 12.4 / 0.09: back after the run').toBeGreaterThan(11 * WIDTH);
    expect(x.lastOut, 'med 16.1 / 12.4 / 0.09: soon after').toBeLessThan(20 * WIDTH);
    // '>>' still unsettled: the reheat coil at 3 / 7 / 0.25 is not marked by
    // the rule and is still outside the band in the reference's last window.
    r = stepRead('vhigh', 3, 7, 0.25);
    x = reference('vhigh', 3, 7, 0.25, REF);
    expect(r.settle).toBe('much');
    expect(x.lastOut, 'vhigh 3 / 7 / 0.25: outside in the reference\'s last window').toBeGreaterThanOrEqual(END[0]);
    // '>' that leaves: the reheat coil at 3.1 / 9.5 / 0.44 is inside the band
    // through the read's last window and outside it again after the run.
    r = stepRead('vhigh', 3.1, 9.5, 0.44);
    x = reference('vhigh', 3.1, 9.5, 0.44, REF);
    expect(r.settle).toBe('later');
    expect(x.lastOut, 'vhigh 3.1 / 9.5 / 0.44: outside the band after the run').toBeGreaterThan(11 * WIDTH);
    // A kept time that leaves the band after the run: the settling test's (h)
    // pins the reheat coil at 2.8 / 11.3 / 0.49. A step read at rest that
    // goes on to swing inside the band: the reheat coil at 3 / 8.5 / 0.43
    // keeps its time and is read at rest, then moves by more than a quarter
    // of the band in the reference's last window without leaving the band.
    r = stepRead('vhigh', 3, 8.5, 0.43);
    x = reference('vhigh', 3, 8.5, 0.43, REF);
    expect(r.settle === 'time' && r.atRest, 'vhigh 3 / 8.5 / 0.43: a kept time, read at rest').toBe(true);
    expect(x.lastOut, 'vhigh 3 / 8.5 / 0.43: inside the band from its settling time on').toBeLessThanOrEqual(WIDTH);
    expect(x.moved(...END), 'vhigh 3 / 8.5 / 0.43: swings later').toBeGreaterThan(0.25);
    // The at-rest test's second half catches such a swing on the reheat coil
    // at 2.8 / 8.6 / 0.44: it keeps its time and moves by no more than a
    // quarter of the band through the run, but gets further from setpoint in
    // the run's last window than in the first after simulatePid's, so it is
    // not read at rest; the reference shows its swing growing past that
    // quarter without leaving the band.
    r = stepRead('vhigh', 2.8, 8.6, 0.44);
    x = reference('vhigh', 2.8, 8.6, 0.44, REF);
    expect(r.settle).toBe('time');
    expect(r.atRest).toBe(false);
    expect(x.moved(WIDTH, 11 * WIDTH), 'vhigh 2.8 / 8.6 / 0.44: the run moves by a quarter band or less').toBeLessThanOrEqual(0.25);
    expect(x.far(10 * WIDTH + 1, 11 * WIDTH), 'vhigh 2.8 / 8.6 / 0.44: further out in the run\'s last window')
        .toBeGreaterThan(x.far(WIDTH + 1, 2 * WIDTH));
    expect(x.lastOut, 'vhigh 2.8 / 8.6 / 0.44: inside the band from its settling time on').toBeLessThanOrEqual(WIDTH);
    expect(x.moved(...END), 'vhigh 2.8 / 8.6 / 0.44: swings later').toBeGreaterThan(0.25);
});

// Gain or Reset at 0 reads "never" (the page's rule). With no reset the loop
// can only come to rest short of setpoint, by step ÷ (1 + gain × process
// gain); at the top of the Gain slider that is still outside the band on
// every scene, and a reference run is still outside it at its end. At Gain
// 0 the output never moves, whatever the reset.
test('Gain 0 or Reset 0, with the other slider at its top, reads never; the closed-form rest there is outside the band', () => {
    test.setTimeout(60_000);
    for (const key of Object.keys(PID_PROC)) {
        const p = PID_PROC[key];
        const K = p.kproc * 100 / p.range;           // process gain, % of span per % of output
        const step = p.sp - p.bias, band = 0.02 * Math.abs(step);
        expect(Math.abs(step) / (1 + 20 * K), `${key}: the rest at gain 20 is outside the band`).toBeGreaterThan(band);
        const g0 = stepRead(key, 0, PID_RESET[key].max, 0);
        expect(g0.settle, `${key} gain 0, reset at its top`).toBe('never');
        expect(g0.err, `${key} gain 0: the process never moved`).toBe(step);
        const r0 = stepRead(key, 20, 0, 0);
        expect(r0.settle, `${key} gain 20, reset 0`).toBe('never');
        expect(reference(key, 20, 0, 0, 200).lastOut, `${key} 20 / 0 / 0: outside at the reference's end`).toBe(200 * WIDTH);
    }
});

// On the sample below, a figure shown is the error at the end of a much
// longer run: at each position of the sample that pidStepRead reads at rest,
// its err prints the same string, in either unit system, as the error at the
// end of a run from rest six times as long. The sample: each scene; gain 0,
// 1, 2, 4, 8, 14 and 20; reset 0 and 4 %, 10 %, 25 %, 50 % and 100 % of the
// scene's top; rate 0 and half the scene's top.
test('on a sample, a figure shown is the error at the end of a much longer run, in both units', () => {
    test.setTimeout(120_000);
    let shown = 0;
    for (const key of Object.keys(PID_PROC)) {
        const proc = PID_PROC[key];
        for (const kc of [0, 1, 2, 4, 8, 14, 20]) {
            for (const frac of [0, 0.04, 0.1, 0.25, 0.5, 1]) {
                for (const rf of [0, 0.5]) {
                    const rep = Number((PID_RESET[key].max * frac).toFixed(4));
                    const rate = Number((PID_DMAX[key] * rf).toFixed(4));
                    const sim = simulatePid(proc, kc, rep, rate);
                    const r = pidStepRead(sim, proc, kc, rep, rate);
                    if (!r.atRest) continue;
                    shown++;
                    const rest = reference(key, kc, rep, rate, 66).err;
                    for (const units of ['us', 'metric']) {
                        expect(FMT[units].formatPidDelta(r.err, sim, key), `${key} ${kc} / ${rep} / ${rate} ${units}`)
                            .toBe(FMT[units].formatPidDelta(rest, sim, key));
                    }
                }
            }
        }
    }
    expect(shown, 'the sample holds positions read at rest').toBeGreaterThan(0);
});

// PID Basics' Sim 1 (P only: reset 0, rate 0) shows pidStepRead's err as the
// offset PV − SP. At every stop of its Gain slider on its three loops the
// string, in either unit system, is the closed-form rest
// −step ÷ (1 + gain × process gain).
test('PID Basics Sim 1: pidStepRead\'s err, as PV − SP, prints the closed-form rest at every gain stop, in both units', () => {
    test.setTimeout(60_000);
    let stops = 0;
    for (const key of ['fast', 'med', 'slow']) {
        const p = PID_PROC[key], K = p.kproc * 100 / p.range;
        for (let i = 0; i <= 200; i++) {
            const kc = Number((i * 0.1).toFixed(1));
            const sim = simulatePid(p, kc, 0, 0);
            const r = pidStepRead(sim, p, kc, 0, 0);
            const rest = -(p.sp - p.bias) / (1 + kc * K);
            stops++;
            for (const units of ['us', 'metric']) {
                expect(FMT[units].formatPidDelta(-r.err, sim, key), `${key} gain ${kc} ${units}`)
                    .toBe(FMT[units].formatPidDelta(rest, sim, key));
            }
        }
    }
    expect(stops).toBe(603);
});

// ── The four names behave as named ─────────────────────────────────────
// What each name promises, as tests: from a loop holding setpoint at the
// starting load, one change (Add load, Subtract load, Raise, Lower), six
// chart widths, with a perfect sensor and at Typical on
// the twelve test seeds; and the step from rest. Each threshold sits in a
// gap between what two names measure; the bracket in each comment is the
// worst value over the four scenes. They hold on these twelve seeds, not
// on every seed: over a hundred seeds four Typical lines miss, each on one
// seed, so do not add seeds here without re-reading that table. "Back"
// means the since-readout's 'back' or 'never-left'; "first back" is the
// time it prints, in chart widths.

const CHANGES = [{ load: 10 }, { load: -10 }, { nudge: 1 }, { nudge: -1 }];

// One change from a settled loop on `tuning` at noise stop `stop`, the
// page's way: settleAt, the 601-step prefill, the change, then `widths`
// chart widths with the since-readout fed the true process before each
// step.
function runChange(key, tuning, change, stop, seed, widths = 6) {
    const proc = PID_PROC[key];
    const L = makeLoop(key, { kc: tuning.kc, rep: tuning.rep, rate: tuning.rate, stop, seed });
    const step = proc.sp - proc.bias;
    let dir;                                   // the side the change pushes the process to
    if (change.load) { L.loadPct = change.load; dir = change.load > 0 ? -1 : 1; }
    else { L.sp = proc.sp + change.nudge * 0.1 * step; dir = change.nudge > 0 ? -1 : 1; }
    const s = createPidSince(proc, L.dt);
    let firstBack = null, everBack = false, withdrawn = 0, wasBack = false, far = 0;
    let out = 0, ulo = Infinity, uhi = -Infinity, readErr = 0;
    const states = [];
    for (let i = 0; i < widths * WIDTH; i++) {
        const pv = L.pv;
        L.step();
        s.push(pv, L.sp);
        const d = pv - L.sp;
        far = Math.max(far, -dir * d);
        const r = s.read();
        const back = r.state === 'back' || r.state === 'never-left';
        if (back && firstBack === null) firstBack = r.sec;
        if (back) everBack = true;
        if (wasBack && !back) withdrawn++;
        wasBack = back;
        if ((i + 1) % WIDTH === 0) states.push(back);
        if (i >= (widths - 1) * WIDTH) {             // the last width
            if (Math.abs(d) > s.band) out++;
            ulo = Math.min(ulo, L.u); uhi = Math.max(uhi, L.u);
            readErr = Math.max(readErr, Math.abs(L.meas - L.sp));
        }
    }
    return {
        firstBack: firstBack === null ? Infinity : firstBack / proc.win,
        everBack, withdrawn, states, end: states[states.length - 1], far,
        overPct: change.nudge ? far / (0.1 * Math.abs(step)) * 100 : null,
        outLast: out / WIDTH, uSwing: uhi - ulo, readErr,
    };
}

// The four changes on one tuning: P with a perfect sensor (one run each),
// T at Typical (twelve seeds each, 48 runs).
function namedRuns(key, tuning) {
    return {
        P: CHANGES.map((c) => runChange(key, tuning, c, 0, 1)),
        T: CHANGES.flatMap((c) => SEEDS.map((seed) => runChange(key, tuning, c, 2, seed))),
    };
}
function fromRest(key, t) {
    const sim = simulatePid(PID_PROC[key], t.kc, t.rep, t.rate);
    const read = pidStepRead(sim, PID_PROC[key], t.kc, t.rep, t.rate);
    return { overshoot: sim.overshoot, shown: read.settle === 'time', settled: read.sec };
}

test('Sluggish behaves as named on every scene: back late, without crossing', () => {
    for (const key of Object.keys(PID_PROC)) {
        const t = pidPresets(key).sluggish;
        const { P, T } = namedRuns(key, t);
        P.forEach((a, n) => {
            const at = `${key} Perfect, change ${n}`;
            expect(a.far, `${at}: never past setpoint`).toBeLessThan(1e-6);        // largest 0.0000
            expect(a.end, `${at}: back at the end`).toBe(true);
            expect(a.firstBack, `${at}: first back after one width`).toBeGreaterThan(1);   // earliest 1.29
        });
        T.forEach((x, n) => {
            const at = `${key} Typical, run ${n}`;
            expect(x.states[0], `${at}: not back one width after the change`).toBe(false);
            expect(x.end, `${at}: back at the end`).toBe(true);
            expect(x.firstBack, `${at}: first back after 0.75 width`).toBeGreaterThan(0.75);  // earliest 1.00
        });
        const r = fromRest(key, t);
        expect(r.overshoot, `${key} from rest: no overshoot`).toBeLessThan(0.05);
        expect(r.shown, `${key} from rest: no settling time`).toBe(false);
    }
});

test('Decent PI behaves as named on every scene: back promptly, no overshoot', () => {
    for (const key of Object.keys(PID_PROC)) {
        const proc = PID_PROC[key];
        const t = pidPresets(key).decent;
        const { P, T } = namedRuns(key, t);
        P.forEach((a, n) => {
            const at = `${key} Perfect, change ${n}`;
            expect(a.firstBack, `${at}: first back within half a width`).toBeLessThanOrEqual(0.5);   // latest 0.37
            expect(a.withdrawn, `${at}: never withdrawn`).toBe(0);
            expect(a.end, `${at}: back at the end`).toBe(true);
        });
        expect(P[2].overPct, `${key}: Raise overshoots under 1 % of the nudge`).toBeLessThan(1);   // largest 0.06 %
        expect(P[3].overPct, `${key}: Lower overshoots under 1 % of the nudge`).toBeLessThan(1);
        expect(P[0].far, `${key}: Add load does not cross setpoint`).toBeLessThan(1e-6);
        expect(P[1].far, `${key}: Subtract load does not cross setpoint`).toBeLessThan(1e-6);
        T.forEach((x, n) => {
            const at = `${key} Typical, run ${n}`;
            expect(x.firstBack, `${at}: first back within half a width`).toBeLessThanOrEqual(0.5);  // latest 0.42
            expect(x.end, `${at}: back at the end`).toBe(true);
            expect(x.withdrawn, `${at}: withdrawn at most twice`).toBeLessThanOrEqual(2);           // most 1
        });
        const r = fromRest(key, t);
        expect(r.overshoot, `${key} from rest: no overshoot`).toBeLessThan(0.05);
        expect(r.shown, `${key} from rest: a settling time`).toBe(true);
        expect(r.settled, `${key} from rest: inside half the window`).toBeLessThanOrEqual(0.5 * proc.win);  // latest 0.42
    }
});

test('Aggressive behaves as named on every scene: quicker than Decent PI, overshoots, still settles', () => {
    for (const key of Object.keys(PID_PROC)) {
        const t = pidPresets(key).aggr;
        const { P, T } = namedRuns(key, t);
        const D = CHANGES.slice(0, 2).map((c) => runChange(key, pidPresets(key).decent, c, 0, 1));
        P.forEach((a, n) => {
            const at = `${key} Perfect, change ${n}`;
            expect(a.firstBack, `${at}: first back within half a width`).toBeLessThanOrEqual(0.5);   // latest 0.27
            expect(a.withdrawn, `${at}: never withdrawn`).toBe(0);
            expect(a.end, `${at}: back at the end`).toBe(true);
        });
        // 0.07 against 0.19 width on three scenes, 0.27 against 0.37 on the
        // reheat coil.
        expect(P[0].firstBack, `${key}: back from Add load sooner than Decent PI`).toBeLessThan(D[0].firstBack);
        expect(P[1].firstBack, `${key}: back from Subtract load sooner than Decent PI`).toBeLessThan(D[1].firstBack);
        expect(P[2].overPct, `${key}: Raise overshoots`).toBeGreaterThanOrEqual(20);     // least 29.4 %
        expect(P[3].overPct, `${key}: Lower overshoots`).toBeGreaterThanOrEqual(20);
        T.forEach((x, n) => {
            const at = `${key} Typical, run ${n}`;
            expect(x.firstBack, `${at}: first back within half a width`).toBeLessThanOrEqual(0.5);  // latest 0.39
            // Inside the band 80 % of the sixth width or more (least 86 %).
            // "Still settles" at Typical means this, not a verdict that never
            // flickers: on the fan the noise withdraws it 4 to 13 times.
            expect(x.outLast, `${at}: inside the band most of the sixth width`).toBeLessThanOrEqual(0.2);
        });
        expect(fromRest(key, t).shown, `${key} from rest: a settling time`).toBe(true);
    }
});

test('Too Hot behaves as named on every scene: does not come back, keeps swinging', () => {
    // As wide as what was run: from the starting load, one change. Away
    // from the starting load, near the top of the output, the readout can
    // say back between swings, so no sentence may say "never".
    for (const key of Object.keys(PID_PROC)) {
        const t = pidPresets(key).hot;
        const { P, T } = namedRuns(key, t);
        for (const [stopName, runs] of [['Perfect', P], ['Typical', T]]) {
            runs.forEach((x, n) => {
                const at = `${key} ${stopName}, run ${n}`;
                expect(x.everBack, `${at}: never reads back`).toBe(false);
                // Least outside 78 % (Perfect), 71 % (Typical); least swing
                // 72.7 and 72.3 points.
                expect(x.outLast, `${at}: outside the band most of the sixth width`).toBeGreaterThanOrEqual(0.6);
                expect(x.uSwing, `${at}: the output swings 50 points or more`).toBeGreaterThanOrEqual(50);
            });
        }
        const r = fromRest(key, t);
        expect(r.overshoot, `${key} from rest: an overshoot`).toBeGreaterThanOrEqual(0.05);
        expect(r.shown, `${key} from rest: no settling time`).toBe(false);
    }
});

// ── Prose pins ────────────────────────────────────────────────────────
// Each test below pins one sentence the tuner (Loop Speed Reference, the
// dead ÷ τ note, the Step-from-rest note, the modelling note) or
// education/duct-static-control.html prints about the running loop. The
// presets are read from the engine's pidPresets(key), not copied here, so
// retuning a preset, the rule behind them or PID_PROC fails here first:
// re-true the sentences in the same change.

test('the hottest preset is the one with the most gain', () => {
    for (const key of Object.keys(PID_PROC)) {
        const p = pidPresets(key);
        expect(Math.max(...Object.values(p).map((t) => t.kc)), key).toBe(p.hot.kc);
    }
});

test('the fan hunts on Too Hot, past ±0.1 in. w.c. at Typical', () => {
    // Pins the Loop Speed paragraph: "On the duct-static scene at Typical
    // that hunt carries the reading more than 0.1 in. w.c. from setpoint"
    // and "From the load the scene starts at, the reading dips about 0.25
    // in. w.c. below setpoint and rises about 0.15 in. w.c. above it".
    const proc = PID_PROC.fast;
    const hot = pidPresets('fast').hot;
    const largest = (L, widths, from = 0) => {
        let m = 0;
        for (let i = 0; i < widths * WIDTH; i++) {
            L.step();
            if (i >= from * WIDTH) m = Math.max(m, Math.abs(L.meas - L.sp));
        }
        return m;
    };
    // (a) Perfect, an exact start, no change: still for two widths.
    expect(largest(makeLoop('fast', { ...hot, stop: 0 }), 2), 'an exact start sits still').toBeLessThan(1e-9);
    // (b) Perfect after Add load and after Subtract load, twenty widths:
    // measured 0.159 and 0.168.
    for (const load of [10, -10]) {
        const L = makeLoop('fast', { ...hot, stop: 0 });
        L.loadPct = load;
        const m = largest(L, 20);
        expect(m, `Perfect, load ${load}`).toBeGreaterThan(0.1);
        expect(m, `Perfect, load ${load}`).toBeLessThan(0.5);
    }
    // (c) Clean to Rough, load as started, after Add, after Subtract, twenty
    // widths: past 0.1 on every run (smallest 0.190); under 0.5 at Clean,
    // Typical and Noisy (largest 0.360). Rough is not held under 0.5: long
    // runs there touch it.
    for (const stop of [1, 2, 3, 4]) {
        for (const load of [0, 10, -10]) {
            for (const seed of SEEDS) {
                const L = makeLoop('fast', { ...hot, stop, seed });
                L.loadPct = load;
                const m = largest(L, 20);
                expect(m, `stop ${stop}, load ${load}, seed ${seed}`).toBeGreaterThan(0.1);
                if (stop < 4) expect(m, `stop ${stop}, load ${load}, seed ${seed}`).toBeLessThan(0.5);
            }
        }
    }
    // (d) Typical, six widths: the output runs from limit to limit.
    for (const seed of SEEDS) {
        const L = makeLoop('fast', { ...hot, stop: 2, seed });
        let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < 6 * WIDTH; i++) { L.step(); lo = Math.min(lo, L.u); hi = Math.max(hi, L.u); }
        expect(lo, `seed ${seed}: reaches 0 %`).toBe(0);
        expect(hi, `seed ${seed}: reaches 100 %`).toBe(100);
    }
    // (e) and (f): the least favourable level the page allows, two Add load
    // presses one width apart and then a Raise. (e) Typical, widths two to
    // twenty: past 0.1 on every run (smallest 0.160). (f) Perfect: the loop
    // still hunts (the output's range over widths three to twenty is 29.9
    // points), but the clipped swing keeps the reading within 0.065 in.
    // w.c. there. So no sentence may say the hunt passes 0.1 at every
    // noise setting: the page's sentence is scoped to Typical.
    const topLevel = (stop, seed) => {
        const L = makeLoop('fast', { ...hot, stop, seed });
        for (let k = 0; k < 2; k++) { L.loadPct += 10; for (let i = 0; i < WIDTH; i++) L.step(); }
        L.sp = proc.sp + 0.1 * (proc.sp - proc.bias);
        return L;
    };
    for (const seed of SEEDS) {
        expect(largest(topLevel(2, seed), 20, 1), `top level, Typical, seed ${seed}`).toBeGreaterThan(0.1);
    }
    const T = topLevel(0, 1);
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < 20 * WIDTH; i++) {
        T.step();
        if (i >= 2 * WIDTH) { lo = Math.min(lo, T.u); hi = Math.max(hi, T.u); }
    }
    expect(hi - lo, 'top level, Perfect: the output still swings').toBeGreaterThanOrEqual(25);
    // (g) Typical, load as started, widths two to twenty: the reading dips
    // further below setpoint than it rises above it. Measured below 0.250–
    // 0.260, above 0.145–0.170 (0.245–0.290 and 0.140–0.175 over a hundred
    // seeds). The sentence is scoped to the load the scene starts at: at
    // other levels the hunt's size differs, and near the top of the output
    // it is smaller.
    for (const seed of SEEDS) {
        const L = makeLoop('fast', { ...hot, stop: 2, seed });
        let below = 0, above = 0;
        for (let i = 0; i < 20 * WIDTH; i++) {
            L.step();
            if (i < WIDTH) continue;
            const e = L.meas - L.sp;
            below = Math.max(below, -e);
            above = Math.max(above, e);
        }
        expect(below, `seed ${seed}: dips about 0.25 below`).toBeGreaterThan(0.2);
        expect(below, `seed ${seed}: dips about 0.25 below`).toBeLessThan(0.3);
        expect(above, `seed ${seed}: rises about 0.15 above`).toBeGreaterThan(0.1);
        expect(above, `seed ${seed}: rises about 0.15 above`).toBeLessThan(0.2);
        expect(above, `seed ${seed}: lopsided`).toBeLessThan(below);
    }
});

// The overshoot of one setpoint nudge, as % of the nudge, over three widths.
function nudgeOvershoot(key, p, dir, stop = 0, seed = 1) {
    const proc = PID_PROC[key];
    const L = makeLoop(key, { kc: p.kc, rep: p.rep, rate: p.rate, stop, seed });
    const d = dir * 0.1 * (proc.sp - proc.bias);
    L.sp = proc.sp + d;
    let over = 0;
    for (let i = 0; i < 3 * WIDTH; i++) {
        const pv = L.pv;
        L.step();
        over = Math.max(over, dir * (pv - L.sp));
    }
    return over / Math.abs(d) * 100;
}

test('the reheat coil hunts at Typical once the gain is cranked, and a nudge then overshoots and won\'t settle', () => {
    // Gain 20 with the reheat coil's own Decent PI reset (1.5).
    const proc = PID_PROC.vhigh;
    const rep = pidPresets('vhigh').decent.rep;
    for (const seed of SEEDS) {
        const L = makeLoop('vhigh', { kc: 20, rep, stop: 2, seed, prefill: false });
        let railed = false;
        for (let i = 0; i < WIDTH && !railed; i++) {
            L.step();
            railed = L.u <= 0 || L.u >= 100;
        }
        expect(railed, `seed ${seed}: the output reaches a limit within one width`).toBe(true);  // 0.12–0.23
    }
    // Perfect, Raise setpoint: overshoots, and never settles over three widths.
    expect(nudgeOvershoot('vhigh', { kc: 20, rep, rate: 0 }, 1)).toBeGreaterThan(20);   // measured 175.9 %
    const L = makeLoop('vhigh', { kc: 20, rep });
    L.sp = proc.sp + 0.1 * (proc.sp - proc.bias);
    runSince(L, proc, 3 * WIDTH, (pv, s) => {
        expect(['outside', 'inside']).toContain(s.read().state);
    });
});

test('with reset off the well-behaved buckets only get partway: a nudge rings at the top of the gain slider but settles with a perfect sensor', () => {
    // "With reset off" is load-bearing: on the radiator, top gain with its
    // own Decent PI reset (0.25) keeps hunting after a nudge even with a
    // perfect sensor (measured: still swinging about 0.652 °F peak to peak
    // six widths on), which the sentence must not deny.
    const R = makeLoop('slow', { kc: 20, rep: pidPresets('slow').decent.rep });
    R.sp = PID_PROC.slow.sp + 0.1 * (PID_PROC.slow.sp - PID_PROC.slow.bias);
    expect(runSince(R, PID_PROC.slow, 3 * WIDTH).read().state, 'slow, Decent PI reset: not settled').not.toBe('back');
    for (const key of ['fast', 'med', 'slow']) {
        const proc = PID_PROC[key];
        // measured 33.8 % / 38.0 % / 38.3 %
        expect(nudgeOvershoot(key, { kc: 20, rep: 0, rate: 0 }, 1), key).toBeGreaterThan(20);
        const L = makeLoop(key, { kc: 20, rep: 0 });
        L.sp = proc.sp + 0.1 * (proc.sp - proc.bias);
        // measured back after 15 s / 1:56 min / 31:04 min
        expect(runSince(L, proc, WIDTH).read().state, `${key}: back inside within one width`).toBe('back');
    }
});

test('a small change can overshoot more than the step from rest', () => {
    // The Step-from-rest note: the trend's smaller changes can overshoot
    // more than the step from rest, and Aggressive shows why with the noise
    // at Perfect and the load as the scene starts: a nudge leaves the
    // output off its limits, while the step from rest holds it at a limit
    // for part of the way.
    const vAggr = pidPresets('vhigh').aggr, mHot = pidPresets('med').hot;
    expect(nudgeOvershoot('vhigh', vAggr, 1))                       // measured 49.3 %
        .toBeGreaterThan(simulatePid(PID_PROC.vhigh, vAggr.kc, vAggr.rep, vAggr.rate).overshoot);  // 20.6 %
    expect(nudgeOvershoot('med', mHot, 1))                          // measured 67.2 %
        .toBeGreaterThan(simulatePid(PID_PROC.med, mHot.kc, mHot.rep, mHot.rate).overshoot);       // 8.0 %

    // Samples at 0 % or 100 % over one chart width: the step from rest
    // against a Raise-setpoint nudge from a settled loop, perfect sensor.
    // Measured (rest / nudge): Too Hot fast 154 / 121, med 160 / 131, slow
    // 154 / 121, vhigh 279 / 259; Aggressive fast 36 / 0, med 33 / 0,
    // slow 36 / 0, vhigh 13 / 0; Decent PI fast 17 / 0, med 14 / 0, slow
    // 17 / 0, vhigh 0 / 0; Sluggish 0 / 0.
    const atLimit = (u) => u <= 0 || u >= 100;
    for (const key of Object.keys(PID_PROC)) {
        const proc = PID_PROC[key];
        const presets = pidPresets(key);
        for (const name of ['sluggish', 'decent', 'aggr', 'hot']) {
            const p = presets[name];
            const r = simulatePid(proc, p.kc, p.rep, p.rate);
            let rest = 0;
            for (let i = 0; i < WIDTH; i++) if (atLimit(r.u[i])) rest++;
            const L = makeLoop(key, { kc: p.kc, rep: p.rep, rate: p.rate });
            L.sp = proc.sp + 0.1 * (proc.sp - proc.bias);
            let nudge = 0;
            for (let i = 0; i < WIDTH; i++) { L.step(); if (atLimit(L.u)) nudge++; }
            expect(nudge, `${key} ${name}: the nudge holds the output at a limit no longer`).toBeLessThanOrEqual(rest);
            if (name === 'aggr' || name === 'hot') {
                expect(nudge, `${key} ${name}: and for less time`).toBeLessThan(rest);
            }
        }
        // Aggressive: from the starting load a nudge either way leaves the
        // output off its limits for three widths; from rest it is at a limit
        // for part of the climb (measured 36 / 33 / 36 / 13 of 601 samples).
        // The sentence is scoped to the starting load because away from it
        // a Raise does reach a limit: settled at Load +1, 5 / 4 / 5 / 0
        // samples over three widths, at Load +2, 15 / 14 / 15 / 0.
        const a = presets.aggr;
        for (const dir of [1, -1]) {
            const L = makeLoop(key, { kc: a.kc, rep: a.rep, rate: a.rate });
            L.sp = proc.sp + dir * 0.1 * (proc.sp - proc.bias);
            let n = 0;
            for (let i = 0; i < 3 * WIDTH; i++) { L.step(); if (atLimit(L.u)) n++; }
            expect(n, `${key} Aggressive, nudge ${dir}: off its limits`).toBe(0);
        }
        const r = simulatePid(proc, a.kc, a.rep, a.rate);
        expect(r.u.filter(atLimit).length, `${key} Aggressive from rest: at a limit part of the climb`).toBeGreaterThanOrEqual(10);
    }
});

test('a little rate damps Aggressive\'s nudge, and more leaves its output swinging after a load change', () => {
    // Pins the modelling note's two rate sentences. Perfect, each scene's
    // Aggressive. Measured: Raise overshoot 29.5 / 30.4 / 29.4 % at rate 0,
    // 5.1 / 4.3 / 7.3 % at 0.01 / 0.03 / 0.10 min; after Add load at 0.05 /
    // 0.25 / 1.00 min the output swings 70.7 / 65.5 / 59.3 points in the
    // sixth width, the same in widths 2, 6, 12, 20 and 40. A Lower measures
    // the same as a Raise, and a Subtract load swings the full 100 points.
    // That is from the starting load and setpoint, and the sentence says so:
    // from Load +1 to Load +2 the swing is clipped near the top of the
    // output and stays under half the range (measured 46.7 / 43.4 / 37.6
    // points in the sixth width), and with the setpoint raised an Add load
    // from the starting load leaves the radiator at 45.5 to 45.8 points
    // (fan 55.7, valve 51.7).
    const LITTLE = { fast: 0.01, med: 0.03, slow: 0.10 };
    const MORE = { fast: 0.05, med: 0.25, slow: 1.00 };
    for (const key of ['fast', 'med', 'slow']) {
        const a = pidPresets(key).aggr;
        for (const dir of [1, -1]) {
            expect(nudgeOvershoot(key, a, dir), `${key} rate 0, nudge ${dir}`).toBeGreaterThanOrEqual(20);
            expect(nudgeOvershoot(key, { ...a, rate: LITTLE[key] }, dir), `${key} rate ${LITTLE[key]}, nudge ${dir}`).toBeLessThan(10);
            const L = makeLoop(key, { ...a, rate: MORE[key] });
            L.loadPct = 10 * dir;
            let lo = Infinity, hi = -Infinity;
            for (let i = 0; i < 6 * WIDTH; i++) {
                L.step();
                if (i >= 5 * WIDTH) { lo = Math.min(lo, L.u); hi = Math.max(hi, L.u); }
            }
            expect(hi - lo, `${key} rate ${MORE[key]}, load ${10 * dir}: the output keeps swinging`).toBeGreaterThanOrEqual(50);
        }
    }
});
