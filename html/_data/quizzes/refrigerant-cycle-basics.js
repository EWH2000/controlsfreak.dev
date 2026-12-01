// Question bank for the Refrigerant Cycle Basics quiz, exposed to
// Nunjucks as `quizzes['refrigerant-cycle-basics']`. Lives in _data/ so
// two consumers read one source: the page's inline JS (mounts the
// engine in the browser) and the FAQPage JSON-LD emitter in head.njk
// (indexable Q&A for search).
//
// Schema lives in html/scripts/quiz-engine.js's header. `id`s are
// kebab-case and stable across edits — they namespace the
// cf_quiz_refrigerant-cycle-basics_* localStorage keys. Pairs with the
// Refrigerant Cycle Basics lesson; learnMore hrefs deep-link its <h2>
// anchors.
//
// The bank is deliberately larger than the page's defaultCount (10):
// the engine samples an overflowing bank, so each run draws a
// different subset (buildQueue() in quiz-engine.js). Coverage tracks
// the lesson's sections — the four components (heat moved rather than
// made, what each component does, and the two common types of
// metering device), high side vs. low side, the pressure-temperature
// lock and the pipe run where it stops holding (the suction line), the
// cycle end to end (the two pressures moving together, the gap between
// the two saturation temperatures), and what the lesson sets up next
// (a running compressor versus a cycle running right).
//
// File order matters here: the page's default order is sequential, and
// a sampled run in that order keeps the order below. Each of these
// sits ahead of existing questions whose explanation or choice text
// would answer it: heat-moved-not-made before condenser-high-side, and
// pressures-move-together before compressor-lift and two-pressures.
// Keep them there.

module.exports = [
    // ── The four components ────────────────────────────────
    {
        type: 'mcq',
        id: 'compressor-boundary',
        prompt: 'Cool low-pressure vapor arrives at one component and leaves it as hot high-pressure vapor — and that component is the dividing line between the low side and the high side. Which one is it?',
        choices: [
            { id: 'a', text: 'The condenser.' },
            { id: 'b', text: 'The compressor.', correct: true },
            { id: 'c', text: 'The evaporator.' },
            { id: 'd', text: 'The metering device.' }
        ],
        explain: 'The compressor is the pump of the loop. Suction-line vapor (low side) comes in; it squeezes that vapor and pushes it out the discharge line (high side) as hot, high-pressure vapor. Pressure rises across it, so it\'s one of the two boundaries between the pressure zones — the metering device is the other.',
        learnMore: { href: '/education/refrigerant-cycle-basics.html#components', label: 'Refrigerant Cycle Basics — The four components' },
        tags: ['refrigeration', 'cycle']
    },
    {
        type: 'mcq',
        id: 'where-it-boils',
        prompt: 'In cooling mode, where does the refrigerant boil — absorbing heat from the air being conditioned?',
        choices: [
            { id: 'a', text: 'The condenser.' },
            { id: 'b', text: 'The evaporator.', correct: true },
            { id: 'c', text: 'The compressor.' },
            { id: 'd', text: 'The liquid line.' }
        ],
        explain: 'The evaporator is the cold coil. Cold low-pressure refrigerant inside is colder than the return air blown across it, so heat moves from the air into the refrigerant and the refrigerant boils (liquid → vapor). That phase change is the actual cooling work. By the outlet it\'s cool low-pressure vapor — exactly what the compressor wants on its suction line.',
        learnMore: { href: '/education/refrigerant-cycle-basics.html#components', label: 'Refrigerant Cycle Basics — The four components' },
        tags: ['refrigeration', 'cycle']
    },
    {
        type: 'mcq',
        id: 'heat-moved-not-made',
        prompt: 'In cooling mode the refrigerant picks up heat from the indoor air at the evaporator. What becomes of that heat?',
        choices: [
            { id: 'a', text: 'It\'s used up as the liquid boils, so the vapor leaving the coil carries none of it.' },
            { id: 'b', text: 'It\'s turned into pressure by the compressor, which is why the discharge reads high.' },
            { id: 'c', text: 'It\'s carried to the condenser and given up to outdoor air as the vapor condenses.', correct: true },
            { id: 'd', text: 'It\'s soaked up by the metering device, the one spot where the refrigerant turns cold.' }
        ],
        explain: 'A refrigerant doesn\'t make cold; it moves heat, from inside the building to outside in cooling mode. The liquid takes heat in as it boils in the evaporator, the compressor pushes that vapor on to the condenser, and there the vapor gives the heat up to outdoor air as it condenses back to liquid. Boiling is the pickup, not the disposal; the compressor raises the pressure but the heat still leaves at the condenser; and the metering device is not a place the heat goes.',
        learnMore: { href: '/education/refrigerant-cycle-basics.html#components', label: 'Refrigerant Cycle Basics — The four components' },
        tags: ['refrigeration', 'cycle']
    },
    {
        type: 'tf',
        id: 'condenser-high-side',
        prompt: 'The condenser sits on the high side: the refrigerant stays at the high (discharge) pressure all the way from the compressor outlet to the inlet of the metering device.',
        answer: true,
        explain: 'True. From the compressor discharge, through the condenser, down to the metering device inlet is all high side — one pressure zone at discharge pressure. The refrigerant changes state there (vapor → liquid as it sheds heat to outdoor air), but the pressure stays high until it reaches the metering device.',
        learnMore: { href: '/education/refrigerant-cycle-basics.html#high-low-side', label: 'Refrigerant Cycle Basics — High side vs. low side' },
        tags: ['refrigeration', 'cycle']
    },
    {
        type: 'mcq',
        id: 'metering-device-job',
        prompt: 'What does the metering device do to the refrigerant passing through it?',
        choices: [
            { id: 'a', text: 'Raises its pressure as it squeezes through, so the condenser can reject heat.' },
            { id: 'b', text: 'Drops its pressure sharply as it squeezes through a small restriction.', correct: true },
            { id: 'c', text: 'Boils all of the liquid into vapor before it reaches the evaporator.' },
            { id: 'd', text: 'Pumps the liquid around the loop, pushing it on into the evaporator.' }
        ],
        explain: 'The metering device is a deliberate restriction — a small orifice (TXV or EEV). High-pressure liquid squeezes through and drops to a cold, low-pressure mix of liquid and flash vapor heading into the evaporator. It\'s the second pressure boundary: the compressor jumps refrigerant low→high, the metering device drops it back high→low.',
        learnMore: { href: '/education/refrigerant-cycle-basics.html#components', label: 'Refrigerant Cycle Basics — The four components' },
        tags: ['refrigeration', 'cycle', 'metering']
    },
    {
        type: 'mcq',
        id: 'eev-versus-txv',
        prompt: 'A unit controller drives a unit\'s metering device with a stepper motor, commanding it more open or more closed. Which type of metering device is that, and what sets the opening of the other common type?',
        choices: [
            { id: 'a', text: 'A TXV; an EEV regulates itself mechanically, with a sensing bulb on the suction line.' },
            { id: 'b', text: 'An EEV; a TXV regulates itself mechanically, with a sensing bulb on the suction line.', correct: true },
            { id: 'c', text: 'A TXV; its sensing bulb feeds the unit controller, which then drives the stepper motor.' },
            { id: 'd', text: 'An EEV; a TXV is the same valve, but commanded by a BMS rather than a unit controller.' }
        ],
        explain: 'An EEV (electronic expansion valve) is stepper-driven and commanded by a unit controller or BMS. A TXV (thermostatic expansion valve) is mechanical and self-regulating: it sets its own opening with a sensing bulb on the suction line, not from a controller\'s command. So the stepper motor and the command belong to the EEV, and the sensing bulb belongs to the TXV. Both do the same job, and from the BMS side you mostly meet the EEV, while from a service-tech side you mostly meet the TXV.',
        learnMore: { href: '/education/refrigerant-cycle-basics.html#components', label: 'Refrigerant Cycle Basics — The four components' },
        tags: ['refrigeration', 'metering']
    },
    {
        type: 'mcq',
        id: 'high-side-span',
        prompt: 'The high side of the loop spans from which point to which point?',
        choices: [
            { id: 'a', text: 'From the metering device outlet, across the evaporator, to the compressor suction.' },
            { id: 'b', text: 'From the compressor discharge, through the condenser, to the metering device inlet.', correct: true },
            { id: 'c', text: 'Only the condenser itself — the coil where the high-pressure vapor gives up its heat.' },
            { id: 'd', text: 'From the evaporator outlet, through the compressor, to the condenser inlet.' }
        ],
        explain: 'The compressor and metering device split the loop into two pressure zones. The high side runs from the compressor discharge, around through the condenser, down to the metering device inlet — all at discharge pressure. The low side is the mirror: metering outlet, across the evaporator, back to the compressor suction, all at suction pressure.',
        learnMore: { href: '/education/refrigerant-cycle-basics.html#high-low-side', label: 'Refrigerant Cycle Basics — High side vs. low side' },
        tags: ['refrigeration', 'cycle']
    },

    // ── The pressure-temperature lock ──────────────────────
    {
        type: 'mcq',
        id: 'saturation-lock',
        prompt: 'When a refrigerant is at saturation — actively boiling or condensing — what is the relationship between its pressure and its temperature?',
        choices: [
            { id: 'a', text: 'They\'re independent; you have to measure the temperature directly as well as the pressure.' },
            { id: 'b', text: 'They\'re locked — given one, that refrigerant\'s P-T chart gives you the other.', correct: true },
            { id: 'c', text: 'They\'re linked loosely, with temperature leading pressure by a few seconds.' },
            { id: 'd', text: 'They\'re locked together by one P-T chart that\'s the same for every refrigerant.' }
        ],
        explain: 'At saturation, pressure and temperature are pinned to each other by that refrigerant\'s published P-T table. R-410A at 118.4 psig (816 kPag) is boiling at 40 °F (4.4 °C) — not "about 40," at 40. That\'s what makes a suction-pressure reading meaningful: it tells you the saturation temperature inside the evaporator without measuring temperature directly. The lock is per-refrigerant, though — each one has its own table.',
        learnMore: { href: '/education/refrigerant-cycle-basics.html#pt-lock', label: 'Refrigerant Cycle Basics — The pressure-temperature relationship' },
        tags: ['refrigeration', 'pt-relationship']
    },
    {
        type: 'gotcha',
        id: 'sat-temp-not-line-temp',
        prompt: 'A tech reads 118 psig (814 kPag) on the suction gauge of an R-410A unit, looks up the saturation temperature (40 °F / 4.4 °C), and concludes the suction LINE is at 40 °F. What\'s wrong with that?',
        snippet: '<pre class="quiz-snippet">refrigerant:  R-410A\nsuction P:    118 psig / 814 kPag  →  sat T = 40 °F / 4.4 °C\nconclusion:   "the suction line is at 40 °F"</pre>',
        choices: [
            { id: 'a', text: 'Nothing — the lock holds everywhere, so at 118 psig (814 kPag) the suction line is exactly 40 °F (4.4 °C).' },
            { id: 'b', text: 'The saturation lock only holds mid-phase-change; the suction line carries superheated vapor, warmer than 40 °F.', correct: true },
            { id: 'c', text: 'The gauge should read absolute pressure, so the temperature is really lower.' },
            { id: 'd', text: 'R-410A doesn\'t have a saturation temperature at that pressure, so the chart lookup is the mistake.' }
        ],
        explain: '40 °F (4.4 °C) is the saturation temperature — the temperature of refrigerant boiling inside the evaporator at 118 psig (814 kPag). But by the time the refrigerant reaches the suction line it\'s pure vapor, past saturation, and pressure and temperature have drifted apart. The gap between the measured line temperature and the 40 °F saturation value is exactly what the next page turns into superheat. Mixing up "saturation temperature" with "line temperature" is the classic beginner trap.',
        learnMore: { href: '/education/refrigerant-cycle-basics.html#pt-lock', label: 'Refrigerant Cycle Basics — The pressure-temperature relationship' },
        tags: ['refrigeration', 'pt-relationship', 'superheat']
    },
    {
        type: 'mcq',
        id: 'glide-blend',
        prompt: 'Which of these refrigerants has noticeable glide — a saturation temperature that\'s a range (bubble point to dew point) rather than a single value at a given pressure?',
        choices: [
            { id: 'a', text: 'R-410A (a near-azeotropic blend).' },
            { id: 'b', text: 'R-407C (a zeotropic blend).', correct: true },
            { id: 'c', text: 'Any pure refrigerant.' },
            { id: 'd', text: 'Glide is the same for all of them.' }
        ],
        explain: 'Zeotropic blends like R-407C have glide: at one pressure the saturation temperature isn\'t a single number but a small range between a bubble point (liquid side) and a dew point (vapor side). Pure refrigerants and near-azeotropic blends like R-410A or R-404A collapse that range to (effectively) one value. The P-T tool always shows both bubble and dew so the glide is visible whenever it matters.',
        learnMore: { href: '/education/refrigerant-cycle-basics.html#pt-lock', label: 'Refrigerant Cycle Basics — The pressure-temperature relationship' },
        tags: ['refrigeration', 'pt-relationship', 'glide']
    },

    // ── Two pressures, end to end ──────────────────────────
    {
        type: 'gotcha',
        id: 'pressures-move-together',
        prompt: 'A unit-controller trend after a change in the weather is below. The tech blames the suction pressure sensor. What\'s wrong with that call?',
        snippet: '<pre class="quiz-snippet">event:      outdoor temp up\ndischarge:  shifted\nsuction:    shifted too\ntech:       "suction sensor\n             is bad — outdoor\n             air only reaches\n             the high side"</pre>',
        choices: [
            { id: 'a', text: 'Nothing; suction sits on the cold half, so outdoor air should leave its reading alone.' },
            { id: 'b', text: 'The discharge sensor is the suspect, since only the high side ever meets outdoor air.' },
            { id: 'c', text: 'Both sensors are suspect, since a healthy loop holds its two pressures steady all year.' },
            { id: 'd', text: 'The halves are coupled; a weather change moves both pressures, so no fault is proven.', correct: true }
        ],
        explain: 'The two pressures are coupled: change one and the other reacts within seconds, and a change in outdoor temperature, indoor load or charge moves both of them together. Suction shifting after the weather changed is the loop behaving as one loop, so on its own it says nothing against either sensor. Blaming the discharge sensor instead, or both, makes the same mistake: it reads ordinary movement as a fault.',
        learnMore: { href: '/education/refrigerant-cycle-basics.html#cycle', label: 'Refrigerant Cycle Basics — The cycle, end to end' },
        tags: ['refrigeration', 'cycle', 'troubleshooting']
    },
    {
        type: 'numeric',
        id: 'compressor-lift',
        prompt: 'An R-410A unit reads 340 psig (2344 kPag) on the discharge gauge and 118 psig (814 kPag) on the suction gauge. The compressor has to lift the refrigerant across that pressure difference. How big is the difference, in psi?',
        answer: 222,
        tolerance: 1,
        unit: 'psi',
        explain: 'High side minus low side: 340 − 118 = 222 psi. That\'s the pressure rise the compressor produces — low side to high side — and it\'s the work the system spends to move heat from a cold indoor coil to a hot outdoor coil. Both pressures move together as outdoor temperature, indoor load, and charge change; the gap between them is the compressor\'s job.',
        learnMore: { href: '/education/refrigerant-cycle-basics.html#cycle', label: 'Refrigerant Cycle Basics — The cycle, end to end' },
        tags: ['refrigeration', 'cycle']
    },
    {
        type: 'numeric',
        id: 'saturation-temp-gap',
        prompt: 'On an R-410A unit, the suction pressure puts the refrigerant boiling in the evaporator at 40 °F (4.4 °C), and the discharge pressure puts the refrigerant condensing in the condenser at about 105 °F (40.6 °C). How many degrees hotter is the condensing refrigerant than the boiling refrigerant? Enter the answer in °F.',
        answer: 65,
        tolerance: 1,
        unit: '°F',
        explain: '105 − 40 = 65 °F (36.2 °C). Neither temperature was measured: each came off the R-410A P-T chart from a gauge pressure — 118 psig (814 kPag) suction, 340 psig (2344 kPag) discharge — because at saturation pressure and temperature are locked. That gap is how the system trades heat from one place to another: a low side cold enough to pull heat in from indoor air, a high side hot enough to push it out to outdoor air, and the compressor doing the work of moving refrigerant between the two.',
        learnMore: { href: '/education/refrigerant-cycle-basics.html#cycle', label: 'Refrigerant Cycle Basics — The cycle, end to end' },
        tags: ['refrigeration', 'cycle', 'pt-relationship']
    },
    {
        type: 'tf',
        id: 'two-pressures',
        prompt: 'A unit controller reads two refrigerant pressures — suction (low side) and discharge (high side) — because each one reports on a different half of the system.',
        answer: true,
        explain: 'True. Suction pressure tells you what\'s happening on the cold half; discharge pressure tells you what\'s happening on the hot half. The two are coupled — change one and the other reacts within seconds — but they\'re separately measurable and separately informative. High suction with a normal discharge means something very different from high discharge with a normal suction.',
        learnMore: { href: '/education/refrigerant-cycle-basics.html#high-low-side', label: 'Refrigerant Cycle Basics — High side vs. low side' },
        tags: ['refrigeration', 'cycle']
    },

    // ── What this sets up ──────────────────────────────────
    {
        type: 'tf',
        id: 'running-not-running-right',
        prompt: 'A compressor\'s status point reads ON and its current draw is present. Those two readings alone prove the refrigerant cycle is running right.',
        answer: false,
        explain: 'False. They show the compressor is commanded on and drawing current (at most, that it is running), and running is not the same as running right. From the controls side, the readings that tell you whether a compressor\'s work is normal are current draw, suction pressure and discharge pressure together, and status plus current covers only part of that. Proving the cycle itself is right takes superheat and subcooling, the two field measurements the Superheat & Subcooling lesson builds.',
        learnMore: { href: '/education/refrigerant-cycle-basics.html#what-next', label: 'Refrigerant Cycle Basics — What this sets up' },
        tags: ['refrigeration', 'cycle', 'superheat']
    }
];
