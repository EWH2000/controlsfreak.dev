// ──────────────────────────────────────────────────────────────────────
// wiring-engine.js — circuit-validation core for the Controller Wiring
// Simulator (/simulators/controller-wiring.html).
//
// Loaded as a *classic* script (no type="module"): the page's logic lives
// in an IIFE-wrapped inline <script> whose bindings can't be reached from
// outside, so the engine exposes its API as a plain global. Same
// convention as /scripts/fbe-engine.js, /scripts/pid-engine.js, and
// /scripts/psychro-engine.js. A page that wants the engine adds
//
//     <script src="/scripts/wiring-engine.js"></script>
//
// before its own inline <script>. The 11ty build copies this through
// unchanged — nothing transpiles or bundles.
//
// PURE — no DOM. The page owns the canvas, the click-to-wire UI, the
// faceplate, and the fault/animation rendering; the engine owns only the
// terminal model, the device catalog, and the two circuit solvers behind
// evaluate().
//
// Unlike fbe-engine.js (a directional dataflow graph + per-tick
// evaluator), conductors here are *undirected*: a wire is a length of
// copper between two terminals, and evaluation is circuit-level —
// union-find the terminals into nets, classify nets as HOT / COM off the
// transformer, then walk each controller point to decide what it reads (or
// how it fails) from what is landed on it. 24 VAC is abstracted as a DC-style
// +24 / 0 reference so "short", "reversed", and "open common" fall out of
// simple net math; this is a teaching model, not SPICE. The controller also
// exposes a DC LOOP+ terminal (its own loop-power supply) that sources 2-wire
// 4-20 mA current loops — DC by nature, kept distinct from the AC hot leg.
//
// A power circuit is complete only across ONE transformer, its hot leg on one
// side and its common on the other: the controller's own supply, a 0-10 V
// transmitter's, an actuator's, and a relay's load. Two transformers whose
// commons are not tied complete nothing between them; tied commons are one
// net, so a tied pair passes. Both solvers below hold to this.
//
// TWO SOLVERS. A panel may be wired freely, or to a drawing (the host's jobs:
// cw-program-host.js). Wiring.evaluate() has a solver for each, and
// `state.drawing` picks: solveFreeBench() without it, solveJob() with it.
// They share the tables, isContact(), contactSets(), the union-find and the
// formatters, and nothing else.
//
// THE FREE BENCH reads signal returns more loosely than power: a sensor's or a
// contact's return and an actuator's signal common count as landed on ANY
// transformer's common. One sensor answers for an input, one actuator for an
// AO and one contactor for a BO. It names what is wrong with the supply, a dead
// short included, and with a device found on a point. Other controller
// terminals tied together by wire, and a lead on a terminal that does not take
// it, have no line of their own.
//
// A JOB is read more strictly, because the drawing says what belongs where:
//   - a thermistor's return and an actuator's signal common (its fault line
//     and `refOk` alike) must reach the controller's own common: another
//     transformer's counts only where the two are tied. Still read more
//     loosely: a contact's return on a binary input, and that input
//     wired to a common with no contact, count on ANY transformer's common
//     unless `state.ownCommon` is set; LOOP+ and an input with a loop on it
//     count as on COM, and LOOP+ and a transmitter's + as on 24 VAC, at any
//     transformer's leg; an input with a wrong lead on it reads pinned on any
//     transformer's hot leg; and a 0-10 V transmitter's reference is not
//     checked past its own supply;
//   - every actuator on an AO and every contactor on a BO is judged, and the
//     point shows the worst of them. No contactor is judged while the BO
//     terminal is on a transformer's hot leg and BO-C on its common;
//   - a binary input wired to COM with no contact reads CLOSED, and an empty
//     input set to mA reads 0.0 mA;
//   - a 4-20 mA loop is followed from end to end: landed backwards, around its
//     input, or ending on something that is not one; LOOP+ on COM, on 24 VAC or
//     straight on an input;
//   - three landing mistakes are named: controller terminals tied together by
//     wire (isTie() has the exceptions, and a wire across one set of contacts
//     joins nothing here), a lead on a terminal that does not take it, and two
//     devices on one input.
//
// API (window.Wiring):
//
//   Wiring.CONTROLLER          the DDC-8 terminal model { id, label, terminals[] }
//   Wiring.DEVICES             field-device catalog: type → definition
//   Wiring.createDevice(type, id)   fresh instance (copies default field value)
//   Wiring.contactSets(device)      each set of contacts on a device, as it
//                              stands: [{ a, b, label, closed }]. a and b are
//                              terminal ids, label is the two printed numbers
//                              ('1-2'). Empty for a device with no contacts.
//   Wiring.evaluate(panel, state) → { driven, power, points, faults, cues },
//                              and for a job also { contacts, sets, loopMa }
//
// Two of the devices are safeties (lowLimit, ductSmoke). Each has two sets of
// contacts, 1-2 and 3-4, both closed while it is normal and both open while
// field.alarm is true. The two sets are not joined to each other.
//
// A panel is { devices:[{type,id,field}], wires:[{a:[node,term], b:[node,term]}] }
// where `node` is 'ctlr' or a device id, and `term` is a terminal id on
// that node. `state` is the live controller faceplate state:
//   { uiMode:{ui1:'r'|'v'|'ma',…}, ao:{ao1:0..100,…}, bo:{bo1:bool,…},
//     drawing:bool, called:['bo1',…], ownCommon:bool, loadsOnBo:bool }
//   drawing    the panel is being wired to a drawing: solve it as a job.
// The other three are read on a job only:
//   called     the binary outputs a program switches. One of those tied by wire
//              to 24V~, COM or BO-C and to nothing else is not named as a tie.
//              A short there is left for the program's own call to show (the
//              fuse blows), and so is a feed (a fan runs with the output OFF).
//   ownCommon  a binary input's return counts only on the controller's own
//              common.
//   loadsOnBo  an output in `called` also takes a 24 VAC supply lead of an
//              actuator that has its Y lead wired to an AO.
//
// evaluate() returns:
//   driven { <deviceId>: … }   what each load gets, off the same nets as the points
//            a contactor   { energized }
//            an actuator   { powered, ao:'ao1'|'ao2'|null, refOk }
//   power  { powered, reversed, shorted, openCommon, overload, vaUsed, vaBudget, hasXfmr }
//   points { <termId>: { state, display, led } }   one per UI/BI/AO/BO
//   faults [ { id, term, severity:'short'|'fault'|'warn', text } ]
//            The ids, where <ui> is ui1..ui4, <bi> bi1 or bi2, <ao> ao1 or ao2
//            and <bo> bo1 or bo2:
//              supply    short-xfmr, xfmr-fight, overload, reversed,
//                        open-common, no-hot, no-power
//              inputs    ui-short-<ui>, ui-open-<ui>, ui-unpwr-<ui>,
//                        ui-loop-<ui>, ui-mode-<ui>, bi-open-<bi>
//              outputs   ao-unpwr-<ao>, ao-scom-<ao>, bo-noret-<bo>,
//                        bo-unpwr-<bo>
//   cues   { blownFuse, spark:[term…], dead:[term…] }   for a page to show.
//            No rule puts a terminal in spark.
// For a job it also returns these, and `cues` has no spark:
//   points   crossed is true on a point that is in a tie the solver names, that
//            has a lead on it that does not belong there, or that has two
//            devices on it. A crossed AO drives nothing: an actuator on it
//            has ao null. With the fuse blown no point is crossed, and `ao`
//            is not null for that reason.
//   faults   want, on a wrong-type fault: 'r' | 'v' | 'ma', the type the device
//            needs. And more ids:
//              the loop  loop-short, loop-ac, ui-looprev-<ui>,
//                        ui-loopshort-<ui>, ui-loopdirect-<ui>, and by device
//                        loop-open-<id>, loop-bypass-<id>, loop-wrongterm-<id>
//              outputs   bo-nohot-<bo>
//              landing   cross-<term>-<term>…, every terminal in the tie;
//                        land-<term>; ui-two-<ui>
//   loopMa { <termId>: mA }    the current in each loop that is landed right on
//            an input of its type, not rounded as the point's display is. Good
//            only where the point reads ok: a tie or a blown fuse takes the
//            reading away and leaves this.
//   contacts { <biTerm>: [{ device, type }] }   the contact devices with a lead
//            on that input by the wires alone
//   sets   { <deviceId>: [{ label, closed, wired, jumped }] }   each set of
//            contacts, in contactSets() order. wired: a lead is on it. jumped:
//            null, or how the wires join its two terminals (howJumped()).
//            Both are empty with no transformer on the panel.
// ──────────────────────────────────────────────────────────────────────

'use strict';

const Wiring = (function () {
    'use strict';

    // ── controller terminal model (GENERIC DDC-8) ───────────────────
    // group: power | pwrdc | ui | bi | ao | bo | boc | com | net
    // All com* terminals (and 24com) are one internal node — a DDC's
    // signal reference is its power common. The LOOP+ terminal (group
    // 'pwrdc') is the controller's internal DC loop-power supply, referenced
    // to that common; it sources 2-wire 4-20 mA loops (DC), never the AC hot
    // leg. NET terminals are greyed 'future' (the bus simulator owns
    // networking) and never wire.
    const CONTROLLER = {
        id: 'ctlr',
        label: 'GENERIC DDC-8',
        terminals: [
            { id: '24v',   label: '24V~',  group: 'power' },
            { id: '24com', label: '24COM', group: 'power' },
            { id: 'loop',  label: 'LOOP+', group: 'pwrdc' },
            { id: 'com-a', label: 'COM',   group: 'com' },
            { id: 'com-b', label: 'COM',   group: 'com' },
            { id: 'ui1',   label: 'UI1',   group: 'ui' },
            { id: 'ui2',   label: 'UI2',   group: 'ui' },
            { id: 'ui3',   label: 'UI3',   group: 'ui' },
            { id: 'ui4',   label: 'UI4',   group: 'ui' },
            { id: 'bi1',   label: 'BI1',   group: 'bi' },
            { id: 'bi2',   label: 'BI2',   group: 'bi' },
            { id: 'ao1',   label: 'AO1',   group: 'ao' },
            { id: 'ao2',   label: 'AO2',   group: 'ao' },
            { id: 'boc',   label: 'BO-C',  group: 'boc' },
            { id: 'bo1',   label: 'BO1',   group: 'bo' },
            { id: 'bo2',   label: 'BO2',   group: 'bo' },
            { id: 'net+',  label: 'NET+',  group: 'net', disabled: true },
            { id: 'net-',  label: 'NET−', group: 'net', disabled: true },
            { id: 'ref',   label: 'REF',   group: 'net', disabled: true },
        ],
    };

    // The com node members — pre-bonded into one net every evaluation.
    const COM_TERMS = ['24com', 'com-a', 'com-b'];
    const UI_TERMS = ['ui1', 'ui2', 'ui3', 'ui4'];
    const BI_TERMS = ['bi1', 'bi2'];
    const AO_TERMS = ['ao1', 'ao2'];
    const BO_TERMS = ['bo1', 'bo2'];

    // ── field-device catalog ────────────────────────────────────────
    // Each device declares its terminals and a small physical model.
    // `va` is the VA it pulls from the transformer *when energized*.
    // `field` is the default sensed/true value the page can override.
    // `sets` marks a contact device: the terminal pair of each set of
    // contacts. `safety` marks one whose sets follow field.alarm.
    const DEVICES = {
        xfmr: {
            label: '24 VAC XFMR',
            blurb: 'Control transformer',
            va: 0,                       // the *source*, not a load
            vaBudget: 40,                // VA it can supply
            terminals: [
                { id: 'hot', label: '24V~', kind: 'hot' },
                { id: 'com', label: 'COM',  kind: 'xcom' },
            ],
        },
        therm10k: {
            label: '10K THERMISTOR',
            blurb: 'Temp sensor (resistance)',
            sensor: 'r',                 // controller UI must be in 'r' mode
            va: 0,
            field: { tempF: 72.4 },
            terminals: [
                { id: 'l1', label: 'S', kind: 'sig' },
                { id: 'l2', label: 'C', kind: 'ret' },
            ],
        },
        xmtr010: {
            label: '0-10V XMTR',
            blurb: 'Pressure transmitter (3-wire)',
            sensor: 'v',                 // controller UI must be in 'v' mode
            va: 1.5,                     // self-powered, light draw
            field: { pct: 46 },          // % of range → volts
            terminals: [
                { id: 'pwr', label: '+24', kind: 'pwr' },
                { id: 'sig', label: 'OUT', kind: 'sig' },
                { id: 'com', label: 'COM', kind: 'ret' },
            ],
        },
        xmtr420: {
            label: '4-20mA XMTR',
            blurb: 'Pressure transmitter (2-wire loop)',
            sensor: 'ma',                // controller UI must be in 'ma' mode
            va: 0,                       // loop-powered, trivial
            field: { pct: 62 },          // % of range → mA
            terminals: [
                { id: 'plus',  label: '+', kind: 'loop+' },
                { id: 'minus', label: '−', kind: 'loop-' },
            ],
        },
        dryContact: {
            label: 'DRY CONTACT',
            blurb: 'Status / proof (BI)',
            va: 0,
            field: { closed: true },
            sets: [['a', 'b']],
            terminals: [
                { id: 'a', label: '1', kind: 'dc' },
                { id: 'b', label: '2', kind: 'dc' },
            ],
        },
        lowLimit: {
            label: 'LOW LIMIT STAT',
            blurb: 'Safety, two sets of contacts',
            va: 0,
            safety: true,
            field: { alarm: false },
            sets: [['a', 'b'], ['c', 'd']],
            terminals: [
                { id: 'a', label: '1', kind: 'dc' },
                { id: 'b', label: '2', kind: 'dc' },
                { id: 'c', label: '3', kind: 'dc' },
                { id: 'd', label: '4', kind: 'dc' },
            ],
        },
        ductSmoke: {
            label: 'DUCT SMOKE DET',
            blurb: 'Safety, two sets of contacts',
            va: 0,
            safety: true,
            field: { alarm: false },
            sets: [['a', 'b'], ['c', 'd']],
            terminals: [
                { id: 'a', label: '1', kind: 'dc' },
                { id: 'b', label: '2', kind: 'dc' },
                { id: 'c', label: '3', kind: 'dc' },
                { id: 'd', label: '4', kind: 'dc' },
            ],
        },
        act010: {
            label: '0-10V ACTUATOR',
            blurb: 'Damper / valve (modulating)',
            va: 4,
            terminals: [
                { id: 'pwr', label: '24V~', kind: 'pwr' },
                { id: 'com', label: '24COM', kind: 'pcom' },
                { id: 'sig', label: 'Y',  kind: 'ain' },
                { id: 'scom', label: 'COM', kind: 'ret' },
            ],
        },
        relayFan: {
            label: 'FAN CONTACTOR',
            blurb: '24 VAC load (switched by BO)',
            va: 10,
            terminals: [
                { id: 'l1', label: 'A', kind: 'load' },
                { id: 'l2', label: 'B', kind: 'load' },
            ],
        },
    };

    const CATALOG_ORDER = ['xfmr', 'therm10k', 'xmtr010', 'xmtr420', 'dryContact', 'act010', 'relayFan',
        'lowLimit', 'ductSmoke'];

    // A contact device is one whose catalog entry has `sets`.
    const isContact = (d) => !!(DEVICES[d.type] && DEVICES[d.type].sets);
    // Every set of contacts on one device, as it stands:
    // [{ a, b, label, closed }]. A safety's sets follow its alarm (closed
    // while normal, open in alarm, both sets together); the dry contact's
    // one set follows field.closed.
    function contactSets(d) {
        const def = DEVICES[d.type];
        if (!def || !def.sets) return [];
        const closed = def.safety ? !(d.field && d.field.alarm) : !!(d.field && d.field.closed);
        const printed = (id) => def.terminals.find((t) => t.id === id).label;
        return def.sets.map((x) => ({ a: x[0], b: x[1], label: printed(x[0]) + '-' + printed(x[1]), closed: closed }));
    }

    function createDevice(type, id) {
        const def = DEVICES[type];
        if (!def) return null;
        const inst = { type: type, id: id };
        if (def.field) inst.field = JSON.parse(JSON.stringify(def.field));
        return inst;
    }

    // ── union-find over terminal keys ───────────────────────────────
    // A terminal key is `${nodeId}|${termId}`.
    function key(node, term) { return node + '|' + term; }

    function makeUF() {
        const parent = Object.create(null);
        function find(x) {
            if (parent[x] === undefined) parent[x] = x;
            while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; }
            return x;
        }
        function union(a, b) { parent[find(a)] = find(b); }
        return { find: find, union: union };
    }

    // ── the free-bench solver ───────────────────────────────────────
    function solveFreeBench(panel, state) {
        panel = panel || { devices: [], wires: [] };
        state = state || {};
        // Drop any device whose type isn't in the catalog before the
        // passes run — deviceOn() dereferences DEVICES[d.type].terminals
        // with no guard, so an unknown type (a corrupted persisted panel
        // or a future API consumer) would otherwise crash the whole public
        // evaluate(). createDevice() already returns null for unknown
        // types; this gives evaluate() the same graceful-skip contract.
        // (codebase-issues #99)
        const devices = (panel.devices || []).filter((d) => DEVICES[d.type]);
        const wires = panel.wires || [];
        const uiMode = state.uiMode || {};
        const ao = state.ao || {};
        const bo = state.bo || {};

        // ── nets ────────────────────────────────────────────────────
        // A net is what the user's wires join, plus whichever bonds are
        // asked for. Each call returns a root(node, term) lookup of its own.
        const contactClosed = (d, set) => set.closed;
        function buildNets(bonds) {
            const uf = makeUF();
            // 1. user wires
            wires.forEach((w) => uf.union(key(w.a[0], w.a[1]), key(w.b[0], w.b[1])));
            // 2. controller internal bonds: all coms are one net.
            if (bonds.coms) COM_TERMS.forEach((t) => uf.union(key('ctlr', '24com'), key('ctlr', t)));
            // 3. BO relays: a commanded-ON relay bonds BO-C to its BOn.
            if (bonds.relays) BO_TERMS.forEach((t) => { if (bo[t]) uf.union(key('ctlr', 'boc'), key('ctlr', t)); });
            // 4. each set of contacts that `bonds.contact` counts as made
            //    bonds its own two leads.
            if (bonds.contact) {
                devices.forEach((d) => {
                    contactSets(d).forEach((set) => {
                        if (bonds.contact(d, set)) uf.union(key(d.id, set.a), key(d.id, set.b));
                    });
                });
            }
            return (node, term) => uf.find(key(node, term));
        }

        // The panel as it stands: every bond that is made right now. The
        // passes below use this one unless they name another.
        const root = buildNets({ coms: true, relays: true, contact: contactClosed });
        // A bond puts two points on one net: two closed contacts share COM,
        // two relays that are ON share BO-C. So "which device is this
        // point's?" can't always be asked of `root`. The BI and BO passes
        // ask it of a net that leaves the shared bond out:
        //   copperRoot   wires alone: is a contact landed on this input, is a
        //                load landed on this output?
        //   loadRoot     every bond but the relays: asked only when no load is
        //                wired straight to the output, to find one behind a
        //                closed contact in series with it. A relay fed at
        //                its own terminal, with BO-C not fed, passes power out
        //                of BO-C, so a load on BO-C in this net is its output's.
        const copperRoot = buildNets({});
        const loadRoot = buildNets({ coms: true, contact: contactClosed });
        // Every contact closed at once, relays as commanded: could contacts
        // join this input to COM?
        const madeRoot = buildNets({ coms: true, relays: true, contact: () => true });
        const same = (n1, t1, n2, t2) => root(n1, t1) === root(n2, t2);

        // ── classify nets as HOT / COM off the transformer(s) ───────
        const xfmrs = devices.filter((d) => d.type === 'xfmr');
        const hasXfmr = xfmrs.length > 0;
        const hotRoots = new Set();
        const comRoots = new Set();
        xfmrs.forEach((x) => {
            hotRoots.add(root(x.id, 'hot'));
            comRoots.add(root(x.id, 'com'));
        });
        const isHot = (node, term) => hotRoots.has(root(node, term));
        const isCom = (node, term) => comRoots.has(root(node, term));
        // Is one and the same transformer across these two terminals, its hot
        // leg on the first and its common on the second?
        const isAcross = (rootOf, node, hotTerm, comTerm) => xfmrs.some((x) =>
            rootOf(x.id, 'hot') === rootOf(node, hotTerm) && rootOf(x.id, 'com') === rootOf(node, comTerm));

        const faults = [];
        const cues = { blownFuse: false, spark: [], dead: [] };
        const addFault = (id, term, severity, text) => faults.push({ id: id, term: term, severity: severity, text: text });

        // ── POWER PASS ──────────────────────────────────────────────
        // Dead short: any transformer whose hot and com land in one net.
        let shorted = false;
        xfmrs.forEach((x) => {
            if (root(x.id, 'hot') === root(x.id, 'com')) {
                shorted = true;
                addFault('short-xfmr', '24v', 'short',
                    'Dead short across the transformer — 24V~ tied straight to COM. The fuse blows.');
            }
        });
        // Two transformers paralleled onto one net (phasing fight).
        if (xfmrs.length > 1 && (hotRoots.size < xfmrs.length || comRoots.size < xfmrs.length)) {
            // Some hot or com legs share a net across different transformers.
            const crossed = xfmrs.some((x) =>
                xfmrs.some((y) => x !== y && (root(x.id, 'hot') === root(y.id, 'hot') ||
                                              root(x.id, 'hot') === root(y.id, 'com'))));
            if (crossed) {
                shorted = true;
                addFault('xfmr-fight', '24v', 'short',
                    'Two transformers tied together — mismatched phase fights across the trunk. The fuse blows.');
            }
        }

        const ctlrHotOn24v = isHot('ctlr', '24v');
        const ctlrFed = isAcross(root, 'ctlr', '24v', '24com');
        // A short ties hot+com into one net, which would also read as
        // "reversed"; let the short own that case.
        const reversed = !shorted && isAcross(root, 'ctlr', '24com', '24v');
        let openCommon = false;
        let powered = false;

        if (reversed) {
            // A lone reversed controller on its own transformer still powers up:
            // 24 VAC has no fixed polarity, so swapping 24V~/24COM crosses the
            // panel *convention*, not the controller's own supply. Its points are
            // another matter: HOT and COM follow the transformer's legs, so the
            // controller's COM terminals are now on the HOT net, and a thermistor
            // or dry-contact return landed on one is not on COM: that point reads
            // OPEN. The real hazard is sharing — a common tied back to a
            // correctly-phased device bridges the two secondary legs — and THAT is
            // already caught as a dead short (short-xfmr) by the power pass above.
            // So: powered, a warn advisory, and no spark on the isolated case.
            powered = true;
            addFault('reversed', '24v', 'warn',
                'Power leads reversed — 24V~ and 24COM are swapped. On its own transformer it still ' +
                'runs (24 VAC has no fixed polarity), but it breaks the R/C convention every other tech ' +
                'expects, and the moment 24COM is shared with a correctly-phased device it dead-shorts ' +
                'the secondary. Swap the leads: 24V~ on the hot leg, 24COM on common.');
        } else if (ctlrFed && !shorted) {
            powered = true;
        } else if (ctlrHotOn24v && !ctlrFed) {
            openCommon = true;
            addFault('open-common', '24com', 'fault',
                '24COM is not landed back to the transformer — the controller has no common reference. Nothing reads.');
        } else if (!hasXfmr) {
            addFault('no-power', '24v', 'warn',
                'No transformer wired — land 24V~ and 24COM from a control transformer to power the controller.');
        } else if (!ctlrHotOn24v) {
            addFault('no-hot', '24v', 'warn',
                '24V~ is not landed from the transformer hot leg — the controller is unpowered.');
        }

        // ── VA budget ───────────────────────────────────────────────
        const vaBudget = xfmrs.reduce((s, x) => s + DEVICES.xfmr.vaBudget, 0);
        let vaUsed = powered ? 8 : 0;            // controller's own draw
        // (loads tallied during the point pass below, then checked.)

        // ── helpers for point readings ──────────────────────────────
        const live = powered && !shorted;
        // DC LOOP+ sources the 4-20 mA loop only when the controller is
        // powered (it's the controller's internal DC supply, referenced to
        // COM) — never the AC hot leg.
        const isLoopPower = (node, term) => live && root(node, term) === root('ctlr', 'loop');
        // A point is "dead" when the controller has no power to read/drive it.
        function deadPoint(term) {
            cues.dead.push(term);
            return { state: 'dead', display: '———', led: 'off' };
        }

        const points = {};

        // Find the device terminals that share a net with a controller
        // terminal, in the nets `rootOf` looks up.
        function deviceOn(ctlrTerm, rootOf) {
            // returns array of {device, term} whose net == ctlrTerm's net
            const r = rootOf('ctlr', ctlrTerm);
            const hits = [];
            devices.forEach((d) => {
                const def = DEVICES[d.type];
                def.terminals.forEach((t) => {
                    if (rootOf(d.id, t.id) === r) hits.push({ device: d, term: t.id });
                });
            });
            return hits;
        }

        // ── INPUT PASS: UI ──────────────────────────────────────────
        // A sensor is "home" on the UI its SIGNAL lead lands on (not its
        // return) — so a return miswired to another input doesn't make a
        // phantom second sensor. A thermistor is a resistor and has no
        // polarity: with its S lead on no input it is home on the input
        // its C lead is on, and S is then its return.
        const SIG_TERM = { therm10k: 'l1', xmtr010: 'sig', xmtr420: 'minus' };
        // A lead counts as on an input only where that input's net is not COM
        // too (an input jumpered or switched to COM is a common, not a signal).
        const onUi = (d, t) => !isCom(d.id, t) && UI_TERMS.some((u) => root(d.id, t) === root('ctlr', u));
        const byC = (d) => d.type === 'therm10k' && !onUi(d, 'l1') && onUi(d, 'l2');
        const homeTerm = (d) => (byC(d) ? 'l2' : SIG_TERM[d.type]);
        // One loose lead: home by its C lead with its S lead not on COM. It
        // answers for an input only where no other sensor is home there, so
        // it cannot turn another sensor's reading into OPEN.
        const loose = (d) => byC(d) && !isCom(d.id, 'l1');
        UI_TERMS.forEach((ui) => {
            const mode = uiMode[ui] || 'r';
            if (!live) { points[ui] = deadPoint(ui); return; }
            const home = devices.filter((d) =>
                SIG_TERM[d.type] && root(d.id, homeTerm(d)) === root('ctlr', ui));
            const dev = home.find((d) => !loose(d)) || home[0];
            if (!dev) { points[ui] = { state: 'idle', display: 'no sensor', led: 'off' }; return; }
            const ddef = DEVICES[dev.type];

            // short: both thermistor leads share this UI net
            const bothLeads = dev.type === 'therm10k' &&
                root(dev.id, 'l1') === root('ctlr', ui) && root(dev.id, 'l2') === root('ctlr', ui);
            if (bothLeads) {
                addFault('ui-short-' + ui, ui, 'fault',
                    ui.toUpperCase() + ': both thermistor leads on the same point — shorted, reads full-scale hot.');
                points[ui] = { state: 'fault', display: 'SHORT', led: 'alarm' };
                return;
            }

            if (dev.type === 'therm10k') {
                const retOk = isCom(dev.id, homeTerm(dev) === 'l1' ? 'l2' : 'l1');
                if (!retOk) {
                    addFault('ui-open-' + ui, ui, 'fault',
                        ui.toUpperCase() + ': thermistor return not landed on COM — open circuit, reads full-scale cold.');
                    points[ui] = { state: 'open', display: 'OPEN', led: 'alarm' };
                    return;
                }
                if (mode !== 'r') {
                    addFault('ui-mode-' + ui, ui, 'fault',
                        ui.toUpperCase() + ' is set to ' + modeName(mode) + ' but a 10K thermistor is a resistance sensor — set the input to Resistance.');
                    points[ui] = { state: 'fault', display: badRead(mode), led: 'warn' };
                    return;
                }
                points[ui] = { state: 'ok', display: fmtTemp(dev.field.tempF), led: 'run' };
                return;
            }

            if (dev.type === 'xmtr010') {
                if (!isAcross(root, dev.id, 'pwr', 'com')) {
                    addFault('ui-unpwr-' + ui, ui, 'fault',
                        ui.toUpperCase() + ': 0-10V transmitter has no power — land +24 to the hot leg and COM to the common. Reads 0.');
                    points[ui] = { state: 'fault', display: '0.0 V', led: 'alarm' };
                    return;
                }
                if (mode !== 'v') {
                    addFault('ui-mode-' + ui, ui, 'fault',
                        ui.toUpperCase() + ' is set to ' + modeName(mode) + ' but the transmitter is a 0-10V signal — set the input to Voltage.');
                    points[ui] = { state: 'fault', display: badRead(mode), led: 'warn' };
                    return;
                }
                vaUsed += ddef.va;
                points[ui] = { state: 'ok', display: fmtVolt(dev.field.pct), led: 'run' };
                return;
            }

            if (dev.type === 'xmtr420') {
                // 2-wire loop: + must come from the DC LOOP+ terminal, - must
                // reach this UI (current mode). A real loop is DC loop-powered;
                // landing + on the AC 24V~ hot leg is the classic mistake.
                const loopPowered = isLoopPower(dev.id, 'plus');
                const onAcHot = isHot(dev.id, 'plus');
                const minusOnUi = root(dev.id, 'minus') === root('ctlr', ui);
                if (!minusOnUi) {
                    points[ui] = { state: 'idle', display: 'no sensor', led: 'off' };
                    return;
                }
                if (!loopPowered) {
                    addFault('ui-loop-' + ui, ui, 'fault', onAcHot
                        ? ui.toUpperCase() + ': a 4-20mA loop needs DC loop power — land + on LOOP+, not the 24 VAC hot leg. Reads 0 mA.'
                        : ui.toUpperCase() + ': 4-20mA loop has no power — the + leg must come from the LOOP+ (DC loop-power) terminal. Reads 0 mA.');
                    points[ui] = { state: 'fault', display: '0.0 mA', led: 'alarm' };
                    return;
                }
                if (mode !== 'ma') {
                    addFault('ui-mode-' + ui, ui, 'fault',
                        ui.toUpperCase() + ' is set to ' + modeName(mode) + ' but this is a 4-20mA loop — set the input to Current.');
                    points[ui] = { state: 'fault', display: badRead(mode), led: 'warn' };
                    return;
                }
                points[ui] = { state: 'ok', display: fmtMa(dev.field.pct), led: 'run' };
                return;
            }

            points[ui] = { state: 'idle', display: 'no sensor', led: 'off' };
        });

        // ── INPUT PASS: BI ──────────────────────────────────────────
        // An input reads the path from its own terminal to COM, not the state
        // of a device: contacts in series, in parallel, or on the other input
        // each count for exactly what they join.
        BI_TERMS.forEach((bi) => {
            if (!live) { points[bi] = deadPoint(bi); return; }
            const landed = deviceOn(bi, copperRoot).some((h) => isContact(h.device));
            if (!landed) { points[bi] = { state: 'idle', display: 'no input', led: 'off' }; return; }
            const canMake = xfmrs.some((x) => madeRoot(x.id, 'com') === madeRoot('ctlr', bi));
            if (!canMake) {
                addFault('bi-open-' + bi, bi, 'fault',
                    bi.toUpperCase() + ': contact return not landed on COM — the input can never make. Stuck OPEN.');
                points[bi] = { state: 'open', display: 'OPEN', led: 'warn' };
                return;
            }
            const closed = isCom('ctlr', bi);
            points[bi] = { state: 'ok', display: closed ? 'CLOSED' : 'OPEN', led: closed ? 'run' : 'off' };
        });

        // ── OUTPUT PASS: AO ─────────────────────────────────────────
        AO_TERMS.forEach((aoT) => {
            const cmd = clampPct(ao[aoT]);
            // The actuator whose SIGNAL lead is on this output, as in the UI
            // pass: another actuator's lead landed here by mistake isn't it.
            const hits = deviceOn(aoT, root).filter((h) => h.device.type === 'act010' && h.term === 'sig');
            if (!live) { points[aoT] = deadPoint(aoT); return; }
            if (hits.length === 0) { points[aoT] = { state: 'idle', display: cmd + '%', led: 'off' }; return; }
            const dev = hits[0].device;
            const pwrOk = isAcross(root, dev.id, 'pwr', 'com');
            const scomOk = isCom(dev.id, 'scom');
            if (!pwrOk) {
                addFault('ao-unpwr-' + aoT, aoT, 'fault',
                    aoT.toUpperCase() + ': actuator has no 24 VAC power — it sees the signal but can\'t drive.');
                points[aoT] = { state: 'fault', display: 'DEAD', led: 'alarm' };
                return;
            }
            if (!scomOk) {
                addFault('ao-scom-' + aoT, aoT, 'fault',
                    aoT.toUpperCase() + ': actuator signal common not landed on COM — no shared reference, the command floats.');
                points[aoT] = { state: 'fault', display: '~~~', led: 'warn' };
                return;
            }
            vaUsed += DEVICES.act010.va;
            points[aoT] = { state: 'ok', display: cmd + '%', led: cmd > 0 ? 'run' : 'off', drive: cmd };
        });

        // A coil has no polarity: it is across a transformer either way round.
        const wiredAcross = (rootOf, d) => isAcross(rootOf, d.id, 'l1', 'l2') || isAcross(rootOf, d.id, 'l2', 'l1');

        // ── OUTPUT PASS: BO ─────────────────────────────────────────
        // A relay is a dry contact between BO-C and its BO terminal. Whichever
        // side is fed, and from whichever leg, the load on the other side is
        // this output's, and it runs when its far lead is on the opposite leg of
        // the same transformer. Fed hot, with its far lead on the common of a
        // transformer that does not feed it, it has no return.
        BO_TERMS.forEach((boT) => {
            const on = !!bo[boT];
            const loadsIn = (rootOf) => deviceOn(boT, rootOf).filter((h) => h.device.type === 'relayFan');
            const wired = loadsIn(copperRoot);
            let hits = wired.length ? wired : loadsIn(loadRoot);
            // A relay fed at its own terminal, with BO-C not fed, passes power
            // out of BO-C: a load on BO-C is then this output's, ON or OFF, and
            // the terminal is the fed side.
            const fedHot = (term) => xfmrs.some((x) => loadRoot(x.id, 'hot') === loadRoot('ctlr', term));
            const fedCom = (term) => xfmrs.some((x) => loadRoot(x.id, 'com') === loadRoot('ctlr', term));
            const fed = (term) => fedHot(term) || fedCom(term);
            let src = 'boc';        // the side of the relay that is fed
            if (!hits.length && fed(boT) && !fed('boc')) {
                src = boT;
                hits = deviceOn('boc', loadRoot).filter((h) => h.device.type === 'relayFan');
            }
            if (!live) { points[boT] = deadPoint(boT); return; }
            if (hits.length === 0) { points[boT] = { state: 'idle', display: on ? 'ON' : 'OFF', led: on ? 'run' : 'off' }; return; }
            const hit = hits[0];
            const dev = hit.device;
            const far = hit.term === 'l1' ? 'l2' : 'l1';
            // the fed side must be on a hot leg for the relay to pass power
            const srcHot = isHot('ctlr', src);
            // ... or the relay switches the load's common side: the fed side on
            // one transformer's common, the load's far lead on that same
            // transformer's hot leg (a net of its own).
            const loSide = root(dev.id, 'l1') !== root(dev.id, 'l2') && xfmrs.some((x) =>
                root(x.id, 'com') === root('ctlr', src) && root(x.id, 'hot') === root(dev.id, far));
            // The load's other leg must return to COM: fed hot, to the common
            // of a transformer that feeds it.
            const returns = (term) => (srcHot
                ? xfmrs.some((x) => root(x.id, 'hot') === root('ctlr', src) && root(x.id, 'com') === root(dev.id, term))
                : isCom(dev.id, term));
            const otherCom = returns('l1') || returns('l2');
            // Fed hot from one transformer, its far lead on another's common.
            const split = srcHot && isCom(dev.id, far) && !returns(far);
            // A coil that is across one transformer as the panel stands has
            // power, whatever this relay does: no fault says it has none. The
            // point reads its command, and `driven` says the coil is energized.
            const hasPower = wiredAcross(root, dev);
            if (!loSide && !hasPower && (split || !otherCom)) {
                addFault('bo-noret-' + boT, boT, 'fault', boT.toUpperCase() + (split
                    ? ': the load is fed from one transformer and returns to another — their commons are not tied, so the circuit never completes.'
                    : ': the load has no return to COM — the circuit never completes.'));
                points[boT] = { state: 'fault', display: 'DEAD', led: 'warn' };
                return;
            }
            if (!loSide && !srcHot && !hasPower) {
                addFault('bo-unpwr-' + boT, boT, 'fault',
                    boT.toUpperCase() + ': BO-C is not fed from 24V~ — the relay clicks but no power reaches the load. Commands but stays dead.');
                points[boT] = { state: 'fault', display: on ? 'NO PWR' : 'OFF', led: 'alarm' };
                return;
            }
            const running = on;
            if (running) vaUsed += DEVICES.relayFan.va;
            points[boT] = { state: 'ok', display: running ? 'ON' : 'OFF', led: running ? 'run' : 'off' };
        });

        // ── VA overload ─────────────────────────────────────────────
        const overload = powered && hasXfmr && vaUsed > vaBudget;
        if (overload) {
            cues.blownFuse = true;
            addFault('overload', '24v', 'short',
                'Transformer overloaded — ' + Math.round(vaUsed) + ' VA on a ' + vaBudget + ' VA transformer. The fuse blows.');
        }
        if (shorted) cues.blownFuse = true;

        // When the fuse blows, every point is listed in cues.dead, and every
        // point that is not idle has its reading replaced with the dead one.
        // On a short the passes above have already made every point dead; on
        // an overload an idle point (no device found on it) keeps its text.
        if (cues.blownFuse) {
            Object.keys(points).forEach((p) => {
                if (points[p].state !== 'idle') { points[p] = { state: 'dead', display: '———', led: 'off' }; }
            });
            cues.dead = Object.keys(points);
        }

        // ── what each load is really driven by ──────────────────────
        // Read off the same nets as the points. A contactor: { energized },
        // true when its coil is across one transformer as the panel stands.
        // An actuator: { powered (one transformer is across its supply
        // leads), ao (the AO its Y lead is on, or null), refOk (its signal
        // common is on COM) }. A dead controller's relays are open, so its
        // loads are read on the nets without the relays.
        const netOf = live ? root : loadRoot;
        const driven = {};
        devices.forEach((d) => {
            if (d.type === 'relayFan') {
                driven[d.id] = { energized: !cues.blownFuse && wiredAcross(netOf, d) };
            } else if (d.type === 'act010') {
                driven[d.id] = {
                    powered: !cues.blownFuse && isAcross(netOf, d.id, 'pwr', 'com'),
                    ao: AO_TERMS.find((t) => root(d.id, 'sig') === root('ctlr', t)) || null,
                    refOk: isCom(d.id, 'scom'),
                };
            }
        });

        return {
            driven: driven,
            power: {
                powered: powered && !cues.blownFuse,
                reversed: reversed,
                shorted: shorted,
                openCommon: openCommon,
                overload: overload,
                vaUsed: vaUsed,
                vaBudget: vaBudget,
                hasXfmr: hasXfmr,
                blownFuse: cues.blownFuse,
            },
            points: points,
            faults: faults,
            cues: cues,
        };
    }

    // ── the job solver ──────────────────────────────────────────────
    // A panel wired to a drawing. It builds its nets and judges power as the
    // free-bench solver does, and has rules of its own for every point (TWO
    // SOLVERS, in the header). Each keeps its own copy of the net building
    // and the power pass, so that a change to a job's rule cannot move a
    // free-bench reading.
    function solveJob(panel, state) {
        panel = panel || { devices: [], wires: [] };
        state = state || {};
        // Drop any device whose type isn't in the catalog before the
        // passes run — deviceOn() dereferences DEVICES[d.type].terminals
        // with no guard, so an unknown type (a corrupted persisted panel
        // or a future API consumer) would otherwise crash the whole public
        // evaluate(). createDevice() already returns null for unknown
        // types; this gives evaluate() the same graceful-skip contract.
        // (codebase-issues #99)
        const devices = (panel.devices || []).filter((d) => DEVICES[d.type]);
        const wires = panel.wires || [];
        const uiMode = state.uiMode || {};
        const ao = state.ao || {};
        const bo = state.bo || {};

        // ── nets ────────────────────────────────────────────────────
        // A net is what the user's wires join, plus whichever bonds are
        // asked for. Each call returns a root(node, term) lookup of its own.
        const contactClosed = (d, set) => set.closed;
        function buildNets(bonds) {
            const uf = makeUF();
            // 1. user wires
            wires.forEach((w) => uf.union(key(w.a[0], w.a[1]), key(w.b[0], w.b[1])));
            // 2. controller internal bonds: all coms are one net.
            if (bonds.coms) COM_TERMS.forEach((t) => uf.union(key('ctlr', '24com'), key('ctlr', t)));
            // 3. BO relays: a commanded-ON relay bonds BO-C to its BOn.
            if (bonds.relays) BO_TERMS.forEach((t) => { if (bo[t]) uf.union(key('ctlr', 'boc'), key('ctlr', t)); });
            // 4. each set of contacts that `bonds.contact` counts as made
            //    bonds its own two leads.
            if (bonds.contact) {
                devices.forEach((d) => {
                    contactSets(d).forEach((set) => {
                        if (bonds.contact(d, set)) uf.union(key(d.id, set.a), key(d.id, set.b));
                    });
                });
            }
            return (node, term) => uf.find(key(node, term));
        }

        // The panel as it stands: every bond that is made right now. The
        // passes below use this one unless they name another.
        const root = buildNets({ coms: true, relays: true, contact: contactClosed });
        // A bond puts two points on one net: two closed contacts share COM,
        // two relays that are ON share BO-C. So "which device is this
        // point's?" can't always be asked of `root`. The BI and BO passes
        // ask it of a net that leaves the shared bond out:
        //   copperRoot   wires alone: is a contact landed on this input, is a
        //                load landed on this output?
        //   loadRoot     every bond but the relays: finds a load behind a closed
        //                contact in series with an output, also beside one that
        //                is wired straight to it, and says which side of a relay
        //                is fed. A relay fed at its own terminal, with BO-C not
        //                fed, passes power out of BO-C, so a load on BO-C in
        //                this net is its output's.
        const copperRoot = buildNets({});
        const loadRoot = buildNets({ coms: true, contact: contactClosed });
        // Every contact closed at once, relays as commanded: could contacts
        // join this input to COM?
        const madeRoot = buildNets({ coms: true, relays: true, contact: () => true });
        const same = (n1, t1, n2, t2) => root(n1, t1) === root(n2, t2);
        // The visitor's wires and nothing else, for the rules that name a
        // wiring mistake: what they say must not come and go with a relay or a
        // contact. A wire across one set of contacts is left out: it stands for
        // that set being closed (the host closes a safety that way).
        const acrossSet = (w) => w.a[0] === w.b[0] && devices.some((d) => d.id === w.a[0] &&
            contactSets(d).some((c) => (c.a === w.a[1] && c.b === w.b[1]) || (c.a === w.b[1] && c.b === w.a[1])));
        const wireUF = makeUF();
        wires.forEach((w) => { if (!acrossSet(w)) wireUF.union(key(w.a[0], w.a[1]), key(w.b[0], w.b[1])); });
        const wireRoot = (node, term) => wireUF.find(key(node, term));
        const hasWire = (d, t) => wires.some((w) =>
            (w.a[0] === d.id && w.a[1] === t) || (w.b[0] === d.id && w.b[1] === t));

        // ── classify nets as HOT / COM off the transformer(s) ───────
        const xfmrs = devices.filter((d) => d.type === 'xfmr');
        const hasXfmr = xfmrs.length > 0;
        const hotRoots = new Set();
        const comRoots = new Set();
        xfmrs.forEach((x) => {
            hotRoots.add(root(x.id, 'hot'));
            comRoots.add(root(x.id, 'com'));
        });
        const isHot = (node, term) => hotRoots.has(root(node, term));
        const isCom = (node, term) => comRoots.has(root(node, term));
        // Is one and the same transformer across these two terminals, its hot
        // leg on the first and its common on the second?
        const isAcross = (rootOf, node, hotTerm, comTerm) => xfmrs.some((x) =>
            rootOf(x.id, 'hot') === rootOf(node, hotTerm) && rootOf(x.id, 'com') === rootOf(node, comTerm));

        const faults = [];
        const cues = { blownFuse: false, dead: [] };
        const addFault = (id, term, severity, text, more) =>
            faults.push(Object.assign({ id: id, term: term, severity: severity, text: text }, more));

        // ── controller terminals tied together by wire ──────────────
        // The controller's terminals, grouped by wire net. The three commons
        // share the name COM but are not joined here. BO-C on 24V~ or COM is a
        // right landing, so it is not named beside either.
        const called = state.called || [];
        const byNet = {};
        CONTROLLER.terminals.forEach((t) => {
            if (t.disabled) return;
            const r = wireRoot('ctlr', t.id);
            (byNet[r] = byNet[r] || []).push(t);
        });
        const aloneOnNet = (t) => byNet[wireRoot('ctlr', t)].length === 1;
        const isRail = (name) => name === '24V~' || name === 'COM';
        function namesOn(r) {
            const names = Array.from(new Set((byNet[r] || []).map((t) =>
                (COM_TERMS.indexOf(t.id) !== -1 ? 'COM' : t.label))));
            return names.some(isRail) ? names.filter((n) => n !== 'BO-C') : names;
        }
        // A relay is a dry contact and may be fed at its BO terminal, with the
        // load on BO-C. So a BO terminal on a leg is a feed, not a tie, where
        // no wire or contact could feed BO-C and every fed BO terminal is on
        // one net.
        const reachRoot = buildNets({ coms: true, contact: () => true });
        const canFeed = (t) => xfmrs.some((x) => ['hot', 'com'].some((leg) =>
            reachRoot(x.id, leg) === reachRoot('ctlr', t)));
        const fedAtBo = !canFeed('boc') &&
            new Set(BO_TERMS.filter(canFeed).map((t) => reachRoot('ctlr', t))).size <= 1;
        const labelOf = (id) => CONTROLLER.terminals.find((t) => t.id === id).label;
        function isTie(names) {
            if (names.length < 2) return false;
            const rails = names.filter(isRail);
            if (rails.length === 2) return false;               // the dead short's own line
            const rest = names.filter((n) => !isRail(n) && n !== 'BO-C');
            // Found when the program calls the output: the fuse, or a fan that
            // runs with the output OFF.
            if (rest.length === 1 && called.some((t) => labelOf(t) === rest[0])) return false;
            if (rails.length && fedAtBo && rest.every((n) => BO_TERMS.some((t) => labelOf(t) === n))) return false;
            // A binary input wired to COM reads CLOSED.
            if (rails[0] === 'COM' && rest.every((n) => BI_TERMS.some((t) => labelOf(t) === n))) return false;
            return true;
        }
        const ties = Object.keys(byNet)
            .map((r) => ({ terms: byNet[r].map((t) => t.id), names: namesOn(r) }))
            .filter((g) => isTie(g.names));

        // ── POWER PASS ──────────────────────────────────────────────
        // Dead short: any transformer whose hot and com land in one net.
        let shorted = false;
        xfmrs.forEach((x) => {
            if (root(x.id, 'hot') === root(x.id, 'com')) {
                shorted = true;
                addFault('short-xfmr', '24v', 'short',
                    'Dead short across the transformer — 24V~ tied straight to COM. The fuse blows.');
            }
        });
        // Two transformers paralleled onto one net (phasing fight).
        if (xfmrs.length > 1 && (hotRoots.size < xfmrs.length || comRoots.size < xfmrs.length)) {
            // Some hot or com legs share a net across different transformers.
            const crossed = xfmrs.some((x) =>
                xfmrs.some((y) => x !== y && (root(x.id, 'hot') === root(y.id, 'hot') ||
                                              root(x.id, 'hot') === root(y.id, 'com'))));
            if (crossed) {
                shorted = true;
                addFault('xfmr-fight', '24v', 'short',
                    'Two transformers tied together — mismatched phase fights across the trunk. The fuse blows.');
            }
        }

        const ctlrHotOn24v = isHot('ctlr', '24v');
        const ctlrFed = isAcross(root, 'ctlr', '24v', '24com');
        // A short ties hot+com into one net, which would also read as
        // "reversed"; let the short own that case.
        const reversed = !shorted && isAcross(root, 'ctlr', '24com', '24v');
        let openCommon = false;
        let powered = false;

        if (reversed) {
            // A lone reversed controller on its own transformer still powers up:
            // 24 VAC has no fixed polarity, so swapping 24V~/24COM crosses the
            // panel *convention*, not the controller's own supply. Its points are
            // another matter: HOT and COM follow the transformer's legs, so the
            // controller's COM terminals are now on the HOT net, and a thermistor
            // or dry-contact return landed on one is not on COM: that point reads
            // OPEN. The real hazard is sharing — a common tied back to a
            // correctly-phased device bridges the two secondary legs — and THAT is
            // already caught as a dead short (short-xfmr) by the power pass above.
            // So: powered, with a warn advisory and nothing more on the isolated case.
            powered = true;
            addFault('reversed', '24v', 'warn',
                'Power leads reversed — 24V~ and 24COM are swapped. On its own transformer it still ' +
                'runs (24 VAC has no fixed polarity), but it breaks the R/C convention every other tech ' +
                'expects, and the moment 24COM is shared with a correctly-phased device it dead-shorts ' +
                'the secondary. Swap the leads: 24V~ on the hot leg, 24COM on common.');
        } else if (ctlrFed && !shorted) {
            powered = true;
        } else if (ctlrHotOn24v && !ctlrFed) {
            openCommon = true;
            addFault('open-common', '24com', 'fault',
                '24COM is not landed back to the transformer — the controller has no common reference. Nothing reads.');
        } else if (!hasXfmr) {
            addFault('no-power', '24v', 'warn',
                'No transformer wired — land 24V~ and 24COM from a control transformer to power the controller.');
        } else if (!ctlrHotOn24v) {
            addFault('no-hot', '24v', 'warn',
                '24V~ is not landed from the transformer hot leg — the controller is unpowered.');
        }

        // ── VA budget ───────────────────────────────────────────────
        const vaBudget = xfmrs.reduce((s, x) => s + DEVICES.xfmr.vaBudget, 0);
        let vaUsed = powered ? 8 : 0;            // controller's own draw
        // (loads tallied during the point pass below, then checked.)

        // ── helpers for point readings ──────────────────────────────
        const live = powered && !shorted;
        // DC LOOP+ sources the 4-20 mA loop only when the controller is
        // powered (it's the controller's internal DC supply, referenced to
        // COM) — never the AC hot leg.
        const isLoopPower = (node, term) => live && root(node, term) === root('ctlr', 'loop');
        // LOOP+ on COM or on a hot leg is one fault of its own, and a loop fed
        // from it is dead.
        const loopShort = live && (same('ctlr', 'loop', 'ctlr', '24com') || isCom('ctlr', 'loop'));
        const loopAc = live && !loopShort && isHot('ctlr', 'loop');
        if (loopShort) {
            addFault('loop-short', 'loop', 'fault',
                'LOOP+ is tied to COM — the loop supply is shorted. Take LOOP+ off COM.');
        }
        if (loopAc) {
            addFault('loop-ac', 'loop', 'fault', same('ctlr', 'loop', 'ctlr', '24v')
                ? 'LOOP+ is tied to 24V~ — that puts AC on the DC loop supply. Take LOOP+ off 24V~.'
                : 'LOOP+ is on a transformer\'s 24 VAC hot leg — that puts AC on the DC loop supply. Take it off.');
        }
        // An input with nothing driving it, and one with a dead loop on it.
        // 0 mA is a reading only an input set to mA can show.
        const idleUi = (mode) => ({ state: 'idle', display: mode === 'ma' ? '0.0 mA' : 'no sensor', led: 'off' });
        const deadLoop = (mode) => ({ state: 'fault', display: mode === 'ma' ? '0.0 mA' : 'FAULT', led: 'alarm' });
        // A point is "dead" when the controller has no power to read/drive it.
        function deadPoint(term) {
            cues.dead.push(term);
            return { state: 'dead', display: '———', led: 'off' };
        }

        const points = {};
        const loopMa = {};

        // Find the device terminals that share a net with a controller
        // terminal, in the nets `rootOf` looks up.
        function deviceOn(ctlrTerm, rootOf) {
            // returns array of {device, term} whose net == ctlrTerm's net
            const r = rootOf('ctlr', ctlrTerm);
            const hits = [];
            devices.forEach((d) => {
                const def = DEVICES[d.type];
                def.terminals.forEach((t) => {
                    if (rootOf(d.id, t.id) === r) hits.push({ device: d, term: t.id });
                });
            });
            return hits;
        }

        // ── INPUT PASS: UI ──────────────────────────────────────────
        // A sensor is "home" on the UI its SIGNAL lead lands on (not its
        // return) — so a return miswired to another input doesn't make a
        // phantom second sensor. A thermistor is a resistor and has no
        // polarity: with its S lead on no input it is home on the input
        // its C lead is on, and S is then its return.
        // A 4-20 mA transmitter with its − on no input is home on the input
        // its + is on.
        const SIG_TERM = { therm10k: 'l1', xmtr010: 'sig', xmtr420: 'minus' };
        const SENSOR_LEADS = { therm10k: ['l1', 'l2'], xmtr010: ['sig'], xmtr420: ['plus', 'minus'] };
        // A lead counts as on an input only where that input's net is not COM
        // too (an input jumpered or switched to COM is a common, not a signal).
        const onUi = (d, t) => !isCom(d.id, t) && UI_TERMS.some((u) => root(d.id, t) === root('ctlr', u));
        const byC = (d) => d.type === 'therm10k' && !onUi(d, 'l1') && onUi(d, 'l2');
        const byPlus = (d) => d.type === 'xmtr420' && !onUi(d, 'minus') && onUi(d, 'plus');
        const homeTerm = (d) => (byC(d) ? 'l2' : byPlus(d) ? 'plus' : SIG_TERM[d.type]);
        const homeOn = (d, ui) => !!SIG_TERM[d.type] && root(d.id, homeTerm(d)) === root('ctlr', ui);
        // One loose lead: home by its C lead with its S lead not on COM. It
        // answers for an input only where no other sensor is home there, so
        // it cannot turn another sensor's reading into OPEN.
        const loose = (d) => byC(d) && !isCom(d.id, 'l1');
        // More than one device on an input: by the wires (every device with a
        // sensor lead there), or by the nets as they stand (every device that
        // is home there). A loose thermistor whose S lead has no wire on it
        // carries nothing, so it does not count beside a device that is not
        // one; where every device there is one, they all count.
        function crowded(ui) {
            const many = (list) => {
                const real = list.filter((d) => !(loose(d) && !hasWire(d, 'l1')));
                return (real.length ? real : list).length > 1;
            };
            return many(devices.filter((d) => homeOn(d, ui))) || (aloneOnNet(ui) && many(devices.filter((d) =>
                (SENSOR_LEADS[d.type] || []).some((t) => wireRoot(d.id, t) === wireRoot('ctlr', ui)))));
        }
        UI_TERMS.forEach((ui) => {
            const mode = uiMode[ui] || 'r';
            if (!live) { points[ui] = deadPoint(ui); return; }
            if (crowded(ui)) {
                addFault('ui-two-' + ui, ui, 'fault',
                    ui.toUpperCase() + ': more than one device is on this input. One input reads one device.');
                points[ui] = { state: 'fault', display: 'CROSSED', led: 'alarm', crossed: true };
                return;
            }
            const home = devices.filter((d) => homeOn(d, ui));
            const dev = home.find((d) => !loose(d)) || home[0];
            if (!dev) { points[ui] = idleUi(mode); return; }
            const ddef = DEVICES[dev.type];

            // short: both thermistor leads share this UI net
            const bothLeads = dev.type === 'therm10k' &&
                root(dev.id, 'l1') === root('ctlr', ui) && root(dev.id, 'l2') === root('ctlr', ui);
            if (bothLeads) {
                addFault('ui-short-' + ui, ui, 'fault',
                    ui.toUpperCase() + ': both thermistor leads on the same point — shorted, reads full-scale hot.');
                points[ui] = { state: 'fault', display: 'SHORT', led: 'alarm' };
                return;
            }

            if (dev.type === 'therm10k') {
                const far = homeTerm(dev) === 'l1' ? 'l2' : 'l1';
                const retOk = isCom(dev.id, far) && same(dev.id, far, 'ctlr', '24com');
                if (!retOk) {
                    addFault('ui-open-' + ui, ui, 'fault',
                        ui.toUpperCase() + ': thermistor return not landed on COM — open circuit, reads full-scale cold.');
                    points[ui] = { state: 'open', display: 'OPEN', led: 'alarm' };
                    return;
                }
                if (mode !== 'r') {
                    addFault('ui-mode-' + ui, ui, 'fault',
                        ui.toUpperCase() + ' is set to ' + modeName(mode) + ' but a 10K thermistor is a resistance sensor — set the input to Resistance.', { want: 'r' });
                    points[ui] = { state: 'fault', display: badRead(mode), led: 'warn' };
                    return;
                }
                points[ui] = { state: 'ok', display: fmtTemp(dev.field.tempF), led: 'run' };
                return;
            }

            if (dev.type === 'xmtr010') {
                if (!isAcross(root, dev.id, 'pwr', 'com')) {
                    addFault('ui-unpwr-' + ui, ui, 'fault',
                        ui.toUpperCase() + ': 0-10V transmitter has no power — land +24 to the hot leg and COM to the common. Reads 0.');
                    points[ui] = { state: 'fault', display: '0.0 V', led: 'alarm' };
                    return;
                }
                if (mode !== 'v') {
                    addFault('ui-mode-' + ui, ui, 'fault',
                        ui.toUpperCase() + ' is set to ' + modeName(mode) + ' but the transmitter is a 0-10V signal — set the input to Voltage.', { want: 'v' });
                    points[ui] = { state: 'fault', display: badRead(mode), led: 'warn' };
                    return;
                }
                vaUsed += ddef.va;
                points[ui] = { state: 'ok', display: fmtVolt(dev.field.pct), led: 'run' };
                return;
            }

            if (dev.type === 'xmtr420') {
                // 2-wire loop: + must come from the DC LOOP+ terminal, - must
                // reach this UI (current mode). A real loop is DC loop-powered;
                // landing + on the AC 24V~ hot leg is the classic mistake.
                const loopPowered = isLoopPower(dev.id, 'plus');
                const onAcHot = isHot(dev.id, 'plus');
                const minusOnUi = root(dev.id, 'minus') === root('ctlr', ui);
                const typeLine = () => {
                    if (mode === 'ma') return;
                    addFault('ui-mode-' + ui, ui, 'fault',
                        ui.toUpperCase() + ' is set to ' + modeName(mode) + ' but this is a 4-20mA loop — set the input to Current.', { want: 'ma' });
                };
                // A landing of the loop that reads nothing. The type is named
                // beside it, and 0 mA is claimed only where the input can show it.
                const loopFault = (id, text) => {
                    if (id) addFault(id + ui, ui, 'fault', ui.toUpperCase() + text);
                    typeLine();
                    points[ui] = deadLoop(mode);
                };
                const reads0 = mode === 'ma' ? ' Reads 0 mA.' : '';
                if (!minusOnUi) {
                    loopFault('ui-looprev-', wireRoot(dev.id, 'minus') === wireRoot('ctlr', 'loop')
                        ? ': the 4-20mA transmitter is landed backwards — its + is on the input and its − is on LOOP+. Swap the two leads.'
                        : ': the 4-20mA transmitter\'s + is on the input — + takes loop power from LOOP+, and − comes back to the input.');
                    return;
                }
                if (loopPowered && (loopShort || loopAc)) { loopFault(null); return; }      // named once, as LOOP+'s own
                if (!loopPowered) {
                    loopFault('ui-loop-', (onAcHot
                        ? ': a 4-20mA loop needs DC loop power — land + on LOOP+, not the 24 VAC hot leg.'
                        : ': 4-20mA loop has no power — the + leg must come from the LOOP+ (DC loop-power) terminal.') + reads0);
                    return;
                }
                if (isCom('ctlr', ui) || same('ctlr', ui, 'ctlr', '24com')) {
                    loopFault('ui-loopshort-', ': the input is tied to COM — the loop current goes straight home around the input, ' +
                        'which reads nothing. Take the input off COM.' + reads0);
                    return;
                }
                if (mode !== 'ma') {
                    typeLine();
                    points[ui] = { state: 'fault', display: badRead(mode), led: 'warn' };
                    return;
                }
                points[ui] = { state: 'ok', display: fmtMa(dev.field.pct), led: 'run' };
                loopMa[ui] = pctToMa(dev.field.pct);
                return;
            }

            points[ui] = idleUi(mode);
        });

        // ── a loop transmitter that is home on no input ─────────────
        // One line for each with a wire on it, read off the wires alone.
        if (live) {
            devices.filter((d) => d.type === 'xmtr420' && (hasWire(d, 'plus') || hasWire(d, 'minus')) &&
                !UI_TERMS.some((ui) => homeOn(d, ui))).forEach((d) => {
                const on = (t) => (hasWire(d, t) ? namesOn(wireRoot(d.id, t)) : []);
                const minus = on('minus');
                const plus = on('plus');
                const [id, where] = !hasWire(d, 'minus') ? ['open', 'is not landed — no input reads this loop.']
                    : minus.indexOf('COM') !== -1 ? ['bypass', 'is on COM — no input is in the loop, so nothing reads it.']
                        : minus.indexOf('24V~') !== -1 ? ['wrongterm', 'is on 24V~, the 24 VAC hot leg — no input is in the loop.']
                            : minus.length ? ['wrongterm', 'is on ' + minus.join(' and ') + ' — only a universal input reads a loop.']
                                : ['open', 'is not on an input — no input reads this loop.'];
                const plusHot = plus.indexOf('24V~') !== -1 ||
                    (hasWire(d, 'plus') && xfmrs.some((x) => wireRoot(x.id, 'hot') === wireRoot(d.id, 'plus')));
                addFault('loop-' + id + '-' + d.id, 'loop', 'fault',
                    '4-20mA loop: the transmitter\'s − ' + where +
                    (plus.indexOf('LOOP+') !== -1 ? ''
                        : plusHot ? ' Its + is on the 24 VAC hot leg: land + on LOOP+.'
                            : ' Its + is not on LOOP+: land + there.') +
                    ' Land − on a universal input.');
            });
        }

        // ── INPUT PASS: BI ──────────────────────────────────────────
        // An input reads the path from its own terminal to COM, not the state
        // of a device: contacts in series, in parallel, or on the other input
        // each count for exactly what they join. An input wired to COM with no
        // contact has that path too.
        BI_TERMS.forEach((bi) => {
            if (!live) { points[bi] = deadPoint(bi); return; }
            const landed = deviceOn(bi, copperRoot).some((h) => isContact(h.device));
            const onCommon = (rootOf) => xfmrs.some((x) => rootOf(x.id, 'com') === rootOf('ctlr', bi)) &&
                (!state.ownCommon || rootOf('ctlr', bi) === rootOf('ctlr', '24com'));
            if (!landed) {
                points[bi] = onCommon(root) ? { state: 'ok', display: 'CLOSED', led: 'run' }
                    : { state: 'idle', display: 'no input', led: 'off' };
                return;
            }
            if (!onCommon(madeRoot)) {
                addFault('bi-open-' + bi, bi, 'fault',
                    bi.toUpperCase() + ': contact return not landed on COM — the input can never make. Stuck OPEN.');
                points[bi] = { state: 'open', display: 'OPEN', led: 'warn' };
                return;
            }
            const closed = onCommon(root);
            points[bi] = { state: 'ok', display: closed ? 'CLOSED' : 'OPEN', led: closed ? 'run' : 'off' };
        });

        // Each load's draw is counted once, however many outputs it is on.
        const drawn = new Set();
        const draw = (d) => {
            if (drawn.has(d.id)) return;
            drawn.add(d.id);
            vaUsed += DEVICES[d.type].va;
        };

        // ── OUTPUT PASS: AO ─────────────────────────────────────────
        AO_TERMS.forEach((aoT) => {
            const cmd = clampPct(ao[aoT]);
            // Every actuator whose SIGNAL lead is on this output, as in the UI
            // pass: another actuator's lead landed here by mistake isn't one.
            // The point shows the worst of them.
            const hits = deviceOn(aoT, root).filter((h) => h.device.type === 'act010' && h.term === 'sig');
            if (!live) { points[aoT] = deadPoint(aoT); return; }
            if (hits.length === 0) { points[aoT] = { state: 'idle', display: cmd + '%', led: 'off' }; return; }
            let noPwr = false, noRef = false;
            hits.forEach((h) => {
                if (!isAcross(root, h.device.id, 'pwr', 'com')) noPwr = true;
                else if (!isCom(h.device.id, 'scom') || !same(h.device.id, 'scom', 'ctlr', '24com')) noRef = true;
                else draw(h.device);
            });
            if (noPwr) {
                addFault('ao-unpwr-' + aoT, aoT, 'fault',
                    aoT.toUpperCase() + ': actuator has no 24 VAC power — it sees the signal but can\'t drive.');
            }
            if (noRef) {
                addFault('ao-scom-' + aoT, aoT, 'fault',
                    aoT.toUpperCase() + ': actuator signal common not landed on COM — no shared reference, the command floats.');
            }
            if (noPwr || noRef) {
                points[aoT] = noPwr ? { state: 'fault', display: 'DEAD', led: 'alarm' }
                    : { state: 'fault', display: '~~~', led: 'warn' };
                return;
            }
            points[aoT] = { state: 'ok', display: cmd + '%', led: cmd > 0 ? 'run' : 'off', drive: cmd };
        });

        // A coil has no polarity: it is across a transformer either way round.
        const wiredAcross = (rootOf, d) => isAcross(rootOf, d.id, 'l1', 'l2') || isAcross(rootOf, d.id, 'l2', 'l1');

        // ── OUTPUT PASS: BO ─────────────────────────────────────────
        // A relay is a dry contact between BO-C and its BO terminal. Whichever
        // side is fed, and from whichever leg, the load on the other side is
        // this output's, and it runs when its far lead is on the opposite leg of
        // the same transformer. Fed hot, with its far lead on the common of a
        // transformer that does not feed it, it has no return. Every load on
        // the output is judged, and the point shows the worst of them.
        BO_TERMS.forEach((boT) => {
            const on = !!bo[boT];
            const loadsIn = (rootOf) => deviceOn(boT, rootOf).filter((h) => h.device.type === 'relayFan');
            const wired = loadsIn(copperRoot);
            // Beside a load wired straight to the output, one behind a closed
            // contact counts too, unless it is wired straight to the other
            // output: that one is the other's.
            const others = BO_TERMS.filter((t) => t !== boT);
            const elsewhere = (d) => others.some((t) => ['l1', 'l2'].some((lead) =>
                copperRoot(d.id, lead) === copperRoot('ctlr', t)));
            let hits = !wired.length ? loadsIn(loadRoot)
                : wired.concat(loadsIn(loadRoot).filter((h) => !elsewhere(h.device)));
            // A relay fed at its own terminal, with BO-C not fed, passes power
            // out of BO-C: a load on BO-C is then this output's, ON or OFF, and
            // the terminal is the fed side.
            const fedHot = (term) => xfmrs.some((x) => loadRoot(x.id, 'hot') === loadRoot('ctlr', term));
            const fedCom = (term) => xfmrs.some((x) => loadRoot(x.id, 'com') === loadRoot('ctlr', term));
            const fed = (term) => fedHot(term) || fedCom(term);
            let src = 'boc';        // the side of the relay that is fed
            if (!hits.length && fed(boT) && !fed('boc')) {
                src = boT;
                hits = deviceOn('boc', loadRoot).filter((h) => h.device.type === 'relayFan');
            }
            if (!live) { points[boT] = deadPoint(boT); return; }
            if (hits.length === 0) { points[boT] = { state: 'idle', display: on ? 'ON' : 'OFF', led: on ? 'run' : 'off' }; return; }
            // the fed side must be on a hot leg for the relay to pass power
            const srcHot = isHot('ctlr', src);
            // With this output's own terminal on the hot leg and BO-C on that
            // transformer's common, no load is judged here. The tie's line names
            // the wire, or the fuse blows when the output is called. A joint
            // through a contact has no line of its own.
            const hotAtBo = isAcross(root, 'ctlr', boT, 'boc');
            let noReturn = false, splitReturn = false, noPwr = false, noHot = false;
            hits.filter((h, i) => !hotAtBo && hits.findIndex((x) => x.device === h.device) === i).forEach((hit) => {
                const dev = hit.device;
                const far = hit.term === 'l1' ? 'l2' : 'l1';
                // ... or the relay switches the load's common side: the fed side on
                // one transformer's common, the load's far lead on that same
                // transformer's hot leg (a net of its own).
                const loSide = root(dev.id, 'l1') !== root(dev.id, 'l2') && xfmrs.some((x) =>
                    root(x.id, 'com') === root('ctlr', src) && root(x.id, 'hot') === root(dev.id, far));
                // The load's other leg must return to COM: fed hot, to the common
                // of a transformer that feeds it.
                const returns = (term) => (srcHot
                    ? xfmrs.some((x) => root(x.id, 'hot') === root('ctlr', src) && root(x.id, 'com') === root(dev.id, term))
                    : isCom(dev.id, term));
                const otherCom = returns('l1') || returns('l2');
                // Fed hot from one transformer, its far lead on another's common.
                const split = srcHot && isCom(dev.id, far) && !returns(far);
                // A coil that is across one transformer as the panel stands has
                // power, whatever this relay does: no fault says it has none. The
                // point reads its command, and `driven` says the coil is energized.
                const hasPower = wiredAcross(root, dev);
                // BO-C itself on a common (not through a closed relay) and the
                // load's far lead on neither leg of any transformer: the load's hot
                // side is what is missing, ON or OFF.
                if (src === 'boc' && fedCom(src) && !srcHot && !hasPower && !loSide &&
                    !isCom(dev.id, far) && !isHot(dev.id, far)) noHot = true;
                else if (!loSide && !hasPower && (split || !otherCom)) {
                    if (split) splitReturn = true;
                    else noReturn = true;
                } else if (!loSide && !srcHot && !hasPower) noPwr = true;
                else if (on) draw(dev);
            });
            if (noReturn) {
                addFault('bo-noret-' + boT, boT, 'fault',
                    boT.toUpperCase() + ': the load has no return to COM — the circuit never completes.');
            }
            if (splitReturn) {
                addFault('bo-noret-' + boT, boT, 'fault', boT.toUpperCase() +
                    ': the load is fed from one transformer and returns to another — their commons are not tied, so the circuit never completes.');
            }
            if (noHot) {
                addFault('bo-nohot-' + boT, boT, 'fault', boT.toUpperCase() +
                    ': BO-C is on COM, so this relay switches the load\'s common side, and no 24V~ reaches the load\'s other lead.');
            }
            if (noPwr) {
                addFault('bo-unpwr-' + boT, boT, 'fault',
                    boT.toUpperCase() + ': BO-C is not fed from 24V~ — the relay clicks but no power reaches the load. Commands but stays dead.');
            }
            points[boT] = noReturn || splitReturn || noHot ? { state: 'fault', display: 'DEAD', led: 'warn' }
                : noPwr ? { state: 'fault', display: on ? 'NO PWR' : 'OFF', led: 'alarm' }
                    : { state: 'ok', display: on ? 'ON' : 'OFF', led: on ? 'run' : 'off' };
        });

        // ── ties and wrong leads ────────────────────────────────────
        // After the passes, because a crossed point's reading is replaced here.
        // A universal input reads pinned at one end in three places: tied by
        // wire to 24V~; tied by wire to LOOP+ and to no other terminal of the
        // controller; and with a wrong lead on it while it stands on a
        // transformer's hot leg. Any other crossed point that read ok or was
        // idle shows CROSSED, and one already at fault keeps that fault's
        // display.
        function cross(t, pinned) {
            const p = points[t];
            if (!p) return;
            if (pinned && UI_TERMS.indexOf(t) !== -1) {
                points[t] = { state: 'fault', display: badRead(uiMode[t] || 'r'), led: 'alarm', crossed: true };
            } else if (p.state === 'ok' || p.state === 'idle') {
                points[t] = { state: 'fault', display: 'CROSSED', led: 'alarm', crossed: true };
            } else p.crossed = true;
        }
        const listed = (names) => names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
        if (live) {
            ties.forEach((g) => {
                const has = (n) => g.names.indexOf(n) !== -1;
                const two = g.names.length === 2;
                const uis = g.terms.filter((t) => UI_TERMS.indexOf(t) !== -1);
                const direct = two && has('LOOP+') && uis.length === 1;
                // Left to the line that already says it.
                const owned = two && ((has('LOOP+') && g.names.some(isRail)) || (has('COM') && uis.length === 1 &&
                    faults.some((f) => f.id === 'ui-loopshort-' + uis[0] || f.id === 'ui-short-' + uis[0])));
                if (direct) {
                    addFault('ui-loopdirect-' + uis[0], uis[0], 'fault', uis[0].toUpperCase() +
                        ': LOOP+ is wired straight to the input — loop power with no transmitter in its path. ' +
                        'Take off the wire that joins them. ' +
                        'Reads pinned at one end.');
                } else if (!owned) {
                    addFault('cross-' + g.terms.join('-'), g.terms[0], 'fault', listed(g.names) +
                        ' are tied together by wire. Take off the ' + (two ? 'wire that joins them.' : 'wires that join them.'));
                }
                g.terms.forEach((t) => cross(t, direct || has('24V~')));
            });
        }
        // What each kind of terminal takes. A 4-20 mA transmitter's leads are left
        // to the loop's own lines. A BO terminal with a transformer's leg on it,
        // where the relay is fed at that terminal, is a power net like 24V~ and
        // is not judged.
        const TAKES = {
            ui: [(d, t) => d.type === 'therm10k' || (d.type === 'xmtr010' && t === 'sig'),
                'a universal input takes a sensor\'s signal lead'],
            bi: [isContact, 'a binary input takes a contact'],
            ao: [(d, t) => d.type === 'act010' && t === 'sig', 'an analog output takes an actuator\'s Y lead'],
            bo: [(d, t, at) => d.type === 'relayFan' || isContact(d) ||
                (!!state.loadsOnBo && called.indexOf(at) !== -1 && d.type === 'act010' && (t === 'pwr' || t === 'com') &&
                    AO_TERMS.some((a) => wireRoot(d.id, 'sig') === wireRoot('ctlr', a))),
            (t) => 'On this job ' + (state.loadsOnBo ? t.label : 'a binary output') + ' takes a contactor' +
                (state.loadsOnBo && called.indexOf(t.id) !== -1
                    ? ', a contact, or a 24 VAC supply lead of an actuator that has its Y lead on an analog output'
                    : ' or a contact')],
            pwrdc: [isContact, 'LOOP+ takes a 4-20 mA transmitter\'s +'],
        };
        if (live) {
            CONTROLLER.terminals.forEach((t) => {
                if (!TAKES[t.group] || !aloneOnNet(t.id)) return;
                if (t.id === 'loop' && (loopShort || loopAc)) return;
                const [takes, says] = TAKES[t.group];
                const leads = deviceOn(t.id, wireRoot);
                if (t.group === 'bo' && fedAtBo && leads.some((h) => h.device.type === 'xfmr')) return;
                const wrong = leads
                    .filter((h) => h.device.type !== 'xmtr420' && !takes(h.device, h.term, t.id))
                    .map((h) => DEVICES[h.device.type].label + ' ' +
                        DEVICES[h.device.type].terminals.find((x) => x.id === h.term).label);
                if (!wrong.length) return;
                const names = Array.from(new Set(wrong)).sort();
                addFault('land-' + t.id, t.id, 'fault', t.label +
                    (names.length === 1 ? ' has a lead on it that does not belong there: '
                        : ' has leads on it that do not belong there: ') +
                    names.join(', ') + '. ' + (typeof says === 'function' ? says(t) : 'On this controller ' + says) + '.');
                cross(t.id, isHot('ctlr', t.id));
            });
        }

        // ── VA overload ─────────────────────────────────────────────
        const overload = powered && hasXfmr && vaUsed > vaBudget;
        if (overload) {
            cues.blownFuse = true;
            addFault('overload', '24v', 'short',
                'Transformer overloaded — ' + Math.round(vaUsed) + ' VA on a ' + vaBudget + ' VA transformer. The fuse blows.');
        }
        if (shorted) cues.blownFuse = true;

        // When the fuse blows, every point is listed in cues.dead, and every
        // point that is not idle has its reading replaced with the dead one.
        // On a short the passes above have already made every point dead; on
        // an overload an idle point (no device found on it) keeps its text.
        if (cues.blownFuse) {
            Object.keys(points).forEach((p) => {
                if (points[p].state !== 'idle') { points[p] = { state: 'dead', display: '———', led: 'off' }; }
            });
            cues.dead = Object.keys(points);
        }

        // ── what each load is really driven by ──────────────────────
        // Read off the same nets as the points. A contactor: { energized },
        // true when its coil is across one transformer as the panel stands.
        // An actuator: { powered (one transformer is across its supply
        // leads), ao (the AO its Y lead is on; null where it is on none, or
        // where that AO is crossed), refOk (its signal common is on COM) }.
        // A dead controller's relays are open, so its loads are read on the
        // nets without the relays.
        const netOf = live ? root : loadRoot;
        const driven = {};
        devices.forEach((d) => {
            if (d.type === 'relayFan') {
                driven[d.id] = { energized: !cues.blownFuse && wiredAcross(netOf, d) };
            } else if (d.type === 'act010') {
                driven[d.id] = {
                    powered: !cues.blownFuse && isAcross(netOf, d.id, 'pwr', 'com'),
                    ao: AO_TERMS.find((t) => root(d.id, 'sig') === root('ctlr', t) &&
                        !(points[t] && points[t].crossed)) || null,
                    refOk: isCom(d.id, 'scom') && same(d.id, 'scom', 'ctlr', '24com'),
                };
            }
        });

        // ── contacts, for the host's own lines ──────────────────────
        // Read off the wires, so neither comes and goes with a relay or a
        // contact. Empty with no transformer: a panel with its power off tells
        // nothing about its wiring.
        const contacts = {};
        const sets = {};
        if (hasXfmr) {
            BI_TERMS.forEach((bi) => {
                const ids = new Set(deviceOn(bi, copperRoot).map((h) => h.device.id));
                contacts[bi] = devices.filter((d) => isContact(d) && ids.has(d.id))
                    .map((d) => ({ device: d.id, type: d.type }));
            });
            // A set is jumped out where its two terminals are one net of the
            // visitor's wires and the bonded commons. `jumped` says how, for the
            // cure is not the same:
            //   { how: 'wire' }          a wire from one terminal to the other
            //   { how: 'same', at }      a lead of each on one point, or on two
            //                            of the controller's commons
            //   { how: 'joined', a, b }  the points its two leads land on are
            //                            joined elsewhere
            const jumpRoot = buildNets({ coms: true });
            // As printed, or null for an end on nothing the catalog knows.
            const endName = (e) => {
                const dev = devices.find((d) => d.id === e[0]);
                const terms = e[0] === 'ctlr' ? CONTROLLER.terminals : dev ? DEVICES[dev.type].terminals : [];
                const t = terms.find((x) => x.id === e[1]);
                return !t ? null : (dev ? DEVICES[dev.type].label + ' ' : '') + t.label;
            };
            const isEnd = (e, d, t) => e[0] === d.id && e[1] === t;
            // A controller terminal first, then by the printed name: which point
            // is named must not hang on the order the wires were added in.
            const nameOrder = (x, y) => (y[0] === 'ctlr') - (x[0] === 'ctlr') ||
                (endName(x) < endName(y) ? -1 : endName(x) > endName(y) ? 1 : 0);
            const farEnds = (d, t) => wires.filter((w) => isEnd(w.a, d, t) || isEnd(w.b, d, t))
                .map((w) => (isEnd(w.a, d, t) ? w.b : w.a)).filter((e) => endName(e) !== null).sort(nameOrder);
            const isComEnd = (e) => e[0] === 'ctlr' && COM_TERMS.indexOf(e[1]) !== -1;
            const howJumped = (d, set, a, b) => {
                if (!a.length || !b.length || jumpRoot(d.id, set.a) !== jumpRoot(d.id, set.b)) return null;
                if (a.some((e) => isEnd(e, d, set.b))) return { how: 'wire' };
                const shared = a.find((x) => b.some((y) => x[0] === y[0] && x[1] === y[1]));
                if (shared) return { how: 'same', at: endName(shared) };
                if (a.some(isComEnd) && b.some(isComEnd)) return { how: 'same', at: 'the controller\'s common' };
                return { how: 'joined', a: endName(a[0]), b: endName(b[0]) };
            };
            devices.filter(isContact).forEach((d) => {
                sets[d.id] = contactSets(d).map((set) => {
                    const a = farEnds(d, set.a);
                    const b = farEnds(d, set.b);
                    return { label: set.label, closed: set.closed, wired: a.length + b.length > 0, jumped: howJumped(d, set, a, b) };
                });
            });
        }

        return {
            driven: driven,
            contacts: contacts,
            sets: sets,
            power: {
                powered: powered && !cues.blownFuse,
                reversed: reversed,
                shorted: shorted,
                openCommon: openCommon,
                overload: overload,
                vaUsed: vaUsed,
                vaBudget: vaBudget,
                hasXfmr: hasXfmr,
                blownFuse: cues.blownFuse,
            },
            points: points,
            loopMa: loopMa,
            faults: faults,
            cues: cues,
        };
    }

    // ── which solver ────────────────────────────────────────────────
    // The one place in this file that reads `drawing`.
    function evaluate(panel, state) {
        return state && state.drawing ? solveJob(panel, state) : solveFreeBench(panel, state);
    }

    // ── small formatters ────────────────────────────────────────────
    // isFinite, not a typeof check: typeof NaN === 'number' is true, so the
    // old `typeof x === 'number' ? x : 0` let NaN through and an AO point
    // rendered 'NaN%'. CLAUDE.md's JS-patterns calls for !isFinite over a
    // NaN-prone type check on numeric inputs. (codebase-issues #100)
    const clampPct = (x) => {
        const n = Math.round(x);
        return isFinite(n) ? Math.max(0, Math.min(100, n)) : 0;
    };
    function fmtTemp(f) { return (Math.round(f * 10) / 10).toFixed(1) + '°F'; }
    // 0-10V transmitter: % of range maps to volts.
    function fmtVolt(pct) { return (pct / 10).toFixed(1) + ' V'; }
    // 4-20mA: 0% → 4 mA, 100% → 20 mA.
    const pctToMa = (pct) => 4 + pct / 100 * 16;
    function fmtMa(pct) { return pctToMa(pct).toFixed(1) + ' mA'; }
    function modeName(m) { return m === 'r' ? 'Resistance' : m === 'v' ? 'Voltage' : 'Current'; }
    // What the wrong-mode read looks like — a believable-but-wrong number.
    function badRead(m) { return m === 'r' ? '∞ Ω' : m === 'v' ? '10.0 V' : '20.0 mA'; }

    return {
        CONTROLLER: CONTROLLER,
        DEVICES: DEVICES,
        CATALOG_ORDER: CATALOG_ORDER,
        createDevice: createDevice,
        contactSets: contactSets,
        evaluate: evaluate,
    };
})();

if (typeof window !== 'undefined') window.Wiring = Wiring;
if (typeof module !== 'undefined' && module.exports) module.exports = Wiring;
