// ──────────────────────────────────────────────────────────────────────
// network-isolation-engine.js — the rules of the find-the-fault game on
// /simulators/find-a-fault.html: one made-up building with one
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
// page can deal. Every rule lives in this file, and so does every
// sentence the game says but the page's own words, which are not here:
// its intro, the legend's fixed rows, the scope note, its headings and
// the drawings' labels, the readout hints, the "No.", "Yes." and "Maybe."
// before a name, its accessible names and the moves line. The page draws
// what view() returns and passes clicks in.
//
// ── THE MODEL (made up, and the page says so) ────────────────────────
// BUILDING is the whole building as one deep-frozen object:
//
//   levels       top to bottom: Roof R, Floor 3 F3, Floor 2 F2, Floor 1
//                F1, Basement B. Floors 1 to 3 share one plate, a West and
//                an East wing of six rooms either side of a core with one
//                riser. Rooms are numbered the way real corridors are: odd
//                along the north row of a wing and even along the south,
//                counting out from the core (West 01, 03, 05 north and 02,
//                04, 06 south, East 07, 09, 11 north and 08, 10, 12 south).
//                A controller's place is its wing, row and col (col 0
//                nearest the core), never its number.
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
//   controllers  46 rows in building order (levels top to bottom, then
//                west wing before east, then ascending id), which is
//                deliberately not wire order.
//   prints       the drawings, as evidence (below).
//   quotes       things a person in the made-up building said (below).
//
// Two eras. Era 1 is the original build. Era 2 is the east wing job,
// which added rooms 207 to 212 and the two boiler panels and re-routed
// Trunk B. Levels 1 to 3 only ever play the building as it stands now.
// Era 1 exists so an out-of-date drawing can be proven honest. A net's
// `era` is the last era its route changed in, and `history[e]` is its
// route in era e where that differs. routeAt(net, era) reads them.
//
// Addresses repeat across trunks ON PURPOSE: MAC 3 is room 109 on Trunk
// A, room 103 on Trunk B and room 303 on Trunk C. A MAC alone never says
// which trunk, and a room on a drawing does. That is Level 2's whole
// idea. On each trunk a controller's MAC goes up with its room number,
// not along its wire: Trunk A has 107 to 112 as MAC 1 to 6 and 307 to
// 312 as MAC 7 to 12, Trunk B has 101 to 106 as 1 to 6, 201 to 206 as 7
// to 12, 207 to 212 as 13 to 18 and its boiler panels as 30 and 31, and
// Trunk C has 301 to 306 as 1 to 6. Neither the numbers nor the MACs are
// the order on the wire.
//
// What that does and does not do, as measured over the break calls of
// seeds 1 to 2000 at each level (engine spec test 28, "the lowest-number
// habit no longer pays: six list rules are bounded, and what still finds
// the break is pinned"):
//   - The owner found players go first to the lowest number offline,
//     which on the old numbering found the break
//     (docs/audits/2026-10-reentry/rulings.md, section 35). The
//     renumbering takes away what that habit won: the lowest number
//     offline now finds the break on at most 3268 of 12000 break calls
//     (Level 2). Six rules that read numbers off the offline list (its
//     top or bottom, the lowest or highest room, the lowest or highest
//     MAC) are held by the spec to 45% of calls or less at every level.
//   - A seventh rule that reads only the list, the highest room on the
//     lowest floor in the list (a room's floor is its hundreds digit), is
//     not under that bound: it finds the break on 7220 of Level 1's 12000
//     break calls, 5501 of Level 2's 12000 and 2157 of Level 3's 4000.
//   - The highest-numbered room still online on the trunk the list is on
//     finds it on 8481, 6331 and 2812, but it assumes the player knows
//     each room's trunk, which at Levels 2 and 3 only a drawing tells.
//   - The plan itself, read with no number, no MAC and no drawing, shows
//     most breaks: where an online box and an offline box (a room, or one
//     of the roof's units) sit side by side along one side of a wing, or
//     across its far end, the online one is beside the break. That finds
//     it on 10831 of Level 1's break calls, 10759 of Level 2's and 3569
//     of Level 3's. Levels 2 and 3 score exactly as many on the first
//     build (its Levels 1 and 2), and no renumbering can change it. It
//     misses the breaks where the wire goes to another floor or wing, or
//     through the basement (A 6, B 6, B 7, B 8 and B 14), and no others.
// These are left in on purpose and are the owner's to judge. Closing the
// plan reading would take a wire whose neighbours on the plan are not
// neighbours on the wire. Do not tidy any of it. The 10.0.9.x addresses
// are made up for the page and stand for nothing.
//
// The OFFLINE LIST, and every sentence that names a set of controllers
// (listText), runs in ROOM ORDER: rooms by ascending number, then the
// rooftop units, air handlers and boiler panels in building order. A
// sentence that gives the wire's order (printText, and a break's find,
// "every controller as far as X is online, and every one from Y to the
// end of the run is offline") keeps the wire's order.
//
// A FAULT is { kind, net, at }, `at` an index into the net's route:
//
//   break       on A, B, C or IPC, at 1..n-2. The span between
//               route[at-1] and route[at] is broken. route[at] to the end
//               of the run, offline.
//   trunk-dark  on A, B or C, at 0. The span between the router and
//               route[0] is broken. The whole trunk, offline.
//   port        on A, B or C, at 0. The trunk's port on the router has
//               failed, and the cable has no break. The whole trunk,
//               offline. Its picture is trunk-dark's ON PURPOSE: the list
//               and the drawings cannot tell a failed port from a break
//               before the first controller, and one stop at the router
//               can.
//   unpowered   on A, B or C, at 0..n-2. route[at] has no power, and the
//               trunk passes through it. route[at] only, offline.
//   card        on A, B or C, at 0..n-2. route[at] has power, its comm
//               card has failed quietly, and the trunk passes through it.
//               route[at] only, offline. Its picture is unpowered's ON
//               PURPOSE: the list cannot tell the two apart, and only a
//               stop at the controller can.
//   talker      on A, B or C, at 0..n-1. route[at] is transmitting when it
//               should not. The whole trunk, flaky.
//   router      net null, at null. The router has no power. Trunks A, B
//               and C, offline.
//
// "Who drops" is the made-up building's rule for an MS/TP trunk and for a
// break on a chain. It is not a rule for a lone offline controller on an
// IP run, which this part never deals. The ranges are what keep every
// picture honest: a break at n-1, or a lone offline controller at n-1,
// would each leave one controller offline at the end of a run, the same
// picture as the other, so neither is ever dealt. One offline controller
// with online controllers past it is always one controller offline on
// its own (without power, or with power and a quietly failed comm card),
// an offline stretch of two or more that runs to the end of the run and
// starts after the run's first controller is always a break, and one
// whole trunk offline with the other trunks online is always a break
// before its first controller or a failed port on the router, which no
// picture tells apart. Level 1 puts every break on Trunk A, Level 2 never
// puts its break on the IP ring, and Level 3 never puts a fault on an IP
// run. The rules tell the player all four (Level 1: every call is on
// Trunk A. Level 2: the break is never on the IP ring. Level 3: no call
// opens with only the last controller on a trunk offline, and no fault
// is on an IP run), and the engine spec sweeps every deal for each.
//
// A CALL HOLDS A LIST OF FAULTS. The list is always exactly one fault
// long: every rule reads faults[0], and the engine throws on a call whose
// list is not exactly one fault long. Because it is a list, a call's
// exported shape does not depend on how many faults it holds. Nothing in
// this file says how two faults on one call would combine.
//
// A SHIFT is six calls dealt from one seed. DECKS holds the six cards of
// each level. newShift() shuffles them with five draws, then takes two
// draws a card, used or not, then two more draws, used or not: 19 draws a
// shift, in a fixed order. Draw 18 is the lone-controller card's kind
// ('unpowered' below one half, 'card' from one half). Draw 19 is the
// whole-trunk card's kind ('port' below one half, 'trunk-dark' from one
// half). Both come after every draw that sets a net or an `at`, and
// draw 19 comes after draw 18, so adding each moved no other card: every
// (kind, net, at) a seed dealt before the comm card existed it deals
// still, but the lone card's kind, and every one it dealt before the
// failed port existed it deals still, but the whole-trunk card's kind.
// Two loops repair a clash (a repeated `at` at Levels 1 and 2, a trunk
// already used by the same kind at Level 3), and both really run.
// deals(level) is DERIVED from DECKS and is never a second hand-written
// list: 10 faults at Level 1, 34 at Level 2, 147 at Level 3 (the 109
// there were first, the 35 comm card faults, one for each controller
// without power, and the 3 failed ports, one for each trunk).
// LEVELS is the level table: each row's title, button, names, chip,
// evidence, intro and rules, every string exact.
//
// Level 1 was put in front on 2026-12-01, on the owner's idea, offered if
// it fit the plan, of starting with one network and working up
// (docs/audits/2026-10-reentry/rulings.md, section 36). The two levels
// there were before moved up one, each with its deck and its opening
// seed, so a seed deals Levels 2 and 3 the same faults at the same places
// on the wire as it dealt the old Levels 1 and 2, the lone call's kind
// aside (the comm card came the same day), and at Level 3 the
// whole-trunk call's kind aside (the failed port came on 2026-12-03).
// Their words did change: the rooms were renumbered, the numbering is
// told in their drawing rule, and Level 3 has the comm card.
//
// ── THE LEVELS ───────────────────────────────────────────────────────
//   Level 1, One trunk       six breaks, all on Trunk A, one drawing on
//                            offer (Trunk A's). Stops only. The list says
//                            what is offline and the drawing where each
//                            one sits on the wire: the start of the game,
//                            reading one wire before choosing among them.
//   Level 2, Which network   six breaks: two on Trunk A, two on Trunk B,
//                            one on Trunk C, one on the IP chain. Stops
//                            only. Before a stop, nothing on the screen
//                            says which network a controller is on but
//                            the drawings. A stop at a controller that
//                            names a network names only that
//                            controller's own; a stop at the router or
//                            the switch names the networks that start
//                            there.
//   Level 3, Name it first   two breaks, one whole trunk offline (a
//                            failed 'port' on the router or a
//                            'trunk-dark' break next to the router,
//                            about half and half), one controller
//                            offline on its own (without power or with a
//                            quietly failed comm card, about half and
//                            half), one talker and the router without
//                            power, on trunks A, B and C only. The
//                            player names the problem from the list and
//                            the drawings before any move. Five names
//                            cover its seven fault kinds: 'whole' is the
//                            right name for 'trunk-dark' and 'port', and
//                            'alone' for 'unpowered' and 'card'.
// A level row's `names` (empty on Levels 1 and 2) is what every rule
// asks where it depends on naming, never "is this Level 3". A level
// row's `evidence` is what decides "the drawing" or "the drawings" in a
// score sentence, never its number.
//
// A NAME, name(shift, id), picks one of NAMES. Codes, tested in this
// order: done · no-names · named-already · name-repeat · name-right ·
// name-maybe · name-wrong. The right name is free. A wrong one costs one
// move the first time and is free after that. No name sentence says which
// trunk, and none says a cause as a fact about real cables: every right
// name reads "Of the five, that is ...", and every wrong one gives its
// reason as this building's rule, as a plain report of the list, or as
// what the name itself means (a break is on one trunk).
// 'break' picked on a whole trunk offline is not a wrong name, since it
// may be the cause. Its code is name-maybe: it costs no move and is not
// one of the call's wrong names, so the call can still be clean, and its
// words open "Maybe a break". Pressed again it is a name-repeat, free as
// well. The call still waits for the whole-trunk name before a stop.
// The call records the press in `maybe`, and view() gives that name the
// state 'maybe' while the call is open, then 'right' once a stop has
// found a break, so a closed call can show two names 'right'. Once a stop
// has found a failed port it stays 'maybe', so a closed call never shows
// a wrong name the score does not count. The words and the state are the
// same for both kinds until the find.
//
// A STOP, act(shift, id) while the unit is 'stop', is one trip to one
// device. A stop at a controller the list shows offline says that
// controller's power first, whether it finds or misses (the owner's
// order, power before the cable at the dead controller). After that, a
// stop that misses reports the wire on both sides as far as the next
// device each way, then what that means, and a stop that finds says what
// it found and why the list looked as it did. A stop at a head that
// finds nothing says the head has power and that each net starting
// there is live. SPAN j of a route joins route[j - 1] (the head when j
// is 0) to route[j], and a ring also has span n, back to its head. On the
// faulted net of a break or a trunk-dark fault at b, spans before b are
// live, span b is broken and spans after b are dead. On the net of a port
// fault every span is dead, span 0 too: the cable has no break and the
// router does not reach it. With the router fault every span on trunks
// A, B and C is dead. Every other span is live. Codes: done · name-first
// · repeat · found · head-fine · other-network · upstream · downstream ·
// cable-fine · not-this-one · router-dark. cable-fine is a stop at the
// first controller of a trunk whose port has failed: no break before it,
// the trunk dead from the router, and the words send the player to the
// port. At any other controller of a whole trunk offline the code is
// downstream and the words are the same for both kinds: they say "the
// trouble", never "the break", because a stop there cannot know which
// it is. A stop at the router on a whole trunk offline is a find for
// both kinds, and its words are the swap: the offline trunk and the
// next trunk in port order (A with B, B with C, C with A) each go onto
// the other's port, the trouble stays with the port (a port fault) or
// follows the trunk (a trunk-dark fault), and each trunk is put back on
// its own port. A stop at a controller names only that controller's own
// network, and a stop at a head only the networks that start there. A
// stop at a new spot costs one move, and a stop at a spot already
// visited is free.
//
// A FIND closes the call. A break is found from the controller on either
// side of it (or the router, for a trunk-dark break), a failed port from
// the router alone, a lone offline controller from itself, the router
// from the router, and a talker by the split that leaves one suspect. A
// find at a controller the list shows offline opens with its power line:
// "has power" before a break, "has no power" for a controller without
// power, and "has power, and the trunk is live on both sides of it" for a
// quietly failed comm card, power first in every case. A find at an
// online controller or at the router has no power line. A find at the
// router on a whole trunk offline opens with the swap. The find says why
// the list had to look the way it did, as this building's rule. `found`
// is one of { type: 'break', net, up, down } (up is 'ROUTER' for a
// trunk-dark break), { type: 'port', net, device: 'ROUTER' }, { type:
// 'unpowered', net, device }, { type: 'card', net, device }, { type:
// 'router', device } and { type: 'talker', net, device }.
//
// A SPLIT, act(shift, id) while the unit is 'split' (a talker call), is
// the lesson's rule on the flaky trunk: the controller split past and
// everything before it on its trunk are connected, and everything past
// it is cut off and reports offline. The connected part is stable when the
// talker is in the part cut off, and flaky when it is in the connected
// part. Only one split is open at a time, and a new one joins the trunk
// again first. The SUSPECTS are a route-index range { lo, hi } that only
// shrinks: stable raises lo to the index + 1, flaky lowers hi to the
// index, and the call is solved when lo === hi. Codes: done ·
// split-at-head · repeat · split-steady · nothing-past · cut-off-part ·
// known-stable · connected-part · known-flaky · found. A split costs one
// move unless it repeats the last one. Apart from the lesson's fixed
// clause "May still hold the fault", no split sentence says "still",
// "stays" or "went": an earlier split may have had the same rooms the
// other way one move ago.
//
// SCORE. Each call has a PAR (1, or for a talker splitsFor(route length),
// the most a talker takes when every split is at the middle) and a TARGET
// (1, or the number of splits the engine's own middle takes to find this
// talker). A call is CLEAN with no wrong name and, when closed by stops,
// one stop, or, when closed by splits, every counted split narrowing and
// no more of them than the par. A talker call's line quotes its par as
// "never needs more than {par}", true of either middle when an odd number
// is left. A call closed by stops in more than one move says the list and
// the drawings "pointed here in one move" (the drawing, on a level that
// offers only one). A whole trunk offline says instead that one stop at
// the router settles it when the call took more than one stop (two
// causes share that picture, so the list does not point at the first
// controller), and that one stop settled it and wrong names cost the rest
// when the call took one stop. A name-maybe is no move, so it is never
// counted in these sentences. The shift line counts the clean calls as
// the calls that "had no wasted move" and quotes the sum of the calls'
// pars. No sentence quotes the target: with two middles it depends on
// which one is taken. The view's shift.target is data the
// specs use. view() keeps the par and target sums out until the shift is
// done, since before then they would say which trunk a talker still to
// come is on.
//
// THE PLAYERS are three scripted skill levels the specs use to prove the
// levels build on each other. player(kind, view, opts) takes a view and
// never a shift, so a player cannot see a fault even by mistake: it reads
// the view, the building's fixed data and the prints the view offers,
// and nothing else.
//   walker    walks the wire from the router: the router, Trunk A's
//             route, Trunk B's, Trunk C's, the switch, the IP chain's
//             route, the IP ring's. He names with the first open name,
//             stops at the first device on his walk not yet stopped at,
//             and splits past the next controller on his walk. He never
//             reads the list. With opts.readsNetwork his walk keeps only
//             the nets with a controller not online, each with its head:
//             the walker plus Level 2's idea and nothing else.
//   method    the lesson's method. Names talker when anything is flaky
//             and break otherwise (the lesson has those two kinds of
//             job), then the first open name once that one is no longer
//             open (wrong, or a maybe). Acts as the evidence player does.
//   evidence  uses all the evidence: names what read() reads, stops at
//             read()'s first, and splits at the middle of the suspects.
// read(view) names 'alone' for one controller offline on its own, never
// guessing which of the two causes: the view cannot say. It names 'whole'
// for every controller of one trunk offline, on a view that offers that
// name, never guessing port or cable, and its first stop is the router.
// It takes a route only from a print the view offers that printComplete
// passes, never from BUILDING.nets[].route, so it knows a route only
// when a drawing on offer shows it. Levels 2 and 3 offer a complete
// print of every net, so there it knows every route. Level 1 offers
// Trunk A's alone, the one net that can be offline there, so it knows
// that route and no other. Its talker case also covers a split that
// leaves nothing flaky (the troublemaker cut off), by the suspects the
// view already shows.
//
// THE VIEW is the hiding boundary. view(shift) is everything the page
// draws, built fresh as plain data on each call. Before a call is closed
// it holds no fault and no `at`, its `marks` list is empty and no device
// is marked found (suspects are marked), two talker calls on one trunk
// open on deep-equal views, and a controller without power and one with
// a quietly failed comm card give deep-equal views, readouts and words
// at every move short of the stop at that controller, which closes the
// call, and a break before a trunk's first controller and that trunk's
// failed port give deep-equal views, readouts and words at every move
// short of a stop at the router or at the trunk's first controller. The
// page never reads a shift's own fields. Every result is {
// code, counted, text, reason }: `reason` is a word-for-word piece of
// `text` (or ''), and `counted` is true exactly when the move cost one.
// act()'s results also carry `device`, `moves` (the call's total so far)
// and `solved`.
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
// No level may offer a print that is not honest. Levels 1 to 3 offer
// only complete ones. 'orig-b' and 'retro-b' are honest and not complete,
// and no level offers them: they are here to prove the model on real
// routes. A quote holds when each of its sameEra lists names controllers
// with one `added` value.
//
// WHAT THE MODEL LEAVES OUT, on purpose: a real trunk can carry more than
// one fault at once, and a real break also leaves the still-connected
// section without the terminator that sat at the far end. Neither is
// modelled. Nothing electrical is beyond "has power" and "has no power",
// a comm card is only "failed quietly" and a port only "failed", and the
// swap at the router is only which trunk is online on which port: no
// meter, no reading, no lights. Level 3 offers five names for six faults
// (a break, which a whole trunk offline may be too, a failed port on the
// router, one controller without power, one with a quietly failed comm
// card, a troublemaker, the router without power), and nothing else can
// ever be wrong, where a real call has causes this page does not model.
// No fault is dealt on an IP run beyond Level 2's break on the chain,
// the ring is always healthy, and no level offers a drawing that is out
// of date or partial.
//
// Every sentence about how a network behaves is said as this made-up
// building's rule, never as a fact about real equipment. Some rest on the
// owner's own words or on a lesson already on the site. Five were made up
// for this building with no source in the field, and the owner agreed
// all five as this building's rules on 2026-12-01
// (docs/audits/2026-10-reentry/rulings.md, section 35): the router and
// the switch are not on the list, every trunk offline is read as the
// router, the IP runs stay online while the router has no power, a whole
// trunk offline is read as a break next to the router, and one offline
// controller is read as one controller offline on its own. That last
// rule now carries his own fact from the field: a controller can have
// power and still be offline on its own, because its comm card failed
// quietly. So a lone offline controller is either one without power or
// one with a quietly failed comm card, the list never says which, and a
// stop at it does, power first.
// The fourth was changed on 2026-12-03, on the owner's own practice
// (rulings.md, section 40): with one whole trunk offline the first
// check is the trunk's port on the router, made by swapping trunks
// between ports and seeing where the trouble goes, and ports do fail.
// So a whole trunk offline is now read as one of two things, a failed
// port on the router or a break before the first controller. The list
// and the drawings never say which, and one stop at the router does.
// What is made up there is this building's alone: each trunk has its
// own port, a failed port takes its whole trunk offline and no other,
// the swap comes out clean, and nothing else takes one whole trunk
// offline.
// A troublemaker that takes nothing offline is the lesson's picture,
// kept as a choice made for this building. Never invent a new one.
//
// ── API (window.NetworkIsolation) ────────────────────────────────────
//
//   Data (deep-frozen)
//     BUILDING     the building above
//     LEVELS       the level table, Levels 1 to 3
//     NAMES        [{ id, label }], the five names, in button order
//     OPENING      { 1: 9, 2: 36, 3: 291 }, the seed each level opens on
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
//                                  riser on that level, worded "on this
//                                  floor"
//     listText(ids)              → ids as a set inside a sentence, in
//                                  room order, any order given:
//                                  ['209', '207', '201', '203', '205',
//                                  '206', '204', '202'] reads '201 to
//                                  207 and 209'
//
//   Faults, deals and shifts
//     deals(level)               → every fault the level can deal (specs)
//     newShift(level, seed)      → shift. The same arguments always give
//                                  deep-equal shifts. seed is read as an
//                                  unsigned 32-bit value.
//     nextShift(level, seed, prev) → newShift(level, seed) when prev is
//                                  null. Otherwise steps the seed by one,
//                                  up to 64 times, while the first fault
//                                  opens on prev's first picture: the same
//                                  fault, with 'unpowered' and 'card' at
//                                  one controller counted as the same,
//                                  and 'port' and 'trunk-dark' on one
//                                  trunk, since each pair looks the
//                                  same. The shift it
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
//                  last, and on a level with names maybe } ] }
//     maybe is true once 'break' was named on one whole trunk offline
//     (a name-maybe), and false until then. Levels 1 and 2 have no
//     names, and their calls carry no maybe.
//
//   Playing. name, act and nextCall change the shift, and nothing else
//   does.
//     view(shift)                → everything the page draws, as above
//     describe(shift, deviceId)  → the readout for the selected device:
//                                  { id, level, strong, rest, status,
//                                  act: { label, enabled } }. With
//                                  deviceId null: { id: null, act }.
//     name(shift, nameId)        → result
//     act(shift, deviceId)       → result: a stop or a split
//     nextCall(shift)            → result: next · not-yet · shift-done
//     againText(moves, before)   → the line for "Same shift again", ''
//                                  when there is no earlier count
//   A level that is not 1, 2 or 3, an unknown device id or an unknown name
//   id throws an Error that names the bad value.
//
//   The scripted players (specs). Each takes a view, never a shift.
//     read(view)                 → { name, first }, the reading the
//                                  evidence supports, or null
//     player(kind, view, opts)   → the next move: { type: 'name', id },
//                                  { type: 'act', device }, { type:
//                                  'next' } on a closed call, or null
//                                  when the shift is done. kind is
//                                  'walker', 'method' or 'evidence';
//                                  opts.readsNetwork narrows the walker.
//   An unknown player kind, or a value that is not a view, throws.
//
// Consumers: simulators/find-a-fault.html.
// deals, shiftFrom, read, player and truth are for the specs only, and
// the page's spec fails if its inline script names any of them.
// Tests: tests/network-isolation-engine.spec.js (pure-Node vm loader) and
// tests/find-a-fault.spec.js (drives the built page).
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
                route: ['108', '110', '112', '111', '109', '107', '307', '309', '311', '312', '310', '308'], history: {} },
            { id: 'B',   kind: 'mstp', topology: 'chain', head: 'ROUTER', title: 'Trunk B',  name: 'Trunk B',      wire: 'trunk', era: 2,
                route: ['101', '103', '105', '106', '104', '102', 'B-1', 'B-2',
                    '208', '210', '212', '211', '209', '207', '201', '203', '205', '206', '204', '202'],
                history: { 1: ['101', '103', '105', '106', '104', '102', '201', '203', '205', '206', '204', '202'] } },
            { id: 'C',   kind: 'mstp', topology: 'chain', head: 'ROUTER', title: 'Trunk C',  name: 'Trunk C',      wire: 'trunk', era: 1,
                route: ['301', '303', '305', '306', '304', '302'], history: {} },
            { id: 'IPC', kind: 'ip',   topology: 'chain', head: 'SWITCH', title: 'IP chain', name: 'the IP chain', wire: 'cable', era: 1,
                route: ['RTU-1', 'RTU-2', 'RTU-3', 'RTU-4'], history: {} },
            { id: 'IPR', kind: 'ip',   topology: 'ring',  head: 'SWITCH', title: 'IP ring',  name: 'the IP ring',  wire: 'cable', era: 1,
                route: ['AHU-1', 'AHU-2', 'AHU-3', 'AHU-4'], history: {} },
        ],
        // building order: levels top to bottom, then west wing before east,
        // then ascending id. This is the order of view().devices and of the buttons in the page (the
        // lists run in room order, LIST_ORDER below). It is deliberately
        // not wire order. A room's place is its wing, row and col: odd
        // numbers on the north row, even on the south, col 0 nearest the
        // core.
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
            { id: '302',   net: 'C',   level: 'F3', wing: 'W', row: 'S', col: 0, kind: 'room',  label: 'Room 302',  short: '302',   address: 'MAC 2',     tag: 'MAC 2',  added: 1 },
            { id: '303',   net: 'C',   level: 'F3', wing: 'W', row: 'N', col: 1, kind: 'room',  label: 'Room 303',  short: '303',   address: 'MAC 3',     tag: 'MAC 3',  added: 1 },
            { id: '304',   net: 'C',   level: 'F3', wing: 'W', row: 'S', col: 1, kind: 'room',  label: 'Room 304',  short: '304',   address: 'MAC 4',     tag: 'MAC 4',  added: 1 },
            { id: '305',   net: 'C',   level: 'F3', wing: 'W', row: 'N', col: 2, kind: 'room',  label: 'Room 305',  short: '305',   address: 'MAC 5',     tag: 'MAC 5',  added: 1 },
            { id: '306',   net: 'C',   level: 'F3', wing: 'W', row: 'S', col: 2, kind: 'room',  label: 'Room 306',  short: '306',   address: 'MAC 6',     tag: 'MAC 6',  added: 1 },
            { id: '307',   net: 'A',   level: 'F3', wing: 'E', row: 'N', col: 0, kind: 'room',  label: 'Room 307',  short: '307',   address: 'MAC 7',     tag: 'MAC 7',  added: 1 },
            { id: '308',   net: 'A',   level: 'F3', wing: 'E', row: 'S', col: 0, kind: 'room',  label: 'Room 308',  short: '308',   address: 'MAC 8',     tag: 'MAC 8',  added: 1 },
            { id: '309',   net: 'A',   level: 'F3', wing: 'E', row: 'N', col: 1, kind: 'room',  label: 'Room 309',  short: '309',   address: 'MAC 9',     tag: 'MAC 9',  added: 1 },
            { id: '310',   net: 'A',   level: 'F3', wing: 'E', row: 'S', col: 1, kind: 'room',  label: 'Room 310',  short: '310',   address: 'MAC 10',    tag: 'MAC 10', added: 1 },
            { id: '311',   net: 'A',   level: 'F3', wing: 'E', row: 'N', col: 2, kind: 'room',  label: 'Room 311',  short: '311',   address: 'MAC 11',    tag: 'MAC 11', added: 1 },
            { id: '312',   net: 'A',   level: 'F3', wing: 'E', row: 'S', col: 2, kind: 'room',  label: 'Room 312',  short: '312',   address: 'MAC 12',    tag: 'MAC 12', added: 1 },
            { id: '201',   net: 'B',   level: 'F2', wing: 'W', row: 'N', col: 0, kind: 'room',  label: 'Room 201',  short: '201',   address: 'MAC 7',     tag: 'MAC 7',  added: 1 },
            { id: '202',   net: 'B',   level: 'F2', wing: 'W', row: 'S', col: 0, kind: 'room',  label: 'Room 202',  short: '202',   address: 'MAC 8',     tag: 'MAC 8',  added: 1 },
            { id: '203',   net: 'B',   level: 'F2', wing: 'W', row: 'N', col: 1, kind: 'room',  label: 'Room 203',  short: '203',   address: 'MAC 9',     tag: 'MAC 9',  added: 1 },
            { id: '204',   net: 'B',   level: 'F2', wing: 'W', row: 'S', col: 1, kind: 'room',  label: 'Room 204',  short: '204',   address: 'MAC 10',    tag: 'MAC 10', added: 1 },
            { id: '205',   net: 'B',   level: 'F2', wing: 'W', row: 'N', col: 2, kind: 'room',  label: 'Room 205',  short: '205',   address: 'MAC 11',    tag: 'MAC 11', added: 1 },
            { id: '206',   net: 'B',   level: 'F2', wing: 'W', row: 'S', col: 2, kind: 'room',  label: 'Room 206',  short: '206',   address: 'MAC 12',    tag: 'MAC 12', added: 1 },
            { id: '207',   net: 'B',   level: 'F2', wing: 'E', row: 'N', col: 0, kind: 'room',  label: 'Room 207',  short: '207',   address: 'MAC 13',    tag: 'MAC 13', added: 2 },
            { id: '208',   net: 'B',   level: 'F2', wing: 'E', row: 'S', col: 0, kind: 'room',  label: 'Room 208',  short: '208',   address: 'MAC 14',    tag: 'MAC 14', added: 2 },
            { id: '209',   net: 'B',   level: 'F2', wing: 'E', row: 'N', col: 1, kind: 'room',  label: 'Room 209',  short: '209',   address: 'MAC 15',    tag: 'MAC 15', added: 2 },
            { id: '210',   net: 'B',   level: 'F2', wing: 'E', row: 'S', col: 1, kind: 'room',  label: 'Room 210',  short: '210',   address: 'MAC 16',    tag: 'MAC 16', added: 2 },
            { id: '211',   net: 'B',   level: 'F2', wing: 'E', row: 'N', col: 2, kind: 'room',  label: 'Room 211',  short: '211',   address: 'MAC 17',    tag: 'MAC 17', added: 2 },
            { id: '212',   net: 'B',   level: 'F2', wing: 'E', row: 'S', col: 2, kind: 'room',  label: 'Room 212',  short: '212',   address: 'MAC 18',    tag: 'MAC 18', added: 2 },
            { id: '101',   net: 'B',   level: 'F1', wing: 'W', row: 'N', col: 0, kind: 'room',  label: 'Room 101',  short: '101',   address: 'MAC 1',     tag: 'MAC 1',  added: 1 },
            { id: '102',   net: 'B',   level: 'F1', wing: 'W', row: 'S', col: 0, kind: 'room',  label: 'Room 102',  short: '102',   address: 'MAC 2',     tag: 'MAC 2',  added: 1 },
            { id: '103',   net: 'B',   level: 'F1', wing: 'W', row: 'N', col: 1, kind: 'room',  label: 'Room 103',  short: '103',   address: 'MAC 3',     tag: 'MAC 3',  added: 1 },
            { id: '104',   net: 'B',   level: 'F1', wing: 'W', row: 'S', col: 1, kind: 'room',  label: 'Room 104',  short: '104',   address: 'MAC 4',     tag: 'MAC 4',  added: 1 },
            { id: '105',   net: 'B',   level: 'F1', wing: 'W', row: 'N', col: 2, kind: 'room',  label: 'Room 105',  short: '105',   address: 'MAC 5',     tag: 'MAC 5',  added: 1 },
            { id: '106',   net: 'B',   level: 'F1', wing: 'W', row: 'S', col: 2, kind: 'room',  label: 'Room 106',  short: '106',   address: 'MAC 6',     tag: 'MAC 6',  added: 1 },
            { id: '107',   net: 'A',   level: 'F1', wing: 'E', row: 'N', col: 0, kind: 'room',  label: 'Room 107',  short: '107',   address: 'MAC 1',     tag: 'MAC 1',  added: 1 },
            { id: '108',   net: 'A',   level: 'F1', wing: 'E', row: 'S', col: 0, kind: 'room',  label: 'Room 108',  short: '108',   address: 'MAC 2',     tag: 'MAC 2',  added: 1 },
            { id: '109',   net: 'A',   level: 'F1', wing: 'E', row: 'N', col: 1, kind: 'room',  label: 'Room 109',  short: '109',   address: 'MAC 3',     tag: 'MAC 3',  added: 1 },
            { id: '110',   net: 'A',   level: 'F1', wing: 'E', row: 'S', col: 1, kind: 'room',  label: 'Room 110',  short: '110',   address: 'MAC 4',     tag: 'MAC 4',  added: 1 },
            { id: '111',   net: 'A',   level: 'F1', wing: 'E', row: 'N', col: 2, kind: 'room',  label: 'Room 111',  short: '111',   address: 'MAC 5',     tag: 'MAC 5',  added: 1 },
            { id: '112',   net: 'A',   level: 'F1', wing: 'E', row: 'S', col: 2, kind: 'room',  label: 'Room 112',  short: '112',   address: 'MAC 6',     tag: 'MAC 6',  added: 1 },
            { id: 'B-1',   net: 'B',   level: 'B',  wing: 'W', row: 'S', col: 0, kind: 'panel', label: 'Panel B-1', short: 'B-1',   address: 'MAC 30',    tag: 'MAC 30', added: 2 },
            { id: 'B-2',   net: 'B',   level: 'B',  wing: 'E', row: 'S', col: 0, kind: 'panel', label: 'Panel B-2', short: 'B-2',   address: 'MAC 31',    tag: 'MAC 31', added: 2 },
        ],
        // A station is a device id, 'END' (the run's open end) or
        // { open: text } (the drawing stops here and says so).
        prints: {
            'asbuilt-a': { title: 'Trunk A drawing', legend: 'Trunk A, as built', style: 'a', drawnIn: 1,
                runs: [{ net: 'A', stations: ['ROUTER', '108', '110', '112', '111', '109', '107',
                    '307', '309', '311', '312', '310', '308', 'END'] }] },
            'asbuilt-b': { title: 'Trunk B drawing', legend: 'Trunk B, as built after the east wing job', style: 'b', drawnIn: 2,
                runs: [{ net: 'B', stations: ['ROUTER', '101', '103', '105', '106', '104', '102', 'B-1', 'B-2',
                    '208', '210', '212', '211', '209', '207',
                    '201', '203', '205', '206', '204', '202', 'END'] }] },
            'asbuilt-c': { title: 'Trunk C drawing', legend: 'Trunk C, as built', style: 'c', drawnIn: 1,
                runs: [{ net: 'C', stations: ['ROUTER', '301', '303', '305', '306', '304', '302', 'END'] }] },
            'ip':        { title: 'IP drawing', legend: 'IP chain and IP ring, as built', style: 'ip', drawnIn: 1,
                runs: [{ net: 'IPC', stations: ['SWITCH', 'RTU-1', 'RTU-2', 'RTU-3', 'RTU-4', 'END'] },
                    { net: 'IPR', stations: ['SWITCH', 'AHU-1', 'AHU-2', 'AHU-3', 'AHU-4', 'SWITCH'] }] },
            // Not offered by Levels 1 to 3. They are here to prove the
            // honesty model on real routes.
            'orig-b':    { title: 'Original drawing', legend: 'Original controls drawing (before the east wing job)', style: 'orig', drawnIn: 1,
                runs: [{ net: 'B', stations: ['ROUTER', '101', '103', '105', '106', '104', '102',
                    '201', '203', '205', '206', '204', '202', 'END'] }] },
            'retro-b':   { title: 'Retrofit sketch', legend: 'Retrofit sketch (east wing and boiler room)', style: 'retro', drawnIn: 2,
                runs: [{ net: 'B', stations: [{ open: 'from existing trunk' }, 'B-1', 'B-2',
                    '208', '210', '212', '211', '209', '207', { open: 'to existing trunk' }] }] },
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

    // The route as it stands now, which is what Levels 1 to 3 play.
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

    // ── Room order ───────────────────────────────────────────────────
    // The order of the supervisor's lists and of every set of controllers
    // a sentence names: rooms by ascending number, then the rest (the
    // rooftop units, the air handlers, the boiler panels) in building
    // order. Never wire order, and never a place.
    const LIST_ORDER = BUILDING.controllers.filter((c) => /^\d+$/.test(c.id))
        .sort((a, b) => Number(a.id) - Number(b.id))
        .concat(BUILDING.controllers.filter((c) => !/^\d+$/.test(c.id)))
        .map((c) => c.id);
    const LIST_RANK = {};
    LIST_ORDER.forEach((id, i) => { LIST_RANK[id] = i; });
    function inRoomOrder(ids) {
        ids.forEach(controllerOf);
        return ids.slice().sort((a, b) => LIST_RANK[a] - LIST_RANK[b]);
    }

    // ── The level table ──────────────────────────────────────────────
    // The strings are exact. The engine spec deep-compares rules and
    // intro with its own written-out copy of them, and from here on this
    // table is the source of truth for them. Five of the rules are
    // claims about what the game deals (Level 1's rule 2: every call is on
    // Trunk A. Level 2's rule 3: no break on the IP ring. Level 3's rule
    // 3: no fault on an IP run. Level 3's rule 4: no call opens with only
    // the last controller on a trunk offline. Level 3's rule 5: one whole
    // trunk offline is a failed port or a break before the first
    // controller, and a stop at the first controller finds the break and
    // never the port), and the engine spec proves each over every deal.
    // Level 1's rule 2 also says where Trunk A starts and which rooms it
    // serves, and the spec checks that against BUILDING.
    const LEVELS = deepFreeze([
        { id: 1, title: 'One trunk', button: 'Level 1 · One trunk',
            names: [],
            chip: 'Offline',
            evidence: ['list', 'addresses', 'asbuilt-a'],
            intro: 'Six calls, all on one trunk. On each one, Trunk A in this made-up building has a break in its cable. ' +
                'The list says which controllers are offline. The drawing says where each one sits on the wire.',
            rules: [
                'The list is what the supervisor in this made-up building reports for each controller: online or offline. ' +
                    'MAC is a controller\'s address on its trunk. ' +
                    'The router and the switch are not on the list.',
                'Every call on this level is on Trunk A. ' +
                    'It starts at the router on Floor 1 and serves the east wing of Floor 1 and of Floor 3. ' +
                    'Its drawing is complete and right. Turn it on to see its line. ' +
                    'In this building room numbers are odd on one side of a wing and even on the other, ' +
                    'and on each trunk the MACs go up with the room numbers. ' +
                    'Neither is the order on the wire. Only the drawing shows that.',
                'In this building a break takes every controller past it on the trunk offline, and none before it.',
                'A stop is one trip to one controller, or to the router or the switch. ' +
                    'A stop finds the break when the break is in Trunk A between that spot and the next device, on either side. ' +
                    'When it does not, it shows the trunk or cable on both sides as far as the next device each way: ' +
                    'live (the router or the switch reaches it) or dead (it does not). ' +
                    'At an offline controller it also says whether the controller has power.',
                'Looking is free. A stop at a new spot costs one move.',
            ] },
        { id: 2, title: 'Which network', button: 'Level 2 · Which network',
            names: [],
            chip: 'Offline',
            evidence: ['list', 'addresses', 'asbuilt-a', 'asbuilt-b', 'asbuilt-c', 'ip'],
            intro: 'Six calls. On each one, one cable in this made-up building has a break in it. ' +
                'The list says which controllers are offline. The drawings say which network they are on.',
            rules: [
                'The list is what the supervisor in this made-up building reports for each controller: online or offline. ' +
                    'MAC is a controller\'s address on its own trunk, and two trunks in this building can use the same number. ' +
                    'The router and the switch are not on the list.',
                'Every network has a drawing of its route, and every drawing is complete and right. ' +
                    'Turn a drawing on to see its line. ' +
                    'In this building room numbers are odd on one side of a wing and even on the other, ' +
                    'and on each trunk the MACs go up with the room numbers. ' +
                    'Neither is the order on the wire. Only the drawing shows that.',
                'In this building every run starts at the router or the switch, ' +
                    'and a break takes every controller past it on its run offline, and none before it. ' +
                    'The break is never on the IP ring.',
                'A stop is one trip to one controller, or to the router or the switch. ' +
                    'A stop finds the break when the break is in the cable between that spot and the next device, on either side. ' +
                    'When it does not, it shows the trunk or cable on both sides as far as the next device each way: ' +
                    'live (the router or the switch reaches it) or dead (it does not). ' +
                    'At an offline controller it also says whether the controller has power.',
                'Looking is free. A stop at a new spot costs one move.',
            ] },
        { id: 3, title: 'Name it first', button: 'Level 3 · Name it first',
            names: ['break', 'whole', 'alone', 'talker', 'router'],
            chip: 'Offline and flaky',
            evidence: ['list', 'addresses', 'asbuilt-a', 'asbuilt-b', 'asbuilt-c', 'ip'],
            intro: 'Six calls, and not all of them are breaks. One thing is wrong on each call, and it is one of five things. ' +
                'Name it from the list and the drawings before you go anywhere. A wrong name costs a move.',
            rules: [
                'The list is what the supervisor in this made-up building reports for each controller: online, offline or flaky. ' +
                    'Flaky means dropping offline and coming back. ' +
                    'MAC is a controller\'s address on its own trunk, and two trunks in this building can use the same number. ' +
                    'The router and the switch are not on the list.',
                'Every network has a drawing of its route, and every drawing is complete and right. ' +
                    'Turn a drawing on to see its line. ' +
                    'In this building room numbers are odd on one side of a wing and even on the other, ' +
                    'and on each trunk the MACs go up with the room numbers. ' +
                    'Neither is the order on the wire. Only the drawing shows that.',
                'One of five things is wrong on a call: a break in a cable, one whole trunk offline, one controller offline on its own, ' +
                    'a controller transmitting when it should not (the troublemaker), or the router without power. ' +
                    'The fault is never on an IP run. ' +
                    'Name it first, from the list and the drawings. The right name is free and a wrong name costs one move.',
                'In this building a break takes every controller past it on its trunk offline, and none before it. ' +
                    'Here a controller offline on its own has no power, or has power and a comm card that has failed quietly. ' +
                    'Either way the trunk passes through it, so only that controller is offline. A stop there says which. ' +
                    'No call starts with only the last controller on a trunk offline.',
                'In this building each trunk has its own port on the router. ' +
                    'One whole trunk offline, with the other trunks online, is one of two things: ' +
                    'its port has failed, or its cable has a break before the first controller. ' +
                    'The list and the drawings cannot say which, so it has a name of its own. ' +
                    'Naming it a break costs no move, and the answer is maybe. ' +
                    'A stop at the router can say which. There the trunk is swapped with another, each onto the other\'s port, ' +
                    'and the trouble stays with the port or follows the trunk. ' +
                    'On one whole trunk offline make the router your first stop: a stop at its first controller finds a break before it, and cannot find a failed port.',
                'In this building a troublemaker makes every controller on its trunk flaky and takes none offline. ' +
                    'Every trunk in this building starts at the router, and with the router without power the trunks are offline and the IP runs are online.',
                'For a break, one whole trunk offline, a controller offline on its own or the router, you make stops. ' +
                    'A stop is one trip to one controller, or to the router or the switch. ' +
                    'It finds a break when the break is in the cable between that spot and the next device, on either side. ' +
                    'When it does not, it shows the trunk or cable on both sides as far as the next device each way: ' +
                    'live (the router or the switch reaches it) or dead (it does not). ' +
                    'At an offline controller it also says whether the controller has power.',
                'For a troublemaker you split its trunk. A split past a controller leaves that controller and everything ' +
                    'before it on its trunk connected, and cuts off everything past it. Only one split is open at a time. ' +
                    'A new one joins the trunk again and splits it at the new spot.',
                'The list then shows the connected part as online, which means stable, or as flaky. ' +
                    'Stable means the troublemaker is in the part cut off. Flaky means it is in the connected part. ' +
                    'Keep splitting until only one controller may still hold the fault. ' +
                    'The game counts your moves against splitting what is left at the middle each time.',
                'Looking is free. A stop at a new spot costs one move. A split costs one move unless it repeats the last one.',
            ] },
    ]);

    // The five names a level with a naming step offers, in button order.
    // The right name for a 'trunk-dark' or a 'port' fault is 'whole', and
    // for an 'unpowered' or a 'card' fault 'alone': the list cannot tell
    // either pair apart, so no name may. 'break' on a whole trunk offline
    // is a maybe (see A NAME in the header).
    const NAMES = deepFreeze([
        { id: 'break',  label: 'A break in the cable' },
        { id: 'whole',  label: 'One whole trunk offline: its port or its cable' },
        { id: 'alone',  label: 'One controller offline on its own' },
        { id: 'talker', label: 'A controller transmitting when it should not' },
        { id: 'router', label: 'The router without power' },
    ]);
    const NAME_IDS = NAMES.map((n) => n.id);

    // The seed each level opens on. Chosen, not drawn: Level 1 opens on
    // the break between 112 and 111 on Trunk A (the smallest seed that
    // does: the lowest room offline is 107 and the highest 312, and the
    // first offline one on the wire is 111), Level 2 on the break between
    // 212 and 211 on Trunk B, and Level 3 on room 105 offline on its own
    // (without power). Pinned by the engine spec.
    const OPENING = deepFreeze({ 1: 9, 2: 36, 3: 291 });

    // A level is a number. One passed as a string is named in quotes, so
    // the error tells '2' from 2.
    function levelRow(level) {
        for (let i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === level) return LEVELS[i];
        throw new Error('NetworkIsolation: no level ' + (typeof level === 'string' ? JSON.stringify(level) : String(level)) + ' in this game');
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

    // A set of controllers for a sentence: put in room order, as pieces of
    // runs(), joined with commas and a final ' and '. Every caller names a
    // set (the suspects, the connected part, the part cut off), never the
    // wire's order, which printText and a break's find keep instead.
    function listText(ids) {
        if (!Array.isArray(ids)) throw new Error('NetworkIsolation: listText takes an array of ids, not ' + String(ids));
        const pieces = runs(inRoomOrder(ids));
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
    // so once. The words call a storey a floor ("nothing on this floor",
    // "only passes through the riser on this floor"), as the page's tabs
    // do: the page keeps "Level" for the game's levels.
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
                if (!here && passes) runFacts.push(p.title + ': only passes through the riser on this floor.');
                if (here || passes) touches = true;
                runFacts.forEach((f) => { if (facts.indexOf(f) === -1) facts.push(f); });
            });
            if (!touches) facts.push(p.title + ': nothing on this floor.');
            facts.forEach((f) => out.push(f));
        });
        return out;
    }

    // ── Faults, deals and shifts ─────────────────────────────────────
    const TRUNKS = ['A', 'B', 'C'];
    // The lone-controller card ('alone') deals one of these two kinds,
    // chosen by draw 18. Both take one controller offline and pass the
    // trunk through, so both have unpowered's picture.
    const ALONE = ['unpowered', 'card'];
    const isAlone = (kind) => ALONE.indexOf(kind) !== -1;
    // The whole-trunk card ('whole') deals one of these two kinds, chosen
    // by draw 19. Both take one whole trunk offline, so both have
    // trunk-dark's picture.
    const WHOLE = ['trunk-dark', 'port'];
    const isWhole = (kind) => WHOLE.indexOf(kind) !== -1;
    // The trunk swapped with this one at the router: the next trunk in
    // port order, the last with the first.
    const swapWith = (netId) => TRUNKS[(TRUNKS.indexOf(netId) + 1) % TRUNKS.length];
    const DECKS = {
        1: [{ kind: 'break', net: 'A' }, { kind: 'break', net: 'A' }, { kind: 'break', net: 'A' },
            { kind: 'break', net: 'A' }, { kind: 'break', net: 'A' }, { kind: 'break', net: 'A' }],
        2: [{ kind: 'break', net: 'A' }, { kind: 'break', net: 'A' }, { kind: 'break', net: 'B' },
            { kind: 'break', net: 'B' }, { kind: 'break', net: 'C' }, { kind: 'break', net: 'IPC' }],
        3: [{ kind: 'break', net: 'trunk' }, { kind: 'break', net: 'trunk' }, { kind: 'whole', net: 'trunk' },
            { kind: 'alone', net: 'trunk' }, { kind: 'talker', net: 'trunk' }, { kind: 'router', net: null }],
    };
    function range(kind, net) {                 // inclusive [lo, hi], or null
        if (kind === 'router') return null;
        const n = routeOf(net).length;
        if (kind === 'break') return [1, n - 2];
        if (kind === 'whole' || isWhole(kind)) return [0, 0];
        if (kind === 'alone' || isAlone(kind)) return [0, n - 2];
        return [0, n - 1];                      // talker
    }
    const sameFault = (a, b) => a.kind === b.kind && a.net === b.net && a.at === b.at;
    // The same opening picture: the same fault, with the two lone kinds
    // at one controller counted as one, and the two whole kinds on one
    // trunk, since nothing shows either pair apart.
    const pictureKind = (kind) => (isAlone(kind) ? 'alone' : isWhole(kind) ? 'whole' : kind);
    const samePicture = (a, b) => pictureKind(a.kind) === pictureKind(b.kind) && a.net === b.net && a.at === b.at;

    // Every fault the level can deal, derived from DECKS: the level's
    // cards in deck order, a card that repeats an earlier one (same kind
    // and net) dropped, the 'alone' card made its two kinds ('unpowered',
    // then 'card'), the 'whole' card made its two ('trunk-dark', then
    // 'port'), a 'trunk' card made three (A, B and C in that order), and
    // each given every `at` in range(kind, net) ascending.
    function deals(level) {
        levelRow(level);
        const out = [];
        const seen = [];
        DECKS[level].forEach((card) => {
            if (seen.some((c) => c.kind === card.kind && c.net === card.net)) return;
            seen.push(card);
            const kinds = card.kind === 'alone' ? ALONE : card.kind === 'whole' ? WHOLE : [card.kind];
            const nets = card.net === 'trunk' ? TRUNKS : [card.net];
            kinds.forEach((kind) => {
                nets.forEach((net) => {
                    const rg = range(kind, net);
                    if (!rg) { out.push({ kind: kind, net: net, at: null }); return; }
                    for (let at = rg[0]; at <= rg[1]; at++) out.push({ kind: kind, net: net, at: at });
                });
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
    // shiftFrom are the two ways in. A call on a level with names also
    // carries `maybe` (see A NAME in the header). A level with no names
    // has no name-maybe, so its calls carry no such field and are
    // deep-equal to the calls dealt before it existed.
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
            calls: calls.map((call) => {
                const c = {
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
                };
                if (row.names.length) c.maybe = false;
                return c;
            }),
        };
    }

    // Six calls dealt from one seed, by the fixed algorithm the specs'
    // pinned numbers come from: five draws for the shuffle, then two
    // draws a card, used or not, then the lone card's kind from draw 18
    // and the whole-trunk card's kind from draw 19, each used or not
    // (Levels 1 and 2 have neither card). The two come after all the
    // others, draw 19 after draw 18, so neither moves another card's net
    // or `at`, and draw 19 moves no lone card's kind.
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
            const r2 = next();                                // used or not: draws 6 to 17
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
        const r3 = next();                                    // draw 18: the lone card's kind
        const r4 = next();                                    // draw 19: the whole-trunk card's kind
        faults.forEach((f) => {
            if (f.kind === 'alone') f.kind = ALONE[r3 < 0.5 ? 0 : 1];
            else if (f.kind === 'whole') f.kind = r4 < 0.5 ? 'port' : 'trunk-dark';
        });
        return build(level, faults.map(f => [f]), s);
    }

    // "New shift" never opens on the call the player just saw first: the
    // seed steps by one, up to 64 times, while the first fault opens on
    // the same picture as prev's (a controller without power and one with
    // a failed comm card at the same spot look the same, and so do a
    // failed port and a break before the first controller on one trunk,
    // so each pair counts as the same). The shift returned carries the
    // seed it was really dealt from, so a caller that wants it again uses
    // that seed.
    function nextShift(level, seed, prev) {
        let shift = newShift(level, seed);
        if (prev === null || prev === undefined) return shift;
        const first = prev.calls[0].faults[0];
        for (let step = 0; step < 64 && samePicture(shift.calls[0].faults[0], first); step++) {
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

    // ── Reading a shift ──────────────────────────────────────────────
    function checkShift(shift) {
        if (!shift || typeof shift !== 'object' || !Array.isArray(shift.calls)) {
            throw new Error('NetworkIsolation: not a shift: ' + String(shift));
        }
        const row = levelRow(shift.level);
        if (!Number.isInteger(shift.index) || shift.index < 0 || shift.index >= shift.calls.length) {
            throw new Error('NetworkIsolation: no call ' + String(shift.index) + ' in this shift');
        }
        return row;
    }

    function callOf(shift) { return shift.calls[shift.index]; }

    // A call's one fault. Every rule in this part reads faults[0], and a
    // call whose list is not exactly one fault long throws.
    function faultOf(call, i) {
        checkCall(call.faults, i);
        return call.faults[0];
    }

    const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
    const plural = (k, word) => k + ' ' + word + (k === 1 ? '' : 's');
    const copy = (v) => JSON.parse(JSON.stringify(v));
    const isTrunk = (netId) => TRUNKS.indexOf(netId) !== -1;

    // What the supervisor reports for one controller: the FAULT table in
    // the header, where each kind says who goes offline or flaky. `split`
    // is the route index the talker's trunk is split past, or null. Under
    // an open split the lesson's rule holds on that trunk: everything past
    // the split is offline, and the connected part is flaky when the
    // talker is in it and online when it is not.
    function statusOf(f, split, c) {
        if (f.kind === 'router') return isTrunk(c.net) ? 'offline' : 'online';
        if (c.net !== f.net) return 'online';
        const i = routeOf(f.net).indexOf(c.id);
        if (f.kind === 'break') return i >= f.at ? 'offline' : 'online';
        if (isWhole(f.kind)) return 'offline';
        if (isAlone(f.kind)) return i === f.at ? 'offline' : 'online';
        if (split === null) return 'flaky';
        if (i > split) return 'offline';
        return f.at <= split ? 'flaky' : 'online';
    }

    function countStatus(f, split, status) {
        return BUILDING.controllers.filter((c) => statusOf(f, split, c) === status).length;
    }

    // Fixed when the call is dealt: the opening picture, never a network,
    // a trunk or a kind of fault.
    function jobTextOf(shift, i) {
        const f = faultOf(shift.calls[i], i);
        const word = f.kind === 'talker' ? 'flaky' : 'offline';
        const n = countStatus(f, null, word);
        return 'Call ' + (i + 1) + ' of ' + shift.calls.length + '. ' +
            (n === 1 ? '1 controller is ' : n + ' controllers are ') + word + '.';
    }

    function phaseOf(shift) {
        const call = callOf(shift);
        if (!call.named) return 'name';
        if (!call.solved) return 'work';
        return shift.index === shift.calls.length - 1 ? 'done' : 'closed';
    }

    function unitOf(call, f) {
        if (!call.named) return null;
        return f.kind === 'talker' ? 'split' : 'stop';
    }

    function movesOf(call) { return call.stops + call.splits + call.wrong.length; }

    // ── Par, target and a clean call ─────────────────────────────────
    // Par: 1, or for a talker the most splits a talker can take when
    // every split is at the middle. Target: 1, or the number of splits
    // the engine's own middle (lo + floor((hi - lo) / 2)) takes to find
    // this talker. The target is never above the par, and no sentence
    // quotes it: the view carries it for the specs.
    function parOf(f) { return f.kind === 'talker' ? splitsFor(routeOf(f.net).length) : 1; }

    function targetOf(f) {
        if (f.kind !== 'talker') return 1;
        let lo = 0;
        let hi = routeOf(f.net).length - 1;
        let k = 0;
        while (lo < hi) {
            const s = lo + Math.floor((hi - lo) / 2);
            if (f.at > s) lo = s + 1; else hi = s;
            k += 1;
        }
        return k;
    }

    // A call closed by stops is clean with no wrong name and one stop. A
    // talker call is clean with no wrong name, no split that cost a move
    // and did not narrow, and no more splits than its par.
    function isClean(call, f) {
        if (call.wrong.length) return false;
        if (f.kind === 'talker') return call.idle === 0 && call.splits <= parOf(f);
        return call.stops === 1;
    }

    // ── A find, as words ─────────────────────────────────────────────
    function foundOf(f) {
        const route = f.net === null ? null : routeOf(f.net);
        if (f.kind === 'break') return { type: 'break', net: f.net, up: route[f.at - 1], down: route[f.at] };
        if (f.kind === 'trunk-dark') return { type: 'break', net: f.net, up: 'ROUTER', down: route[0] };
        if (f.kind === 'port') return { type: 'port', net: f.net, device: 'ROUTER' };
        if (isAlone(f.kind)) return { type: f.kind, net: f.net, device: route[f.at] };
        if (f.kind === 'router') return { type: 'router', device: 'ROUTER' };
        return { type: 'talker', net: f.net, device: route[f.at] };
    }

    function summaryOf(found) {
        if (found.type === 'break') return 'Break between ' + DEVICE[found.up].short + ' and ' + DEVICE[found.down].short;
        if (found.type === 'unpowered') return DEVICE[found.device].short + ' without power';
        if (found.type === 'card') return DEVICE[found.device].short + ' with a failed comm card';
        if (found.type === 'router') return 'The router without power';
        if (found.type === 'port') return NET[found.net].name + '\'s port on the router failed';
        return DEVICE[found.device].short + ' transmitting when it should not';
    }

    function doneResult(call) {
        return { code: 'done', counted: false, text: 'This call is closed. ' + summaryOf(call.found) + '.', reason: '' };
    }

    // The find's words for a stop at device d. The talker's are the
    // split's. A break found AT a controller the list shows offline opens
    // with that controller's power line, power before the cable at the
    // dead controller as the owner does it. A find at an online controller
    // or at the router has no power line. A lone offline controller is
    // found at itself, and its find opens with its power line too: "has no
    // power" without power, and "has power, and the trunk is live on both
    // sides of it" before a comm card that has failed quietly. A find at
    // the router on a whole trunk offline opens with the swap: the
    // offline trunk and the next in port order each go onto the other's
    // port, what the two trunks do then says which kind it is (the
    // trouble stays with the port, or follows the trunk), and each trunk
    // goes back on its own port, so the list stays true to the words.
    const swapWords = (f) => NET[f.net].name + ' is swapped with ' + NET[swapWith(f.net)].name +
        ' at the router, each onto the other\'s port. ';
    const SWAP_BACK = 'Each trunk is put back on its own port. ';
    function foundWords(f, found, d) {
        const power = !isHead(d) && statusOf(f, null, d) === 'offline' ? d.short + ' has power. ' : '';
        if (f.kind === 'break') {
            const net = NET[f.net];
            const up = DEVICE[found.up].short;
            const down = DEVICE[found.down].short;
            const reason = 'Follow ' + net.name + ' on its drawing from ' + DEVICE[net.head].short +
                ': every controller as far as ' + up + ' is online, and every one from ' + down +
                ' to the end of the run is offline. In this building a break cuts off everything past it ' +
                'and nothing before it, so it had to be between those two.';
            return { text: 'Found it. ' + power + 'The break is between ' + up + ' and ' + down + '. ' + reason, reason: reason };
        }
        if (f.kind === 'trunk-dark') {
            const down = DEVICE[found.down].short;
            const reason = 'Follow ' + NET[f.net].name + ' on its drawing from the router: every controller on it is offline, from ' +
                down + ' to the end of the run. In this building a break cuts off everything past it and nothing before it, ' +
                'so it had to be between the router and ' + down + '.';
            const swap = isHead(d)
                ? swapWords(f) + NET[f.net].name + ' stays offline and ' + NET[swapWith(f.net)].name +
                    ' stays online, so the trouble follows the trunk: the port is good, and in this building that leaves the cable. ' +
                    SWAP_BACK
                : '';
            return { text: 'Found it. ' + power + swap + 'The break is between the router and ' + down + '. ' + reason, reason: reason };
        }
        if (f.kind === 'port') {
            const name = NET[f.net].name;
            const reason = 'Every trunk in this building starts at its own port on the router, ' +
                'so a failed port takes its whole trunk offline and no other.';
            return { text: 'Found it. ' + swapWords(f) + name + ' comes online and ' + NET[swapWith(f.net)].name +
                ' goes offline, so the trouble stays with the port: ' + name + '\'s port on the router has failed. ' +
                SWAP_BACK + reason, reason: reason };
        }
        if (f.kind === 'unpowered') {
            const short = DEVICE[found.device].short;
            const reason = 'In this building a controller without power on a trunk still passes the trunk through, so only ' +
                short + ' is offline.';
            return { text: 'Found it. ' + short + ' has no power. ' + reason, reason: reason };
        }
        if (f.kind === 'card') {
            const short = DEVICE[found.device].short;
            const reason = 'In this building a controller whose comm card fails that way still passes the trunk through, ' +
                'so only ' + short + ' is offline.';
            return { text: 'Found it. ' + short + ' has power, and the trunk is live on both sides of it. ' +
                'Its comm card has failed quietly. ' + reason, reason: reason };
        }
        const reason = 'Every trunk in this building starts at the router, so trunks A, B and C are all offline.';
        return { text: 'Found it. The router has no power. ' + reason, reason: reason };
    }

    // ── Score sentences ──────────────────────────────────────────────
    // A talker call quotes its par only, as "never needs more than",
    // which is true of either middle at every step. No sentence quotes
    // the target: with an odd number left there are two middles, and the
    // target depends on which one is taken. The shift line quotes the sum
    // of the calls' pars. The engine spec plays every talker with each
    // middle to prove the bound. A call closed in more than one stop says
    // what pointed there: "the drawing" on a level that offers one
    // drawing, "the drawings" on a level that offers more, counted from
    // the level row's evidence and never from its number. A whole trunk
    // offline says neither, since two causes share that picture and the
    // list does not point at the first controller: closed in more than
    // one stop, it says one stop at the router settles it, and closed in
    // one stop after wrong names, that the one stop settled it.
    function drawingsWord(row) {
        const prints = row.evidence.filter((e) => Object.prototype.hasOwnProperty.call(BUILDING.prints, e));
        return prints.length === 1 ? 'the drawing' : 'the drawings';
    }

    function callScoreText(call, f, row) {
        const m = movesOf(call);
        if (f.kind === 'talker') {
            return plural(m, 'move') + '. Splitting what is left at the middle each time never needs more than ' +
                parOf(f) + ' on ' + NET[f.net].name + '.';
        }
        if (m === 1) return 'One move.';
        if (isWhole(f.kind)) {
            return call.stops > 1
                ? m + ' moves. Here one stop at the router settles a whole trunk offline.'
                : m + ' moves. One stop settled it. The rest went on naming it wrong.';
        }
        return m + ' moves. The list and ' + drawingsWord(row) + ' pointed here in one move.';
    }

    function shiftTotals(shift) {
        let moves = 0;
        let clean = 0;
        let par = 0;
        let target = 0;
        let talker = false;
        shift.calls.forEach((call, i) => {
            const f = faultOf(call, i);
            moves += movesOf(call);
            if (call.solved && isClean(call, f)) clean += 1;
            par += parOf(f);
            target += targetOf(f);
            if (f.kind === 'talker') talker = true;
        });
        const last = shift.calls[shift.calls.length - 1];
        return { moves: moves, clean: clean, par: par, target: target, talker: talker, done: last.solved };
    }

    function shiftDoneText(shift) {
        const t = shiftTotals(shift);
        const k = shift.calls.length;
        const head = 'Shift done: ' + plural(k, 'call') + ' in ' + plural(t.moves, 'move') + '.';
        if (t.clean === k) return head + ' That is a clean shift.';
        return head + ' ' + t.clean + ' of the ' + plural(k, 'call') + ' had no wasted move. Reading every call right ' +
            (t.talker ? 'and splitting at the middle each time never needs more than ' : 'takes ') + t.par + '.';
    }

    // What a find adds after its own words: the call's score sentence,
    // and on the shift's last call the shift's.
    function closingText(shift) {
        const call = callOf(shift);
        const text = callScoreText(call, faultOf(call, shift.index), levelRow(shift.level));
        return shift.index === shift.calls.length - 1 ? text + ' ' + shiftDoneText(shift) : text;
    }

    // ── Names ────────────────────────────────────────────────────────
    function rightName(f) {
        if (isWhole(f.kind)) return 'whole';
        return isAlone(f.kind) ? 'alone' : f.kind;
    }

    // The right name's words, by the fault's kind. A controller without
    // power and one with a failed comm card share theirs word for word,
    // and so do a break before a trunk's first controller and that
    // trunk's failed port: a name cannot tell either pair apart, and only
    // a stop can (at the controller, or at the router).
    const ALONE_RIGHT = ['One controller is offline, and the controllers past it on its trunk are online.',
        'Of the five, that is one controller offline on its own. Go and check it.'];
    const WHOLE_RIGHT = ['Every controller on one trunk is offline and the other trunks are online.',
        'Of the five, that is one whole trunk offline. Check its port on the router first.'];
    const RIGHT = {
        'break': ['The offline controllers run to the end of their trunk on its drawing, with nothing online past them and at least one online before them.',
            'Of the five, that is a break. Go and find it.'],
        'trunk-dark': WHOLE_RIGHT,
        'port': WHOLE_RIGHT,
        'unpowered': ALONE_RIGHT,
        'card': ALONE_RIGHT,
        'talker': ['Nothing is offline, and every controller on one trunk is flaky.',
            'Of the five, that is a controller transmitting when it should not. Split the trunk to find it.'],
        'router': ['Trunks A, B and C are all offline, and the IP runs are online.',
            'Of the five, that is the router without power. Go and check it.'],
    };

    // A wrong name's words, by the name picked and the fault, and the
    // words of 'break' on a whole trunk offline, which is a maybe and not
    // a wrong name. Every reason is this building's rule, a plain report
    // of the list, or what the name itself means (a break is on one
    // trunk).
    function wrongWords(f, picked) {
        const flakyOnly = 'Nothing is offline. A whole trunk is flaky.';
        let not;
        let why;
        if (picked === 'break') {
            not = 'Not a break';
            if (isWhole(f.kind)) {
                not = 'Maybe a break';
                why = 'In this building one whole trunk offline is one of two things: ' +
                    'its port on the router has failed, or its cable has a break before the first controller. ' +
                    'The list and the drawings cannot say which, so a whole trunk offline has a name of its own. ' +
                    'Naming it a break costs no move.';
            } else if (isAlone(f.kind)) {
                why = 'In this building a break takes every controller past it offline, and the controllers past the offline one on its trunk are online.';
            } else if (f.kind === 'talker') {
                why = 'In this building a break takes controllers offline, and nothing is offline. A whole trunk is flaky.';
            } else {
                why = 'A break is on one trunk, and controllers on three trunks are offline.';
            }
        } else if (picked === 'whole') {
            if (f.kind === 'talker') {
                not = 'Not a whole trunk offline';
                why = flakyOnly;
            } else if (f.kind === 'router') {
                not = 'Not one trunk';
                why = 'Every controller on all three trunks is offline.';
            } else if (isAlone(f.kind)) {
                not = 'Not a whole trunk';
                why = 'One controller is offline, and the rest of its trunk is online.';
            } else {
                not = 'Not a whole trunk';
                why = 'The offline controllers are on one trunk, and the rest of that trunk is online.';
            }
        } else if (picked === 'alone') {
            if (f.kind === 'talker') {
                not = 'Not one controller offline on its own';
                why = flakyOnly;
            } else {
                not = 'Not one controller';
                why = countStatus(f, null, 'offline') + ' controllers are offline, and in this building a controller ' +
                    'without power or with a quietly failed comm card on a trunk takes only itself offline.';
            }
        } else if (picked === 'talker') {
            not = 'Not a controller transmitting when it should not';
            why = 'In this building that shows as a whole trunk flaky with nothing offline. Here the offline list is not empty.';
        } else {
            not = isWhole(f.kind) ? 'Not the router without power' : 'Not the router';
            why = f.kind === 'talker'
                ? flakyOnly
                : 'Every trunk in this building starts at the router, so with the router without power all three trunks would be offline. They are not.';
            if (isWhole(f.kind)) why += ' One whole trunk offline has a name of its own.';
        }
        return { text: not + '. ' + why, reason: why };
    }

    function name(shift, nameId) {
        const row = checkShift(shift);
        if (NAME_IDS.indexOf(nameId) === -1) {
            throw new Error('NetworkIsolation: no name ' + String(nameId) + ' in this game');
        }
        const call = callOf(shift);
        const f = faultOf(call, shift.index);
        let result;
        if (call.solved) {
            result = doneResult(call);
        } else if (row.names.length === 0) {
            result = { code: 'no-names', counted: false,
                text: 'This level has one kind of problem, a break in a cable. Go and find it.', reason: '' };
        } else if (call.named) {
            result = { code: 'named-already', counted: false, text: 'This call is already named.', reason: '' };
        } else if (call.wrong.indexOf(nameId) !== -1 || (call.maybe && nameId === 'break')) {
            const w = wrongWords(f, nameId);
            result = { code: 'name-repeat', counted: false, text: 'You already tried that name. ' + w.text, reason: w.reason };
        } else if (nameId === rightName(f)) {
            call.named = true;
            const words = RIGHT[f.kind];
            result = { code: 'name-right', counted: false, text: 'Right. ' + words[0] + ' ' + words[1], reason: words[0] };
        } else if (nameId === 'break' && isWhole(f.kind)) {
            // A maybe: free, and not one of the call's wrong names.
            call.maybe = true;
            const w = wrongWords(f, nameId);
            result = { code: 'name-maybe', counted: false, text: w.text, reason: w.reason };
        } else {
            call.wrong.push(nameId);
            const w = wrongWords(f, nameId);
            result = { code: 'name-wrong', counted: true, text: w.text, reason: w.reason };
        }
        call.last = copy(result);
        return result;
    }

    // ── A stop ───────────────────────────────────────────────────────
    // Span j of a route joins route[j - 1] (the head when j is 0) to
    // route[j]. A ring also has span n, from its last controller back to
    // its head. On the faulted net of a break or a trunk-dark fault at b:
    // before b live, b broken, after b dead. On the net of a port fault
    // every span is dead, span 0 too. With the router fault every span on
    // trunks A, B and C is dead. Every other span is live.
    function spanState(f, netId, j) {
        if ((f.kind === 'break' || f.kind === 'trunk-dark') && f.net === netId) {
            if (j < f.at) return 'live';
            return j === f.at ? 'broken' : 'dead';
        }
        if (f.kind === 'port' && f.net === netId) return 'dead';
        if (f.kind === 'router' && isTrunk(netId)) return 'dead';
        return 'live';
    }

    function stopFinds(f, d) {
        if (isHead(d)) return d.id === 'ROUTER' && (isWhole(f.kind) || f.kind === 'router');
        if (f.kind === 'router' || d.net !== f.net) return false;
        const i = routeOf(f.net).indexOf(d.id);
        if (f.kind === 'break') return i === f.at || i === f.at - 1;
        if (f.kind === 'trunk-dark') return i === 0;
        if (isAlone(f.kind)) return i === f.at;
        return false;
    }

    // The wire on both sides of a controller, as far as the next device
    // each way. Only said on a stop that did not find the fault, where the
    // two sides of a controller in between are never different. At a
    // trunk's first controller the router's side is worded as the other
    // side is, live or dead; at the IP chain's first controller the
    // switch's side is named alone.
    function sidesText(f, c) {
        const net = NET[c.net];
        const route = net.route;
        const i = route.indexOf(c.id);
        if (net.topology === 'chain' && i === 0) {
            const head = isTrunk(net.id) ? spanState(f, net.id, 0) + ' ' + net.wire + ' to ' + DEVICE[net.head].short : DEVICE[net.head].short;
            return c.short + ' is the first controller on ' + net.name + ': ' + head +
                ' on one side, ' + spanState(f, net.id, 1) + ' ' + net.wire + ' to ' + DEVICE[route[1]].short +
                ' on the other.';
        }
        if (net.topology === 'chain' && i === route.length - 1) {
            return c.short + ' is the end of the run: ' + spanState(f, net.id, i) + ' ' + net.wire +
                ' toward ' + DEVICE[route[i - 1]].short + ', and nothing past it.';
        }
        return cap(spanState(f, net.id, i)) + ' ' + net.wire + ' on both sides of ' + c.short + '.';
    }

    // At a head: each net that starts there, live to its first controller,
    // and for a ring to its last one too.
    function headSpansText(head) {
        return BUILDING.nets.filter((n) => n.head === head.id).map((n) =>
            cap(n.name) + ' is live to ' + DEVICE[n.route[0]].short +
            (n.topology === 'ring' ? ' and to ' + DEVICE[n.route[n.route.length - 1]].short : '') + '.').join(' ');
    }

    // A stop that did not find the fault: its code, its words and why. At
    // the first controller of a trunk whose port has failed the code is
    // cable-fine, and the words send the player to the port. At any other
    // controller of a whole trunk offline the code is downstream, and the
    // words say "the trouble", never "the break", the same for both kinds.
    function missOf(f, d) {
        if (isHead(d)) {
            const reason = 'Nothing is wrong at ' + d.short + '.';
            return { code: 'head-fine', text: d.cap + ' has power. ' + headSpansText(d) + ' ' + reason, reason: reason };
        }
        const net = NET[d.net];
        const head = DEVICE[net.head].short;
        const sides = sidesText(f, d);
        const power = statusOf(f, null, d) === 'offline' ? d.short + ' has power. ' : '';
        let code;
        let reason;
        if (f.kind === 'router') {
            code = isTrunk(d.net) ? 'router-dark' : 'other-network';
        } else if (d.net !== f.net) {
            code = 'other-network';
        } else if (isAlone(f.kind)) {
            code = 'not-this-one';
        } else if (f.kind === 'port' && routeOf(f.net).indexOf(d.id) === 0) {
            code = 'cable-fine';
        } else {
            code = routeOf(f.net).indexOf(d.id) < f.at ? 'upstream' : 'downstream';
        }
        if (code === 'other-network') {
            reason = 'Nothing on ' + net.name + ' is offline. The trouble is on another network.';
            return { code: code, text: sides + ' ' + reason, reason: reason };
        }
        if (code === 'not-this-one') {
            reason = 'One controller on ' + net.name + ' is offline, and it is not this one.';
            return { code: code, text: sides + ' Nothing is wrong at ' + d.short + '. ' + reason, reason: reason };
        }
        if (code === 'upstream') {
            reason = 'The ' + net.wire + ' is live through ' + d.short + ', so the break is further along the route, away from ' + head + '.';
            return { code: code, text: sides + ' The break is not here. ' + reason, reason: reason };
        }
        if (code === 'cable-fine') {
            reason = 'There is no break between the router and ' + d.short + ', and the trunk is dead all the way from the router. ' +
                'In this building that leaves ' + net.name + '\'s port on the router. Go and check it.';
            return { code: code, text: power + sides + ' ' + reason, reason: reason };
        }
        if (code === 'downstream' && !isWhole(f.kind)) {
            reason = 'The ' + net.wire + ' was already dead when it got to ' + d.short + ', so the break is back along the route, toward ' + head + '.';
            return { code: code, text: power + sides + ' The break is not here. ' + reason, reason: reason };
        }
        reason = 'The ' + net.wire + ' was already dead when it got to ' + d.short + ', so the trouble is back along the route, toward the router.';
        return { code: code, text: power + sides + ' ' + reason, reason: reason };
    }

    function stopAt(shift, call, f, d) {
        if (call.stopped.indexOf(d.id) !== -1) {
            const miss = missOf(f, d);
            return { code: 'repeat', counted: false, text: 'You already stopped at ' + d.short + '. ' + miss.text, reason: miss.reason };
        }
        call.stops += 1;
        if (stopFinds(f, d)) {
            call.solved = true;
            call.found = foundOf(f);
            const words = foundWords(f, call.found, d);
            return { code: 'found', counted: true, text: words.text + ' ' + closingText(shift), reason: words.reason };
        }
        call.stopped.push(d.id);
        const miss = missOf(f, d);
        return { code: miss.code, counted: true, text: miss.text, reason: miss.reason };
    }

    // ── A split ──────────────────────────────────────────────────────
    // The lesson's arithmetic on the flaky trunk: stable means the talker
    // is past the split, and raises lo to the index + 1; flaky lowers hi
    // to the index. Solved when lo === hi. Only one split is open at a
    // time, so apart from the lesson's clause "May still hold the fault",
    // no split sentence says "still", "stays" or "went". The main split
    // sentence reads "{Net} split past {short}. Connected: ... Cut off:
    // ... {verdict}".
    function suspectRange(call, f) {
        return call.suspects ? { lo: call.suspects.lo, hi: call.suspects.hi } : { lo: 0, hi: routeOf(f.net).length - 1 };
    }

    function splitAt(shift, call, f, d) {
        if (isHead(d)) {
            return { code: 'split-at-head', counted: false,
                text: 'A split needs a controller to split past. Pick a controller on the flaky trunk.', reason: '' };
        }
        const trunk = NET[f.net];
        const route = trunk.route;
        const n = route.length;
        const holding = () => {
            const r = suspectRange(call, f);
            return ' May still hold the fault: ' + listText(route.slice(r.lo, r.hi + 1)) + '.';
        };
        const s = d.net === f.net ? route.indexOf(d.id) : -1;
        if (call.lastSplit === d.id) {
            let text;
            if (s === -1) text = 'You already split ' + NET[d.net].name + ' past ' + d.short + '. It told you nothing.';
            else if (s === n - 1) text = d.short + ' is the last controller on ' + trunk.name + ', so nothing is cut off past it.' + holding();
            else text = cap(trunk.name) + ' is already split past ' + d.short + '.' + holding();
            return { code: 'repeat', counted: false, text: text, reason: '' };
        }
        call.splits += 1;
        call.lastSplit = d.id;
        if (s === -1) {
            call.split = null;
            call.idle += 1;
            const net = NET[d.net];
            const reason = 'Nothing on ' + net.name + ' is flaky, so that split told you nothing.';
            return { code: 'split-steady', counted: true,
                text: cap(net.name) + ' split past ' + d.short + ' and joined again. ' + reason, reason: reason };
        }
        if (s === n - 1) {
            call.split = null;
            call.idle += 1;
            return { code: 'nothing-past', counted: true,
                text: d.short + ' is the last controller on ' + trunk.name + ', so a split past it cuts nothing off. All ' +
                    n + ' controllers are connected and flaky.' + holding(),
                reason: '' };
        }
        call.split = s;
        const r = suspectRange(call, f);
        const stable = f.at > s;
        let narrowed;
        if (stable) {
            narrowed = s + 1 > r.lo;
            r.lo = Math.max(r.lo, s + 1);
        } else {
            narrowed = s < r.hi;
            r.hi = Math.min(r.hi, s);
        }
        if (narrowed) call.suspects = r; else call.idle += 1;
        let verdict;
        if (stable) {
            verdict = narrowed
                ? 'The connected part is stable, so the troublemaker is in the part cut off.'
                : 'The connected part is stable, which the earlier splits already told you.';
        } else {
            verdict = narrowed
                ? 'The connected part is flaky, so the troublemaker is in it.'
                : 'The connected part is flaky, which the earlier splits already told you.';
        }
        const text = cap(trunk.name) + ' split past ' + d.short + '. Connected: ' + listText(route.slice(0, s + 1)) +
            '. Cut off: ' + listText(route.slice(s + 1)) + '. ' + verdict;
        if (r.lo === r.hi) {
            call.solved = true;
            call.found = { type: 'talker', net: f.net, device: route[r.lo] };
            return { code: 'found', counted: true,
                text: text + ' One controller left: ' + DEVICE[route[r.lo]].short + ' is the troublemaker. ' + closingText(shift),
                reason: verdict };
        }
        const code = stable ? (narrowed ? 'cut-off-part' : 'known-stable') : (narrowed ? 'connected-part' : 'known-flaky');
        return { code: code, counted: true, text: text + holding(), reason: verdict };
    }

    // ── Moves ────────────────────────────────────────────────────────
    function act(shift, deviceId) {
        checkShift(shift);
        const d = deviceOf(deviceId);
        const call = callOf(shift);
        const f = faultOf(call, shift.index);
        let result;
        if (call.solved) {
            result = doneResult(call);
        } else if (!call.named) {
            result = { code: 'name-first', counted: false, text: 'Name the problem first. The list and the drawings are enough to do it.', reason: '' };
        } else if (f.kind === 'talker') {
            result = splitAt(shift, call, f, d);
        } else {
            result = stopAt(shift, call, f, d);
        }
        result.device = d.id;
        result.moves = movesOf(call);
        result.solved = call.solved;
        call.last = copy(result);
        return result;
    }

    function nextCall(shift) {
        checkShift(shift);
        const call = callOf(shift);
        faultOf(call, shift.index);
        if (!call.solved) return { code: 'not-yet', counted: false, text: 'Close this call first.', reason: '' };
        if (shift.index === shift.calls.length - 1) {
            return { code: 'shift-done', counted: false, text: shiftDoneText(shift), reason: '' };
        }
        shift.index += 1;
        return { code: 'next', counted: false, text: jobTextOf(shift, shift.index), reason: '' };
    }

    function againText(moves, before) {
        if (before === null || before === undefined) return '';
        if (moves === before) return 'Last time on this shift: ' + before + ' moves. This time: the same.';
        return 'Last time on this shift: ' + before + ' moves. This time: ' + moves + '.' + (moves < before ? ' Better.' : '');
    }

    // ── The view: the hiding boundary ────────────────────────────────
    // Building order with each head first on its own level: SWITCH, the
    // roof units, 301..312, 201..212, ROUTER, 101..112, B-1, B-2. This is
    // the order of view().devices. The lists in the view run in room order
    // (LIST_ORDER) instead.
    const DEVICE_ORDER = [];
    BUILDING.levels.forEach((l) => {
        BUILDING.heads.forEach((h) => { if (h.level === l.id) DEVICE_ORDER.push(h.id); });
        BUILDING.controllers.forEach((c) => { if (c.level === l.id) DEVICE_ORDER.push(c.id); });
    });

    function view(shift) {
        const row = checkShift(shift);
        const call = callOf(shift);
        const f = faultOf(call, shift.index);
        const phase = phaseOf(shift);
        const split = f.kind === 'talker' ? call.split : null;
        const route = f.net === null ? null : routeOf(f.net);
        const suspects = f.kind === 'talker' && call.suspects
            ? route.slice(call.suspects.lo, call.suspects.hi + 1) : null;
        const foundDevice = call.found && call.found.device ? call.found.device : null;

        const offline = [];
        const flaky = [];
        let online = 0;
        const devices = DEVICE_ORDER.map((id) => {
            const d = DEVICE[id];
            const head = isHead(d);
            const status = head ? null : statusOf(f, split, d);
            const stopped = call.stopped.indexOf(id) !== -1;
            let mark = null;
            if (id === foundDevice) mark = 'found';
            else if (!call.solved && suspects && suspects.indexOf(id) !== -1) mark = 'suspect';
            const address = head ? d.detail : d.address;
            let aria = d.label + ', ' + address + (status ? ', ' + status : '');
            if (mark === 'suspect') aria += ', suspect';
            else if (stopped) aria += ', stopped here';
            else if (mark === 'found') aria += ', found';
            if (!head) {
                const item = { id: id, short: d.short, address: d.address };
                if (status === 'offline') offline.push(item);
                else if (status === 'flaky') flaky.push(item);
                else online += 1;
            }
            return { id: id, kind: d.kind, level: d.level, label: d.label, address: address,
                status: status, stopped: stopped, mark: mark, aria: aria };
        });
        // The lists run in room order, not building order: building order
        // put the bottom of a list on a break's first offline controller on
        // half of Level 3's breaks (the engine spec measures it).
        const byRoom = (a, b) => LIST_RANK[a.id] - LIST_RANK[b.id];
        offline.sort(byRoom);
        flaky.sort(byRoom);

        const t = shiftTotals(shift);
        const score = [];
        shift.calls.forEach((k, i) => {
            if (!k.solved) return;
            const kf = faultOf(k, i);
            const m = movesOf(k);
            score.push({ call: i + 1, moves: m, par: parOf(kf), clean: isClean(k, kf),
                text: 'Call ' + (i + 1) + ': ' + plural(m, 'move') + '. ' + summaryOf(k.found) + '.' });
        });

        return {
            level: row.id,
            title: row.title,
            seed: shift.seed,
            intro: row.intro,
            rules: row.rules.slice(),
            chip: row.chip,
            startText: 'Level ' + row.id + ', ' + row.title + '. ' + jobTextOf(shift, 0),
            call: shift.index + 1,
            calls: shift.calls.length,
            phase: phase,
            jobText: jobTextOf(shift, shift.index),
            // A name-maybe shows 'maybe' while the call is open, and once a
            // stop has closed it, 'right' if the find was a break and still
            // 'maybe' if it was a failed port: a maybe is not one of the
            // call's wrong names, so the closed call shows as many 'wrong'
            // as moves.wrongNames counts.
            names: row.names.map((id) => {
                let state = 'open';
                if (call.wrong.indexOf(id) !== -1) state = 'wrong';
                else if (call.maybe && id === 'break') state = call.solved && call.found.type === 'break' ? 'right' : 'maybe';
                else if (call.named && id === rightName(f)) state = 'right';
                return { id: id, label: NAMES[NAME_IDS.indexOf(id)].label, state: state };
            }),
            unit: unitOf(call, f),
            evidence: row.evidence.slice(),
            devices: devices,
            lists: {
                offline: offline.length
                    ? { head: 'Supervisor: offline now (' + offline.length + ')', items: offline }
                    : { head: 'Supervisor: nothing is offline', items: [] },
                flaky: flaky.length
                    ? { head: 'Supervisor: flaky now (' + flaky.length + ')', items: flaky }
                    : { head: '', items: [] },
                online: online === 1 ? '1 controller is online.' : online + ' controllers are online.',
            },
            marks: call.found ? [copy(call.found)] : [],
            split: split === null ? null : {
                net: f.net, past: route[split], connected: route.slice(0, split + 1), cutOff: route.slice(split + 1),
            },
            suspects: suspects,
            moves: { stops: call.stops, splits: call.splits, wrongNames: call.wrong.length, total: movesOf(call) },
            par: parOf(f),
            last: call.last ? copy(call.last) : null,
            score: score,
            shift: {
                moves: t.moves,
                done: t.done,
                clean: t.clean,
                par: t.done ? t.par : null,
                target: t.done ? t.target : null,
                text: t.done ? shiftDoneText(shift) : '',
            },
        };
    }

    // ── The readout for the selected device ──────────────────────────
    function describe(shift, deviceId) {
        const row = checkShift(shift);
        const call = callOf(shift);
        const f = faultOf(call, shift.index);
        const phase = phaseOf(shift);
        const closed = phase === 'closed' || phase === 'done';
        if (deviceId === null) {
            let label = 'Pick a controller';
            if (phase === 'name') label = 'Name the problem first';
            else if (closed) label = 'This call is closed';
            return { id: null, act: { label: label, enabled: false } };
        }
        const d = deviceOf(deviceId);
        const head = isHead(d);
        let label;
        let enabled = false;
        if (phase === 'name') {
            label = 'Name the problem first';
        } else if (closed) {
            label = 'This call is closed';
        } else if (unitOf(call, f) === 'stop') {
            label = 'Stop at ' + d.short;
            enabled = true;
        } else if (head) {
            label = 'Pick a controller to split past';
        } else {
            label = 'Split the ' + NET[d.net].wire + ' past ' + d.short;
            enabled = true;
        }
        return {
            id: d.id,
            level: d.level,
            strong: d.label,
            rest: head ? ' · ' + d.detail : ' · ' + d.address + ' · ',
            status: head ? '' : statusOf(f, f.kind === 'talker' ? call.split : null, d),
            act: { label: label, enabled: enabled },
        };
    }

    // ── The scripted players, for the specs ──────────────────────────
    // Everything below takes a VIEW, never a shift, so a player cannot see
    // a fault even by mistake. A player reads the view it is given, the
    // building's fixed data and the prints in view.evidence, and nothing
    // else. Nothing below reads a shift, a call or a fault.
    const PLAYER_KINDS = ['walker', 'method', 'evidence'];

    // The walk order over the named nets: port order, each net's head
    // before it wherever the head changes. Over every net that is the
    // router, Trunk A's route, Trunk B's, Trunk C's, the switch, the IP
    // chain's route and the IP ring's. The walker follows the wire itself,
    // so his order is the real route.
    function walkOrder(netIds) {
        const out = [];
        let head = null;
        BUILDING.nets.forEach((n) => {
            if (netIds.indexOf(n.id) === -1) return;
            if (n.head !== head) { head = n.head; out.push(head); }
            n.route.forEach((id) => out.push(id));
        });
        return out;
    }
    const WALK = walkOrder(BUILDING.nets.map((n) => n.id));

    // Each print's runs as drawn, when the print is complete: the run's
    // net and its controllers in drawn order. null for a print that is
    // not complete. read() takes a route only from here, never from
    // BUILDING.nets[].route, so it knows a route only when a drawing on
    // offer shows it. Levels 2 and 3 offer a complete print of every net,
    // so there the two give the same routes, and Level 1 offers Trunk A's,
    // the one net that can be offline there. Prints are frozen, so this
    // is worked out once.
    const DRAWN = {};
    Object.keys(BUILDING.prints).forEach((id) => {
        DRAWN[id] = printComplete(id)
            ? BUILDING.prints[id].runs.map((run) => ({
                net: run.net,
                ids: run.stations.filter((s) => isDeviceStation(s) && !isHead(DEVICE[s])),
            }))
            : null;
    });

    function checkView(v) {
        if (!v || typeof v !== 'object' || !Array.isArray(v.devices) || !Array.isArray(v.evidence) || !Array.isArray(v.names)) {
            throw new Error('NetworkIsolation: not a view: ' + String(v));
        }
        return v;
    }

    function statusesOf(v) {
        const status = {};
        v.devices.forEach((d) => { status[d.id] = d.status; });
        return status;
    }

    // The reading the evidence supports: { name, first }, or null.
    //   1. Any controller flaky, or suspects already narrowed by a split
    //      (under an open split with the troublemaker cut off, nothing on
    //      the list is flaky, and view.suspects is set only on a
    //      troublemaker's call): talker. The suspects are view.suspects
    //      when set, otherwise the flaky net's controllers in the order of
    //      its complete print in the offer. first is their middle.
    //   2. Every controller on trunks A, B and C offline: router, first
    //      ROUTER.
    //   3. Exactly one net has offline controllers, and a complete print
    //      of it is in the offer. Take the offline ones in that print's
    //      order. Every controller on the run, the run a trunk, and the
    //      view offers 'whole': whole (one whole trunk offline, whichever
    //      its cause), first ROUTER. One, and not the last on the run:
    //      alone (one controller offline on its own, whichever its cause),
    //      first that controller. Two or more running unbroken to the end
    //      of the run: break, first the first of them.
    //   4. Anything else: null.
    function read(view) {
        const v = checkView(view);
        if (v.suspects !== null && v.suspects !== undefined && !Array.isArray(v.suspects)) {
            throw new Error('NetworkIsolation: not a view: suspects is ' + String(v.suspects));
        }
        const status = statusesOf(v);
        const runs = [];
        v.evidence.forEach((e) => {
            if (Object.prototype.hasOwnProperty.call(DRAWN, e) && DRAWN[e]) DRAWN[e].forEach((r) => runs.push(r));
        });
        // The one offered run that holds every id given, or null when an id
        // is on no complete print in the offer or the ids span two nets.
        const oneRun = (ids) => {
            let run = null;
            for (const id of ids) {
                const r = runs.find((x) => x.ids.indexOf(id) !== -1);
                if (!r || (run && r.net !== run.net)) return null;
                if (!run) run = r;
            }
            return run;
        };
        const ids = (word) => v.devices.filter((d) => d.status === word).map((d) => d.id);

        const flaky = ids('flaky');
        const narrowed = Array.isArray(v.suspects) && v.suspects.length > 0;
        if (flaky.length || narrowed) {
            let suspects = narrowed ? v.suspects : null;
            if (!suspects) {
                const run = oneRun(flaky);
                if (!run) return null;
                suspects = run.ids;
            }
            return { name: 'talker', first: suspects[Math.floor((suspects.length - 1) / 2)] };
        }

        const trunkRuns = TRUNKS.map((t) => runs.find((r) => r.net === t));
        if (trunkRuns.every((r) => r && r.ids.every((id) => status[id] === 'offline'))) {
            return { name: 'router', first: 'ROUTER' };
        }

        const offline = ids('offline');
        if (!offline.length) return null;
        const run = oneRun(offline);
        if (!run) return null;
        const dark = run.ids.filter((id) => status[id] === 'offline');
        const last = run.ids[run.ids.length - 1];
        if (dark.length === run.ids.length && TRUNKS.indexOf(run.net) !== -1 && v.names.some((n) => n.id === 'whole')) {
            return { name: 'whole', first: 'ROUTER' };
        }
        if (dark.length === 1 && dark[0] !== last) return { name: 'alone', first: dark[0] };
        if (dark.length >= 2 && dark.length === run.ids.length - run.ids.indexOf(dark[0])) {
            return { name: 'break', first: dark[0] };
        }
        return null;
    }

    function firstOpen(v) {
        const row = v.names.find((n) => n.state === 'open');
        if (!row) throw new Error('NetworkIsolation: no open name left in this view');
        return row.id;
    }

    function readingFor(kind, v) {
        const r = read(v);
        if (!r) throw new Error('NetworkIsolation: the ' + kind + ' player finds no reading in this view');
        return r;
    }

    // Naming (Level 3). walker: the first open name. method: talker when
    // anything is flaky, otherwise break (the lesson has two kinds of
    // job), and the first open name once that one is no longer open (a
    // 'wrong' or a 'maybe' name is skipped alike). evidence: what read()
    // reads.
    function nameFor(kind, v) {
        if (kind === 'walker') return firstOpen(v);
        if (kind === 'evidence') return readingFor(kind, v).name;
        const guess = v.devices.some((d) => d.status === 'flaky') ? 'talker' : 'break';
        const row = v.names.find((n) => n.id === guess);
        return row && row.state === 'open' ? guess : firstOpen(v);
    }

    // The walker's act. He never reads the list, except that with
    // readsNetwork the walk order keeps only the nets that have a
    // controller not online, each with its head: the walker plus Level
    // 2's idea and nothing else. Stop: the first device in the walk order
    // whose row is not stopped. Split: the next controller in the walk
    // order after view.last.device, or the first controller when
    // view.last is null or has no device (the first act after a name).
    function walkerAct(v, readsNetwork) {
        let order = WALK;
        if (readsNetwork) {
            const status = statusesOf(v);
            order = walkOrder(BUILDING.nets.filter((n) => n.route.some((id) => status[id] !== 'online')).map((n) => n.id));
        }
        if (v.unit === 'split') {
            const from = v.last && typeof v.last.device === 'string' ? order.indexOf(v.last.device) : -1;
            const next = order.slice(from + 1).find((id) => !isHead(DEVICE[id]));
            if (next === undefined) throw new Error('NetworkIsolation: the walker has no controller to split past');
            return next;
        }
        const stopped = {};
        v.devices.forEach((d) => { if (d.stopped) stopped[d.id] = true; });
        const next = order.find((id) => !stopped[id]);
        if (next === undefined) throw new Error('NetworkIsolation: the walker has stopped at every device on his walk');
        return next;
    }

    // The next move for the call in play: { type: 'name', id },
    // { type: 'act', device }, { type: 'next' } when the call is closed,
    // or null when the shift is done.
    function player(kind, view, opts) {
        if (PLAYER_KINDS.indexOf(kind) === -1) {
            throw new Error('NetworkIsolation: no player ' + String(kind) + ' in this game');
        }
        const v = checkView(view);
        if (v.phase === 'done') return null;
        if (v.phase === 'closed') return { type: 'next' };
        if (v.phase === 'name') return { type: 'name', id: nameFor(kind, v) };
        if (v.phase !== 'work') throw new Error('NetworkIsolation: no phase ' + String(v.phase) + ' in a view');
        if (kind === 'walker') return { type: 'act', device: walkerAct(v, !!(opts && opts.readsNetwork)) };
        return { type: 'act', device: readingFor(kind, v).first };
    }

    return {
        BUILDING: BUILDING,
        LEVELS: LEVELS,
        NAMES: NAMES,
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
        view: view,
        describe: describe,
        name: name,
        act: act,
        nextCall: nextCall,
        againText: againText,
        read: read,
        player: player,
        truth: truth,
    };
})();

if (typeof window !== 'undefined') { window.NetworkIsolation = NetworkIsolation; }
