// ──────────────────────────────────────────────────────────────────────
// pid-engine.js — shared PID simulation core: the step-response simulation
// and the Step-from-rest read-out both PID pages print through, the tuner's
// continuous stepping loop, its since-the-last-change readout, its
// per-equipment sensor-noise table, and its per-equipment tunings and reset
// range
//
// Loaded as a *classic* script (no type="module") on purpose: each page's
// logic lives in an IIFE-wrapped inline <script>, and an IIFE's bindings
// can't be reached from outside it — so the engine exposes its API as plain
// globals (PID_PROC, simulatePid, createPidLoop …), not as ES-module
// exports. Any page that wants the simulator just adds
//
//     <script src="/scripts/pid-engine.js"></script>
//
// before its own inline <script>. The 11ty build templates the HTML chrome
// and copies this file through unchanged; the browser loads it directly,
// nothing transpiles or bundles.
//
// What lives here: the toy process model + the discrete-time stepping + the
// canonical-parameter interface (gain, repeats/min, minutes), plus pieces
// that both PID surfaces need but that don't belong on a single page: three
// pure helpers (PID_DMAX, fmtDur, pidSettleText) and the Step-from-rest
// read-out (pidStepRead), whose run-on past simulatePid's window steps a
// createPidLoop.
// Beside simulatePid sit the pieces only the tuner
// (simulators/pid-tuner.html) uses, that run-on aside, kept here because
// they are pure, the vm-loaded engine spec can test them, and createPidLoop
// must stay in lockstep with simulatePid: the stepping loop (createPidLoop),
// the since-the-last-change readout (createPidSince), the sensor-noise table
// (PID_NOISE, PID_NOISE_STOPS, pidNoiseSpec), a seedable random source
// (pidRandom), and the per-equipment tunings with their rule (PID_RESET,
// pidStartRule, PID_PRESET_MULT, PID_GAIN_STEP, pidPresets). What does NOT
// live here: anything that touches the DOM or the units toggle — slider
// wiring, the canvas drawing, the unit-aware readout formatting. Canvas
// drawing lives in /scripts/pid-chart.js (the step-response chart),
// /scripts/pid-strip.js (the tuner's trend) and /scripts/pid-day.js (the
// tuner's day trend); per-page slider/preset glue stays on the page that
// hosts the sim (today: simulators/pid-tuner.html and
// education/pid-basics.html).
//
// The model is a first-order lag plus dead time driven by a PID controller
// working on error as a % of the loop's nominal span — so the gain means the
// same thing across every process preset. It exists for intuition, not for
// tuning a real loop.
// ──────────────────────────────────────────────────────────────────────

'use strict';

// Process-model presets — the "plant", independent of any controller tuning.
//         lag(s)  dead(s)  window(s)   SP    rest  span   process gain (Δunits per %out)   decimals
const PID_PROC = {
    fast:  { tau: 8,   dead: 1,  win: 80,   sp: 1.5, bias: 0,  range: 5,  kproc: 1.6 * 1.5 / 100, dec: 2 },
    med:   { tau: 45,  dead: 6,  win: 480,  sp: 70,  bias: 55, range: 50, kproc: 1.6 * 15  / 100, dec: 1 },
    slow:  { tau: 240, dead: 30, win: 2400, sp: 72,  bias: 65, range: 20, kproc: 1.6 * 7   / 100, dec: 1 },
    // Dead-time-dominant loop: dead ÷ τ ≈ 0.5, where transport delay
    // starts to bite. Unlike the three buckets above (all under ~0.2),
    // this one rings as gain climbs and goes unstable past the ultimate
    // gain (Kc ≈ 8 here), so the "too much P" lesson the cheat-sheet
    // describes is actually reachable on the slider. ux-audit #6.
    vhigh: { tau: 40,  dead: 20, win: 600,  sp: 70,  bias: 55, range: 50, kproc: 1.6 * 15  / 100, dec: 1 },
};

// Rate-slider max (minutes) per process speed: useful derivative time scales
// with the loop's time constant, so a static range can't serve fast and slow
// loops both — a 30 s rate is plenty on a 45 s loop and a rounding error on
// a 4 min one. (Gain needs no such re-ranging. Reset does, in the full tuner
// only: see PID_RESET below.) Both the full tuner and the Education mini-sims
// read from this table.
const PID_DMAX = { fast: 0.15, med: 0.5, slow: 2.0, vhigh: 0.5 };

// Reset-slider range (repeats/min) per process speed, the PID_DMAX pattern
// applied to reset: a useful integral time scales with the loop's time
// constant, so one range cannot serve a fan and a radiator. Each top is
// about ten repeats per time constant. Only the full tuner reads this
// table; the Education mini-sims keep their own fixed reset slider.
const PID_RESET = {
    fast:  { max: 75,  step: 0.5  },
    med:   { max: 15,  step: 0.05 },
    slow:  { max: 2.5, step: 0.01 },
    vhigh: { max: 15,  step: 0.1  },
};

// The tuner's bump-test rule: SIMC PI with the closed-loop time set to three
// dead times. K is the process gain in % of span per % of output; tau and
// dead share any one time unit, and ti comes back in that unit.
function pidStartRule(K, tau, dead) {
    const lam = 3 * dead;
    return { kc: (1 / K) * tau / (dead + lam), ti: Math.min(tau, 4 * (dead + lam)) };
}

// The tuner's four named tunings, as [gain x, reset x] of the rule's answer
// for the scene's own model. They are positions on a model, worked out by a
// rule; they are not field values.
const PID_PRESET_MULT = { sluggish: [0.25, 0.25], decent: [1, 1], aggr: [2, 2], hot: [4, 8] };
const PID_GAIN_STEP = 0.1;

function pidPresets(key) {
    const p = PID_PROC[key];
    const d = pidStartRule(p.kproc * 100 / p.range, p.tau / 60, p.dead / 60);   // ti in minutes
    const snap = (v, step) => Number((Math.round(v / step + 1e-9) * step).toFixed(6));
    const out = {};
    for (const name of Object.keys(PID_PRESET_MULT)) {
        const m = PID_PRESET_MULT[name];
        out[name] = { kc: snap(d.kc * m[0], PID_GAIN_STEP), rep: snap(m[1] / d.ti, PID_RESET[key].step), rate: 0 };
    }
    return out;
}

// True when an exact cycle of the step from rest includes a sample
// outside the band. False for an in-band cycle or an inconclusive search.
// The limit is a cost dial: both pages run pidStepRead on every move of a
// tuning slider, and it asks here wherever a step would otherwise read
// 'much' and the PI proof has not marked it first. A smaller limit can only
// answer false where a larger one answers true.
function pidNeverByCycle(proc, Kc, rep, rate, probe) {
    const limit = 49152;
    const { win, tau, dead, sp, bias, range, kproc } = proc;
    const dt = win / 600;
    const delay = Math.max(0, Math.round(dead / dt));
    if (delay < 1 || !Number.isFinite(bias)) return false;
    const band = 0.02 * Math.abs(sp - bias);
    const q = new Float64Array(delay);
    const saved = new Float64Array(delay);
    let head = 0, pv = bias, prev = bias, iOut = 0;
    let start = 0, x = pv, y = prev, z = iOut, lastOut = Math.abs(pv - sp) > band ? 0 : -1;
    for (let n = 1; n <= limit; n++) {
        const e = (sp - pv) / range * 100;
        const P = Kc * e;
        const D = -Kc * (rate * 60) * (pv - prev) / dt / range * 100;
        const u = Math.max(0, Math.min(100, P + iOut + D));
        const intoRail = (u >= 100 && e > 0) || (u <= 0 && e < 0);
        const braking = D * e < 0 && Math.abs(D) > 2;
        if (!intoRail && !braking) iOut += Kc * (rep / 60) * e * dt;
        const uEff = q[head];
        q[head] = u;
        if (++head === delay) head = 0;
        prev = pv;
        pv = pv + dt * (-(pv - bias) + kproc * (uEff - 0)) / tau;
        if (typeof probe === 'function') probe(n, pv, u);
        if (!Number.isFinite(pv)) return false;
        if (Math.abs(pv - sp) > band) lastOut = n;
        if (Object.is(pv, x) && Object.is(prev, y) && Object.is(iOut, z)) {
            let j = 0;
            while (j < delay && Object.is(q[(head + j) % delay], saved[j])) j++;
            if (j === delay) return lastOut >= start;
        }
        if ((n & (n - 1)) === 0) {
            start = n;
            x = pv;
            y = prev;
            z = iOut;
            for (let j = 0; j < delay; j++) saved[j] = q[(head + j) % delay];
        }
    }
    return false;
}

// These are the rows the argument was checked on, not a second source
// for PID_PROC. A row that differs gets no proof.
const PID_PROOF_ROWS = Object.freeze([
    Object.freeze({ tau: 8,   dead: 1,  win: 80,   sp: 1.5, bias: 0,  range: 5,  kproc: 1.6 * 1.5 / 100 }),
    Object.freeze({ tau: 45,  dead: 6,  win: 480,  sp: 70,  bias: 55, range: 50, kproc: 1.6 * 15  / 100 }),
    Object.freeze({ tau: 240, dead: 30, win: 2400, sp: 72,  bias: 65, range: 20, kproc: 1.6 * 7   / 100 }),
    Object.freeze({ tau: 40,  dead: 20, win: 600,  sp: 70,  bias: 55, range: 50, kproc: 1.6 * 15  / 100 }),
]);

// True when the PI proof rules out staying inside the band from some
// sample on. False when the proof does not apply or is inconclusive.
function pidNeverByProof(proc, Kc, rep) {
    if (!PID_PROOF_ROWS.some(row => Object.keys(row).every(field => row[field] === proc[field]))) return false;
    const p = proc;
    const dt = p.win / 600, d = Math.round(p.dead / dt);
    const b = dt / p.tau, a = 1 - b;
    const g = Kc * p.kproc * 100 / p.range, h = g * (rep / 60) * dt;
    if (!(0.016 < b && b < 0.026 && 0 < g && g < 12 && 0 < h && h < 2.5
        && h < 0.26 * g && d >= 1 && d <= 20)) return false;

    // Sum the commands preceding an in-band rail hit, accounting for
    // the same error in the proportional term and the integral update.
    function excludesRails(b, g, h) {
        let cost = 0;
        for (let j = 1; j <= 16; j++) {
            cost += Math.abs(j * h - g);
            const change = b * ((j + 1) * (37.5 - 1.251) - 1.251 * (j * g + cost));
            if (change > 2.51) return true;
        }
        return false;
    }

    // Newton iteration only proposes weights. Check every coefficient of
    // W(next) - (x + iy) W(current) independently below.
    function weights(a, b, g, h, d) {
        const r = new Float64Array(d + 1);
        const s = new Float64Array(d + 1);
        r[0] = b;
        function equation(x, y) {
            const den = x * x + y * y;
            for (let j = 1; j <= d; j++) {
                r[j] = (r[j - 1] * x + s[j - 1] * y) / den;
                s[j] = (s[j - 1] * x - r[j - 1] * y) / den;
            }
            const t = x - 1;
            const m = (r[d] * t + s[d] * y) / (t * t + y * y);
            const n = (s[d] * t - r[d] * y) / (t * t + y * y);
            return [x - a + g * r[d] + h * m, y + g * s[d] + h * n, m, n];
        }
        let x = 1, y = 1.3 / d;
        for (let j = 0; j < 12; j++) {
            const [u, v] = equation(x, y);
            const [p, q] = equation(x + 1e-7, y);
            const l = (p - u) * 1e7, k = (q - v) * 1e7;
            x -= (u * l + v * k) / (l * l + k * k);
            y -= (v * l - u * k) / (l * l + k * k);
        }
        const [u, v, m, n] = equation(x, y);
        const small = value => Math.abs(value) < 1e-10;
        if (!(Math.abs(x) <= 2 && Math.abs(y) <= 2 && x * x + y * y > 1.001
            && Math.abs(m) <= 1 && Math.abs(n) <= 1 && small(u) && small(v)
            && small((x - 1) * m - y * n - r[d])
            && small((x - 1) * n + y * m - s[d]))) return null;
        for (let j = 1; j <= d; j++) {
            if (!(Math.abs(r[j]) <= 1 && Math.abs(s[j]) <= 1
                && small(x * r[j] - y * s[j] - r[j - 1])
                && small(x * s[j] + y * r[j] - s[j - 1]))) return null;
        }
        return { r, s, m, n };
    }

    // Bound Z(next) - g X(current) after a hypothetical last rail hit.
    // The newest command in the next queue is exactly the specified rail.
    function excludesLast(a, b, g, d, { r, s, m, n }, rail) {
        const sign = Math.sign(rail);
        const C = g / a;
        for (let j = 0; j <= 20; j++) {
            const k = j / 20;
            const F = (C * m + 1 - k) / n;
            if (!(C <= 12 && Math.abs(F) <= 100
                && Math.abs(C * a - g) < 1e-10
                && Math.abs(k - C * m + F * n - 1) < 1e-10)) continue;
            let bound = k * Math.abs(rail);
            for (let i = 0; i <= d; i++) {
                const c = sign * (C * r[i] - F * s[i]);
                bound += i === d ? c * rail : Math.max(c * 37.5, -c * 62.5);
            }
            if (bound < Math.abs(rail) - 0.2) return true;
        }
        return false;
    }

    if (!(Kc > 0 && rep > 0 && excludesRails(b, g, h))) return false;
    const w = weights(a, b, g, h, d);
    if (!w) return false;
    let initial = 1 + w.m;
    for (let j = 1; j <= d; j++) initial += w.r[j];
    return Math.abs(initial) > 0.01 && excludesLast(a, b, g, d, w, 37.5) && excludesLast(a, b, g, d, w, -62.5);
}

// True means samples outside the band without end. False means neither
// argument established that result (docs/pid-never-settles.md).
function pidNeverSettles(proc, Kc, rep, rate) {
    return (rate === 0 && pidNeverByProof(proc, Kc, rep)) ||
        pidNeverByCycle(proc, Kc, rep, rate);
}

// The Step-from-rest read-out both PID pages show (the page's rule): the
// settling time in one of four forms, whether the step has come to rest,
// and the error it rests at. One run from rest with no noise and no load
// (createPidLoop, which reproduces simulatePid): simulatePid's window and
// ten more, 600 samples each.
// Returns { settle, sec, atRest, err }:
//   settle 'time'  — simulatePid's `settled`, kept: inside the ±2 % band at
//                    every sample after the window. sec is that time in
//                    seconds; null for every other form.
//          'never' — one of two things. Gain or Reset is 0: without
//                    reset the loop can only come to rest short of
//                    setpoint, by step ÷ (1 + gain × process gain),
//                    outside the band at every gain the slider reaches;
//                    it may instead keep swinging (the reheat coil
//                    does), and no position searched settles. At Gain 0
//                    the output never moves. Or the read would be
//                    'much' and pidNeverSettles returns true: the step
//                    has samples outside the band without end
//                    (docs/pid-never-settles.md).
//          'later' — back inside the band before the run's last window
//                    begins, and inside to the run's end.
//          'much'  — otherwise: outside the band when the run's last
//                    window begins, or in it, and pidNeverSettles
//                    cannot say.
//   atRest — PV moves by no more than a quarter of the band from the end of
//            simulatePid's window to the end of the run, and gets no
//            further from setpoint in the run's last window than in the
//            first window after simulatePid's.
//   err    — SP − PV at the end of the run, the error the step rests at
//            when atRest.
// Apart from a 'never' from pidNeverSettles, this reads only what it runs.
// With Rate above zero a swing inside the band through the run can grow
// afterwards: a 'time' or a 'later' can leave the band after it, and a step
// read atRest can go on to swing inside the band. A 'much' may never settle.
// The engine spec pins a tuning on each side of these edges.
function pidStepRead(sim, proc, Kc, rep, rate) {
    const L = createPidLoop(proc);
    L.Kc = Kc; L.rep = rep; L.rate = rate;
    const W = 600, last = 11 * W;
    const band = 0.02 * Math.abs(sim.step);
    let lastOut = -1, lo = Infinity, hi = -Infinity, first = 0, end = 0;
    for (let i = 0; i <= last; i++) {
        const a = Math.abs(L.pv - proc.sp);
        if (a > band) lastOut = i;
        if (i >= W) { if (L.pv < lo) lo = L.pv; if (L.pv > hi) hi = L.pv; }
        if (i > W && i <= 2 * W && a > first) first = a;     // the run's first window after simulatePid's
        if (i > 10 * W && a > end) end = a;                  // the run's last window
        if (i === last) break;
        L.step();
    }
    let settle;
    if (sim.settled !== null && lastOut <= W) settle = 'time';
    else if (Kc === 0 || rep === 0) settle = 'never';
    else if (lastOut < 10 * W) settle = 'later';
    else settle = pidNeverSettles(proc, Kc, rep, rate) ? 'never' : 'much';
    return {
        settle,
        sec: settle === 'time' ? sim.settled : null,
        atRest: hi - lo <= 0.25 * band && end <= first,
        err: proc.sp - L.pv,
    };
}

// The settling read-out's words for a pidStepRead result: the time, "> " or
// ">> " before the window's length (win, seconds), or "never". With
// `spoken` the signs are words, for a screen reader.
function pidSettleText(read, win, spoken) {
    if (read.settle === 'time') return fmtDur(read.sec);
    if (read.settle === 'never') return 'never';
    const much = read.settle === 'much';
    return (spoken ? (much ? 'much more than ' : 'more than ') : (much ? '>> ' : '> ')) + fmtDur(win);
}

// Run one step-response simulation (the PID Basics mini-sims' chart and
// the tuner's Step-from-rest figures).
//   proc — an entry from PID_PROC (or anything with the same shape)
//   Kc   — controller gain
//   rep  — integral action, repeats per minute (0 = integral off)
//   rate — derivative time, minutes (0 = derivative off)
// Returns the time/PV traces plus the derived metrics the UI shows:
//   { t, pv, sp, bias, win, dec, u, uEff, step, overshoot, ssErr, settled }
// where `settled` is the ±2 % settling time in seconds, or null if it never
// settles within the window, and `step` is the setpoint − resting-PV change.
// `u` is the commanded controller output (0–100 %) at each sample — what an
// actuator moves to immediately; `uEff` is that same output after the dead-time
// delay, i.e. what actually reaches the plant (so a process visual can show the
// valve slam open on `u` while PV, driven by `uEff`, doesn't budge for `dead`
// seconds). Both arrays are aligned with `t`/`pv`. No caller reads these
// today; the tuner's picture is driven by createPidLoop. Kept so the
// result's shape is unchanged.
function simulatePid(proc, Kc, rep, rate) {
    const N    = 600;
    const dt   = proc.win / N;
    const Td   = rate * 60;                                  // derivative time, seconds
    const deadSteps = Math.max(0, Math.round(proc.dead / dt));
    const SP   = proc.sp;

    let pv = proc.bias, pvPrev = proc.bias, iAcc = 0;
    const deadQ = new Array(deadSteps).fill(0);
    const T = [], PV = [], U = [], UEFF = [];

    for (let k = 0; k <= N; k++) {
        T.push(k * dt);
        PV.push(pv);

        const e     = (SP - pv) / proc.range * 100;          // error, % of span
        const pTerm = Kc * e;
        const dTerm = -Kc * Td * ((pv - pvPrev) / dt) / proc.range * 100;   // derivative on measurement
        const iTerm = Kc * (rep / 60) * iAcc;
        const uRaw  = pTerm + iTerm + dTerm;
        const u     = Math.max(0, Math.min(100, uRaw));
        U.push(u);                                           // commanded output, this sample

        // Conditional integration (anti-windup): pause the integrator (a) at a
        // rail it's only pushing further into, and (b) while derivative action
        // is braking hard toward setpoint — otherwise the slower approach would
        // just wind the integral up to "cover" the brake, and adding D would
        // *add* overshoot once it releases instead of damping it. With Td = 0
        // (the default), dTerm is 0, so (b) never fires and this is the plain
        // rail-only anti-windup.
        const intoRail = (u >= 100 && e > 0) || (u <= 0 && e < 0);
        const braking  = dTerm * e < 0 && Math.abs(dTerm) > 2;
        if (!intoRail && !braking) iAcc += e * dt;

        deadQ.push(u);
        const uEff = deadQ.shift();
        UEFF.push(uEff);                                     // output reaching the plant after dead time

        pvPrev = pv;
        pv = pv + dt * (-(pv - proc.bias) + proc.kproc * uEff) / proc.tau;
    }

    // ── derived metrics ──
    const step = SP - proc.bias;
    let maxPv = -Infinity;
    for (const v of PV) if (v > maxPv) maxPv = v;
    const overshoot = step === 0 ? 0 : Math.max(0, (maxPv - SP) / step * 100);
    const ssErr = SP - PV[PV.length - 1];
    const bandTol = 0.02 * Math.abs(step);
    let lastOut = 0;
    for (let i = 0; i < PV.length; i++) if (Math.abs(PV[i] - SP) > bandTol) lastOut = i;
    const settled = lastOut >= PV.length - 1 ? null : T[lastOut + 1];

    return {
        t: T, pv: PV, sp: SP, bias: proc.bias, win: proc.win, dec: proc.dec,
        u: U, uEff: UEFF, step, overshoot, ssErr, settled,
    };
}

// Format a duration in seconds for one of the PID readouts. Switches to
// minutes-and-seconds past 100 s so a 4-minute settling time reads as
// "4:23 min" rather than "263 s". Pure helper, no DOM / no Units.
// Rounds FIRST, then splits: splitting first printed 119.6 s as "1:60 min"
// (codebase-issues #370). Over every value simulatePid can feed it the
// two orders agree, so the PID Basics strings cannot change
// (tests/pid-engine.spec.js pins that). No hours form: a long session
// reads "134:20 min".
function fmtDur(sec) {
    const r = Math.round(sec);
    if (r < 100) return r + ' s';
    const m = Math.floor(r / 60), s = r - m * 60;
    return s ? `${m}:${String(s).padStart(2, '0')} min` : `${m} min`;
}

// ── Sensor noise (the tuner only) ─────────────────────────────────────
// Per-equipment noise in the reading the controller acts on, in the
// scene's canonical unit. Each row: `typ` is the Typical (middle) stop's
// standard deviation and `rough` the far end's; Clean is typ/2 and Noisy
// (typ + rough)/2. `tauN` (s) is the first-order lag the white noise runs
// through — the sensor's own smoothing, so duct static is quick fuzz and
// the temperatures wander. `q` is the input step every reading lands on
// above Perfect. `cap` bounds the noise so the owner's own limits for
// what a healthy loop shows hold by construction (bound = clamp + q/2):
//   fast  — typical inside ±0.1 in. w.c., nothing reaches ±0.5;
//   med   — no stop past ±1 °F;  vhigh — nothing reaches ±3 °F;
//   slow  — well inside his ±1 °F in the zone (at most ±0.5).
// The figures are judgement anchored on published sensor and controller
// data (no source measures this noise directly), cut back where his
// figures demand: med rough 0.5 → 0.2, slow rough 0.3 → 0.1, vhigh
// typical 0.15 → 0.1 and rough 1.0 → 0.5. tests/pid-engine.spec.js pins
// the limits.
const PID_NOISE = {
    fast:  { typ: 0.015, rough: 0.05, tauN: 1,   q: 0.005, cap: 0.25 },   // in. w.c.
    med:   { typ: 0.1,   rough: 0.2,  tauN: 60,  q: 0.1,   cap: 0.9  },   // °F
    slow:  { typ: 0.05,  rough: 0.1,  tauN: 420, q: 0.1,   cap: 0.45 },   // °F
    vhigh: { typ: 0.1,   rough: 0.5,  tauN: 60,  q: 0.1,   cap: 2.5  },   // °F
};
const PID_NOISE_STOPS = ['perfect', 'clean', 'typical', 'noisy', 'rough'];

// The noise at one stop of the adjuster: null at stop 0 (Perfect — no
// noise and no quantization), otherwise { sd, tauN, q, clamp }. Throws on
// an unknown equipment key or a stop that is not an integer 0–4.
function pidNoiseSpec(key, stop) {
    const row = Object.prototype.hasOwnProperty.call(PID_NOISE, key) ? PID_NOISE[key] : null;
    if (!row) throw new Error('pidNoiseSpec: unknown equipment "' + key + '"');
    if (!(Number.isInteger(stop) && stop >= 0 && stop < PID_NOISE_STOPS.length)) {
        throw new Error('pidNoiseSpec: stop must be an integer 0–4, got ' + stop);
    }
    if (stop === 0) return null;
    const sd = [0, row.typ / 2, row.typ, (row.typ + row.rough) / 2, row.rough][stop];
    return { sd, tauN: row.tauN, q: row.q, clamp: Math.min(5 * sd, row.cap) };
}

// A small seedable random source (mulberry32): returns a function giving
// values in [0, 1), the same sequence for the same seed, so a test can
// reproduce a noisy run exactly. The page seeds it once from Date.now().
function pidRandom(seed) {
    let a = seed >>> 0;
    return function () {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// ── The continuous stepping loop (the tuner, and the settling run-on) ──
// The same plant and controller arithmetic as simulatePid, one sample at a
// time, with state that persists: a movable setpoint, a load, and sensor
// noise. Bound to one proc (its dt and dead-time queues depend on it); an
// equipment change makes a new loop. The tuner runs it live; pidStepRead
// runs it from rest past simulatePid's window, on both PID pages.
//
//   createPidLoop(proc, { random? }) → loop
//     read:  dt (= proc.win/600), n (samples stepped), pv (true process),
//            meas (the reading), u (commanded output), uEff (output after
//            the dead time), gatePaused (samples the braking test paused)
//     write: Kc, rep (repeats/min), rate (min), sp, loadPct (extra output %
//            the load needs; one Add load press = +10)
//     loop.setNoise(spec | null)  spec from pidNoiseSpec; resets the noise
//     loop.settleAt(sp)           equilibrium at sp under the current load
//     loop.step()                 one sample
//
// Differences from simulatePid, each on purpose:
//   - the integral is kept as an output contribution (iOut), so a gain
//     change mid-run does not bump the output;
//   - the reading carries lagged, clamped, quantized noise;
//   - the anti-windup braking test reads the controller's own reading, as
//     a real controller must (with noise and rate turned up, the noise
//     itself trips it part of the time — the tuner's modelling note says
//     so);
//   - a load change reaches the process through the same dead time as the
//     output.
// From rest with no noise and no load it reproduces simulatePid's pv, u
// and uEff to within 1e-6 (tests/pid-engine.spec.js pins it).
function createPidLoop(proc, opts) {
    opts = opts || {};
    const random = typeof opts.random === 'function' ? opts.random : Math.random;
    const dt = proc.win / 600;
    const deadSteps = Math.max(0, Math.round(proc.dead / dt));
    let spec = null;
    let nz = 0;
    let iOut = 0;
    let pvPrev = proc.bias, measPrev = proc.bias;
    const uQ = new Array(deadSteps).fill(0);
    const lQ = new Array(deadSteps).fill(0);

    const loop = {
        dt,
        n: 0,
        pv: proc.bias,
        meas: proc.bias,
        u: 0,
        uEff: 0,
        gatePaused: 0,
        Kc: 2,
        rep: 0.5,
        rate: 0,
        sp: proc.sp,
        loadPct: 0,
    };

    loop.setNoise = function (s) {
        spec = s || null;
        nz = 0;
    };

    loop.settleAt = function (sp) {
        loop.sp = sp;
        const u = Math.max(0, Math.min(100, (sp - proc.bias) / proc.kproc + loop.loadPct));
        loop.u = u;
        loop.uEff = u;
        iOut = u;
        uQ.fill(u);
        lQ.fill(loop.loadPct);
        loop.pv = sp;
        pvPrev = sp;
        loop.meas = sp;
        measPrev = sp;
        nz = 0;
    };

    loop.step = function () {
        // 1–2. the reading: true process + lagged, clamped noise, quantized
        let meas = loop.pv;
        if (spec) {
            const a = Math.exp(-dt / spec.tauN);
            let g = 0;
            for (let i = 0; i < 6; i++) g += random();
            g = (g - 3) / Math.sqrt(0.5);
            nz = a * nz + Math.sqrt(1 - a * a) * spec.sd * g;
            nz = Math.max(-spec.clamp, Math.min(spec.clamp, nz));
            meas = loop.pv + nz;
            if (spec.q > 0) meas = Math.round(meas / spec.q) * spec.q;
        }
        // 3–4. the controller, on the reading
        const Td = loop.rate * 60;
        const e = (loop.sp - meas) / proc.range * 100;
        const P = loop.Kc * e;
        const D = -loop.Kc * Td * (meas - measPrev) / dt / proc.range * 100;
        const u = Math.max(0, Math.min(100, P + iOut + D));
        // 5. conditional integration — simulatePid's two tests, on the reading
        const intoRail = (u >= 100 && e > 0) || (u <= 0 && e < 0);
        const braking = D * e < 0 && Math.abs(D) > 2;
        if (!intoRail && !braking) iOut += loop.Kc * (loop.rep / 60) * e * dt;
        if (braking) loop.gatePaused++;
        // 6. the output and the load both pass through the dead time
        uQ.push(u);
        const uEff = uQ.shift();
        lQ.push(loop.loadPct);
        const lEff = lQ.shift();
        // 7. the plant
        measPrev = meas;
        pvPrev = loop.pv;
        loop.meas = meas;
        loop.u = u;
        loop.uEff = uEff;
        loop.pv = loop.pv + dt * (-(loop.pv - proc.bias) + proc.kproc * (uEff - lEff)) / proc.tau;
        loop.n++;
        return loop;
    };

    return loop;
}

// ── "Since the last change" (the tuner only) ──────────────────────────
// The two readouts that count from the last load, setpoint or tuning
// change (and, with the tuner's day on, from the schedule's 07:00 and
// 18:00), judged on the TRUE process (only a simulator can see it; a
// verdict on a noisy reading would flap).
//
//   createPidSince(proc, dt) → s
//     s.push(pvTrue, sp)  once per step taken after the change: pvTrue is
//                         the true process BEFORE that step, sp the
//                         setpoint in force
//     s.n                 steps pushed
//     s.read() → { peak, state, sec }
//       peak   largest |pvTrue − sp| pushed (0 before the first)
//       state  'none'        nothing pushed yet
//              'outside'     the last push was outside the ±2 % band
//              'inside'      inside, but for less than tau + dead
//              'never-left'  inside long enough, and never outside
//              'back'        otherwise; sec = when it came back inside
// The band is 2 % of the scene's nominal step, so it does not move on a
// setpoint nudge. A 'back' verdict is withdrawn if the process leaves the
// band again — on a hunting loop that is the point of the tile.
function createPidSince(proc, dt) {
    const band = 0.02 * Math.abs(proc.sp - proc.bias);
    const hold = proc.tau + proc.dead;
    let peak = 0;
    let lastOut = null;
    let outNow = false;
    const s = { n: 0, band };
    s.push = function (pvTrue, sp) {
        const d = Math.abs(pvTrue - sp);
        if (d > peak) peak = d;
        if (d > band) { lastOut = s.n; outNow = true; } else outNow = false;
        s.n++;
    };
    s.read = function () {
        if (s.n === 0) return { peak: 0, state: 'none', sec: null };
        if (outNow) return { peak, state: 'outside', sec: null };
        const insideFor = (s.n - (lastOut === null ? 0 : lastOut + 1)) * dt;
        if (insideFor < hold) return { peak, state: 'inside', sec: null };
        if (lastOut === null) return { peak, state: 'never-left', sec: null };
        return { peak, state: 'back', sec: (lastOut + 1) * dt };
    };
    return s;
}
