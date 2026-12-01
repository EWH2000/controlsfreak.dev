// ──────────────────────────────────────────────────────────────────────
// network-isolation-engine.js — the rules of the find-the-fault game on
// /simulators/network-fault-isolation.html: one made-up building with one
// router, three MS/TP trunks and two IP runs, six calls a shift, one fault
// a call. The player reads the supervisor's offline list against the
// drawings and goes to find what is wrong.
//
// Loaded as a *classic* script (no type="module"), same convention as
// /scripts/bus-isolation-engine.js, which this file is modelled on: the
// page adds
//
//     <script src="/scripts/network-isolation-engine.js"></script>
//
// inside its {% block scripts %}, BEFORE its own inline IIFE, and
// reaches the API through the window.NetworkIsolation global — the only
// global this file creates. The 11ty build copies it through unchanged;
// nothing transpiles or bundles. Nothing is shared with the lesson's
// engine at run time. Three things are copied from it by hand (rng,
// splitsFor and the stop and split rules), so the lesson can never be
// broken from here.
//
// PURE — no DOM, no timers, no storage, no Math.random, no clock. Every
// draw comes from a seed the caller passes in, so a shift is a pure
// function of (level, seed) and the specs can reason about any shift the
// page can deal. Every rule and every sentence the game can say lives in
// this file. The page draws what view() returns and passes clicks in.
//
// ── THE MODEL (made up, and the page says so) ────────────────────────
// BUILDING is the whole building as one deep-frozen object:
//
//   levels       top to bottom: Roof R, Floor 3 F3, Floor 2 F2, Floor 1
//                F1, Basement B. Floors 1 to 3 share one plate, a West and
//                an East wing of six rooms either side of a core with one
//                riser.
//   heads        ROUTER (Floor 1) starts trunks A, B and C. SWITCH (the
//                roof) starts the two IP runs.
//   nets         in port order: Trunk A (Floor 1 East, up the riser to
//                Floor 3 East), Trunk B (Floor 1 West, down to two boiler
//                panels in the basement, up to Floor 2 East, across to
//                Floor 2 West), Trunk C (up to Floor 3 West), the IP chain
//                (four rooftop units) and the IP ring (four air handlers,
//                cabled back to the switch). A net's `route` is its real
//                wire, head end first. A chain ends open after its last
//                controller. A ring's last controller is also cabled back
//                to its head.
//   controllers  46 rows in building order (levels top to bottom), which
//                is deliberately not wire order.
//   prints       the drawings, as evidence (below).
//   quotes       things a person in the made-up building said (below).
//
// Two eras. Era 1 is the original build. Era 2 is the east wing job,
// which added rooms 207 to 212 and the two boiler panels and re-routed
// Trunk B. Levels 1 and 2 only ever play the building as it stands now.
// Era 1 exists so an out-of-date drawing can be proven honest. A net's
// `era` is the last era its route changed in, and `history[e]` is its
// route in era e where that differs. routeAt(net, era) reads them.
//
// Addresses repeat across trunks ON PURPOSE: MAC 3 is room 110, room 103
// and room 303. A MAC alone never says which trunk, and a room on a
// drawing does. That is Level 1's whole idea. Trunk A's MACs follow its
// wire, which reaches Floor 1 East at room 112 first, so 112 is MAC 1 and
// 107 is MAC 6. Trunk B reads 1 to 6, 30, 31, 18 down to 13, then 7 to 12
// along its wire. Do not tidy any of it. The 10.0.9.x addresses are made
// up for the page and stand for nothing.
//
// A FAULT is { kind, net, at }, `at` an index into the net's route:
//
//   break       on A, B, C or IPC, at 1..n-2. The span between
//               route[at-1] and route[at] is broken. route[at] to the end
//               of the run, offline.
//   trunk-dark  on A, B or C, at 0. The span between the router and
//               route[0] is broken. The whole trunk, offline.
//   unpowered   on A, B or C, at 0..n-2. route[at] has no power.
//               route[at] only, offline.
//   talker      on A, B or C, at 0..n-1. route[at] is transmitting when it
//               should not. The whole trunk, flaky.
//   router      net null, at null. The router has no power. Trunks A, B
//               and C, offline.
//
// "Who drops" is the made-up building's rule for an MS/TP trunk and for a
// break on a chain. It is not a rule for a controller without power on an
// IP run, which this part never deals. The ranges are what keep every
// picture honest: a break at n-1, or a controller without power at n-1,
// would each leave one controller offline at the end of a run, the same
// picture as the other, so neither is ever dealt. One offline controller
// with online controllers past it is always a controller without power,
// and an offline stretch of two or more that runs to the end of the run
// is always a break. Level 2 never puts a fault on an IP run.
//
// A CALL HOLDS A LIST OF FAULTS. In this part the list is always exactly
// one fault long and every rule reads faults[0]. The list is there so a
// later level with two faults on one call changes no exported shape. How
// two faults on one call combine is written nowhere, on purpose, and the
// engine throws on a call whose list is not exactly one fault long.
//
// A SHIFT is six calls dealt from one seed. DECKS holds the six cards of
// each level. newShift() shuffles them with five draws, then takes two
// draws a card, used or not: 17 draws a shift, in a fixed order. Two loops
// repair a clash (a repeated `at` at Level 1, a trunk already used by the
// same kind at Level 2), and both really run. deals(level) is DERIVED from
// DECKS and is never a second hand-written list: 34 faults at Level 1,
// 109 at Level 2. LEVELS is the level table: each row's title, button,
// names, chip, evidence, intro and rules, every string exact.
//
// ── THE EVIDENCE ─────────────────────────────────────────────────────
// The owner's rule: "everything should be honest, just not the whole
// picture." The model makes both halves of that checkable by a test.
//
//   list, addresses   what the supervisor reports about every controller,
//                     and the address on each one.
//   print             a drawing of one or more runs, as drawn in some
//                     era. A station is a device id, 'END' (the run's open
//                     end) or { open: text } (the drawing stops here and
//                     says so).
//   quote             something a person in the made-up building said,
//                     with what it asserts.
//
// For a run on net N of a print drawn in era e, the TRUE SEQUENCE is the
// head, then routeAt(N, e), then the head again when N is a ring.
//   honest    every device id in the stations is in the true sequence,
//             every two device ids next to each other in the stations are
//             next to each other in the true sequence, and an 'END' comes
//             straight after the true sequence's last controller. An open
//             marker claims nothing.
//   complete  honest, drawn in an era at or after each run's net's `era`,
//             and each run's stations are exactly the true sequence (plus
//             'END' for a chain).
// No level may offer a print that is not honest. Levels 1 and 2 offer
// only complete ones. 'orig-b' and 'retro-b' are honest and not complete,
// and no level offers them: they are here to prove the model on real
// routes. A quote holds when each of its sameEra lists names controllers
// with one `added` value.
//
// WHAT THE MODEL LEAVES OUT, on purpose: a real trunk can carry more than
// one fault at once, and a real break also leaves the still-connected
// section without the terminator that sat at the far end. Neither is
// modelled. Nothing electrical is beyond "has power" and "has no power":
// no meter, no reading. Every sentence about how a network behaves comes
// from the owner's own words or from a lesson already on the site, and is
// said as this made-up building's rule. Do not add one.
//
// ── API (window.NetworkIsolation) ────────────────────────────────────
//
//   Data (deep-frozen)
//     BUILDING     the building above
//     LEVELS       the level table, Levels 1 and 2
//     OPENING      { 1: 36, 2: 291 }, the seed each level opens on
//
//   Generators, copied by hand from the lesson's engine
//     rng(seed)       → function () → number in [0, 1). mulberry32.
//     splitsFor(n)    → the smallest k with 2^k >= n
//
//   The building and its evidence
//     routeAt(netId, era)        → controller ids, head end first
//     printHonest(printOrId)     → boolean
//     printComplete(printOrId)   → boolean
//     quoteHolds(quoteOrId)      → boolean
//     printText(printId)         → the drawing read out in order, for a
//                                  reader who cannot see it
//     notes(levelId, printIds)   → strings, what each print does at the
//                                  riser on that level
//     listText(ids)              → ids as a list inside a sentence:
//                                  '209 to 207 and 201 to 206'
//
//   Faults, deals and shifts
//     deals(level)               → every fault the level can deal (specs)
//     newShift(level, seed)      → shift. The same arguments always give
//                                  deep-equal shifts. seed is read as an
//                                  unsigned 32-bit value.
//     nextShift(level, seed, prev) → newShift(level, seed) when prev is
//                                  null. Otherwise steps the seed by one,
//                                  up to 64 times, while the first fault
//                                  equals prev's first fault. The shift it
//                                  returns carries the seed it was really
//                                  dealt from.
//     shiftFrom(level, calls)    → shift with chosen faults, one list a
//                                  call, each fault one deals(level)
//                                  holds. Its seed is null. (specs)
//     truth(shift)               → the call in play's list of faults
//                                  (specs)
//
//   A shift is plain data:
//     { level, seed, index (the call in play),
//       calls: [ { faults: [fault], named, wrong, stops, splits, idle,
//                  stopped, split, lastSplit, suspects, solved, found,
//                  last } ] }
//
//   Still to come in this file, from the build spec's later steps (the
//   step that adds the last of them removes this paragraph): NAMES,
//   view, describe, name, act, nextCall, againText, read and player.
//
// Consumers: simulators/network-fault-isolation.html (a hidden page).
// Tests: tests/network-isolation-engine.spec.js (pure-Node vm loader).
// ──────────────────────────────────────────────────────────────────────

'use strict';

const NetworkIsolation = (function () {
    'use strict';

    function deepFreeze(o) {
        Object.keys(o).forEach((k) => {
            const v = o[k];
            if (v && typeof v === 'object' && !Object.isFrozen(v)) deepFreeze(v);
        });
        return Object.freeze(o);
    }

    // ── The building ─────────────────────────────────────────────────
    const BUILDING = deepFreeze({
        eras: [
            { id: 1, name: 'Original build' },
            { id: 2, name: 'East wing job' },
        ],
        // top to bottom: the order of tabs, bands and lists
        levels: [
            { id: 'R',  name: 'Roof',     lower: 'the roof' },
            { id: 'F3', name: 'Floor 3',  lower: 'floor 3' },
            { id: 'F2', name: 'Floor 2',  lower: 'floor 2' },
            { id: 'F1', name: 'Floor 1',  lower: 'floor 1' },
            { id: 'B',  name: 'Basement', lower: 'the basement' },
        ],
        heads: [
            { id: 'ROUTER', kind: 'router', level: 'F1', label: 'Router', short: 'the router', cap: 'The router', detail: 'trunks A, B and C' },
            { id: 'SWITCH', kind: 'switch', level: 'R',  label: 'Switch', short: 'the switch', cap: 'The switch', detail: 'the IP runs' },
        ],
        // port order. This is the order the walker works in.
        nets: [
            { id: 'A',   kind: 'mstp', topology: 'chain', head: 'ROUTER', title: 'Trunk A',  name: 'Trunk A',      wire: 'trunk', era: 1,
              route: ['112', '111', '110', '109', '108', '107', '307', '308', '309', '310', '311', '312'], history: {} },
            { id: 'B',   kind: 'mstp', topology: 'chain', head: 'ROUTER', title: 'Trunk B',  name: 'Trunk B',      wire: 'trunk', era: 2,
              route: ['101', '102', '103', '104', '105', '106', 'B-1', 'B-2',
                      '212', '211', '210', '209', '208', '207', '201', '202', '203', '204', '205', '206'],
              history: { 1: ['101', '102', '103', '104', '105', '106', '201', '202', '203', '204', '205', '206'] } },
            { id: 'C',   kind: 'mstp', topology: 'chain', head: 'ROUTER', title: 'Trunk C',  name: 'Trunk C',      wire: 'trunk', era: 1,
              route: ['301', '302', '303', '304', '305', '306'], history: {} },
            { id: 'IPC', kind: 'ip',   topology: 'chain', head: 'SWITCH', title: 'IP chain', name: 'the IP chain', wire: 'cable', era: 1,
              route: ['RTU-1', 'RTU-2', 'RTU-3', 'RTU-4'], history: {} },
            { id: 'IPR', kind: 'ip',   topology: 'ring',  head: 'SWITCH', title: 'IP ring',  name: 'the IP ring',  wire: 'cable', era: 1,
              route: ['AHU-1', 'AHU-2', 'AHU-3', 'AHU-4'], history: {} },
        ],
        // building order: levels top to bottom, then the order shown. This
        // is the order of view().devices, of the lists and of the buttons
        // in the page. It is deliberately not wire order.
        controllers: [
            { id: 'RTU-1', net: 'IPC', level: 'R',  wing: 'W', row: 'N', col: 0, kind: 'unit',  label: 'RTU-1',     short: 'RTU-1', address: '10.0.9.11', tag: '.11',    added: 1 },
            { id: 'RTU-2', net: 'IPC', level: 'R',  wing: 'W', row: 'N', col: 1, kind: 'unit',  label: 'RTU-2',     short: 'RTU-2', address: '10.0.9.12', tag: '.12',    added: 1 },
            { id: 'RTU-3', net: 'IPC', level: 'R',  wing: 'W', row: 'S', col: 1, kind: 'unit',  label: 'RTU-3',     short: 'RTU-3', address: '10.0.9.13', tag: '.13',    added: 1 },
            { id: 'RTU-4', net: 'IPC', level: 'R',  wing: 'W', row: 'S', col: 0, kind: 'unit',  label: 'RTU-4',     short: 'RTU-4', address: '10.0.9.14', tag: '.14',    added: 1 },
            { id: 'AHU-1', net: 'IPR', level: 'R',  wing: 'E', row: 'N', col: 0, kind: 'unit',  label: 'AHU-1',     short: 'AHU-1', address: '10.0.9.21', tag: '.21',    added: 1 },
            { id: 'AHU-2', net: 'IPR', level: 'R',  wing: 'E', row: 'N', col: 1, kind: 'unit',  label: 'AHU-2',     short: 'AHU-2', address: '10.0.9.22', tag: '.22',    added: 1 },
            { id: 'AHU-3', net: 'IPR', level: 'R',  wing: 'E', row: 'S', col: 1, kind: 'unit',  label: 'AHU-3',     short: 'AHU-3', address: '10.0.9.23', tag: '.23',    added: 1 },
            { id: 'AHU-4', net: 'IPR', level: 'R',  wing: 'E', row: 'S', col: 0, kind: 'unit',  label: 'AHU-4',     short: 'AHU-4', address: '10.0.9.24', tag: '.24',    added: 1 },
            { id: '301',   net: 'C',   level: 'F3', wing: 'W', row: 'N', col: 0, kind: 'room',  label: 'Room 301',  short: '301',   address: 'MAC 1',     tag: 'MAC 1',  added: 1 },
            { id: '302',   net: 'C',   level: 'F3', wing: 'W', row: 'N', col: 1, kind: 'room',  label: 'Room 302',  short: '302',   address: 'MAC 2',     tag: 'MAC 2',  added: 1 },
            { id: '303',   net: 'C',   level: 'F3', wing: 'W', row: 'N', col: 2, kind: 'room',  label: 'Room 303',  short: '303',   address: 'MAC 3',     tag: 'MAC 3',  added: 1 },
            { id: '304',   net: 'C',   level: 'F3', wing: 'W', row: 'S', col: 2, kind: 'room',  label: 'Room 304',  short: '304',   address: 'MAC 4',     tag: 'MAC 4',  added: 1 },
            { id: '305',   net: 'C',   level: 'F3', wing: 'W', row: 'S', col: 1, kind: 'room',  label: 'Room 305',  short: '305',   address: 'MAC 5',     tag: 'MAC 5',  added: 1 },
            { id: '306',   net: 'C',   level: 'F3', wing: 'W', row: 'S', col: 0, kind: 'room',  label: 'Room 306',  short: '306',   address: 'MAC 6',     tag: 'MAC 6',  added: 1 },
            { id: '307',   net: 'A',   level: 'F3', wing: 'E', row: 'N', col: 0, kind: 'room',  label: 'Room 307',  short: '307',   address: 'MAC 7',     tag: 'MAC 7',  added: 1 },
            { id: '308',   net: 'A',   level: 'F3', wing: 'E', row: 'N', col: 1, kind: 'room',  label: 'Room 308',  short: '308',   address: 'MAC 8',     tag: 'MAC 8',  added: 1 },
            { id: '309',   net: 'A',   level: 'F3', wing: 'E', row: 'N', col: 2, kind: 'room',  label: 'Room 309',  short: '309',   address: 'MAC 9',     tag: 'MAC 9',  added: 1 },
            { id: '310',   net: 'A',   level: 'F3', wing: 'E', row: 'S', col: 2, kind: 'room',  label: 'Room 310',  short: '310',   address: 'MAC 10',    tag: 'MAC 10', added: 1 },
            { id: '311',   net: 'A',   level: 'F3', wing: 'E', row: 'S', col: 1, kind: 'room',  label: 'Room 311',  short: '311',   address: 'MAC 11',    tag: 'MAC 11', added: 1 },
            { id: '312',   net: 'A',   level: 'F3', wing: 'E', row: 'S', col: 0, kind: 'room',  label: 'Room 312',  short: '312',   address: 'MAC 12',    tag: 'MAC 12', added: 1 },
            { id: '201',   net: 'B',   level: 'F2', wing: 'W', row: 'N', col: 0, kind: 'room',  label: 'Room 201',  short: '201',   address: 'MAC 7',     tag: 'MAC 7',  added: 1 },
            { id: '202',   net: 'B',   level: 'F2', wing: 'W', row: 'N', col: 1, kind: 'room',  label: 'Room 202',  short: '202',   address: 'MAC 8',     tag: 'MAC 8',  added: 1 },
            { id: '203',   net: 'B',   level: 'F2', wing: 'W', row: 'N', col: 2, kind: 'room',  label: 'Room 203',  short: '203',   address: 'MAC 9',     tag: 'MAC 9',  added: 1 },
            { id: '204',   net: 'B',   level: 'F2', wing: 'W', row: 'S', col: 2, kind: 'room',  label: 'Room 204',  short: '204',   address: 'MAC 10',    tag: 'MAC 10', added: 1 },
            { id: '205',   net: 'B',   level: 'F2', wing: 'W', row: 'S', col: 1, kind: 'room',  label: 'Room 205',  short: '205',   address: 'MAC 11',    tag: 'MAC 11', added: 1 },
            { id: '206',   net: 'B',   level: 'F2', wing: 'W', row: 'S', col: 0, kind: 'room',  label: 'Room 206',  short: '206',   address: 'MAC 12',    tag: 'MAC 12', added: 1 },
            { id: '207',   net: 'B',   level: 'F2', wing: 'E', row: 'N', col: 0, kind: 'room',  label: 'Room 207',  short: '207',   address: 'MAC 13',    tag: 'MAC 13', added: 2 },
            { id: '208',   net: 'B',   level: 'F2', wing: 'E', row: 'N', col: 1, kind: 'room',  label: 'Room 208',  short: '208',   address: 'MAC 14',    tag: 'MAC 14', added: 2 },
            { id: '209',   net: 'B',   level: 'F2', wing: 'E', row: 'N', col: 2, kind: 'room',  label: 'Room 209',  short: '209',   address: 'MAC 15',    tag: 'MAC 15', added: 2 },
            { id: '210',   net: 'B',   level: 'F2', wing: 'E', row: 'S', col: 2, kind: 'room',  label: 'Room 210',  short: '210',   address: 'MAC 16',    tag: 'MAC 16', added: 2 },
            { id: '211',   net: 'B',   level: 'F2', wing: 'E', row: 'S', col: 1, kind: 'room',  label: 'Room 211',  short: '211',   address: 'MAC 17',    tag: 'MAC 17', added: 2 },
            { id: '212',   net: 'B',   level: 'F2', wing: 'E', row: 'S', col: 0, kind: 'room',  label: 'Room 212',  short: '212',   address: 'MAC 18',    tag: 'MAC 18', added: 2 },
            { id: '101',   net: 'B',   level: 'F1', wing: 'W', row: 'N', col: 0, kind: 'room',  label: 'Room 101',  short: '101',   address: 'MAC 1',     tag: 'MAC 1',  added: 1 },
            { id: '102',   net: 'B',   level: 'F1', wing: 'W', row: 'N', col: 1, kind: 'room',  label: 'Room 102',  short: '102',   address: 'MAC 2',     tag: 'MAC 2',  added: 1 },
            { id: '103',   net: 'B',   level: 'F1', wing: 'W', row: 'N', col: 2, kind: 'room',  label: 'Room 103',  short: '103',   address: 'MAC 3',     tag: 'MAC 3',  added: 1 },
            { id: '104',   net: 'B',   level: 'F1', wing: 'W', row: 'S', col: 2, kind: 'room',  label: 'Room 104',  short: '104',   address: 'MAC 4',     tag: 'MAC 4',  added: 1 },
            { id: '105',   net: 'B',   level: 'F1', wing: 'W', row: 'S', col: 1, kind: 'room',  label: 'Room 105',  short: '105',   address: 'MAC 5',     tag: 'MAC 5',  added: 1 },
            { id: '106',   net: 'B',   level: 'F1', wing: 'W', row: 'S', col: 0, kind: 'room',  label: 'Room 106',  short: '106',   address: 'MAC 6',     tag: 'MAC 6',  added: 1 },
            { id: '107',   net: 'A',   level: 'F1', wing: 'E', row: 'N', col: 0, kind: 'room',  label: 'Room 107',  short: '107',   address: 'MAC 6',     tag: 'MAC 6',  added: 1 },
            { id: '108',   net: 'A',   level: 'F1', wing: 'E', row: 'N', col: 1, kind: 'room',  label: 'Room 108',  short: '108',   address: 'MAC 5',     tag: 'MAC 5',  added: 1 },
            { id: '109',   net: 'A',   level: 'F1', wing: 'E', row: 'N', col: 2, kind: 'room',  label: 'Room 109',  short: '109',   address: 'MAC 4',     tag: 'MAC 4',  added: 1 },
            { id: '110',   net: 'A',   level: 'F1', wing: 'E', row: 'S', col: 2, kind: 'room',  label: 'Room 110',  short: '110',   address: 'MAC 3',     tag: 'MAC 3',  added: 1 },
            { id: '111',   net: 'A',   level: 'F1', wing: 'E', row: 'S', col: 1, kind: 'room',  label: 'Room 111',  short: '111',   address: 'MAC 2',     tag: 'MAC 2',  added: 1 },
            { id: '112',   net: 'A',   level: 'F1', wing: 'E', row: 'S', col: 0, kind: 'room',  label: 'Room 112',  short: '112',   address: 'MAC 1',     tag: 'MAC 1',  added: 1 },
            { id: 'B-1',   net: 'B',   level: 'B',  wing: 'W', row: 'S', col: 0, kind: 'panel', label: 'Panel B-1', short: 'B-1',   address: 'MAC 30',    tag: 'MAC 30', added: 2 },
            { id: 'B-2',   net: 'B',   level: 'B',  wing: 'E', row: 'S', col: 0, kind: 'panel', label: 'Panel B-2', short: 'B-2',   address: 'MAC 31',    tag: 'MAC 31', added: 2 },
        ],
        // A station is a device id, 'END' (the run's open end) or
        // { open: text } (the drawing stops here and says so).
        prints: {
            'asbuilt-a': { title: 'Trunk A drawing', legend: 'Trunk A, as built', style: 'a', drawnIn: 1,
                runs: [{ net: 'A', stations: ['ROUTER', '112', '111', '110', '109', '108', '107',
                                              '307', '308', '309', '310', '311', '312', 'END'] }] },
            'asbuilt-b': { title: 'Trunk B drawing', legend: 'Trunk B, as built after the east wing job', style: 'b', drawnIn: 2,
                runs: [{ net: 'B', stations: ['ROUTER', '101', '102', '103', '104', '105', '106', 'B-1', 'B-2',
                                              '212', '211', '210', '209', '208', '207',
                                              '201', '202', '203', '204', '205', '206', 'END'] }] },
            'asbuilt-c': { title: 'Trunk C drawing', legend: 'Trunk C, as built', style: 'c', drawnIn: 1,
                runs: [{ net: 'C', stations: ['ROUTER', '301', '302', '303', '304', '305', '306', 'END'] }] },
            'ip':        { title: 'IP drawing', legend: 'IP chain and IP ring, as built', style: 'ip', drawnIn: 1,
                runs: [{ net: 'IPC', stations: ['SWITCH', 'RTU-1', 'RTU-2', 'RTU-3', 'RTU-4', 'END'] },
                       { net: 'IPR', stations: ['SWITCH', 'AHU-1', 'AHU-2', 'AHU-3', 'AHU-4', 'SWITCH'] }] },
            // Not offered by Levels 1 and 2. They are here to prove the
            // honesty model on real routes.
            'orig-b':    { title: 'Original drawing', legend: 'Original controls drawing (before the east wing job)', style: 'orig', drawnIn: 1,
                runs: [{ net: 'B', stations: ['ROUTER', '101', '102', '103', '104', '105', '106',
                                              '201', '202', '203', '204', '205', '206', 'END'] }] },
            'retro-b':   { title: 'Retrofit sketch', legend: 'Retrofit sketch (east wing and boiler room)', style: 'retro', drawnIn: 2,
                runs: [{ net: 'B', stations: [{ open: 'from existing trunk' }, 'B-1', 'B-2',
                                              '212', '211', '210', '209', '208', '207', { open: 'to existing trunk' }] }] },
        },
        quotes: {
            'owner-east-wing': {
                who: 'Building owner',
                text: 'The east wing boxes went in the same winter as the new boilers. Same crew did both.',
                asserts: [{ sameEra: ['207', '208', '209', '210', '211', '212', 'B-1', 'B-2'] }],
            },
        },
    });

    // ── Lookups ──────────────────────────────────────────────────────
    const NET = {};
    BUILDING.nets.forEach((n) => { NET[n.id] = n; });
    const DEVICE = {};
    BUILDING.heads.forEach((h) => { DEVICE[h.id] = h; });
    BUILDING.controllers.forEach((c) => { DEVICE[c.id] = c; });
    const LEVEL_INDEX = {};
    BUILDING.levels.forEach((l, i) => { LEVEL_INDEX[l.id] = i; });
    const ERA_IDS = BUILDING.eras.map((e) => e.id);

    function netOf(netId) {
        if (typeof netId !== 'string' || !Object.prototype.hasOwnProperty.call(NET, netId)) {
            throw new Error('NetworkIsolation: no net ' + String(netId) + ' in this building');
        }
        return NET[netId];
    }

    function deviceOf(deviceId) {
        if (typeof deviceId !== 'string' || !Object.prototype.hasOwnProperty.call(DEVICE, deviceId)) {
            throw new Error('NetworkIsolation: no device ' + String(deviceId) + ' in this building');
        }
        return DEVICE[deviceId];
    }

    function isHead(device) { return device.kind === 'router' || device.kind === 'switch'; }

    function controllerOf(id) {
        const d = deviceOf(id);
        if (isHead(d)) throw new Error('NetworkIsolation: ' + id + ' is a head, not a controller');
        return d;
    }

    function buildingLevel(levelId) {
        if (typeof levelId !== 'string' || !Object.prototype.hasOwnProperty.call(LEVEL_INDEX, levelId)) {
            throw new Error('NetworkIsolation: no level ' + String(levelId) + ' in this building');
        }
        return BUILDING.levels[LEVEL_INDEX[levelId]];
    }

    // The route of a net in an era: history[era] where the route then
    // differed from the route now, otherwise the route now.
    function routeAt(netId, era) {
        const net = netOf(netId);
        if (ERA_IDS.indexOf(era) === -1) {
            throw new Error('NetworkIsolation: no era ' + String(era) + ' in this building');
        }
        const then = net.history[era];
        return (then || net.route).slice();
    }

    // The route as it stands now, which is what Levels 1 and 2 play.
    function routeOf(netId) { return netOf(netId).route; }

    // ── Generators, copied by hand from the lesson's engine ──────────
    // Yes/no answers needed to tell n cases apart: the smallest k with
    // 2^k >= n. Counted with integers so 16 is exactly 4.
    function splitsFor(n) {
        let k = 0;
        let span = 1;
        while (span < n) { span *= 2; k += 1; }
        return k;
    }

    // mulberry32 — a small seeded generator, enough to deal a shift.
    function rng(seed) {
        let a = seed >>> 0;
        return function () {
            a = (a + 0x6D2B79F5) >>> 0;
            let t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    // ── The level table ──────────────────────────────────────────────
    // The strings are exact. The engine spec deep-compares rules and
    // intro with the build spec's listing.
    const LEVELS = deepFreeze([
        { id: 1, title: 'Which network', button: 'Level 1 · Which network',
          names: [],
          chip: 'Offline',
          evidence: ['list', 'addresses', 'asbuilt-a', 'asbuilt-b', 'asbuilt-c', 'ip'],
          intro: 'Six calls. On each one, one cable in this made-up building has a break in it. ' +
                 'The list says which controllers are offline. The drawings say which network they are on.',
          rules: [
              'The list is what the supervisor in this made-up building reports for each controller: online or offline. ' +
                  'The router and the switch are not on the list.',
              'Every network has a drawing of its route, and on this level every drawing is complete and right. ' +
                  'Switch a drawing on to see its line.',
              'In this building a break takes every controller past it on its run offline, and none before it.',
              'A stop is one trip to one controller, or to the router or the switch. ' +
                  'It shows the trunk or cable on both sides as far as the next device each way: ' +
                  'live (tied to the router or the switch), dead (cut off from it) or broken. ' +
                  'A stop finds the break when the break is on either side. ' +
                  'At an offline controller it also says whether the controller has power.',
              'Looking is free. A stop at a new spot costs one move.',
          ] },
        { id: 2, title: 'Name it first', button: 'Level 2 · Name it first',
          names: ['break', 'unpowered', 'talker', 'router'],
          chip: 'Offline and flaky',
          evidence: ['list', 'addresses', 'asbuilt-a', 'asbuilt-b', 'asbuilt-c', 'ip'],
          intro: 'Six calls, and not all of them are breaks. One thing is wrong on each call, and it is one of four things. ' +
                 'Name it from the list before you go anywhere. A wrong name costs a move.',
          rules: [
              'The list is what the supervisor in this made-up building reports for each controller: online, offline or flaky. ' +
                  'Flaky means dropping offline and coming back. The router and the switch are not on the list.',
              'Every network has a drawing of its route, and on this level every drawing is complete and right. ' +
                  'Switch a drawing on to see its line.',
              'One of four things is wrong on a call: a break in a cable, one controller without power, ' +
                  'a controller transmitting when it should not (the troublemaker), or the router without power. ' +
                  'Name it from the list first. The right name is free and a wrong name costs one move.',
              'In this building a break takes every controller past it on its trunk offline, and none before it. ' +
                  'A controller without power passes the trunk through, so only that controller is offline.',
              'In this building a troublemaker makes every controller on its trunk flaky and takes none offline. ' +
                  'Every trunk starts at the router, and with the router without power the trunks are offline and the IP runs are online.',
              'For a break, a controller without power or the router, you make stops. ' +
                  'A stop is one trip to one controller, or to the router or the switch. ' +
                  'It shows the trunk on both sides as far as the next device each way: ' +
                  'live (tied to the router or the switch), dead (cut off from it) or broken. ' +
                  'It finds a break on either side, and at an offline controller it says whether the controller has power.',
              'For a troublemaker you split its trunk. A split past a controller leaves that controller and everything ' +
                  'nearer the router connected, and cuts off everything past it. Only one split is open at a time. ' +
                  'A new one joins the trunk again and splits it at the new spot.',
              'The list then shows whether the connected part is stable or flaky. Stable means the troublemaker is in the part cut off. ' +
                  'Flaky means it is in the connected part. Keep splitting until one controller is left.',
              'Looking is free. A stop at a new spot costs one move. A split costs one move unless it repeats the last one.',
          ] },
    ]);

    // The seed each level opens on. Chosen, not drawn: Level 1 opens on
    // the break between 210 and 209 on Trunk B, and Level 2 on room 103
    // without power. Pinned by the engine spec.
    const OPENING = deepFreeze({ 1: 36, 2: 291 });

    function levelRow(level) {
        for (let i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === level) return LEVELS[i];
        throw new Error('NetworkIsolation: no level ' + String(level) + ' in this game');
    }

    // ── Words for lists of ids ───────────────────────────────────────
    // An id's number is the digits at its end, and its stem is the text
    // before them: 'RTU-2' is stem 'RTU-' and number 2, '209' is stem ''
    // and number 209. 'ROUTER' has no number and is never part of a run.
    function idParts(id) {
        const m = /^(.*?)(\d+)$/.exec(String(id));
        return m ? { stem: m[1], num: Number(m[2]) } : null;
    }

    // +1 or -1 when b follows a in a run, 0 when it does not.
    function stepBetween(a, b) {
        const pa = idParts(a);
        const pb = idParts(b);
        if (!pa || !pb || pa.stem !== pb.stem) return 0;
        const d = pb.num - pa.num;
        return d === 1 || d === -1 ? d : 0;
    }

    // Controller ids, in the order given, as pieces: maximal runs that go
    // one way by one, a run of three or more as '{first} to {last}', a
    // shorter run as its single ids.
    function runs(ids) {
        const pieces = [];
        let i = 0;
        while (i < ids.length) {
            let j = i;
            const dir = i + 1 < ids.length ? stepBetween(ids[i], ids[i + 1]) : 0;
            if (dir !== 0) {
                j = i + 1;
                while (j + 1 < ids.length && stepBetween(ids[j], ids[j + 1]) === dir) j += 1;
            }
            if (j - i + 1 >= 3) {
                pieces.push(ids[i] + ' to ' + ids[j]);
            } else {
                for (let k = i; k <= j; k++) pieces.push(String(ids[k]));
            }
            i = j + 1;
        }
        return pieces;
    }

    // The pieces of runs() joined for a sentence: commas and a final ' and '.
    function listText(ids) {
        if (!Array.isArray(ids)) throw new Error('NetworkIsolation: listText takes an array of ids, not ' + String(ids));
        const pieces = runs(ids);
        if (pieces.length <= 1) return pieces.join('');
        return pieces.slice(0, -1).join(', ') + ' and ' + pieces[pieces.length - 1];
    }

    // ── Evidence: prints and quotes ──────────────────────────────────
    function resolvePrint(printOrId) {
        if (typeof printOrId === 'string') {
            if (!Object.prototype.hasOwnProperty.call(BUILDING.prints, printOrId)) {
                throw new Error('NetworkIsolation: no print ' + printOrId + ' in this building');
            }
            return BUILDING.prints[printOrId];
        }
        if (!printOrId || typeof printOrId !== 'object' || !Array.isArray(printOrId.runs) || printOrId.runs.length === 0) {
            throw new Error('NetworkIsolation: not a print: ' + String(printOrId));
        }
        return printOrId;
    }

    function resolveQuote(quoteOrId) {
        if (typeof quoteOrId === 'string') {
            if (!Object.prototype.hasOwnProperty.call(BUILDING.quotes, quoteOrId)) {
                throw new Error('NetworkIsolation: no quote ' + quoteOrId + ' in this building');
            }
            return BUILDING.quotes[quoteOrId];
        }
        if (!quoteOrId || typeof quoteOrId !== 'object' || !Array.isArray(quoteOrId.asserts)) {
            throw new Error('NetworkIsolation: not a quote: ' + String(quoteOrId));
        }
        return quoteOrId;
    }

    function isOpenMarker(station) {
        return !!station && typeof station === 'object' && typeof station.open === 'string';
    }

    // A device station is any string but 'END'.
    function isDeviceStation(station) {
        if (station === 'END' || isOpenMarker(station)) return false;
        if (typeof station !== 'string') {
            throw new Error('NetworkIsolation: not a station: ' + String(station));
        }
        return true;
    }

    // The head, routeAt(net, era), and the head again on a ring.
    function trueSequence(netId, era) {
        const net = netOf(netId);
        const seq = [net.head].concat(routeAt(netId, era));
        if (net.topology === 'ring') seq.push(net.head);
        return seq;
    }

    function nextToEachOther(seq, a, b) {
        for (let j = 0; j + 1 < seq.length; j++) {
            if ((seq[j] === a && seq[j + 1] === b) || (seq[j] === b && seq[j + 1] === a)) return true;
        }
        return false;
    }

    function runHonest(run, era) {
        const seq = trueSequence(run.net, era);
        const route = routeAt(run.net, era);
        const lastController = route[route.length - 1];
        const st = run.stations;
        for (let k = 0; k < st.length; k++) {
            const s = st[k];
            if (!isDeviceStation(s)) {
                if (s === 'END' && (k === 0 || st[k - 1] !== lastController)) return false;
                continue;
            }
            if (seq.indexOf(s) === -1) return false;
            const after = st[k + 1];
            if (k + 1 < st.length && isDeviceStation(after) && !nextToEachOther(seq, s, after)) return false;
        }
        return true;
    }

    function printHonest(printOrId) {
        const p = resolvePrint(printOrId);
        return p.runs.every((run) => runHonest(run, p.drawnIn));
    }

    function printComplete(printOrId) {
        const p = resolvePrint(printOrId);
        if (!printHonest(p)) return false;
        return p.runs.every((run) => {
            const net = netOf(run.net);
            if (p.drawnIn < net.era) return false;
            const want = trueSequence(run.net, p.drawnIn);
            if (net.topology === 'chain') want.push('END');
            return run.stations.length === want.length &&
                run.stations.every((s, k) => s === want[k]);
        });
    }

    function quoteHolds(quoteOrId) {
        const q = resolveQuote(quoteOrId);
        return q.asserts.every((a) => {
            if (!a || !Array.isArray(a.sameEra)) {
                throw new Error('NetworkIsolation: a quote asserts nothing this engine can check: ' + JSON.stringify(a));
            }
            const eras = a.sameEra.map((id) => controllerOf(id).added);
            return eras.every((e) => e === eras[0]);
        });
    }

    function riserWay(fromLevel, toLevel) {
        return LEVEL_INDEX[toLevel] < LEVEL_INDEX[fromLevel] ? 'up' : 'down';
    }

    // One run's pieces, for printText. A head reads as its short, and a
    // head after the first station (a ring's closing head) as 'back to'
    // its short. Controllers that follow one another on one level go
    // through runs(). A riser piece sits between two neighbouring device
    // stations on different levels, and never next to 'END' or an open
    // marker, which have no level.
    function runPieces(run) {
        const pieces = [];
        let group = [];
        let prev = null;
        const flush = () => {
            if (group.length) runs(group).forEach((piece) => pieces.push(piece));
            group = [];
        };
        run.stations.forEach((s, k) => {
            if (!isDeviceStation(s)) {
                flush();
                pieces.push(s === 'END' ? 'end of run' : s.open);
                prev = null;
                return;
            }
            const d = deviceOf(s);
            if (prev && prev.level !== d.level) {
                flush();
                pieces.push(riserWay(prev.level, d.level) + ' the riser to ' + buildingLevel(d.level).lower);
            }
            if (isHead(d)) {
                flush();
                pieces.push(k === 0 ? d.short : 'back to ' + d.short);
            } else {
                group.push(s);
            }
            prev = d;
        });
        flush();
        return pieces;
    }

    // The drawing read out in order, for a reader who cannot see it. It
    // gives exactly what the line gives and no more. No 'and' anywhere.
    function printText(printId) {
        const p = resolvePrint(printId);
        return p.runs.map((run, i) =>
            (i === 0 ? p.title + ': ' : ' Then ') + runPieces(run).join(', ') + '.').join('');
    }

    // The riser crossings of one run, in route order: each pair of
    // neighbouring device stations on different levels.
    function crossings(run) {
        const out = [];
        const st = run.stations;
        for (let k = 0; k + 1 < st.length; k++) {
            if (!isDeviceStation(st[k]) || !isDeviceStation(st[k + 1])) continue;
            const from = deviceOf(st[k]).level;
            const to = deviceOf(st[k + 1]).level;
            if (from !== to) out.push({ from: from, to: to });
        }
        return out;
    }

    function strictlyBetween(levelId, a, b) {
        const x = LEVEL_INDEX[levelId];
        return x > Math.min(LEVEL_INDEX[a], LEVEL_INDEX[b]) && x < Math.max(LEVEL_INDEX[a], LEVEL_INDEX[b]);
    }

    // What each named print does at the riser on the open level: one
    // string per fact, in the order of printIds, then runs, then route
    // order. A run on the level with no riser crossing adds nothing. A
    // print with nothing on the level and nothing passing through it says
    // so once.
    function notes(levelId, printIds) {
        buildingLevel(levelId);
        if (!Array.isArray(printIds)) throw new Error('NetworkIsolation: notes takes an array of print ids, not ' + String(printIds));
        const out = [];
        printIds.forEach((printId) => {
            const p = resolvePrint(printId);
            const facts = [];
            let touches = false;
            p.runs.forEach((run) => {
                const here = run.stations.some((s) => isDeviceStation(s) && deviceOf(s).level === levelId);
                let passes = false;
                const runFacts = [];
                crossings(run).forEach((c) => {
                    const way = riserWay(c.from, c.to);
                    if (c.from === levelId) {
                        runFacts.push(p.title + ': goes ' + way + ' the riser to ' + buildingLevel(c.to).lower + '.');
                    } else if (c.to === levelId) {
                        runFacts.push(p.title + ': comes ' + way + ' the riser from ' + buildingLevel(c.from).lower + '.');
                    } else if (strictlyBetween(levelId, c.from, c.to)) {
                        passes = true;
                        if (here) {
                            runFacts.push(p.title + ': also passes ' + way + ' the riser here, from ' +
                                buildingLevel(c.from).lower + ' to ' + buildingLevel(c.to).lower + '.');
                        }
                    }
                });
                if (!here && passes) runFacts.push(p.title + ': only passes through the riser on this level.');
                if (here || passes) touches = true;
                runFacts.forEach((f) => { if (facts.indexOf(f) === -1) facts.push(f); });
            });
            if (!touches) facts.push(p.title + ': nothing on this level.');
            facts.forEach((f) => out.push(f));
        });
        return out;
    }

    // ── Faults, deals and shifts ─────────────────────────────────────
    const TRUNKS = ['A', 'B', 'C'];
    const DECKS = {
        1: [{ kind: 'break', net: 'A' }, { kind: 'break', net: 'A' }, { kind: 'break', net: 'B' },
            { kind: 'break', net: 'B' }, { kind: 'break', net: 'C' }, { kind: 'break', net: 'IPC' }],
        2: [{ kind: 'break', net: 'trunk' }, { kind: 'break', net: 'trunk' }, { kind: 'trunk-dark', net: 'trunk' },
            { kind: 'unpowered', net: 'trunk' }, { kind: 'talker', net: 'trunk' }, { kind: 'router', net: null }],
    };
    function range(kind, net) {                 // inclusive [lo, hi], or null
        if (kind === 'router') return null;
        const n = routeOf(net).length;
        if (kind === 'break') return [1, n - 2];
        if (kind === 'trunk-dark') return [0, 0];
        if (kind === 'unpowered') return [0, n - 2];
        return [0, n - 1];                      // talker
    }
    const sameFault = (a, b) => a.kind === b.kind && a.net === b.net && a.at === b.at;

    // Every fault the level can deal, derived from DECKS: the level's
    // cards in deck order, a card that repeats an earlier one (same kind
    // and net) dropped, a 'trunk' card made three (A, B and C in that
    // order), and each given every `at` in range(kind, net) ascending.
    function deals(level) {
        levelRow(level);
        const out = [];
        const seen = [];
        DECKS[level].forEach((card) => {
            if (seen.some((c) => c.kind === card.kind && c.net === card.net)) return;
            seen.push(card);
            const nets = card.net === 'trunk' ? TRUNKS : [card.net];
            nets.forEach((net) => {
                const rg = range(card.kind, net);
                if (!rg) { out.push({ kind: card.kind, net: net, at: null }); return; }
                for (let at = rg[0]; at <= rg[1]; at++) out.push({ kind: card.kind, net: net, at: at });
            });
        });
        return out;
    }

    function checkCall(call, i) {
        if (!Array.isArray(call)) {
            throw new Error('NetworkIsolation: call ' + (i + 1) + ' is ' + String(call) + ', not a list of faults');
        }
        if (call.length !== 1) {
            throw new Error('NetworkIsolation: call ' + (i + 1) + ' holds ' + call.length +
                ' faults, and a call in this part holds exactly one');
        }
        const f = call[0];
        if (!f || typeof f !== 'object') {
            throw new Error('NetworkIsolation: call ' + (i + 1) + ' holds ' + String(f) + ', not a fault');
        }
    }

    // A shift from one list of faults a call. Internal: newShift and
    // shiftFrom are the two ways in.
    function build(level, calls, seed) {
        const row = levelRow(level);
        if (!Array.isArray(calls) || calls.length === 0) {
            throw new Error('NetworkIsolation: a shift needs one or more calls, not ' + String(calls));
        }
        calls.forEach(checkCall);
        return {
            level: level,
            seed: seed,
            index: 0,
            calls: calls.map((call) => ({
                faults: call.map((f) => ({ kind: f.kind, net: f.net, at: f.at })),
                named: row.names.length === 0,
                wrong: [],
                stops: 0,
                splits: 0,
                idle: 0,
                stopped: [],
                split: null,
                lastSplit: null,
                suspects: null,
                solved: false,
                found: null,
                last: null,
            })),
        };
    }

    // Six calls dealt from one seed. This is exactly the build spec's
    // algorithm, the one its pinned numbers came from: five draws for the
    // shuffle, then two draws a card, used or not.
    function newShift(level, seed) {
        levelRow(level);
        const s = seed >>> 0;
        const next = rng(s);
        const deck = DECKS[level].slice();
        for (let i = deck.length - 1; i >= 1; i--) {         // 5 draws
            const j = Math.floor(next() * (i + 1));
            const t = deck[i]; deck[i] = deck[j]; deck[j] = t;
        }
        const faults = [];
        const used = {};                                      // kind -> trunks already used
        for (const card of deck) {
            const r1 = next();                                // always two draws a card,
            const r2 = next();                                // used or not: 17 draws a shift
            let net = card.net;
            if (card.net === 'trunk') {
                let k = Math.floor(r1 * 3);
                const u = used[card.kind] || (used[card.kind] = []);
                for (let tries = 0; tries < 3 && u.indexOf(TRUNKS[k]) !== -1; tries++) k = (k + 1) % 3;
                net = TRUNKS[k];
                u.push(net);
            }
            const rg = range(card.kind, net);
            let at = rg ? rg[0] + Math.floor(r2 * (rg[1] - rg[0] + 1)) : null;
            if (rg) {
                for (let tries = 0; tries <= rg[1] - rg[0] && faults.some(f => sameFault(f, { kind: card.kind, net, at })); tries++) {
                    at = at === rg[1] ? rg[0] : at + 1;
                }
            }
            faults.push({ kind: card.kind, net, at });
        }
        return build(level, faults.map(f => [f]), s);
    }

    // "New shift" never opens on the call the player just saw first: the
    // seed steps by one, up to 64 times, while the first fault is the same
    // as prev's. The shift returned carries the seed it was really dealt
    // from, so a caller that wants it again uses that seed.
    function nextShift(level, seed, prev) {
        let shift = newShift(level, seed);
        if (prev === null || prev === undefined) return shift;
        const first = prev.calls[0].faults[0];
        for (let step = 0; step < 64 && sameFault(shift.calls[0].faults[0], first); step++) {
            shift = newShift(level, (shift.seed + 1) >>> 0);
        }
        return shift;
    }

    // A shift with chosen faults, for the specs. Each call is a list of
    // exactly one fault, and each fault one deals(level) holds.
    function shiftFrom(level, calls) {
        levelRow(level);
        if (!Array.isArray(calls) || calls.length === 0) {
            throw new Error('NetworkIsolation: shiftFrom needs one or more calls, not ' + String(calls));
        }
        const all = deals(level);
        calls.forEach((call, i) => {
            checkCall(call, i);
            const f = call[0];
            if (!all.some((d) => sameFault(d, f))) {
                throw new Error('NetworkIsolation: level ' + level + ' never deals ' + JSON.stringify(f));
            }
        });
        return build(level, calls, null);
    }

    // The call in play's list of faults, for the specs. A copy, so a spec
    // can never change the shift through it.
    function truth(shift) {
        return shift.calls[shift.index].faults.map((f) => ({ kind: f.kind, net: f.net, at: f.at }));
    }

    return {
        BUILDING: BUILDING,
        LEVELS: LEVELS,
        OPENING: OPENING,
        rng: rng,
        splitsFor: splitsFor,
        routeAt: routeAt,
        printHonest: printHonest,
        printComplete: printComplete,
        quoteHolds: quoteHolds,
        printText: printText,
        notes: notes,
        listText: listText,
        deals: deals,
        newShift: newShift,
        nextShift: nextShift,
        shiftFrom: shiftFrom,
        truth: truth,
    };
})();

if (typeof window !== 'undefined') { window.NetworkIsolation = NetworkIsolation; }
