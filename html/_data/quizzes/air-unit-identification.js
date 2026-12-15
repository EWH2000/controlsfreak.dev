// Question bank for the Unit Identification quiz, exposed to Nunjucks
// as `quizzes['air-unit-identification']`. Lives in _data/ so two
// consumers read one source: the page's inline JS (mounts the engine
// in the browser) and the FAQPage JSON-LD emitter in head.njk.
//
// Schema lives in html/scripts/quiz-engine.js's header. `id`s are
// kebab-case and stable across edits — they namespace the
// cf_quiz_air-unit-identification_* localStorage keys. Pairs with the
// Unit Identification lesson; learnMore hrefs deep-link its <h2>
// anchors. Coverage: the three questions, the five-family lineup, CV vs
// VAV, heat-pump and fan-coil look-alikes, schedules and nameplates, and
// the announce-itself method with its guardrails. Sequential order is the lesson walk: three questions →
// the lineup → the paper trail → when the paper lies.
//
// Quiz prose is painted post-load (the units walker doesn't reach it),
// so unit values carry static metric parentheticals per the
// metric-rounding policy — results close on the displayed operands.

module.exports = [
    // ── Three questions before the nameplate ───────────────
    {
        type: 'mcq',
        id: 'aid-three-questions',
        prompt: 'You\'re standing in front of an air-side unit you\'ve never seen, and the nameplate is behind a locked panel. Which three questions does the lesson say you can answer from ten feet away?',
        choices: [
            { id: 'a', text: 'Where does it sit, what\'s in the cabinet, and where does its air come from and go.', correct: true },
            { id: 'b', text: 'What brand it is, how old it is, and what voltage and phase it runs on.' },
            { id: 'c', text: 'What its design CFM, external static, coil capacities, and electrical data are.' },
            { id: 'd', text: 'Whether it\'s heating or cooling right now, and at what setpoint.' }
        ],
        explain: 'Siting, cabinet contents, and connections are readable with your hands in your pockets — and between them they corner nearly everything on a commercial roof or in a mechanical room. Design numbers live on the schedule, brand and age on the nameplate; both are paper, and paper is step two — sometimes a lying step two.',
        learnMore: { href: '/education/air-unit-identification.html#three-questions', label: 'Unit Identification — Three Questions' },
        tags: ['forced-air', 'identification']
    },

    // ── The lineup ─────────────────────────────────────────
    {
        type: 'mcq',
        id: 'aid-pipes-vs-compressors',
        prompt: 'One cabinet observation separates a built-up air handler from packaged DX equipment faster than anything else. What is it?',
        choices: [
            { id: 'a', text: 'Pipe pairs at the coils vs compressors and condenser fans onboard.', correct: true },
            { id: 'b', text: 'The supply fan: how big it is, and whether a drive runs it.' },
            { id: 'c', text: 'Whether the cabinet sits on a roof curb or indoors in a mechanical room.' },
            { id: 'd', text: 'Single-wall vs double-wall cabinet construction.' }
        ],
        explain: 'An air handler is a borrower: bare coils fed by pipe pairs from a plant that lives elsewhere. Packaged equipment brought its own plant along — compressors, a condenser section, often a burner. Location is only a habit (built-up units turn up on roofs too), and the pipes outrank the address.',
        learnMore: { href: '/education/air-unit-identification.html#the-lineup', label: 'Unit Identification — The Lineup' },
        tags: ['forced-air', 'identification', 'rtu']
    },
    {
        type: 'mcq',
        id: 'aid-no-return-duct',
        prompt: 'A rooftop unit has an intake hood, a burner section, and a supply duct into the building — but you walk around it twice and there is no return duct at all. What is it?',
        choices: [
            { id: 'a', text: 'A makeup-air unit (or DOAS) — a 100% outside-air machine.', correct: true },
            { id: 'b', text: 'A packaged RTU whose return connection is hidden inside the curb.' },
            { id: 'c', text: 'A built-up AHU that happens to be outdoors.' },
            { id: 'd', text: 'An oversized exhaust fan serving the kitchen hoods.' }
        ],
        explain: 'No return duct means nothing recirculates: the unit conditions outside air only, replacing what hoods and exhaust fans throw away. An RTU\'s return does drop through the curb — but you\'d still find a mixing section behind the hood, and the MAU has none. The missing duct is the whole identification.',
        learnMore: { href: '/education/air-unit-identification.html#the-lineup', label: 'Unit Identification — The Lineup' },
        tags: ['forced-air', 'identification', 'makeup-air']
    },
    {
        type: 'mcq',
        id: 'aid-lineset',
        prompt: 'Two copper lines — one fat and insulated, one skinny and bare — run from a fan unit above a ceiling, out through the wall, to a boxy fan-equipped unit on a pad outside. What are you looking at?',
        choices: [
            { id: 'a', text: 'A split system — that\'s the refrigerant lineset between its halves.', correct: true },
            { id: 'b', text: 'A fan coil — those are its chilled-water supply and return lines.' },
            { id: 'c', text: 'Condensate and makeup-water piping for the fan unit above the ceiling.' },
            { id: 'd', text: 'A ducted supply-and-return connection to a packaged rooftop unit.' }
        ],
        explain: 'A chilled-water pair would both be insulated and would head for a plant, not a fan-equipped box on a pad. Fat-insulated plus skinny-bare is the refrigerant signature — suction line insulated, liquid line bare. Follow the lineset and you\'ve identified both ends at once.',
        learnMore: { href: '/education/air-unit-identification.html#the-lineup', label: 'Unit Identification — The Lineup' },
        tags: ['forced-air', 'identification', 'split-system']
    },
    {
        type: 'tf',
        id: 'aid-vav-tell',
        prompt: 'A VFD on the supply fan is enough, by itself, to call a unit VAV.',
        answer: false,
        explain: 'False. The VAV signature is a conjunction: a drive on the fan, AND terminal boxes with actuators out along the supply duct, AND a duct-static setpoint the fan serves. Modern constant-volume units carry drives too — for balancing and soft starts — so follow the supply duct: boxes say VAV; diffusers straight off the trunk usually say constant volume, though newer single-zone units often vary fan speed to the zone\'s own load with no boxes at all (single-zone VAV).',
        learnMore: { href: '/education/air-unit-identification.html#the-lineup', label: 'Unit Identification — The Lineup' },
        tags: ['forced-air', 'identification', 'vav']
    },
    {
        type: 'tf',
        id: 'aid-heat-pump-tell',
        prompt: 'You can reliably tell a heat-pump RTU from a straight-cooling RTU by walking around the cabinet.',
        answer: false,
        explain: 'False. Same curb, same hood, same cabinet — the reversing valve that makes it a heat pump lives inside the refrigerant circuit. The tell is paper: a model code one letter off its cooling-only sibling, a nameplate whose heating section names the compressor instead of a burner. Some questions only the nameplate can answer.',
        learnMore: { href: '/education/air-unit-identification.html#the-lineup', label: 'Unit Identification — The Lineup' },
        tags: ['forced-air', 'identification', 'heat-pump']
    },

    // ── The paper trail ────────────────────────────────────
    {
        type: 'numeric',
        id: 'aid-tonnage',
        prompt: 'A packaged unit\'s model string carries the digits 060, following the common thousands-of-BTU/h convention (60,000 BTU/h ≈ 17.6 kW). What nominal cooling capacity is that in tons? Enter the answer in tons.',
        answer: 5,
        tolerance: 0.1,
        unit: 'tons',
        explain: '60,000 BTU/h ÷ 12,000 BTU/h per ton = 5 tons (about 17.6 kW). It\'s a convention, not a law — placements differ by manufacturer and some strings encode airflow instead — so treat the digits as a hypothesis and the mechanical schedule as the arbiter.',
        learnMore: { href: '/education/air-unit-identification.html#paper-trail', label: 'Unit Identification — The Paper Trail' },
        tags: ['forced-air', 'identification', 'nameplate']
    },
    {
        type: 'mcq',
        id: 'aid-which-schedule',
        prompt: 'Over the phone: "RTU-3\'s design airflow? Check the schedule." Where do you actually look?',
        choices: [
            { id: 'a', text: 'The mechanical schedule — a table on the M-series drawings.', correct: true },
            { id: 'b', text: 'The BACnet Schedule object programmed into the unit\'s controller.' },
            { id: 'c', text: 'The time-of-day occupancy schedule the BMS runs the unit on.' },
            { id: 'd', text: 'The filter-change schedule in the unit\'s maintenance log.' }
        ],
        explain: 'Three unrelated things share the word. Design data — airflow, static, coil capacities, electrical, location, serves — lives in the mechanical schedule on the drawings, one row per unit. The BACnet Schedule object and the occupancy calendar are runtime artifacts; neither knows what the unit was designed to do.',
        learnMore: { href: '/education/air-unit-identification.html#paper-trail', label: 'Unit Identification — The Paper Trail' },
        tags: ['forced-air', 'identification', 'drawings']
    },

    {
        type: 'mcq',
        id: 'aid-schedule-columns',
        prompt: 'You open a mechanical schedule row for the first time. Which two columns does the lesson say are worth reading first?',
        choices: [
            { id: 'a', text: 'Location and what the unit serves.', correct: true },
            { id: 'b', text: 'Design airflow and external static.' },
            { id: 'c', text: 'Coil capacities and electrical data.' },
            { id: 'd', text: 'Manufacturer and model number.' }
        ],
        explain: 'Where the unit is and what it feeds tell you what you are standing in front of and what depends on it. The airflow, static, coil and electrical columns are design data you will want later. A model number in the row earns its keep later, when you compare it with the nameplate.',
        learnMore: { href: '/education/air-unit-identification.html#paper-trail', label: 'Unit Identification — The Paper Trail' },
        tags: ['forced-air', 'identification', 'drawings']
    },
    {
        type: 'mcq',
        id: 'aid-nameplate-mismatch',
        prompt: 'The cabinet is stenciled RTU-3 and the schedule has an RTU-3 row, but the model number on the unit\'s nameplate appears nowhere in the schedule. What is the most valuable thing that tells you?',
        choices: [
            { id: 'a', text: 'Someone replaced the unit and the drawings do not know yet.', correct: true },
            { id: 'b', text: 'The nameplate is sun-bleached and has been misread.' },
            { id: 'c', text: 'The schedule lists only the original design airflow.' },
            { id: 'd', text: 'The unit belongs to a different tenant\'s system.' }
        ],
        explain: 'The nameplate is the factory\'s word and the schedule is the designer\'s. When they disagree on the model, the likeliest story is a swap that never reached the drawings, so the schedule\'s other columns may no longer describe the box in front of you. Treat that row as suspect until you have checked the rest.',
        learnMore: { href: '/education/air-unit-identification.html#paper-trail', label: 'Unit Identification — The Paper Trail' },
        tags: ['forced-air', 'identification', 'nameplate']
    },
    {
        type: 'mcq',
        id: 'aid-nameplate-electrical',
        prompt: 'You are checking whether the wire and breaker feeding a packaged unit match what the factory intended. Which nameplate lines are the ones they were sized from?',
        choices: [
            { id: 'a', text: 'Minimum circuit ampacity and maximum overcurrent protection.', correct: true },
            { id: 'b', text: 'Refrigerant type and factory charge, as stamped on DX units.' },
            { id: 'c', text: 'Serial number and manufacture date stamped by the factory.' },
            { id: 'd', text: 'Nominal cooling capacity in the model string.' }
        ],
        explain: 'The electrical block of the nameplate carries voltage and phase, minimum circuit ampacity and maximum overcurrent protection, and those are the numbers the wire and breaker are sized from. Refrigerant data and the model string describe the refrigerant side and the capacity, not the supply circuit.',
        learnMore: { href: '/education/air-unit-identification.html#paper-trail', label: 'Unit Identification — The Paper Trail' },
        tags: ['forced-air', 'identification', 'nameplate']
    },


    // ── When the paper lies ────────────────────────────────
    {
        type: 'gotcha',
        id: 'aid-paper-lies-gotcha',
        prompt: 'A service call in an unfamiliar building. The BMS and the drawings say one thing; the ceiling bay says another. What\'s the story?',
        snippet: '<pre class="quiz-snippet">BMS GRAPHIC      AHU-2\nM-SCHEDULE       AHU-2 · PENTHOUSE · 30,000 CFM (51,000 m³/h)\nIN FRONT OF YOU  2 ft (0.6 m) box · fan + piped coil\n                 condensate pan · grille in the tile below</pre>',
        choices: [
            { id: 'a', text: 'The graphic and schedule are right — this is AHU-2\'s terminal section.' },
            { id: 'b', text: 'The box is a fan coil; the graphic filed it under the wrong family.', correct: true },
            { id: 'c', text: 'The penthouse unit was relocated into the ceiling during a renovation.' },
            { id: 'd', text: 'The schedule row is a typo — a 30,000 CFM unit fits in a ceiling bay.' }
        ],
        explain: 'A two-foot (0.6 m) box with a fan and a piped coil is a fan coil, whatever the graphic says. Thirty thousand CFM (51,000 m³/h) is a built-up unit the size of a small room — it cannot hide in a ceiling bay. When the name, the prints, and the box disagree, believe the box; then start auditing the paper.',
        learnMore: { href: '/education/air-unit-identification.html#paper-lies', label: 'Unit Identification — When the Paper Lies' },
        tags: ['forced-air', 'identification', 'documentation']
    },
    {
        type: 'tf',
        id: 'aid-site-names',
        prompt: 'A building engineer who has worked the site for years calls a unit by the same name the BMS graphic gives it. That agreement still does not settle what the unit is.',
        answer: true,
        explain: 'True. The people on site are supposed to be the living documentation, but they may have learned the names from that same graphic, and where it is wrong they inherit the same confusion. A name that may share the graphic\'s origin is not a second, independent witness. The cabinet settles it: where it sits, what is inside, and where its air comes from and goes.',
        learnMore: { href: '/education/air-unit-identification.html#paper-lies', label: 'Unit Identification — When the Paper Lies' },
        tags: ['forced-air', 'identification', 'documentation']
    },
    {
        type: 'mcq',
        id: 'aid-announce-itself',
        prompt: 'Documentation has failed you completely, and you need to match BMS points to real cabinets in July without disturbing the building. The lesson\'s method?',
        choices: [
            { id: 'a', text: 'Command the off-season heating valve and watch its output LED at the cabinet.', correct: true },
            { id: 'b', text: 'Command each supply fan off in turn and listen for which unit spins down.' },
            { id: 'c', text: 'Pull disconnects one at a time until a complaint call locates the unit.' },
            { id: 'd', text: 'Command the OA dampers full open and watch which space drifts warm.' }
        ],
        explain: 'Command the season that\'s asleep — after checking it really is: with the boiler verified off and the loop cold, a heating-valve command moves a signal, not the building (plenty of plants run hot water all summer for reheat, so confirm before you trust it). Where there\'s no LED to watch, meter the output terminals. Killing fans and pulling disconnects announce themselves to the occupants, not just to you. Keep it brief, command a specific output rather than a demand, skip life-safety and freeze-risk paths, and release every override — then watch it actually return to auto.',
        learnMore: { href: '/education/air-unit-identification.html#paper-lies', label: 'Unit Identification — When the Paper Lies' },
        tags: ['forced-air', 'identification', 'overrides']
    },
    {
        type: 'gotcha',
        id: 'aid-cooling-call-probe',
        prompt: 'It is January. You cannot tell which rooftop unit a BMS point belongs to, so you command its first-stage cooling to see which cabinet reacts. Why is that the wrong probe?',
        snippet: '<pre class="quiz-snippet">MONTH     JANUARY\nPOINT     RTU-? COOL STAGE 1\nCOMMAND   ON (override)\nGOAL      find the cabinet</pre>',
        choices: [
            { id: 'a', text: 'A cooling call is a sequence, and the economizer may open the OA damper.', correct: true },
            { id: 'b', text: 'A cooling call is only a software flag, with no real output wired behind it.' },
            { id: 'c', text: 'Only a heating-valve command is allowed to be overridden.' },
            { id: 'd', text: 'A cooling call can only be tested by metering the compressor.' }
        ],
        explain: 'On a packaged unit a first-stage cooling call is not one output but a sequence, and an integrated economizer answers it by opening the outside-air damper. In January that is a freeze-risk path. Command one specific output that cannot matter this season instead, keep it brief, tell the operator, and release it afterward.',
        learnMore: { href: '/education/air-unit-identification.html#paper-lies', label: 'Unit Identification — When the Paper Lies' },
        tags: ['forced-air', 'identification', 'overrides']
    },
];
