// Engine-direct tests for /scripts/pid-strip.js — the PID tuner's trend
// history, and a pin on its drawing with the day in the building off. Same
// vm pattern as pid-engine.spec.js: the file touches no DOM at load time,
// so it loads straight into a vm context. The ring buffer is tested here
// because a page test cannot see it: the page exposes only the loop's
// sample count, which keeps growing whatever the buffer holds.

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

// ── The day-off drawing, pinned ───────────────────────────────────────
// With the day in the building off, drawPidStrip must draw the same
// strokes, fills and text, in the same order and with the same arguments,
// as it did before the day existed. Every call it makes on the 2-D
// context, and every property it sets, is recorded, and the record is
// hashed. The hashes were taken on the strip as it stood before the day
// changed it (5fc7728), so a change that moves one stroke of the day-off
// picture fails here.
//
// The fixtures: each equipment, running and paused, in US units and in
// metric, at a laptop's and a phone's canvas, over a history built from a
// fixed formula (no random source) with the four change ticks, two of
// them close enough to stagger. The summer 2-way valve's reflected scene
// is a fifth case. None of them passes an option or a tick code the
// day-off page never passes.
const crypto = require('node:crypto');

function loadStripDrawing(units) {
    const src = fs.readFileSync(
        path.join(__dirname, '..', 'html', 'scripts', 'pid-strip.js'),
        'utf8',
    );
    const ctx = { window: { devicePixelRatio: 2 } };
    if (units) ctx.Units = units;
    return vm.runInNewContext(src + '\n; ({ createPidHistory, drawPidStrip })', ctx);
}

// A stand-in for units.js's display and suffix calls, in either state.
function unitsStub(state) {
    const us = state === 'us';
    return {
        current: () => state,
        display: {
            temp: (f) => (us ? f : (f - 32) * 5 / 9),
            staticPressure: (p) => (us ? p : p * 248.84),
        },
        suffix: {
            temp: () => (us ? '°F' : '°C'),
            staticPressure: () => (us ? 'in. w.c.' : 'Pa'),
        },
    };
}

// A 2-D context that records what is done to it.
function recorder() {
    const log = [];
    const ctx = {};
    for (const m of ['setTransform', 'fillRect', 'beginPath', 'moveTo', 'lineTo', 'stroke',
        'strokeRect', 'fillText', 'save', 'restore', 'rect', 'clip', 'closePath', 'fill', 'setLineDash']) {
        ctx[m] = (...a) => { log.push(m + '(' + a.map((v) => JSON.stringify(v)).join(',') + ')'); };
    }
    for (const p of ['fillStyle', 'strokeStyle', 'lineWidth', 'font', 'textAlign', 'textBaseline',
        'lineJoin', 'globalAlpha']) {
        let v;
        Object.defineProperty(ctx, p, {
            get: () => v,
            set: (x) => { v = x; log.push(p + '=' + JSON.stringify(x)); },
        });
    }
    return { ctx, log };
}

const STRIP_TOKENS = {
    surface: '#surface', border: '#border', faint: '#faint', dim: '#dim', text: '#text',
    accent: '#accent', band: '#band', blue: '#blue', load: '#load', tune: '#tune',
};
const STRIP_PROC = {
    fast:  { win: 80,   sp: 1.5, bias: 0,  dec: 2 },
    med:   { win: 480,  sp: 70,  bias: 55, dec: 1 },
    slow:  { win: 2400, sp: 72,  bias: 65, dec: 1 },
    vhigh: { win: 600,  sp: 70,  bias: 55, dec: 1 },
    summer: { win: 480, sp: 55,  bias: 70, dec: 1 },
};

function stripDigest(units, key, paused, W, H) {
    const { createPidHistory: mk, drawPidStrip: draw } = loadStripDrawing(units);
    const proc = STRIP_PROC[key];
    const procKey = key === 'summer' ? 'med' : key;
    const h = mk(601);
    const dt = proc.win / 600;
    const span = Math.abs(proc.sp - proc.bias);
    for (let i = 0; i < 900; i++) {
        if (i === 700) h.markTick('L+');
        if (i === 760) h.markTick('T');
        if (i === 764) h.markTick('SP');
        if (i === 850) h.markTick('L−');
        h.push({
            t: (i - 601) * dt,
            meas: proc.sp + 0.2 * span * Math.sin(i / 37) * Math.exp(-((i - 700) * (i - 700)) / 40000),
            sp: proc.sp + (i >= 764 ? 0.1 * span : 0),
            u: 62.5 + 35 * Math.sin(i / 23),
        });
    }
    const { ctx, log } = recorder();
    const canvas = { clientWidth: W, clientHeight: H, width: 0, height: 0, getContext: () => ctx };
    draw(canvas, h, { procKey, proc, tokens: STRIP_TOKENS, paused });
    return crypto.createHash('sha256').update(log.join('\n')).digest('hex').slice(0, 16)
        + ':' + log.length;
}

function stripDigests() {
    const out = {};
    for (const state of ['us', 'metric']) {
        for (const key of Object.keys(STRIP_PROC)) {
            for (const paused of [false, true]) {
                for (const [W, H] of [[1100, 330], [330, 290]]) {
                    out[`${state} ${key} ${paused ? 'paused' : 'running'} ${W}x${H}`] = stripDigest(unitsStub(state), key, paused, W, H);
                }
            }
        }
    }
    return out;
}

// Taken on 5fc7728, before the day changed pid-strip.js.
const STRIP_PINNED = {
    'metric fast paused 1100x330': '1c2d2c78bc91be28:3165',
    'metric fast paused 330x290': '9e4e05316935fc75:3165',
    'metric fast running 1100x330': '9698e9b82e14157f:3160',
    'metric fast running 330x290': 'b7f688dcfc4bbbaa:3160',
    'metric med paused 1100x330': '6a7871fec9e677ac:3165',
    'metric med paused 330x290': '7038d6d2fd40764d:3165',
    'metric med running 1100x330': '484616d7bdd43528:3160',
    'metric med running 330x290': '3c33a903d865715d:3160',
    'metric slow paused 1100x330': 'a0ca3024f08e1cb9:3165',
    'metric slow paused 330x290': 'c2c51c36a970631b:3165',
    'metric slow running 1100x330': 'f8c83099d101b118:3160',
    'metric slow running 330x290': '6557795ceef7c914:3160',
    'metric summer paused 1100x330': 'bd7d57c6cad79ec1:3165',
    'metric summer paused 330x290': '6cf9343d4ba51029:3165',
    'metric summer running 1100x330': '3398133b225d3ae8:3160',
    'metric summer running 330x290': '9c232ac33d512c1f:3160',
    'metric vhigh paused 1100x330': '5236ea9c65c2a9f0:3176',
    'metric vhigh paused 330x290': '89a31e5b8263830d:3176',
    'metric vhigh running 1100x330': '05d34dfb2b6e548e:3171',
    'metric vhigh running 330x290': '6d61732718505049:3171',
    'us fast paused 1100x330': '92e7f8223062ca10:3165',
    'us fast paused 330x290': '2022c9c10af006a8:3165',
    'us fast running 1100x330': 'f0fb86738dc79a2e:3160',
    'us fast running 330x290': '19948fc354c6a113:3160',
    'us med paused 1100x330': 'dfc97410697efa60:3165',
    'us med paused 330x290': '424ec9274c21ac5b:3165',
    'us med running 1100x330': 'b4fab2f4748cb3c3:3160',
    'us med running 330x290': '5e99ad9d2b643716:3160',
    'us slow paused 1100x330': 'df8a2fe50ca66623:3165',
    'us slow paused 330x290': '89802bd3b95df1f3:3165',
    'us slow running 1100x330': 'ed08e0cdd952f83f:3160',
    'us slow running 330x290': 'c8b246ad17ae02f8:3160',
    'us summer paused 1100x330': '5fc4d9ef2cdd3ed4:3165',
    'us summer paused 330x290': 'bbfb8512c56b2fb5:3165',
    'us summer running 1100x330': 'da07556cc84ef23b:3160',
    'us summer running 330x290': 'd275c569f195449a:3160',
    'us vhigh paused 1100x330': '263dd63f3e9ce529:3176',
    'us vhigh paused 330x290': '64cc66beb3bb4ad1:3176',
    'us vhigh running 1100x330': '460f46973ae885f3:3171',
    'us vhigh running 330x290': '9493b4444cde30c7:3171',
};

test('drawPidStrip draws the day-off trend exactly as it did before the day', () => {
    expect(stripDigests()).toEqual(STRIP_PINNED);
});

// The four things only the page with the day on asks for: a gap while the
// air handler is off, a fitted range, the schedule's ticks in the dim
// token, and a corner tag of the page's choosing.
test('with the day on: gaps, a fitted range, OCC / UNOCC ticks and the corner tag', () => {
    const { createPidHistory: mk, drawPidStrip: draw } = loadStripDrawing(unitsStub('us'));
    const proc = STRIP_PROC.med;
    const h = mk(601);
    for (let i = 0; i < 601; i++) {
        const off = i < 200;
        if (i === 200) h.markTick('OCC');
        // the start from rest: up from 55 °F, past the fixed range's 65.5
        h.push({ t: i * 0.8, meas: off ? null : 55 + 15 * Math.min(1, (i - 200) / 100), sp: off ? null : 70, u: off ? 0 : 80 });
    }
    const { ctx, log } = recorder();
    const canvas = { clientWidth: 1100, clientHeight: 330, width: 0, height: 0, getContext: () => ctx };
    draw(canvas, h, { procKey: 'med', proc, tokens: STRIP_TOKENS, paused: false, fit: true,
        tag: 'AIR HANDLER OFF', axisLabel: (t) => 'clock ' + t });
    const text = log.filter((l) => l.startsWith('fillText(')).join('\n');
    expect(text).toContain('"AIR HANDLER OFF"');
    expect(text).toContain('"clock ');
    // the fitted range reaches below the start's 55 °F: its bottom label
    const bottom = log.filter((l) => /^fillText\("\d+\.\d",44,/.test(l));
    expect(bottom.length, 'three value labels').toBeGreaterThanOrEqual(3);
    const lows = bottom.map((l) => parseFloat(l.slice(10)));
    expect(Math.min(...lows)).toBeLessThan(55);
    // the OCC tick is drawn in the dim token, its text included
    const at = log.findIndex((l) => l.startsWith('fillText("OCC",'));
    expect(at).toBeGreaterThan(0);
    expect(log.slice(0, at).reverse().find((l) => l.startsWith('fillStyle='))).toBe('fillStyle="#dim"');
    // with the first 200 samples off, the reading path starts at the first
    // sample that has one: the first moveTo after the accent stroke style
    const acc = log.indexOf('strokeStyle="#accent"');
    const firstMove = log.slice(acc).find((l) => l.startsWith('moveTo('));
    const xFirst = parseFloat(firstMove.slice(7));
    expect(xFirst).toBeGreaterThan(50 + (1100 - 60) * 199 / 600);
});
