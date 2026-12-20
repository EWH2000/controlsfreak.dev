// Engine-direct tests for /scripts/ddcw-ahu-unit.js — the AHU physics
// core. Lives under tests/*.spec.js so the same `npm test` (Playwright)
// runner picks it up — Playwright workers are Node processes, the
// `page` fixture is just unused here.
//
// LOADER: ddcw-ahu-unit.js reads `Psychro` + `P_STD` at load, so the
// two classic scripts run sequentially in ONE vm context — scripts in
// the same context share a global lexical scope, so the unit file sees
// psychro-engine's top-level consts even though neither attaches to
// the context bag. The bare context IS an assertion: this unit file is
// the PHYSICS half and nothing else, so it promises to read neither
// `document` nor `window`, and a violation throws ReferenceError right
// here.
//
// SCOPE: the file under test ships NO DOM half and no `create(cfg)` —
// it does not yet satisfy the shell's unit contract, deliberately (see
// its header). One row below pins that absence, so the day the graphic
// lane adds the missing methods, this file is the thing that notices.
//
// POLICY — INVARIANTS, NOT FEEL CONSTANTS. The TUNE BY FEEL block
// (C_ZONE / UA_ENV / COIL_TAU / FAN_HEAT / PROOF_MAKE_DELAY / the
// default knobs) is owner-tunable by design, and the rough constants
// (STAGE_Q* / HW_QSENS_MAX / COIL_FLOOR / NOMINAL_CFM / the RH
// assumptions) are first-cut engineering guesses. Nothing below pins
// any of their values. Every row asserts a DIRECTION, an ORDERING, a
// CLAMP BAND, or a CONTRACT SHAPE — the things a retune must preserve
// for the machine to still teach what it teaches:
//   more outdoor air drags MAT toward the outdoor temperature; the
//   mixed air always lands between its two sources; the heating coil
//   raises dry-bulb and leaves humidity ratio alone; the DX coil
//   lowers it; ΔT is DAT − MAT and its SIGN says which coil is
//   working; stage 2 outcools stage 1; an ENERGIZED coil holds a
//   freeze floor and a de-energized one invents nothing; a starved
//   coil pins at that floor rather than quitting; the heating coil
//   holds a leaving-air ceiling; a broken belt keeps the command and
//   loses the proof; proof makes slowly and breaks at once; DAT goes
//   blind the tick the air stops, not on the coil lag; an override
//   splits sensed from truth while the return probe keeps reading
//   truth; the hardwired low-limit stat trips on the TRUTH discharge,
//   latches, drops the fan under a standing command, resets only after
//   the condition clears, and stays out of both the roster and the
//   derived bag; a JUMPER across its terminals takes the contacts out
//   of the starter circuit while the element goes on latching
//   underneath, and only the wire clears the wire.
//
// ANTI-VACUITY IS PART OF THE POLICY. A clamp row that never reaches
// its clamp is a green row asserting nothing, and this file shipped
// two of them: the freeze sweep never varied `oaT`, so `afterHeatT`
// sat near 76 °F and the ceiling could not bind, and the blind-DAT row
// used a quasi-static probe where the coil target already IS the zone,
// so it could not tell the branch from its own mutant. Where a row
// exists to pin a clamp or a branch, it carries a probe proving the
// sweep got there.
//
// ONE ROW BELOW GUARDS A BEHAVIOUR THE FEEL CONSTANTS PRODUCE, and the
// distinction is the whole reason it is phrased the way it is. Q_INT_DEF
// was tuned (owner ruling 2026-07-29) so stage 1 reaches its own off
// point on the default day instead of holding the space at 100 % duty
// forever. The VALUE stays unpinned — no row asserts 8,000 Btu/h and no
// row asserts the balance temperature — but "it cycles" is a teaching
// claim the file's own comment makes, and a retune that quietly takes it
// away should not pass. So the row asserts the OUTCOME (an off point is
// reached, and reached again after a re-make, so duty is under 100 %),
// which every retune in the tuned direction — less gain, more capacity,
// any pace — keeps green.
//
// The quasi-static probe: a fresh plant leaves coilLeaveT unseeded, so
// the first update seeds the coil lag directly to its target — and a
// dt of 0 (which passes the isFinite gates) integrates nothing. One
// update(plant, 0) therefore yields the exact steady-state air-path
// solution for the mutated actuator state, with zero trajectory noise.

const fs   = require('node:fs');
const path = require('node:path');
const vm   = require('node:vm');
const { test, expect } = require('@playwright/test');

const SCRIPTS = path.join(__dirname, '..', 'html', 'scripts');

function loadUnit() {
    const ctx = vm.createContext({});
    ['psychro-engine.js', 'ddcw-ahu-unit.js'].forEach((f) => {
        vm.runInContext(
            fs.readFileSync(path.join(SCRIPTS, f), 'utf8'), ctx, { filename: f });
    });
    return vm.runInContext('DDCWAhuUnit;', ctx);
}

// Seed the weather — the TRUTH and the knob it chases, together.
//
// ⚠ USE THIS, NEVER A BARE `plant.oaT = …`. The outdoor air walks
// toward `plant.oaTarget` at OA_RAMP_RATE on every update (the
// sustained-cold ruling, 2026-08-09), so a row that seeds only the
// truth has its morning quietly dragged back toward whatever the
// target still says — the arrival day's 80 °F, usually. It is a
// silent failure and a selective one: the quasi-static probe passes a
// dt of 0 and so cannot move, while every row that INTEGRATES drifts.
// The one deliberate bare write left in this file is the NaN row in
// validate-and-mute, which is about a bad truth read specifically.
function setOa(plant, t) {
    plant.oaT = t;
    plant.oaTarget = t;
}

// Quasi-static probe (see header): steady-state derived.* for a
// mutated plant state, no integration.
function quasi(Unit, mutate) {
    const plant = Unit.createPlant();
    if (mutate) mutate(plant);
    plant.coilLeaveT = undefined;
    Unit.update(plant, 0);
    return plant;
}

// Trajectory run: integrate a mutated fresh plant N steps of dt sim-s.
function run(Unit, mutate, steps, dt) {
    const plant = Unit.createPlant();
    if (mutate) mutate(plant);
    for (let i = 0; i < steps; i++) Unit.update(plant, dt);
    return plant;
}

// Run until the airflow proof makes, capped. A fixed tick count would
// be an undeclared assertion that PROOF_MAKE_DELAY is under it — a
// ceiling on a TUNE BY FEEL constant, which this file promises not to
// set. A row whose SETUP goes red on a retune points the reader at the
// wrong thing.
function runToProof(Unit, mutate) {
    const plant = Unit.createPlant();
    if (mutate) mutate(plant);
    for (let i = 0; i < 600 && !plant.sensors['fan-status']; i++) Unit.update(plant, 1);
    return plant;
}

// Stage-1 control, supplied by the SPEC because the AHU program lane has
// not landed yet. It is the staging convention the FCU's own sample
// sheets use and the AHU's TUNE BY FEEL block names — the SETPOINT IS
// THE CUT-OUT: stage 1 makes above `cooling-setpoint + deadband` and
// breaks below `cooling-setpoint`, with the band read off the plant's own
// params so a setpoint or deadband retune moves the rule with it.
function stage1Control(plant) {
    const sp = plant.params['cooling-setpoint'];
    const db = plant.params['deadband'];
    const t  = plant.sensors['space-temp'];
    if (t > sp + db) plant.actuators.y1 = true;
    if (t < sp)      plant.actuators.y1 = false;
}

// The AHU's coil ΔT — SIGNED, leaving minus entering, and entering on
// this machine is the MIXED air, because the mixing box sits between
// the return and the coils (owner ruling: ΔT is DAT − MAT). Negative
// while cooling, positive while heating; that sign is the reason
// abs() was rejected.
function coilDt(plant) {
    return plant.derived.datT - plant.derived.matT;
}

test.describe('ddcw-ahu-unit: headless loading and scope', () => {

    test('the physics surface loads without window or document', () => {
        // loadUnit() runs the file in a bare context — the load itself
        // is the proof (a document/window read at load would
        // ReferenceError). Here: the headless API came through.
        const Unit = loadUnit();
        ['createPlant', 'update'].forEach((m) => {
            expect(typeof Unit[m], m).toBe('function');
        });
        expect(Array.isArray(Unit.points)).toBe(true);
    });

    test('the DOM half exists but resolves NOTHING at load', () => {
        // Replaces the row that pinned the shell-contract half's ABSENCE.
        // The graphic lane landed it 2026-07-30, so that row fired as
        // designed and came out with the header note it was keeping
        // honest. What has to stay true is the SPLIT, not the absence:
        // the DOM half may reference `document` only when CALLED, never
        // at module scope, or this file stops being vm-loadable and the
        // physics surface stops being independently testable.
        //
        // The bare context above is the whole assertion — a document read
        // at load ReferenceErrors before we get here. This row records
        // what that context is protecting, and names the shell-contract
        // methods so a MISSING one is as visible as a load failure.
        const Unit = loadUnit();
        expect(typeof Unit.create, 'the unit factory').toBe('function');
        const unit = Unit.create({
            programs: { sample: { blocks: [] } },
            programLabels: { sample: 'Sample' },
            defaultProgram: 'sample',
            canvasSize: { w: 100, h: 100 },
        });
        // Every method DDCWShell.createWorkbench calls, plus the sim-clock
        // prefs it reads. A missing onResize is the one whose absence is
        // LATENT — the shell reaches it only on the fullscreen edge — so
        // it earns a named row rather than trust.
        ['createPlant', 'update', 'renderUnit', 'syncControls',
            'wireControls', 'initAnim', 'onResize'].forEach((m) => {
            expect(typeof unit[m], m).toBe('function');
        });
        expect(isFinite(unit.speedDefault), 'speedDefault').toBe(true);
        expect(isFinite(unit.maxDtSim), 'maxDtSim').toBe(true);
        expect(unit.points).toBe(Unit.points);
    });
});

test.describe('ddcw-ahu-unit: point-list contract', () => {

    test('the roster is the one the design fixed', () => {
        // 5 AI + 1 BI + 3 AO + 3 BO + 5 params, named. The roster is a
        // DESIGN ruling (docs/air-side-sim.md), not an implementation
        // detail, so adding or dropping one has to be a deliberate edit
        // here as well as there.
        const Unit = loadUnit();
        expect(Unit.points.map((p) => p.id).sort()).toEqual([
            'cooling-setpoint', 'dat', 'deadband', 'econ-lockout',
            'fan-enable', 'fan-speed', 'fan-status', 'heating-setpoint',
            'hw-valve', 'mat', 'min-oa-pos', 'oa-damper', 'oat', 'rat',
            'space-temp', 'y1', 'y2',
        ]);
    });

    test('every actuator point carries a relinquishDefault of its own kind', () => {
        // The shell has NO fallback table — a missing relinquishDefault
        // resolves to undefined on release. This is the loud-failure
        // contract, asserted before it can reach a page.
        const Unit = loadUnit();
        const actuators = Unit.points.filter((p) => p.dir === 'actuator');
        expect(actuators.length).toBeGreaterThan(0);
        actuators.forEach((p) => {
            expect(p.relinquishDefault, p.id + ' relinquishDefault').not.toBeUndefined();
            if (p.kind === 'bo') expect(typeof p.relinquishDefault, p.id).toBe('boolean');
            if (p.kind === 'ao') expect(typeof p.relinquishDefault, p.id).toBe('number');
        });
    });

    test('every param point carries coherent min/max/step (the rail clamps to them)', () => {
        // Owner ruling 2026-08-03: the operator graphic's parameter rail
        // commits param edits, clamped to the roster's min/max — so on
        // params these fields are LOAD-BEARING, not informational. A
        // param without them ships an unclamped field; an inverted pair
        // ships a rail that rejects everything. Canonical IP; the ranges
        // themselves are first-cut, owner-retunable, and deliberately NOT
        // pinned to specific numbers here.
        const Unit = loadUnit();
        const params = Unit.points.filter((p) => p.kind === 'param');
        expect(params.length).toBeGreaterThan(0);
        params.forEach((p) => {
            expect(typeof p.min, p.id + ' min').toBe('number');
            expect(typeof p.max, p.id + ' max').toBe('number');
            expect(typeof p.step, p.id + ' step').toBe('number');
            expect(p.min, p.id + ' min < max').toBeLessThan(p.max);
            expect(p.step, p.id + ' step > 0').toBeGreaterThan(0);
        });
        // The deadband's floor stays above zero: a zero band short-cycles
        // by construction, and the zero-band lesson is deliberately
        // wiresheet-only (the const there is unguarded).
        const db = params.find((p) => p.id === 'deadband');
        expect(db.min, 'deadband floor above zero').toBeGreaterThan(0);
    });

    test('a fully relinquished machine rests stopped and closed', () => {
        // Every relinquishDefault is chosen so that losing the whole
        // priority array parks the unit safe: no fan, no compressor,
        // both control devices shut. A future edit that parks the
        // damper or the valve open has to argue with this row.
        const Unit = loadUnit();
        const rest = {};
        Unit.points.filter((p) => p.dir === 'actuator')
            .forEach((p) => { rest[p.id] = p.relinquishDefault; });
        expect(rest['fan-enable'], 'fan rests off').toBe(false);
        expect(rest['y1'], 'stage 1 rests off').toBe(false);
        expect(rest['y2'], 'stage 2 rests off').toBe(false);
        expect(rest['fan-speed'], 'speed reference rests at zero').toBe(0);
        expect(rest['oa-damper'], 'damper rests closed').toBe(0);
        expect(rest['hw-valve'], 'valve rests closed').toBe(0);
    });

    test('point ids are unique kebab-case, kind/dir pairs cohere, plantKey mirrors id', () => {
        const Unit = loadUnit();
        const KIND_DIR = { ai: 'sensor', bi: 'sensor', ao: 'actuator', bo: 'actuator', param: 'param' };
        const seen = new Set();
        Unit.points.forEach((p) => {
            expect(p.id, 'kebab-case id').toMatch(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/);
            expect(seen.has(p.id), 'duplicate id ' + p.id).toBe(false);
            seen.add(p.id);
            expect(KIND_DIR[p.kind], p.id + " kind '" + p.kind + "'").toBeDefined();
            expect(p.dir, p.id + ' dir').toBe(KIND_DIR[p.kind]);
            expect(typeof p.name, p.id + ' name').toBe('string');
            // The AHU keeps plantKey === id throughout, so there is one
            // name per point and no translation table to drift.
            expect(p.plantKey, p.id + ' plantKey mirrors id').toBe(p.id);
        });
    });

    test('every plantKey resolves on a fresh plant', () => {
        // The binding driver reads/writes plant.sensors / .actuators /
        // .params by plantKey — a key the plant factory doesn't seed
        // would bind silently to undefined.
        const Unit = loadUnit();
        const plant = Unit.createPlant();
        const SURFACE = { sensor: plant.sensors, actuator: plant.actuators, param: plant.params };
        Unit.points.forEach((p) => {
            expect(
                Object.prototype.hasOwnProperty.call(SURFACE[p.dir], p.plantKey),
                p.id + ' plantKey ' + p.plantKey + ' missing from plant.' + p.dir + 's',
            ).toBe(true);
        });
    });

    test('every °F point declares conv, deadband converts as a delta, percents declare none', () => {
        // `unit` cannot stand in for `conv`: a °F-labelled DELTA run
        // through the absolute formula prints −16.7 °C for a 2 °F band.
        // The reverse matters too — a `conv` on a percent point would
        // convert a damper position as a temperature.
        const Unit = loadUnit();
        Unit.points.forEach((p) => {
            if (p.unit === '°F') expect(['temp', 'deltaTemp'], p.id + ' conv').toContain(p.conv);
            if (p.unit === '%')  expect(p.conv, p.id + ' has no conv').toBeUndefined();
        });
        expect(Unit.points.find((p) => p.id === 'deadband').conv).toBe('deltaTemp');
        // Two independent setpoints, not one plus an offset — so that
        // overlapping them (a unit fighting itself) stays reachable.
        ['cooling-setpoint', 'heating-setpoint'].forEach((id) => {
            const p = Unit.points.find((q) => q.id === id);
            expect(p, id + ' exists').toBeTruthy();
            expect(p.dir).toBe('param');
        });
    });
});

test.describe('ddcw-ahu-unit: the mixing box', () => {

    test('more outdoor air drags MAT toward the outdoor temperature, both directions', () => {
        // The mixing lesson itself, and the one thing a reader can
        // check off the graphic with a calculator.
        const Unit = loadUnit();
        const matAt = (oat, damper) => quasi(Unit, (pl) => {
            setOa(pl, oat);
            pl.actuators['oa-damper'] = damper;
        }).derived.matT;

        // Cold outside: opening the dampers pulls MAT down, monotonically.
        let prev = matAt(10, 0);
        [20, 50, 80, 100].forEach((d) => {
            const cur = matAt(10, d);
            expect(cur, 'cold day, damper ' + d + '%').toBeLessThan(prev);
            prev = cur;
        });

        // Hot outside: the same move pushes MAT up.
        prev = matAt(95, 0);
        [20, 50, 80, 100].forEach((d) => {
            const cur = matAt(95, d);
            expect(cur, 'hot day, damper ' + d + '%').toBeGreaterThan(prev);
            prev = cur;
        });
    });

    test('MAT lands between OAT and RAT for any damper position, and pins at the ends', () => {
        // A CLAMP BAND on the mix, swept across weather and position —
        // including the two ends, where the mix must BE one of its
        // sources rather than merely approach it.
        const Unit = loadUnit();
        [-10, 10, 40, 68, 95, 110].forEach((oat) => {
            for (let d = 0; d <= 100; d += 10) {
                const pl = quasi(Unit, (p) => {
                    setOa(p, oat);
                    p.actuators['oa-damper'] = d;
                });
                const lo = Math.min(oat, pl.zoneT);
                const hi = Math.max(oat, pl.zoneT);
                const label = 'OAT ' + oat + ' / damper ' + d + '%';
                expect(pl.derived.matT, label + ' floor').toBeGreaterThanOrEqual(lo - 1e-9);
                expect(pl.derived.matT, label + ' ceiling').toBeLessThanOrEqual(hi + 1e-9);
            }
            const shut = quasi(Unit, (p) => { setOa(p, oat); p.actuators['oa-damper'] = 0; });
            expect(shut.derived.matT, 'dampers shut → all return air').toBeCloseTo(shut.zoneT, 9);
            const wide = quasi(Unit, (p) => { setOa(p, oat); p.actuators['oa-damper'] = 100; });
            expect(wide.derived.matT, 'dampers wide → all outdoor air').toBeCloseTo(oat, 6);
        });
    });

    test('the damper command is obeyed with no plant-side minimum, and clamps out of range', () => {
        // Minimum outdoor air is the SEQUENCE's job. A plant-side floor
        // would silently do the program's work and make a deleted
        // min-OA block undemonstrable — the fault most worth showing.
        // Out-of-range commands still clamp to a physical fraction.
        const Unit = loadUnit();
        const closed = quasi(Unit, (pl) => { pl.actuators['oa-damper'] = 0; });
        expect(closed.derived.oaFrac, 'zero really means zero').toBe(0);
        expect(closed.params['min-oa-pos'], 'the minimum lives on a param, unused by physics')
            .toBeGreaterThan(0);

        expect(quasi(Unit, (pl) => { pl.actuators['oa-damper'] = 150; }).derived.oaFrac).toBe(1);
        expect(quasi(Unit, (pl) => { pl.actuators['oa-damper'] = -40; }).derived.oaFrac).toBe(0);
    });

    test('with no airflow the mixed air is the return air', () => {
        // The fraction is moot when nothing moves — the casing air came
        // from the return.
        const Unit = loadUnit();
        const off = quasi(Unit, (pl) => {
            pl.actuators['fan-enable'] = false;
            pl.actuators['oa-damper'] = 100;
            setOa(pl, -10);
        });
        expect(off.derived.airflowOn).toBe(false);
        expect(off.derived.matT).toBe(off.zoneT);
    });
});

test.describe('ddcw-ahu-unit: the coil section (quasi-static)', () => {

    test('the heating coil raises dry-bulb and leaves humidity ratio alone', () => {
        // A heating coil rides W through unchanged — no latent term.
        // The DIRECTION plus the conserved quantity, monotone in the
        // valve position.
        const Unit = loadUnit();
        const cold = (hw) => quasi(Unit, (pl) => {
            setOa(pl, 20);
            pl.zoneT = 68;
            pl.actuators.y1 = false;
            pl.actuators['hw-valve'] = hw;
        });
        const shut = cold(0);
        expect(shut.derived.afterHeatT).toBeCloseTo(shut.derived.matT, 9);

        let prev = shut.derived.afterHeatT;
        [25, 50, 75, 100].forEach((hw) => {
            const p = cold(hw);
            expect(p.derived.afterHeatT, 'valve ' + hw + '% warms the air').toBeGreaterThan(prev);
            expect(p.derived.afterHeatW, 'valve ' + hw + '% holds W').toBeCloseTo(p.derived.matW, 9);
            expect(p.derived.qHeat, 'valve ' + hw + '% carries load').toBeGreaterThan(0);
            prev = p.derived.afterHeatT;
        });
    });

    test('the heating coil holds a leaving-air ceiling, and W rides through it too', () => {
        // The mirror of the DX coil's freeze floor. qHeat is a fixed
        // Btu/h independent of airflow, so without a ceiling the leaving
        // dry-bulb rises without bound as the fan starves — past 212 °F,
        // where a saturation humidity ratio does not exist at sea level,
        // satHumRatio returns NEGATIVE, and buildState silently zeroes W.
        // That published a heating coil DRYING the air, breaking the
        // invariant the row above asserts, with no error anywhere.
        // Assert the BAND and the conserved quantity, never the value.
        const Unit = loadUnit();
        const at = (fan) => quasi(Unit, (pl) => {
            setOa(pl, 10);
            pl.zoneT = 68;
            pl.actuators['hw-valve'] = 100;
            pl.actuators['fan-speed'] = fan;
            pl.actuators.y1 = false;
        }).derived;

        let sawCeilingBind = false;
        let prev = null;
        [100, 60, 40, 30, 25, 20, 10, 5].forEach((fan) => {
            const d = at(fan);
            const tag = 'fan ' + fan + '%';
            expect(isFinite(d.afterHeatT), tag + ' finite').toBe(true);
            expect(d.afterHeatT, tag + ': the coil still heats').toBeGreaterThan(d.matT);
            // Not a band on HW_LEAVE_MAX — a band on the ENGINE. Above
            // 212 °F at sea level a saturation humidity ratio does not
            // exist, so any leaving state up there is outside the math's
            // validity, whatever the feel constant is retuned to.
            expect(d.afterHeatT, tag + ': and stays inside the engine’s envelope')
                .toBeLessThan(212);
            expect(d.afterHeatW, tag + ': W rides through unchanged').toBeCloseTo(d.matW, 12);
            expect(d.afterHeatW, tag + ': and is not zeroed').toBeGreaterThan(0);
            // The published load is what the AIR absorbed, so it cannot
            // outrun the temperatures once the ceiling binds.
            expect(d.qHeat, tag + ': the load matches the air path').toBeGreaterThan(0);
            // Anti-vacuity: less air over a fixed load deepens the rise,
            // UNTIL the ceiling takes over and it stops. Seeing that
            // stop is the proof the clamp is doing something.
            if (prev !== null && d.afterHeatT <= prev + 1e-9) sawCeilingBind = true;
            prev = d.afterHeatT;
        });
        expect(sawCeilingBind, 'the sweep starved the fan past the ceiling').toBe(true);

        // Two flows deep inside the clamped region land on the SAME
        // leaving temperature — a shared cap, not a per-flow curve — and
        // the load falls with the air that has to carry it.
        expect(at(5).afterHeatT, 'the ceiling is a shared cap')
            .toBeCloseTo(at(10).afterHeatT, 9);
        expect(at(5).qHeat, 'and the load falls with the airflow')
            .toBeLessThan(at(10).qHeat);
    });

    test('the DX coil cools whatever the heating coil hands it', () => {
        const Unit = loadUnit();
        const on = quasi(Unit, (pl) => { pl.actuators.y1 = true; });
        expect(on.derived.coilLeaveT).toBeLessThan(on.derived.afterHeatT);
        expect(on.derived.capActive).toBe(true);

        const idle = quasi(Unit, (pl) => { pl.actuators.y1 = false; });
        expect(idle.derived.stage).toBe(0);
        expect(idle.derived.coilLeaveT).toBeCloseTo(idle.derived.afterHeatT, 9);
    });

    test('ΔT is signed: negative under the DX coil, positive under the HW coil', () => {
        // The whole reason abs() was rejected. DAT − MAT, on the pair
        // the badge will paint.
        const Unit = loadUnit();
        const cooling = quasi(Unit, (pl) => { pl.actuators.y1 = true; pl.actuators.y2 = true; });
        expect(coilDt(cooling), 'cooling drives the air down').toBeLessThan(0);

        const heating = quasi(Unit, (pl) => {
            setOa(pl, 20);
            pl.zoneT = 66;
            pl.actuators.y1 = false;
            pl.actuators['hw-valve'] = 60;
        });
        expect(coilDt(heating), 'heating drives the air up').toBeGreaterThan(0);

        // Fan running, neither coil called: the only thing left is fan
        // heat, so the delta is small and POSITIVE — the motor is the
        // last piece of equipment in the air path. "Small" is asserted
        // as an ORDERING against a real coil delta, not as a band: in
        // this probe the fan-only delta IS FAN_HEAT exactly, so a bare
        // `< 3` would be a ceiling on a TUNE BY FEEL constant whose own
        // comment argues for raising it (a hot mechanical room), with
        // 3× headroom.
        const neither  = quasi(Unit, (pl) => { pl.actuators.y1 = false; });
        const oneStage = quasi(Unit, (pl) => { pl.actuators.y1 = true; });
        expect(coilDt(neither)).toBeGreaterThan(0);
        expect(Math.abs(coilDt(neither)), 'fan heat is small beside a working coil')
            .toBeLessThan(Math.abs(coilDt(oneStage)));

        // No airflow: both sensors read the zone, so the delta is zero.
        const still = quasi(Unit, (pl) => { pl.actuators['fan-enable'] = false; });
        expect(coilDt(still)).toBeCloseTo(0, 9);
    });

    test('stage 2 pulls a deeper ΔT than stage 1, and the count is ADDITIVE', () => {
        // Additive, NOT the FCU's Y2-implies-Y1 interlock: one
        // energized stage is one stage of capacity whichever one it is,
        // so a sequence that calls Y2 without Y1 delivers half — which
        // is diagnosable, where an interlock would hide the miswire.
        const Unit = loadUnit();
        const at = (y1, y2) => quasi(Unit, (pl) => { pl.actuators.y1 = y1; pl.actuators.y2 = y2; });
        expect(at(false, false).derived.stage).toBe(0);
        expect(at(true, false).derived.stage).toBe(1);
        expect(at(false, true).derived.stage, 'y2 alone is ONE stage').toBe(1);
        expect(at(true, true).derived.stage).toBe(2);
        expect(coilDt(at(false, true)), 'y2 alone matches y1 alone')
            .toBeCloseTo(coilDt(at(true, false)), 9);
        expect(coilDt(at(true, true)), 'both stages outcool one')
            .toBeLessThan(coilDt(at(true, false)));
    });

    test('more fan → shallower coil ΔT at a fixed stage (monotone, both stages)', () => {
        // The same load spread over more air is a shallower ΔT. Signed
        // convention: cooling is negative, so "shallower" is CLOSER TO
        // ZERO. Fan values stay above the floor-clamp region so the
        // ordering is strict.
        const Unit = loadUnit();
        [1, 2].forEach((stage) => {
            const dts = [50, 75, 100].map((fan) => coilDt(quasi(Unit, (pl) => {
                pl.actuators['fan-speed'] = fan;
                pl.actuators.y1 = stage >= 1;
                pl.actuators.y2 = stage >= 2;
            })));
            expect(dts[0], 'stage ' + stage + ' 50% vs 75%').toBeLessThan(dts[1]);
            expect(dts[1], 'stage ' + stage + ' 75% vs 100%').toBeLessThan(dts[2]);
            expect(dts[2], 'stage ' + stage + ' ΔT at 100% stays negative').toBeLessThan(0);
        });
    });

    test('a fault collapses the DX capacity to zero ΔT', () => {
        // The "no ΔT over the coil" diagnostic: an energized-but-faulted
        // compressor moves no heat, so the coil leaves at its entering
        // air EXACTLY (zero load through the psych solver is an
        // identity) and only fan heat remains.
        const Unit = loadUnit();
        const healthy = quasi(Unit, (pl) => { pl.actuators.y2 = true; });
        expect(coilDt(healthy)).toBeLessThan(-3);
        const faulted = quasi(Unit, (pl) => {
            pl.actuators.y2 = true;
            pl.conditions.fault = 'low-charge';
        });
        expect(faulted.derived.capActive).toBe(false);
        expect(faulted.derived.coilLeaveT).toBeCloseTo(faulted.derived.matT, 9);
    });

    test('the coil holds a freeze floor and never leaves above its entering air while cooling', () => {
        // Sweep WEATHER × damper × fan × stage × fault. Two clamps close
        // the cooling model: a floor keeps a starved coil above freezing
        // (COIL_FLOOR is a rough constant — assert the BAND, not the
        // value), and a cooling coil can never leave WARMER than the air
        // it was handed. The 5%-fan extreme also pins solver-failure
        // muting: an impossible load-per-cfm falls back to the floor,
        // never to NaN and never to no-cooling.
        //
        // The oaT and damper axes are load-bearing, not thoroughness.
        // Without them afterHeatT is pinned near 76 °F by the default
        // day, the floor can never bind at stage 0, and the ceiling
        // assertion passes vacuously — which is exactly how a freeze
        // clamp that fired on a DE-ENERGIZED coil (inventing up to
        // 55 °F of rise across two dead coils) shipped green.
        const Unit = loadUnit();
        let sawFloorBind = false;
        [-10, 10, 35, 55, 80, 95].forEach((oat) => {
            [0, 50, 100].forEach((damper) => {
                [5, 30, 60, 100].forEach((fan) => {
                    [0, 1, 2].forEach((stage) => {
                        ['none', 'low-charge'].forEach((fault) => {
                            const p = quasi(Unit, (pl) => {
                                setOa(pl, oat);
                                pl.actuators['oa-damper'] = damper;
                                pl.actuators['fan-speed'] = fan;
                                pl.actuators.y1 = stage >= 1;
                                pl.actuators.y2 = stage >= 2;
                                pl.conditions.fault = fault;
                            });
                            const label = 'OAT ' + oat + ' / damper ' + damper
                                + '% / fan ' + fan + '% / stage ' + stage + ' / ' + fault;
                            expect(isFinite(p.coilLeaveT), label + ' finite').toBe(true);
                            // Floor, but only where a coil could hold one:
                            // handed air already below freezing, a DX coil
                            // cannot warm it back up.
                            const floor = Math.min(32, p.derived.afterHeatT);
                            expect(p.coilLeaveT, label + ' floor').toBeGreaterThanOrEqual(floor - 1e-9);
                            expect(p.coilLeaveT, label + ' ceiling')
                                .toBeLessThanOrEqual(p.derived.afterHeatT + 1e-9);
                            if (p.derived.capActive && p.coilLeaveT >= 32
                                && p.coilLeaveT < p.derived.afterHeatT - 20) sawFloorBind = true;
                        });
                    });
                });
            });
        });
        // Anti-vacuity: the sweep has to REACH a starved running coil,
        // or the floor half of the row proves nothing.
        expect(sawFloorBind, 'the sweep reached a starved, energized coil').toBe(true);
    });

    test('a de-energized coil is passive — no clamp invents heat across it', () => {
        // The freeze floor belongs to an ENERGIZED evaporator. With the
        // compressors off (or faulted) the DX coil is a passive heat
        // exchanger, so the air leaves exactly as it arrived however
        // cold that is — which is what keeps "someone deleted the
        // min-OA block on a design-cold morning" demonstrable instead of
        // silently protected by the plant.
        const Unit = loadUnit();
        [['stage 0', (pl) => { pl.actuators.y1 = false; }],
         ['faulted', (pl) => { pl.actuators.y1 = true; pl.actuators.y2 = true;
                               pl.conditions.fault = 'low-charge'; }]].forEach(([label, stageMut]) => {
            [-20, 0, 20].forEach((oat) => {
                const p = quasi(Unit, (pl) => {
                    setOa(pl, oat);
                    pl.actuators['oa-damper'] = 100;      // the deleted min-OA block
                    pl.actuators['hw-valve'] = 0;
                    stageMut(pl);
                });
                const tag = label + ' at OAT ' + oat;
                expect(p.derived.capActive, tag + ': nothing is transferring heat').toBe(false);
                expect(p.derived.coilLeaveT, tag + ': the coil passes the air through')
                    .toBeCloseTo(p.derived.afterHeatT, 9);
                expect(coilDt(p), tag + ': the only ΔT is the fan')
                    .toBeCloseTo(p.derived.datT - p.derived.coilLeaveT, 9);
            });
        });

        // …and a partly-open heating valve moves DAT from its very first
        // percent of stroke, rather than disappearing under a clamp.
        let prev = null;
        [0, 10, 20, 30].forEach((hw) => {
            const p = quasi(Unit, (pl) => {
                setOa(pl, 20);
                pl.actuators['oa-damper'] = 100;
                pl.actuators['hw-valve'] = hw;
                pl.actuators.y1 = false;
            });
            if (prev !== null) {
                expect(p.derived.datT, 'valve ' + hw + '% is visible at the discharge')
                    .toBeGreaterThan(prev);
            }
            prev = p.derived.datT;
        });
    });

    test('a starved DX coil pins at its floor — it does not stop cooling', () => {
        // The solver-failure path. Below a certain airflow the requested
        // load per cfm drives the psych inversion past bone-dry and it
        // returns ok:false. That is a coil that ran out of AIR, and the
        // fallback has to keep it cold: falling back to the entering air
        // gave a RUNNING coil a zero ΔT — this model's own signature for
        // a faulted compressor — and made the ΔT non-monotone in
        // airflow, so one step of the fan slider flipped the DX coil
        // into a heater.
        const Unit = loadUnit();
        [1, 2].forEach((stage) => {
            let prev = null;
            [30, 20, 15, 10, 8, 5, 3].forEach((fan) => {
                const p = quasi(Unit, (pl) => {
                    pl.actuators['fan-speed'] = fan;
                    pl.actuators.y1 = stage >= 1;
                    pl.actuators.y2 = stage >= 2;
                });
                const tag = 'stage ' + stage + ' at fan ' + fan + '%';
                expect(p.derived.capActive, tag + ': the compressors are still called').toBe(true);
                expect(coilDt(p), tag + ': the coil is still cooling').toBeLessThan(0);
                expect(p.derived.qCool, tag + ': and still removing heat').toBeGreaterThan(0);
                // Less air over the same coil never removes MORE heat.
                if (prev !== null) {
                    expect(p.derived.qCool, tag + ': monotone in airflow')
                        .toBeLessThanOrEqual(prev + 1e-9);
                }
                prev = p.derived.qCool;
            });
        });
    });

    test('a unit fighting itself is reachable — both coils carry load at once', () => {
        // Two independent setpoints make overlapping them possible, and
        // the plant runs the result honestly instead of interlocking it
        // away. The DX coil undoes part of the heat it was handed: the
        // air leaves warmer than it entered and the machine burns both
        // fuels doing it.
        const Unit = loadUnit();
        const p = quasi(Unit, (pl) => {
            pl.actuators['hw-valve'] = 100;
            pl.actuators.y1 = true;
            pl.actuators.y2 = true;
        });
        expect(p.derived.qHeat, 'the valve is carrying load').toBeGreaterThan(0);
        expect(p.derived.capActive, 'and so are the compressors').toBe(true);
        expect(p.derived.afterHeatT, 'the heating coil warmed the air')
            .toBeGreaterThan(p.derived.matT);
        expect(p.derived.coilLeaveT, 'the DX coil took some of it back')
            .toBeLessThan(p.derived.afterHeatT);
    });
});

test.describe('ddcw-ahu-unit: airflow, proof, and the blind low-limit', () => {

    test('a broken belt keeps the command and loses the airflow', () => {
        // The three airflow facts stay distinct: fanCmd is what the
        // sequence asked for, airflowOn is whether air moves,
        // fan-status is what the proof switch reports. A belt fault
        // splits the first from the other two.
        const Unit = loadUnit();
        const pl = runToProof(Unit, null);
        expect(pl.sensors['fan-status'], 'healthy run proves airflow').toBe(true);

        pl.conditions.fault = 'fan-belt';
        Unit.update(pl, 1);
        expect(pl.derived.fanCmd, 'the sequence is still calling for the fan').toBe(true);
        expect(pl.derived.airflowOn, 'but no air moves').toBe(false);
        expect(pl.sensors['fan-status'], 'and the proof drops').toBe(false);
        expect(pl.anim.fanFrac, 'the blades stop').toBe(0);
    });

    test('with the air stopped, DAT reads the zone — the blind-limit case', () => {
        // KEEP this branch. A discharge low-limit watching DAT goes
        // BLIND the moment airflow stops, because DAT stops reporting
        // the coil (codebase-issues #225). fan-status is what a correct
        // sequence interlocks on instead — and the contrast is only
        // demonstrable if the plant models the blindness honestly.
        const Unit = loadUnit();
        ['fan-belt', 'none'].forEach((fault) => {
            const pl = quasi(Unit, (p) => {
                p.actuators.y2 = true;                  // full cooling called…
                p.conditions.fault = fault;
                if (fault === 'none') p.actuators['fan-enable'] = false;   // …and no air, either way
            });
            expect(pl.derived.airflowOn, fault).toBe(false);
            expect(pl.derived.datT, fault + ': DAT reads the zone, not the coil').toBe(pl.zoneT);
            expect(pl.sensors['dat'], fault).toBe(pl.zoneT);
            expect(pl.sensors['fan-status'], fault + ': and proof is down').toBe(false);
        });
    });

    test('DAT goes blind the instant airflow stops, not on the coil lag', () => {
        // The row above is a QUASI-STATIC probe, and with airflow off
        // the coil target is already zoneT — so coilLeaveT === zoneT and
        // `airflowOn ? coilLeaveT + FAN_HEAT : zoneT` returns the same
        // number as a `coilLeaveT + (airflowOn ? FAN_HEAT : 0)` that had
        // lost the branch entirely. It pins the fan-heat offset, not the
        // source. The blindness only shows on a TRAJECTORY, where the
        // coil metal is still cold when the air stops — and a discharge
        // low-limit that kept reading the cold coil after airflow
        // stopped would be the exact inverse of the lesson
        // (codebase-issues #225).
        const Unit = loadUnit();
        const pl = run(Unit, (p) => { p.actuators.y1 = true; p.actuators.y2 = true; }, 200, 1);
        expect(pl.derived.airflowOn, 'the healthy run is moving air').toBe(true);
        expect(pl.zoneT - pl.sensors['dat'], 'a real coil delta is showing').toBeGreaterThan(5);

        pl.conditions.fault = 'fan-belt';
        Unit.update(pl, 1);                              // ONE tick after the belt goes
        expect(pl.derived.airflowOn).toBe(false);
        expect(pl.zoneT - pl.coilLeaveT, 'the coil itself is still cold').toBeGreaterThan(5);
        expect(pl.sensors['dat'] - pl.coilLeaveT, 'DAT is not tracking the coil').toBeGreaterThan(5);
        expect(Math.abs(pl.sensors['dat'] - pl.zoneT), 'DAT reads the zone').toBeLessThan(0.5);
    });

    test('proof makes slowly and breaks at once', () => {
        // A duct-pressure switch is asymmetric, and the asymmetry is
        // the whole reason a sequence has to be written around it.
        // Assert the ORDERING — makes late, breaks on the very next
        // tick — never the delay's value.
        const Unit = loadUnit();
        const pl = Unit.createPlant();
        expect(pl.sensors['fan-status'], 'a fresh plant has not proved anything').toBe(false);

        let ticksToMake = 0;
        for (let i = 1; i <= 600 && !pl.sensors['fan-status']; i++) {
            Unit.update(pl, 1);
            ticksToMake = i;
        }
        expect(pl.sensors['fan-status'], 'proof eventually makes').toBe(true);
        expect(ticksToMake, 'it did not make on the first tick').toBeGreaterThan(1);

        // Break it: one tick, whatever its size.
        pl.actuators['fan-enable'] = false;
        Unit.update(pl, 1);
        expect(pl.sensors['fan-status'], 'proof breaks in a single tick').toBe(false);

        // And an interrupted run banks no credit toward the next make.
        pl.actuators['fan-enable'] = true;
        Unit.update(pl, 1);
        expect(pl.sensors['fan-status'], 'the make delay restarts from zero').toBe(false);
    });
});

test.describe('ddcw-ahu-unit: zone trajectory (integration)', () => {

    // 60 × 5 s = 300 sim-seconds — enough for the sign of the balance
    // to separate the runs cleanly at any sane tuning.
    const STEPS = 60;
    const DT = 5;

    test('energy-balance sign: gains push the zone up, cooling pulls it down, heat pushes it back', () => {
        const Unit = loadUnit();
        const start = Unit.createPlant().zoneT;
        const off = run(Unit, (pl) => {
            pl.actuators.y1 = false;
            pl.actuators['fan-enable'] = false;
        }, STEPS, DT);
        const cool = run(Unit, (pl) => { pl.actuators.y2 = true; }, STEPS, DT);
        expect(off.zoneT, 'cooling off under gains').toBeGreaterThan(start);
        expect(cool.zoneT, 'both stages overwhelm the gains').toBeLessThan(start);

        // A cold morning with the valve shut loses the zone; open it and
        // the same morning holds.
        const noHeat = run(Unit, (pl) => {
            setOa(pl, 10); pl.actuators.y1 = false;
        }, STEPS, DT);
        const heat = run(Unit, (pl) => {
            setOa(pl, 10); pl.actuators.y1 = false; pl.actuators['hw-valve'] = 100;
        }, STEPS, DT);
        expect(noHeat.zoneT, 'no heat on a cold morning').toBeLessThan(start);
        expect(heat.zoneT, 'the coil carries it').toBeGreaterThan(noHeat.zoneT);
    });

    test('stage 2 cools the zone faster than stage 1, and outdoor air is a real load', () => {
        const Unit = loadUnit();
        const s1 = run(Unit, (pl) => { pl.actuators.y1 = true; pl.actuators.y2 = false; }, STEPS, DT);
        const s2 = run(Unit, (pl) => { pl.actuators.y1 = true; pl.actuators.y2 = true; }, STEPS, DT);
        expect(s2.zoneT).toBeLessThan(s1.zoneT);

        // The outdoor-air load rides in on the supply air, so opening
        // the dampers on a hot day costs the zone.
        const min = run(Unit, (pl) => { setOa(pl, 95); pl.actuators['oa-damper'] = 20; }, STEPS, DT);
        const wide = run(Unit, (pl) => { setOa(pl, 95); pl.actuators['oa-damper'] = 80; }, STEPS, DT);
        expect(wide.zoneT, 'more hot outdoor air is a warmer zone').toBeGreaterThan(min.zoneT);

        // …and it is counted ONCE. At a fixed zone and outdoor temp the
        // damper position cannot move qGain, which carries only the
        // envelope and the internals; the ventilation load shows up in
        // qCool instead, as less net cooling delivered.
        const shut = quasi(Unit, (pl) => { setOa(pl, 95); pl.actuators['oa-damper'] = 20; });
        const open = quasi(Unit, (pl) => { setOa(pl, 95); pl.actuators['oa-damper'] = 80; });
        expect(shut.derived.qGain, 'qGain is envelope + internal only')
            .toBeCloseTo(open.derived.qGain, 9);
        expect(open.derived.qCool, 'the ventilation load lands in the supply-air term')
            .toBeLessThan(shut.derived.qCool);
    });

    test('coil lag: the leaving temp ramps toward target and a huge step cannot overshoot', () => {
        const Unit = loadUnit();
        const pl = Unit.createPlant();
        pl.actuators.y2 = true;
        Unit.update(pl, 0);                     // seed at the cold two-stage target
        const cold = pl.coilLeaveT;
        pl.actuators.y1 = false;
        pl.actuators.y2 = false;                // compressors drop out; fan keeps running
        Unit.update(pl, 1);                     // 1 sim-second later…
        expect(pl.coilLeaveT).toBeGreaterThan(cold);         // …warming toward the mixed air
        expect(pl.coilLeaveT).toBeLessThan(pl.derived.matT); // …but still cold (residual cooling)
        Unit.update(pl, 1e6);                   // a step far beyond any COIL_TAU
        // Math.min(1, dt/τ) lands the lag exactly ON that tick's own
        // target — never past it. With no capacity called the target is
        // the air the coils were handed, so compare against the same
        // tick's afterHeatT rather than a value read a step earlier.
        expect(pl.coilLeaveT).toBeCloseTo(pl.derived.afterHeatT, 9);
    });

    test('on the default day stage 1 reaches its off point and cycles', () => {
        // The arrival story the file's TUNE BY FEEL block promises: one DX
        // stage pulls the space down to its cut-out and CYCLES, rather
        // than holding it somewhere inside the deadband at 100 % duty —
        // which is what the shipped tuning did before 2026-07-29 (the
        // balance sat above the cut-out, so the stage never broke).
        //
        // Deliberately NOT a row on Q_INT_DEF or on the balance
        // temperature: both are feel constants. What is asserted is that
        // the off point is REACHED, that the stage makes again afterwards
        // so this is a cycle and not a latch, and that duty is therefore
        // under 100 %. Every retune in the tuned direction — less internal
        // gain, more stage capacity, a faster or slower zone — keeps all
        // three green; only a retune that gives the cycling back up goes
        // red, which is the point.
        //
        // Cap-and-break rather than a fixed run length, for the same
        // reason runToProof is written that way: a fixed tick count would
        // be an undeclared ceiling on C_ZONE. The cap is 12 sim-hours
        // against a measured ~82 sim-minutes to the first re-make at the
        // shipped tuning (~2.7 h even with the zone capacitance doubled),
        // and reaching it is the failure.
        const Unit = loadUnit();
        const DT = 5;
        const CAP_TICKS = Math.round(12 * 3600 / DT);
        const plant = Unit.createPlant();
        expect(plant.actuators.y1, 'the arrival state has stage 1 running').toBe(true);

        let ticks = 0, onTicks = 0, cutOuts = 0, reMakes = 0;
        let prev = plant.actuators.y1;
        for (let i = 0; i < CAP_TICKS; i++) {
            stage1Control(plant);
            Unit.update(plant, DT);
            ticks++;
            if (plant.actuators.y1) onTicks++;
            if (plant.actuators.y1 !== prev) {
                if (plant.actuators.y1) { if (cutOuts > 0) reMakes++; } else cutOuts++;
                prev = plant.actuators.y1;
            }
            if (cutOuts >= 1 && reMakes >= 1) break;
        }
        expect(cutOuts, 'stage 1 reached its off point (the zone crossed the cut-out)')
            .toBeGreaterThanOrEqual(1);
        expect(reMakes, 'and made again — a cycle, not a latch').toBeGreaterThanOrEqual(1);
        expect(onTicks / ticks, 'so the duty cycle is not 100 %').toBeLessThan(1);
        // The zone rode the band rather than diving through it: the
        // cut-out is the SETPOINT under this convention, so a zone that
        // ended far below it would mean the stage is not being released.
        expect(plant.zoneT, 'and the zone is back inside its own band')
            .toBeGreaterThan(plant.params['cooling-setpoint'] - 1);
    });

    test('zoneT safety clamps hold at both ends', () => {
        const Unit = loadUnit();
        const hot = Unit.createPlant();
        hot.zoneT = 130;
        Unit.update(hot, 1);
        expect(hot.zoneT).toBe(120);
        const cold = Unit.createPlant();
        cold.zoneT = 25;
        setOa(cold, -20);
        cold.actuators.y1 = false;
        cold.actuators['fan-enable'] = false;
        Unit.update(cold, 1);
        expect(cold.zoneT).toBe(40);
    });

    test('the outdoor air CHASES its target instead of jumping to it', () => {
        // The sustained-cold ruling (2026-08-09), engine-side. Four
        // claims, none of them the RATE — OA_RAMP_RATE is a measured
        // usability threshold and this file does not pin values:
        //   1. a target write does not move the air on the same tick;
        //   2. the walk is LINEAR — equal sim-time, equal travel;
        //   3. it is spent in SIM-TIME, so the clock speed cannot change
        //      the travel (the constant's own load-bearing claim);
        //   4. it SNAPS on arrival rather than asymptoting, and never
        //      overshoots.
        const Unit = loadUnit();

        // 1 — a fresh plant is settled, and the knob alone changes
        // nothing about the air the coil sees.
        const pl = Unit.createPlant();
        expect(pl.oaTarget, 'arrival weather is settled').toBe(pl.oaT);
        const from = pl.oaT;
        pl.oaTarget = -20;
        expect(pl.oaT, 'writing the knob is not writing the weather').toBe(from);

        // 2 — equal steps. Two ticks of the same dt move it twice as far
        // as one, exactly.
        Unit.update(pl, 1);
        const afterOne = from - pl.oaT;
        expect(afterOne, 'the first tick moved the air').toBeGreaterThan(0);
        Unit.update(pl, 1);
        expect(from - pl.oaT, 'the walk is linear').toBeCloseTo(2 * afterOne, 9);

        // 3 — sim-time, not tick count. Ten 1-second steps and one
        // 10-second step land in the same place, so the host clock
        // multiplier cannot change how far the weather gets.
        const slow = Unit.createPlant();
        slow.oaTarget = -20;
        for (let i = 0; i < 10; i++) Unit.update(slow, 1);
        const fast = Unit.createPlant();
        fast.oaTarget = -20;
        Unit.update(fast, 10);
        expect(fast.oaT, 'the same sim-seconds, the same weather')
            .toBeCloseTo(slow.oaT, 9);

        // 4 — arrival is exact, and it stays. A step big enough to
        // overshoot lands ON the target, and further ticks leave it.
        const arriving = Unit.createPlant();
        arriving.oaTarget = 40;
        for (let i = 0; i < 500 && arriving.oaT !== 40; i++) Unit.update(arriving, 5);
        expect(arriving.oaT, 'it arrived, exactly').toBe(40);
        Unit.update(arriving, 5);
        expect(arriving.oaT, 'and stayed there').toBe(40);

        // Both directions — a warming trend is the same walk.
        const warming = Unit.createPlant();
        setOa(warming, 0);
        warming.oaTarget = 80;
        Unit.update(warming, 2);
        expect(warming.oaT, 'the air walks up as well as down').toBeGreaterThan(0);
        expect(warming.oaT, 'and does not overshoot on the way').toBeLessThanOrEqual(80);
    });

    test('a non-finite target freezes the weather rather than poisoning it', () => {
        // The knob is a DOM read, so NaN is reachable. `oaT` is the
        // quantity the whole air path is solved from, so a bad target
        // must not be allowed to walk into it — the plant holds the last
        // real weather and keeps running, which is the same posture
        // validate-and-mute takes one row down.
        const Unit = loadUnit();
        [NaN, Infinity, undefined].forEach((bad) => {
            const pl = Unit.createPlant();
            const held = pl.oaT;
            pl.oaTarget = bad;
            Unit.update(pl, 5);
            Unit.update(pl, 5);
            expect(pl.oaT, String(bad) + ' target').toBe(held);
            expect(pl.derived.invalid, String(bad) + ' target still ticks').toBe(false);
        });
    });

    test('simSec accumulates sim seconds', () => {
        const Unit = loadUnit();
        const pl = Unit.createPlant();
        Unit.update(pl, 2);
        Unit.update(pl, 2);
        Unit.update(pl, 2);
        expect(pl.simSec).toBe(6);
    });

    test('non-finite inputs mute the tick without touching the integrated state', () => {
        // Validate-and-mute, headless: derived.invalid flags the paint
        // layer and the integrator never runs on the junk. Every read
        // the gate covers has to mute — a knob added to the gate later
        // without a row here would be untested.
        const Unit = loadUnit();
        [
            ['fan-speed actuator',  (pl) => { pl.actuators['fan-speed'] = NaN; }],
            ['oa-damper actuator',  (pl) => { pl.actuators['oa-damper'] = NaN; }],
            ['hw-valve actuator',   (pl) => { pl.actuators['hw-valve'] = Infinity; }],
            ['the outdoor knob',    (pl) => { pl.oaT = NaN; }],
            ['the load knob',       (pl) => { pl.qInternal = NaN; }],
            ['the zone state',      (pl) => { pl.zoneT = NaN; }],
        ].forEach(([label, mutate]) => {
            const pl = Unit.createPlant();
            mutate(pl);
            const z0 = pl.zoneT;
            Unit.update(pl, 5);
            expect(pl.derived.invalid, label).toBe(true);
            expect(pl.simSec, label + ' left the clock alone').toBe(0);
            if (isFinite(z0)) expect(pl.zoneT, label + ' left the zone alone').toBe(z0);
        });
    });
});

test.describe('ddcw-ahu-unit: sensed vs truth', () => {

    test('an active override splits the sensed value from the integrating truth', () => {
        // The real-vs-sensed lesson: the program reads the forced number
        // while the actual zone keeps integrating on physics, and the
        // return-duct probe keeps measuring real air — so the two chips
        // visibly disagree.
        const Unit = loadUnit();
        const pl = Unit.createPlant();
        pl.override['space-temp'] = { active: true, value: 60 };
        for (let i = 0; i < 10; i++) Unit.update(pl, 5);
        expect(pl.sensors['space-temp'], "the program's view").toBe(60);
        expect(pl.zoneT, 'the truth kept moving').not.toBe(60);
        expect(pl.derived.overrideActive).toBe(true);
        expect(pl.derived.sensedT).toBe(60);
        expect(pl.sensors['rat'], 'the return probe reads the truth').toBe(pl.zoneT);
        expect(pl.derived.eatT, 'and so does the entering-air sample').not.toBe(60);

        pl.override['space-temp'].active = false;       // release rejoins them
        Unit.update(pl, 5);
        expect(pl.sensors['space-temp']).toBe(pl.zoneT);
        expect(pl.sensors['rat']).toBe(pl.zoneT);
    });

    test('every analog input is overridable, and the proof switch is not', () => {
        // The map is keyed by sensor point id. It carried only space-temp
        // while this file was physics-only; the controls half grew the
        // other four on 2026-07-30 (owner decision), because each teaches
        // a distinct fault and an id with no entry silently reads truth.
        //
        // The exclusion is the load-bearing half of this row:
        // `fan-status` is a proof SWITCH, not a measurement of a
        // continuous value, so there is nothing to override — and the
        // publish step routes it around sensedValue() to say so. A future
        // edit that adds it here would be a category error, not a feature.
        const Unit = loadUnit();
        const plant = Unit.createPlant();
        const ai = Unit.points
            .filter((p) => p.kind === 'ai')
            .map((p) => p.id)
            .sort();
        expect(Object.keys(plant.override).sort()).toEqual(ai);
        expect(plant.override['fan-status'], 'a proof switch reports its own state')
            .toBeUndefined();
        // Every entry starts released — a fresh plant tells no lies.
        Object.keys(plant.override).forEach((k) => {
            expect(plant.override[k].active, k + ' starts released').toBe(false);
        });
    });

    test('forcing any analog input splits it from the truth', () => {
        // The generalisation of the space-temp row above, walked across
        // the whole set. The physics reads plant state and never
        // plant.sensors, so a forced sensor lies to the program and to
        // nothing else.
        const Unit = loadUnit();
        [['rat', 'zoneT'], ['oat', 'oaT'], ['mat', null], ['dat', null]].forEach((row) => {
            const pl = run(Unit, (p) => { p.override[row[0]].active = true; p.override[row[0]].value = 111; }, 10, 5);
            expect(pl.sensors[row[0]], row[0] + ' is being forced').toBe(111);
            if (row[1]) {
                expect(pl[row[1]], row[0] + ': the plant kept its own truth')
                    .not.toBe(111);
            }
        });
    });

    test('the displayed entering-air sample and the return probe are one number', () => {
        // d.eatT and sensors['rat'] are two surfaces on ONE measurement
        // and must round identically every tick — the pre-step local
        // zoneT drifts inside a single step, enough to split the last
        // displayed digit at a rounding boundary (the FCU's own review
        // catch, 2026-07-27).
        const Unit = loadUnit();
        const pl = run(Unit, (p) => {
            p.actuators['fan-speed'] = 75;
            p.actuators.y1 = true;
            p.actuators.y2 = true;
        }, 20, 5);
        expect(pl.zoneT).not.toBe(76);                    // the zone genuinely moved
        expect(pl.derived.eatT).toBe(pl.sensors['rat']);  // one measurement, one number
    });

    test('every sensor point is written every tick', () => {
        // The publish step and the point list are two lists that have
        // to stay equal: a sensor the physics forgets to write would
        // hand its program a stale seed forever.
        const Unit = loadUnit();
        const pl = Unit.createPlant();
        setOa(pl, 42);
        Unit.update(pl, 1);
        Unit.points.filter((p) => p.dir === 'sensor').forEach((p) => {
            expect(pl.sensors[p.plantKey], p.id + ' was written').not.toBeUndefined();
        });
        expect(pl.sensors['oat'], 'the outdoor probe follows the knob').toBe(42);
    });
});

// ══════════════════════════════════════════════════════════════════════
// THE HARDWIRED LOW-LIMIT STAT — a device with no point.
//
// The machine carries a manual-reset low-limit stat across the coil
// face, landed in the fan starter circuit. It is PLANT: it opens the
// starter no matter what the fan-enable BO resolves to, on either
// program sheet, and it is deliberately absent from the roster because
// in the field that stat is very often not wired back to the controller
// at all. Everything below pins the BEHAVIOUR and the ABSENCE; the
// setting itself (LLS_STAT_TRIP) is a field number, so no row asserts
// 38 — every one of them discovers the boundary by driving the plant,
// exactly as the rest of this file discovers its clamp bands.
//
// The row that matters most is the last one: `derived` must NOT carry
// the latch. That bag is what the graphic reads and what the verdict
// ladder reads, and keeping the flag out of it is the structural half
// of the guarantee that the front end never names this trip.
// ══════════════════════════════════════════════════════════════════════

// Drive a plant until the stat trips, with the given actuator state held
// every tick. Capped, and the cap is a LOOP bound rather than an
// assertion about how fast the trip arrives.
function runToStatTrip(Unit, mutate) {
    const plant = Unit.createPlant();
    if (mutate) mutate(plant);
    const hold = JSON.parse(JSON.stringify(plant.actuators));
    for (let i = 0; i < 400 && !plant.lls.tripped; i++) {
        Object.keys(hold).forEach((k) => { plant.actuators[k] = hold[k]; });
        Unit.update(plant, 2);
    }
    return plant;
}

// A design-cold morning with the dampers wide open and the fan running —
// raw outdoor air straight across the coils, which is the freeze a real
// low-limit stat exists to catch.
function rawColdAir(p) {
    setOa(p, -20);
    p.actuators['oa-damper'] = 100;
    p.actuators['fan-speed'] = 100;
    p.actuators['fan-enable'] = true;
    p.actuators['hw-valve'] = 0;
    p.actuators.y1 = false;
    p.actuators.y2 = false;
}

// The same morning with a WIRE ACROSS THE STAT'S TERMINALS. Used by the
// defeat rows below, which all share one shape: drive the plant to a
// state, then assert what the jumper did and did not change. It is a
// separate helper rather than a flag on rawColdAir because every row
// that reads it has to be able to see the defeat in the setup.
function defeatedColdAir(p) {
    rawColdAir(p);
    p.lls.defeated = true;
}

test.describe('ddcw-ahu-unit: the hardwired low-limit stat', () => {

    test('it is NOT on the roster, and that absence is the whole feature', () => {
        // The trap this guards is a well-meaning "the graphic should say
        // why the unit stopped" edit, whose first move is a BI. The
        // roster row further up already pins the id set; this one says
        // out loud WHICH device may not join it, so a future reader hits
        // the reason and not just a count.
        const Unit = loadUnit();
        const ids = Unit.points.map((p) => p.id);
        const names = Unit.points.map((p) => p.name || '').join(' ').toLowerCase();
        // `stat` is deliberately NOT in this list: `fan-status` is a real
        // roster id and a substring ban would catch it. The name sweep
        // below carries the word-boundary form instead.
        ['lls', 'low-limit', 'lowlimit', 'freeze'].forEach((word) => {
            expect(ids.some((id) => id.includes(word)), 'roster id containing ' + word)
                .toBe(false);
        });
        expect(names).not.toMatch(/low limit|freeze|\bstats?\b/);
        // And the plant models it anyway — the element's latch and the
        // wiring around it, arriving made and un-jumpered.
        expect(Unit.createPlant().lls, 'the plant carries the device')
            .toEqual({ tripped: false, defeated: false });
    });

    test('a fresh plant arrives with the stat made', () => {
        const Unit = loadUnit();
        const plant = run(Unit, null, 20, 2);
        expect(plant.lls.tripped, 'the arrival day never trips it').toBe(false);
        expect(plant.derived.airflowOn).toBe(true);
    });

    test('it trips on cold discharge air and stops the fan the command is still asking for', () => {
        // The gap IS the fault: the BO resolves ON, and the motor is
        // stopped by a wire the controller cannot see.
        const Unit = loadUnit();
        const plant = runToStatTrip(Unit, rawColdAir);
        expect(plant.lls.tripped, 'the stat tripped inside the cap').toBe(true);
        Unit.update(plant, 2);                       // the tick after the latch
        expect(plant.derived.fanCmd, 'the command still stands').toBe(true);
        expect(plant.actuators['fan-enable'], 'the BO is still ON').toBe(true);
        expect(plant.derived.airflowOn, 'and no air is moving').toBe(false);
        expect(plant.sensors['fan-status'], 'proof drops with the airflow').toBe(false);
        expect(plant.anim.fanFrac, 'the drawn fan stands still').toBe(0);
    });

    test('the trip LATCHES — it stays down long after the cold air is gone', () => {
        const Unit = loadUnit();
        const plant = runToStatTrip(Unit, rawColdAir);
        expect(plant.lls.tripped).toBe(true);
        // Put the weather back and shut the damper: the set condition is
        // long gone, and a real manual-reset device does not care.
        setOa(plant, 80);
        for (let i = 0; i < 200; i++) {
            plant.actuators['oa-damper'] = 20;
            plant.actuators['fan-speed'] = 100;
            plant.actuators['fan-enable'] = true;
            Unit.update(plant, 2);
        }
        expect(plant.lls.tripped, 'still latched').toBe(true);
        expect(plant.derived.airflowOn, 'still stopped').toBe(false);
        expect(plant.derived.fanCmd, 'still commanded').toBe(true);
    });

    test('it acts on the TRUTH discharge, so a forced DAT sensor neither trips nor saves it', () => {
        // A capillary element is not a transmitter. This is the page's
        // "two different failure stories covering each other" beat, and
        // it is the one behaviour that separates this device from the
        // software low limit reading the same point.
        const Unit = loadUnit();

        // (a) a lie told to the controller does not reach the element
        const lied = run(Unit, (p) => {
            p.override['dat'].active = true;
            p.override['dat'].value = -40;
        }, 40, 2);
        expect(lied.sensors['dat'], 'the program is reading the lie').toBe(-40);
        expect(lied.lls.tripped, 'the element read the real air').toBe(false);

        // (b) and a comfortable lie does not stop it either
        const hidden = runToStatTrip(Unit, (p) => {
            rawColdAir(p);
            p.override['dat'].active = true;
            p.override['dat'].value = 72;
        });
        expect(hidden.sensors['dat'], 'the program sees a fine number').toBe(72);
        expect(hidden.lls.tripped, 'the element tripped anyway').toBe(true);
    });

    test('the reset needs the condition clear FIRST, then the button', () => {
        // Real order on a real board, and the model reproduces it: while
        // the element is still below its setting the button does
        // nothing. The window is narrow here and the narrowness is
        // honest — a stopped fan puts still air on the discharge, so
        // this plant's own DAT goes blind one tick later (the #225
        // story) and the condition clears itself. The latch is what
        // makes that safe, and it is why this row drives ticks rather
        // than wall time.
        const Unit = loadUnit();
        const plant = runToStatTrip(Unit, rawColdAir);
        expect(plant.lls.tripped).toBe(true);
        // Pushed on the same tick the element tripped, with the cold
        // number still published: refused. The probe is that the
        // discharge really is the cold air and not the room — the room
        // is 70-something and the raw outdoor air is far below it.
        expect(plant.derived.datT).toBeLessThan(plant.zoneT - 20);
        expect(Unit.resetLowLimit(plant)).toBe('still-cold');
        expect(plant.lls.tripped, 'a refused reset changes nothing').toBe(true);

        // One tick later the fan is stopped, the discharge probe reads
        // the room, and the button takes.
        Unit.update(plant, 2);
        expect(Unit.resetLowLimit(plant)).toBe('cleared');
        expect(plant.lls.tripped).toBe(false);

        // The machine restarts in order: air moves again on the next
        // tick, and the proof has to re-make from zero.
        expect(plant.proof.elapsed).toBe(0);
        Unit.update(plant, 2);
        expect(plant.derived.airflowOn, 'the starter circuit is closed again').toBe(true);
    });

    test('resetting a stat that never tripped is a no-op, and says so', () => {
        const Unit = loadUnit();
        const plant = run(Unit, null, 10, 2);
        expect(plant.lls.tripped).toBe(false);
        expect(Unit.resetLowLimit(plant)).toBe('not-tripped');
        expect(plant.lls.tripped).toBe(false);
        // And on a plant that has never been ticked at all — derived is
        // empty there, so the condition read must not throw.
        expect(Unit.resetLowLimit(Unit.createPlant())).toBe('not-tripped');
    });

    test('the latch is ABSENT from the derived bag — the graphic cannot read it', () => {
        // ⚠ THE POINT OF THIS ROW. `derived` is the only thing the unit
        // graphic and its verdict ladder read, so a flag that never
        // lands there cannot be turned into a helpful annunciation by
        // accident: doing that would take adding a field here AND a
        // branch there, which is two visible changes instead of one.
        // The controller has no point for this device; the front end
        // must therefore report the CONSEQUENCE (no air across a loaded
        // coil) and never the cause.
        const Unit = loadUnit();
        const plant = runToStatTrip(Unit, rawColdAir);
        Unit.update(plant, 2);
        expect(plant.lls.tripped).toBe(true);
        // ⚠ `defeat|jumper|bypass` is not padding. The jumper is a
        // SECOND fact about this device, and a ban that named only the
        // latch would leave a hole exactly the width of the new feature
        // — `d.jumpered` would sail through a sweep written in 2026-08.
        // A controller that cannot see the stat certainly cannot see a
        // wire somebody laid across its terminals.
        const leaked = Object.keys(plant.derived).filter(
            (k) => /lls|lowlimit|trip|freeze|defeat|jumper|bypass/i.test(k)
                || /^stat/i.test(k));
        expect(leaked, 'derived leaked the hardwired stat: ' + leaked.join(', '))
            .toEqual([]);
    });
});

// ══════════════════════════════════════════════════════════════════════
// THE JUMPER — a wire across the stat's terminals.
//
// The field's answer to a stat that keeps stopping a machine somebody
// needs running, and the model puts it where the wire actually is: in
// the STARTER CIRCUIT, not in the device. Every row below is a
// consequence of that one placement rather than of a rule written down
// somewhere, which is why they are worth pinning — the set line and the
// reset were both left untouched, and the behaviour has to fall out.
//
// Owner ruling 2026-08-09: the jumper SURVIVES everything (presets,
// program switches, resets), on the same reasoning as the latch and the
// priority arrays. Nothing in the plant clears it, so the rows here
// assert it by driving state that would plausibly have cleared it.
//
// Anti-vacuity, per the file's policy: no row asserts a defeat it set
// and never exercised. Each one drives the plant into the state that
// makes the flag observable — air moving that should not be, or air
// stopping that had been.
// ══════════════════════════════════════════════════════════════════════

test.describe('ddcw-ahu-unit: the jumper across the stat', () => {

    test('the latch still sets under a jumper — the element never knows', () => {
        // THE ROW THE MODEL EXISTS FOR. A jumper is in the wiring; the
        // capillary goes on doing exactly what it did. So the machine
        // keeps running through a freeze that has already latched the
        // device, which is the whole hazard.
        const Unit = loadUnit();
        const plant = runToStatTrip(Unit, defeatedColdAir);
        expect(plant.lls.tripped, 'the element latched anyway').toBe(true);
        Unit.update(plant, 2);                       // the tick after the latch
        expect(plant.derived.airflowOn, 'and the fan is still turning').toBe(true);
        expect(plant.derived.fanCmd).toBe(true);
        expect(plant.anim.fanFrac, 'the drawn fan is still turning')
            .toBeGreaterThan(0);
        // The probe that keeps this row from passing vacuously: the air
        // it is running on really is the freeze the stat tripped on.
        expect(plant.derived.datT).toBeLessThan(plant.zoneT - 20);
    });

    test('pulling the jumper drops the fan on a trip that was sitting there', () => {
        // The field signature: a unit that dies the second the wire
        // comes off was never fixed, it was silenced. Nothing about the
        // machine changes in this row except the wire.
        const Unit = loadUnit();
        const plant = runToStatTrip(Unit, defeatedColdAir);
        Unit.update(plant, 2);
        expect(plant.derived.airflowOn, 'running on the jumper').toBe(true);

        plant.lls.defeated = false;
        Unit.update(plant, 2);
        expect(plant.derived.airflowOn, 'the very next tick, no air').toBe(false);
        expect(plant.derived.fanCmd, 'and nobody withdrew the command').toBe(true);
        expect(plant.sensors['fan-status'], 'proof breaks at once').toBe(false);
        expect(plant.lls.tripped, 'the trip was there the whole time').toBe(true);
    });

    test('jumpering an already-tripped machine restarts it with nothing fixed', () => {
        // The other direction, and the one that gets used at 2am. The
        // fan comes back on the next tick and the element is still
        // latched — no reset, no cause cleared, nothing.
        const Unit = loadUnit();
        const plant = runToStatTrip(Unit, rawColdAir);
        Unit.update(plant, 2);
        expect(plant.derived.airflowOn, 'down on the hardwired stat').toBe(false);

        plant.lls.defeated = true;
        Unit.update(plant, 2);
        expect(plant.derived.airflowOn, 'air moving again').toBe(true);
        expect(plant.lls.tripped, 'and the stat is still tripped').toBe(true);
        // Proof re-makes from nothing, exactly as it does after a real
        // reset — the restart order is the same, the fix is not.
        expect(plant.proof.made, 'proof has to re-make from zero').toBe(false);
    });

    test('the jumper survives a fault, a weather swing and a reset — only the wire clears it', () => {
        // The owner's ruling, driven rather than asserted. This plant
        // gets everything an operator can throw at it from a screen; the
        // preset and program-switch halves live on the page spec, since
        // those are DOM surfaces.
        const Unit = loadUnit();
        const plant = runToStatTrip(Unit, defeatedColdAir);

        setOa(plant, 80);
        plant.conditions.fault = 'fan-belt';
        for (let i = 0; i < 50; i++) Unit.update(plant, 2);
        plant.conditions.fault = 'none';
        for (let i = 0; i < 50; i++) {
            plant.actuators['fan-enable'] = true;
            plant.actuators['fan-speed'] = 100;
            Unit.update(plant, 2);
        }
        expect(plant.lls.defeated, 'the wire is still on the terminals').toBe(true);

        // And the reset does not pull it either — the button is about
        // the element. Here the element IS clear (warm air, long since),
        // so the reset takes and the jumper is untouched by it.
        expect(Unit.resetLowLimit(plant)).toBe('cleared');
        expect(plant.lls.tripped, 'the latch cleared').toBe(false);
        expect(plant.lls.defeated, 'the jumper did not').toBe(true);
    });

    test('a jumper does not make a cold element resettable', () => {
        // The reset reads the ELEMENT, so the wiring is irrelevant to
        // it. Same refusal, same reason, jumper or no — and this is the
        // row that would redden if someone "helpfully" taught
        // resetLowLimit about the defeat flag.
        const Unit = loadUnit();
        const plant = runToStatTrip(Unit, defeatedColdAir);
        expect(plant.lls.tripped).toBe(true);
        // Still running, so the discharge is still the cold air itself —
        // no blind-DAT window to hide in, which makes this refusal a
        // stronger claim than the un-jumpered one.
        expect(plant.derived.airflowOn).toBe(true);
        expect(plant.derived.datT).toBeLessThan(plant.zoneT - 20);
        expect(Unit.resetLowLimit(plant), 'the element is still below its setting')
            .toBe('still-cold');
        expect(plant.lls.tripped).toBe(true);
        expect(plant.lls.defeated, 'and the refusal moved no wire').toBe(true);
    });

    test('an un-jumpered plant is bit-for-bit the machine that shipped before it', () => {
        // The regression guard for the gate edit. `defeated: false` must
        // change nothing about a normal trip — the fan still drops, the
        // latch still holds, the command still stands.
        const Unit = loadUnit();
        const plant = runToStatTrip(Unit, rawColdAir);
        expect(plant.lls.defeated).toBe(false);
        Unit.update(plant, 2);
        expect(plant.derived.airflowOn).toBe(false);
        expect(plant.derived.fanCmd).toBe(true);
    });
});

// ══════════════════════════════════════════════════════════════════════
// THE COLD-WEATHER VALVE HOLD — the physics half.
//
// The sheets hold the heating valve part open when proof is down and the
// outdoor air is cold (the program literals live on the page; the status
// line that reads the hold lives in the DOM half, which only the page
// spec reaches). What this file can pin is the two things the physics
// half owes the hold: the model does not change because of it, and the
// derived bag carries what the sequence was handed, so the status line
// can judge the hold by the same inputs the sheet acted on.
// ══════════════════════════════════════════════════════════════════════

test.describe('ddcw-ahu-unit: the cold-weather valve hold', () => {

    test('with no airflow, a part-open valve changes no published temperature', () => {
        // A hot-water coil only heats air that moves across it, so the
        // valve the sheets hold on a cold night with the fan off must
        // leave every temperature the plant publishes exactly where a
        // shut valve leaves it — on a trajectory, not just a snapshot.
        const Unit = loadUnit();
        const offCold = (pct) => (p) => {
            setOa(p, 20);
            p.actuators['fan-enable'] = false;
            p.actuators.y1 = false;
            p.actuators['hw-valve'] = pct;
        };
        const shut = run(Unit, offCold(0), 120, 5);
        const held = run(Unit, offCold(20), 120, 5);

        expect(held.derived.airflowOn, 'no air moves in either run').toBe(false);
        expect(shut.derived.airflowOn).toBe(false);
        expect(held.derived.hwValvePct, 'the two runs really differ at the valve').toBe(20);
        expect(shut.derived.hwValvePct).toBe(0);

        // Every published TEMPERATURE: the derived air-path keys (named
        // `…T`), every sensor point the roster converts as a temperature,
        // and the integrated zone. Derived from the bag and the roster
        // rather than listed, so a new temperature is covered the day it
        // lands.
        const dKeys = Object.keys(held.derived).filter((k) => /T$/.test(k));
        const sKeys = Unit.points
            .filter((pt) => pt.dir === 'sensor' && pt.conv === 'temp')
            .map((pt) => pt.plantKey);
        expect(dKeys.length, 'derived temperature keys found').toBeGreaterThan(0);
        expect(sKeys.length, 'temperature sensor points found').toBeGreaterThan(0);
        for (const k of dKeys) {
            expect(held.derived[k], 'derived.' + k).toBe(shut.derived[k]);
        }
        for (const k of sKeys) {
            expect(held.sensors[k], 'sensors.' + k).toBe(shut.sensors[k]);
        }
        expect(held.zoneT, 'the zone').toBe(shut.zoneT);
        expect(held.derived.qHeat, 'and the coil absorbed nothing').toBe(0);
    });

    test('the derived bag carries the outdoor air and proof the sequence was handed', () => {
        // The shell copies plant.sensors into the program BEFORE it calls
        // update, and update then republishes them. `oatSeq` / `proofSeq`
        // are the values from before that republish — what the sheet just
        // acted on — so a reader of `derived` can judge the hold by the
        // sheet's own inputs.
        const Unit = loadUnit();

        // Outdoor air: the handed value, not this tick's republish.
        const pl = Unit.createPlant();
        setOa(pl, 50);
        pl.sensors['oat'] = 30;                       // what the sheet was handed
        Unit.update(pl, 1);
        expect(pl.derived.oatSeq, 'the value the sheet acted on').toBe(30);
        expect(pl.sensors['oat'], 'the republished value').toBe(50);

        // A forced sensor is what the sheet reads, so it is what is handed.
        pl.override['oat'].active = true;
        pl.override['oat'].value = 25;
        Unit.update(pl, 1);                           // publishes the forced 25
        Unit.update(pl, 1);                           // …which the next tick was handed
        expect(pl.derived.oatSeq).toBe(25);
        expect(pl.derived.oaT, 'while the truth stays warm').toBe(50);

        // Proof: on the tick the switch makes, the sheet was still handed
        // NONE; the tick after, it is handed MADE.
        const pr = Unit.createPlant();
        let made = -1;
        for (let i = 0; i < 600 && made < 0; i++) {
            Unit.update(pr, 1);
            if (pr.sensors['fan-status'] === true) made = i;
        }
        expect(made, 'proof makes').toBeGreaterThan(0);
        expect(pr.derived.fanStatus, 'the switch made this tick').toBe(true);
        expect(pr.derived.proofSeq, 'but the sheet was handed NONE').toBe(false);
        Unit.update(pr, 1);
        expect(pr.derived.proofSeq, 'and MADE on the next').toBe(true);
    });
});
