// ──────────────────────────────────────────────────────────────────────
// pid-season.js — the PID tuner's Summer / Winter switch: what each
// equipment's loop is in each season, the action it is labelled with, the
// water its picture carries, and the one display transform the summer
// 2-way valve needs
//
// Loaded only by simulators/pid-tuner.html, after /scripts/pid-strip.js.
// A classic script exposing one table (PID_SEASON), one constant
// (PID_SEASON_MIRROR) and two functions (pidSeasonView, pidShow), the same
// pattern as the engine. It touches no DOM and no `window` at load time,
// so tests/pid-season.spec.js can load it in Node through `vm`.
//
// The engine (pid-engine.js) is not told about seasons. Every loop it runs
// is the reverse-acting loop it has always run. The summer 2-way valve is
// that same loop SHOWN reflected: every reading, setpoint and band the page
// shows for it is PID_SEASON_MIRROR − (the engine's value). Under that
// reflection the engine's controller is a direct-acting controller on a
// plant whose reading falls as the output rises (a chilled-water coil):
//   error       e = (sp − meas) = (meas' − sp')            direct-acting
//   derivative  on the reading, so its sign flips with it    direct-acting
//   plant       the reading falls as the output rises, toward
//               bias' = mirror − bias with the valve shut and no load
//   noise       zero-mean, symmetric and clamped ±, so it has the same law
//               mirrored; quantized to q, and the mirror is a whole number
//               of q steps, so the shown readings stay on the grid
//   anti-windup reads e, the derivative term and the output, each the same
//               number in shown terms, so it is the same test
// The four tunings are the same numbers: the bump-test rule behind them
// uses the size of the process gain (pidPresets).
//
// With no mirror (every scene in winter, and every scene but the valve in
// summer) pidSeasonView returns the very object it was given and pidShow
// returns its argument untouched, with no arithmetic, so winter is the
// engine's numbers bit for bit. tests/pid-season.spec.js pins that, and
// checks the summer valve against a direct-acting loop written there on
// its own.
//
// The action is a label, never a setting: the table gives it per
// equipment and season, and the page has no direct / reverse control; it
// changes only with the Equipment and the Season picked.
// ──────────────────────────────────────────────────────────────────────

'use strict';

// The summer valve's mirror, °F: the engine's 70 °F discharge-air setpoint
// shows as 55 °F, and its 55 °F resting air (valve shut, no load) shows
// as 70 °F.
// The simulator's choice, not a field value.
const PID_SEASON_MIRROR = 125;

// Per equipment, per season:
//   action  'reverse' | 'direct' — the label, never a switch
//   mirror  null, or PID_SEASON_MIRROR for the reflected scene
//   cap     the caption drawn inside the equipment picture (upper-cased by
//           the page's .pid-eq-cap)
//   sr      the action in words, with the season or the reason where one
//           applies, for the Equipment select's description
//   load    the sentence under the Load buttons
//   water   'hot' | 'chilled' | null — the water the picture's caption
//           names, which sets the paint of its moving dots (on the reheat
//           coil they run on down the duct past the coil, in the same
//           paint); null is the fan, whose dots are air. The page writes
//           it on the picture as data-water, and its CSS paints the dots
//           of a 'hot' picture in the heating colour.
// Only the 2-way valve's loop changes with the season. A fan holding duct
// static is reverse-acting in either season; a radiator and a reheat coil
// only heat, so they keep their winter loops. That the radiator's loop
// keeps running in summer is the simulator's choice: it leaves a loop to
// tune.
const PID_SEASON = {
    fast: {
        winter: { action: 'reverse', mirror: null, cap: 'reverse-acting', sr: 'Reverse-acting in either season.',
                  load: 'More load = more boxes open, so static falls at the same fan speed.', water: null },
        summer: { action: 'reverse', mirror: null, cap: 'reverse-acting', sr: 'Reverse-acting in either season.',
                  load: 'More load = more boxes open, so static falls at the same fan speed.', water: null },
    },
    med: {
        winter: { action: 'reverse', mirror: null, cap: 'hot water · reverse-acting', sr: 'Winter: hot water, reverse-acting.',
                  load: 'More load = colder air onto the coil.', water: 'hot' },
        summer: { action: 'direct', mirror: PID_SEASON_MIRROR, cap: 'chilled water · direct-acting', sr: 'Summer: chilled water, direct-acting.',
                  load: 'More load = warmer air onto the coil.', water: 'chilled' },
    },
    slow: {
        winter: { action: 'reverse', mirror: null, cap: 'hot water · reverse-acting', sr: 'Hot water, reverse-acting.',
                  load: 'More load = colder outside.', water: 'hot' },
        summer: { action: 'reverse', mirror: null, cap: 'hot water · reverse-acting', sr: 'Hot water, reverse-acting: a radiator only heats.',
                  load: 'More load = colder outside.', water: 'hot' },
    },
    vhigh: {
        winter: { action: 'reverse', mirror: null, cap: 'hot water · reverse-acting', sr: 'Hot water, reverse-acting.',
                  load: 'More load = colder air from the air handler.', water: 'hot' },
        summer: { action: 'reverse', mirror: null, cap: 'hot water · reverse-acting', sr: 'Hot water, reverse-acting: a reheat coil only heats.',
                  load: 'More load = colder air from the air handler.', water: 'hot' },
    },
};

// The scene as the page shows it. With no mirror this returns `proc`
// itself (the same object), so winter hands drawPidStrip and
// createPidSince exactly what they were handed before seasons existed.
// With a mirror it returns a copy with the setpoint and the resting
// reading reflected; PID_PROC is not touched.
function pidSeasonView(proc, mirror) {
    if (mirror === null || mirror === undefined) return proc;
    const v = {};
    for (const k of Object.keys(proc)) v[k] = proc[k];
    v.sp = mirror - proc.sp;
    v.bias = mirror - proc.bias;
    return v;
}

// One value, engine → page. With no mirror it returns `v` untouched (no
// arithmetic), so a winter reading is the engine's number bit for bit.
// The reflection is its own inverse, so the same call also takes a shown
// setpoint back to the engine's terms (exactly, for the page's 55 °F and
// its 1.5 °F nudges).
function pidShow(v, mirror) {
    return (mirror === null || mirror === undefined) ? v : mirror - v;
}
