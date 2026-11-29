// Question bank for the Temperature Sensors quiz, exposed to Nunjucks
// as `quizzes['temperature-sensors']`. See the sibling
// modbus-decoding.js header for the data-vs-template rationale.
//
// Paired 1:1 with education/temperature-sensors.html: curve families
// and the wrong-pick symptom, RTDs vs thermistors and lead resistance,
// and the meter-and-table verification workflow. Overlap discipline
// against the field-wiring-sensors drill (which owns the defining-point
// lookup, generic non-linearity, the direct 3-wire purpose, and the
// open-vs-short display signature): every question here takes a
// different angle — R→T instead of T→R, consequence instead of purpose,
// localization instead of signature. Zero clones by design.
//
// The bank is deliberately larger than the page's defaultCount (10):
// the engine samples an overflowing bank, so each run draws a
// different subset (buildQueue() in quiz-engine.js), and 'sequential'
// keeps bank order inside the draw. Coverage tracks the lesson's
// sections — why the software has to be told the curve at all, the
// RTD's standardized defining point and the Balco cousin that shares a
// Pt1000's neighborhood, and on the meter side the verdict when the
// sensor proves honest plus the one thing the check cannot see,
// placement. The Pt100 estimate is T→R, but for the RTD's 32 °F
// defining point and straight-line slope — not a clone of the drill's
// 10K defining-point lookup.
//
// Placement follows the giveaways, not the lesson's order:
// input-cannot-pick-curve opens the bank because wrong-curve-config's
// explain ("the wire can't do it for you") answers it;
// meter-clears-the-sensor sits after wrong-curve-config because its
// explain would spoil that question's offset trap; and the two RTD
// identification questions close the bank, after ntc-rtd-direction,
// whose answer both of their explanations state — the Pt100 estimate
// first, since the Balco explain states the Pt1000's defining point.
//
// Curve numbers verified against /scripts/thermistor-data.js (10K
// Type II β=3900, Type III β=3600, JCI 10K + 8.7 kΩ shunt, Pt100 per
// IEC 60751): Type II reads 20.0 kΩ at 50 °F; a Type III part on a
// Type II config reads ≈35.2 °F at a true 32 °F; Pt100 moves
// ≈0.22 Ω/°F; 18 AWG ≈ 6.4 Ω per 1000 ft of conductor. Pt100 at 42 °F
// interpolates to ≈102.1 Ω, against the straight-line 102.2; at 70 °F
// a Type II reads 11.9 kΩ, a Pt1000 ≈1,082 Ω and a 1K Balco 1,000 Ω.

module.exports = [
    // ── Curves: why the software has to be told ───────────
    {
        type: 'tf',
        id: 'input-cannot-pick-curve',
        prompt: 'A universal input in resistance mode can work out on its own whether a 10K Type II or a 10K Type III is landed on it, because the two curves read different resistances at every temperature except 77 °F (25.0 °C).',
        answer: false,
        explain: 'False — the premise is true and the conclusion is not. The input measures one number, ohms, and has no second source for the true temperature, so any reading off 10 kΩ fits both curves, each at its own temperature. That is why the controller asks you to pick: the label on the box is a name, the curve selected in the software is a decision, and nothing in the wiring forces the two to agree. A tech with a reference thermometer beside the sensor has the second witness the input lacks.',
        learnMore: { href: '/education/temperature-sensors.html#curve-families', label: 'Temperature Sensors — One Name, Several Curves' },
        tags: ['temperature-sensors', 'curves', 'configuration']
    },


    // ── Curves: the wrong-pick symptom ────────────────────
    {
        type: 'mcq',
        id: 'curve-mismatch-symptom',
        prompt: 'A 10K space sensor is wired perfectly, but the software point has <strong>10K Type II</strong> selected and the sensor is actually a <strong>Type III</strong> part. What does the point look like on the graphic?',
        choices: [
            { id: 'a', text: 'It rails to full-scale cold — the input can\'t read a sensor on the wrong curve.' },
            { id: 'b', text: 'It reads a live, plausible temperature that\'s a few degrees off — worst far from 77 °F (25.0 °C), exactly right at it — and it never alarms.', correct: true },
            { id: 'c', text: 'It reads exactly double the true temperature.' },
            { id: 'd', text: 'It jumps erratically between the hot and cold rails.' }
        ],
        explain: 'Both curves pass through <code>10 kΩ</code> at 77 °F (25.0 °C) — that shared point is what the "10K" name promises — and they diverge everywhere else. A Type III part on a Type II config reads about 3 °F (1.7 °C) high when the truth is near 40 °F (4.4 °C), less near the crossover, more further from it. Nothing rails, nothing alarms, the trend looks alive — which is why this failure survives for years. Contrast the loud faults: an open pins the cold rail, a short pins hot, and anyone can see those. Nobody hunts a 3° lie.',
        learnMore: { href: '/education/temperature-sensors.html#curve-families', label: 'Temperature Sensors — One Name, Several Curves' },
        tags: ['temperature-sensors', 'curves']
    },

    // ── Curves: ohms → temperature lookup ─────────────────
    {
        type: 'numeric',
        id: 'ohms-to-temperature-lookup',
        prompt: 'You disconnect a 10K Type II duct sensor and your meter reads <strong>20.0 kΩ</strong>. Per the Type II curve table, about what temperature is that sensor sitting at? Enter the answer in °F.',
        answer: 50,
        tolerance: 3,
        unit: '°F',
        explain: 'An NTC\'s resistance rises as it cools, so 20 kΩ — double the 10 kΩ defining point at 77 °F (25.0 °C) — means well below 77. On the Type II curve it lands at <strong>50 °F (10.0 °C)</strong>. The direction check is worth automating in your head: above 10 kΩ always means below 77 °F on a 10K sensor, and vice versa. The thermistor-calculator\'s R/T table is this exact lookup, both directions, for every common curve.',
        learnMore: { href: '/tools/thermistor-calculator.html', label: 'Thermistor / RTD Calculator' },
        tags: ['temperature-sensors', 'curves', 'lookup']
    },

    // ── RTDs: which family for the job ────────────────────
    {
        type: 'mcq',
        id: 'rtd-or-thermistor-pick',
        prompt: 'A chilled-water plant needs supply and return pipe sensors for an energy (BTU) measurement, where the answer rides on a small ΔT — maybe 10 °F (5.6 °C) — between the two. Which sensor choice fits best?',
        choices: [
            { id: 'a', text: 'Two 10K Type II thermistors — the huge signal makes the small ΔT easier to read.' },
            { id: 'b', text: 'A matched pair of platinum RTDs — pair-matching and long-term stability keep a small ΔT honest for years.', correct: true },
            { id: 'c', text: 'One thermistor and one RTD, so their error curves average out.' },
            { id: 'd', text: 'Any two sensors on the same curve — curve agreement is all that matters.' }
        ],
        explain: 'Energy is flow × ΔT, so a single degree of disagreement between the pair is a 10% error on a 10 °F (5.6 °C) ΔT — forever, on a number that may feed a bill. That\'s the RTD\'s home turf: matched platinum pairs hold their <em>difference</em> accurately, and platinum drifts far less over years than a thermistor. Thermistors own space and duct sensing, where their big signal and low cost win and a degree of absolute error is invisible. Same-curve agreement doesn\'t help — two sensors can share a curve and still each drift.',
        learnMore: { href: '/education/temperature-sensors.html#rtds-vs-thermistors', label: 'Temperature Sensors — RTDs, the Other Family' },
        tags: ['temperature-sensors', 'rtd', 'selection']
    },

    // ── RTDs: what fails without the third wire ───────────
    {
        type: 'mcq',
        id: 'rtd-two-wire-consequence',
        prompt: 'A Pt100 was designed as a 3-wire landing on a 150 ft (46 m) run, but the third conductor got damaged and the input is temporarily reconfigured as 2-wire. Nothing else changed. What happens to the reading?',
        choices: [
            { id: 'a', text: 'Nothing — the third wire only matters if one of the other leads breaks.' },
            { id: 'b', text: 'It reads several degrees high, steadily: with the compensation gone, the copper leads\' resistance counts as element resistance, and on a Pt100 every 0.22 Ω reads as another 1 °F.', correct: true },
            { id: 'c', text: 'It reads several degrees low — the lost wire drops part of the signal.' },
            { id: 'd', text: 'It gets noisy but still averages to the correct temperature.' }
        ],
        explain: 'The third wire exists so the input can measure a lead-only loop and subtract it. Take it away and the subtraction stops: 150 ft of 18 AWG pair is about 1.9 Ω of copper in series, which a 2-wire Pt100 input reads as roughly <strong>9 °F (5 °C) of extra temperature</strong> — constant, plausible, and wrong. Resistance in series always <em>adds</em>, so the error is always high, never low or noisy. This is also why the fault is invisible on a thermistor: the same 1.9 Ω against a 10K element\'s ≈240 Ω/°F (≈440 Ω/°C) is thousandths of a degree.',
        learnMore: { href: '/education/temperature-sensors.html#rtds-vs-thermistors', label: 'Temperature Sensors — the 3-wire landing' },
        tags: ['temperature-sensors', 'rtd', 'lead-resistance']
    },

    // ── RTDs: lead resistance in degrees ──────────────────
    {
        type: 'numeric',
        id: 'pt100-lead-error-degrees',
        prompt: 'A 2-wire Pt100 run adds <strong>1.3 Ω</strong> of total lead resistance (both conductors). A Pt100 moves about 0.22 Ω per °F. About how many °F high does the point read? Enter the answer in °F.',
        answer: 6,
        tolerance: 1,
        unit: '°F',
        explain: 'The input can\'t tell lead ohms from element ohms, so the whole 1.3 Ω reads as temperature: <code>1.3 / 0.22 ≈ 6 °F</code> high (in SI: 1.3 Ω ÷ 0.39 Ω/°C ≈ 3.3 °C). That\'s the entire lead-resistance problem in one division — small ohms over a small ohms-per-degree is a big error. The fixes, in order of bluntness: a 3-wire landing that cancels the leads, a 4-wire landing that removes them from the measurement entirely, or a Pt1000, whose tenfold base resistance shrinks the same 1.3 Ω to about 0.6 °F (0.3 °C).',
        learnMore: { href: '/education/temperature-sensors.html#rtds-vs-thermistors', label: 'Temperature Sensors — RTDs and lead resistance' },
        tags: ['temperature-sensors', 'rtd', 'lead-resistance']
    },

    // ── Verification: the workflow order ──────────────────
    {
        type: 'mcq',
        id: 'verification-workflow-order',
        prompt: 'A zone sensor reads 80 °F (26.7 °C) but the room feels cold, and you want a verdict before anyone swaps parts. Which sequence is the verification workflow?',
        choices: [
            { id: 'a', text: 'Disconnect the sensor at the input → meter the ohms → convert ohms to temperature with the R/T table for the sensor\'s type → compare against a reference thermometer at the sensor.', correct: true },
            { id: 'b', text: 'Compare the graphic to a reference thermometer → replace the sensor if they disagree → re-check the graphic.' },
            { id: 'c', text: 'Meter the ohms with the sensor still landed on the input, so you don\'t disturb the wiring, then look the value up.' },
            { id: 'd', text: 'Enter a calibration offset that makes the graphic match the reference thermometer, and close the call.' }
        ],
        explain: 'Order matters. Disconnect <em>first</em>: landed, the meter reads the sensor in parallel with the input\'s own circuit, and the number lies. The ohms are the sensor\'s honest testimony; the table (the thermistor-calculator carries it for every common curve) turns them into a temperature; the reference thermometer closes the loop. Swapping first can replace a good sensor to fix a config problem, and an offset that papers over a curve mismatch fixes one temperature while the error keeps moving everywhere else.',
        learnMore: { href: '/education/temperature-sensors.html#verification', label: 'Temperature Sensors — Prove It With a Meter' },
        tags: ['temperature-sensors', 'verification', 'workflow']
    },

    // ── Verification: localizing an open ──────────────────
    {
        type: 'mcq',
        id: 'open-reading-localize',
        prompt: 'An OAT point reads −38 °F (−38.9 °C) on a mild fall morning — the classic open-circuit signature. At the controller you disconnect the pair and the meter reads OL (open). What\'s the fastest way to split "bad sensor" from "bad run"?',
        choices: [
            { id: 'a', text: 'Replace the sensor — an open circuit is always the element itself.' },
            { id: 'b', text: 'Meter again across the sensor at the sensor head: plausible ohms there means the run or a termination is broken; OL at the head convicts the sensor.', correct: true },
            { id: 'c', text: 'Change the configured curve type and watch whether the reading recovers.' },
            { id: 'd', text: 'Switch the input between resistance and voltage modes to reset it.' }
        ],
        explain: 'The display signature told you <em>what</em> (open circuit → cold rail); metering at both ends tells you <em>where</em>. The circuit is sensor + run + terminations in series, so one measurement at each end splits it: healthy ohms at the head with OL back at the panel means the break is between them — and loose terminations and damaged splices fail far more often than elements do. A curve change can\'t fix an open — no curve maps infinite ohms to a mild morning.',
        learnMore: { href: '/education/temperature-sensors.html#verification', label: 'Temperature Sensors — reading the verdict' },
        tags: ['temperature-sensors', 'verification', 'failure-modes']
    },

    // ── Gotcha: the curve-mismatch config ─────────────────
    {
        type: 'gotcha',
        id: 'wrong-curve-config',
        prompt: 'An outdoor-air sensor was replaced a while back. Since then the OAT point tracks the weather smoothly — but it runs a few degrees high in cold weather and dead-on in mild weather. Here\'s the point config next to the new part\'s label. What\'s wrong?',
        snippet: '<pre class="quiz-snippet">point:         OA-T   (universal input, resistance mode)\nsensor label:  10K NTC thermistor — curve: Type III\npoint config:  sensor type = 10K Type II\nobserved:      35.2 °F on a morning the airport reports 32 °F;\n               read dead-on through the mild weeks after the swap</pre>',
        choices: [
            { id: 'a', text: 'The replacement sensor is defective — return it for another of the same part.' },
            { id: 'b', text: 'The configured curve doesn\'t match the part: Type II is selected for a Type III sensor. Both read 10 kΩ at 77 °F, so mild weather looked perfect — but near freezing the mismatch reads ≈3 °F high. Select the matching curve.', correct: true },
            { id: 'c', text: 'Lead resistance on the long outdoor run is adding 3 °F — re-land it as a 3-wire input.' },
            { id: 'd', text: 'It\'s within normal sensor tolerance — enter a −3 °F calibration offset and move on.' }
        ],
        explain: 'The mild-weather clue is the tell: near the 77 °F (25.0 °C) crossover the two curves agree, so the mismatch hid until the weather left the crossover — the signature of a curve problem, not a hardware one. The offset is the tempting wrong fix: the error <em>varies</em> with temperature (zero at 77 °F, ≈3 °F near freezing, ≈5 °F at 0 °F / −17.8 °C), so a constant offset just relocates the lie. And lead resistance is the RTD failure mode — a 10K thermistor shrugs off a couple of ohms of leads. Match the config to the label; the wire can\'t do it for you.',
        learnMore: { href: '/education/temperature-sensors.html#curve-families', label: 'Temperature Sensors — the quiet failure' },
        tags: ['temperature-sensors', 'curves', 'configuration']
    },

    // ── Gotcha: the meter clears the sensor ───────────────
    {
        type: 'gotcha',
        id: 'meter-clears-the-sensor',
        prompt: 'A zone graphic and a reference thermometer disagree, and the tech on site wants to swap the sensor. You run the meter check first. Here is what it found. What does the evidence say?',
        snippet: '<pre class="quiz-snippet">label:     10K NTC, Type II\ngraphic:   80 °F (26.7 °C)\nmeter:     11.9 kΩ\n           (disconnected)\nR/T table: Type II, 11.9 kΩ\n           = 70 °F (21.1 °C)\nreference: 70.0 °F (21.1 °C)\n           (at the sensor)</pre>',
        choices: [
            { id: 'a', text: 'The sensor has failed — the graphic and the reference disagree, and the sensor is the part that reports temperature.' },
            { id: 'b', text: 'The sensor has drifted high — trim the point with a calibration offset until the graphic matches the thermometer.' },
            { id: 'c', text: 'The sensor is honest. The fault is inside — the input or the configuration, starting with the curve selection.', correct: true },
            { id: 'd', text: 'The reference thermometer is the suspect — the graphic has trended steadily for weeks without a single alarm.' }
        ],
        explain: 'Steps three and four of the workflow decide it: 11.9 kΩ through the Type II table is 70 °F (21.1 °C), the same as the thermometer at the sensor — two independent witnesses agree, and the graphic is the odd one out. So the suspicion moves inside, to the input or, more often, the configuration, starting with which curve the point has selected, because checking that is free. A failed or drifted sensor would show up at the meter, and this one meters true: a swap fits an identical good part and fixes nothing, and an offset hides the inside fault instead of finding it. A steady, alarm-free trend vouches for nothing — a wrong configuration trends just as smoothly.',
        learnMore: { href: '/education/temperature-sensors.html#verification', label: 'Temperature Sensors — reading the verdict' },
        tags: ['temperature-sensors', 'verification', 'configuration']
    },

    // ── Verification: what the meter cannot prove ─────────
    {
        type: 'mcq',
        id: 'meter-cannot-see-placement',
        prompt: 'A 10K discharge-air sensor on a big air handler passes the whole meter check: disconnected, its ohms through the right R/T table match a reference thermometer held at its probe, and once it is re-landed the graphic agrees with that thermometer too. The unit still steers as if it were misinformed. What has the check left completely untested?',
        choices: [
            { id: 'a', text: 'Whether the element has drifted off its curve in the years since it was installed.' },
            { id: 'b', text: 'Whether lead resistance on the field run is adding ohms that read as a colder temperature.' },
            { id: 'c', text: 'Whether the input is turning the sensor\'s ohms into the right number of degrees.' },
            { id: 'd', text: 'Whether the probe is measuring the right air — its placement and any stratification.', correct: true }
        ],
        explain: 'The meter check proves the sensor tells the truth about the air at its own probe: its ohms match the thermometer, so the element has not drifted, and the graphic matches too, so the input and its curve are doing their job at this temperature. Lead resistance was already in circuit when you metered at the input, and the reading still matched; on a 10K thermistor a few ohms of copper is thousandths of a degree anyway. What no meter can prove is that the probe sits in the air the sequence needs — in a big, stratified duct one honest probe can report a layer that is not the average, which is why big ducts get averaging elements.',
        learnMore: { href: '/education/temperature-sensors.html#verification', label: 'Temperature Sensors — Prove It With a Meter' },
        tags: ['temperature-sensors', 'verification']
    },

    // ── Curves: the shunted vendor conventions ────────────
    {
        type: 'mcq',
        id: 'shunted-10k-room-reading',
        prompt: 'You meter a known-working space sensor at about <strong>4.7 kΩ</strong> with the room near 77 °F (25.0 °C). The job standard says "10K sensors everywhere." What\'s the most likely story?',
        choices: [
            { id: 'a', text: 'The sensor is failing toward a short and should be replaced.' },
            { id: 'b', text: 'It\'s a shunted vendor convention — a 10K element with a parallel resistor (the JCI 10K + 8.7 kΩ pattern), which reads roughly half of 10K at room temperature. The name is not the curve.', correct: true },
            { id: 'c', text: 'Lead resistance on the run is subtracting the other 5 kΩ.' },
            { id: 'd', text: 'It\'s actually a Pt1000 RTD.' }
        ],
        explain: 'Several vendors flatten the 10K curve with a parallel shunt — the JCI convention (8.7 kΩ) reads ≈4.7 kΩ at 77 °F (25.0 °C), the TAC Type 5 (11 kΩ) ≈5.2 kΩ — and both still get called "10K sensors." A real short reads near 0 Ω, not 4.7 kΩ; leads <em>add</em> ohms (and only a couple); and a Pt1000 sits near 1.1 kΩ at that temperature. The action item: the input must have the vendor\'s shunted curve selected, not bare Type II or III — and the calculator\'s Identify mode ranks every curve when the label is gone.',
        learnMore: { href: '/tools/thermistor-calculator.html', label: 'Thermistor / RTD Calculator' },
        tags: ['temperature-sensors', 'curves', 'vendor-conventions']
    },

    // ── Families: direction as a field ID ─────────────────
    {
        type: 'tf',
        id: 'ntc-rtd-direction',
        prompt: 'Hold a 10K thermistor in your fist and its resistance falls as it warms; do the same with an RTD and its resistance rises.',
        answer: true,
        explain: 'True — and it\'s a free identification trick. NTC means <em>negative temperature coefficient</em>: resistance falls as temperature rises, steeply. RTDs run the other way — platinum and Balco both rise with temperature, and nearly linearly. With an unlabeled sensor on the bench, warming it by hand and watching which way the ohms walk sorts the family in ten seconds; the resistance neighborhood (10-ish kΩ vs ≈100 / ≈1,000 Ω at room temperature) then narrows the type before the R/T table settles it.',
        learnMore: { href: '/education/temperature-sensors.html#rtds-vs-thermistors', label: 'Temperature Sensors — RTDs, the Other Family' },
        tags: ['temperature-sensors', 'rtd', 'thermistors']
    },

    // ── RTDs: the standard curve by hand ──────────────────
    {
        type: 'numeric',
        id: 'pt100-chilled-water-ohms',
        prompt: 'A Pt100 sits in a chilled-water supply well at <strong>42 °F (5.6 °C)</strong>. Starting from the Pt100\'s standard defining point, with the element moving about 0.22 Ω per °F, what should it meter? Enter the answer in Ω.',
        answer: 102.2,
        tolerance: 0.3,
        unit: 'Ω',
        explain: 'A Pt100 is defined as 100.0 Ω at 32.0 °F (0.0 °C) on the standard IEC 60751 curve, and an RTD rises nearly linearly from there: 42 − 32 = 10 °F above the defining point, × 0.22 Ω per °F = 2.2 Ω, so it should meter about <strong>102.2 Ω</strong> (in SI: 5.6 °C × 0.39 Ω per °C ≈ 2.2 Ω). Two slips give the wrong number: starting from 77 °F (25.0 °C), which is a 10K thermistor\'s defining point and not an RTD\'s, or subtracting because a thermistor falls as it warms. That near-linear, standardized curve is what makes a hand estimate honest — a Pt100 on that standard curve follows it, where thermistor curves are vendor conventions.',
        learnMore: { href: '/education/temperature-sensors.html#rtds-vs-thermistors', label: 'Temperature Sensors — RTDs, the Other Family' },
        tags: ['temperature-sensors', 'rtd', 'lookup']
    },

    // ── RTDs: the Balco cousin ────────────────────────────
    {
        type: 'mcq',
        id: 'balco-or-pt1000',
        prompt: 'On an air handler you find an unlabeled sensor. With a reference thermometer reading 70.0 °F (21.1 °C) beside it, it meters <strong>1,000 Ω</strong>, give or take a few ohms, and the ohms climb when you warm it in your hand. What is it most likely?',
        choices: [
            { id: 'a', text: 'A Pt1000 — a platinum RTD, and 1,000 Ω is right in its name.' },
            { id: 'b', text: 'A Balco — a nickel-iron RTD, roughly linear like a platinum one.', correct: true },
            { id: 'c', text: 'A 10K thermistor failing toward a short, far below its usual ohms.' },
            { id: 'd', text: 'A shunted 10K vendor convention, built to read low at room temperature.' }
        ],
        explain: 'Climbing ohms put it in the RTD family, and 1,000 Ω narrows it to two names. A Pt1000 is the Pt100 curve scaled ten times — 1,000 Ω at 32 °F (0.0 °C), rising about 2.2 Ω per °F — so by 70 °F it already reads roughly 1,080 Ω; the element that reads about 1,000 Ω at 70 °F (21.1 °C) is the Balco, the nickel-iron cousin common on older gear. The thermistor stories fail the hand test, since an NTC\'s ohms fall as it warms — and a shunted 10K reads about 4.7–5.2 kΩ at 77 °F (25.0 °C), nowhere near 1,000 Ω.',
        learnMore: { href: '/education/temperature-sensors.html#rtds-vs-thermistors', label: 'Temperature Sensors — RTDs, the Other Family' },
        tags: ['temperature-sensors', 'rtd']
    }
];
