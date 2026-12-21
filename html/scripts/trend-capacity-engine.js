// ──────────────────────────────────────────────────────────────────────
// trend-capacity-engine.js — the arithmetic behind
// /tools/trend-capacity-planner.html: how many days of history a set of
// trend logs holds, and what capacity or logging interval would hold a
// target number of days.
//
// Loaded as a *classic* script (no type="module"), same convention as
// /scripts/bus-isolation-engine.js and /scripts/point-arbitration.js:
// the page adds
//
//     <script src="/scripts/trend-capacity-engine.js"></script>
//
// inside its {% block scripts %}, BEFORE its own inline IIFE, and
// reaches the API through the window.TrendCapacity global — the only
// global this file creates. The 11ty build copies it through unchanged;
// nothing transpiles or bundles.
//
// PURE — no DOM, no timers, no storage, no Math.random. plan() is a
// pure function of the numbers the reader typed, so one Node spec
// (tests/trend-capacity-engine.spec.js) can sweep it. The page owns the
// DOM, the event wiring and the row captions; every figure, every
// verdict sentence and the formula line are decided here.
//
// ── WHAT IT KNOWS, AND WHAT IT DOES NOT ──────────────────────────────
// Arithmetic only, on numbers the reader types. This file carries no
// controller's capacity, no vendor preset, no bytes-per-record figure
// and no advice about which interval or how many days to use. Do not
// add any: the page's scope note promises the reader that the tool
// knows no controller.
//
// ── THE MODEL ────────────────────────────────────────────────────────
// Two kinds of point:
//   interval-logged   one record every `interval` seconds, so
//                     SECONDS_PER_DAY / interval records per day;
//   change-of-value   one record per change, at the reader's own
//                     estimate of changes per hour, so rate × 24 records
//                     per day. The figure is only as good as that
//                     estimate.
// Two meanings of the capacity figure (MODES):
//   'per-log'   each log has its own buffer of `capacity` records, so an
//               interval log lasts capacity / (its records per day) and
//               a change-of-value log likewise. The two kinds can land
//               on opposite sides of the target, which is the 'warn'
//               verdict.
//   'shared'    all logs on the controller share `capacity` records, so
//               there is one figure: capacity / (all points' records per
//               day together).
// A count of 0 on one side drops that side: its per-point rate, its
// days figure and its verdict are null.
//
// ── API (window.TrendCapacity) ───────────────────────────────────────
//   SECONDS_PER_DAY   86400
//   HOURS_PER_DAY     24
//   UNIT_SECONDS      { s: 1, min: 60, h: 3600 } — the unit select's
//                     values and what each is worth in seconds
//   MODES             ['per-log', 'shared'] — the capacity select's values
//   FIELDS            the input keys, in form order (below)
//
//   plan(input) → result
//     input: {
//       intervalCount   interval-logged points — a whole number, ≥ 0
//       intervalValue   logging interval, in intervalUnit — > 0
//       intervalUnit    's' | 'min' | 'h'
//       covCount        change-of-value points — a whole number, ≥ 0
//       covRate         changes per hour, per point — ≥ 0, and > 0
//                       while covCount > 0
//       capacity        records — a whole number, > 0
//       mode            'per-log' | 'shared'
//       targetDays      retention target, days — > 0
//     }
//     Numbers arrive as the page's parseFloat() of each field, so an
//     empty or garbled field is NaN and fails its check. Every numeric
//     field is checked, even on a side whose count is 0 (validate-and-
//     mute, CLAUDE.md "JS patterns": anything not finite mutes the
//     outputs, whichever side it sits on); the select values are
//     the page's own, so an unknown unit or mode THROWS a RangeError — a
//     programming error, never a reader-facing message.
//
//     Invalid → { ok: false, fields: [keys to fix], message }
//       `message` is the short sentence the page's .failure-callout shows.
//       Both counts at 0 names both fields. A figure too large to compute
//       honestly (anything non-finite, or a whole-number answer above
//       Number.MAX_SAFE_INTEGER) gives TOO_LARGE plus "Check the …",
//       naming the inputs that figure is worked from; those inputs are
//       the fields. Where several figures are too large, the first in
//       plan()'s list decides.
//
//     Valid → {
//       ok: true, mode, targetDays,
//       intervalSeconds        the interval, converted to seconds
//       perPoint: { interval, cov }     records per day for ONE point
//                                       of each kind (null = side absent)
//       allPerDay              all points together, records per day
//       days: { interval, cov, shared } UNROUNDED days of history.
//                                       per-log fills interval/cov;
//                                       shared fills shared; the rest null
//       holds: { interval, cov, shared } booleans against the target,
//                                       same nulls as days
//       verdict: { state: 'ok'|'warn'|'error', text }
//       capacityNeeded         whole records, rounded UP: per log (the
//                              faster-filling kind decides) or in all;
//                              never under 1
//       shortestInterval       null when there are no interval points;
//                              else { seconds } (whole seconds, rounded
//                              UP) or { impossible: true, covRecords }
//                              when, with a shared capacity, the
//                              change-of-value points alone need the
//                              whole capacity (or more) over the target
//       formula                the .result-formula line: the arithmetic
//                              with the reader's own numbers, exact
//                              operands throughout, '=' for an exact
//                              result and '≈' for a rounded one; a
//                              shortest interval worked out under one
//                              second is said in words instead
//     }
//
//   Formatting (pure, 'en-US' grouping so Node and Chromium agree):
//   formatNumber(x)     up to 2 decimals, grouped; 2 significant digits
//                       under 0.01 so a small rate never reads as 0
//   formatExact(x)      the shortest round-trip form of x, grouped —
//                       how the page echoes a number the reader typed
//   floorTenths(x)      ⌊10x⌋ as an integer, after float-noise cleanup
//   formatDays(d, target)
//                       '10.4 days', rounded DOWN to a tenth; under two
//                       days also '(33.3 hours)', likewise rounded down.
//                       Given the target, it rounds down to as many
//                       decimal places as the target is written with
//                       when that is more than one, up to MAX_PLACES:
//                       '29.95 days' against a 29.95-day target; fewer
//                       for a figure that would overflow at that many
//   formatDuration(s)   whole seconds as '43 min 12 s' (d / h / min / s,
//                       zero parts omitted)
//
// ── ROUNDING, AND WHY IT GOES THE WAY IT DOES ───────────────────────
// The verdict is decided on UNROUNDED values. Days and hours on screen
// are rounded DOWN, so a log that falls short can never be displayed as
// the target figure: the figure shown is at most d, and d < target. To a
// tenth that is ⌊10d⌋/10 ≤ d < target. They are rounded to the
// target's own decimal places when it has more than one (up to
// MAX_PLACES, fewer for a figure that would overflow at that many), so
// a log that holds a target written to that many places is not
// displayed below it either, unless it is short of it by no more
// than the verdict's float-noise tolerance (EPS, below): 29.958 days
// against a 29.95-day target reads 29.95, where a tenth would read 29.9.
// A target written to more places than MAX_PLACES can still sit above
// the figure shown. What would meet the target is rounded UP (capacity
// to a whole record, interval to a whole second), so the figure shown
// always does meet it.
// One concession to binary floating point: 0.7 changes an hour should
// be 0.7 × 24 = 16.8 records a day, but comes out 16.799999999999997,
// so 30 days of it is 503.9999999999999 where 504 is meant. Every
// comparison and every floor/ceil therefore treats a value within a
// relative EPS (1e-9) of a whole number — or of the target — as equal
// to it. That is float-noise cleanup at the ninth significant digit,
// not display rounding. The spec's grid sweeps are what pin it (that
// 0.7 rate is in the grid): with EPS at 0, the capacity-needed and
// shortest-interval sweeps fail. The exact-boundary test does not touch
// it, because its arithmetic is exact.
// For snapping to a whole number the tolerance is also capped at
// SNAP_MAX, a thousandth: relative EPS alone reaches half a unit once a
// figure passes half a billion, and from there it would round a
// capacity needed to the nearest record, down included, instead of up
// (codebase-issues #350). For a figure so large that float noise itself
// is more than a thousandth, a whole answer that should come out exact
// may come out one higher, and a days figure one step lower in its last
// place: both the safe direction. The verdict keeps the relative
// tolerance, so it can call a capacity one record under the capacity
// needed enough.
// ──────────────────────────────────────────────────────────────────────

'use strict';

const TrendCapacity = (function () {
    'use strict';

    const SECONDS_PER_DAY = 86400;
    const HOURS_PER_DAY = 24;
    const UNIT_SECONDS = Object.freeze({ s: 1, min: 60, h: 3600 });
    const MODES = Object.freeze(['per-log', 'shared']);
    const FIELDS = Object.freeze([
        'intervalCount', 'intervalValue', 'intervalUnit',
        'covCount', 'covRate', 'capacity', 'mode', 'targetDays',
    ]);
    const EPS = 1e-9;
    const SNAP_MAX = 1e-3;
    // The most decimal places a days or hours figure is shown to.
    const MAX_PLACES = 3;
    const TOO_LARGE = 'The figures are too large to work out.';
    // What TOO_LARGE's "Check the …" calls each input, after its label.
    const FIELD_NAMES = Object.freeze({
        intervalCount: 'interval-logged points', intervalValue: 'logging interval',
        covCount: 'change-of-value points', covRate: 'changes per hour',
        capacity: 'capacity', targetDays: 'retention target',
    });

    // ── Float-noise cleanup ──────────────────────────────────────────
    function snap(x) {
        const r = Math.round(x);
        return Math.abs(x - r) <= Math.min(EPS * Math.max(1, Math.abs(x)), SNAP_MAX) ? r : x;
    }
    function atLeast(a, b) {
        return a >= b || (b - a) <= EPS * Math.max(1, Math.abs(b));
    }
    function ceilWhole(x) { return Math.ceil(snap(x)); }
    // ⌊x × 10^places⌋ as an integer, after float-noise cleanup.
    function floorPlaces(x, places) { return Math.floor(snap(x * Math.pow(10, places))); }
    function floorTenths(x) { return floorPlaces(x, 1); }
    // How many decimal places a days figure takes beside this target: as
    // many as the target is written with, at least one, at most
    // MAX_PLACES. A target String() writes in exponent form (under a
    // millionth of a day, or 1e21 and up) takes one.
    function placesFor(target, d) {
        const s = String(target);
        const dot = s.indexOf('.');
        let k = (dot === -1 || /e/i.test(s)) ? 1 : Math.min(MAX_PLACES, Math.max(1, s.length - dot - 1));
        // Fewer places where d × 10^k would overflow.
        while (k > 1 && !isFinite(d * Math.pow(10, k))) k -= 1;
        return k;
    }

    // ── Formatting ───────────────────────────────────────────────────
    // Built once: a fresh toLocaleString() per figure builds a formatter
    // per call, which is what an input event re-paints a dozen times.
    const NF_2DP = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
    const NF_2SIG = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 2 });
    // NF_PLACES[k]: exactly k decimal places, for k from 1 to MAX_PLACES.
    const NF_PLACES = {};
    for (let k = 1; k <= MAX_PLACES; k += 1) {
        NF_PLACES[k] = new Intl.NumberFormat('en-US', { minimumFractionDigits: k, maximumFractionDigits: k });
    }
    function formatNumber(x) {
        if (x !== 0 && Math.abs(x) < 0.01) return NF_2SIG.format(x);
        return NF_2DP.format(x);
    }
    function group(intPart) {
        return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    }
    function formatExact(x) {
        const s = String(x);
        if (/e/i.test(s)) return s;
        const neg = s.charAt(0) === '-';
        const body = neg ? s.slice(1) : s;
        const dot = body.indexOf('.');
        const intPart = dot === -1 ? body : body.slice(0, dot);
        const frac = dot === -1 ? '' : body.slice(dot);
        return (neg ? '-' : '') + group(intPart) + frac;
    }
    // Days, and hours under two days, rounded down to
    // placesFor(target, d) places; to a tenth when no target is given.
    function formatDays(d, target) {
        const k = target === undefined ? 1 : placesFor(target, d);
        const step = Math.pow(10, k);
        const text = (n) => NF_PLACES[k].format(n / step);
        const under = 'under ' + text(1);
        const t = floorPlaces(d, k);
        const daysPart = (t > 0 ? text(t) : under) + ' days';
        if (!(d < 2)) return daysPart;
        const h = floorPlaces(d * HOURS_PER_DAY, k);
        const hoursPart = (h > 0 ? text(h) : under) + ' hours';
        return daysPart + ' (' + hoursPart + ')';
    }
    function formatDuration(seconds) {
        if (!Number.isInteger(seconds) || seconds < 0) {
            throw new RangeError('formatDuration takes whole seconds, got ' + seconds);
        }
        if (seconds === 0) return '0 s';
        const parts = [];
        let rest = seconds;
        const d = Math.floor(rest / SECONDS_PER_DAY); rest -= d * SECONDS_PER_DAY;
        const h = Math.floor(rest / 3600); rest -= h * 3600;
        const m = Math.floor(rest / 60); rest -= m * 60;
        if (d) parts.push(group(String(d)) + ' d');
        if (h) parts.push(h + ' h');
        if (m) parts.push(m + ' min');
        if (rest) parts.push(rest + ' s');
        return parts.join(' ');
    }
    function dayWord(t) { return t === 1 ? 'day' : 'days'; }

    // ── Validation ───────────────────────────────────────────────────
    function fail(fields, message) { return { ok: false, fields: fields, message: message }; }
    const isNum = (x) => typeof x === 'number' && isFinite(x);
    const isCount = (x) => Number.isInteger(x) && x >= 0;

    function validate(input) {
        if (!input || typeof input !== 'object') throw new TypeError('plan() takes an input object');
        if (!Object.prototype.hasOwnProperty.call(UNIT_SECONDS, input.intervalUnit)) {
            throw new RangeError('unknown interval unit: ' + input.intervalUnit);
        }
        if (MODES.indexOf(input.mode) === -1) throw new RangeError('unknown capacity mode: ' + input.mode);

        const ic = input.intervalCount;
        if (!isNum(ic)) return fail(['intervalCount'], 'Enter how many interval-logged points there are, or 0 for none.');
        if (!isCount(ic)) return fail(['intervalCount'], 'Interval-logged points must be a whole number, 0 or more.');
        const iv = input.intervalValue;
        if (!isNum(iv) || iv <= 0) return fail(['intervalValue'], 'Enter a logging interval greater than 0.');
        const cc = input.covCount;
        if (!isNum(cc)) return fail(['covCount'], 'Enter how many change-of-value points there are, or 0 for none.');
        if (!isCount(cc)) return fail(['covCount'], 'Change-of-value points must be a whole number, 0 or more.');
        const cr = input.covRate;
        if (!isNum(cr)) return fail(['covRate'], 'Enter your estimate of changes per hour, per point.');
        if (cr < 0) return fail(['covRate'], 'Changes per hour cannot be negative.');
        if (cr === 0 && cc > 0) {
            return fail(['covRate'], 'Changes per hour must be above 0 while there are change-of-value points. Set those points to 0 to leave them out.');
        }
        const cap = input.capacity;
        if (!isNum(cap) || cap <= 0) return fail(['capacity'], 'Enter a capacity greater than 0 records.');
        if (!Number.isInteger(cap)) return fail(['capacity'], 'Capacity counts records, so it must be a whole number.');
        const t = input.targetDays;
        if (!isNum(t) || t <= 0) return fail(['targetDays'], 'Enter a retention target greater than 0 days.');
        if (ic === 0 && cc === 0) {
            return fail(['intervalCount', 'covCount'], 'Both point counts are 0. Enter at least one interval-logged or change-of-value point.');
        }
        return null;
    }

    // ── Verdict sentences ────────────────────────────────────────────
    function verdictOf(mode, days, holds, target) {
        const T = formatExact(target);
        const asked = ' of the ' + T + ' asked for.';
        if (mode === 'shared') {
            return holds.shared
                ? { state: 'ok', text: 'Holds the target of ' + T + ' ' + dayWord(target) + '.' }
                : { state: 'error', text: 'Falls short: holds ' + formatDays(days.shared, target) + asked };
        }
        const hasI = holds.interval !== null;
        const hasC = holds.cov !== null;
        const allHold = (!hasI || holds.interval) && (!hasC || holds.cov);
        if (allHold) return { state: 'ok', text: 'Holds the target of ' + T + ' ' + dayWord(target) + '.' };
        if (hasI && hasC) {
            if (holds.interval) {
                return { state: 'warn', text: 'Interval logs hold it, change-of-value logs fall short: ' + formatDays(days.cov, target) + asked };
            }
            if (holds.cov) {
                return { state: 'warn', text: 'Change-of-value logs hold it, interval logs fall short: ' + formatDays(days.interval, target) + asked };
            }
            return {
                state: 'error',
                text: 'Falls short: interval logs hold ' + formatDays(days.interval, target) +
                    ' and change-of-value logs ' + formatDays(days.cov, target) + ',' + asked,
            };
        }
        return { state: 'error', text: 'Falls short: holds ' + formatDays(hasI ? days.interval : days.cov, target) + asked };
    }

    // ── The formula line ─────────────────────────────────────────────
    // The arithmetic with the reader's own numbers, written with EXACT
    // operands (never a rounded intermediate), so each step closes. A
    // result is joined by '=' when the figure shown is the exact value
    // to within snap()'s tolerance; anything rounded further (days down,
    // needs up) is joined by '≈'. The one exception is a shortest
    // interval worked out under one second: rounded up to a whole second
    // that is 1 s, and '≈' would join the two figures as if they were
    // close, so that step says 'is under 1 s, rounded up to 1 s'.
    // The interval is the one operand that may not be a typed number. In
    // seconds it IS the reader's number, echoed by formatExact like every
    // other. Converted from min or h, the product carries binary float
    // noise (0.03 × 60 comes out 1.7999999999999998), so it is rounded
    // at the 15th significant digit: that recovers the true product
    // whenever it has 15 digits or fewer, and stays far inside EPS when
    // it has more, so near() passes it and that step is joined by '='
    // either way.
    function exactRel(raw, shown) { return snap(raw) === shown ? '=' : '≈'; }
    function near(a, b) { return atLeast(a, b) && atLeast(b, a); }
    function daysRel(d, target) {
        const text = formatDays(d, target);
        if (/^under/.test(text)) return 'is ' + text;
        const k = placesFor(target, d);
        const exactDays = snap(d * Math.pow(10, k)) === floorPlaces(d, k);
        const exactHours = !(d < 2) ||
            snap(d * HOURS_PER_DAY * Math.pow(10, k)) === floorPlaces(d * HOURS_PER_DAY, k);
        return (exactDays && exactHours ? '= ' : '≈ ') + text;
    }
    function secondsRel(raw, seconds) {
        if (snap(raw) < 1) return 'is under 1 s, rounded up to 1 s';
        return exactRel(raw, seconds) + ' ' + formatExact(seconds) + ' s';
    }
    function formulaOf(input, r) {
        const X = formatExact;
        const hasI = r.perPoint.interval !== null;
        const hasC = r.perPoint.cov !== null;
        const I = r.intervalSeconds;
        const shownI = input.intervalUnit === 's' ? I : Number(I.toPrecision(15));
        const IS = X(shownI);
        const cap = X(input.capacity);
        const T = X(input.targetDays);
        const iRate = '86,400 ÷ ' + IS;                                  // one interval point, records/day
        const cRate = X(input.covRate) + ' × 24';                         // one change-of-value point
        const parts = [];
        if (hasI && input.intervalUnit !== 's') {
            parts.push(X(input.intervalValue) + ' ' + input.intervalUnit + ' ' + (near(I, shownI) ? '=' : '≈') + ' ' + IS + ' s.');
        }
        if (r.mode === 'per-log') {
            if (hasI) parts.push('Interval log: ' + cap + ' ÷ (' + iRate + ') ' + daysRel(r.days.interval, input.targetDays) + '.');
            if (hasC) parts.push('Change-of-value log: ' + cap + ' ÷ (' + cRate + ') ' + daysRel(r.days.cov, input.targetDays) + '.');
            const iWins = hasI && (!hasC || r.perPoint.interval >= r.perPoint.cov);
            const rawCap = input.targetDays * (iWins ? r.perPoint.interval : r.perPoint.cov);
            parts.push('Capacity needed: ' + T + ' × (' + (iWins ? iRate : cRate) + ') ' +
                exactRel(rawCap, r.capacityNeeded) + ' ' + formatExact(r.capacityNeeded) + ' records per log.');
            if (hasI) {
                const rawSec = input.targetDays * SECONDS_PER_DAY / input.capacity;
                parts.push('Shortest interval: ' + T + ' × 86,400 ÷ ' + cap + ' ' +
                    secondsRel(rawSec, r.shortestInterval.seconds) + '.');
            }
            return parts.join(' ');
        }
        const iAll = hasI ? X(input.intervalCount) + ' × ' + iRate : '';
        const cAll = hasC ? X(input.covCount) + ' × ' + cRate : '';
        const all = [iAll, cAll].filter(Boolean).join(' + ');
        parts.push('All logs: ' + cap + ' ÷ (' + all + ') ' + daysRel(r.days.shared, input.targetDays) + '.');
        parts.push('Capacity needed: ' + T + ' × (' + all + ') ' +
            exactRel(input.targetDays * r.allPerDay, r.capacityNeeded) + ' ' + formatExact(r.capacityNeeded) + ' records in all.');
        if (hasI) {
            const covExpr = T + ' × ' + cAll;
            const s = r.shortestInterval;
            if (s.impossible) {
                parts.push('No interval fits: change-of-value alone needs ' + covExpr + ' ' +
                    exactRel(input.targetDays * input.covCount * r.perPoint.cov, s.covRecords) + ' ' +
                    formatExact(s.covRecords) + ' of the ' + cap + ' records.');
            } else {
                const covNeed = hasC ? input.targetDays * input.covCount * r.perPoint.cov : 0;
                const rawSec = input.intervalCount * SECONDS_PER_DAY * input.targetDays / (input.capacity - covNeed);
                const room = hasC ? '(' + cap + ' − ' + covExpr + ')' : cap;
                parts.push('Shortest interval: ' + X(input.intervalCount) + ' × 86,400 × ' + T + ' ÷ ' + room + ' ' +
                    secondsRel(rawSec, s.seconds) + '.');
            }
        }
        return parts.join(' ');
    }

    // ── The plan ─────────────────────────────────────────────────────
    function plan(input) {
        const bad = validate(input);
        if (bad) return bad;

        const ni = input.intervalCount;
        const nc = input.covCount;
        const cap = input.capacity;
        const target = input.targetDays;
        const mode = input.mode;
        const intervalSeconds = input.intervalValue * UNIT_SECONDS[input.intervalUnit];
        const hasI = ni > 0;
        const hasC = nc > 0;

        const perInterval = hasI ? SECONDS_PER_DAY / intervalSeconds : null;
        const perCov = hasC ? input.covRate * HOURS_PER_DAY : null;
        const allPerDay = (hasI ? ni * perInterval : 0) + (hasC ? nc * perCov : 0);

        const days = { interval: null, cov: null, shared: null };
        const holds = { interval: null, cov: null, shared: null };
        let capacityNeeded;
        let shortestInterval = null;

        if (mode === 'per-log') {
            if (hasI) {
                days.interval = cap / perInterval;
                holds.interval = atLeast(days.interval, target);
            }
            if (hasC) {
                days.cov = cap / perCov;
                holds.cov = atLeast(days.cov, target);
            }
            capacityNeeded = Math.max(1, ceilWhole(target * Math.max(hasI ? perInterval : 0, hasC ? perCov : 0)));
            if (hasI) shortestInterval = { seconds: Math.max(1, ceilWhole(target * SECONDS_PER_DAY / cap)) };
        } else {
            days.shared = cap / allPerDay;
            holds.shared = atLeast(days.shared, target);
            capacityNeeded = Math.max(1, ceilWhole(target * allPerDay));
            if (hasI) {
                const covNeed = hasC ? target * nc * perCov : 0;
                if (atLeast(covNeed, cap)) {
                    shortestInterval = { impossible: true, covRecords: ceilWhole(covNeed) };
                } else {
                    const seconds = ni * SECONDS_PER_DAY * target / (cap - covNeed);
                    shortestInterval = { seconds: Math.max(1, ceilWhole(seconds)) };
                }
            }
        }

        // Honesty guard: a figure that overflowed, or a whole-number answer
        // past the range a double holds exactly, is not an answer. Each
        // figure carries the inputs it is worked from; the first one that
        // fails names them.
        const pointFields = (hasI ? ['intervalCount', 'intervalValue'] : [])
            .concat(hasC ? ['covCount', 'covRate'] : []);
        const iWins = hasI && (!hasC || perInterval >= perCov);
        const secondsFields = mode === 'shared'
            ? ['intervalCount', 'capacity', 'targetDays'].concat(hasC ? ['covCount', 'covRate'] : [])
            : ['capacity', 'targetDays'];
        const checks = [
            // [figure, inputs it is worked from, a whole-number answer?]
            [intervalSeconds, ['intervalValue'], false],
            [perInterval, ['intervalValue'], false],
            [perCov, ['covRate'], false],
            [allPerDay, pointFields, false],
            [days.interval, ['intervalValue', 'capacity'], false],
            [days.cov, ['covRate', 'capacity'], false],
            [days.shared, pointFields.concat(['capacity']), false],
            [capacityNeeded, (mode === 'shared' ? pointFields : [iWins ? 'intervalValue' : 'covRate']).concat(['targetDays']), true],
            [shortestInterval && shortestInterval.seconds, secondsFields, true],
            [shortestInterval && shortestInterval.covRecords, ['covCount', 'covRate', 'targetDays'], true],
        ];
        for (const [figure, inputs, whole] of checks) {
            if (typeof figure !== 'number') continue;
            if (isFinite(figure) && !(whole && figure > Number.MAX_SAFE_INTEGER)) continue;
            const fields = FIELDS.filter((k) => inputs.indexOf(k) !== -1);
            const names = fields.map((k) => FIELD_NAMES[k]);
            const list = names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0];
            return fail(fields, TOO_LARGE + ' Check the ' + list + '.');
        }

        const result = {
            ok: true,
            mode: mode,
            targetDays: target,
            intervalSeconds: intervalSeconds,
            perPoint: { interval: perInterval, cov: perCov },
            allPerDay: allPerDay,
            days: days,
            holds: holds,
            verdict: verdictOf(mode, days, holds, target),
            capacityNeeded: capacityNeeded,
            shortestInterval: shortestInterval,
        };
        result.formula = formulaOf(input, result);
        return result;
    }

    return {
        SECONDS_PER_DAY: SECONDS_PER_DAY,
        HOURS_PER_DAY: HOURS_PER_DAY,
        UNIT_SECONDS: UNIT_SECONDS,
        MODES: MODES,
        FIELDS: FIELDS,
        TOO_LARGE: TOO_LARGE,
        plan: plan,
        formatNumber: formatNumber,
        formatExact: formatExact,
        floorTenths: floorTenths,
        formatDays: formatDays,
        formatDuration: formatDuration,
    };
})();

if (typeof window !== 'undefined') { window.TrendCapacity = TrendCapacity; }
