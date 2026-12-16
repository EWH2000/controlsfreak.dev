// Engine-direct tests for /scripts/pid-strip.js — the PID tuner's trend
// history. Same vm pattern as pid-engine.spec.js: the file touches no DOM
// at load time, so it loads straight into a vm context. The ring buffer is
// tested here because a page test cannot see it: the page exposes only the
// loop's sample count, which keeps growing whatever the buffer holds.

const fs   = require('node:fs');
const path = require('node:path');
const vm   = require('node:vm');
const { test, expect } = require('@playwright/test');

function loadStrip() {
    const src = fs.readFileSync(
        path.join(__dirname, '..', 'html', 'scripts', 'pid-strip.js'),
        'utf8',
    );
    return vm.runInNewContext(src + '\n; ({ createPidHistory, pidStripAxisLabel })', {});
}

const { createPidHistory, pidStripAxisLabel } = loadStrip();

const sample = (t) => ({ t, meas: 70, sp: 70, u: 62.5 });
const ticks = (h) => {
    const out = [];
    for (let i = 0; i < h.size; i++) if (h.at(i).tick) out.push({ i, tick: h.at(i).tick });
    return out;
};

test('createPidHistory keeps one chart width and no more', () => {
    const h = createPidHistory(601);
    for (let i = 0; i < 1800; i++) h.push(sample(i));
    expect(h.size).toBe(601);
    expect(h.at(0).t).toBe(1199);
    expect(h.at(600).t).toBe(1799);
    expect(h.at(601)).toBeUndefined();
    h.clear();
    expect(h.size).toBe(0);
    // the default capacity is one chart width too
    const d = createPidHistory();
    for (let i = 0; i < 700; i++) d.push(sample(i));
    expect(d.size).toBe(601);
});

test('change ticks ride their sample, merge for tuning, and expire', () => {
    const h = createPidHistory(601);
    for (let i = 0; i < 601; i++) h.push(sample(i));

    h.markTick('L+');
    h.push(sample(601));
    expect(h.at(h.size - 1).tick).toBe('L+');
    for (let i = 0; i < 601; i++) h.push(sample(602 + i));
    expect(ticks(h)).toEqual([]);                       // expired with its sample

    h.markTick('T');
    for (let i = 0; i < 10; i++) h.push(sample(2000 + i));
    h.markTick('T');
    h.push(sample(2010));
    expect(ticks(h)).toEqual([{ i: h.size - 1, tick: 'T' }]);   // moved, not doubled

    for (let i = 0; i < 40; i++) h.push(sample(2011 + i));
    h.markTick('T');
    h.push(sample(2051));
    expect(ticks(h).map((x) => x.tick)).toEqual(['T', 'T']);   // 41 samples apart: two

    // a non-tuning tick is never merged
    h.markTick('SP');
    h.push(sample(2052));
    h.markTick('SP');
    h.push(sample(2053));
    expect(ticks(h).filter((x) => x.tick === 'SP')).toHaveLength(2);

    // two changes before the next sample land on consecutive samples
    h.markTick('L+');
    h.markTick('T');
    h.push(sample(2054));
    h.push(sample(2055));
    expect(h.at(h.size - 2).tick).toBe('L+');
    expect(h.at(h.size - 1).tick).toBe('T');

    h.clear();
    h.markTick('L−');
    h.clear();
    h.push(sample(0));
    expect(h.at(0).tick).toBe('');                      // clear drops a waiting tick
});

test('the time axis reads seconds on the fan and minutes elsewhere', () => {
    expect(pidStripAxisLabel('fast', 48)).toBe('48 s');
    expect(pidStripAxisLabel('fast', -20)).toBe('−20 s');
    expect(pidStripAxisLabel('med', 732)).toBe('12.2 min');
    expect(pidStripAxisLabel('med', 720)).toBe('12 min');
    expect(pidStripAxisLabel('slow', -1200)).toBe('−20 min');
    expect(pidStripAxisLabel('med', 0)).toBe('0 min');
});
