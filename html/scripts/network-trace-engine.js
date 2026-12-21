// ──────────────────────────────────────────────────────────────────────
// network-trace-engine.js — Level 4, "Trace it out", of the find-the-fault
// game on /simulators/find-a-fault.html. Six calls at six
// made-up depots built from one set of plans. Each depot's trunk has one
// break, and nobody has a drawing of the wire. The player reads the
// supervisor's list (who is offline, with each one's address, and how
// many are online), the plan (every box with its address), the
// call's card and rules and, on calls 5 and 6, the one thing someone on
// site says, then stops at boxes, and may call the boss. A stop that misses
// says whether the trunk is live or dead there and, above the ceiling,
// where the wire goes on if live or comes in from if dead, as a place on
// the plan, never a box's name. Each call's score is set against a
// careful trace: the engine's own reading of the same screen (PERSON,
// below).
//
// Loaded as a *classic* script (no type="module"), AFTER the engine it
// stands on. The page adds, inside its {% block scripts %} and before its
// own inline IIFE,
//
//     <script src="/scripts/network-isolation-engine.js"></script>
//     <script src="/scripts/network-trace-engine.js"></script>
//
// and reaches the API through the window.NetworkTrace global, the only
// global this file creates. It is a FACADE over window.NetworkIsolation:
// newShift, nextShift, view, act, nextCall, describe and name handle a
// Level 4 shift here and pass every other level straight through, result
// untouched, but for one thing: on Levels 1 to 3, nextShift hands
// NetworkIsolation null in place of a prev whose level is 4 (that engine
// cannot read one). boss, settle and marks are Level 4's alone: boss and
// settle throw on a shift of any other level, and marks reads a Level 4
// view. LEVELS is the old engine's three rows plus Level 4's,
// and OPENING its three seeds plus Level 4's; BUILDING, againText,
// printText and notes are the old engine's own. A page that calls
// NetworkTrace wherever it called NetworkIsolation plays all four levels.
// network-isolation-engine.js is not changed by this file and does not
// know it exists, so Levels 1 to 3 deal and play exactly as before. For
// Level 4 this file takes two things from it: rng(), the seeded
// generator, and NAMES, so that name() knows a name id.
//
// PURE: no DOM, no timers, no storage, no Math.random, no clock. A shift
// is a pure function of (level, seed). Every rule of Level 4 and every
// sentence it prints lives in this file.
//
// THE SECOND VERSION (this file). The six depots are a ladder: calls 1
// to 4 are tidier depots than the fifth, each with one more thing to
// read than the last; call 5 is the level as it first shipped, draw for
// draw; call 6 is rougher. Each call opens on a card that says what is
// new at this depot and whether the boss knows it. The boss can be
// called at any time, for the price of one stop. The plan fills in from
// what the player has been told. See THE LADDER, THE BOSS and THE PLAN'S
// MARKS below.
//
// WHERE THE RULES ARE MEASURED. tests/network-trace-engine.spec.js (a
// pure-Node vm loader that loads the two engines together, as the page
// does). It holds, call by call: each numeric odd a call's rules or card
// state, against the wire that call deals, and the two a player sees
// differently from the draw (the heaters' side and where the rooms'
// numbering starts) to within 3 points of the figure the words give; the
// never-events behind the flat sentences; the line of a stop at every
// box, clause by clause against the hidden wire; the boss's answer of
// either kind after up to six stops of two walkers, rebuilt from the wire
// and the log; every hop marks() gives, against the view's own words and
// the wire; call 5 against the first version's deal, line for line, and
// its careful trace; the score and shift lines against the stops, the
// calls made and the careful trace; and the level's words (the intro, six
// cards, each call's rules, headings and groups, and one line of every
// shape a stop or the boss gives) against the spec's own written-out
// copy, so a changed word fails there.
//
// ── THE DEPOT (made up) ──────────────────────────────────────────────
// One plan, built six times. A ring of sixteen rooms round a vehicle bay:
// ring positions 0 to 15 run clockwise from the lobby on the south side,
// west first, and position p is Room 101 + p. Grid x runs east and y runs
// south. Each room's `side` is the hall it opens off: S, W, N or E.
// Three hall heaters hang one in each of the west, north and east halls
// (UH-1, UH-2, UH-3; a heater's `side` is its hall), and four air
// handlers stand in a row on the mezzanine over the bay (AH-1 at the west
// end to AH-4 at the east; their `side` is M). The panel in the bay,
// where the trunk starts, is not a box and is not on the list. PLAN
// below is all of this as frozen data for the page to draw. The second
// rule of every call ('This depot') tells the player that the odds are
// for depots like this one only and that real sites differ.
//
// ── THE WIRE (dealCall) ──────────────────────────────────────────────
// Each call is a depot with its own wire, dealt from the shift's seed
// through three generator streams: one for the wire, the numbers, the
// replaced rooms, the cable that broke and what the person on site says;
// a second for whether a splice in view took the break; a third for the
// owner's sentence about another trade, and nothing else. The draws in
// each stream come in a fixed order, used or not. What follows is call
// 5's deal, DEFAULTS; THE LADDER, below, says what each other call's row
// changes.
//   - From the panel every trunk goes up to the four air handlers along
//     the mezzanine (the bank) first, wired from either end, then down to
//     the rooms. The first crew took the rooms in ring order from a first
//     room, one way round. In half the depots a later job re-fed a stretch
//     of three to five rooms (never the first crew's first room or last):
//     the trunk takes them after all the other rooms, from either end.
//   - The three heaters run along the hall ceiling (the heater run),
//     wired from either end, and always after a room: between two rooms
//     or after the last, so a room always follows the bank. Two times in
//     three the last room before the heaters is drawn from the side of
//     the first heater reached; otherwise the heater run comes after any
//     room, that side's three included, so the player sees the side hold
//     on 2/3 + 1/3 x 3/16 of calls, nearly three in four.
//   - Numbers: the air handlers are MAC 1 to 4; the rooms MAC 5 to 20
//     round the ring from a seam (half the time drawn at the trunk's first
//     room, otherwise at any room, that one included: over half the time
//     as the player sees it), rising with the wire three times in four;
//     the heaters MAC 21 to 23. The air handlers' and the heaters' numbers
//     each rise along the wire three times in four. In one depot in four a
//     stretch of four or five rooms has its numbers shuffled out of order,
//     if at least three rooms of the stretch still have a MAC.
//   - One, two or three rooms (3, 4 and 3 depots in ten) have an IP
//     controller: off the trunk, online, no MAC. Above each the old trunk
//     is spliced through, or ends if nothing came after. One splice in
//     four is well hidden, and a stop there shows nothing.
//   - The break: at least three trunk boxes stay online and three go
//     offline, and never between two heaters or two air handlers, so the
//     bank, the trunk's first four boxes, is always online. On one call in
//     three where a splice that shows can take it within those limits,
//     one such splice has come apart; otherwise a cable broke between two
//     places the trunk shows. A well-hidden splice never comes apart (the
//     owner, 2026-12-02: "A hidden splice should never be the problem, if
//     it's hidden, it's good workmanship and should stay together.").
//   - Someone on site says one thing, and it is true unless it is said
//     with "I think": whether a later job happened or not, or the side of
//     rooms the trunk comes down to from the mezzanine, said outright as a
//     memory or as "I think" (right nine times in ten). On one call in
//     four that has both a right and a wrong side with a box offline, the
//     owner instead says another trade had the ceiling open along a side,
//     a right side three times in four (the owner, 2026-12-02: "I would
//     say it's a 75% chance that's where the break is if the devices
//     there are offline").
// Call 5's rules (WORDS[4].rules) state each of these to the player.
//
// ── THE LADDER (LADDER, oddsOf, WORDS) ───────────────────────────────
// The deal above is call 5's. Every call draws the same draws in the
// same order from the same three streams; a call's row of LADDER only
// changes the number a draw is held against, so no row adds, moves or
// skips a draw. oddsOf(i) is DEFAULTS with call i + 1's row laid over it.
//   Call 1, Depot A: in order. The heater run comes after the last room,
//     no later job, no replaced room, every set of numbers rises along
//     the wire from the trunk's first room, and nobody speaks.
//   Call 2, Depot B: the heater run can come after any room.
//   Call 3, Depot C: and rooms have been replaced (their splices come
//     with them, at the level's own odds).
//   Call 4, Depot D: and the numbers were set as the boxes were started
//     up: a stretch of rooms out of order in one depot in four, the two
//     sets of unit numbers against the wire one time in four.
//   Call 5, Depot E: the level as it was (an empty row).
//   Call 6, Depot F: a later job for certain, room numbers that start at
//     any room and run either way, three replaced rooms, one splice in
//     ten well hidden, a splice in view come apart on half the calls
//     where one can, and nobody speaks of a later job.
// WORDS[i] is call i + 1's card, rules, headings and groups: the rules a
// call shows state that call's row and no other, and PERSON on a call
// reads that call's row and no other (open(), through view.call).
//
// ── THE BOSS, boss(shift) ────────────────────────────────────────────
// A button from the start of every call. A counted call costs PRICE (one
// stop) and is added to the call's total; the careful trace never calls.
// BOSS_KNOWS says, call by call, whether he knows the depot (he does not
// on calls 1, 3 and 5; he does on 2, 4 and 6), and the card's last
// sentence tells the player which.
//   Where he knows the depot he draws the wire: at most REACH (three)
//     places, in the order the trunk runs, onward from the stop that read
//     live furthest along the trunk, and no further than a stop that read
//     dead or the trunk's end. With no live stop but a dead one, the three
//     places that lead in to the dead stop nearest the panel. Before any
//     stop has read the trunk, the first three places after the bank's
//     last air handler. A replaced room is one of the three, and it is
//     worded "above 108", as the drawing's first place is when it is one.
//     'The boss: "From X the trunk runs to P1, then P2, then P3."', with
//     ", where you read it dead" before the full stop where it applies.
//     (A drawing from the bank or on from a live stop stops short of the
//     trunk's last place, since three on the trunk are offline past the
//     break, and one that leads in ends on a dead stop. A drawing is three
//     places, or two where it ends on the dead stop next to a splice that
//     came apart.) He says where the wire runs and never where the break
//     is, though his drawing can run past it. A call that would put no hop
//     on the plan that is not already there is not counted ('boss-same',
//     BOSS_NOTHING).
//   Where he does not know it he names one controller, once a call: the
//     place not yet stopped at where the trunk shows and a stop does not
//     find, the fewest hops from the break, the dead side on a tie. Any
//     further call on that call is not counted: before the named stop is
//     made he repeats the name, and after it he says he has said what he
//     would do (BOSS_NAMED). Where no such place is left before he has
//     named one, he says so (BOSS_NOWHERE, `name: null`), not counted.
//   On a closed call a call to the boss says where the break is, as a
//     stop on a closed call does ('done', not counted).
// After five counted stops on a call with no find, the fifth miss carries
// a line in `note`, once: FIVE_STOPS where no call to the boss has been
// counted on this call and one made then would be, else
// FIVE_STOPS_CALLED, which names no boss and no price.
//
// ── THE PLAN'S MARKS, marks(view) ────────────────────────────────────
// What the page may draw on the plan while a call is open, worked out
// from the view alone: the words of each stop's line, what the boss
// said, and the find. { stops: [{ id, state ('live' | 'dead' |
// 'nothing'), end, dir ('out' | 'in' | null), place (the line's words for
// where), fits: [ids the place fits] }], hops: [{ from, to, by: 'line' |
// 'boss' | 'find' }], named: [ids the boss named], drawn: [{ run: [ids]
// }], found: { up, down, at } or null }. A line gives a hop only when
// its place fits exactly one box; otherwise the mark carries the boxes
// that fit and no hop. A name gives no hop. A hop's `from` is the
// end nearer the panel. A hop by 'line' or 'boss' joins two neighbours
// on the wire; a hop by 'find' joins the break's two ends, which can have
// a well-hidden splice between them.
//
// ── THE LINE (dirKey, phrase) ────────────────────────────────────────
// dirKey(from, to) names the PLACE the cable heads for from box `from`,
// as a key, and phrase(from, key, out) words it ("goes on" when out,
// "comes in" otherwise). Two boxes can share a place: "over to the north
// side" fits six rooms. That is the point: the line says where on the
// plan, and the MACs and the plan say which box.
//
// ── A STOP, act(shift, id) ───────────────────────────────────────────
// One trip to one box. Codes: done · repeat · nothing · found · live ·
// dead. A stop at a new box costs one; a repeat and a stop on a closed
// call are free. Where the trunk shows, a stop finds a break in the cable
// from that box to the next place the trunk shows, on either side; a
// splice that shows and has come apart is found only at its own room. A
// miss says live or dead, and where the wire goes on if live or comes in
// from if dead; where the trunk ends, a miss says so, unless the end is
// well hidden. A stop at a replaced room with a well-hidden splice (or
// end) shows nothing. A result is { code, counted, text, device, moves
// (the call's total so far: its stops, plus PRICE for each counted call
// to the boss), solved }, and on the fifth counted miss of a call `note`
// (THE BOSS, above). Unlike Levels 1 to 3 there is no `reason`.
//
// ── THE SCORE: par is a careful trace ────────────────────────────────
// A call's par is the number of stops PERSON takes on it, on a copy of
// the call. It is worked out by settle(shift) and nowhere else while a
// call is open or as it closes: opening a call, a stop and a call to the
// boss never wait on it. The page calls settle after it has painted: in
// idle time while the call is open (the figure is kept and nulls come
// back), or straight after the find is on screen. How long it takes
// depends on the seed, because the copy replays the careful trace, which
// re-reads the screen at every stop. In Node on a desktop, over seeds 1
// to 2,000, run to run: calls 1 to 4 under 7 ms; call 5 about 4 ms on
// average, the slowest 0.13 to 0.15 s; call 6 about 7 ms on average, the
// slowest 0.16 to 0.36 s. Bounds on those runs only, and a phone is
// slower. The typed columns the reader grows
// for this (open(), below) are kept for the next reading and never
// shrunk. A find's line does not carry the score. settle's score line is
// "One stop." or "N stops.", then "A careful trace takes the same here."
// or "... takes P here." (plus a sentence of advice when the player took
// more); on a call where the boss was called it is "N stops and a call to
// the boss: T in all. A careful trace takes P here and never calls.",
// whatever T comes to. After call 6 settle (and nextCall) give the
// shift's line: the stops by pair of calls, or, where the boss was called
// on the shift, the calls to him and what each pair cost in all, price
// included, so the pairs add up to the total; then the careful trace's
// figure, by pair too.
//
// ── PERSON, the careful trace ────────────────────────────────────────
// PERSON takes a view() and nothing else: never a shift, never the hidden
// wire. open(view) lists every wire and break the opening screen allows,
// each weighted by the odds the rules state and nothing else. What a line
// or a person says is read back from its WORDS (readLine, readSays): the
// view carries no key and no meaning tag. Each stop's line re-weighs the
// list (update). PERSON then sketches the single likeliest wire and stops
// where that sketch puts the break: a replaced room in the sketch's gap
// first, else its last online box, else its first offline box (its first
// offline box first when, leaving out the stops that showed nothing, its
// last two stops both missed on the live side), and failing all of those
// the box most likely to find. It never stops twice at one box: every
// pick skips the boxes already stopped at. PERSON is a function of the
// view's call, devices, says and log. Every call has a box where a stop
// finds the break, so a par copy closes within 23 stops; parOf's guard,
// which throws once its loop has run more than 40 times, is a backstop
// that play cannot reach.
//
// ── THE VIEW, the hiding boundary ────────────────────────────────────
// view(shift) for Level 4 is built fresh as plain data each time. While a
// call is open it carries WORDS only: no wire, no break, no direction
// key on a line, no meaning tag on what a person says (the engine keeps
// its own copy of each meaning in the hidden call). Once a call is
// closed, view().reveal carries that call's wire, its splices and its
// break, so the page can draw how the trunk really ran. The fields:
//   level 4, title, seed, intro (the level's, the same on every call)
//   card         this call's card: one sentence about the depot, what is
//                new here, and a last sentence that says whether the boss
//                knows the depot
//   rules        this call's rules (they grow down the ladder)
//   heads        one short heading per rules paragraph, in order
//   ruleGroups   [{ label, count }] over this call's rules in order, for
//                the page to fold the panel into one disclosure a group;
//                the counts sum to rules.length
//   chip
//   call (1 to 6), calls (6), depot ('A' to 'F'),
//   phase 'work' | 'closed' | 'done' (done: call 6 closed)
//   jobText      "Call N of 6, Depot X. N controllers are offline."
//   unit 'stop', evidence ['list', 'addresses', 'says'] (no drawing)
//   says         [{ who, text }]: one on calls 5 and 6, none before
//   devices      23 rows in list order (rooms 101 to 116, UH-1 to UH-3,
//                AH-1 to AH-4): { id, kind, side, x, y, label, short,
//                address ('MAC n' or 'IP 10.0.4.n'), ip (boolean), mac
//                (number, or null when ip), status ('online' or
//                'offline'), stopped (boolean) }
//   lists        { offline: { head, items: [{ id, short, address }] },
//                  online: 'N controllers are online.' }
//   log          [{ device, code, text }], this call's stops that missed
//                (a find is not logged)
//   notes        earlier calls of the shift: [{ depot, offline: [ids],
//                log, found }]
//   moves        { stops, boss (counted calls), total (stops + price x
//                boss) }
//   boss         { knows (boolean), price (1), calls: [what he has said
//                on this call, counted calls only, in order: { kind:
//                'name', name, after, text } or { kind: 'wire', from,
//                stretch: [ids], to, after, text }; after is the number
//                of stops made before the call], nowhere (boolean: true
//                only on an open call where he does not know the depot,
//                has named nobody, and has nobody left to name, so a call
//                to him now is BOSS_NOWHERE and free) }
//   par          null while the call is open; once it is closed, the
//                careful trace's stops if settle (or nextCall on call 6)
//                has worked them out, whether before or after the find,
//                and null until then
//   score        null whenever par is, else the call's score line
//   last         the last result of act or name on this call, or null (a
//                call to the boss is not kept here)
//   marks        [] while open, then [found]: { type: 'break', net: 'D',
//                up, down, at } (at: the room whose splice came apart, or
//                null). Not to be confused with marks(view), below.
//   reveal       only once the call is closed: { wire: [ids, panel end
//                first], splices: [{ id, hidden }] in wire order, break:
//                { up, down, at } }
// It has no `names`, `startText`, `shift`, `split` or `suspects`.
//
// ── API (window.NetworkTrace) ────────────────────────────────────────
//
//   Data (frozen)
//     LEVELS     NetworkIsolation.LEVELS' three rows (the same objects),
//                then the Level 4 row: { id: 4, title, button, names: [],
//                chip, evidence, intro, heads, rules, plan: 'depot',
//                ruleGroups }. Its heads, rules and ruleGroups are call
//                1's; the page reads each call's from view(). `plan` and
//                `ruleGroups` are on the Level 4 row only, so a page
//                branches on the row, never on a level number.
//     OPENING    { 1: 9, 2: 36, 3: 291, 4: 3440 }, the seed each level
//                opens on (Levels 1 to 3 as NetworkIsolation.OPENING)
//     PLAN       the depot: { boxes: [{ id, kind ('room' | 'heater' |
//                'bank'), side, x, y, label, short }] in list order,
//                ring: room ids by ring position, heaterHall: { heater
//                id: side }, mezzanine: air handler ids west to east,
//                panel: { id, x, y, label }, sides: { N: 'north', ... } }
//     BUILDING   NetworkIsolation.BUILDING (Levels 1 to 3's building)
//
//   Playing. Level 4 below; any other level is NetworkIsolation's, but
//   for boss, settle and marks, which are Level 4's alone.
//     newShift(level, seed)      → shift. seed is read as an unsigned
//                                  32-bit value; the same arguments give
//                                  deep-equal shifts. Works out no par.
//                                  A level that is not a number throws
//                                  here, and is not passed through.
//     nextShift(level, seed, prev) → newShift(level, seed) when prev is
//                                  null or not a Level 4 shift (a prev
//                                  that fails the shape check below is
//                                  not one); otherwise steps the seed by
//                                  one, up to 64 times, while call 1 opens
//                                  on the same screen as prev's call 1
//                                  (every address and status, and what is
//                                  said). The shift carries the seed it
//                                  was dealt from.
//     view(shift)                → the view above
//     act(shift, id)             → a stop's result (above), with `note`
//                                  on the fifth counted miss of a call. An
//                                  id that is not a string, or names no
//                                  box, throws an Error that names it (as
//                                  'that' when String() cannot turn it
//                                  into words).
//     boss(shift)                → a call to the boss (THE BOSS, above).
//                                  On an open call: { code, counted, kind
//                                  ('name' | 'wire'), text, moves (the
//                                  call's total, this call included),
//                                  solved: false } plus `name` (null when
//                                  he has nowhere to send the player), or
//                                  `from`, `stretch` and `to` (from is
//                                  null on a lead-in, to is null
//                                  otherwise). Codes: boss (counted) ·
//                                  boss-same (nothing new, a repeat, or
//                                  nowhere left: not counted). A free
//                                  "nothing to add" answer (boss-same,
//                                  kind 'wire') still carries `from`,
//                                  `stretch` and `to`: the drawing he
//                                  would have given, every hop of it
//                                  already on the plan. The page reads
//                                  none of the three from an answer (it
//                                  draws from marks(view)); the engine
//                                  spec holds them against the wire on
//                                  that answer too, so they stay. On a
//                                  closed call: { code: 'done', counted:
//                                  false, kind: null, text, moves,
//                                  solved: true }. Throws on any other
//                                  level.
//     settle(shift)              → { par, score, shift }. On an open call
//                                  it works the par out, keeps it and
//                                  returns nulls. On a closed call: the
//                                  par, the score line, and on call 6 the
//                                  shift's line (else null). The only
//                                  place a par is worked out while a call
//                                  is open or as it closes. Throws on any
//                                  other level.
//     marks(view)                → what the plan may show (THE PLAN'S
//                                  MARKS, above). Takes a Level 4 view,
//                                  so it cannot read the wire.
//     nextCall(shift)            → { code, counted, text }: next · not-yet
//                                  · shift-done (fills in any par the page
//                                  never asked for, for the shift's line)
//     describe(shift, id)        → the readout for a selected box: { id,
//                                  level: null (the depot has no floors),
//                                  strong: label, rest: ' · ' + address
//                                  + ' · ', status, act: { label:
//                                  'Stop at ' + short, enabled } }. With
//                                  id null: { id: null, act }. On a
//                                  closed call act is 'This call is
//                                  closed', not enabled. Any other id that
//                                  is not a string, or names no box,
//                                  throws as act's does.
//     name(shift, nameId)        → as on Level 1, which also has no
//                                  names: { code: 'no-names', counted:
//                                  false, text, reason: '' }, or code
//                                  'done' on a closed call. An unknown
//                                  name id throws. The no-names text is
//                                  Level 4's own: 'This level has one
//                                  kind of problem, a break in the trunk.
//                                  Go and find it.'
//     againText(moves, before)   → NetworkIsolation.againText, for every
//                                  level. A Level 4 view has no shift
//                                  total: a closed call's stops are its
//                                  note's log length plus one (its find),
//                                  and the call in play's are moves.stops.
//     printText, notes           → NetworkIsolation's (drawings of Levels
//                                  1 to 3; Level 4 has none)
//
//   For the spec only
//     truth(shift)               → Level 4: a copy of the call in play's
//                                  hidden deal (the wire W as box indices,
//                                  ip, mac, the break lNode / fNode / at,
//                                  says with what each asserts, and the
//                                  deal's other draws). Levels 1 to 3:
//                                  NetworkIsolation.truth. The page must
//                                  never call it.
//
//   A shift is plain data: { level: 4, seed, index (the call in play),
//   calls: [ { deal, stops, stopped, log, solved, found, last, par (null
//   until settle or nextCall works it out), boss: [what he has said],
//   paid (counted calls), nudged (the five-stops line has been given) } ]
//   }. view, settle, describe and truth read it; act, boss, settle,
//   nextCall and name change it; marks never sees it. A call whose par is
//   -1 is a reading copy (parOf's): nothing works out a par for it, it
//   never calls the boss, and its score line stops after the stops.
//   The shape check: view, act, boss, settle, nextCall, describe, name
//   and truth, handed a value whose level is 4, first check in constant
//   time that it is an object with an integer index from 0 to 5 and
//   calls an array of 6, and otherwise throw 'NetworkTrace: not a
//   shift'. Failing that check is what is refused by name. A shift that
//   passes it but is broken inside (a call that has lost its deal, say)
//   is outside the contract: handed one, the facade may throw, often a
//   bare TypeError, and when act throws on it the shift is as it was,
//   since act makes every read before its first change.
//
// Consumers: simulators/find-a-fault.html.
// Tests: tests/network-trace-engine.spec.js (pure-Node vm loader, with
// network-isolation-engine.js loaded first in the same context).
// ──────────────────────────────────────────────────────────────────────

'use strict';

const NetworkTrace = (function () {
    'use strict';

    // The engine this one stands on: loaded first, as a classic script, so
    // its global is in scope here (and on window in a browser).
    const NI = typeof NetworkIsolation !== 'undefined' ? NetworkIsolation
        : (typeof window !== 'undefined' ? window.NetworkIsolation : undefined);
    if (!NI) throw new Error('NetworkTrace: load /scripts/network-isolation-engine.js first');

    function deepFreeze(o) {
        Object.keys(o).forEach((k) => {
            const v = o[k];
            if (v && typeof v === 'object' && !Object.isFrozen(v)) deepFreeze(v);
        });
        return Object.freeze(o);
    }

    // ── The plan: one made-up depot, built six times ─────────────────
    // Nodes 0..15 are the rooms by ring position, 16..18 the hall heaters,
    // 19..22 the air handlers on the mezzanine over the bay.
    const NODES = [];
    function room(p, side, x, y) {
        NODES[p] = { n: p, id: String(101 + p), kind: 'room', side: side, x: x, y: y, short: String(101 + p), label: 'Room ' + (101 + p) };
    }
    room(0, 'S', 2.5, 4); room(1, 'S', 1.5, 4);
    room(2, 'W', 0, 3); room(3, 'W', 0, 2); room(4, 'W', 0, 1);
    for (let i = 0; i < 6; i++) room(5 + i, 'N', 1 + i, 0);
    room(11, 'E', 7, 1); room(12, 'E', 7, 2); room(13, 'E', 7, 3);
    room(14, 'S', 5.5, 4); room(15, 'S', 4.5, 4);
    [['W', 1, 2], ['N', 3.5, 1], ['E', 6, 2]].forEach((u, i) => {
        NODES[16 + i] = { n: 16 + i, id: 'UH-' + (i + 1), kind: 'heater', side: u[0], x: u[1], y: u[2], short: 'UH-' + (i + 1), label: 'Hall heater UH-' + (i + 1) };
    });
    for (let i = 0; i < 4; i++) {
        NODES[19 + i] = { n: 19 + i, id: 'AH-' + (i + 1), kind: 'bank', side: 'M', x: 2.6 + 0.6 * i, y: 2.4, short: 'AH-' + (i + 1), label: 'Air handler AH-' + (i + 1) };
    }
    const ROUTER = { id: 'PANEL', x: 3.5, y: 3.2, label: 'the panel in the bay' };
    const N_OF = {};
    NODES.forEach((d) => { N_OF[d.id] = d.n; });
    const SIDEWORD = { N: 'north', E: 'east', S: 'south', W: 'west' };
    const isRoom = (n) => n < 16;
    const isUH = (n) => n >= 16 && n <= 18;
    const isAH = (n) => n >= 19;

    // ── The line: which way the wire leaves a box ────────────────────
    // dirKey(from, to) is the PLACE the cable heads for, as a key. Two
    // different boxes can share a key: that is the point.
    //   R:<side>:<end>  a room further along the same hall, toward an end
    //   S:<side>        a room on another side (from a room), a room on
    //                   that side (from a heater or the bank)
    //   H               a hall heater, from a room or the bank
    //   HH:<side>       the next heater, along the hall ceiling
    //   M               the mezzanine, from a room or a heater
    //   B:<end>         the next air handler along the bank
    // On the wire the bank comes first and a room follows it, so a line at
    // an air handler only says where the wire goes on (B, or S to the first
    // room), and only the first room's line names the mezzanine (M, coming
    // in). phrase() words every key both ways all the same, because
    // table(), below, needs every key in both directions to read a line
    // back.
    // endWord: along a south or north hall, or the bank, east or west; along
    // a west or east hall, north or south.
    function endWord(from, to) {
        const a = NODES[from];
        const b = NODES[to];
        if (a.side === 'N' || a.side === 'S' || a.side === 'M') return b.x > a.x ? 'east' : 'west';
        return b.y > a.y ? 'south' : 'north';
    }
    function dirKey(from, to) {
        if (isRoom(to)) {
            if (isRoom(from) && NODES[from].side === NODES[to].side) return 'R:' + NODES[to].side + ':' + endWord(from, to);
            return 'S:' + NODES[to].side;
        }
        if (isUH(to)) return isUH(from) ? 'HH:' + NODES[to].side : 'H';
        return isAH(from) ? 'B:' + endWord(from, to) : 'M';
    }
    // The words for a key, as seen from `from`. out: the wire goes on ...;
    // in: the wire comes in ...
    function phrase(from, key, out) {
        const p = key.split(':');
        const f = NODES[from];
        // "further toward": a direction from the box you are at, never where the room sits in its hall
        if (p[0] === 'R') return (out ? 'to' : 'from') + ' a room further toward the ' + p[2] + ' end of the ' + SIDEWORD[p[1]] + ' hall';
        if (p[0] === 'S') {
            if (f.kind === 'room') return (out ? 'over to the ' : 'from the ') + SIDEWORD[p[1]] + ' side';
            if (f.kind === 'heater') return (out ? 'into a room on the ' : 'from a room on the ') + SIDEWORD[p[1]] + ' side';
            return out ? 'down to the ' + SIDEWORD[p[1]] + ' side' : 'from the ' + SIDEWORD[p[1]] + ' side below';
        }
        if (p[0] === 'H') {
            // From a room the wire only ever meets the heater run at one of
            // its two ends (UH-1 or UH-3), so the phrase says so; "the hall"
            // alone read as the heater in this room's own hall. No comma: a
            // find carries the same words mid-sentence. The bank never meets
            // the heater run (a room always follows it), so these are the
            // words for every H.
            return out ? 'out into the hall to one end of the heater run' : 'from one end of the heater run in the hall';
        }
        if (p[0] === 'HH') return 'along the hall ceiling ' + (out ? 'to the ' : 'from the ') + SIDEWORD[p[1]] + ' hall';
        if (p[0] === 'M') return out ? 'up to the mezzanine' : 'from the mezzanine';
        if (p[0] === 'B') return (out ? 'to' : 'from') + ' the next air handler along the bank, toward the ' + p[1] + ' end';
        throw new Error('NetworkTrace: no words for ' + key);
    }

    // ── The odds the rules state. DEFAULTS is the fifth depot's row, the
    // level as it was dealt before the ladder; LADDER (below) lays a row
    // over it for each of the other calls. The deal and PERSON use a
    // call's own row and nothing else. ────────────────────────────────
    const DEFAULTS = Object.freeze({
        P_LATER: 0.5,         // a later job re-fed a stretch
        P_UHSIDE: 2 / 3,      // the last room before the heaters is on the first heater's side
        P_SEAM: 0.5,          // the rooms' numbering starts at the trunk's first room
        P_NUMDIR: 0.75,       // the room numbers go up the way the wire runs
        P_UNITDIR: 0.75,      // the heaters' and air handlers' numbers go up along the wire
        P_NORHYME: 0.25,      // a stretch with its numbers in no order
        P_HIDDEN: 0.25,       // a splice that is well hidden
        P_SPLICE: 1 / 3,      // the break is AT a splice (it has come apart), on calls where a splice IN VIEW can take it
        P_TRADE: 0.25,        // the owner says another trade had the ceiling open along a side, on calls where he can
        P_TRADE_HIT: 0.75,    // the owner's own number: a stop at some room on that side, or the heater in its hall, finds the break
        P_IP: Object.freeze([0.3, 0.4, 0.3]), // one, two or three replaced rooms
        P_SAYS: 1,            // someone on site has something to say
        P_THINK: 0.9,         // someone who says "I think" is right
        MIN_SIDE: 3,          // at least this many controllers stay online, and at least this many go offline
        // What an orderly depot switches off. Each of the three is at
        // the level's old behaviour here, and none adds, moves or skips a
        // draw: that is what keeps call 5 the deal it always was.
        UNITS_U: 'any',       // where the heater run sits: 'any' (the rule above) or 'last' (after the last room)
        P_IP0: 0,             // no room has been replaced
        SAYS_KINDS: Object.freeze([0, 1, 2]), // what the person on site can speak of: 0 a later job, 1 the side the trunk comes down to, 2 the same with "I think"
    });

    // ── The ladder: six depots, orderly to rough ─────────────────────
    // A row of odds for each call, laid over DEFAULTS. Call 5's row is
    // empty: it is the level as it was dealt before the ladder, draw for
    // draw. Calls 1 to 4 are tidier depots than that, each adding one
    // named thing to the last; call 6 is rougher.
    const ORDERLY = { UNITS_U: 'last', P_SEAM: 1, P_NUMDIR: 1, P_UNITDIR: 1, P_LATER: 0, P_NORHYME: 0, P_IP0: 1, P_SAYS: 0, P_TRADE: 0 };
    const LADDER = deepFreeze([
        // call 1, Depot A: everything in order
        Object.assign({}, ORDERLY),
        // call 2, Depot B: the heater run can come after any room
        Object.assign({}, ORDERLY, { UNITS_U: 'any' }),
        // call 3, Depot C: and rooms have been replaced (the splices that brings, at the level's own odds)
        Object.assign({}, ORDERLY, { UNITS_U: 'any', P_IP0: 0 }),
        // call 4, Depot D: and the numbers were set as the boxes were commissioned: a stretch of rooms out of
        // order in one depot in four, the heaters' and the air handlers' numbers against the wire one time in four
        Object.assign({}, ORDERLY, { UNITS_U: 'any', P_IP0: 0, P_NORHYME: 0.25, P_UNITDIR: 0.75 }),
        // call 5, Depot E: the level as it was
        {},
        // call 6, Depot F: a later job for certain, numbering that starts anywhere and runs either way, three
        // replaced rooms, poor splices (nine in ten show, and one has come apart on half the calls where one can),
        // and nobody to speak of a later job (a tech speaks of the side the trunk comes down to, or the owner of
        // another trade)
        { P_LATER: 1, P_SEAM: 0, P_NUMDIR: 0.5, P_IP: [0, 0, 1], P_HIDDEN: 0.1, P_SPLICE: 0.5, SAYS_KINDS: [1, 2] },
    ]);
    const CALL_ODDS = deepFreeze(LADDER.map((row) => Object.assign({}, DEFAULTS, row)));
    function oddsOf(c) {
        return CALL_ODDS[c];
    }
    // On calls 2, 4 and 6 the boss knows the depot and draws wire; on calls
    // 1, 3 and 5 he has never been there and names one controller.
    const BOSS_KNOWS = Object.freeze([false, true, false, true, false, true]);
    const PRICE = 1;            // a counted call to the boss costs this many stops, on every call
    const REACH = 3;            // the most places one drawing shows: the owner picked "Two or three devices" on 2026-12-10 (rulings section 43)
    // Said once a call, with the fifth stop that does not find; the short
    // form where the boss has been called on this call already, or where
    // a call made now would not be counted.
    const FIVE_STOPS = 'Five stops and no find. A call to the boss costs one stop.';
    const FIVE_STOPS_CALLED = 'Five stops and no find.';
    // A call that is not counted and costs nothing.
    const BOSS_NOTHING = 'The boss has nothing to add to your plan from there. Make another stop first.';
    const BOSS_NAMED = 'The boss has said what he would do. He does not know this depot.';
    // a first call on a name call with nowhere left to send the player: he has said nothing yet, so BOSS_NAMED would be false
    const BOSS_NOWHERE = 'The boss: "I do not know that depot, and you have stopped everywhere I would send you."';

    // ── The deal ─────────────────────────────────────────────────────
    function ringWalk(k, d) {
        const a = [];
        for (let i = 0; i < 16; i++) a.push((((k + d * i) % 16) + 16) % 16);
        return a;
    }
    function roomOrder(k, d, later) {
        const base = ringWalk(k, d);
        if (!later) return base;
        const moved = base.slice(later.s, later.s + later.len);
        if (later.rev) moved.reverse();
        return base.slice(0, later.s).concat(base.slice(later.s + later.len), moved);
    }
    const U_RUN = { 1: [16, 17, 18], '-1': [18, 17, 16] };
    const M_RUN = { 1: [19, 20, 21, 22], '-1': [22, 21, 20, 19] };
    // The wire: from the panel up to the bank first, wired from end dirM,
    // then the room order R with the heater run at gap gU. Gap g sits
    // before R[g], and the heater run's gaps are 1 to 16 (gap 16 is after
    // the last room), so a room always follows the bank. The bank first on
    // every trunk is a rule the owner agreed to on 2026-12-09, for his
    // reason: "MAC1 is almost always the easiest to find, normally in a
    // mechanical space or near the end of a building".
    function wireOf(R, gU, dirU, dirM) {
        const W = M_RUN[dirM].slice();
        for (let g = 0; g <= 16; g++) {
            if (g === gU) W.push.apply(W, U_RUN[dirU]);
            if (g < 16) W.push(R[g]);
        }
        return W;
    }
    // MAC of the room at ring position p, numbered from the seam edge
    // (between positions e and e+1) going numDir: the rooms are MAC 5 to 20
    // (the air handlers have 1 to 4).
    function ringMac(p, e, numDir) {
        return numDir === 1 ? ((p - (e + 1) + 32) % 16) + 5 : ((e - p + 32) % 16) + 5;
    }

    // next: the stream that deals the wire, the numbers, the replaced rooms,
    // the cable that broke and what the person on site says. next2: whether
    // a splice in view took the break. next3: the owner's sentence about
    // another trade, and nothing else. Every draw is taken in this order
    // whether or not it is used.
    function dealCall(next, next2, next3, opt) {
        const d = next() < 0.5 ? 1 : -1;
        const k = Math.floor(next() * 16);
        const rl = next(); const r1 = next(); const r2 = next(); const r3 = next();
        let later = null;
        if (rl < opt.P_LATER) {
            const len = 3 + Math.floor(r1 * 3);
            later = { s: 1 + Math.floor(r2 * (15 - len)), len: len, rev: r3 < 0.5 };
        }
        const R = roomOrder(k, d, later);
        const dirU = next() < 0.5 ? 1 : -1;
        const dirM = next() < 0.5 ? 1 : -1;
        const ru1 = next(); const ru2 = next(); const ru3 = next();
        let gU;
        if (opt.UNITS_U === 'last') gU = 16;
        else if (ru1 < opt.P_UHSIDE) {
            const side = dirU === 1 ? 'W' : 'E';
            const gaps = [];
            for (let g = 1; g <= 16; g++) if (NODES[R[g - 1]].side === side) gaps.push(g);
            gU = gaps[Math.floor(ru2 * gaps.length)];
        } else {
            // One draw, sixteen places (gaps 1 to 16) equally likely: where
            // the draw times 17 is 1 or more, its whole part is the gap, and
            // the first seventeenth of the draw is spread over the sixteen,
            // so each gap gets 1/17 + 1/(17 * 16) = 1/16.
            const g17 = ru3 * 17;
            gU = g17 >= 1 ? Math.floor(g17) : 1 + Math.floor(g17 * 16);
        }
        // Three draws that place nothing, taken in their turn. They hold
        // every later draw at its place in the stream: without them every
        // seed deals a different depot, and each figure the specs write out
        // for a seed moves.
        next(); next(); next();
        const W = wireOf(R, gU, dirU, dirM);

        // numbers
        const entryEdge = d === 1 ? (k + 15) % 16 : k;
        const rs = next(); const rs2 = next();
        const seamEdge = rs < opt.P_SEAM ? entryEdge : Math.floor(rs2 * 16);
        const numDir = next() < opt.P_NUMDIR ? d : -d;
        const mac = {};
        for (let p = 0; p < 16; p++) mac[p] = ringMac(p, seamEdge, numDir);
        const uUp = next() < opt.P_UNITDIR;
        const mUp = next() < opt.P_UNITDIR;
        U_RUN[dirU].forEach((n, i) => { mac[n] = uUp ? 21 + i : 23 - i; });
        M_RUN[dirM].forEach((n, i) => { mac[n] = mUp ? 1 + i : 4 - i; });

        // replaced rooms
        const rc = next();
        const nIp = rc < opt.P_IP0 ? 0 : (rc < opt.P_IP[0] ? 1 : (rc < opt.P_IP[0] + opt.P_IP[1] ? 2 : 3));
        const pool = [];
        for (let p = 0; p < 16; p++) pool.push(p);
        const ip = {};
        for (let i = 0; i < 3; i++) {
            const j = i + Math.floor(next() * (16 - i));
            const t = pool[i]; pool[i] = pool[j]; pool[j] = t;
            const hidden = next() < opt.P_HIDDEN;
            if (i < nIp) ip[pool[i]] = { hidden: hidden };
        }

        // a stretch with its numbers in no order
        const rn = next(); const rn1 = next(); const rn2 = next();
        const draws = [next(), next(), next(), next(), next()];
        let noRhyme = null;
        if (rn < opt.P_NORHYME) {
            const len = 4 + Math.floor(rn1 * 2);
            const start = Math.floor(rn2 * 16);
            const ps = [];
            for (let i = 0; i < len; i++) { const p = (start + i) % 16; if (!ip[p]) ps.push(p); }
            if (ps.length >= 3) {
                const macs = ps.map((p) => mac[p]);
                const perm = macs.slice();
                for (let i = perm.length - 1; i >= 1; i--) { const j = Math.floor(draws[i] * (i + 1)); const t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
                if (perm.every((m, i) => m === macs[i])) perm.push(perm.shift());
                ps.forEach((p, i) => { mac[p] = perm[i]; });
                noRhyme = ps.slice();
            }
        }
        Object.keys(ip).forEach((p) => { mac[p] = null; });

        // the break
        const tb = W.filter((n) => !ip[n]);
        const gaps = [];
        for (let t = opt.MIN_SIDE; t <= tb.length - opt.MIN_SIDE; t++) {
            if (isUH(tb[t - 1]) && isUH(tb[t])) continue;
            if (isAH(tb[t - 1]) && isAH(tb[t])) continue;
            gaps.push(t);
        }
        let t = gaps[Math.floor(next() * gaps.length)];
        // A splice is a likely place for a break, and a well-hidden splice is
        // good workmanship and holds. So the splices that can take the break
        // are those IN VIEW with at least MIN_SIDE trunk boxes before them on
        // the wire and at least MIN_SIDE after.
        const spl = [];
        let seen = 0;
        W.forEach((n) => {
            if (!ip[n]) { seen++; return; }
            if (!ip[n].hidden && seen >= opt.MIN_SIDE && seen <= tb.length - opt.MIN_SIDE) spl.push({ n: n, t: seen });
        });
        const rx1 = next2(); const rx2 = next2();
        let at = null;
        if (spl.length && rx1 < opt.P_SPLICE) { const pk = spl[Math.floor(rx2 * spl.length)]; at = pk.n; t = pk.t; }
        const L = tb[t - 1];
        const F = tb[t];
        const between = W.slice(W.indexOf(L) + 1, W.indexOf(F));
        const shown = [L].concat(between.filter((n) => !ip[n].hidden), [F]);
        const sub = Math.floor(next() * (shown.length - 1));
        let lNode; let fNode;
        if (at === null) { lNode = shown[sub]; fNode = shown[sub + 1]; }           // a cable broke (it may run past a well-hidden splice, which holds)
        else { lNode = at; fNode = at; }                                            // the splice in view has come apart

        // what someone on site says: one true thing
        const rq = next(); const rq2 = next(); const draws2 = [next(), next()];
        const says = [];
        if (rq < opt.P_SAYS) {
            const kind = opt.SAYS_KINDS[Math.floor(rq2 * opt.SAYS_KINDS.length)];
            if (kind === 0) {
                says.push(later
                    ? { who: 'Building owner', text: 'An outfit came back a few years in and re-fed some of the rooms. I could not tell you which ones.', asserts: { type: 'later', value: true } }
                    // every depot has one to three replaced controllers, each with a splice (or the end) above
                    // it, so the owner sets those apart and says only what the deal means: no later job re-fed rooms
                    : { who: 'Building owner', text: 'Other than replacing what failed, no outfit has come back and re-fed any of the rooms.', asserts: { type: 'later', value: false } });
            } else if (kind === 1) {
                const nx = W[4];                                    // the first box after the bank, always a room
                says.push({ who: 'A tech who has been here', text: 'I remember the trunk coming off the mezzanine and down to the ' + SIDEWORD[NODES[nx].side] + ' side.', asserts: { type: 'bankExit', to: NODES[nx].side } });
            } else {
                // the same fact as the memory above, said by a tech who is less sure
                const f = W[4];
                const rq3 = draws2[0]; const rq4 = draws2[1];
                // worded as a memory: right P_THINK of the time (nine times in ten); wrong, any other side
                let side = NODES[f].side;
                if (rq3 >= opt.P_THINK) { const others = ['N', 'E', 'S', 'W'].filter((x) => x !== side); side = others[Math.floor(rq4 * 3)]; }
                says.push({ who: 'A tech who has been here', text: 'I think the trunk comes off the mezzanine and down to the ' + SIDEWORD[side] + ' side, but do not hold me to it.', asserts: { type: 'thinkFirst', to: side } });
            }
        }
        // Where another trade has been working: what happened in the building,
        // so it is said flat. The owner names only a side that has a
        // controller offline (a room on that side, or the heater in its hall),
        // and three times in four it is a RIGHT side: one where a stop finds
        // the break, the side of lNode or fNode (a room, a replaced room with
        // its splice in view, or a hall heater, which is on its hall's side;
        // the mezzanine is no side). Otherwise it is a WRONG side: one with a
        // controller offline where no stop finds. To be three in four exactly,
        // the sentence is dealt only on calls where both kinds of side exist,
        // then P_TRADE of the time, in place of the call's other sentence.
        const rt1 = next3(); const rt2 = next3(); const rt3 = next3();
        let trade = null;
        const offSides = [];                                    // sides with a controller offline, in plan order
        ['N', 'E', 'S', 'W'].forEach((sd) => { if (tb.some((n, i) => i >= t && NODES[n].side === sd)) offSides.push(sd); });
        const bs = [];
        [lNode, fNode].forEach((n) => { const sd = NODES[n].side; if (sd !== 'M' && bs.indexOf(sd) === -1) bs.push(sd); });
        const rightOff = offSides.filter((x) => bs.indexOf(x) !== -1);
        const wrongOff = offSides.filter((x) => bs.indexOf(x) === -1);
        const tradeCan = rightOff.length > 0 && wrongOff.length > 0;
        if (tradeCan && rt1 < opt.P_TRADE) {
            const pool = rt2 < opt.P_TRADE_HIT ? rightOff : wrongOff;
            const side = pool[Math.floor(rt3 * pool.length)];
            says.length = 0;
            says.push({ who: 'Building owner', text: 'Another trade had the ceiling open along the ' + SIDEWORD[side] + ' side not long ago.', asserts: { type: 'trade', to: side } });
            trade = { side: side, under: bs.indexOf(side) !== -1 };
        }
        // The hidden deal. The engine reads W, ip, mac, says, tb, t, lNode,
        // fNode and at; the rest is the deal's own record of its draws, which
        // truth() hands to the spec.
        return {
            trade: trade, tradeCan: tradeCan, offSides: offSides, uUp: uUp, mUp: mUp,
            d: d, k: k, later: later, R: R, gU: gU, dirU: dirU, dirM: dirM, W: W,
            seamEdge: seamEdge, numDir: numDir, mac: mac, ip: ip, noRhyme: noRhyme, tb: tb, t: t,
            L: L, F: F, lNode: lNode, fNode: fNode, at: at, canSplice: spl.length, says: says,
        };
    }

    // ── The words. Every string exact: the spec holds each to its own
    // written-out copy. ───────────────────────────────────────────────
    // The intro is shown above the list on call 1 only; with call 1's card
    // it is what a player reads to start (150 words at most). It says once,
    // before play, what "a careful trace" in every score line is. A dead
    // miss says where the wire comes IN from, so it says both directions.
    const INTRO = 'Six calls at six depots built from one set of plans. Each has a break in its trunk, and nobody has a drawing of the wire. ' +
        'When a stop misses, look above the ceiling: where the trunk shows, the stop says where the wire goes on if live, or comes in from if dead. ' +
        'Your stops are set against a careful trace: the game\'s own reading of the same screen. ' +
        'The depots get rougher call by call, and each call\'s card says what is new.';
    // The last sentence of every card: which boss the call has, and all
    // that a counted call to him does. Card 1's (first) also says, before
    // a player pays, that the controller he names never finds the break;
    // cards 3 and 5 keep the short one, for a player who has met him.
    const BOSS_CARD = Object.freeze({
        first: 'The boss has never been here: for one stop he names a controller to read the trunk at, never the one that finds the break.',
        name: 'The boss has never been here: for one stop he names where to read the trunk.',
        wire: 'The boss knows this depot: for one stop he draws up to three places on the trunk.',
    });
    // A card for each call, shown on that call only, 80 words at most but
    // card 5, which also gives the first room's MAC in the numbers rule's
    // own words (its boss sentence included, as for every card). It
    // opens with one made-up sentence about the depot, which is what tells
    // the player how far to trust the numbering, then says what is new.
    const CARD_BODY = Object.freeze([
        'Depot A is a year old and clean. ' +
            'The crew numbered the controllers as they wired them, so the MACs run in wire order: up to the four air handlers, round the rooms, then along the three hall heaters.',
        'Depot B is a few years older, and other techs say its owner spends what it needs. ' +
            'New: the heater run can come after any room. ' +
            'Nearly three times in four the last room before the heaters is on the side of the first heater reached; otherwise it is any other room. ' +
            'Every set of numbers still rises along the wire.',
        'Depot C is older and it shows: controllers have failed over the years. ' +
            'New: one to three rooms have an IP controller: online, off the trunk, no MAC. ' +
            'Above each the old trunk is spliced through, or ends, and one time in four that is well hidden: a stop there shows nothing. ' +
            'A splice that shows is a likely place for a break.',
        'Depot D has been through several contractors, and other techs say it has a bad reputation. ' +
            'New: in one depot in four like it a stretch of four or five rooms is numbered out of order. ' +
            'The air handlers\' numbers, and the heaters\', each rise along the wire three times in four.',
        'Depot E has changed owners, and nobody tracked what each contractor did. ' +
            'New: in half the depots like it a later job re-fed a stretch of rooms. ' +
            'Over half the time the rooms\' numbering starts at the trunk\'s first room (it is MAC 5, or 20 if the numbers run against the wire, exceptions aside), ' +
            'otherwise at any other room, and three times in four it rises the way the wire runs. ' +
            'Someone on site says one thing.',
        'The boss warned you about Depot F: old, cheaply run, passed from contractor to contractor. ' +
            'A later job has re-fed a stretch of rooms. The rooms\' numbering starts at any room and rises along the wire only half the time. ' +
            'Three rooms were replaced, poorly: nine splices in ten show, and one has come apart on half the calls where one can.',
    ]);
    // The folded rules, a paragraph bank. Each paragraph has a heading, a
    // group, and its wording for the calls it is shown on: a call shows the
    // first wording that lists it, and a paragraph with none for a call is
    // not shown there. Call 5's wordings are the level's old panel but for
    // these: "depots like this one" for "these depots" (and the heading
    // 'This depot'), no "On every call" before the people on site, no
    // pointer sentence after the route, the heaters' side and the start of
    // the rooms' numbering worded as the player sees them ("Nearly three
    // times in four", "Over half the time", "any other room"), and the
    // boss's own paragraph, last.
    const GROUPS = Object.freeze(['The list and this depot', 'How this depot was wired and numbered', 'A break, and what a stop shows', 'What people say', 'Where no odds are given', 'The boss']);
    const AH_HEATERS = 'The four air handlers are wired one after another along the mezzanine (the bank), from either end. ' +
        'The trunk also takes the three hall heaters, one after another along the hall ceiling (the heater run), wired from either end. ';
    const HEATER_SIDE = 'Nearly three times in four the last room before the heaters is on the side of the first heater reached. Otherwise it is any other room.';
    const REPLACED = 'Each is off the trunk and stays online. Above such a room the old trunk is spliced through, or ends if nothing came after. ';
    const SPLICES = 'A splice is a likely place for a break. A well-hidden splice is good work and never comes apart. ' +
        'A splice that shows can come apart only where that leaves at least three on the trunk online and three offline. ';
    const NO_ODDS = 'Where no odds are given, every choice is as likely as any other: the first room, which way round, ';
    const BETWEEN = 'which two controllers side by side on the trunk the broken cable lies between.';
    const BETWEEN_SPLICES = 'the rooms replaced, the splice that came apart, which two controllers side by side on the trunk a broken cable lies between, then which cable where splices that show divide it';
    const BANK = [
        ['The list', 0, [
            [[1, 2], 'The list is each depot\'s supervisor report, every controller offline now, with its MAC, its address on the trunk, then how many are online. The panel in the bay, where the trunk starts, is not listed.'],
            [[3, 4, 5, 6], 'The list is each depot\'s supervisor report, every controller offline now, with its address, then how many are online. ' +
                'An address is a MAC on the trunk, or an IP address where a failed controller was replaced. ' +
                'The panel in the bay, where the trunk starts, is not listed.'],
        ]],
        ['This depot', 0, [
            [[1, 2], 'Every depot has the same plan and its own wire. What is said here is for depots like this one only. Real sites differ.'],
            [[3, 4, 5, 6], 'Every depot has the same plan and its own wire. The odds here are for depots like this one only. Real sites differ: tidier work hides more splices and keeps its numbers in better order.'],
        ]],
        ['The route', 1, [
            [[1, 2, 3, 4], 'From the panel every trunk goes up to the mezzanine first, to the four air handlers, then comes down to the rooms. ' +
                'The crew took the rooms in ring order: from any room, one way round, to the room beside it. No later job has changed that.'],
            [[5, 6], 'From the panel every trunk goes up to the mezzanine first, to the four air handlers, then comes down to the rooms. ' +
                'The first crew took the rooms in ring order: from any room, one way round, to the room beside it.'],
        ]],
        ['Air handlers, heaters', 1, [
            [[1], AH_HEATERS + 'The heater run comes after the last room.'],
            [[2], AH_HEATERS + 'The heater run always comes after a room: between two rooms or after the last. ' + HEATER_SIDE],
            [[3, 4], AH_HEATERS + 'The heater run always comes after a room: between two rooms (replaced rooms too) or after the last. ' + HEATER_SIDE],
            [[5, 6], AH_HEATERS + 'The heater run always comes after a room: between two rooms (re-fed or replaced rooms too) or after the last. ' + HEATER_SIDE],
        ]],
        ['The numbers', 1, [
            [[1, 2], 'The air handlers are MAC 1 to 4. The rooms are MAC 5 to 20 in order round the ring, starting at the trunk\'s first room (it is MAC 5) and rising the way the wire runs. ' +
                'The heaters are MAC 21 to 23. The air handlers\' numbers and the heaters\' each rise along the wire.'],
            [[3], 'The air handlers are MAC 1 to 4. The rooms are MAC 5 to 20 in order round the ring, starting at the trunk\'s first room and rising the way the wire runs, ' +
                'but a replaced room has no MAC: the trunk\'s first room is MAC 5 unless it was replaced. ' +
                'The heaters are MAC 21 to 23. The air handlers\' numbers and the heaters\' each rise along the wire.'],
            [[4], 'The air handlers are MAC 1 to 4. The rooms are MAC 5 to 20 in order round the ring, with two exceptions. A replaced room has no MAC. ' +
                'In one depot in four a stretch of four or five rooms has its own numbers out of order, if at least three of them still have a MAC. ' +
                'The rooms\' numbering starts at the trunk\'s first room (it is MAC 5, exceptions aside) and rises the way the wire runs. The heaters are MAC 21 to 23. ' +
                'The air handlers\' numbers and the heaters\' each rise along the wire three times in four.'],
            [[5], 'The air handlers are MAC 1 to 4. The rooms are MAC 5 to 20 in order round the ring, with two exceptions. A replaced room has no MAC. ' +
                'In one depot in four a stretch of four or five rooms has its own numbers out of order, if at least three of them still have a MAC. ' +
                'Over half the time the rooms\' numbering starts at the trunk\'s first room (it is MAC 5, or 20 if the numbers run against the wire, exceptions aside); otherwise at any other room. ' +
                'Three times in four the rooms\' numbers rise the way the wire runs. The heaters are MAC 21 to 23. ' +
                'The air handlers\' numbers and the heaters\' each rise along the wire three times in four.'],
            [[6], 'The air handlers are MAC 1 to 4. The rooms are MAC 5 to 20 in order round the ring, with two exceptions. A replaced room has no MAC. ' +
                'In one depot in four a stretch of four or five rooms has its own numbers out of order, if at least three of them still have a MAC. ' +
                'The rooms\' numbering starts at any room, and half the time the numbers rise the way the wire runs. The heaters are MAC 21 to 23. ' +
                'The air handlers\' numbers and the heaters\' each rise along the wire three times in four.'],
        ]],
        ['A later job', 1, [
            [[5], 'In half the depots a later job re-fed a stretch of three, four or five rooms, never the first crew\'s first room or last: the trunk takes them after all the other rooms, from either end, numbers as they were.'],
            [[6], 'A later job has re-fed a stretch of three, four or five rooms, never the first crew\'s first room or last: the trunk takes them after all the other rooms, from either end, numbers as they were.'],
        ]],
        ['Replaced rooms', 1, [
            [[3, 4, 5], 'Three depots in ten have one room with an IP controller, four have two, three have three. ' + REPLACED +
                'Three times in four a stop there shows the splice or the end. Otherwise it is well hidden: the stop shows nothing.'],
            [[6], 'Three rooms have an IP controller. ' + REPLACED + 'Nine times in ten a stop there shows the splice or the end. Otherwise it is well hidden: the stop shows nothing.'],
        ]],
        ['The break', 2, [
            [[1, 2, 3, 4, 5, 6], 'A break takes every controller past it on the trunk offline and none before it. ' +
                'At least three on the trunk stay online and three go offline, and no break is between two hall heaters or two air handlers. ' +
                'So the air handlers, the first four on every trunk, are always online.'],
        ]],
        ['Splices', 2, [
            [[3, 4, 5], SPLICES + 'On one call in three with such a splice, one has come apart: only a stop at that room finds the break.'],
            [[6], SPLICES + 'On half the calls with such a splice, one has come apart: only a stop at that room finds the break.'],
        ]],
        ['A stop', 2, [
            [[1, 2], 'A stop, one trip to one box, costs one; looking is free. It finds a break in the cable from that box to the next on the trunk, on either side. ' +
                'A miss says whether the trunk is live or dead there, and where the wire goes on if live or comes in from if dead. ' +
                'That is a place on the plan (a side, the hall, the mezzanine), never a box\'s name; sometimes only one box fits. Where the trunk ends, a miss says so.'],
            [[3, 4, 5, 6], 'A stop, one trip to one box, costs one; looking is free. Where the trunk shows, it finds a break in the cable from that box to the next place the trunk shows, on either side. ' +
                'A miss there says whether the trunk is live or dead, and where the wire goes on if live or comes in from if dead. ' +
                'That is a place on the plan (a side, the hall, the mezzanine), never a box\'s name; sometimes only one box fits. ' +
                'Where the trunk ends, a miss says so, unless the end is well hidden.'],
        ]],
        ['People on site', 3, [
            [[5, 6], 'The owner, or a tech who has been here, says one thing. It is true unless they say "I think": then they are right nine times in ten, and when wrong they name any other side. ' +
                'A tech says which side of rooms the trunk comes down to from the mezzanine: one who remembers it says so outright, and one who is less sure says "I think".'],
        ]],
        ['Another trade', 3, [
            [[5, 6], 'Sometimes the owner says another trade had the ceiling open along one side (the mezzanine is not a side). ' +
                'He names only a side where a room, or the heater in its hall (the south side has none), is offline. ' +
                'Three times in four that side is right: a stop at some room on it, online or offline, or at that heater, finds the break. ' +
                'He says this only where at least one such side is right and another is wrong, and then on one call in four, in place of the call\'s other sentence.'],
        ]],
        ['Everything else', 4, [
            [[1], NO_ODDS + 'from which end the heaters and the bank are wired, and ' + BETWEEN],
            [[2], NO_ODDS + 'where the heaters sit, from which end they and the bank are wired, and ' + BETWEEN],
            [[3], NO_ODDS + 'where the heaters sit, from which end they and the bank are wired, ' + BETWEEN_SPLICES + '.'],
            [[4], NO_ODDS + 'where the heaters sit, from which end they and the bank are wired, the stretch out of order, ' + BETWEEN_SPLICES + '.'],
            [[5, 6], NO_ODDS + 'where the heaters sit, from which end they and the bank are wired, a later job\'s length, then its rooms, the stretch out of order, ' + BETWEEN_SPLICES +
                ', which right or wrong side the owner names, and otherwise what the person on site happens to know.'],
        ]],
        // What the words promise is what bossOffer does, and no more.
        ['The boss', 5, [
            [[1, 3, 5], 'The boss has never been here. Once a call, for one stop, he names one controller: ' +
                'a stop there reads the trunk and misses, and no such place you have not stopped at is nearer the break along the wire.'],
            [[2, 4, 6], 'The boss knows this depot. For one stop he draws up to three places on the trunk as it really runs: on from your live stop furthest along it, and no further than a stop that read dead. ' +
                'With no live stop, the three that lead in to your dead stop nearest the panel; with neither, the first three after the air handlers. ' +
                'He never says where the break is, though the wire he draws can run past it. A call that would add nothing to your plan costs nothing.'],
        ]],
    ];
    // WORDS[c]: call c + 1's card and its folded rules, as view() carries them.
    const WORDS = deepFreeze([0, 1, 2, 3, 4, 5].map((c) => {
        const heads = []; const rules = []; const counts = GROUPS.map(() => 0);
        BANK.forEach((row) => {
            const v = row[2].find((x) => x[0].indexOf(c + 1) !== -1);
            if (!v) return;
            heads.push(row[0]); rules.push(v[1]); counts[row[1]] += 1;
        });
        const groups = [];
        GROUPS.forEach((label, g) => { if (counts[g]) groups.push({ label: label, count: counts[g] }); });
        return { card: CARD_BODY[c] + ' ' + BOSS_CARD[BOSS_KNOWS[c] ? 'wire' : (c === 0 ? 'first' : 'name')], heads: heads, rules: rules, groups: groups };
    }));
    // The level row. Its rules, heads and groups are call 1's, for a page
    // that has no shift yet; view() carries each call's own.
    const LEVEL4 = deepFreeze({
        id: 4, title: 'Trace it out', button: 'Level 4 · Trace it out', names: [], chip: 'Offline',
        evidence: ['list', 'addresses', 'says'],
        intro: INTRO,
        heads: WORDS[0].heads, rules: WORDS[0].rules, plan: 'depot', ruleGroups: WORDS[0].groups,
    });
    const LEVELS = Object.freeze(NI.LEVELS.concat([LEVEL4]));

    // The seed each level opens on. Level 4 opens on seed 3440, the lowest
    // seed whose shift shows the ladder. A player who starts at the offline
    // controller with the lowest MAC and goes where each line points takes
    // 1, 1, 2, 3, 5 and 8 stops on its six calls, and the careful trace
    // 1, 1, 2, 1, 3 and 2. What each card says is new is on that call's
    // wire: call 2's heater run sits between two rooms; call 3 has a
    // replaced room in view and one well hidden; call 4 has a stretch of
    // rooms numbered out of order; call 5 has a later job. The spec pins
    // the stops and what is on each call's wire.
    const OPENING = deepFreeze({ 1: NI.OPENING[1], 2: NI.OPENING[2], 3: NI.OPENING[3], 4: 3440 });

    const isTrace = (shift) => shift !== null && typeof shift === 'object' && shift.level === 4;
    // The Level 4 path's one shape check, constant time (it walks nothing):
    // an object with level 4, an integer index 0 to 5 and six calls.
    const isShift4 = (shift) => isTrace(shift) && Number.isInteger(shift.index) && shift.index >= 0 && shift.index <= 5 &&
        Array.isArray(shift.calls) && shift.calls.length === 6;
    // true for a Level 4 shift, false for any other kind; a value whose
    // level is 4 but whose shape is not a shift's throws.
    function onTrace(shift) {
        if (!isTrace(shift)) return false;
        if (!isShift4(shift)) throw new Error('NetworkTrace: not a shift');
        return true;
    }

    // ── Shifts: six calls, six depots, six wires ─────────────────────
    // A call as the shift holds it. boss: his counted calls, in order;
    // paid: how many of them (each costs PRICE); nudged: the five-stops
    // line has been said on this call.
    function newCall(deal) {
        return { deal: deal, stops: 0, stopped: [], log: [], solved: false, found: null, last: null, par: null, boss: [], paid: 0, nudged: false };
    }
    // Three streams made from the seed with the old engine's rng, and each
    // call dealt from them in turn with its own row of odds.
    function dealShift4(seed) {
        const s = seed >>> 0;
        const next = NI.rng(s);
        const next2 = NI.rng((Math.imul(s, 0x9E3779B1) ^ 0x5bd1e995) >>> 0);
        const next3 = NI.rng((Math.imul(s, 0x85EBCA6B) ^ 0x27d4eb2f) >>> 0);
        const calls = [];
        for (let c = 0; c < 6; c++) calls.push(newCall(dealCall(next, next2, next3, oddsOf(c))));
        return { level: 4, seed: s, index: 0, calls: calls };
    }
    // A new shift. No par is worked out here: opening a call never waits
    // on the careful trace (settle, below).
    function newShift4(seed) {
        return dealShift4(seed);
    }
    // A level is a number. Any other value is refused here, named in
    // quotes when it is a string, so '4' is not handed on to the other
    // engine, whose error would name the wrong game.
    function newShift(level, seed) {
        if (typeof level !== 'number') {
            throw new Error('NetworkTrace: no level ' + (typeof level === 'string' ? JSON.stringify(level) : idWords(level)) + ' in this game');
        }
        return level === 4 ? newShift4(seed) : NI.newShift(level, seed);
    }

    // What call 1 shows before any stop: every box's address and status,
    // and what is said. "New shift" never opens on the screen just played.
    function pictureOf(dl) {
        return JSON.stringify([LIST_ORDER.map((n) => addressOf(dl, n) + '|' + statusOf(dl, n)), dl.says.map((q) => q.who + '|' + q.text)]);
    }
    function nextShift(level, seed, prev) {
        if (typeof level !== 'number') return newShift(level, seed);
        // A shift of the other kind has no first screen to compare: as no prev.
        if (level !== 4) return NI.nextShift(level, seed, isTrace(prev) ? null : prev);
        let shift = dealShift4(seed);
        // A prev that is not a Level 4 shift of the right shape is no prev.
        if (isShift4(prev)) {
            const first = pictureOf(prev.calls[0].deal);
            for (let step = 0; step < 64 && pictureOf(shift.calls[0].deal) === first; step++) {
                shift = dealShift4((shift.seed + 1) >>> 0);
            }
        }
        return shift;
    }

    // ── The view: the hiding boundary ────────────────────────────────
    const LIST_ORDER = NODES.map((d) => d.n);       // rooms ascending, then UH-1..3, AH-1..4
    const statusOf = (deal, n) => (deal.ip[n] ? 'online' : (deal.tb.indexOf(n) >= deal.t ? 'offline' : 'online'));
    const addressOf = (deal, n) => (deal.ip[n] ? 'IP 10.0.4.' + (n + 1) : 'MAC ' + deal.mac[n]);
    const DEPOT = ['A', 'B', 'C', 'D', 'E', 'F'];

    function noteOf(call, i) {
        const dl = call.deal;
        return {
            depot: DEPOT[i],
            offline: LIST_ORDER.filter((n) => statusOf(dl, n) === 'offline').map((n) => NODES[n].id),
            log: call.log.map((e) => ({ device: e.device, code: e.code, text: e.text })),
            found: call.found ? JSON.parse(JSON.stringify(call.found)) : null,
        };
    }

    function view4(shift) {
        const call = shift.calls[shift.index];
        const dl = call.deal;
        const devices = LIST_ORDER.map((n) => {
            const d = NODES[n];
            return {
                id: d.id, kind: d.kind, side: d.side, x: d.x, y: d.y, label: d.label, short: d.short,
                address: addressOf(dl, n), ip: !!dl.ip[n], mac: dl.ip[n] ? null : dl.mac[n],
                status: statusOf(dl, n), stopped: call.stopped.indexOf(d.id) !== -1,
            };
        });
        const offline = devices.filter((d) => d.status === 'offline');
        const words = WORDS[shift.index];
        const v = {
            level: 4, title: LEVEL4.title, seed: shift.seed, intro: LEVEL4.intro, card: words.card,
            rules: words.rules.slice(), heads: words.heads.slice(), ruleGroups: words.groups.map((g) => ({ label: g.label, count: g.count })), chip: LEVEL4.chip,
            call: shift.index + 1, calls: shift.calls.length, depot: DEPOT[shift.index],
            phase: !call.solved ? 'work' : (shift.index === shift.calls.length - 1 ? 'done' : 'closed'),
            jobText: 'Call ' + (shift.index + 1) + ' of ' + shift.calls.length + ', Depot ' + DEPOT[shift.index] + '. ' +
                offline.length + (offline.length === 1 ? ' controller is' : ' controllers are') + ' offline.',
            unit: 'stop', evidence: LEVEL4.evidence.slice(),
            says: dl.says.map((q) => ({ who: q.who, text: q.text })),
            devices: devices,
            lists: { offline: { head: 'Supervisor: offline now (' + offline.length + ')',
                                items: offline.map((d) => ({ id: d.id, short: d.short, address: d.address })) },
                     online: (devices.length - offline.length) + ' controllers are online.' },
            log: call.log.map((e) => ({ device: e.device, code: e.code, text: e.text })),
            notes: shift.calls.slice(0, shift.index).map(noteOf),
            moves: { stops: call.stops, boss: call.paid, total: call.stops + PRICE * call.paid },
            // What he has drawn or named on this call, as he said it. The
            // hidden call keeps nothing more about a boss call than this.
            // nowhere: a call to him now would be BOSS_NOWHERE, free (a
            // boss who names, on an open call, who has named nobody and has
            // nobody left to name). A press tells the player as much, for
            // nothing, so the view may say it before the press.
            boss: { knows: bossKnows(shift.index), price: PRICE,
                    calls: call.boss.map((b) => (b.kind === 'wire'
                        ? { kind: 'wire', from: b.from, stretch: b.stretch.slice(), to: b.to, after: b.after, text: b.text }
                        : { kind: 'name', name: b.name, after: b.after, text: b.text })),
                    nowhere: !call.solved && !bossKnows(shift.index) && call.boss.length === 0 && bossName(call) === -1 },
            par: call.solved ? call.par : null,
            score: call.solved && call.par !== null ? callScoreText4(call) : null,
            last: call.last ? JSON.parse(JSON.stringify(call.last)) : null,
            marks: call.found ? [JSON.parse(JSON.stringify(call.found))] : [],
        };
        // Only once the call is closed: how the trunk really ran, for the page to draw.
        if (call.solved) v.reveal = revealOf(dl);
        return v;
    }
    function revealOf(dl) {
        return {
            wire: dl.W.map((n) => NODES[n].id),
            splices: dl.W.filter((n) => dl.ip[n]).map((n) => ({ id: NODES[n].id, hidden: !!dl.ip[n].hidden })),
            break: { up: NODES[dl.lNode].id, down: NODES[dl.fNode].id, at: dl.at === null ? null : NODES[dl.at].id },
        };
    }
    function view(shift) { return onTrace(shift) ? view4(shift) : NI.view(shift); }

    // ── Par: what the engine's own careful trace takes on a call ─────
    // A fresh copy of one call of the shift (the call in play, or the one
    // `index` names), played by PERSON from its views alone. The copy's
    // par is -1, which marks it as a reading copy: nothing works out a par
    // for it, and its five-stops line is never given (nudged).
    // The reader is opened once on the call's opening screen and told each
    // line as it comes: the same picks as opening it afresh at every stop
    // and reading the whole log again (open, then update for each line),
    // in a fraction of the time. The careful trace never calls the boss:
    // it is handed a view and returns a box.
    function parOf(shift, index) {
        const i = index === undefined ? shift.index : index;
        // The copy keeps the call's place in the shift, so the reader gets
        // that call's number and reads with that call's odds.
        const copy = { level: 4, seed: shift.seed, index: i, calls: shift.calls.map((c, j) => (j === i ? newCall(c.deal) : c)) };
        copy.calls[i].par = -1;
        copy.calls[i].nudged = true;
        const S = open(view4(copy));
        let guard = 0;
        while (!copy.calls[i].solved) {
            const id = personPick(S, view4(copy));
            const r = act4(copy, id);
            if (r.code !== 'found') update(S, { device: id, text: r.text });
            if (++guard > 40) throw new Error('NetworkTrace: par did not close');
        }
        return copy.calls[i].stops;
    }

    // A score line says the par and nothing about what any sketch showed.
    // A call that used the boss says so, and is never set level with the
    // careful trace, whatever the sum comes to.
    function callScoreText4(call) {
        const m = call.stops;
        const b = call.paid;
        const p = call.par;
        const stops = m === 1 ? 'One stop' : m + ' stops';
        if (b > 0) {
            const head = stops + ' and ' + (b === 1 ? 'a call to the boss' : b + ' calls to the boss') + ': ' + (m + PRICE * b) + ' in all.';
            return p < 0 ? head : head + ' A careful trace takes ' + p + ' here and never calls.';
        }
        const head = stops + '.';
        if (p < 0) return head;
        if (m === p) return head + ' A careful trace takes the same here.';
        if (m < p) return head + ' A careful trace takes ' + p + ' here.';
        // the advice is its own sentence: it tells the player what to do, and claims nothing about what any sketch showed on this call
        return head + ' A careful trace takes ' + p + ' here. Sketch the likeliest wire, stop where it puts the break, and redraw it after each line.';
    }
    // The end of the shift, by pair of calls, since the calls differ:
    // where the stops went, and where a careful trace's go.
    function shiftDoneText4(shift) {
        const pair = (f) => [0, 2, 4].map((i) => f(shift.calls[i]) + f(shift.calls[i + 1]));
        const st = pair((c) => c.stops);
        const pr = pair((c) => c.par);
        const stops = st[0] + st[1] + st[2];
        const boss = shift.calls.reduce((s, c) => s + c.paid, 0);
        // with a call to the boss the pairs are what each pair cost in all, price included, so they add up to the total
        const all = pair((c) => c.stops + PRICE * c.paid);
        const split = (v) => v[0] + ' on calls 1 and 2, ' + v[1] + ' on calls 3 and 4, ' + v[2] + ' on calls 5 and 6.';
        const head = boss === 0 ? 'Shift done: 6 calls in ' + stops + ' stops. ' + split(st)
            : 'Shift done: 6 calls in ' + stops + ' stops and ' + (boss === 1 ? 'a call to the boss' : boss + ' calls to the boss') + ', ' + (stops + PRICE * boss) + ' in all: ' + split(all);
        return head + ' A careful trace of these six takes ' + (pr[0] + pr[1] + pr[2]) + (boss === 0 ? '' : ' and never calls') + ': ' + pr[0] + ', ' + pr[1] + ' and ' + pr[2] + '.';
    }
    // The careful trace's figure is worked out here and nowhere else while
    // a call is open or as it closes: neither opening a call nor a stop
    // nor a call to the boss works it out. The page calls settle after it
    // has painted (straight after the find is on screen, or in idle time
    // while the call is still open: the figure is then kept, nulls come
    // back, and the later call is instant). On a closed call it returns
    // the score line; on the last call, the shift's line too.
    function settle(shift) {
        if (!onTrace(shift)) throw new Error('NetworkTrace: settle is for Level 4');
        const call = shift.calls[shift.index];
        if (call.par === null) call.par = parOf(shift);
        if (!call.solved) return { par: null, score: null, shift: null };
        const last = shift.index === shift.calls.length - 1;
        if (last) fillPars(shift);
        return { par: call.par, score: callScoreText4(call), shift: last && call.par >= 0 ? shiftDoneText4(shift) : null };
    }
    // The shift's line needs all six figures: any the page never asked
    // for is worked out now.
    function fillPars(shift) {
        shift.calls.forEach((c, i) => { if (c.par === null) c.par = parOf(shift, i); });
    }

    const nodeName = (dl, n) => (dl.ip[n] ? 'the splice above ' + NODES[n].short : NODES[n].short);
    const listWords = (a) => (a.length === 1 ? a[0] : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
    const whereWords = (dl) => (dl.at !== null && dl.lNode === dl.at ? 'at the splice above ' + NODES[dl.at].short
        : 'between ' + nodeName(dl, dl.lNode) + ' and ' + nodeName(dl, dl.fNode));

    // The words of a find at box n. The call is closed by it, so it may name
    // what the stretch runs past: a find whose cable passes a well-hidden
    // splice says which room that is, and a splice in view that has come
    // apart is named. No other splice comes apart.
    function foundWords(dl, n) {
        const W = dl.W;
        const i = W.indexOf(n);
        const d = NODES[n];
        const ipHere = dl.ip[n];
        const lead = ipHere ? d.label + ' has an IP controller, so it is not on the trunk. ' : '';
        if (dl.at !== null && dl.lNode === dl.at) {
            return lead + 'The old trunk was spliced through above the ceiling here, and the splice has come apart. The cable that comes in ' +
                phrase(n, dirKey(n, W[i - 1]), false) + ' is live, and the cable that goes on ' + phrase(n, dirKey(n, W[i + 1]), true) +
                ' is dead. The break is at the splice above ' + d.short + '.';
        }
        // From here on a cable broke. The stretch may run past a well-hidden
        // splice, which has held.
        const hid = W.slice(W.indexOf(dl.lNode) + 1, W.indexOf(dl.fNode)).map((x) => NODES[x].short);   // well-hidden splices the stretch passes
        const where = hid.length > 1 ? ', where the splices are well hidden,' : ', where the splice is well hidden,';
        const closing = 'The break is between ' + nodeName(dl, dl.lNode) + ' and ' + nodeName(dl, dl.fNode) + '.';
        let what;
        if (n === dl.lNode) {
            // The cable is never called dead flat. It is dead at its other end,
            // the next place the trunk shows; where it passes a well-hidden
            // splice the line says so and names that end.
            const goes = 'the cable that goes on ' + phrase(n, dirKey(n, W[i + 1]), true);
            what = (ipHere ? lead + 'The old trunk is spliced through above the ceiling here. It comes in live, and ' : 'Live trunk comes into ' + d.short + ', and ') + goes +
                (hid.length ? ' runs above ' + listWords(hid) + where + ' to ' + nodeName(dl, dl.fNode) + ', and it is dead there.' : ' is dead at its other end.');
        } else {
            const comes = 'the cable that comes in ' + phrase(n, dirKey(n, W[i - 1]), false);
            const head = ipHere ? lead + 'The old trunk is spliced through above the ceiling here. It is dead' : d.short + ' has power. The trunk is dead here';
            what = hid.length
                ? head + '. T' + comes.slice(1) + ' runs back above ' + listWords(hid.slice().reverse()) + where + ' to ' + nodeName(dl, dl.lNode) + ', and it is live there.'
                : head + ', and ' + comes + ' is live at its other end.';
        }
        return what + ' ' + closing;
    }

    // An id in an Error's words. String() itself throws on a value with no
    // primitive form (Object.create(null), or an object whose toString and
    // valueOf both return objects), so such an id is called 'that'.
    function idWords(id) {
        if (typeof id === 'string') return id;
        try { return String(id); } catch (e) { return 'that'; }
    }

    // Every read that can throw comes before the first change to the shift,
    // which is at the end: the call's new stopped list and log are built as
    // copies and swapped in there. So when a call broken inside makes act
    // throw, the shift is left as it was.
    function act4(shift, id) {
        if (typeof id !== 'string' || !Object.prototype.hasOwnProperty.call(N_OF, id)) throw new Error('NetworkTrace: no device ' + idWords(id) + ' at this depot');
        const call = shift.calls[shift.index];
        const dl = call.deal;
        const n = N_OF[id];
        const d = NODES[n];
        let r;
        let nudged = call.nudged;
        let stops = call.stops;
        let stopped = null;         // a counted stop: the stopped list with this box added
        let log = null;             // a counted stop that misses: the log with its line added
        let found = null;           // a find: the call's mark
        if (call.solved) {
            r = { code: 'done', counted: false, text: 'This call is closed. The break is ' + whereWords(dl) + '.' };
        } else if (call.stopped.indexOf(id) !== -1) {
            const e = call.log.find((x) => x.device === id);
            r = { code: 'repeat', counted: false, text: 'You already stopped at ' + d.short + '. ' + e.text };
        } else {
            stops = call.stops + 1;
            stopped = call.stopped.concat([id]);
            const W = dl.W;
            const i = W.indexOf(n);
            const live = i <= W.indexOf(dl.lNode);
            const ipHere = dl.ip[n];
            const lead = ipHere ? d.label + ' has an IP controller, so it is not on the trunk. ' : '';
            if (ipHere && ipHere.hidden) {
                // The blank stop says what is there: a splice, or the trunk's
                // end, well hidden. What follows from that (a well-hidden
                // splice never comes apart) is on the rules panel.
                r = { code: 'nothing', counted: true, key: null,
                    text: lead + 'Nothing of the trunk shows above the ceiling here: the splice, or the trunk\'s end, is well hidden.' };
            } else if (n === dl.lNode || n === dl.fNode) {
                found = { type: 'break', net: 'D', up: NODES[dl.lNode].id, down: NODES[dl.fNode].id, at: dl.at === null ? null : NODES[dl.at].id };
                // the find only: the score line comes from settle(), after the page has painted
                r = { code: 'found', counted: true, key: null, text: 'Found it. ' + foundWords(dl, n) };
            } else if (live) {
                const k = dirKey(n, W[i + 1]);
                r = { code: 'live', counted: true, key: 'out|' + k,
                    text: (ipHere ? lead + 'The old trunk is spliced through above the ceiling here and it is live, so the break is further along.'
                        : d.short + ' is online and the trunk is live on both sides of it, so the break is further along.') +
                        ' Above the ceiling the wire goes on ' + phrase(n, k, true) + '.' };
            } else {
                const k = dirKey(n, W[i - 1]);
                if (i === W.length - 1) {
                    // the end of the line shows itself: one cable in, none going on
                    r = { code: 'dead', counted: true, key: 'in|' + k, end: true,
                        text: (ipHere ? lead + 'The old trunk comes in above the ceiling here and stops: one cable in, and none goes on. It is dead, so the break is back toward the panel.'
                            : d.short + ' has power. One cable comes into it above the ceiling and none goes on: the trunk ends at this box. It is dead, so the break is back toward the panel.') +
                            ' The cable comes in ' + phrase(n, k, false) + '.' };
                } else {
                    r = { code: 'dead', counted: true, key: 'in|' + k,
                        text: (ipHere ? lead + 'The old trunk is spliced through above the ceiling here and it is dead, so the break is back toward the panel.'
                            : d.short + ' has power. The trunk is dead on both sides of it, so the break is back toward the panel.') +
                            ' Above the ceiling the wire comes in ' + phrase(n, k, false) + '.' };
                }
            }
            // the hidden call keeps the engine's own reading of the line (key, end); the player gets the words
            if (r.code !== 'found') log = call.log.concat([{ device: id, code: r.code, key: r.key, end: !!r.end, text: r.text }]);
            delete r.key;
            delete r.end;
            // Once a call, in one line, with the fifth stop that does not
            // find. It names the boss only where he has not been called on
            // this call and a call made now would be counted.
            if (r.code !== 'found' && stops === 5 && !call.nudged) {
                nudged = true;
                const now = { deal: dl, stops: stops, stopped: stopped, log: log, boss: call.boss, paid: call.paid };
                r.note = call.paid === 0 && bossOffer(now, shift.index).r.counted ? FIVE_STOPS : FIVE_STOPS_CALLED;
            }
        }
        r.device = id;
        r.moves = stops + PRICE * call.paid;
        r.solved = found !== null || call.solved;
        const last = JSON.parse(JSON.stringify(r));
        // Every read is made: now the changes.
        call.nudged = nudged;
        if (stopped !== null) { call.stops = stops; call.stopped = stopped; }
        if (found !== null) { call.solved = true; call.found = found; }
        if (log !== null) call.log = log;
        call.last = last;
        return r;
    }
    function act(shift, id) { return onTrace(shift) ? act4(shift, id) : NI.act(shift, id); }

    // ── The boss ─────────────────────────────────────────────────────
    // A button, there from the start of every call. A counted call costs
    // PRICE stops, is always true and never says where the break is. Two
    // kinds, and the call's card says which the player has.
    //   He knows the depot (BOSS_KNOWS): he draws at most REACH controllers
    //   of the trunk as it really runs (bossStretch).
    //   He does not: he names ONE controller (bossName), once a call.
    // A call that would put no new hop on the plan is not counted and
    // costs nothing; nor is a second name. The hidden call keeps what he
    // said and nothing else. Every read comes before the first change, as
    // in act.
    function bossKnows(c) {
        return BOSS_KNOWS[c];
    }
    // The piece of trunk he draws: { lo, hi, lead, toDead }, wire indexes.
    // He says the trunk runs from W[lo] to W[lo + 1] and so on to W[hi].
    //   Where a stop has read live: on from the player's last good stop,
    //   the live stop furthest along the trunk (W[lo]), REACH places at
    //   most, and no further than a stop that read dead (toDead).
    //   Where none has, but one has read dead: the REACH places that lead
    //   in to the dead stop nearest the panel (W[hi]; lead is true). It is
    //   what he is asked on the phone: what feeds that box.
    //   Before any stop has read the trunk: on from the bank's last air
    //   handler, where the trunk comes down to the rooms.
    // The player's own stop (or the air handler) is the drawing's anchor
    // and not one of the REACH. A replaced room is a place like any other
    // and counts as one of them.
    function bossStretch(call) {
        const W = call.deal.W;
        let a = -1;
        let dead = -1;                                                                   // the dead stop nearest the panel
        call.log.forEach((e) => {
            const i = W.indexOf(N_OF[e.device]);
            if (e.code === 'live') a = Math.max(a, i);
            if (e.code === 'dead' && (dead === -1 || i < dead)) dead = i;
        });
        if (a === -1 && dead !== -1) return { lo: dead - REACH, hi: dead, lead: true, toDead: true };
        if (a === -1) a = 3;
        let hi = Math.min(a + REACH, W.length - 1);
        let toDead = false;
        if (dead !== -1 && dead > a && dead <= hi) { hi = dead; toDead = true; }
        return { lo: a, hi: hi, lead: false, toDead: toDead };
    }
    // The controller he names: of the places where a stop shows the trunk,
    // does not find the break and has not been made, the one fewest hops
    // from the break along the wire (hops to the first dead place that
    // finds, on the dead side; to the last live place that finds, on the
    // live side). A tie goes to the dead side.
    function bossName(call) {
        const dl = call.deal;
        const W = dl.W;
        const iL = W.indexOf(dl.lNode);
        const iF = W.indexOf(dl.fNode);
        let best = -1; let bd = 99; let bDead = false;
        W.forEach((n, i) => {
            if (i >= iL && i <= iF) return;                                  // the two places that find, and anything well hidden between them
            if (dl.ip[n] && dl.ip[n].hidden) return;                         // nothing shows there: a wasted trip
            if (call.stopped.indexOf(NODES[n].id) !== -1) return;
            const isDead = i > iF;
            const hops = isDead ? i - iF : iL - i;
            if (hops < bd || (hops === bd && isDead && !bDead)) { best = n; bd = hops; bDead = isDead; }
        });
        return best;
    }
    // What a call to the boss would return on this call as it stands, and
    // what the hidden call would keep of it (entry, on a counted call).
    // It reads the call and changes nothing.
    function bossOffer(call, c) {
        const dl = call.deal;
        const W = dl.W;
        if (bossKnows(c)) {
            const s = bossStretch(call);
            // run: every place the drawing shows, in wire order. stretch: the
            // places he adds, three at most. from / to: the anchor, the
            // player's own stop (or the bank's last air handler), at the
            // drawing's start (from) or, on a lead-in, at its end (to).
            const idx = [];
            for (let i = s.lo; i <= s.hi; i++) idx.push(i);
            const run = idx.map((i) => NODES[W[i]].id);
            const from = s.lead ? null : run[0];
            const to = s.lead ? run[run.length - 1] : null;
            const stretch = s.lead ? run.slice(0, -1) : run.slice(1);
            // new to the plan: a hop that no line has pinned and he has not drawn
            const have = {};
            marks({ log: call.log, boss: { calls: call.boss }, marks: [] }).hops.forEach((h) => { have[h.from + '>' + h.to] = true; });
            let fresh = false;
            for (let i = 1; i < run.length; i++) if (!have[run[i - 1] + '>' + run[i]]) fresh = true;
            if (!fresh) return { r: { code: 'boss-same', counted: false, kind: 'wire', from: from, stretch: stretch, to: to, text: BOSS_NOTHING }, entry: null };
            const place = (i, first) => (dl.ip[W[i]] ? 'above ' : (first ? 'to ' : '')) + NODES[W[i]].short;
            const text = 'The boss: "From ' + (dl.ip[W[s.lo]] ? 'above ' : '') + NODES[W[s.lo]].short + ' the trunk runs ' + idx.slice(1).map((i, j) => place(i, j === 0)).join(', then ') +
                (s.toDead ? ', where you read it dead' : '') + '."';
            return { r: { code: 'boss', counted: true, kind: 'wire', from: from, stretch: stretch, to: to, text: text },
                entry: { kind: 'wire', from: from, stretch: stretch.slice(), to: to, after: call.log.length, text: text } };
        }
        if (call.boss.length) {
            const named = call.boss[call.boss.length - 1].name;
            return { r: { code: 'boss-same', counted: false, kind: 'name', name: named,
                text: call.stopped.indexOf(named) === -1 ? 'The boss: "' + NODES[N_OF[named]].short + '. That is where I would read the trunk."' : BOSS_NAMED }, entry: null };
        }
        const n = bossName(call);
        if (n === -1) return { r: { code: 'boss-same', counted: false, kind: 'name', name: null, text: BOSS_NOWHERE }, entry: null };
        const text = 'The boss: "I do not know that depot. I would read the trunk at ' + NODES[n].short + ' and go by what it shows."';
        return { r: { code: 'boss', counted: true, kind: 'name', name: NODES[n].id, text: text },
            entry: { kind: 'name', name: NODES[n].id, after: call.log.length, text: text } };
    }
    function boss4(shift) {
        const call = shift.calls[shift.index];
        let r;
        let entry = null;           // a counted call: what the hidden call keeps of it
        if (call.solved) {
            r = { code: 'done', counted: false, kind: null, text: 'This call is closed. The break is ' + whereWords(call.deal) + '.' };
        } else {
            const o = bossOffer(call, shift.index);
            r = o.r;
            entry = o.entry;
        }
        const paid = call.paid + (entry ? 1 : 0);
        r.moves = call.stops + PRICE * paid;
        r.solved = call.solved;
        // Every read is made: now the changes.
        if (entry) { call.boss = call.boss.concat([entry]); call.paid = paid; }
        return r;
    }
    function boss(shift) {
        if (!onTrace(shift)) throw new Error('NetworkTrace: the boss is on Level 4 only');
        return boss4(shift);
    }

    function nextCall(shift) {
        if (!onTrace(shift)) return NI.nextCall(shift);
        const call = shift.calls[shift.index];
        if (!call.solved) return { code: 'not-yet', counted: false, text: 'Close this call first.' };
        if (shift.index === shift.calls.length - 1) {
            fillPars(shift);
            return { code: 'shift-done', counted: false, text: shiftDoneText4(shift) };
        }
        shift.index += 1;
        return { code: 'next', counted: false, text: view4(shift).jobText };
    }

    // ── The readout for the selected box ─────────────────────────────
    // The shape and the words of Levels 1 to 3's readout. The depot has
    // one floor, so `level` is null.
    function describe(shift, deviceId) {
        if (!onTrace(shift)) return NI.describe(shift, deviceId);
        const call = shift.calls[shift.index];
        if (deviceId === null) {
            return { id: null, act: { label: call.solved ? 'This call is closed' : 'Pick a controller', enabled: false } };
        }
        if (typeof deviceId !== 'string' || !Object.prototype.hasOwnProperty.call(N_OF, deviceId)) throw new Error('NetworkTrace: no device ' + idWords(deviceId) + ' at this depot');
        const n = N_OF[deviceId];
        const d = NODES[n];
        return {
            id: d.id,
            level: null,
            strong: d.label,
            rest: ' · ' + addressOf(call.deal, n) + ' · ',
            status: statusOf(call.deal, n),
            act: call.solved ? { label: 'This call is closed', enabled: false } : { label: 'Stop at ' + d.short, enabled: true },
        };
    }

    // ── A name ───────────────────────────────────────────────────────
    // Level 4 has one kind of problem, so no names, and it answers a name
    // as Level 1 does: free, or the closed call's own line once the call
    // is closed. Its sentence says "a break in the trunk", not Level 1's
    // "a break in a cable": here a break can also be a splice come apart.
    function name(shift, nameId) {
        if (!onTrace(shift)) return NI.name(shift, nameId);
        if (!NI.NAMES.some((row) => row.id === nameId)) {
            throw new Error('NetworkTrace: no name ' + idWords(nameId) + ' in this game');
        }
        const call = shift.calls[shift.index];
        let result;
        if (call.solved) {
            result = { code: 'done', counted: false, text: 'This call is closed. The break is ' + whereWords(call.deal) + '.', reason: '' };
        } else {
            result = { code: 'no-names', counted: false,
                text: 'This level has one kind of problem, a break in the trunk. Go and find it.', reason: '' };
        }
        call.last = JSON.parse(JSON.stringify(result));
        return result;
    }

    // For the spec only: a copy of the call in play's hidden deal, so a spec
    // can never change the shift through it.
    function truth(shift) {
        return onTrace(shift) ? JSON.parse(JSON.stringify(shift.calls[shift.index].deal)) : NI.truth(shift);
    }

    // ── Reading the words back ───────────────────────────────────────
    // view() and a stop's result carry words and nothing machine-readable
    // about the wire. PERSON gets what it knows the way a person would:
    // from the sentence. readLine reads a stop's line, readSays what a
    // person says.

    // phrase -> key, per box, per direction (out: the wire goes on; in: it comes in)
    let INV = null;
    function table() {
        if (INV) return INV;
        const t = [];
        for (let from = 0; from < NODES.length; from++) {
            const row = { out: {}, in: {} };
            const seen = { out: {}, in: {} };
            for (let to = 0; to < NODES.length; to++) {
                if (to === from) continue;
                const key = dirKey(from, to);
                for (const dir of ['out', 'in']) {
                    if (seen[dir][key]) continue;
                    seen[dir][key] = true;
                    row[dir][phrase(from, key, dir === 'out')] = key;
                }
            }
            t.push(row);
        }
        INV = t;
        return t;
    }

    // The sentence in a line that says which way the cable runs. Each lead is the engine's own.
    const LEADS = [
        { re: /Above the ceiling the wire goes on (.+?)\.(?: |$)/, dir: 'out' },
        { re: /Above the ceiling the wire comes in (.+?)\.(?: |$)/, dir: 'in' },
        { re: /The cable comes in (.+?)\.(?: |$)/, dir: 'in' },
    ];
    function readLine(device, text) {
        const from = N_OF[device];
        const out = { code: null, dir: null, key: null, end: false };
        if (/^Found it\./.test(text)) { out.code = 'found'; return out; }
        if (/Nothing of the trunk shows above the ceiling here/.test(text)) { out.code = 'nothing'; return out; }
        if (/so the break is further along\./.test(text)) out.code = 'live';
        else if (/so the break is back toward the panel\./.test(text)) out.code = 'dead';
        else return out;
        out.end = /none goes on/.test(text);
        const row = table()[from];
        for (const lead of LEADS) {
            const hit = lead.re.exec(text);
            if (!hit) continue;
            const key = row[lead.dir][hit[1]];
            if (key !== undefined) { out.dir = lead.dir; out.key = lead.dir + '|' + key; }
            break;
        }
        return out;
    }

    const SIDE_OF = { north: 'N', east: 'E', south: 'S', west: 'W' };
    function readSays(text) {
        let hit;
        if (/re-fed some of the rooms/.test(text)) return { type: 'later', value: true };
        if (/no outfit has come back and re-fed any of the rooms/.test(text)) return { type: 'later', value: false };
        if ((hit = /coming off the mezzanine and down to the (north|east|south|west) side/.exec(text))) return { type: 'bankExit', to: SIDE_OF[hit[1]] };
        if ((hit = /I think the trunk comes off the mezzanine and down to the (north|east|south|west) side/.exec(text))) return { type: 'thinkFirst', to: SIDE_OF[hit[1]] };
        if ((hit = /had the ceiling open along the (north|east|south|west) side/.exec(text))) return { type: 'trade', to: SIDE_OF[hit[1]] };
        return null;
    }

    // ── PERSON: the careful trace ────────────────────────────────────
    // A wire is (room order, gU, dirU, dirM): a PARENT. The bank is first on
    // every wire, so where it sits is not a choice, and the heater run's gap
    // gU is 1 to 16. A MICRO adds which of the replaced rooms in the break's
    // gap show their splice, and where in that gap the break is: in one of
    // the pieces of cable between the places the trunk shows, or AT a splice
    // in view that has come apart (a micro with mL === mF: only a stop at
    // that room finds it). A micro's weight is the chance of its wire and
    // break under the stated odds, given the screen.
    //
    // Two of the stated rules need care. A well-hidden splice never comes
    // apart, and on one call in three where a splice IN VIEW can take the
    // break, one has. Whether a splice is in view is not on the opening
    // screen, so a micro's weight is the mean over the splices not yet
    // looked at (three in four are in view), and a stop at a replaced room
    // outside the break's stretch re-reads it with one more splice known.
    // And a side with a room, or its hall's heater, offline is "right" if a
    // stop at some room there, or that heater, finds the break, else
    // "wrong"; the owner's sentence about another trade is weighed at three
    // in four over the right sides and one in four over the wrong ones, a
    // wire without both kinds cannot have had it said, and a call where it
    // was NOT said counts a wire that has both kinds at three quarters.
    const SIDE = NODES.map((d) => d.side);

    // Every room order the rules allow, with its prior.
    const ROOMS = [];
    (function () {
        for (const d of [1, -1]) for (let k = 0; k < 16; k++) {
            const entryEdge = d === 1 ? (k + 15) % 16 : k;
            const add = (later, w) => {
                const R = roomOrder(k, d, later);
                const pos = new Int8Array(16);
                R.forEach((p, i) => { pos[p] = i; });
                ROOMS.push({ R: Int8Array.from(R), pos: pos, d: d, k: k, entryEdge: entryEdge, later: later, wLater: w });
            };
            add(null, 0);
            for (let len = 3; len <= 5; len++) for (let s = 1; s <= 15 - len; s++) for (const rev of [false, true]) {
                add({ s: s, len: len, rev: rev }, (1 / 3) * (1 / (15 - len)) * 0.5);
            }
        }
    })();

    // What the numbers on the screen say about themselves.
    function readNumbers(view) {
        const mac = new Array(23).fill(null);
        view.devices.forEach((dv) => { mac[N_OF[dv.id]] = dv.mac; });
        let best = -1; let seam = 0; let numDir = 1;
        for (let e = 0; e < 16; e++) for (const nd of [1, -1]) {
            let hit = 0;
            for (let p = 0; p < 16; p++) if (mac[p] !== null && mac[p] === ringMac(p, e, nd)) hit++;
            if (hit > best) { best = hit; seam = e; numDir = nd; }
        }
        return { seam: seam, numDir: numDir, uObs: mac[16] < mac[18] ? 1 : -1, mObs: mac[19] < mac[22] ? 1 : -1 };
    }

    // The box after n, and the box before it, on the wire (room order, gU,
    // dU, dM); -1 past either end. The bank is the wire's first four boxes.
    function nextNode(room, gU, dU, dM, n) {
        const U = U_RUN[dU]; const M = M_RUN[dM];
        if (n < 16) {
            const g = room.pos[n] + 1;
            if (gU === g) return U[0];
            return g < 16 ? room.R[g] : -1;
        }
        if (n <= 18) {
            const j = U.indexOf(n);
            if (j < 2) return U[j + 1];
            return gU < 16 ? room.R[gU] : -1;
        }
        const j = M.indexOf(n);
        if (j < 3) return M[j + 1];
        return room.R[0];
    }
    function prevNode(room, gU, dU, dM, n) {
        const U = U_RUN[dU]; const M = M_RUN[dM];
        if (n < 16) {
            const g = room.pos[n];
            if (gU === g) return U[2];
            return g > 0 ? room.R[g - 1] : M[3];
        }
        if (n <= 18) {
            const j = U.indexOf(n);
            if (j > 0) return U[j - 1];
            return room.R[gU - 1];
        }
        const j = M.indexOf(n);
        return j > 0 ? M[j - 1] : -1;
    }

    // The side of rooms the trunk comes down to from the mezzanine: the
    // side of the first room, which always follows the bank.
    function saysHolds(a, room) {
        if (a.type === 'later') return a.value === !!room.later;
        if (a.type === 'bankExit') return a.to === SIDE[room.R[0]];
        return true;
    }
    // The same fact said with "I think": how well this wire fits it.
    function thinkWeight(a, room, od) {
        return SIDE[room.R[0]] === a.to ? od.P_THINK : (1 - od.P_THINK) / 3;
    }

    // Parents and micros live in typed columns that grow as needed, shared
    // by every open() and copied out at its end.
    // pCand: which replaced rooms' splices could take the break on this wire (a bit each).
    // mK: for a micro, how many of those outside the break's stretch are known to be in view (kv) and not yet looked at (ku), as kv * 4 + ku.
    let CAP_P = 1 << 16; let CAP_M = 1 << 16;
    let B = null;
    function alloc() {
        B = { pRoom: new Int16Array(CAP_P), pgU: new Int8Array(CAP_P), pdU: new Int8Array(CAP_P), pdM: new Int8Array(CAP_P),
              pL: new Int8Array(CAP_P), pF: new Int8Array(CAP_P), plo: new Int8Array(CAP_P), phi: new Int8Array(CAP_P), pCand: new Int8Array(CAP_P),
              mPar: new Int32Array(CAP_M), mL: new Int8Array(CAP_M), mF: new Int8Array(CAP_M), mMask: new Int8Array(CAP_M), mK: new Int8Array(CAP_M), w: new Float64Array(CAP_M) };
    }
    function growP() {
        CAP_P *= 2;
        const o = B;
        for (const k of ['pRoom', 'pgU', 'pdU', 'pdM', 'pL', 'pF', 'plo', 'phi', 'pCand']) { const a = new o[k].constructor(CAP_P); a.set(o[k]); o[k] = a; }
    }
    function growM() {
        CAP_M *= 2;
        const o = B;
        for (const k of ['mPar', 'mL', 'mF', 'mMask', 'mK', 'w']) { const a = new o[k].constructor(CAP_M); a.set(o[k]); o[k] = a; }
    }
    // The splice rule as two tables. c splices in view in the break's stretch,
    // kv more known in view elsewhere, ku not yet looked at elsewhere (each in
    // view three times in four, as stated); V = c + kv + j is how many in view
    // could take the break.
    //   cab[c][kv][ku]  the chance a cable broke: 1 where V is 0, else two in three (one call in three, a splice came apart)
    //   spl[c][kv][ku]  the chance one given splice in view came apart: one in three, shared evenly among the V
    const HT_TABLES = {};       // one pair of tables for each depot's (hidden, come apart) odds
    const POP = [0, 1, 1, 2, 1, 2, 2, 3];
    function hTables(od) {
        const htKey = od.P_HIDDEN + '|' + od.P_SPLICE;
        if (HT_TABLES[htKey]) return HT_TABLES[htKey];
        const pv = 1 - od.P_HIDDEN; const ps = od.P_SPLICE;
        const C = [[1], [1, 1], [1, 2, 1], [1, 3, 3, 1]];
        const cab = []; const spl = [];
        for (let c = 0; c <= 3; c++) {
            cab.push([]); spl.push([]);
            for (let kv = 0; kv <= 3; kv++) {
                cab[c].push([]); spl[c].push([]);
                for (let ku = 0; ku <= 3; ku++) {
                    let a = 0; let s = 0;
                    for (let j = 0; j <= ku; j++) {
                        const pj = C[ku][j] * Math.pow(pv, j) * Math.pow(1 - pv, ku - j);
                        const V = c + kv + j;
                        a += pj * (V > 0 ? 1 - ps : 1);
                        if (V > 0) s += pj * ps / V;
                    }
                    cab[c][kv].push(a); spl[c][kv].push(s);
                }
            }
        }
        HT_TABLES[htKey] = { cab: cab, spl: spl };
        return HT_TABLES[htKey];
    }

    // open(view): every wire and break the opening screen allows, weighted.
    function open(view) {
        if (!B) alloc();
        // the odds this call's rules state: the call's own row, and nothing else
        const od = oddsOf(view.call - 1);
        const st = new Int8Array(23);          // 1 online, 0 offline, 2 replaced (IP)
        view.devices.forEach((dv) => { st[N_OF[dv.id]] = dv.ip ? 2 : (dv.status === 'online' ? 1 : 0); });
        const num = readNumbers(view);
        let nOff = 0;
        for (let p = 0; p < 16; p++) if (st[p] === 0) nOff++;
        const sU = st[16];
        // the bank, first on every trunk, is always online: a screen with it offline fits no wire
        const bankOn = st[19] === 1 && st[20] === 1 && st[21] === 1 && st[22] === 1;
        const saysAll = view.says.map((q) => readSays(q.text)).filter((a) => a);
        const says = saysAll.filter((a) => a.type !== 'thinkFirst' && a.type !== 'trade');
        const thinks = saysAll.filter((a) => a.type === 'thinkFirst');
        const trades = saysAll.filter((a) => a.type === 'trade');
        let nP = 0; let nM = 0;
        let nb = 0;
        for (let n = 0; n < 23; n++) if (st[n] !== 2) nb++;
        const MS = od.MIN_SIDE;
        // each replaced room's bit, and the splice rule's two tables
        const ipIdx = new Int8Array(23).fill(-1);
        let nIpAll = 0;
        for (let p = 0; p < 16; p++) if (st[p] === 2) ipIdx[p] = nIpAll++;
        const HT = hTables(od);
        const cntR = new Int8Array(17);
        for (let ri = 0; bankOn && ri < ROOMS.length; ri++) {
            const room = ROOMS[ri];
            if (room.later && od.P_LATER === 0) continue;       // no later job at this depot
            const R = room.R;
            // offline rooms must be the tail of the room order (replaced rooms say nothing)
            let i = 15; let cnt = 0;
            while (i >= 0 && st[R[i]] !== 1) { if (st[R[i]] === 0) cnt++; i--; }
            if (cnt !== nOff) continue;
            const iOn = i;                       // last online trunk room, -1 if none
            let iOff = 16;
            for (let j = iOn + 1; j < 16; j++) if (st[R[j]] === 0) { iOff = j; break; }
            let wR = (1 / 32) * (room.later ? od.P_LATER * room.wLater : 1 - od.P_LATER);
            wR *= (num.seam === room.entryEdge ? od.P_SEAM : 0) + (1 - od.P_SEAM) / 16;
            wR *= num.numDir === room.d ? od.P_NUMDIR : 1 - od.P_NUMDIR;
            if (wR === 0) continue;                             // a room order this depot's numbering rules out
            // trunk rooms before each gap, for counting where a break may be on this wire
            cntR[0] = 0;
            for (let g = 0; g < 16; g++) cntR[g + 1] = cntR[g] + (st[R[g]] === 2 ? 0 : 1);
            const ipJ = [];                      // where the replaced rooms sit in this room order
            for (let g = 0; g < 16; g++) if (st[R[g]] === 2) ipJ.push(g);
            // what is said is about the room order alone: a later job, or the side of the first room
            let heard = true;
            for (let q = 0; q < says.length && heard; q++) heard = saysHolds(says[q], room);
            if (!heard) continue;
            let pThink = 1;
            for (let q = 0; q < thinks.length; q++) pThink *= thinkWeight(thinks[q], room, od);
            // the heater run's gaps are 1 to 16 (a room always follows the bank): before the first
            // offline room if the heaters are online, after the last online room if not
            const uLo = sU === 1 ? 1 : Math.max(1, iOn + 1); const uHi = sU === 1 ? iOff : 16;
            for (let gU = uLo; gU <= uHi; gU++) {
                if (od.UNITS_U === 'last' && gU !== 16) continue;       // an orderly depot: the heater run comes after the last room
                // how many places the break may be on this wire (the rules: three stay online, three go
                // offline, never inside the bank, which is the trunk's first four, or inside the heater run)
                const aU = 4 + cntR[gU];
                let allowed = nb - 2 * MS + 1;
                for (let t = 1; t <= 3; t++) if (t >= MS && t <= nb - MS) allowed--;
                for (let t = aU + 1; t <= aU + 2; t++) if (t >= MS && t <= nb - MS) allowed--;
                // which splices could take the break on this wire if in view (three boxes online before it,
                // three offline after), as a bit each (cand) and a count; how many of them ARE in view is
                // not on the screen, so the chance of a cable or of a splice is read from HT where the micros are made
                let nS = 0; let cand = 0;
                for (let q = 0; q < ipJ.length; q++) { const tJ = 4 + cntR[ipJ[q]] + (gU <= ipJ[q] ? 3 : 0); if (tJ >= MS && tJ <= nb - MS) { nS++; cand |= 1 << ipIdx[R[ipJ[q]]]; } }
                for (let dU = 1; dU >= -1; dU -= 2) {
                    const firstSide = dU === 1 ? 'W' : 'E';
                    const pGU = od.UNITS_U === 'last' ? 1 : (SIDE[R[gU - 1]] === firstSide ? od.P_UHSIDE / 3 : 0) + (1 - od.P_UHSIDE) / 16;
                    const wU = pGU * (num.uObs === dU ? od.P_UNITDIR : 1 - od.P_UNITDIR);
                    for (let dM = 1; dM >= -1; dM -= 2) {
                        const w = wR * pThink * wU * 0.25 * (num.mObs === dM ? od.P_UNITDIR : 1 - od.P_UNITDIR);
                        if (w === 0) continue;                  // a wire this depot's rules do not allow
                        // the last online box and the first offline box of this wire: the heater run, a room,
                        // or (with no room online) the bank's last air handler; the heater run or a room
                        let L; let lo;
                        if (sU === 1 && gU >= iOn + 1) { L = dU === 1 ? 18 : 16; lo = gU; }
                        else if (iOn < 0) { L = dM === 1 ? 22 : 19; lo = 0; }
                        else { L = R[iOn]; lo = iOn + 1; }
                        let F; let hi;
                        if (sU === 0 && gU <= iOff) { F = dU === 1 ? 16 : 18; hi = gU; }
                        else { F = R[iOff]; hi = iOff; }
                        if (nP >= CAP_P) growP();
                        const pi = nP++;
                        B.pRoom[pi] = ri; B.pgU[pi] = gU; B.pdU[pi] = dU; B.pdM[pi] = dM;
                        B.pL[pi] = L; B.pF[pi] = F; B.plo[pi] = lo; B.phi[pi] = hi; B.pCand[pi] = cand;
                        const m = hi - lo;
                        // Every replaced room in the break's stretch could take the break, so nOut of the
                        // nS sit outside the stretch; none of those has been looked at yet.
                        if (m <= 0) {
                            if (nM >= CAP_M) growM();
                            B.mPar[nM] = pi; B.mL[nM] = L; B.mF[nM] = F; B.mMask[nM] = 0; B.mK[nM] = nS; B.w[nM] = w * HT.cab[0][0][nS] / allowed; nM++;
                            continue;
                        }
                        if (m > nS) throw new Error('NetworkTrace: a replaced room in the break\'s stretch that could not take the break');
                        const nOut = nS - m;
                        for (let mask = 0; mask < (1 << m); mask++) {
                            let pm = 1; let cnt2 = 0;
                            for (let b = 0; b < m; b++) { if (mask & (1 << b)) { pm *= 1 - od.P_HIDDEN; cnt2++; } else pm *= od.P_HIDDEN; }
                            const wPiece = w * pm * HT.cab[cnt2][0][nOut] / (allowed * (cnt2 + 1));     // this cable broke
                            const wSpl = cnt2 > 0 ? w * pm * HT.spl[cnt2][0][nOut] : 0;                 // this splice in view came apart
                            let prev = L;
                            for (let b = 0; b <= m; b++) {
                                if (b < m && !(mask & (1 << b))) continue;      // a well-hidden splice: the cable runs past it, and it holds
                                const cur = b < m ? R[lo + b] : F;
                                // a piece of cable between two places the trunk shows: the cable broke
                                if (nM + 1 >= CAP_M) growM();
                                B.mPar[nM] = pi; B.mL[nM] = prev; B.mF[nM] = cur; B.mMask[nM] = mask; B.mK[nM] = nOut; B.w[nM] = wPiece; nM++;
                                // the splice in view at `cur` came apart
                                if (b < m && wSpl > 0) { B.mPar[nM] = pi; B.mL[nM] = cur; B.mF[nM] = cur; B.mMask[nM] = mask; B.mK[nM] = nOut; B.w[nM] = wSpl; nM++; }
                                prev = cur;
                            }
                        }
                    }
                }
            }
        }
        // Another trade had the ceiling open along a side: the stated rule. A side
        // with a room, or its hall's heater, offline is "right" if a stop at some
        // room there, or that heater, finds the break (the side of this micro's
        // two finding places), else "wrong". The sentence is said on P_TRADE of
        // the calls that have both, and names a right side P_TRADE_HIT of the
        // time, each right side (or each wrong one) as likely as any other.
        {
            const offSide = { N: false, E: false, S: false, W: false, M: false };
            for (let n = 0; n < 19; n++) if (st[n] === 0) offSide[SIDE[n]] = true;      // rooms and hall heaters; a heater is on its hall's side
            const nOffSides = (offSide.N ? 1 : 0) + (offSide.E ? 1 : 0) + (offSide.S ? 1 : 0) + (offSide.W ? 1 : 0);
            const T = trades.length ? trades[0].to : null;
            for (let i = 0; i < nM; i++) {
                const a = SIDE[B.mL[i]]; const b = SIDE[B.mF[i]];
                let r = 0;
                if (a !== 'M' && offSide[a]) r++;
                if (b !== 'M' && b !== a && offSide[b]) r++;
                const wr = nOffSides - r;
                const both = r > 0 && wr > 0;
                if (T === null) { if (both) B.w[i] *= 1 - od.P_TRADE; continue; }       // it could have been said on this wire, and was not
                if (!both || !offSide[T]) { B.w[i] = 0; continue; }                     // it could not have been said on this wire
                B.w[i] *= (a === T || b === T) ? od.P_TRADE_HIT / r : (1 - od.P_TRADE_HIT) / wr;
            }
        }
        return { pRoom: B.pRoom.slice(0, nP), pgU: B.pgU.slice(0, nP), pdU: B.pdU.slice(0, nP), pdM: B.pdM.slice(0, nP),
                 pL: B.pL.slice(0, nP), pF: B.pF.slice(0, nP), plo: B.plo.slice(0, nP), phi: B.phi.slice(0, nP), pCand: B.pCand.slice(0, nP),
                 mPar: B.mPar.slice(0, nM), mL: B.mL.slice(0, nM), mF: B.mF.slice(0, nM), mMask: B.mMask.slice(0, nM), mK: B.mK.slice(0, nM), w: B.w.slice(0, nM),
                 st: st, od: od, n: nM, nP: nP, ipIdx: ipIdx, HT: HT, looked: 0 };
    }

    // The place key between two nodes, as a table.
    let KT = null;
    function keyTable() {
        if (KT) return KT;
        const t = [];
        for (let a = 0; a < 23; a++) { t.push([]); for (let b = 0; b < 23; b++) t[a].push(a === b ? null : dirKey(a, b)); }
        KT = t;
        return t;
    }

    // Take one result of a stop into the weights: a miss (live or dead, with
    // its line) or a "nothing". Returns how many micros it ruled out.
    function update(S, entry) {
        const n = N_OF[entry.device];
        const ln = readLine(entry.device, entry.text);     // the words, and only the words
        const code = ln.code;
        const key = ln.key ? ln.key.slice(ln.key.indexOf('|') + 1) : null;
        const T = keyTable()[n];
        const isIp = S.st[n] === 2;
        const online = S.st[n] === 1;
        // this replaced room's bit, and whether its splice has been looked at before (a second look says nothing new)
        const bit = isIp ? 1 << S.ipIdx[n] : 0;
        const first = isIp && !((S.looked || 0) & bit);
        if (isIp) S.looked = (S.looked || 0) | bit;
        const HT = S.HT; const pv = 1 - S.od.P_HIDDEN;
        let out = 0;
        for (let i = 0; i < S.n; i++) {
            if (S.w[i] === 0) continue;
            let l = 1;
            if (n === S.mL[i] || n === S.mF[i]) l = 0;                 // it would have found
            else {
                const pi = S.mPar[i];
                const room = ROOMS[S.pRoom[pi]];
                if (!isIp) {
                    if (code === 'nothing') l = 0;
                    else {
                        // the line's place, and "the trunk ends here" (and its absence at any other dead box)
                        const nb = online ? nextNode(room, S.pgU[pi], S.pdU[pi], S.pdM[pi], n)
                            : prevNode(room, S.pgU[pi], S.pdU[pi], S.pdM[pi], n);
                        if (nb < 0 || T[nb] !== key) l = 0;
                        if (l !== 0 && !online) {
                            const isLast = nextNode(room, S.pgU[pi], S.pdU[pi], S.pdM[pi], n) < 0;
                            if (isLast !== ln.end) l = 0;
                        }
                    }
                } else {
                    const j = room.pos[n];
                    const lo = S.plo[pi]; const hi = S.phi[pi];
                    let live; let factor = 1; let decided = false;
                    if (j >= lo && j < hi) {                           // in the break's gap
                        const shown = (S.mMask[i] >> (j - lo)) & 1;
                        if (!shown) { l = code === 'nothing' ? 1 : 0; decided = true; }
                        else if (code === 'nothing') { l = 0; decided = true; }
                        else live = S.mL[i] === S.pL[pi] ? false : j < room.pos[S.mL[i]];
                    } else if (first && (S.pCand[pi] & bit)) {
                        // A splice outside the break's stretch that could have taken the break. Seeing it, or
                        // seeing nothing, also says how many splices in view there are for the stated one call
                        // in three to be shared among (or whether there is one at all): the micro's chance is
                        // re-read from the table with this splice known.
                        const c = POP[S.mMask[i]]; const kv = S.mK[i] >> 2; const ku = S.mK[i] & 3;
                        const G = S.mL[i] === S.mF[i] ? HT.spl[c] : HT.cab[c];
                        if (code === 'nothing') { l = S.od.P_HIDDEN * G[kv][ku - 1] / G[kv][ku]; S.mK[i] = kv * 4 + ku - 1; decided = true; }
                        else { live = j < lo; factor = pv * G[kv + 1][ku - 1] / G[kv][ku]; S.mK[i] = (kv + 1) * 4 + ku - 1; }
                    } else if (code === 'nothing') { l = S.od.P_HIDDEN; decided = true; }
                    else { live = j < lo; factor = 1 - S.od.P_HIDDEN; }
                    if (!decided) {
                        if ((code === 'live') !== live) l = 0;
                        else {
                            const nb = live ? nextNode(room, S.pgU[pi], S.pdU[pi], S.pdM[pi], n)
                                : prevNode(room, S.pgU[pi], S.pdU[pi], S.pdM[pi], n);
                            l = (nb >= 0 && T[nb] === key) ? factor : 0;
                        }
                        if (l !== 0 && !live) {
                            const isLast = nextNode(room, S.pgU[pi], S.pdU[pi], S.pdM[pi], n) < 0;
                            if (isLast !== ln.end) l = 0;
                        }
                    }
                }
            }
            if (l === 0) out++;
            S.w[i] *= l;
        }
        if (out * 2 > S.n) compact(S);
        return out;
    }
    // Drop the micros a result ruled out (the parent columns stay).
    function compact(S) {
        let k = 0;
        for (let i = 0; i < S.n; i++) if (S.w[i] > 0) k++;
        const mPar = new Int32Array(k); const mL = new Int8Array(k); const mF = new Int8Array(k); const mMask = new Int8Array(k); const mK = new Int8Array(k); const w = new Float64Array(k);
        k = 0;
        for (let i = 0; i < S.n; i++) if (S.w[i] > 0) { mPar[k] = S.mPar[i]; mL[k] = S.mL[i]; mF[k] = S.mF[i]; mMask[k] = S.mMask[i]; mK[k] = S.mK[i]; w[k] = S.w[i]; k++; }
        S.mPar = mPar; S.mL = mL; S.mF = mF; S.mMask = mMask; S.mK = mK; S.w = w; S.n = k;
    }

    // Chance each box finds the break.
    function findOdds(S) {
        const f = new Float64Array(23);
        let tot = 0;
        for (let i = 0; i < S.n; i++) {
            const w = S.w[i];
            if (w === 0) continue;
            tot += w; f[S.mL[i]] += w; if (S.mF[i] !== S.mL[i]) f[S.mF[i]] += w;
        }
        if (tot > 0) for (let n = 0; n < 23; n++) f[n] /= tot;
        return f;
    }
    const stoppedSet = (view) => { const s = {}; view.log.forEach((e) => { s[N_OF[e.device]] = true; }); return s; };

    // The box most likely to find, of those not stopped at.
    function exactPick(S, view) {
        const f = findOdds(S);
        const st = stoppedSet(view);
        let best = -1; let bv = -1;
        for (let n = 0; n < 23; n++) if (!st[n] && f[n] > bv + 1e-12) { bv = f[n]; best = n; }
        return { id: NODES[best].id, p: bv };
    }
    // The one sketch: the likeliest wire. Returns its parent index, or -1.
    function sketch(S) {
        const tot = new Float64Array(S.nP);
        for (let i = 0; i < S.n; i++) if (S.w[i] > 0) tot[S.mPar[i]] += S.w[i];
        let best = -1; let bv = 0;
        for (let i = 0; i < S.nP; i++) if (tot[i] > bv * (1 + 1e-9)) { bv = tot[i]; best = i; }
        return best;
    }
    // PERSON's stop: a replaced room in the sketch's gap, else the sketch's
    // last online box, else its first offline box; but when, leaving out
    // the stops that showed nothing, the last two stops both missed on the
    // live side, the sketch's first offline box first. Failing all of
    // those, the box most likely to find.
    function personPick(S, view) {
        const pi = sketch(S);
        const st = stoppedSet(view);
        if (pi >= 0) {
            const R = ROOMS[S.pRoom[pi]].R;
            for (let j = S.plo[pi]; j < S.phi[pi]; j++) if (!st[R[j]]) return NODES[R[j]].id;
            const codes = view.log.filter((e) => e.code !== 'nothing').map((e) => e.code);
            const twoLive = codes.length >= 2 && codes[codes.length - 1] === 'live' && codes[codes.length - 2] === 'live';
            const L = S.pL[pi]; const F = S.pF[pi];
            if (twoLive) { if (!st[F]) return NODES[F].id; if (!st[L]) return NODES[L].id; }
            else { if (!st[L]) return NODES[L].id; if (!st[F]) return NODES[F].id; }
        }
        return exactPick(S, view).id;
    }

    // ── The plan fills in: marks(view) ───────────────────────────────
    // What the plan may draw while a call is open, as data. It is a
    // function of three things the player has already been given and never
    // of the deal: each stop's line read from its WORDS (view.log), what
    // the boss has drawn or named (view.boss.calls) and the find
    // (view.marks). A view that has been through JSON gives the same marks.
    //   stops  [{ id, state ('live' | 'dead' | 'nothing'), end (the line
    //            said the trunk ends there), dir ('out': the wire goes on
    //            to the place; 'in': it comes in from it; null), place (the
    //            line's own words for it), fits (every box those words
    //            fit) }], one for each stop that missed, in order
    //   hops   [{ from, to, by }]: a hop is drawn only where what the
    //            player has been told pins it. by 'line': the line's place
    //            fits exactly one box. by 'boss': he drew it. by 'find': the
    //            cable that broke (none where a splice came apart). `from`
    //            is the end nearer the panel.
    //   named  [id]: a controller the boss named
    //   drawn  [{ run: [ids, in wire order] }]: his drawings, as he gave them
    //   found  null | { up, down, at }
    // Every box a line's place could mean, seen from box `from`. "One end
    // of the heater run" is UH-1 or UH-3; "the next air handler along the
    // bank" is the one beside it toward that end.
    function fitsOf(from, key) {
        const p = key.split(':');
        if (p[0] === 'B') { const to = from + (p[1] === 'east' ? 1 : -1); return isAH(to) && to < NODES.length ? [to] : []; }
        const out = [];
        for (let n = 0; n < NODES.length; n++) if (n !== from && dirKey(from, n) === key && (p[0] !== 'H' || n !== 17)) out.push(n);
        return out;
    }
    function marks(view) {
        const out = { stops: [], hops: [], named: [], drawn: [], found: null };
        const seen = {};
        const hop = (a, b, by) => { const k = a + '>' + b; if (!seen[k]) { seen[k] = true; out.hops.push({ from: a, to: b, by: by }); } };
        view.log.forEach((e) => {
            const ln = readLine(e.device, e.text);
            const m = { id: e.device, state: ln.code, end: ln.end, dir: null, place: null, fits: [] };
            if (ln.key) {
                const from = N_OF[e.device];
                const key = ln.key.slice(ln.key.indexOf('|') + 1);
                m.dir = ln.dir;
                m.place = phrase(from, key, ln.dir === 'out');
                m.fits = fitsOf(from, key).map((n) => NODES[n].id);
                if (m.fits.length === 1) { if (ln.dir === 'out') hop(e.device, m.fits[0], 'line'); else hop(m.fits[0], e.device, 'line'); }
            }
            out.stops.push(m);
        });
        ((view.boss && view.boss.calls) || []).forEach((b) => {
            if (b.kind === 'wire') {
                const run = (b.from ? [b.from] : []).concat(b.stretch, b.to ? [b.to] : []);
                out.drawn.push({ run: run });
                for (let i = 1; i < run.length; i++) hop(run[i - 1], run[i], 'boss');
            } else out.named.push(b.name);
        });
        if (view.marks && view.marks.length) {
            const f = view.marks[0];
            out.found = { up: f.up, down: f.down, at: f.at };
            if (f.at === null) hop(f.up, f.down, 'find');
        }
        return out;
    }

    // ── The depot, for the page to draw ──────────────────────────────
    const PLAN = deepFreeze({
        boxes: NODES.map((d) => ({ id: d.id, kind: d.kind, side: d.side, x: d.x, y: d.y, label: d.label, short: d.short })),
        ring: NODES.filter((d) => isRoom(d.n)).map((d) => d.id),
        heaterHall: NODES.filter((d) => isUH(d.n)).reduce((o, d) => { o[d.id] = d.side; return o; }, {}),
        mezzanine: NODES.filter((d) => isAH(d.n)).map((d) => d.id),
        panel: { id: ROUTER.id, x: ROUTER.x, y: ROUTER.y, label: ROUTER.label },
        sides: Object.assign({}, SIDEWORD),
    });

    return {
        LEVELS: LEVELS,
        OPENING: OPENING,
        PLAN: PLAN,
        BUILDING: NI.BUILDING,
        newShift: newShift,
        nextShift: nextShift,
        view: view,
        act: act,
        nextCall: nextCall,
        boss: boss,
        settle: settle,
        marks: marks,
        describe: describe,
        name: name,
        againText: NI.againText,
        printText: NI.printText,
        notes: NI.notes,
        truth: truth,
    };
})();

if (typeof window !== 'undefined') { window.NetworkTrace = NetworkTrace; }
