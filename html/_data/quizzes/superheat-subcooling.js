// Question bank for the Superheat & Subcooling quiz, exposed to
// Nunjucks as `quizzes['superheat-subcooling']`. Lives in _data/ so two
// consumers read one source: the page's inline JS (mounts the engine in
// the browser) and the FAQPage JSON-LD emitter in head.njk (indexable
// Q&A for search).
//
// Schema lives in html/scripts/quiz-engine.js's header. `id`s are
// kebab-case and stable across edits — they namespace the
// cf_quiz_superheat-subcooling_* localStorage keys. Pairs with the
// Superheat & Subcooling lesson; learnMore hrefs deep-link its <h2>
// anchors.
//
// The bank is deliberately larger than the page's defaultCount (10):
// the engine samples an overflowing bank, so each run draws a
// different subset (buildQueue() in quiz-engine.js). Coverage tracks
// the lesson's sections — what each number measures and the four
// readings a controller computes them from, where they sit on the
// saturation curve (a separate reference at each pressure, dew versus
// bubble on a zeotropic blend), what abnormal readings point toward,
// and the worked example (the subcooling arithmetic, and why its
// matched pair is not a universal target).

module.exports = [
    // ── What each measures ─────────────────────────────────
    {
        type: 'mcq',
        id: 'superheat-where',
        prompt: 'Superheat is measured on which line of the system?',
        choices: [
            { id: 'a', text: 'The liquid line, leaving the condenser.' },
            { id: 'b', text: 'The suction line, leaving the evaporator.', correct: true },
            { id: 'c', text: 'The discharge line, leaving the compressor.' },
            { id: 'd', text: 'It doesn\'t matter which line.' }
        ],
        explain: 'Superheat is a vapor-side number — how many degrees warmer the refrigerant vapor is than its saturation temperature. You read it on the suction line, the cool vapor leaving the evaporator on its way back to the compressor. Subcooling is the mirror, read on the liquid line.',
        learnMore: { href: '/education/superheat-subcooling.html#definitions', label: 'Superheat & Subcooling — Two measurements' },
        tags: ['refrigeration', 'superheat']
    },
    {
        type: 'mcq',
        id: 'superheat-formula',
        prompt: 'How do you compute superheat from field readings?',
        choices: [
            { id: 'a', text: 'Suction-line temperature minus the saturation (dew) temperature at the suction pressure.', correct: true },
            { id: 'b', text: 'Saturation (dew) temperature at the suction pressure minus the suction-line temperature.' },
            { id: 'c', text: 'Suction pressure minus discharge pressure.' },
            { id: 'd', text: 'Liquid-line temperature minus suction-line temperature.' }
        ],
        explain: 'superheat = line T − dew T. Take the suction-line pressure, look up its saturation temperature (the dew column, because it\'s vapor), and subtract that from the measured suction-line temperature. A healthy system reads a positive number — the vapor is warmer than saturation.',
        learnMore: { href: '/education/superheat-subcooling.html#definitions', label: 'Superheat & Subcooling — Two measurements' },
        tags: ['refrigeration', 'superheat']
    },
    {
        type: 'numeric',
        id: 'superheat-calc',
        prompt: 'A suction-line thermometer reads 48 °F (8.9 °C). The refrigerant\'s P-T table gives a dew temperature of 40 °F (4.4 °C) at the measured suction pressure. What\'s the superheat? Enter the answer in °F.',
        answer: 8,
        tolerance: 0.5,
        unit: '°F',
        explain: 'superheat = line T − dew T = 48 − 40 = 8 °F (in SI: 8.9 − 4.4 = 4.5 °C). The suction-line vapor is 8 degrees warmer than the saturation temperature — a healthy, modest superheat for a typical system. Both the gauge and the thermometer have to agree on units (°F here) for the subtraction to mean anything.',
        learnMore: { href: '/education/superheat-subcooling.html#definitions', label: 'Superheat & Subcooling — Two measurements' },
        tags: ['refrigeration', 'superheat']
    },
    {
        type: 'mcq',
        id: 'subcooling-formula',
        prompt: 'Subcooling measures how many degrees the refrigerant is below saturation. On which line, and which way does the subtraction go?',
        choices: [
            { id: 'a', text: 'On the suction line: dew (saturation) T minus the measured line T.' },
            { id: 'b', text: 'On the liquid line: bubble (saturation) T minus the measured line T.', correct: true },
            { id: 'c', text: 'On the discharge line: the measured line T minus bubble (saturation) T.' },
            { id: 'd', text: 'On the liquid line: the measured line T minus bubble (saturation) T.' }
        ],
        explain: 'subcooling = bubble T − line T, on the liquid line leaving the condenser. It\'s how many degrees cooler the liquid is than its saturation temperature (the bubble column, because it\'s liquid). Healthy systems read positive on both: vapor warmer than saturation (superheat), liquid cooler than saturation (subcooling).',
        learnMore: { href: '/education/superheat-subcooling.html#definitions', label: 'Superheat & Subcooling — Two measurements' },
        tags: ['refrigeration', 'subcooling']
    },
    {
        type: 'tf',
        id: 'both-positive',
        prompt: 'On a healthy running system, both superheat and subcooling are positive numbers.',
        answer: true,
        explain: 'True. Superheat positive means the suction vapor is warmer than saturation (no liquid sneaking back to the compressor). Subcooling positive means the liquid leaving the condenser is cooler than saturation (a solid liquid seal, no flash gas in the liquid line). Either one going to zero or negative is a fault direction.',
        learnMore: { href: '/education/superheat-subcooling.html#definitions', label: 'Superheat & Subcooling — Two measurements' },
        tags: ['refrigeration', 'superheat', 'subcooling']
    },
    {
        type: 'mcq',
        id: 'four-readings',
        prompt: 'A packaged unit\'s controller typically shows superheat and subcooling on its graphic, worked out from four field readings. Which four?',
        choices: [
            { id: 'a', text: 'Suction and discharge pressures, plus the supply-air and return-air duct temperatures.' },
            { id: 'b', text: 'Suction-line and liquid-line temperatures, plus the outdoor and indoor air temperatures.' },
            { id: 'c', text: 'Suction-line pressure and temperature, plus liquid-line pressure and temperature.', correct: true },
            { id: 'd', text: 'Suction pressure and temperature, plus the coil\'s entering and leaving air temperatures.' }
        ],
        explain: 'Each number is a line temperature compared with the saturation temperature at that same line\'s pressure, so each needs a pressure and a temperature off one line: suction-line pressure and temperature for superheat, liquid-line pressure and temperature for subcooling. The pressures come off transducers tapped into the lines, the temperatures off clamp-on thermistors or RTDs on the copper, and the controller does the table lookup and the subtraction. Air temperatures, however many, describe what the coil does to the air, not where the refrigerant sits against saturation; pressures with no line temperatures, or line temperatures with no pressures, leave the controller nothing to compare.',
        learnMore: { href: '/education/superheat-subcooling.html#definitions', label: 'Superheat & Subcooling — Two measurements' },
        tags: ['refrigeration', 'superheat', 'subcooling']
    },

    // ── On the saturation curve ────────────────────────────
    {
        type: 'tf',
        id: 'one-lookup-per-pressure',
        prompt: 'A tech who has looked up the saturation temperature at the suction pressure can reuse that same figure as the reference when working out the liquid-line subcooling.',
        answer: false,
        explain: 'False. The suction line lives on the low side and the liquid line on the high side, so the two readings sit at different pressures, and every point on the saturation curve has its own temperature. In the lesson\'s R-410A example the suction side\'s dew temperature is about 40 °F (4.4 °C) at 118 psig (814 kPag), while the liquid side\'s bubble temperature is about 105 °F (40.6 °C) at 340 psig (2344 kPag). Subcooling needs its own lookup at the liquid-line pressure, which is why the lesson\'s diagram draws its two examples at different heights on the curve.',
        learnMore: { href: '/education/superheat-subcooling.html#curve', label: 'Superheat & Subcooling — Where they sit on the curve' },
        tags: ['refrigeration', 'superheat', 'subcooling']
    },
    {
        type: 'tf',
        id: 'zeotropic-dew-column',
        prompt: 'On an R-454B system, a superheat worked out from the <em>bubble</em> column instead of the <em>dew</em> column is off by the blend\'s glide, while the same mix-up on R-410A would barely change the answer.',
        answer: true,
        explain: 'True. R-454B is a zeotropic blend, so its saturation "curve" is really two curves close together, bubble on the liquid side and dew on the vapor side, separated by the glide. Superheat is a vapor number and references the dew curve, so taking it from the bubble column shifts the answer by that gap. R-410A is a near-azeotropic blend whose two curves collapse onto each other, which is why the column you pick stops mattering there.',
        learnMore: { href: '/education/superheat-subcooling.html#curve', label: 'Superheat & Subcooling — Where they sit on the curve' },
        tags: ['refrigeration', 'superheat']
    },

    // ── Abnormal readings ──────────────────────────────────
    {
        type: 'gotcha',
        id: 'high-superheat-starved',
        prompt: 'A running unit shows a superheat of 50 °F (27.8 °C) — far above any normal target. The subcooling is also low. Which direction does this point?',
        snippet: '<pre class="quiz-snippet">superheat:   50 °F / 27.8 °C   (design target ~ 10 °F / 5.6 °C)\nsubcooling:  low\nsymptom:     unit underperforming</pre>',
        choices: [
            { id: 'a', text: 'Overcharge — the condenser holding more liquid than it should be.' },
            { id: 'b', text: 'A starved evaporator — not enough refrigerant reaching the coil.', correct: true },
            { id: 'c', text: 'Floodback — liquid refrigerant making it past the evaporator.' },
            { id: 'd', text: 'Nothing — 50 °F (27.8 °C) superheat is normal at light load.' }
        ],
        explain: 'High superheat means the coil is starved: too little refrigerant boiling in the evaporator, so most of the coil carries superheated vapor instead of boiling liquid. Causes are undercharge, a restricted liquid line (clogged filter-drier), or a metering device underfeeding. Low subcooling alongside it tilts the read toward undercharge — you\'d confirm with discharge pressure before adding refrigerant. Overcharge would push subcooling the other way, up.',
        learnMore: { href: '/education/superheat-subcooling.html#abnormal', label: 'Superheat & Subcooling — What abnormal readings tell you' },
        tags: ['refrigeration', 'superheat', 'troubleshooting']
    },
    {
        type: 'mcq',
        id: 'negative-superheat-floodback',
        prompt: 'Why is a low or negative superheat reading on a running system treated as an emergency direction?',
        choices: [
            { id: 'a', text: 'It means the condenser is overheating and not rejecting enough heat.' },
            { id: 'b', text: 'It means liquid may be reaching the compressor (floodback).', correct: true },
            { id: 'c', text: 'It means the system is overcharged but otherwise fine.' },
            { id: 'd', text: 'It means the metering device is feeding too little refrigerant to the coil.' }
        ],
        explain: 'Negative superheat means liquid is surviving past the evaporator into the suction line. Liquid reaching the compressor — floodback — damages it, because a compressor is a vapor pump and liquid doesn\'t compress. The usual cause is a metering device feeding too much, or the evaporator load dropping faster than the valve can throttle back. Even a chronically low reading (under ~5 °F on most equipment) is asking for trouble.',
        learnMore: { href: '/education/superheat-subcooling.html#abnormal', label: 'Superheat & Subcooling — What abnormal readings tell you' },
        tags: ['refrigeration', 'superheat', 'troubleshooting']
    },
    {
        type: 'mcq',
        id: 'low-subcooling-undercharge',
        prompt: 'A system that otherwise looks healthy reads a consistently low subcooling. What does that most commonly mean?',
        choices: [
            { id: 'a', text: 'It\'s probably overcharged and needs refrigerant taken out.' },
            { id: 'b', text: 'It\'s probably undercharged and needs more refrigerant.', correct: true },
            { id: 'c', text: 'The compressor is failing.' },
            { id: 'd', text: 'The suction line leaving the evaporator is restricted.' }
        ],
        explain: 'Low subcooling means too little liquid cooling below saturation — there isn\'t a solid column of subcooled liquid leaving the condenser. On an otherwise healthy system that usually means undercharge. The other cause is a condenser not rejecting enough heat (dirty coil, weak fan, bypass air, high outdoor temperature). Negative subcooling is worse: flash gas in the liquid line, which the metering device can\'t handle correctly.',
        learnMore: { href: '/education/superheat-subcooling.html#abnormal', label: 'Superheat & Subcooling — What abnormal readings tell you' },
        tags: ['refrigeration', 'subcooling', 'troubleshooting']
    },
    {
        type: 'gotcha',
        id: 'restricted-liquid-line',
        prompt: 'A unit shows HIGH subcooling together with HIGH discharge (head) pressure. What\'s the classic signature here?',
        snippet: '<pre class="quiz-snippet">subcooling:        high\ndischarge press:   high\nsuperheat:         high (starved coil)</pre>',
        choices: [
            { id: 'a', text: 'Undercharge — too little refrigerant, starving the coil.' },
            { id: 'b', text: 'A restricted liquid line downstream of the condenser.', correct: true },
            { id: 'c', text: 'A loose TXV sensing bulb.' },
            { id: 'd', text: 'Normal operation on a cold day.' }
        ],
        explain: 'High discharge pressure alongside high subcooling is the restricted-liquid-line signature. A restriction downstream of the condenser (a plugged filter-drier is classic) backs liquid up into the condenser, which raises subcooling and head pressure — while the coil downstream goes hungry, driving superheat up too. Overcharge also raises subcooling, but it doesn\'t starve the evaporator the same way; the high head + high subcooling + high superheat combination points at the restriction. Undercharge starves the coil too, but it pulls subcooling down, not up.',
        learnMore: { href: '/education/superheat-subcooling.html#abnormal', label: 'Superheat & Subcooling — What abnormal readings tell you' },
        tags: ['refrigeration', 'subcooling', 'troubleshooting']
    },

    // ── How the cycle holds it ─────────────────────────────
    {
        type: 'mcq',
        id: 'metering-holds-superheat',
        prompt: 'A TXV or EEV reacts to a high superheat differently than a fixed orifice or capillary tube does. How?',
        choices: [
            { id: 'a', text: 'A TXV/EEV modulates to hold a target superheat; a fixed orifice has no feedback.', correct: true },
            { id: 'b', text: 'A fixed orifice holds its target superheat tighter than a TXV or EEV does.' },
            { id: 'c', text: 'They behave identically — both are just restrictions feeding the evaporator.' },
            { id: 'd', text: 'A TXV/EEV modulates to hold a target subcooling, not a superheat.' }
        ],
        explain: 'A TXV and an EEV are feedback elements — they modulate their opening to keep evaporator-outlet superheat at a target as the cycle moves. So a chronically high superheat on a TXV system usually means the valve isn\'t getting what it needs (loose or lost-charge bulb) or can\'t keep up. A fixed orifice or cap tube has no such feedback; its superheat just floats with outdoor temperature, indoor load, and design assumptions. The TXVs vs. EEVs lesson opens up that mechanism.',
        learnMore: { href: '/education/superheat-subcooling.html#abnormal', label: 'Superheat & Subcooling — What abnormal readings tell you' },
        tags: ['refrigeration', 'superheat', 'metering']
    },

    // ── A worked example ───────────────────────────────────
    {
        type: 'numeric',
        id: 'subcooling-calc',
        prompt: 'An R-410A unit\'s liquid-side gauge reads 340 psig (2344 kPag) and the clamp-on liquid-line thermometer reads 95 °F (35.0 °C). The P-T table gives a bubble temperature of about 105 °F (40.6 °C) at that pressure. What\'s the subcooling? Enter the answer in °F.',
        answer: 10,
        tolerance: 0.5,
        unit: '°F',
        explain: 'subcooling = bubble T − line T = 105 − 95 = 10 °F (in SI: 40.6 − 35.0 = 5.6 °C). The liquid leaving the condenser is 10 degrees cooler than its saturation temperature at that pressure: positive, the way a healthy system reads. Subtract the other way round and you get −10, the reading that would mean flash gas in the liquid line; on the liquid side the saturation temperature comes first.',
        learnMore: { href: '/education/superheat-subcooling.html#worked-example', label: 'Superheat & Subcooling — A worked example' },
        tags: ['refrigeration', 'subcooling']
    },
    {
        type: 'gotcha',
        id: 'no-universal-target',
        prompt: 'On a hot afternoon a fixed-orifice split system reads a superheat well off the 10 °F (5.6 °C) the tech remembers as normal. The tech plans to adjust the charge until it reads that figure. What\'s wrong with the plan?',
        snippet: '<pre class="quiz-snippet">metering:   fixed orifice\nconditions: hot afternoon\nsuperheat:  well off "normal"\nplan:       charge to match</pre>',
        choices: [
            { id: 'a', text: 'Nothing: 10 °F (5.6 °C) is the superheat every split system is charged to.' },
            { id: 'b', text: 'A superheat that drifts means the orifice has failed; replace it before charging.' },
            { id: 'c', text: 'Wait for a cooler day, when every unit settles back to 10 °F (5.6 °C).' },
            { id: 'd', text: 'This system has its own design target; the charging chart or data plate wins.', correct: true }
        ],
        explain: 'Every system has its own design superheat and subcooling, on the charging chart, the data plate or the install manual, and the manufacturer\'s number always wins over a rule of thumb. A fixed orifice has no feedback: it runs whatever superheat the conditions force on it, and its target moves with outdoor temperature, indoor load and the design assumptions, so on a hot afternoon it can sit well off a textbook figure and still be right. That lack of feedback is normal for an orifice, not a fault, and no cooler day pulls every unit back to one shared number.',
        learnMore: { href: '/education/superheat-subcooling.html#worked-example', label: 'Superheat & Subcooling — A worked example' },
        tags: ['refrigeration', 'superheat', 'metering']
    }
];
