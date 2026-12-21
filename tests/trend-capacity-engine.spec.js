// Engine-direct tests for /scripts/trend-capacity-engine.js — the
// arithmetic behind /tools/trend-capacity-planner.html. Lives
// under tests/*.spec.js so the same `npm test` (Playwright) runner picks
// it up: Playwright workers are Node processes, and the `page` fixture is
// simply unused here. Same vm loader as psychro-engine.spec.js — the
// engine ends in `const TrendCapacity = (function () { … })();` plus a
// window guard, so a trailing `; TrendCapacity;` makes runInNewContext
// hand the engine back.
//
// WHAT IS PINNED, AND AGAINST WHAT. The expected figures below are worked
// by hand in the comments beside them (86,400 seconds in a day, 24 hours
// in a day, nothing else), never by calling the engine. The sweeps then
// check the three promises the page makes about rounding, over a grid of
// inputs, by property rather than by value:
//   1. the verdict is decided on unrounded values;
//   2. days shown are rounded DOWN, so a shortfall never displays as the
//      target figure (or above it);
//   3. what would meet the target is rounded UP, so the capacity and the
//      interval shown do meet it — and one record less, or one second
//      less, does not.

const fs   = require('node:fs');
const path = require('node:path');
const vm   = require('node:vm');
const { test, expect } = require('@playwright/test');

const ENGINE = path.join(__dirname, '..', 'html', 'scripts', 'trend-capacity-engine.js');

function loadEngine() {
    // Leading `;` defends against ASI gluing the trailer onto the IIFE.
    return vm.runInNewContext(fs.readFileSync(ENGINE, 'utf8') + '\n; TrendCapacity;', {});
}

// Objects made inside the vm carry that realm's prototypes, which
// toEqual's type check would trip on; a JSON round trip normalises them.
const plain = (v) => JSON.parse(JSON.stringify(v));

// The page's seeded example (also the base every case below edits).
const SEED = Object.freeze({
    intervalCount: 20, intervalValue: 15, intervalUnit: 'min',
    covCount: 5, covRate: 6,
    capacity: 1000, mode: 'per-log', targetDays: 30,
});
const withSeed = (o) => Object.assign({}, SEED, o);

// Parse the days figure a shortfall verdict prints ("holds 29.9 days" /
// "logs fall short: 6.9 days" / "under 0.1 days", or "29.94 days" beside
// a target written in hundredths). Returns every figure the sentence
// states, as numbers (0.1 for "under 0.1").
function shownDays(text) {
    const out = [];
    const re = /(under )?([\d,]+\.\d+) days/g;
    let m;
    while ((m = re.exec(text))) out.push(parseFloat(m[2].replace(/,/g, '')));
    return out;
}

test.describe('trend-capacity engine: shape and purity', () => {

    test('constants', () => {
        const E = loadEngine();
        expect(E.SECONDS_PER_DAY).toBe(86400);
        expect(E.HOURS_PER_DAY).toBe(24);
        expect(plain(E.UNIT_SECONDS)).toEqual({ s: 1, min: 60, h: 3600 });
        expect(plain(E.MODES)).toEqual(['per-log', 'shared']);
        expect(plain(E.FIELDS)).toEqual([
            'intervalCount', 'intervalValue', 'intervalUnit',
            'covCount', 'covRate', 'capacity', 'mode', 'targetDays',
        ]);
    });

    test('creates exactly one global on a window, and nothing else', () => {
        const ctx = { window: {} };
        vm.runInNewContext(fs.readFileSync(ENGINE, 'utf8'), ctx);
        expect(Object.keys(ctx.window)).toEqual(['TrendCapacity']);
        expect(Object.keys(ctx), 'no property leaks onto the global object').toEqual(['window']);
    });

    // The header promises no DOM, no timers, no storage and no random
    // source; checked against the code itself, comments stripped.
    test('touches no DOM, timer, storage or random source', () => {
        const code = fs.readFileSync(ENGINE, 'utf8')
            .split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
        expect(code.length, 'sanity: the engine source was read').toBeGreaterThan(2000);
        for (const banned of ['document', 'localStorage', 'sessionStorage', 'indexedDB', 'cookie',
            'setTimeout', 'setInterval', 'requestAnimationFrame', 'Math.random', 'Date', 'navigator', 'fetch']) {
            expect(code.includes(banned), 'the engine must not reference ' + banned).toBe(false);
        }
        // The one sanctioned mention of `window` is the export guard.
        expect(code.match(/\bwindow\b/g)).toHaveLength(2);
    });

    test('carries no capacity or preset of its own', () => {
        // The only numbers in the code are the day/hour/unit constants,
        // the float tolerances and small formatting constants. 15 is
        // allowed only as `toPrecision(15)`, the significant-digit cleanup
        // of a converted interval: that call is taken out before the scan,
        // so a 15 written as a number anywhere else in the code fails. A
        // preset would arrive as a literal record count; none may.
        // Single-quoted string literals are stripped before the scan (the
        // formula's '86,400' is text), so a string that is nothing but a
        // number, the shape a preset written in quotes would take, is
        // refused on its own first.
        const code = fs.readFileSync(ENGINE, 'utf8')
            .split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
        const strings = code.match(/'(?:[^'\\\n]|\\.)*'/g) || [];
        expect(strings.length, 'sanity: the scan sees the strings').toBeGreaterThan(10);
        expect(strings.filter((q) => /^'\s*[-+]?[.,]*\d[\d.,]*\s*'$/.test(q)), 'a string literal that is only a number').toEqual([]);
        expect(code.includes('toPrecision(15)'), 'sanity: the one place 15 is needed').toBe(true);
        const scanned = code
            .replace(/'(?:[^'\\\n]|\\.)*'/g, "''")
            .split('toPrecision(15)').join('toPrecision()');
        const literals = new Set((scanned.match(/\b\d+(\.\d+)?(e-?\d+)?\b/g) || []));
        expect(literals.has('86400'), 'sanity: the scan sees the code').toBe(true);
        for (const n of literals) {
            expect(['0', '1', '2', '3', '10', '24', '60', '3600', '86400', '1e-9', '1e-3', '0.01'],
                'unexpected numeric literal ' + n).toContain(n);
        }
    });

    test('an unknown unit or mode is a programming error, not a message', () => {
        const E = loadEngine();
        expect(() => E.plan(withSeed({ intervalUnit: 'days' }))).toThrow(/unknown interval unit/);
        expect(() => E.plan(withSeed({ mode: 'pooled' }))).toThrow(/unknown capacity mode/);
        // Errors made in the vm realm fail a cross-realm toThrow(TypeError),
        // so the message is matched instead.
        expect(() => E.plan(null)).toThrow(/takes an input object/);
    });
});

test.describe('trend-capacity engine: worked cases (by hand)', () => {

    test('the seeded example: per-log, both kinds fall short', () => {
        const r = plain(loadEngine().plan(SEED));
        expect(r.ok).toBe(true);
        expect(r.intervalSeconds).toBe(900);                 // 15 min × 60
        expect(r.perPoint).toEqual({ interval: 96, cov: 144 }); // 86400 ÷ 900; 6 × 24
        expect(r.allPerDay).toBe(2640);                      // 20 × 96 + 5 × 144
        expect(r.days.interval).toBeCloseTo(10.41667, 4);    // 1000 ÷ 96
        expect(r.days.cov).toBeCloseTo(6.94444, 4);          // 1000 ÷ 144
        expect(r.days.shared).toBeNull();
        expect(r.holds).toEqual({ interval: false, cov: false, shared: null });
        expect(r.verdict).toEqual({
            state: 'error',
            text: 'Falls short: interval logs hold 10.4 days and change-of-value logs 6.9 days, of the 30 asked for.',
        });
        expect(r.capacityNeeded).toBe(4320);                 // 30 × 144 (the faster-filling kind)
        expect(r.shortestInterval).toEqual({ seconds: 2592 }); // 30 × 86400 ÷ 1000
        expect(r.formula).toBe('15 min = 900 s. Interval log: 1,000 ÷ (86,400 ÷ 900) ≈ 10.4 days. ' +
            'Change-of-value log: 1,000 ÷ (6 × 24) ≈ 6.9 days. ' +
            'Capacity needed: 30 × (6 × 24) = 4,320 records per log. ' +
            'Shortest interval: 30 × 86,400 ÷ 1,000 = 2,592 s.');
    });

    test('per-log, mixed: interval logs hold it, change-of-value logs fall short', () => {
        const r = plain(loadEngine().plan(withSeed({ capacity: 3000 })));
        expect(r.days.interval).toBeCloseTo(31.25, 6);       // 3000 ÷ 96
        expect(r.days.cov).toBeCloseTo(20.8333, 3);          // 3000 ÷ 144
        expect(r.verdict).toEqual({
            state: 'warn',
            text: 'Interval logs hold it, change-of-value logs fall short: 20.8 days of the 30 asked for.',
        });
        expect(r.shortestInterval).toEqual({ seconds: 864 }); // 30 × 86400 ÷ 3000
    });

    test('per-log, mixed the other way round', () => {
        // 1 min interval: 1440 records/day; 1 change an hour: 24/day.
        // 10,000 records: 6.94 days interval, 416.7 days change-of-value.
        const r = plain(loadEngine().plan(withSeed({ intervalValue: 1, covRate: 1, capacity: 10000 })));
        expect(r.perPoint).toEqual({ interval: 1440, cov: 24 });
        expect(r.verdict).toEqual({
            state: 'warn',
            text: 'Change-of-value logs hold it, interval logs fall short: 6.9 days of the 30 asked for.',
        });
        expect(r.capacityNeeded).toBe(43200);                // 30 × 1440
        expect(r.shortestInterval).toEqual({ seconds: 260 }); // 30 × 86400 ÷ 10000 = 259.2, up to 260
    });

    test('shared capacity that holds the target', () => {
        const r = plain(loadEngine().plan({
            intervalCount: 20, intervalValue: 5, intervalUnit: 'min',
            covCount: 10, covRate: 2, capacity: 50000, mode: 'shared', targetDays: 7,
        }));
        expect(r.perPoint).toEqual({ interval: 288, cov: 48 }); // 86400 ÷ 300; 2 × 24
        expect(r.allPerDay).toBe(6240);                      // 20 × 288 + 10 × 48
        expect(r.days.shared).toBeCloseTo(8.01282, 4);       // 50000 ÷ 6240
        expect(r.days.interval).toBeNull();
        expect(r.verdict).toEqual({ state: 'ok', text: 'Holds the target of 7 days.' });
        expect(r.capacityNeeded).toBe(43680);                // 7 × 6240
        // Change-of-value share: 7 × 10 × 48 = 3360, leaving 46,640.
        // 20 × 86400 × 7 ÷ 46640 = 259.35, up to 260 s.
        expect(r.shortestInterval).toEqual({ seconds: 260 });
        expect(r.formula).toBe('5 min = 300 s. All logs: 50,000 ÷ (20 × 86,400 ÷ 300 + 10 × 2 × 24) ≈ 8.0 days. ' +
            'Capacity needed: 7 × (20 × 86,400 ÷ 300 + 10 × 2 × 24) = 43,680 records in all. ' +
            'Shortest interval: 20 × 86,400 × 7 ÷ (50,000 − 7 × 10 × 2 × 24) ≈ 260 s.');
    });

    test('shared capacity the change-of-value points alone overrun', () => {
        const r = plain(loadEngine().plan(withSeed({ mode: 'shared', capacity: 10000 })));
        expect(r.days.shared).toBeCloseTo(3.78788, 4);       // 10000 ÷ 2640
        expect(r.verdict).toEqual({ state: 'error', text: 'Falls short: holds 3.7 days of the 30 asked for.' });
        expect(r.capacityNeeded).toBe(79200);                // 30 × 2640
        // 30 × 5 × 144 = 21,600 records for change-of-value alone > 10,000.
        expect(r.shortestInterval).toEqual({ impossible: true, covRecords: 21600 });
        expect(r.formula).toContain('No interval fits: change-of-value alone needs 30 × 5 × 6 × 24 = 21,600 of the 10,000 records.');
    });

    test('exactly the whole capacity for change-of-value leaves no interval', () => {
        // 30 × 5 × 144 = 21,600: a shared capacity of exactly that leaves 0.
        const r = plain(loadEngine().plan(withSeed({ mode: 'shared', capacity: 21600 })));
        expect(r.shortestInterval).toEqual({ impossible: true, covRecords: 21600 });
        const one = plain(loadEngine().plan(withSeed({ mode: 'shared', capacity: 21601 })));
        // 20 × 86400 × 30 ÷ 1 = 51,840,000 s.
        expect(one.shortestInterval).toEqual({ seconds: 51840000 });
    });

    test('under two days the figure is also given in hours, both rounded down', () => {
        // 1 point at 1 min: 1440/day. 2000 records: 1.3889 days = 33.33 hours.
        const r = plain(loadEngine().plan({
            intervalCount: 1, intervalValue: 1, intervalUnit: 'min',
            covCount: 0, covRate: 0, capacity: 2000, mode: 'per-log', targetDays: 2,
        }));
        expect(r.days.cov).toBeNull();
        expect(r.perPoint.cov).toBeNull();
        expect(r.verdict.text).toBe('Falls short: holds 1.3 days (33.3 hours) of the 2 asked for.');
        expect(r.capacityNeeded).toBe(2880);                 // 2 × 1440
        expect(r.shortestInterval).toEqual({ seconds: 87 }); // 2 × 86400 ÷ 2000 = 86.4, up to 87
    });

    test('a count of 0 drops that side', () => {
        const E = loadEngine();
        const noCov = plain(E.plan(withSeed({ covCount: 0 })));
        expect(noCov.perPoint.cov).toBeNull();
        expect(noCov.days.cov).toBeNull();
        expect(noCov.holds.cov).toBeNull();
        expect(noCov.allPerDay).toBe(1920);                  // 20 × 96
        expect(noCov.capacityNeeded).toBe(2880);             // 30 × 96
        expect(noCov.formula).not.toContain('Change-of-value');
        const noInt = plain(E.plan(withSeed({ intervalCount: 0 })));
        expect(noInt.perPoint.interval).toBeNull();
        expect(noInt.days.interval).toBeNull();
        expect(noInt.shortestInterval).toBeNull();
        expect(noInt.allPerDay).toBe(720);                   // 5 × 144
        expect(noInt.verdict.text).toBe('Falls short: holds 6.9 days of the 30 asked for.');
        expect(noInt.formula).not.toContain('Interval log');
        // The seed's interval, with any space between figure and unit.
        expect(noInt.formula).not.toMatch(/\b15\s*min\b/);
    });

    test('the exact boundary: one record short is short, the exact capacity holds', () => {
        // 1 point at 900 s: 96/day; 30 days needs exactly 2880.
        const base = { intervalCount: 1, intervalValue: 900, intervalUnit: 's',
            covCount: 0, covRate: 0, mode: 'per-log', targetDays: 30 };
        const E = loadEngine();
        const short = plain(E.plan(Object.assign({}, base, { capacity: 2879 })));
        expect(short.verdict.text).toBe('Falls short: holds 29.9 days of the 30 asked for.'); // 29.9896
        const exact = plain(E.plan(Object.assign({}, base, { capacity: 2880 })));
        expect(exact.verdict).toEqual({ state: 'ok', text: 'Holds the target of 30 days.' });
        expect(exact.formula).toContain('= 30.0 days');
    });

    // The formula prints the interval operand exactly, never rounded to
    // two decimals, so every '=' it shows still closes.
    test('the formula prints a fractional interval exactly', () => {
        const E = loadEngine();
        const one = { intervalCount: 1, intervalUnit: 's', covCount: 0, covRate: 0, mode: 'per-log', targetDays: 30 };
        // 0.125 s: 86400 ÷ 0.125 = 691,200 records/day; 30 × 691,200 = 20,736,000.
        // 1000 ÷ 691,200 = 0.0014 days = 0.035 hours. 30 × 86400 ÷ 1000 = 2592.
        const eighth = plain(E.plan(Object.assign({}, one, { intervalValue: 0.125, capacity: 1000 })));
        expect(eighth.formula).toBe('Interval log: 1,000 ÷ (86,400 ÷ 0.125) is under 0.1 days (under 0.1 hours). ' +
            'Capacity needed: 30 × (86,400 ÷ 0.125) = 20,736,000 records per log. ' +
            'Shortest interval: 30 × 86,400 ÷ 1,000 = 2,592 s.');
        // 1.004 s: 2,160,000 ÷ (86400 ÷ 1.004) = 25 × 1.004 = 25.1 days exactly.
        // 30 × 86400 ÷ 1.004 = 2,581,673.3, up to 2,581,674.
        // 30 × 86400 ÷ 2,160,000 = 1.2 s, up to 2.
        const odd = plain(E.plan(Object.assign({}, one, { intervalValue: 1.004, capacity: 2160000 })));
        expect(odd.formula).toBe('Interval log: 2,160,000 ÷ (86,400 ÷ 1.004) = 25.1 days. ' +
            'Capacity needed: 30 × (86,400 ÷ 1.004) ≈ 2,581,674 records per log. ' +
            'Shortest interval: 30 × 86,400 ÷ 2,160,000 ≈ 2 s.');
    });

    test('a converted interval prints the true product, not its float noise', () => {
        // 0.03 min = 0.03 × 60 = 1.8 s exactly (the double product is
        // 1.7999999999999998). 86400 ÷ 1.8 = 48,000 records/day;
        // 1000 ÷ 48,000 = 0.0208 days = 0.5 hours; 30 × 48,000 = 1,440,000.
        const r = plain(loadEngine().plan({ intervalCount: 1, intervalValue: 0.03, intervalUnit: 'min',
            covCount: 0, covRate: 0, capacity: 1000, mode: 'per-log', targetDays: 30 }));
        expect(r.formula).toBe('0.03 min = 1.8 s. ' +
            'Interval log: 1,000 ÷ (86,400 ÷ 1.8) is under 0.1 days (0.5 hours). ' +
            'Capacity needed: 30 × (86,400 ÷ 1.8) = 1,440,000 records per log. ' +
            'Shortest interval: 30 × 86,400 ÷ 1,000 = 2,592 s.');
    });

    // Snapping to a whole number is capped at a thousandth, so past half
    // a billion records the capacity needed is still rounded up, not to
    // the nearest record (codebase-issues #350). One point every second
    // for 5,787.03704 days: 5,787.03704 × 86,400 = 500,000,000.256.
    test('a capacity needed past half a billion records is still rounded up', () => {
        const E = loadEngine();
        const base = { intervalCount: 1, intervalValue: 1, intervalUnit: 's', covCount: 0, covRate: 0,
            capacity: 1000, mode: 'per-log' };
        const r = E.plan(Object.assign({}, base, { targetDays: 5787.03704 }));
        expect(r.capacityNeeded).toBe(500000001);
        expect(r.formula).toContain('5,787.03704 × (86,400 ÷ 1) ≈ 500,000,001 records per log.');
        // An exact product stays exact: 10,000 × 86,400 = 864,000,000.
        const exact = E.plan(Object.assign({}, base, { targetDays: 10000 }));
        expect(exact.capacityNeeded).toBe(864000000);
        expect(exact.formula).toContain('10,000 × (86,400 ÷ 1) = 864,000,000 records per log.');
    });

    // One change-of-value point at 1e-12 changes an hour for 30 days needs
    // 30 × 1e-12 × 24 = 7.2e-10 of a record: a capacity of 1, not 0.
    test('the capacity needed is never under one record', () => {
        const E = loadEngine();
        for (const mode of ['per-log', 'shared']) {
            const input = { intervalCount: 0, intervalValue: 15, intervalUnit: 'min', covCount: 1, covRate: 1e-12,
                capacity: 1, mode, targetDays: 30 };
            const r = E.plan(input);
            expect(r.capacityNeeded, mode).toBe(1);
            expect(r.verdict.state, mode + ': one record holds it').toBe('ok');
        }
    });

    // A need under one second rounds up to 1 s, which can be many times
    // the need, so the formula says so in words instead of joining the
    // two with '≈' (codebase-issues #350). One point, 1,000,000 records, one
    // day: 1 × 86,400 ÷ 1,000,000 = 0.0864 s. At 86,400 records the need
    // is exactly 1 s, and that step is still joined by '='.
    test('a shortest interval under one second is said in words, not joined to 1 s by ≈', () => {
        const E = loadEngine();
        const one = { intervalCount: 1, intervalValue: 1, intervalUnit: 's', covCount: 0, covRate: 0, targetDays: 1 };
        const perLog = E.plan(Object.assign({}, one, { capacity: 1000000, mode: 'per-log' }));
        expect(plain(perLog.shortestInterval)).toEqual({ seconds: 1 });
        expect(perLog.formula).toContain('Shortest interval: 1 × 86,400 ÷ 1,000,000 is under 1 s, rounded up to 1 s.');
        const shared = E.plan(Object.assign({}, one, { capacity: 1000000, mode: 'shared' }));
        expect(plain(shared.shortestInterval)).toEqual({ seconds: 1 });
        expect(shared.formula).toContain('Shortest interval: 1 × 86,400 × 1 ÷ 1,000,000 is under 1 s, rounded up to 1 s.');
        // With any space around the figure, a no-break one too.
        for (const r of [perLog, shared]) expect(r.formula).not.toMatch(/≈\s*1\s*s\b/);
        const exact = E.plan(Object.assign({}, one, { capacity: 86400, mode: 'per-log' }));
        expect(exact.formula).toContain('Shortest interval: 1 × 86,400 ÷ 86,400 = 1 s.');
    });

    test('a target of one day reads "1 day"', () => {
        const r = plain(loadEngine().plan(withSeed({ capacity: 5000, targetDays: 1 })));
        expect(r.verdict.text).toBe('Holds the target of 1 day.');
    });
});

test.describe('trend-capacity engine: validate-and-mute', () => {
    const cases = [
        [{ intervalCount: NaN }, ['intervalCount'], /how many interval-logged points/],
        [{ intervalCount: 2.5 }, ['intervalCount'], /whole number/],
        [{ intervalCount: -1 }, ['intervalCount'], /whole number/],
        [{ intervalValue: NaN }, ['intervalValue'], /logging interval greater than 0/],
        [{ intervalValue: 0 }, ['intervalValue'], /logging interval greater than 0/],
        [{ intervalValue: -5 }, ['intervalValue'], /logging interval greater than 0/],
        [{ intervalValue: Infinity }, ['intervalValue'], /logging interval greater than 0/],
        [{ covCount: NaN }, ['covCount'], /how many change-of-value points/],
        [{ covCount: 1.5 }, ['covCount'], /whole number/],
        [{ covCount: -3 }, ['covCount'], /whole number/],
        [{ covRate: NaN }, ['covRate'], /your estimate/],
        [{ covRate: -1 }, ['covRate'], /cannot be negative/],
        [{ covRate: 0 }, ['covRate'], /above 0 while there are change-of-value points/],
        [{ capacity: NaN }, ['capacity'], /capacity greater than 0/],
        [{ capacity: 0 }, ['capacity'], /capacity greater than 0/],
        [{ capacity: -10 }, ['capacity'], /capacity greater than 0/],
        [{ capacity: 99.5 }, ['capacity'], /whole number/],
        [{ targetDays: NaN }, ['targetDays'], /retention target greater than 0/],
        [{ targetDays: 0 }, ['targetDays'], /retention target greater than 0/],
        [{ targetDays: -1 }, ['targetDays'], /retention target greater than 0/],
        [{ intervalCount: 0, covCount: 0 }, ['intervalCount', 'covCount'], /Both point counts are 0/],
    ];
    for (const [edit, fields, msg] of cases) {
        test(`${JSON.stringify(edit, (k, v) => (typeof v === 'number' && !isFinite(v) ? String(v) : v))} mutes`, () => {
            const r = plain(loadEngine().plan(withSeed(edit)));
            expect(r.ok).toBe(false);
            expect(r.fields).toEqual(fields);
            expect(r.message).toMatch(msg);
            expect(r.message.length, 'the callout stays short').toBeLessThan(140);
        });
    }

    test('a rate of 0 is fine while there are no change-of-value points', () => {
        const r = loadEngine().plan(withSeed({ covCount: 0, covRate: 0 }));
        expect(r.ok).toBe(true);
    });

    // Each case names the inputs of the first figure that fails, and
    // only those (codebase-issues #350).
    test('figures too large to compute honestly mute, naming the fields they come from', () => {
        const E = loadEngine();
        const check = (edit, fields, names) => {
            const r = plain(E.plan(withSeed(edit)));
            expect(r, JSON.stringify(edit)).toEqual({ ok: false, fields, message: E.TOO_LARGE + ' Check the ' + names + '.' });
        };
        // Per log, the change-of-value log fills faster (6 × 24 = 144 a
        // day against 86,400 ÷ 900 = 96), so its rate and the target
        // decide the capacity needed: 1e308 × 144 overflows.
        check({ capacity: 1e308, targetDays: 1e308 }, ['covRate', 'targetDays'], 'changes per hour and retention target');
        // 86,400 ÷ 1e-310 s overflows: one interval point's records a day.
        check({ intervalValue: 1e-310, intervalUnit: 's' }, ['intervalValue'], 'logging interval');
        // 1e306 h is past the largest double in seconds. With a shared
        // capacity the change-of-value side still gave finite figures, and
        // the formula printed the interval as "Infinity s".
        check({ intervalValue: 1e306, intervalUnit: 'h', mode: 'shared' }, ['intervalValue'], 'logging interval');
        // One point every 1e9 s, one record, a target of 1e15 days: the
        // shortest interval is 1e15 × 86,400 ÷ 1 = 8.64e19 s, past the
        // whole numbers a double holds exactly.
        const slow = { intervalCount: 1, intervalValue: 1e9, intervalUnit: 's', covCount: 0, capacity: 1, targetDays: 1e15 };
        check(slow, ['capacity', 'targetDays'], 'capacity and retention target');
        // Shared, the same interval works out as 1 × 86,400 × 1e15 ÷ 1.
        check(Object.assign({}, slow, { mode: 'shared' }), ['intervalCount', 'capacity', 'targetDays'],
            'interval-logged points, capacity and retention target');
    });
});

test.describe('trend-capacity engine: formatting', () => {

    test('formatDuration', () => {
        const E = loadEngine();
        expect(E.formatDuration(1)).toBe('1 s');
        expect(E.formatDuration(59)).toBe('59 s');
        expect(E.formatDuration(60)).toBe('1 min');
        expect(E.formatDuration(2592)).toBe('43 min 12 s');      // 43 × 60 + 12
        expect(E.formatDuration(3600)).toBe('1 h');
        expect(E.formatDuration(3605)).toBe('1 h 5 s');
        expect(E.formatDuration(90061)).toBe('1 d 1 h 1 min 1 s'); // 86400 + 3600 + 60 + 1
        expect(E.formatDuration(51840000)).toBe('600 d');         // 51,840,000 ÷ 86,400
        expect(() => E.formatDuration(1.5)).toThrow(/whole seconds/);
    });

    test('formatDays rounds down, and adds hours under two days', () => {
        const E = loadEngine();
        expect(E.formatDays(10.4166)).toBe('10.4 days');
        expect(E.formatDays(10.99)).toBe('10.9 days');
        expect(E.formatDays(2)).toBe('2.0 days');
        expect(E.formatDays(1999.99)).toBe('1,999.9 days');
        expect(E.formatDays(1.99)).toBe('1.9 days (47.7 hours)');  // 1.99 × 24 = 47.76
        expect(E.formatDays(0.05)).toBe('under 0.1 days (1.2 hours)'); // 0.05 × 24 = 1.2
        expect(E.formatDays(0.001)).toBe('under 0.1 days (under 0.1 hours)'); // 0.024 h
    });

    test('formatNumber and formatExact', () => {
        const E = loadEngine();
        expect(E.formatNumber(2640)).toBe('2,640');
        expect(E.formatNumber(205.7142857)).toBe('205.71');
        expect(E.formatNumber(0.0024)).toBe('0.0024');
        expect(E.formatExact(1000)).toBe('1,000');
        expect(E.formatExact(29.90001)).toBe('29.90001');
        expect(E.formatExact(1234567.5)).toBe('1,234,567.5');
    });
});

test.describe('trend-capacity engine: the rounding promises, swept', () => {

    // A grid that crosses every boundary kind: whole and fractional
    // intervals in each unit, rates that do and do not divide evenly,
    // both capacity modes, and targets from hours to years.
    function* grid() {
        const intervals = [[1, 's'], [7, 's'], [45, 's'], [1, 'min'], [7, 'min'], [15, 'min'], [0.5, 'h'], [1, 'h'], [2.5, 'h']];
        const covs = [[0, 0], [1, 0.25], [3, 1], [5, 6], [12, 0.7], [40, 13]];
        const counts = [0, 1, 4, 25];
        const caps = [1, 97, 1000, 2880, 50000, 1000003];
        const targets = [0.25, 1, 2, 7, 29.95, 30, 365];
        for (const [iv, unit] of intervals) for (const [nc, rate] of covs) for (const ni of counts)
            for (const cap of caps) for (const t of targets) for (const mode of ['per-log', 'shared']) {
                if (ni === 0 && nc === 0) continue;
                yield { intervalCount: ni, intervalValue: iv, intervalUnit: unit,
                    covCount: nc, covRate: rate, capacity: cap, mode, targetDays: t };
            }
    }

    // Sweeps collect failures and assert once: an expect() per grid
    // point (with a JSON label built for each) costs minutes, not seconds.
    const show = (input) => JSON.stringify(input);

    test('a shortfall never displays as the target figure, or above it', () => {
        const E = loadEngine();
        const failures = [];
        let shortfalls = 0;
        for (const input of grid()) {
            const r = E.plan(input);
            if (!r.ok || r.verdict.state === 'ok') continue;
            const text = r.verdict.text;
            const figures = shownDays(text);
            if (figures.length === 0) failures.push('no days figure: ' + text);
            // Every figure a shortfall sentence states belongs to a log that
            // falls short, so each one must sit below the target.
            for (const f of figures) {
                if (/under 0\.1 days/.test(text) && f === 0.1) continue;
                if (!(f < input.targetDays)) failures.push(text + ' | ' + show(input));
            }
            if (!text.includes(' of the ' + E.formatExact(input.targetDays) + ' asked for.')) {
                failures.push('target not echoed: ' + text);
            }
            shortfalls += 1;
        }
        expect(failures.slice(0, 10)).toEqual([]);
        expect(shortfalls, 'sanity: the grid reaches the shortfall branch').toBeGreaterThan(1000);
    });

    // The other side of the rounding (codebase-issues #350): days are
    // shown to the target's own decimal places, at least one and up
    // to three, so across this grid a log that holds is not shown below
    // the target, and, rounded down, never above its own days. One
    // point at 900 s is 86,400 ÷ 900 = 96 records a day; 2,876 ÷ 96 =
    // 29.958 days, which holds a 29.95-day target and reads 29.95 (a
    // tenth would read 29.9).
    test('across the grid, a log that holds is not displayed below the target, or above its own days', () => {
        const E = loadEngine();
        const one = E.plan({ intervalCount: 1, intervalValue: 900, intervalUnit: 's', covCount: 0, covRate: 0,
            capacity: 2876, mode: 'per-log', targetDays: 29.95 });
        expect(one.verdict.text).toBe('Holds the target of 29.95 days.');
        expect(E.formatDays(one.days.interval, 29.95)).toBe('29.95 days');
        expect(one.formula).toContain('Interval log: 2,876 ÷ (86,400 ÷ 900) ≈ 29.95 days.');

        // Above by more than float noise: 0.56 days computes as
        // 0.5599999999999999, and the engine's EPS cleanup reads it as
        // 0.56 (relative 1e-9, as in the oracle below).
        const above = (shown, exact) => shown - exact > 1e-9 * Math.max(1, exact);
        const failures = [];
        let held = 0;
        for (const input of grid()) {
            const r = E.plan(input);
            if (!r.ok) continue;
            for (const k of ['interval', 'cov', 'shared']) {
                if (r.holds[k] === null) continue;
                const d = r.days[k];
                const text = E.formatDays(d, input.targetDays);
                const m = /^(under )?([\d,]+\.\d+) days(?: \((under )?([\d,]+\.\d+) hours\))?$/.exec(text);
                if (!m) { failures.push('unread: ' + text); continue; }
                const days = parseFloat(m[2].replace(/,/g, ''));
                const hours = m[4] === undefined ? null : parseFloat(m[4].replace(/,/g, ''));
                if (!m[1] && above(days, d)) failures.push(text + ' is above ' + d + ' | ' + show(input));
                if (hours !== null && !m[3] && above(hours, d * 24)) failures.push(text + ' is above ' + d * 24 + ' h | ' + show(input));
                if (!r.holds[k]) continue;
                held += 1;
                if (m[1] || days < input.targetDays) failures.push(text + ' holds ' + input.targetDays + ' | ' + show(input));
                if (hours !== null && (m[3] || hours < input.targetDays * 24 - 1e-9)) {
                    failures.push(text + ' holds ' + input.targetDays + ' days in hours | ' + show(input));
                }
            }
        }
        expect(failures.slice(0, 10)).toEqual([]);
        expect(held, 'sanity: the grid reaches logs that hold').toBeGreaterThan(1000);
    });

    // A days figure so large that d × 10^k would overflow at the
    // target's places takes fewer places, as many as stay finite, so it
    // reads as a figure, not as ∞.
    test('a huge days figure beside a target with more places is not shown as ∞', () => {
        const E = loadEngine();
        const r = E.plan({ intervalCount: 1, intervalValue: 100000, intervalUnit: 'h', covCount: 0, covRate: 0,
            capacity: 1e303, mode: 'per-log', targetDays: 1.125 });
        expect(r.ok).toBe(true);
        expect(E.formatDays(r.days.interval, 1.125)).not.toContain('∞');
        expect(E.formatDays(r.days.interval, 1.125)).toBe(E.formatDays(r.days.interval));
        expect(r.formula).not.toContain('∞');
    });

    test('the capacity needed meets the target, and one record less does not', () => {
        const E = loadEngine();
        const failures = [];
        let checked = 0;
        for (const input of grid()) {
            const r = E.plan(input);
            if (!r.ok) continue;
            const at = E.plan(Object.assign({}, input, { capacity: r.capacityNeeded }));
            if (at.verdict.state !== 'ok') failures.push('capacity ' + r.capacityNeeded + ' falls short | ' + show(input));
            if (r.capacityNeeded > 1) {
                const less = E.plan(Object.assign({}, input, { capacity: r.capacityNeeded - 1 }));
                if (less.verdict.state === 'ok') failures.push('capacity ' + (r.capacityNeeded - 1) + ' holds | ' + show(input));
            }
            checked += 1;
        }
        expect(failures.slice(0, 10)).toEqual([]);
        expect(checked).toBeGreaterThan(5000);
    });

    test('the shortest interval holds the target, and one second less does not', () => {
        const E = loadEngine();
        const failures = [];
        let checked = 0;
        let impossible = 0;
        for (const input of grid()) {
            const r = E.plan(input);
            if (!r.ok || r.shortestInterval === null) continue;
            if (r.shortestInterval.impossible) {
                // The change-of-value points alone use the whole capacity, so
                // even a very long interval cannot hold it.
                const slow = E.plan(Object.assign({}, input, { intervalValue: 1e9, intervalUnit: 's' }));
                if (slow.verdict.state === 'ok') failures.push('impossible, yet 1e9 s holds | ' + show(input));
                impossible += 1;
                continue;
            }
            const s = r.shortestInterval.seconds;
            const holdsAt = (sec) => {
                const p = E.plan(Object.assign({}, input, { intervalValue: sec, intervalUnit: 's' }));
                return input.mode === 'shared' ? p.holds.shared : p.holds.interval;
            };
            if (holdsAt(s) !== true) failures.push(s + ' s falls short | ' + show(input));
            if (s > 1 && holdsAt(s - 1) !== false) failures.push((s - 1) + ' s holds | ' + show(input));
            checked += 1;
        }
        expect(failures.slice(0, 10)).toEqual([]);
        expect(checked).toBeGreaterThan(3000);
        expect(impossible, 'sanity: the grid reaches the no-interval branch').toBeGreaterThan(50);
    });

    // An oracle written here from the model as the page states it, not
    // from the engine: records per day, then capacity ÷ records per day,
    // compared with the target. The only shared idea is the float
    // tolerance, applied the same way (relative 1e-9).
    test('the holds flags and the verdict state agree with an independent oracle', () => {
        const E = loadEngine();
        const UNIT = { s: 1, min: 60, h: 3600 };
        const meets = (days, target) => days >= target || (target - days) <= 1e-9 * Math.max(1, target);
        const failures = [];
        const seen = new Set();
        for (const input of grid()) {
            const r = E.plan(input);
            if (!r.ok) continue;
            const perI = input.intervalCount > 0 ? 86400 / (input.intervalValue * UNIT[input.intervalUnit]) : null;
            const perC = input.covCount > 0 ? input.covRate * 24 : null;
            let want;
            if (input.mode === 'shared') {
                const all = (perI ? input.intervalCount * perI : 0) + (perC ? input.covCount * perC : 0);
                want = { interval: null, cov: null, shared: meets(input.capacity / all, input.targetDays) };
            } else {
                want = {
                    interval: perI === null ? null : meets(input.capacity / perI, input.targetDays),
                    cov: perC === null ? null : meets(input.capacity / perC, input.targetDays),
                    shared: null,
                };
            }
            const flags = [want.interval, want.cov, want.shared].filter((h) => h !== null);
            const state = flags.every(Boolean) ? 'ok' : flags.some(Boolean) ? 'warn' : 'error';
            if (JSON.stringify(plain(r.holds)) !== JSON.stringify(want)) failures.push('holds ' + JSON.stringify(plain(r.holds)) + ' | ' + show(input));
            if (r.verdict.state !== state) failures.push('state ' + r.verdict.state + ' | ' + show(input));
            seen.add(r.verdict.state);
        }
        expect(failures.slice(0, 10)).toEqual([]);
        expect([...seen].sort()).toEqual(['error', 'ok', 'warn']);
    });
});
