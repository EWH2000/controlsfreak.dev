// ──────────────────────────────────────────────────────────────────────
// cw-program-host.js — the program inside the controller on
// /simulators/controller-wiring.html, the room it works on, and the one
// step that ties them to the wiring solver.
//
// Classic script, no DOM, no storage, no clock and no randomness of its
// own. Load it after fbe-engine.js and wiring-engine.js. It reads the
// `driven` map and contactSets() of the solver.
//
//     const host = CWProgram.create({ FBE: FBE, Wiring: Wiring });
//     host.load(panel, { ui2: 'ma' });     // a preset, on a fresh panel object
//     paint(host.step(0));                 // after ANY visitor edit
//     setInterval(() => paint(host.step(CWProgram.TICK)), CWProgram.TICK * 1000);
//
// THE PANEL is the solver's { devices, wires } object. The host keeps the
// reference it is given: the page may push to, or reassign, panel.devices
// and panel.wires, and must then call step(0). A NEW panel object goes in
// through load(). The host writes one thing into it, each thermistor's
// field.tempF. A safety's field.alarm is the page's to set (its TRIP and
// RESET keys), followed by step(0) like any other edit.
//
// Nothing is ever painted from a bare Wiring.evaluate(): every method
// below that changes something runs the host step itself and returns
// snapshot(), except setSupply() and a panel edit made by the page, which
// the page follows with step(0).
//
//   load(panel, uiMode?)  a preset. Drops the program, every command and
//                         hand value, the fuse state and the room, sets
//                         the UI types (default all 'r'), then one step(0).
//   reset()               Clear: load() with an empty panel. Read the new
//                         panel off host.panel().
//   step(dt)              the ONE host step. dt = TICK from the clock, 0
//                         after an edit.
//   setSupply(mode)       who owns the power. The page uses 'wired' (the
//                         default) only; tests/cw-program-host.spec.js
//                         drives the other two.
//                         'wired': a transformer is live the moment it is
//                         landed.
//                         'off': the solver is given the panel WITHOUT its
//                         transformers, so no point, fault, caption or
//                         row it gives can tell a right bench from a wrong
//                         one (only result.driven still says which AO an
//                         actuator's Y is on; do not paint it while power
//                         is off); AO1 and BO1 go back to AUTO, AO2 to 0,
//                         BO2 to OFF, and the room is held at its start.
//                         'on': power is applied, and a blown fuse is HELD
//                         until the supply changes or a panel is loaded.
//                         It runs no step and returns nothing: follow it
//                         with step(0) or load().
//                         load() and reset() leave it as it is.
//   setUiMode(ui, mode)   'r' | 'v' | 'ma'
//   setHand(out, value)   take 'ao1' | 'bo1' to HAND at a value (0-100, or
//                         true / false). 'ao2' and 'bo2' have no program
//                         and are plain hand controls: same call.
//   press(bo)             the ON/OFF key: flips what is PAINTED.
//   toAuto(out)           'ao1' | 'bo1' back to the program.
//   toggleMode(out)       the AUTO/HAND key: HAND at the painted value, or
//                         back to AUTO.
//   snapshot()            everything the page paints, as plain data:
//     phase       'live' | 'dead' | 'blown'
//     result      the solver's result { power, points, faults, cues, driven }
//     alarms      [{ id, text }] one plain line per safety in alarm
//     faults      the wiring faults. What is there only because a safety
//                 is in alarm is left out (A SAFETY IN ALARM, below)
//     supply      'wired' | 'off' | 'on', as setSupply() left it
//     jobLines    [{ id, severity, text }] beside `faults`: a point of the
//                 program with nothing found on it, and a fan that runs
//                 while both binary outputs are OFF. Empty unless the phase
//                 is 'live'.
//     jobLanded   true when every point the program uses is landed right
//     fedLines    [{ id, severity, text }] one line while a contactor runs
//                 that no output switches, whatever BO1 and BO2 are doing
//     power       { powered, vaUsed, vaBudget }
//     fuse        { blown, text }           the page does the edge detection
//     uiMode      { ui1..ui4 }
//     outputs     { ao1, ao2, bo1, bo2 }, each { mode, painted, sent, program }
//                 mode     'AUTO' | 'HAND', null on ao2 / bo2 (no key)
//                 painted  what the slider or ON/OFF key shows
//                 sent     what went to the solver
//                 program  the program's own command, null when it is not
//                          running, and on ao2 / bo2
//     now         one line, or three while the program runs
//     rows        [{ id, label, name, status }] for UI1, AO1, BO1. Trouble
//                 that is there only because a safety is in alarm reads
//                 'safety in alarm'.
//     captions    { deviceId: words } for thermistors, actuators, contactors
//     bar         the sheet's top line: NOW line 1, or why it is stopped
//     room        { tempF, damper, fan, positions: { deviceId: 0-100 } }
//     program     the fixed literal, for the sheet's geometry
//     getGraph()  the running graph, or null. Read only; ask every time.
//   program / getGraph()  the same two, without a snapshot
//   panel()               the panel object in use
//   safetyLine(device)    what one safety and its contact sets are doing,
//                         as one plain line; the page says it on TRIP and
//                         RESET
//   takeEvents()          [{ kind, text }] since the last call, for the
//                         page's one live region. load() clears the queue
//                         first; its own step may add 'start' or 'blown'.
//
// THREE VALUES PER OUTPUT, never mixed: the program's command (prog), the
// visitor's (hand, null in AUTO) and what the solver is given (sent).
//
// A SAFETY IN ALARM is not a wiring fault. While one stands the host
// solves the panel again with every open safety contact set closed,
// except a set that would short a transformer (calmResult). A fault that
// is only in the real result is the alarm's doing and is left out; a
// point fault that is only in the comparison is still listed while the
// controller is live, unless that point now reads right. Not while a
// blown fuse is held (setSupply 'on'): its faults are then listed as they
// are. The program reads no binary input and does not change.
//
// All numbers in ROOM are the model's, none is field practice.
// ──────────────────────────────────────────────────────────────────────

'use strict';

const CWProgram = (function () {
    'use strict';

    const TICK = 0.5;               // real seconds per clock tick

    // ── the room (model constants) ──────────────────────────────────
    const ROOM = {
        startF: 79.5,               // on page load, panel load and Clear
        settleF: 88,                // where it ends up with no ventilation
        outdoorF: 55,
        warmSeconds: 120,           // time constant of the warming
        coolRate: 0.03,             // per second, fan on, damper wide open
        strokePerSecond: 5,         // actuator travel, % (full stroke 20 s)
    };

    // ── the program ─────────────────────────────────────────────────
    // Fixed. A block named ui1 / ao1 / bo1 IS that terminal; ui1-ok is the
    // controller's own check on UI1. The literal sits at 8-space depth and
    // in a registry so that the sweep in tests/fbe-engine.spec.js can read
    // it. x / y are for a sheet of SHEET.w by SHEET.h, seven columns.
    // Checked against measured blocks and the editor's own wire route: no
    // wire passes behind a block. The two constants sit 12 px left of their
    // column so their wires get a lane of their own beside Room Temp's.
    const SHEET = { w: 1140, h: 400 };

    function readPrograms() {
        const CW_PROGRAMS = {
            'ahu-1': {
                blocks: [
                    { id: 'start',    type: 'const',  name: 'Start At',    x: 8,   y: 30,  params: { value: 78 } },
                    { id: 'ui1',      type: 'ai',     name: 'Room Temp',   x: 20,  y: 135, params: { value: 0 } },
                    { id: 'stop',     type: 'const',  name: 'Stop At',     x: 8,   y: 235, params: { value: 74 } },
                    { id: 'ui1-ok',   type: 'bi',     name: 'Sensor OK',   x: 20,  y: 320, params: { state: false } },
                    { id: 'warm',     type: 'gt',     name: 'Too Warm',    x: 180, y: 10,  params: {} },
                    { id: 'cool',     type: 'lt',     name: 'Cool Enough', x: 180, y: 135, params: {} },
                    { id: 'loop',     type: 'pid',    name: 'Dmpr Loop',   x: 180, y: 235, params: { kc: 20, ti: 0, td: 0, action: 'direct' } },
                    { id: 'call',     type: 'sr',     name: 'Cool Call',   x: 340, y: 120, params: {} },
                    { id: 'min',      type: 'limit',  name: 'Min Open',    x: 340, y: 235, params: { lo: 30, hi: 100 } },
                    { id: 'run',      type: 'and',    name: 'Run',         x: 500, y: 175, params: {} },
                    { id: 'fan-dly',  type: 'ton',    name: 'Fan Delay',   x: 660, y: 75,  params: { pt: 10 } },
                    { id: 'dmp-hold', type: 'tof',    name: 'Dmpr Hold',   x: 660, y: 175, params: { pt: 10 } },
                    { id: 'bo1',      type: 'bo',     name: 'Fan',         x: 820, y: 75,  params: {} },
                    { id: 'sel',      type: 'select', name: 'Dmpr Cmd',    x: 820, y: 200, params: {} },
                    { id: 'ao1',      type: 'ao',     name: 'Damper',      x: 980, y: 200, params: {} },
                ],
                wires: [
                    { from: ['ui1', 'O'],      to: ['warm', 'A'] },
                    { from: ['start', 'O'],    to: ['warm', 'B'] },
                    { from: ['ui1', 'O'],      to: ['cool', 'A'] },
                    { from: ['stop', 'O'],     to: ['cool', 'B'] },
                    { from: ['warm', 'Q'],     to: ['call', 'S'] },
                    { from: ['cool', 'Q'],     to: ['call', 'R'] },
                    { from: ['call', 'Q'],     to: ['run', 'A'] },
                    { from: ['ui1-ok', 'O'],   to: ['run', 'B'] },
                    { from: ['run', 'Q'],      to: ['fan-dly', 'IN'] },
                    { from: ['fan-dly', 'Q'],  to: ['bo1', 'IN'] },
                    { from: ['run', 'Q'],      to: ['dmp-hold', 'IN'] },
                    { from: ['dmp-hold', 'Q'], to: ['sel', 'SEL'] },
                    { from: ['stop', 'O'],     to: ['loop', 'SP'] },
                    { from: ['ui1', 'O'],      to: ['loop', 'PV'] },
                    { from: ['loop', 'OUT'],   to: ['min', 'IN'] },
                    { from: ['min', 'O'],      to: ['sel', 'IN1'] },   // IN0 unwired: 0, closed
                    { from: ['sel', 'O'],      to: ['ao1', 'IN'] },
                ],
            },
        };
        return CW_PROGRAMS;
    }

    function deepFreeze(o) {
        Object.keys(o).forEach((k) => { if (o[k] && typeof o[k] === 'object') deepFreeze(o[k]); });
        return Object.freeze(o);
    }
    const PROGRAM = deepFreeze(readPrograms()['ahu-1']);

    // ── words ───────────────────────────────────────────────────────
    const ROWS = [
        { id: 'ui1', label: 'UI1', name: 'Room sensor, 10K, type R', none: 'no room sensor found here' },
        { id: 'ao1', label: 'AO1', name: 'Damper actuator, 0-10 V',  none: 'no actuator found here' },
        { id: 'bo1', label: 'BO1', name: 'Fan contactor',            none: 'no contactor found here' },
    ];
    const CHECK = 'check wiring: see Faults below';
    const NOTHING = 'nothing landed';
    const FAN_FED = 'Fan: a fan contactor is running with BO1 and BO2 both OFF. ' +
        'It is fed from somewhere other than an output.';
    const FAN_FED_ALWAYS = 'Fan: a fan contactor runs even with BO1 and BO2 both OFF. ' +
        'Neither output is switching it.';
    const startAt = PROGRAM.blocks.find((b) => b.id === 'start').params.value;
    const onOff = (v) => (v ? 'ON' : 'OFF');
    const closedOr = (n) => (n === 0 ? 'closed' : n + ' %');

    const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

    function create(deps) {
        const FBE = deps.FBE;
        const Wiring = deps.Wiring;

        let panel, uiMode, graph, phase, prog, hand, sent, tempF, positions, result, events;
        let edited = null;          // the output whose control was just touched
        let sensorLost = false;     // UI1 went bad while this program ran
        let supply = 'wired';       // 'wired' | 'off' | 'on': see setSupply()
        let held = null;            // the blown result, kept while supply is 'on'

        // The panel as the solver sees it: no transformer while power is off.
        const seen = () => (supply !== 'off' ? panel
            : { devices: panel.devices.filter((d) => d.type !== 'xfmr'), wires: panel.wires });

        const say = (kind, text) => events.push({ kind: kind, text: text });
        const block = (id) => graph.blocks.find((b) => b.id === id);
        const getGraph = () => graph;

        // ── commands ────────────────────────────────────────────────
        const wanted = () => ({
            ao: { ao1: hand.ao1 === null ? prog.ao1 : hand.ao1, ao2: hand.ao2 },
            bo: { bo1: hand.bo1 === null ? prog.bo1 : hand.bo1, bo2: hand.bo2 },
        });
        const noHands = () => ({ ao1: null, bo1: null, ao2: 0, bo2: false });
        const allOff = () => ({ ao: { ao1: 0, ao2: 0 }, bo: { bo1: false, bo2: false } });

        function evaluate(modes) {
            return Wiring.evaluate(seen(), { uiMode: modes || uiMode, ao: sent.ao, bo: sent.bo });
        }

        // Send a set of commands; solve again only if one of them moved.
        function send(next) {
            const moved = next.ao.ao1 !== sent.ao.ao1 || next.ao.ao2 !== sent.ao.ao2 ||
                next.bo.bo1 !== sent.bo.bo1 || next.bo.bo2 !== sent.bo.bo2;
            sent = next;
            if (moved) result = evaluate();
        }

        // ── safeties ────────────────────────────────────────────────
        const inAlarm = (d) => !!(Wiring.DEVICES[d.type] || {}).safety && !!d.field && d.field.alarm === true;
        // Which safety, its state, and what each set of contacts is doing.
        function safetyLine(d) {
            const sets = Wiring.contactSets(d).map((s) =>
                'contacts ' + s.label + ' ' + (s.closed ? 'closed' : 'open'));
            return Wiring.DEVICES[d.type].label + (inAlarm(d) ? ' in alarm: ' : ' normal: ') +
                sets.join(', ') + '.';
        }
        // Null when no safety is in alarm, or while a blown fuse is held (a
        // short is then listed whatever a safety does). While an alarm
        // stands the host solves the panel again with every open safety
        // contact set closed, except a set that would short a transformer
        // (calmResult). A fault that is only in the real result is the
        // alarm's doing and is left out; a point fault that is only in the
        // comparison is still listed while the controller is live, unless
        // that point now reads right.
        function calmResult() {
            if (held || !panel.devices.some(inAlarm)) return null;
            const solve = (wires) => Wiring.evaluate({ devices: seen().devices, wires: wires },
                { uiMode: uiMode, ao: sent.ao, bo: sent.bo });
            let wires = panel.wires;
            let calm = solve(wires);
            panel.devices.filter(inAlarm).forEach((d) => Wiring.contactSets(d).forEach((s) => {
                const next = wires.concat([{ a: [d.id, s.a], b: [d.id, s.b] }]);
                const res = solve(next);
                if (res.power.shorted && !calm.power.shorted) return;
                wires = next;
                calm = res;
            }));
            return calm;
        }
        function wiringFaults(calm) {
            if (!calm) return result.faults;
            const has = (list, f) => list.some((x) => x.id === f.id);
            return result.faults.filter((f) => has(calm.faults, f)).concat(phase !== 'live' ? []
                : calm.faults.filter((f) => f.severity !== 'short' && !has(result.faults, f) &&
                    (result.points[f.term] || {}).state !== 'ok'));
        }

        function dropProgram() { graph = null; }
        function zeroProgram() { graph = null; prog = { ao1: 0, bo1: false }; }

        // ── the one host step ───────────────────────────────────────
        function step(dt) {
            const sec = isFinite(dt) && dt > 0 ? dt : 0;

            panel.devices.forEach((d) => {
                if (d.type === 'therm10k') d.field.tempF = tempF;
            });
            // A held fuse is not worked out again: no contact, no safety and
            // no HAND value mends it. setSupply() or load() lets it go.
            if (held) {
                result = held;
                edited = null;
                moveRoom(sec);
                return snapshot();
            }
            result = evaluate();

            // Blown: the program is gone. With supply 'on' the result itself
            // is held (above). With 'wired' the command the program last gave
            // an AUTO output is HELD. The solver works the fuse out afresh from
            // wiring and commands every time, so letting go of the command
            // would mend the fuse and the program would blow it again, for
            // ever. There a HAND value always gets through and may clear it.
            if (result.power.blownFuse) {
                if (phase !== 'blown') say('blown', 'Fuse blown. The program has stopped.');
                phase = 'blown';
                dropProgram();
                if (supply === 'on') held = result;
                else {
                    send(wanted());
                    if (!result.power.blownFuse) sayCleared(edited);
                }
            } else if (phase === 'blown') {
                sayCleared(null);
            }

            if (!result.power.blownFuse) {
                // Whatever was held is no longer needed.
                if (phase === 'blown') zeroProgram();
                if (!result.power.powered) {
                    // A dead controller drives nothing, HAND included: this
                    // HAND is a command inside it, not a switch on the door.
                    if (phase !== 'dead') say('dead', 'No power. The program is not running.');
                    phase = 'dead';
                    zeroProgram();
                    send(allOff());
                } else {
                    runProgram(sec);
                }
            }
            edited = null;

            moveRoom(sec);
            return snapshot();
        }

        function runProgram(sec) {
            if (!graph) {
                zeroProgram();
                graph = FBE.makeGraph(PROGRAM);
                sensorLost = false;
                say('start', 'The program is starting.');
            }
            phase = 'live';

            // Bind UI1. A failed input feeds the program no number: the
            // block keeps its last good one and Sensor OK goes false.
            const was = block('ui1-ok').params.state;
            const ok = isRoomTemp(result);
            if (ok) block('ui1').params.value = parseFloat(result.points.ui1.display);
            block('ui1-ok').params.state = ok;
            if (was && !ok) {
                sensorLost = true;
                say('sensor-lost', 'No room temperature on UI1.');
            } else if (ok && sensorLost) {
                sensorLost = false;
                say('sensor-back', 'Room temperature is back on UI1.');
            }

            FBE.tick(graph, sec);
            prog = {
                ao1: Math.round(block('ao1').in.IN),
                bo1: block('bo1').in.IN === true,
            };
            send(wanted());
            if (result.power.blownFuse) {
                phase = 'blown';
                dropProgram();
                say('blown', 'Fuse blown. The program has stopped.');
                if (supply === 'on') held = result;
            }
        }

        function isRoomTemp(res) {
            const p = res.points.ui1;
            return p.state === 'ok' && /°F$/.test(p.display);
        }

        function sayCleared(out) {
            if (!out) { say('cleared', 'Fuse cleared.'); return; }
            const v = hand[out];
            const label = out.toUpperCase();
            if (v === null) say('cleared', 'Fuse cleared: ' + label + ' is back in AUTO.');
            else {
                say('cleared', 'Fuse cleared: ' + label + ' is now ' +
                    (typeof v === 'boolean' ? onOff(v) : v + ' %') + (hasKey(out) ? ' in HAND.' : '.'));
            }
        }

        // ── the room ────────────────────────────────────────────────
        // It never looks at the program, only at what the nets really
        // drive: the solver's `driven` map.
        const drive = (d) => result.driven[d.id] || {};     // {} until a new device's first step
        function signalAt(d) {
            const q = drive(d);
            return phase === 'live' && q.powered && q.ao && q.refOk ? sent.ao[q.ao] : 0;
        }
        function fanRuns() {
            return panel.devices.some((d) => d.type === 'relayFan' && drive(d).energized === true);
        }
        function widest() {
            return Object.keys(positions).reduce((m, id) => Math.max(m, positions[id]), 0);
        }

        function moveRoom(sec) {
            const next = {};
            const reach = ROOM.strokePerSecond * sec;
            panel.devices.forEach((d) => {
                if (d.type !== 'act010') return;
                const at = positions[d.id] || 0;
                next[d.id] = at + clamp(signalAt(d) - at, -reach, reach);
            });
            positions = next;
            const cooling = fanRuns()
                ? ROOM.coolRate * widest() / 100 * (tempF - ROOM.outdoorF) : 0;
            if (supply !== 'off') tempF += sec * ((ROOM.settleF - tempF) / ROOM.warmSeconds - cooling);
        }

        // ── what the page paints ────────────────────────────────────
        function output(id) {
            const isAo = id === 'ao1' || id === 'ao2';
            const off = isAo ? 0 : false;
            const inAuto = hand[id] === null;
            return {
                mode: hasKey(id) ? (inAuto ? 'AUTO' : 'HAND') : null,
                painted: inAuto ? (phase === 'live' ? prog[id] : off) : hand[id],
                sent: isAo ? sent.ao[id] : sent.bo[id],
                program: graph && hasKey(id) ? prog[id] : null,
            };
        }

        function stateLine() {
            if (phase === 'blown') return 'Fuse blown. The program has stopped.';
            if (phase === 'dead') return 'No power. The program is not running.';
            if (!block('ui1-ok').params.state) return 'No room temperature on UI1.';
            if (block('run').out.Q) return 'Calling for cooling.';
            if (block('dmp-hold').out.Q) return 'Room is cool.';
            return 'Waiting for the room to reach ' + startAt + ' °F.';
        }

        // Lines 2 and 3 say what was SENT, never what a block holds.
        function nowLines() {
            const lines = [stateLine()];
            if (phase !== 'live') return lines;
            const left = (b) => Math.ceil(b.params.pt - b.out.ET);
            const run = block('run').out.Q;
            const dly = block('fan-dly');
            const hold = block('dmp-hold');

            const fan = 'told ' + onOff(sent.bo.bo1) + '.';
            if (hand.bo1 !== null) lines.push('BO1 in HAND: fan ' + fan);
            else lines.push('Fan ' + fan + (run && !dly.out.Q ? ' Starts in ' + left(dly) + ' s.' : ''));

            const dmp = 'told ' + closedOr(sent.ao.ao1) + '.';
            if (hand.ao1 !== null) lines.push('AO1 in HAND: damper ' + dmp);
            else lines.push('Damper ' + dmp + (!run && hold.out.Q ? ' Closes in ' + left(hold) + ' s.' : ''));
            return lines;
        }

        function rowStatus(row, calm) {
            if (phase === 'blown') return 'fuse blown';
            if (phase === 'dead') return 'no power';
            const here = (end) => end[0] === 'ctlr' && end[1] === row.id;
            if (!panel.wires.some((w) => here(w.a) || here(w.b))) return NOTHING;
            const s = statusFrom(row, result);
            // Trouble that is not in the comparison (calmResult) is the alarm's.
            if (calm && (s === CHECK || s === row.none) && statusFrom(row, calm) !== s) return 'safety in alarm';
            return s;
        }

        function statusFrom(row, res) {
            const p = res.points[row.id];
            if (row.id === 'ui1') {
                if (isRoomTemp(res)) return p.display;
                const has = (id) => res.faults.some((f) => f.id === id);
                // The solver raises the same wrong-type fault for a
                // transmitter, where R is no cure: ask it whether R is.
                if (has('ui-mode-ui1') &&
                    isRoomTemp(evaluate(Object.assign({}, uiMode, { ui1: 'r' })))) {
                    return 'wrong input type: set it to R';
                }
                // Only a thermistor can read open or shorted here.
                return has('ui-open-ui1') || has('ui-short-ui1') ? CHECK : row.none;
            }
            if (p.state === 'idle') return row.none;
            return p.state === 'ok' ? 'landed' : CHECK;
        }

        // 23 characters at most: the page gives each one line, the
        // card's width less its left padding. An actuator still on its way
        // shut says where it is; why it is shut comes once it is. One whose
        // 24 VAC a safety in alarm has cut says only that, at once, and not
        // which way it fails.
        function captions(calm) {
            const out = {};
            panel.devices.forEach((d) => {
                if (d.type === 'therm10k') out[d.id] = 'sensing ' + d.field.tempF.toFixed(1) + '°F';
                else if (d.type === 'relayFan') {
                    out[d.id] = drive(d).energized ? 'fan RUNNING' : 'fan stopped';
                } else if (d.type === 'act010') {
                    const q = drive(d);
                    const at = Math.round(positions[d.id] || 0);
                    const cut = !!calm && !q.powered && (calm.driven[d.id] || {}).powered === true;
                    out[d.id] = cut ? 'no power: fail position'
                        : at > 0 ? 'damper ' + at + '% open'
                            : !q.powered ? 'no 24 VAC: closed'
                                : phase !== 'live' || !q.ao ? 'no signal: closed'
                                    : !q.refOk ? 'no signal COM: closed' : 'damper closed';
                }
            });
            return out;
        }

        // Beside the solver's faults: a point the program uses with nothing
        // found on it, and a fan that runs while both outputs are OFF.
        function jobLines(rows) {
            if (phase !== 'live') return [];
            const lines = rows
                .filter((r, i) => r.status === NOTHING || r.status === ROWS[i].none)
                .map((r) => ({ id: 'missing-' + r.id, severity: 'fault', text: r.label + ': ' + r.status + '.' }));
            if (fanRuns() && !sent.bo.bo1 && !sent.bo.bo2) lines.push({ id: 'fan-fed', severity: 'fault', text: FAN_FED });
            return lines;
        }

        // A contactor that is energized with both binary outputs off is one no
        // output switches. Solved apart from the live result, so the line does
        // not come and go as the program starts and stops its own fan. It is
        // worked out on the panel as it stands: a safety in alarm that stops
        // the fan takes the line away until it is reset.
        function fedLines() {
            if (supply === 'off' || result.power.blownFuse) return [];
            const off = Wiring.evaluate(seen(), { uiMode: uiMode, ao: sent.ao, bo: { bo1: false, bo2: false } });
            if (off.power.blownFuse) return [];
            return panel.devices.some((d) => d.type === 'relayFan' && off.driven[d.id].energized)
                ? [{ id: 'fan-fed', severity: 'fault', text: FAN_FED_ALWAYS }] : [];
        }

        function snapshot() {
            const now = nowLines();
            const calm = calmResult();
            const rows = ROWS.map((r) => ({ id: r.id, label: r.label, name: r.name, status: rowStatus(r, calm) }));
            return {
                phase: phase,
                result: result,
                alarms: panel.devices.filter(inAlarm).map((d) => ({ id: d.id, text: safetyLine(d) })),
                faults: wiringFaults(calm),
                supply: supply,
                jobLines: jobLines(rows),
                fedLines: fedLines(),
                power: {
                    powered: result.power.powered,
                    vaUsed: result.power.vaUsed,
                    vaBudget: result.power.vaBudget,
                },
                fuse: {
                    blown: result.power.blownFuse,
                    text: result.power.blownFuse ? 'FUSE BLOWN' : 'FUSE OK',
                },
                uiMode: Object.assign({}, uiMode),
                outputs: { ao1: output('ao1'), ao2: output('ao2'), bo1: output('bo1'), bo2: output('bo2') },
                now: now,
                rows: rows,
                // Every point the program uses is landed: UI1 by its reading.
                jobLanded: rows.every((r) => (r.id === 'ui1' ? isRoomTemp(result) : r.status === 'landed')),
                captions: captions(calm),
                bar: phase === 'live' ? now[0]
                    : 'Program stopped: ' + (phase === 'blown' ? 'fuse blown' : 'no power'),
                room: {
                    tempF: tempF, damper: widest(), fan: fanRuns(),
                    positions: Object.assign({}, positions),
                },
                program: PROGRAM,
                getGraph: getGraph,
            };
        }

        // ── controls ────────────────────────────────────────────────
        function hasKey(out) { return out === 'ao1' || out === 'bo1'; }
        function mustBe(out, list) {
            if (list.indexOf(out) === -1) throw new Error('no such output here: ' + out);
        }

        function setHand(out, value) {
            mustBe(out, ['ao1', 'ao2', 'bo1', 'bo2']);
            if (held) return snapshot();
            const wasAuto = hand[out] === null;
            const isBo = out === 'bo1' || out === 'bo2';
            hand[out] = isBo ? value === true
                : isFinite(value) ? clamp(Math.round(value), 0, 100) : 0;
            if (hasKey(out) && (wasAuto || isBo)) {
                say('hand', out.toUpperCase() + ' in HAND, ' +
                    (isBo ? onOff(hand[out]) : hand[out] + ' %') + '.');
            }
            edited = out;
            return step(0);
        }

        function press(out) {
            mustBe(out, ['bo1', 'bo2']);
            return setHand(out, !output(out).painted);
        }

        function toAuto(out) {
            mustBe(out, ['ao1', 'bo1']);
            if (held) return snapshot();
            if (hand[out] !== null) {
                hand[out] = null;
                say('auto', out.toUpperCase() + ' back to AUTO.');
            }
            edited = out;
            return step(0);
        }

        function toggleMode(out) {
            mustBe(out, ['ao1', 'bo1']);
            return hand[out] === null ? setHand(out, output(out).painted) : toAuto(out);
        }

        // No step and no event in here: the page follows it with step(0) or
        // load(), and that step finds the power gone or back.
        function setSupply(mode) {
            if (['wired', 'off', 'on'].indexOf(mode) === -1) throw new Error('no such supply: ' + mode);
            if (mode === supply) return;
            supply = mode;
            held = null;
            if (mode === 'off') {
                hand = noHands();
                tempF = ROOM.startF;
            }
        }

        function setUiMode(ui, mode) {
            uiMode[ui] = mode;
            return step(0);
        }

        function load(nextPanel, modes) {
            panel = nextPanel;
            uiMode = Object.assign({ ui1: 'r', ui2: 'r', ui3: 'r', ui4: 'r' }, modes);
            graph = null;
            phase = 'dead';
            prog = { ao1: 0, bo1: false };
            hand = noHands();
            held = null;
            sent = allOff();
            tempF = ROOM.startF;
            positions = {};
            events = [];
            edited = null;
            return step(0);
        }

        function reset() { return load({ devices: [], wires: [] }); }

        function takeEvents() {
            const out = events;
            events = [];
            return out;
        }

        reset();

        return {
            load: load,
            reset: reset,
            step: step,
            setSupply: setSupply,
            setUiMode: setUiMode,
            setHand: setHand,
            press: press,
            toAuto: toAuto,
            toggleMode: toggleMode,
            snapshot: snapshot,
            takeEvents: takeEvents,
            panel: () => panel,
            safetyLine: safetyLine,
            program: PROGRAM,
            getGraph: getGraph,
        };
    }

    return { create: create, PROGRAM: PROGRAM, SHEET: SHEET, ROOM: ROOM, TICK: TICK };
})();

if (typeof window !== 'undefined') window.CWProgram = CWProgram;
