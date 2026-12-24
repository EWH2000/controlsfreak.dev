// ──────────────────────────────────────────────────────────────────────
// pid-strip.js — the PID tuner's scrolling trend: a fixed-size history of
// the loop's samples and the canvas painter that draws it
//
// Loaded only by simulators/pid-tuner.html, after /scripts/pid-engine.js
// and /scripts/pid-chart.js (it calls nothing from either; the page hands
// it what it needs). A classic script exposing three functions
// (createPidHistory, pidStripAxisLabel, drawPidStrip) and two constants
// (PID_STRIP_TUNE_MERGE, PID_STRIP_GRID), the same pattern as the engine.
// It touches no DOM and no `window` at load time, so
// tests/pid-strip.spec.js can load it in Node through `vm`.
//
// API:
//
//   createPidHistory(capacity = 601) → hist
//       A ring buffer of one chart width (600 intervals, so 601 samples).
//       Each sample is { t, meas, sp, u, tick }. t is in seconds of the
//       equipment's own time. With the day in the building off, it counts
//       from when the page last restarted the loop (the page load, an
//       equipment pick, a season change or the day being turned off; the
//       prefill reads negative). With the day on, it is the building time:
//       seconds since the midnight that opened the day the reader turned
//       on (an equipment, season or swing change while the day is on
//       starts that day again; it keeps counting past later midnights).
//       meas the reading the controller acted on and sp the setpoint in
//       force, both as the page shows them (reflected on the summer 2-way
//       valve), or both null while the day's air handler is off,
//       u the commanded output (0 while the air handler is off), tick ''
//       or a change code ('L+', 'L−', 'SP', 'T', and with the day on
//       'OCC' / 'UNOCC' for the schedule's 07:00 and 18:00).
//       Methods: push(sample) (the oldest drops when full), clear(),
//       size, at(i) with 0 = oldest, and markTick(code): the NEXT pushed
//       sample carries the code. A 'T' asked for while another 'T' sits in
//       the newest 30 samples (or is still waiting) replaces that one
//       instead of adding a second, so a slider drag moves one tick rather
//       than drawing a picket fence. Old ticks expire with their samples,
//       so memory is bounded for any session length.
//
//   pidStripAxisLabel(procKey, t) → string
//       The time-axis label with the day off: whole seconds on the fan,
//       minutes to one decimal elsewhere ("12.2 min", "12 min" when
//       whole), a leading − for history from before the loop was last
//       restarted. With the day on the page passes opts.axisLabel instead
//       (the building clock).
//
//   drawPidStrip(canvas, hist, opts)
//       Full repaint of the trend (process variable, setpoint, ±2 % band)
//       and the output strip (0–100 %) under it, in one canvas.
//       opts.procKey   'fast' | 'med' | 'slow' | 'vhigh'
//       opts.proc      the scene as the page shows it: the PID_PROC entry,
//                      or on the summer 2-way valve a copy with sp and
//                      bias reflected (pidSeasonView, pid-season.js)
//       opts.tokens    colours, read by the page from CSS custom
//                      properties (and re-read on themechange):
//                      { surface, border, faint, dim, text, accent, band,
//                        blue, load, tune }
//       opts.paused    true → a PAUSED tag in the trend's corner
//       Without opts.fit (below) the y range is fixed at the scene's
//       STARTING setpoint ± 30 % of its nominal step; a trace that leaves
//       it is cut at the edge. Absolute
//       values (y ticks, unit tag) go through Units.display.temp /
//       staticPressure; the history itself stays canonical.
//       Three options only the page with the day on passes, so with the
//       day off the drawing is the same call for call (pinned in
//       tests/pid-strip.spec.js):
//       opts.fit       true → the y range is the union of that fixed range
//                      and the window's readings and setpoints, padded 5 %
//                      of the span, never narrower than the fixed range
//                      (the day's start from rest and the radiator's
//                      setback both leave the fixed range)
//       opts.tag       the corner tag's text ('PAUSED', 'FAST-FORWARD',
//                      'AIR HANDLER OFF'); absent → the PAUSED tag when
//                      opts.paused, as before
//       opts.axisLabel a function t → the time-axis label, in place of
//                      pidStripAxisLabel (the day's building clock)
//       A sample whose meas is null (the day's air handler off) breaks the
//       reading, the setpoint and the band into a gap; its output, 0, is
//       drawn as it is. The schedule's 'OCC' / 'UNOCC' ticks draw in the
//       dim token; every other code keeps its colour.
// ──────────────────────────────────────────────────────────────────────

'use strict';

const PID_STRIP_TUNE_MERGE = 30;   // samples within which a second 'T' moves the first

function createPidHistory(capacity) {
    const cap = capacity || 601;
    const buf = new Array(cap);
    let start = 0;          // index of the oldest sample in buf
    let size = 0;
    const pending = [];     // ticks waiting for the next pushes, oldest first

    const hist = {
        get size() { return size; },
        get capacity() { return cap; },
        at(i) {
            if (i < 0 || i >= size) return undefined;
            return buf[(start + i) % cap];
        },
        push(sample) {
            const s = {
                t: sample.t,
                meas: sample.meas,
                sp: sample.sp,
                u: sample.u,
                tick: pending.length ? pending.shift() : '',
            };
            if (size < cap) {
                buf[(start + size) % cap] = s;
                size++;
            } else {
                buf[start] = s;
                start = (start + 1) % cap;
            }
        },
        clear() {
            start = 0;
            size = 0;
            pending.length = 0;
            for (let i = 0; i < cap; i++) buf[i] = undefined;
        },
        markTick(code) {
            if (code === 'T') {
                if (pending.indexOf('T') !== -1) return;          // one already waiting
                const from = Math.max(0, size - PID_STRIP_TUNE_MERGE);
                for (let i = size - 1; i >= from; i--) {
                    const s = buf[(start + i) % cap];
                    if (s.tick === 'T') { s.tick = ''; break; }   // move it to the next sample
                }
            }
            pending.push(code);
        },
    };
    return hist;
}

// The trend's time-axis label with the day off: whole seconds on the fan,
// minutes to one decimal elsewhere ("12.2 min", "12 min" when whole), a
// leading minus for history from before the loop was last restarted (the
// page load, an equipment pick, a season change or the day being turned
// off).
function pidStripAxisLabel(procKey, t) {
    const sign = t < -1e-9 ? '−' : '';
    const a = Math.abs(t);
    if (procKey === 'fast') return sign + Math.round(a) + ' s';
    const m = Math.round(a / 6) / 10;
    return sign + (Number.isInteger(m) ? String(m) : m.toFixed(1)) + ' min';
}

// Gridline spacing (seconds of equipment time) per scene.
const PID_STRIP_GRID = { fast: 20, med: 120, slow: 600, vhigh: 120 };

function drawPidStrip(canvas, hist, opts) {
    if (!canvas || !hist || !opts || !opts.proc) return;
    const W = canvas.clientWidth, H = canvas.clientHeight;
    if (!W || !H) return;
    const dpr = (window.devicePixelRatio || 1) * (canvas.currentCSSZoom || 1);
    const bw = Math.round(W * dpr), bh = Math.round(H * dpr);
    if (canvas.width !== bw) canvas.width = bw;
    if (canvas.height !== bh) canvas.height = bh;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const proc = opts.proc;
    const key = opts.procKey;
    const C = opts.tokens || {};
    const n = hist.size;

    const padL = 50, padR = 10, padT = 16, padB = 20, gap = 16;
    const plotW = W - padL - padR;
    const avail = H - padT - padB - gap;
    if (plotW <= 0 || avail <= 0) return;
    const hU = Math.round(avail * 0.70), hL = avail - hU;
    const yU0 = padT, yL0 = padT + hU + gap, yBot = yL0 + hL;

    const step = proc.sp - proc.bias;
    const half = 0.30 * Math.abs(step);
    let yMin = proc.sp - half, yMax = proc.sp + half;
    if (opts.fit) {
        let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < n; i++) {
            const s = hist.at(i);
            if (s.meas === null) continue;
            lo = Math.min(lo, s.meas, s.sp);
            hi = Math.max(hi, s.meas, s.sp);
        }
        if (lo <= hi) {
            const pad = 0.05 * (Math.max(hi, yMax) - Math.min(lo, yMin));
            yMin = Math.min(yMin, lo - pad);
            yMax = Math.max(yMax, hi + pad);
        }
    }
    const Y = (v) => yU0 + hU - (v - yMin) / (yMax - yMin) * hU;
    const YO = (u) => yL0 + hL - u / 100 * hL;
    const span = (hist.capacity || 601) - 1;        // intervals across one width
    const px = plotW / span;
    const X = (i) => padL + plotW - (n - 1 - i) * px;

    ctx.fillStyle = C.surface;
    ctx.fillRect(0, 0, W, H);
    ctx.lineWidth = 1;
    ctx.font = "10px 'IBM Plex Mono', monospace";

    // horizontal grid
    ctx.strokeStyle = C.faint;
    for (let k = 0; k <= 4; k++) {
        const yy = Math.round(yU0 + k / 4 * hU) + 0.5;
        ctx.beginPath(); ctx.moveTo(padL, yy); ctx.lineTo(padL + plotW, yy); ctx.stroke();
    }
    for (let k = 0; k <= 2; k++) {
        const yy = Math.round(yL0 + k / 2 * hL) + 0.5;
        ctx.beginPath(); ctx.moveTo(padL, yy); ctx.lineTo(padL + plotW, yy); ctx.stroke();
    }
    ctx.strokeStyle = C.border;
    ctx.strokeRect(padL + 0.5, yU0 + 0.5, plotW - 1, hU - 1);
    ctx.strokeRect(padL + 0.5, yL0 + 0.5, plotW - 1, hL - 1);

    // value labels — absolutes, unit-aware (canonical history, converted
    // at the display boundary, with drawPidChart's decimals)
    const quantity = key === 'fast' ? 'staticPressure' : 'temp';
    const U = (typeof Units !== 'undefined') ? Units : null;
    const metric = !!(U && U.current && U.current() === 'metric');
    const tickVal = (v) => {
        if (!U) return v.toFixed(proc.dec);
        const dv = U.display[quantity](v);
        const ddec = metric ? (quantity === 'staticPressure' ? 0 : 1) : proc.dec;
        return dv.toFixed(ddec);
    };
    const unitTag = U ? U.suffix[quantity]() : (key === 'fast' ? 'in. w.c.' : '°F');
    ctx.fillStyle = C.dim;
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    [yMax, proc.sp, yMin].forEach((v) => ctx.fillText(tickVal(v), padL - 6, Y(v)));
    [[100, '100 %'], [50, '50 %'], [0, '0 %']].forEach(([u, t]) => ctx.fillText(t, padL - 6, YO(u)));
    ctx.textAlign = 'left'; ctx.textBaseline = 'top';
    ctx.fillText(unitTag, padL + 5, yU0 + 4);
    ctx.fillText('OUTPUT', padL + 5, yL0 + 3);

    if (!n) return;
    const newest = hist.at(n - 1), oldest = hist.at(0);
    const dt = proc.win / 600;

    // vertical time grid: lines at fixed equipment times, scrolling with
    // the trace
    const G = PID_STRIP_GRID[key] || proc.win / 4;
    const tNew = newest.t, tOld = oldest.t;
    ctx.textAlign = 'center';
    for (let k = Math.ceil(tOld / G - 1e-9); k * G <= tNew + 1e-9; k++) {
        const xx = Math.round(padL + plotW - (tNew - k * G) / dt * px) + 0.5;
        if (xx < padL || xx > padL + plotW) continue;
        ctx.strokeStyle = C.faint;
        ctx.beginPath();
        ctx.moveTo(xx, yU0); ctx.lineTo(xx, yU0 + hU);
        ctx.moveTo(xx, yL0); ctx.lineTo(xx, yBot);
        ctx.stroke();
        if (xx > padL + 14 && xx < padL + plotW - 14) {
            ctx.fillStyle = C.dim;
            ctx.fillText(opts.axisLabel ? opts.axisLabel(k * G) : pidStripAxisLabel(key, k * G), xx, yBot + 5);
        }
    }

    // upper part: band, setpoint, reading — clipped to the plot. A null
    // reading (the day's air handler off) is a gap in all three: the band
    // is one closed shape per unbroken run of samples.
    ctx.save();
    ctx.beginPath(); ctx.rect(padL, yU0, plotW, hU); ctx.clip();
    const band = 0.02 * Math.abs(step);
    ctx.beginPath();
    for (let a = 0; a < n; a++) {
        if (hist.at(a).meas === null) continue;
        let b = a;
        while (b + 1 < n && hist.at(b + 1).meas !== null) b++;
        for (let i = a; i <= b; i++) {
            const xx = X(i), yy = Y(hist.at(i).sp + band);
            if (i === a) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
        }
        for (let i = b; i >= a; i--) ctx.lineTo(X(i), Y(hist.at(i).sp - band));
        ctx.closePath();
        a = b;
    }
    ctx.fillStyle = C.band;
    ctx.fill();

    // One unbroken path per run, lifted over a null.
    const trace = (field) => {
        ctx.beginPath();
        let pen = false;
        for (let i = 0; i < n; i++) {
            const v = hist.at(i)[field];
            if (v === null) { pen = false; continue; }
            const xx = X(i), yy = Y(v);
            if (!pen) { ctx.moveTo(xx, yy); pen = true; } else ctx.lineTo(xx, yy);
        }
        ctx.stroke();
    };
    ctx.strokeStyle = C.dim;
    ctx.setLineDash([5, 4]);
    trace('sp');
    ctx.setLineDash([]);

    ctx.strokeStyle = C.accent;
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    trace('meas');
    ctx.restore();

    // lower strip: controller output 0–100 %
    ctx.strokeStyle = C.blue;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
        const xx = X(i), yy = YO(hist.at(i).u);
        if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
    }
    ctx.stroke();

    // change ticks, scrolling with the trace
    ctx.lineWidth = 1;
    ctx.font = "600 9px 'IBM Plex Mono', monospace";
    ctx.textBaseline = 'bottom';
    let lastLabelX = -1e9, row = 0;
    for (let i = 0; i < n; i++) {
        const code = hist.at(i).tick;
        if (!code) continue;
        const xx = Math.round(Math.min(padL + plotW - 1, X(i))) + 0.5;
        const col = code === 'T' ? C.tune : code === 'SP' ? C.text
            : (code === 'OCC' || code === 'UNOCC') ? C.dim : C.load;
        ctx.strokeStyle = col;
        ctx.globalAlpha = 0.75;
        ctx.beginPath(); ctx.moveTo(xx, yU0 - 2); ctx.lineTo(xx, yBot); ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = col;
        // ticks closer than a label's width stagger down into the plot
        row = xx - lastLabelX < 18 ? row + 1 : 0;
        lastLabelX = xx;
        ctx.textAlign = xx > padL + plotW - 10 ? 'right' : 'center';
        ctx.fillText(code, xx, yU0 - 3 + row * 11);
    }

    const tag = opts.tag || (opts.paused ? 'PAUSED' : '');
    if (tag) {
        ctx.font = "600 10px 'IBM Plex Mono', monospace";
        ctx.fillStyle = C.text;
        ctx.textAlign = 'right'; ctx.textBaseline = 'top';
        ctx.fillText(tag, padL + plotW - 6, yU0 + 4);
    }
}
