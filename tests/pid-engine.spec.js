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
            + ' PID_RESET, pidStartRule, PID_PRESET_MULT, PID_GAIN_STEP, pidPresets, pidSettleHeld })', {});
}

const {
    PID_PROC, PID_DMAX, simulatePid, fmtDur, PID_NOISE, PID_NOISE_STOPS,
    pidNoiseSpec, pidRandom, createPidLoop, createPidSince,
    PID_RESET, pidStartRule, PID_PRESET_MULT, PID_GAIN_STEP, pidPresets, pidSettleHeld,
} = loadEngine();

test('P-only leaves the analytic steady-state offset (med, Kc=2)', () => {
    // Closed-form: pv_ss = (bias + 2·Kc·SP/ ... ) — for med (bias 55,
    // SP 70, range 50, kproc 0.24), Kc=2 ⇒ ssErr = 15/1.96 ≈ 7.6531.
    const r = simulatePid(PID_PROC.med, 2, 0, 0);
    expect(r.ssErr).toBeCloseTo(15 / 1.96, 2);
    expect(r.overshoot).toBe(0);
});

// Pins the pid-basics "P only" (Sim 1) caption to the engine (#154,
// content-audit #45). The Education mini-sim exposes only the fast / med
// / slow chips — all low dead-time (dead÷τ ≈ 0.13) — so pure P cannot
// ring on them at any reachable gain; the caption must promise a
// tightening offset, not overshoot. Ringing under P alone needs the
// dead-time-dominant loop (vhigh, dead÷τ = 0.5), which lives only on the
// full tuner. Same root cause as content-audit #34, one surface further.
test('pure P cannot ring on the Sim 1 loops but rings on the dead-time loop (#154)', () => {
    for (const key of ['fast', 'med', 'slow']) {
        for (const Kc of [10, 20]) {                 // 20 = Sim 1 slider max
            const r = simulatePid(PID_PROC[key], Kc, 0, 0);
            expect(r.overshoot, `${key} Kc=${Kc} must not overshoot under pure P`).toBe(0);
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

// The page's PID_PRESETS, read from its source so a retune fails here.
function pagePresets() {
    const page = fs.readFileSync(
        path.join(__dirname, '..', 'html', 'simulators', 'pid-tuner.html'),
        'utf8',
    );
    const out = {};
    for (const m of page.matchAll(/^\s*(\w+):\s*\{\s*kc:\s*([\d.]+),\s*ki:\s*([\d.]+),\s*kd:\s*([\d.]+)\s*\}/gm)) {
        out[m[1]] = { kc: Number(m[2]), ki: Number(m[3]), kd: Number(m[4]) };
    }
    return out;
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
    for (const key of ['med', 'vhigh']) {
        for (const seed of SEEDS) {
            const L = makeLoop(key, { stop: 2, seed });
            let inside = 0;
            for (let i = 0; i < 20 * WIDTH; i++) {
                L.step();
                if (Math.abs(L.meas - L.sp) <= 0.1 + 1e-9) inside++;
            }
            // measured 94.4–97.3 % (med), 91.8–95.0 % (vhigh)
            expect(inside / (20 * WIDTH), `${key}, seed ${seed}`).toBeGreaterThan(0.5);
        }
    }
});

test('noise: an unstable tuning hunts on its own at Typical', () => {
    const railsWithin = (L, n) => {
        for (let i = 0; i < n; i++) {
            L.step();
            if (L.u <= 0 || L.u >= 100) return true;
        }
        return false;
    };
    for (const seed of SEEDS) {
        // measured 0.13–0.19 widths
        expect(railsWithin(makeLoop('vhigh', { kc: 14, rep: 4, stop: 2, seed, prefill: false }), WIDTH),
            `vhigh Too Hot, seed ${seed}`).toBe(true);
        // measured 0.15–0.26 widths
        expect(railsWithin(makeLoop('vhigh', { kc: 20, rep: 0, stop: 2, seed, prefill: false }), WIDTH),
            `vhigh Kc 20 reset 0, seed ${seed}`).toBe(true);
    }
});

test('noise: at Perfect an unstable tuning sits still until disturbed', () => {
    const proc = PID_PROC.vhigh;
    const L = makeLoop('vhigh', { kc: 14, rep: 4, stop: 0, prefill: false });
    for (let i = 0; i < 2 * WIDTH; i++) {
        L.step();
        expect(Math.abs(L.pv - proc.sp)).toBeLessThan(1e-9);
    }
    L.loadPct = 10;
    let railed = false;
    for (let i = 0; i < WIDTH && !railed; i++) {
        L.step();
        railed = L.u <= 0 || L.u >= 100;
    }
    expect(railed, 'after Add load the output reaches a limit within one width (measured 0.07)').toBe(true);
});

test('noise: at Rough the loop chases the reading and moves the real process', () => {
    const swing = (key, stop, seed) => {
        const L = makeLoop(key, { stop, seed });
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

test('braking is judged on the reading: noise trips the pause once rate is turned up, most on the fan, least on the radiator', () => {
    // Pins the tuner's modelling note. Decent PI, Add load, six widths.
    const paused = (key, frac, stop, seed) => {
        const L = makeLoop(key, { rate: frac * PID_DMAX[key], stop, seed });
        L.gatePaused = 0;
        L.loadPct = 10;
        for (let i = 0; i < 6 * WIDTH; i++) L.step();
        return L.gatePaused;
    };
    for (const seed of SEEDS) {
        // A fifth of each rate slider: the reading rule pauses on every
        // scene (measured fast 1,322–1,387; med 64–86; vhigh 72–110; slow
        // 3–8, the thin margin). A rule moved onto the true process reads
        // 0 on med, slow and vhigh here.
        for (const key of Object.keys(PID_PROC)) {
            expect(paused(key, 0.2, 2, seed), `${key} at 0.2 × rate, seed ${seed}`).toBeGreaterThan(0);
        }
        // Half of each slider: most on the fan, least on the radiator
        // (measured fast 1,400–1,447; med 68–113; vhigh 79–125; slow 3–9).
        const c = {};
        for (const key of Object.keys(PID_PROC)) c[key] = paused(key, 0.5, 2, seed);
        expect(c.fast, `seed ${seed}`).toBeGreaterThan(Math.max(c.med, c.vhigh));
        expect(c.slow, `seed ${seed}`).toBeLessThan(Math.min(c.med, c.vhigh));
    }
    // With a perfect sensor nothing pauses: the counts above are the noise.
    for (const key of Object.keys(PID_PROC)) {
        for (const frac of [0.2, 0.5]) expect(paused(key, frac, 0, 1), `${key} Perfect ${frac}`).toBe(0);
    }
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

    // On the real loop: med, Decent PI, Perfect, after the prefill.
    let L = makeLoop('med');
    L.loadPct = 10;
    r = runSince(L, proc, WIDTH).read();
    expect(r.state).toBe('back');
    expect(fmtDur(r.sec)).toBe('6:01 min');
    expect(r.peak.toFixed(2)).toBe('1.08');

    L = makeLoop('med');
    L.sp = proc.sp + 0.1 * (proc.sp - proc.bias);       // one Raise setpoint
    r = runSince(L, proc, WIDTH).read();
    expect(r.state).toBe('back');
    expect(fmtDur(r.sec)).toBe('3:23 min');
    expect(r.peak.toFixed(2)).toBe('1.50');
});

// ── The per-equipment tunings and the settling rule (the tuner only) ──
// Each equipment has its own four tunings (pidPresets) and its own reset
// range (PID_RESET), worked out by one rule from that scene's model; the
// tuner's Step-from-rest settling time goes through pidSettleHeld. The
// page reads all of these from the engine, so these tests pin what the
// reader is given. pid-basics.html reads none of them.

// The sixteen tunings, as pidPresets gives them: gain / reset (rep/min) /
// rate (min). Decent PI is the bump-test rule fed the scene's own model;
// Sluggish is a quarter of that gain and reset, Aggressive twice both,
// Too Hot four times the gain and eight times the reset, each rounded once
// to the slider's steps after the multiplying.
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

// The same step as simulatePid's, carried on to five windows by
// createPidLoop from rest (no noise, no load): does the process stay inside
// the ±2 % band from the sample simulatePid named to the end?
function keepsSettled(key, kc, rep, rate, settled) {
    const proc = PID_PROC[key];
    const L = createPidLoop(proc);
    L.Kc = kc; L.rep = rep; L.rate = rate;
    const band = 0.02 * Math.abs(proc.sp - proc.bias);
    const from = Math.round(settled / L.dt);
    for (let k = 0; k <= 5 * WIDTH; k++) {
        if (k >= from && Math.abs(L.pv - proc.sp) > band) return false;
        L.step();
    }
    return true;
}

test('the settling read-out shows a time exactly when the loop keeps it', () => {
    const held = (key, kc, rep, rate) => {
        const sim = simulatePid(PID_PROC[key], kc, rep, rate);
        return { sim, held: pidSettleHeld(sim, PID_PROC[key], kc, rep, rate) };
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
    // Not covered, and stated in codebase-issues #370: with rate above zero
    // a swing can start after the run-on. The reheat coil at 3 / 7 / 0.25
    // shows "2:56 min", then from the third window on holds a swing at
    // about one and a half times the band.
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
    // PID Basics loads the same engine and reads none of the tuner's names.
    const basics = fs.readFileSync(path.join(__dirname, '..', 'html', 'education', 'pid-basics.html'), 'utf8');
    expect(basics).not.toMatch(/\b(PID_RESET|pidStartRule|PID_PRESET_MULT|PID_GAIN_STEP|pidPresets|pidSettleHeld)\b/);
});

// ── Prose pins ────────────────────────────────────────────────────────
// Each test below pins one sentence the tuner (Loop Speed Reference, the
// dead ÷ τ note, the Step-from-rest note) or education/duct-static-
// control.html prints about the running loop. The presets are read from
// the page, not copied here, so retuning a preset or PID_PROC.fast
// (codebase-issues #340, the planned second pass) fails here first:
// re-true the sentences in the same change. That pass will key the
// presets per equipment; the regex in pagePresets() will need the new
// shape then.

test('the hottest preset is the one with the most gain', () => {
    const presets = pagePresets();
    expect(Object.keys(presets).length, 'preset rows found').toBeGreaterThanOrEqual(4);
    expect(presets.hot, 'PID_PRESETS.hot not found in pid-tuner.html').toBeTruthy();
    expect(Math.max(...Object.values(presets).map((p) => p.kc))).toBe(presets.hot.kc);
});

test('the duct-static scene rides out a load change on its hottest preset with a perfect sensor', () => {
    const { hot } = pagePresets();
    const proc = PID_PROC.fast;
    for (const load of [10, -10]) {
        const L = makeLoop('fast', { kc: hot.kc, rep: hot.ki, rate: hot.kd });
        L.loadPct = load;
        let crossings = 0, sign = 0;
        const s = runSince(L, proc, WIDTH, (pv) => {
            const d = pv - L.sp;
            const sg = Math.abs(d) < 1e-9 ? 0 : Math.sign(d);
            if (sg && sign && sg !== sign) crossings++;
            if (sg) sign = sg;
        });
        expect(crossings, `load ${load}: the true PV never crosses setpoint`).toBe(0);   // measured 0
        expect(s.read().state, `load ${load}: back inside within one width`).toBe('back');  // measured 5 s
    }
});

// The overshoot of one setpoint nudge, as % of the nudge, over three widths.
function nudgeOvershoot(key, p, dir, stop = 0, seed = 1) {
    const proc = PID_PROC[key];
    const L = makeLoop(key, { kc: p.kc, rep: p.ki, rate: p.kd, stop, seed });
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

test('a setpoint nudge shows what the hottest preset costs on the duct-static scene, and Decent PI does not overshoot', () => {
    const { hot, decent } = pagePresets();
    for (const dir of [1, -1]) {
        // measured 22.2 % (raise) and 35.9 % (lower)
        expect(nudgeOvershoot('fast', hot, dir), `Too Hot, dir ${dir}`).toBeGreaterThan(20);
        // measured 0.00 both ways
        expect(nudgeOvershoot('fast', decent, dir), `Decent PI, dir ${dir}`).toBeLessThan(0.05);
    }
});

test('at Typical noise the hottest preset works the fan\'s output several times harder than Decent PI', () => {
    const { hot, decent } = pagePresets();
    const outSwing = (p, seed) => {
        const L = makeLoop('fast', { kc: p.kc, rep: p.ki, rate: p.kd, stop: 2, seed });
        let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < 4 * WIDTH; i++) {
            L.step();
            if (i >= WIDTH) { lo = Math.min(lo, L.u); hi = Math.max(hi, L.u); }
        }
        return hi - lo;
    };
    for (const seed of SEEDS) {
        // "Several" read as at least 3×; measured 7.4–11.0 over the seeds.
        expect(outSwing(hot, seed) / outSwing(decent, seed), `seed ${seed}`).toBeGreaterThanOrEqual(3);
    }
});

test('the reheat coil hunts at Typical once the gain is cranked, and a nudge then overshoots and won\'t settle', () => {
    const proc = PID_PROC.vhigh;
    for (const seed of SEEDS) {
        const L = makeLoop('vhigh', { kc: 20, rep: 0.5, stop: 2, seed, prefill: false });
        let railed = false;
        for (let i = 0; i < WIDTH && !railed; i++) {
            L.step();
            railed = L.u <= 0 || L.u >= 100;
        }
        expect(railed, `seed ${seed}: the output reaches a limit within one width`).toBe(true);  // 0.15–0.24
    }
    // Perfect, Raise setpoint: overshoots, and never settles over three widths.
    expect(nudgeOvershoot('vhigh', { kc: 20, ki: 0.5, kd: 0 }, 1)).toBeGreaterThan(20);   // measured 175.3 %
    const L = makeLoop('vhigh', { kc: 20, rep: 0.5 });
    L.sp = proc.sp + 0.1 * (proc.sp - proc.bias);
    runSince(L, proc, 3 * WIDTH, (pv, s) => {
        expect(['outside', 'inside']).toContain(s.read().state);
    });
});

test('with reset off the well-behaved buckets only get partway: a nudge rings at the top of the gain slider but settles with a perfect sensor', () => {
    // "With reset off" is load-bearing: on the radiator, top gain with
    // Decent PI's reset (0.5) keeps hunting after a nudge even with a
    // perfect sensor (measured: still swinging about 0.72 °F peak to peak
    // six widths on), which the sentence must not deny.
    const R = makeLoop('slow', { kc: 20, rep: 0.5 });
    R.sp = PID_PROC.slow.sp + 0.1 * (PID_PROC.slow.sp - PID_PROC.slow.bias);
    expect(runSince(R, PID_PROC.slow, 3 * WIDTH).read().state, 'slow, reset 0.5: not settled').not.toBe('back');
    for (const key of ['fast', 'med', 'slow']) {
        const proc = PID_PROC[key];
        // measured 33.8 % / 38.0 % / 38.3 %
        expect(nudgeOvershoot(key, { kc: 20, ki: 0, kd: 0 }, 1), key).toBeGreaterThan(20);
        const L = makeLoop(key, { kc: 20, rep: 0 });
        L.sp = proc.sp + 0.1 * (proc.sp - proc.bias);
        // measured back after 15 s / 1:56 min / 31:04 min
        expect(runSince(L, proc, WIDTH).read().state, `${key}: back inside within one width`).toBe('back');
    }
});

test('a small change can overshoot more than the step from rest', () => {
    // The Step-from-rest note: a nudge holds the output at its limit for
    // less time than the step from rest, or not at all, so the same tuning
    // can overshoot more on the trend.
    const presets = pagePresets();
    const { aggr, hot } = presets;
    const vAggr = nudgeOvershoot('vhigh', aggr, 1);                 // measured 162.2 %
    expect(vAggr).toBeGreaterThan(simulatePid(PID_PROC.vhigh, aggr.kc, aggr.ki, aggr.kd).overshoot);  // 19.5 %
    const mHot = nudgeOvershoot('med', hot, 1);                     // measured 34.2 %
    expect(mHot).toBeGreaterThan(simulatePid(PID_PROC.med, hot.kc, hot.ki, hot.kd).overshoot);       // 0.8 %

    // Samples at 0 % or 100 % over one chart width: the step from rest
    // against a Raise-setpoint nudge from a settled loop, perfect sensor.
    // Measured (rest / nudge): Too Hot fast 47 / 10, med 45 / 10, slow
    // 283 / 257, vhigh 398 / 365; Aggressive fast 28 / 0, med 27 / 0,
    // slow 62 / 20, vhigh 53 / 14; Sluggish and Decent PI 0 / 0.
    const atLimit = (u) => u <= 0 || u >= 100;
    for (const key of Object.keys(PID_PROC)) {
        const proc = PID_PROC[key];
        for (const name of ['sluggish', 'decent', 'aggr', 'hot']) {
            const p = presets[name];
            const r = simulatePid(proc, p.kc, p.ki, p.kd);
            let rest = 0;
            for (let i = 0; i < WIDTH; i++) if (atLimit(r.u[i])) rest++;
            const L = makeLoop(key, { kc: p.kc, rep: p.ki, rate: p.kd });
            L.sp = proc.sp + 0.1 * (proc.sp - proc.bias);
            let nudge = 0;
            for (let i = 0; i < WIDTH; i++) { L.step(); if (atLimit(L.u)) nudge++; }
            expect(nudge, `${key} ${name}: the nudge holds the output at a limit no longer`).toBeLessThanOrEqual(rest);
            if (name === 'aggr' || name === 'hot') {
                expect(nudge, `${key} ${name}: and for less time`).toBeLessThan(rest);
            }
        }
    }
});
