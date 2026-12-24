// ──────────────────────────────────────────────────────────────────────
// pid-day.js — the PID tuner's day in the building: the day itself
// (outdoor air, occupancy, afternoon sun, the schedule and the night), the
// driver that steps the page's ONE live loop through it, the day's
// one-minute bins, its report and its midnight, and the painter for the
// day's trend
//
// Loaded only by simulators/pid-tuner.html, after /scripts/pid-season.js.
// A classic script exposing constants (DAY_*) and functions (dayOatOff,
// dayOat, dayOcc, daySun, dayNeed, dayHas, dayKOat, dayClock, dayDur,
// createPidDay, createPidDayBins, createPidDayReport, pidDayReportText,
// createPidDayLog, drawPidDay), the same pattern as the engine. It
// touches no DOM and no `window` at load time, so tests/pid-day.spec.js
// can load it in Node through `vm` after pid-engine.js.
//
// There is no second simulation. With the day on, the page's loop IS the
// driver's loop (createPidLoop from pid-engine.js, unchanged): the driver
// sets its setpoint and its load for the time of day before each step, and
// the sliders, the Load and Setpoint buttons and the noise act on it as
// they do with the day off. Everything here is in the engine's terms; the
// page shows readings and setpoints through pidShow (pid-season.js).
//
// Whose numbers: the owner's words of 2026-12-17 (rulings section 56) give
// the setback (10 °F, "to help teach the concept"; real jobs "anywhere
// from 5 to 10 for the most part"), the start at the occupied time, a
// heating valve's "right around 30%" over a cold day with about a
// 20-degree swing, the 30 and "35+" degree swings, and the night: heat
// set back and the air handler off. His field bands (rulings sections 49
// and 50) are what the report reads against. Every other number below is
// the simulator's own choice and says so; none of them is field practice.
// ──────────────────────────────────────────────────────────────────────

'use strict';

const DAY_S = 86400;
// Schedule (the simulator's hours): occupied 07:00 to 18:00. The equipment
// starts at the occupied time (owner, 2026-12-17: "let's just go with occ
// time for now"); nothing runs ahead of it. Occupancy's load arrives and
// leaves over a ramp (the simulator's 30 minutes).
const DAY_OCC_START = 7 * 3600;
const DAY_OCC_END = 18 * 3600;
const DAY_OCC_RAMP = 1800;
// Outdoor air (the simulator's): coldest 06:00, warmest 15:00, a
// half-cosine each way. The middle of the day is 30 °F in winter, 80 °F
// in summer.
const DAY_COLDEST = 6 * 3600;
const DAY_WARMEST = 15 * 3600;
const DAY_MIDDLE = { winter: 30, summer: 80 };
// Swing over the day, °F (a difference). 20: the day the owner was asked
// about when he gave his 30 % (question 10); 30: his "30 degree swings you
// can see in a day"; 35: standing for his "35+ degree OAT swings". 20 as
// the default is the simulator's.
const DAY_SWINGS = [20, 30, 35];
// Afternoon sun (the simulator's hours; "afternoon" is his word): 0 before
// 08:00, up to 1 at 14:00, back to 0 at 18:00, half-cosines.
const DAY_SUN_UP = 8 * 3600;
const DAY_SUN_PEAK = 14 * 3600;
const DAY_SUN_DOWN = 18 * 3600;
// Sizes, % of output.
//   DAY_K_OAT  per °F away from the day's middle, per loop and season. His:
//              a heating valve's whole travel from the coldest hour to
//              mid-afternoon on a cold day with about a 20-degree swing is
//              "right around 30%". The simulator puts all of it on outdoor
//              air for the winter discharge-air valve (30 / 20 = 1.5) and
//              carries the 1.5 to the radiator. The fan and the summer
//              (chilled-water) valve get 0.5, the simulator's: small enough
//              that two Load − presses plus the setpoint nudge toward less
//              output still ask for at least 5 % at the largest swing, 35 °F
//              (at 07:00: 50 − 16.44·K − 10 − 20 − 6.25 ≥ 5 gives K ≤ 0.53).
//              Below 0 % this model would hold the reading on the no-output
//              side of setpoint: static from a stopped fan, or air colder
//              than outdoors off a shut chilled-water coil.
//   DAY_K_OCC, DAY_K_SUN  the simulator's. On the radiator, together 35 %
//              against the weather's 30 % at the 20 °F default (his "I think"
//              they are bigger than the weather); at 30 and 35 °F the
//              weather's 45 and 52.5 are bigger there.
//   DAY_U_MID  the simulator's rule that places each loop's day: at the
//              day's middle temperature, occupied, with the sun at half,
//              the loop needs 50 % output at its own setpoint.
const DAY_K_OAT = {
    fast:  { winter: 0.5, summer: 0.5 },
    med:   { winter: 1.5, summer: 0.5 },
    slow:  { winter: 1.5, summer: null },
    vhigh: { winter: null, summer: null },
};
function dayKOat(key, season) { return DAY_K_OAT[key] ? DAY_K_OAT[key][season] : null; }
const DAY_K_OCC = 15;
const DAY_K_SUN = 20;
const DAY_U_MID = 50;
// The radiator's setback, °F below the occupied setpoint (a difference).
// His: "Let's go with 10 to help teach the concept, but real jobs range
// anywhere from 5 to 10 for the most part."
const DAY_SETBACK = 10;
// Which way each term moves each loop's load, [outdoor warmer, occupied,
// sun]. +1 = more output needed. null = no day for that cell.
//   fan (duct static): warmer and sunnier mean more cooling, so more boxes
//     open and static falls at the same fan speed: + 0 +. The same in both
//     seasons (the simulator's choice).
//   2-way valve, winter (hot water, discharge air): warmer outside means
//     warmer mixed air, so less heat: −. The zones' sun does not reach a
//     discharge-air loop: 0 (a fitting choice, so that the whole of his
//     30 % lands on outdoor air).
//   2-way valve, summer (chilled water): warmer → +; sun → more cooling: +.
//   radiator, winter (space temperature): warmer → less heat: −; people,
//     lights and equipment give heat: −; sun gives heat: −.
// Occupancy is 0 on both air-handler loops because they run only while
// the building is occupied: the 07:00 start is their occupancy change.
const DAY_SIGNS = {
    fast:  { winter: [1, 0, 1],    summer: [1, 0, 1] },
    med:   { winter: [-1, 0, 0],   summer: [1, 0, 1] },
    slow:  { winter: [-1, -1, -1], summer: null },
    vhigh: { winter: null,         summer: null },
};
// How each equipment lives through the night. 'ahu': the air handler is
// off from 18:00 to 07:00 (his pick of 2026-12-17 for a winter night, "the
// fan and the valve loops stop at unoccupied and start again for the
// morning"; off in summer too, fan included, is the simulator's reading of
// his pick that "the cooling is disabled at night"). 'zone': the loop runs
// all night at the setback setpoint (his pick: "The radiator's space
// setpoint is set back").
const DAY_MODE = { fast: 'ahu', med: 'ahu', slow: 'zone', vhigh: null };
// His field bands, canonical units (rulings sections 49 and 50): duct
// static within ±0.1 in. w.c., discharge air within ±1 °F. The radiator
// borrowing his ±1 °F for a slow zone loop is the orchestrator's call.
const DAY_FIELD_BAND = { fast: 0.1, med: 1, slow: 1, vhigh: null };
// The day trend's reading lane, canonical, fixed per equipment so the day
// never rescales (the simulator's ranges; a value outside clips to the
// lane's edge).
const DAY_READ_RANGE = { fast: [0, 2], med: [45, 80], slow: [58, 76] };
// Fast-forward stops this many samples before a schedule change: 30 s of
// watching at the page's 30 samples a second (the simulator's).
const DAY_LAND = 900;
// Fast-forward speed: a day of loop time per 60 s ("about a day a minute",
// the wording and figure of the option the owner picked).
const DAY_FF_MS = 60000;
// Fast-forward under reduced motion, or from Paused: samples a frame,
// nothing drawn until the landing (the simulator's).
const DAY_FF_CHUNK = 5400;

function dayWrap(t) { return ((t % DAY_S) + DAY_S) % DAY_S; }

// Outdoor air as an offset from the day's middle, °F (a difference). The
// load reads this, never dayOat, so a loop whose day is the same in both
// seasons (the fan) runs the same arithmetic to the bit in either one.
function dayOatOff(t, swing) {
    const s = dayWrap(t);
    const rise = DAY_WARMEST - DAY_COLDEST, fall = DAY_S - rise;
    if (s >= DAY_COLDEST && s < DAY_WARMEST) {
        return swing * ((1 - Math.cos(Math.PI * (s - DAY_COLDEST) / rise)) / 2 - 0.5);
    }
    const since = dayWrap(s - DAY_WARMEST);
    return swing * (0.5 - (1 - Math.cos(Math.PI * since / fall)) / 2);
}
function dayOat(t, season, swing) { return DAY_MIDDLE[season] + dayOatOff(t, swing); }

function dayOcc(t) {
    const s = dayWrap(t);
    if (s < DAY_OCC_START) return 0;
    if (s < DAY_OCC_START + DAY_OCC_RAMP) return (s - DAY_OCC_START) / DAY_OCC_RAMP;
    if (s < DAY_OCC_END) return 1;
    if (s < DAY_OCC_END + DAY_OCC_RAMP) return 1 - (s - DAY_OCC_END) / DAY_OCC_RAMP;
    return 0;
}

function daySun(t) {
    const s = dayWrap(t);
    if (s <= DAY_SUN_UP || s >= DAY_SUN_DOWN) return 0;
    if (s < DAY_SUN_PEAK) return (1 - Math.cos(Math.PI * (s - DAY_SUN_UP) / (DAY_SUN_PEAK - DAY_SUN_UP))) / 2;
    return (1 + Math.cos(Math.PI * (s - DAY_SUN_PEAK) / (DAY_SUN_DOWN - DAY_SUN_PEAK))) / 2;
}

// The steady output the day asks of the loop at the scene's own setpoint,
// %, or null for a cell with no day.
function dayNeed(key, season, t, swing) {
    const sg = DAY_SIGNS[key] && DAY_SIGNS[key][season];
    if (!sg) return null;
    return DAY_U_MID
        + sg[0] * dayKOat(key, season) * dayOatOff(t, swing)
        + sg[1] * DAY_K_OCC * (dayOcc(t) - 1)
        + sg[2] * DAY_K_SUN * (daySun(t) - 0.5);
}

// Does this equipment, in this season, get a day at all? (Not the reheat
// coil, and not the radiator in summer.)
function dayHas(key, season) {
    return !!(DAY_MODE[key] && DAY_SIGNS[key] && DAY_SIGNS[key][season]);
}

// "HH:MM" (or "HH:MM:SS" with secs) for a time of day in seconds.
function dayClock(t, secs) {
    const s = Math.floor(dayWrap(t) + 1e-6);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
    const p = n => String(n).padStart(2, '0');
    return p(h) + ':' + p(m) + (secs ? ':' + p(x) : '');
}

// A duration for the report, from ONE rounded total so no part can read
// 60: "8 s", "1 min 29 s", "8 min", "10 h 59 min", "11 h". Under an hour
// it rounds to the second; from an hour, to the minute.
function dayDur(sec) {
    const s = Math.round(sec);
    if (s < 60) return s + ' s';
    if (s < 3600) {
        const m = Math.floor(s / 60), x = s % 60;
        return m + ' min' + (x ? ' ' + x + ' s' : '');
    }
    const mt = Math.round(sec / 60);
    const h = Math.floor(mt / 60), m = mt % 60;
    return h + ' h' + (m ? ' ' + m + ' min' : '');
}

// ── The driver: the ONE live loop through the day ─────────────────────
// Everything in engine terms (setpoints as the engine holds them; the page
// shows them through pidShow). The clock is an integer sample count, so a
// schedule change lands on a whole sample with no drift:
//   k   samples since the midnight that opened the day the reader turned
//       the day on (negative during the radiator's run-up)
//   kd  k within its day, 0 .. N−1
//   cfg { random, season, swing, Kc, rep, rate, noise (pidNoiseSpec
//         result or null), spOcc (engine terms), user (% output: the
//         reader's load presses) }
// day.step() → { k, kd, on, meas, pv, sp, u, code }: code is '' or 'OCC' /
// 'UNOCC' on the sample where the schedule changes; meas, pv (the true
// process before the step) and sp are null while the air handler is off,
// and u is 0.
function createPidDay(proc, key, cfg) {
    const season = cfg.season;
    const dt = proc.win / 600;
    const N = Math.round(DAY_S / dt);
    const K_OCC = Math.round(DAY_OCC_START / dt);
    const K_UNOCC = Math.round(DAY_OCC_END / dt);
    // Every scene's output at its setpoint with no load: 62.5 %.
    const nominal = (proc.sp - proc.bias) / proc.kproc;
    const mode = DAY_MODE[key];
    const day = {
        dt, N, K_OCC, K_UNOCC, mode, nominal, k: 0, loop: null, parked: null,
        swing: cfg.swing, spOcc: cfg.spOcc, user: cfg.user || 0,
        Kc: cfg.Kc, rep: cfg.rep, rate: cfg.rate, noise: cfg.noise || null,
    };
    const occupied = kd => kd >= K_OCC && kd < K_UNOCC;
    const kdOf = k => ((k % N) + N) % N;
    day.kdOf = kdOf;

    function newLoop() {
        const L = createPidLoop(proc, { random: cfg.random });
        L.Kc = day.Kc; L.rep = day.rep; L.rate = day.rate;
        L.setNoise(day.noise);
        return L;
    }
    // A tuning or a noise change reaches the running loop, the parked one
    // and the loop the next morning makes. Neither draws from `random`.
    day.setTuning = function (Kc, rep, rate) {
        day.Kc = Kc; day.rep = rep; day.rate = rate;
        for (const L of [day.loop, day.parked]) if (L) { L.Kc = Kc; L.rep = rep; L.rate = rate; }
    };
    day.setNoise = function (spec) {
        day.noise = spec || null;
        for (const L of [day.loop, day.parked]) if (L) L.setNoise(day.noise);
    };
    // The loop object the page's consumers read: the running one, or the
    // parked one while the air handler is off (never null once runUp has
    // run). The parked loop is never stepped.
    day.current = () => day.loop || day.parked;
    day.need = k => dayNeed(key, season, kdOf(k) * dt, day.swing);
    day.occupied = occupied;
    day.spAt = function (kd) {
        if (mode === 'zone' && !occupied(kd)) return day.spOcc - DAY_SETBACK;
        return day.spOcc;
    };
    day.onAt = kd => mode === 'zone' || occupied(kd);

    // Start the day: the run-up to sample `k0`, silent. The zone's loop is
    // settled at the occupied setpoint at 18:00 the evening before, under
    // that evening's load, and run through the night (its samples before k
    // 0 belong to yesterday). The air handler is off from 00:00 until
    // 07:00, stepped from k 0 so today's bins carry the off flag from
    // midnight; no loop runs, so nothing is drawn from `random`.
    // `onSample(s)` sees every run-up sample.
    day.runUp = function (k0, onSample) {
        if (mode === 'zone') {
            day.k = K_UNOCC - N;
            day.loop = newLoop();
            day.loop.loadPct = day.need(day.k - 1) - nominal + day.user;
            day.loop.settleAt(day.spOcc);
        } else {
            day.k = 0;
            day.loop = null;
            // createPidLoop, setNoise and settleAt draw nothing from
            // `random`.
            day.parked = newLoop();
            day.parked.settleAt(day.spOcc);
        }
        while (day.k < k0) { const s = day.step(); if (onSample) onSample(s); }
    };

    day.step = function () {
        const k = day.k, kd = kdOf(k);
        let code = '';
        if (kd === K_OCC) code = 'OCC';
        else if (kd === K_UNOCC) code = 'UNOCC';
        if (mode === 'ahu') {
            const on = occupied(kd);
            if (on && !day.loop) day.loop = newLoop();
            if (!on && day.loop) { day.parked = day.loop; day.loop = null; }
        }
        let s;
        if (day.loop) {
            const L = day.loop;
            L.sp = day.spAt(kd);
            L.loadPct = day.need(k) - nominal + day.user;
            const pv0 = L.pv;
            L.step();
            s = { k, kd, on: true, meas: L.meas, pv: pv0, sp: L.sp, u: L.u, code };
        } else {
            s = { k, kd, on: false, meas: null, pv: null, sp: null, u: 0, code };
        }
        day.k = k + 1;
        return s;
    };

    // The next fast-forward stop after sample k: the first landing
    // (DAY_LAND samples before a 07:00 or an 18:00) later than k. From a
    // landing, or inside the DAY_LAND samples after it, that is the one
    // before the 07:00 or 18:00 after the coming one.
    day.nextLanding = function (k) {
        const base = k - kdOf(k);
        const marks = [K_OCC - DAY_LAND, K_UNOCC - DAY_LAND, N + K_OCC - DAY_LAND];
        for (const m of marks) if (base + m > k) return base + m;
        return base + N + K_UNOCC - DAY_LAND;
    };
    return day;
}

// ── The day's one-minute bins (what the day trend draws) ──────────────
// 1,440 bins, one a minute, each holding the lowest and highest reading
// and output, the last setpoint, whether any sample in it had a reading
// (`has`) and whether any had the air handler off (`off`); plus the
// change ticks ('T', 'SP', 'L+', 'L−') by minute. Readings and setpoints
// are as the page shows them. clear() at midnight.
function createPidDayBins() {
    const M = 1440;
    const b = {
        M,
        mLo: new Float64Array(M), mHi: new Float64Array(M),
        uLo: new Float64Array(M), uHi: new Float64Array(M),
        sp: new Float64Array(M),
        has: new Uint8Array(M), off: new Uint8Array(M), any: new Uint8Array(M),
        ticks: [],
    };
    b.clear = function () {
        b.has.fill(0); b.off.fill(0); b.any.fill(0);
        b.ticks.length = 0;
    };
    // s: { on, meas, sp, u } at `sec` seconds into the day.
    b.add = function (sec, s) {
        const i = Math.min(M - 1, Math.floor(sec / 60));
        if (!b.any[i]) { b.uLo[i] = s.u; b.uHi[i] = s.u; b.any[i] = 1; }
        else {
            if (s.u < b.uLo[i]) b.uLo[i] = s.u;
            if (s.u > b.uHi[i]) b.uHi[i] = s.u;
        }
        if (!s.on) { b.off[i] = 1; return; }
        if (!b.has[i]) { b.mLo[i] = s.meas; b.mHi[i] = s.meas; b.has[i] = 1; }
        else {
            if (s.meas < b.mLo[i]) b.mLo[i] = s.meas;
            if (s.meas > b.mHi[i]) b.mHi[i] = s.meas;
        }
        b.sp[i] = s.sp;
    };
    b.tick = function (sec, code) { b.ticks.push({ m: Math.min(M - 1, Math.floor(sec / 60)), code }); };
    return b;
}

// ── The day's report ──────────────────────────────────────────────────
// How long the 07:00 start (air handler) or the morning recovery
// (radiator) took to bring the reading inside his band (`inK`), then,
// over the occupied hours from the first sample at which the reading
// reached setpoint (`atK`) to 18:00: the time outside the band, the
// largest distance from setpoint, and the output's range. Counted from
// the band's edge instead, "largest" was that edge on every day, about
// the whole band even for a loop on setpoint from then on. "Reached"
// is on or past setpoint from the side the occupied hours started on,
// or within a twentieth of the band, which is half the last digit the
// page shows in US units (0.005 in. w.c., 0.05 °F): with no noise a
// loop tracking the day's moving load can sit that close for hours
// without crossing.
// Read on the READING, the number the controller acts on (a distance,
// so the same shown or in engine terms). Fed one sample at a time;
// reset() at midnight; state() is a plain copy the page keeps for
// Yesterday.
function createPidDayReport(cfg) {
    const band = cfg.band, dt = cfg.dt, K_OCC = cfg.K_OCC, K_UNOCC = cfg.K_UNOCC;
    const near = band / 20;
    let r;
    const rep = {};
    rep.reset = function () {
        r = {
            mode: cfg.mode, started: false, side: 0, inK: null, atK: null,
            cnt: 0, outN: 0, maxD: 0, uLo: Infinity, uHi: -Infinity,
        };
    };
    rep.add = function (s) {
        if (s.kd < K_OCC || s.kd >= K_UNOCC || !s.on) return;
        const e = s.meas - s.sp, d = Math.abs(e);
        if (!r.started) { r.started = true; r.side = Math.sign(e); }
        if (r.inK === null && d <= band + 1e-9) r.inK = s.kd - K_OCC;
        if (r.atK === null) {
            if (d > near + 1e-9 && Math.sign(e) === r.side) return;
            r.atK = s.kd - K_OCC;
        }
        r.cnt++;
        if (d > band + 1e-9) r.outN++;
        if (d > r.maxD) r.maxD = d;
        if (s.u < r.uLo) r.uLo = s.u;
        if (s.u > r.uHi) r.uHi = s.u;
    };
    rep.state = function () { return Object.assign({ dt }, r); };
    rep.reset();
    return rep;
}

// The report's line. `state` from report.state(); `prefix` 'Today' or
// 'Yesterday'; fmt { band: '±1 °F', dist: v → '0.99 °F', setback: '62 °F'
// (the night setpoint, for a radiator line before 07:00) }. `done` says
// the day's occupied hours are over, so a band never reached reads
// "never", not "not … yet", and a setpoint never reached "did not".
function pidDayReportText(state, prefix, fmt, done) {
    const zone = state.mode === 'zone';
    if (!state.started) {
        return prefix + ': ' + (zone ? 'set back to ' + fmt.setback + ' until 07:00.' : 'the air handler starts at 07:00.');
    }
    const head = prefix + ': ' + (zone ? 'setpoint back up at 07:00; ' : 'started at 07:00; ');
    if (state.inK === null) {
        return head + (done ? 'never inside ' + fmt.band + ' by 18:00.' : 'not inside ' + fmt.band + ' yet.');
    }
    const inside = head + 'inside ' + fmt.band + ' after ' + dayDur(state.inK * state.dt);
    if (state.atK === null) {
        return inside + (done ? '; did not reach setpoint by 18:00.' : '; not at setpoint yet.');
    }
    const lo = state.uLo.toFixed(0), hi = state.uHi.toFixed(0);
    return inside + '. '
        + 'Occupied since the reading reached setpoint: outside the band ' + dayDur(state.outN * state.dt)
        + ' of ' + dayDur(state.cnt * state.dt) + ', largest ' + fmt.dist(state.maxD)
        + ' from setpoint, output ' + (lo === hi ? lo : lo + '–' + hi) + ' %.';
}

// ── The day's log: the bins, the report and midnight ──────────────────
// What the page keeps of the day it shows. add(s, shown, quiet) takes one
// sample from day.step() (its kd) with the page's shown values { on,
// meas, sp, u }. Before the first sample of a new day (kd 0, not the very
// first sample the log sees) it clears the bins and the report: the
// owner's "when it hits a new day it resets and builds a new one". The
// day just ended becomes `yesterday` (a report.state() copy), unless the
// midnight was crossed `quiet`ly, in the silent run-up, where no occupied
// day was watched. Returns true on a sample that crossed midnight.
function createPidDayLog(cfg) {
    const log = {
        bins: createPidDayBins(),
        report: createPidDayReport(cfg),
        yesterday: null,
    };
    let first = true;
    log.add = function (s, shown, quiet) {
        let crossed = false;
        if (s.kd === 0 && !first) {
            log.yesterday = quiet ? null : log.report.state();
            log.bins.clear();
            log.report.reset();
            crossed = true;
        }
        first = false;
        log.bins.add(s.kd * cfg.dt, shown);
        log.report.add({ kd: s.kd, on: shown.on, meas: shown.meas, sp: shown.sp, u: shown.u });
        return crossed;
    };
    return log;
}

// ── The day's trend ───────────────────────────────────────────────────
//   drawPidDay(canvas, bins, opts)
//       Full repaint of the 24-hour trend, midnight to midnight, in three
//       lanes: OUTDOOR (top), READING with its setpoint and his band, and
//       OUTPUT. The night hours are shaded (the schedule, known for the
//       whole day); the data is drawn up to `now` and nothing to its
//       right. The margins match drawPidStrip's (left 50, right 10 CSS px),
//       so the two time axes are the same width.
//       opts.procKey   'fast' | 'med' | 'slow'
//       opts.season    'winter' | 'summer'
//       opts.swing     the outdoor swing, °F
//       opts.now       seconds into the day of the newest sample
//       opts.mode      'ahu' (shading labelled OFF) | 'zone' (SETBACK)
//       opts.tokens    the page's colours: { surface, border, faint, dim,
//                      text, accent, blue, load, tune, well, oat }
//   Absolute labels go through Units.display.temp / staticPressure as in
//   drawPidStrip; the bins stay canonical.
function drawPidDay(canvas, bins, opts) {
    if (!canvas || !bins || !opts) return;
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (!W || !H) return;
    const dpr = ((typeof window !== 'undefined' && window.devicePixelRatio) || 1) * (canvas.currentCSSZoom || 1);
    const bw = Math.round(W * dpr), bh = Math.round(H * dpr);
    if (canvas.width !== bw) canvas.width = bw;
    if (canvas.height !== bh) canvas.height = bh;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const C = opts.tokens || {};
    const key = opts.procKey;
    const padL = 50, padR = 10, padT = 14, padB = 16, gap = 14;
    const plotW = W - padL - padR;
    const avail = H - padT - padB - 2 * gap;
    if (plotW <= 0 || avail <= 0) return;
    const hO = Math.round(avail * 0.18), hR = Math.round(avail * 0.52), hU = avail - hO - hR;
    const yO0 = padT, yR0 = yO0 + hO + gap, yU0 = yR0 + hR + gap, yBot = yU0 + hU;
    const lanes = [[yO0, hO], [yR0, hR], [yU0, hU]];
    const XS = sec => padL + sec / DAY_S * plotW;

    const quantity = key === 'fast' ? 'staticPressure' : 'temp';
    const U = (typeof Units !== 'undefined') ? Units : null;
    const metric = !!(U && U.current && U.current() === 'metric');
    // A label below zero takes the typographic minus, as the page's text
    // does.
    const abs = (q, v, decUS, decSI) => {
        const t = (U ? U.display[q](v) : v).toFixed(U && metric ? decSI : decUS);
        return /^-/.test(t) && +t !== 0 ? '−' + t.slice(1) : t.replace(/^-/, '');
    };
    const unitTag = q => (U ? U.suffix[q]() : (q === 'temp' ? '°F' : 'in. w.c.'));

    // Ranges. Outdoor: the day's coldest to warmest for the swing, padded
    // 2 °F (the simulator's). Reading: fixed per equipment.
    const mid = DAY_MIDDLE[opts.season];
    const oLo = mid - opts.swing / 2 - 2, oHi = mid + opts.swing / 2 + 2;
    const rr = DAY_READ_RANGE[key] || [0, 1];
    const YOat = v => yO0 + hO - (v - oLo) / (oHi - oLo) * hO;
    const clampR = v => Math.max(rr[0], Math.min(rr[1], v));
    const YR = v => yR0 + hR - (clampR(v) - rr[0]) / (rr[1] - rr[0]) * hR;
    const YU = u => yU0 + hU - Math.max(0, Math.min(100, u)) / 100 * hU;

    ctx.fillStyle = C.surface;
    ctx.fillRect(0, 0, W, H);
    ctx.lineWidth = 1;

    // The night: 00:00–07:00 and 18:00–24:00, shaded in every lane.
    ctx.fillStyle = C.well;
    for (const [a, b] of [[0, DAY_OCC_START], [DAY_OCC_END, DAY_S]]) {
        for (const [y0, h] of lanes) ctx.fillRect(XS(a), y0, XS(b) - XS(a), h);
    }
    // Hour grid every 3 hours, and the lane frames.
    ctx.strokeStyle = C.faint;
    ctx.beginPath();
    for (let hh = 3; hh < 24; hh += 3) {
        const xx = Math.round(XS(hh * 3600)) + 0.5;
        for (const [y0, h] of lanes) { ctx.moveTo(xx, y0); ctx.lineTo(xx, y0 + h); }
    }
    ctx.stroke();
    ctx.strokeStyle = C.border;
    for (const [y0, h] of lanes) ctx.strokeRect(padL + 0.5, y0 + 0.5, plotW - 1, h - 1);

    // Labels: lane names above each lane (on the canvas surface), the
    // range at the left, hours along the bottom, OFF / SETBACK in the
    // reading lane's night.
    ctx.font = "10px 'IBM Plex Mono', monospace";
    ctx.fillStyle = C.dim;
    ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.fillText('OUTDOOR · ' + unitTag('temp'), padL, yO0 - 2);
    ctx.fillText('READING · ' + unitTag(quantity), padL, yR0 - 2);
    ctx.fillText('OUTPUT · %', padL, yU0 - 2);
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    const rDec = key === 'fast' ? [1, 0] : [0, 1];
    ctx.fillText(abs('temp', oHi, 0, 1), padL - 6, yO0 + 5);
    ctx.fillText(abs('temp', oLo, 0, 1), padL - 6, yO0 + hO - 5);
    ctx.fillText(abs(quantity, rr[1], rDec[0], rDec[1]), padL - 6, yR0 + 5);
    ctx.fillText(abs(quantity, rr[0], rDec[0], rDec[1]), padL - 6, yR0 + hR - 5);
    ctx.fillText('100', padL - 6, yU0 + 5);
    ctx.fillText('0', padL - 6, yU0 + hU - 5);
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (let hh = 0; hh <= 24; hh += 3) {
        const xx = XS(hh * 3600);
        ctx.textAlign = hh === 0 ? 'left' : hh === 24 ? 'right' : 'center';
        ctx.fillText(String(hh).padStart(2, '0'), xx, yBot + 3);
    }
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const nightWord = opts.mode === 'zone' ? 'SETBACK' : 'OFF';
    for (const [a, b] of [[0, DAY_OCC_START], [DAY_OCC_END, DAY_S]]) {
        const w = XS(b) - XS(a);
        if (w >= ctx.measureText(nightWord).width + 8) ctx.fillText(nightWord, (XS(a) + XS(b)) / 2, yR0 + hR / 2);
    }

    // Data, up to now: one column a CSS pixel, each covering the minutes
    // under it.
    const now = Math.max(0, Math.min(DAY_S, opts.now));
    const nowM = Math.floor(now / 60);
    const cols = Math.max(1, Math.min(bins.M, Math.floor(plotW)));
    const colOf = m => Math.min(cols - 1, Math.floor(m / bins.M * cols));
    const cR = [], cU = [];
    for (let m = 0; m <= Math.min(nowM, bins.M - 1); m++) {
        const c = colOf(m);
        if (bins.any[m]) {
            const u = cU[c] || (cU[c] = [Infinity, -Infinity]);
            u[0] = Math.min(u[0], bins.uLo[m]); u[1] = Math.max(u[1], bins.uHi[m]);
        }
        if (bins.has[m]) {
            const r = cR[c] || (cR[c] = [Infinity, -Infinity, 0, m]);
            r[0] = Math.min(r[0], bins.mLo[m]); r[1] = Math.max(r[1], bins.mHi[m]);
            r[2] = bins.sp[m]; r[3] = m;
        }
    }
    const colX = c => padL + c * plotW / cols;
    const colW = plotW / cols;

    ctx.save();
    ctx.beginPath(); ctx.rect(padL, yO0, plotW, yBot - yO0); ctx.clip();

    // Outdoor air, computed for each column up to now.
    ctx.strokeStyle = C.oat;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let c = 0; c <= colOf(nowM); c++) {
        const sec = Math.min(now, (c + 0.5) * DAY_S / cols);
        const yy = YOat(dayOat(sec, opts.season, opts.swing));
        if (c === 0) ctx.moveTo(padL, yy);
        ctx.lineTo(colX(c) + colW / 2, yy);
    }
    ctx.stroke();

    // The setpoint (solid) and his band (dashed, occupied hours only), as
    // step lines through the columns that have a reading.
    const band = DAY_FIELD_BAND[key] || 0;
    const occ = c => { const m = cR[c][3] * 60; return m >= DAY_OCC_START && m < DAY_OCC_END; };
    const stepLine = (off, occOnly) => {
        ctx.beginPath();
        let pen = false;
        for (let c = 0; c < cols; c++) {
            if (!cR[c] || (occOnly && !occ(c))) { pen = false; continue; }
            const yy = YR(cR[c][2] + off);
            if (!pen) { ctx.moveTo(colX(c), yy); pen = true; } else ctx.lineTo(colX(c), yy);
            ctx.lineTo(colX(c) + colW, yy);
        }
        ctx.stroke();
    };
    ctx.lineWidth = 1;
    ctx.strokeStyle = C.dim;
    stepLine(0, false);
    ctx.setLineDash([3, 3]);
    stepLine(band, true);
    stepLine(-band, true);
    ctx.setLineDash([]);

    // The reading and the output: each column a bar from its lowest to its
    // highest value, so the noise and any hunting show at a glance.
    // A flat column is a 1.5 px bar, kept inside its lane so an output
    // on 0 % (the air handler off) shows above the lane's bottom edge.
    const bars = (cells, Yf, col, y0, h) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        for (let c = 0; c < cols; c++) {
            const v = cells[c];
            if (!v) continue;
            const yTop = Yf(v[1]), yLow = Yf(v[0]);
            if (yLow - yTop >= 1.5) { ctx.rect(colX(c), yTop, colW, yLow - yTop); continue; }
            const y = Math.max(y0 + 1, Math.min(y0 + h - 2.5, (yTop + yLow) / 2 - 0.75));
            ctx.rect(colX(c), y, colW, 1.5);
        }
        ctx.fill();
    };
    bars(cR, YR, C.accent, yR0, hR);
    bars(cU, YU, C.blue, yU0, hU);

    // Change ticks: short marks at the top of the reading lane.
    for (const t of bins.ticks) {
        if (t.m > nowM) continue;
        const xx = Math.round(colX(colOf(t.m)) + colW / 2) + 0.5;
        ctx.strokeStyle = t.code === 'T' ? C.tune : t.code === 'SP' ? C.text : C.load;
        ctx.beginPath(); ctx.moveTo(xx, yR0); ctx.lineTo(xx, yR0 + 7); ctx.stroke();
    }
    ctx.restore();

    // Now.
    const xn = Math.round(XS(now)) + 0.5;
    ctx.strokeStyle = C.text;
    ctx.beginPath(); ctx.moveTo(xn, yO0); ctx.lineTo(xn, yBot); ctx.stroke();
}
