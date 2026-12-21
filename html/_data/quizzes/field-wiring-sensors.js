// Question bank for the Field Wiring & Sensors field drill, exposed to
// Nunjucks as `quizzes['field-wiring-sensors']`. See the sibling
// modbus-decoding.js header for the data-vs-template rationale.
//
// Field drill (no single paired lesson): the wire-and-sensor layer of a
// controls install — thermistor and RTD curves, lead-wire compensation,
// AI vs AO, loop power and the 4-20 mA live zero, 0-10 V failure modes,
// shielding, and sourcing vs sinking. Explanations are inline; learnMore
// points only at the tools/lessons that genuinely cover the concept
// (Thermistor / Signal Scaling tools exist; BACnet Basics for AI/AO).
//
// The bank is deliberately larger than the page's defaultCount (10):
// the engine samples an overflowing bank, so each run draws a
// different subset (buildQueue() in quiz-engine.js), and 'sequential'
// keeps bank order inside the draw. Later growth carries the layer one
// step past what the lesson banks next door ask: a 10K curve mismatch
// read at the hot end, where its error changes sign; a 0-20 mA span,
// a current signal with no live zero; recovering an unlabeled
// transmitter's range from two reference points; the return leg of a
// dedicated loop-power supply; and the rail an RTD's open pins to,
// opposite a thermistor's. Placement: each new question sits after the
// older question whose answer its own explain states (the hot-end
// mismatch after the 10K defining point, the 0-20 mA trap after the
// live-zero contrast, the two-point solve after the 12 mA scaling, the
// dedicated supply after loop power, the RTD open after the
// thermistor's open-vs-short), so no explain answers a question drawn
// later in the same run.

module.exports = [
    // ── Sensors: 10K thermistor curve point ───────────────
    {
        type: 'numeric',
        id: 'thermistor-10k-curve-point',
        prompt: 'A 10K Type II thermistor sits at 25°C (77°F). What resistance should the controller see across it?',
        answer: 10000,
        tolerance: 300,
        unit: 'Ω',
        explain: 'The <strong>10K</strong> in the name is the defining curve point: <code>10,000 Ω</code> at 25°C. Type II and Type III both pass through 10 kΩ there and only diverge away from it. "Sensor at room temp reads ~10 kΩ" is the field sanity check — meter the sensor before you trust the controller\'s value, because a reading of <code>3 kΩ</code> or <code>30 kΩ</code> at room temp means a wiring fault or the wrong sensor type long before it means a real temperature.',
        learnMore: { href: '/tools/thermistor-calculator.html', label: 'Thermistor / RTD Calculator' },
        tags: ['field-wiring-sensors', 'sensors', 'thermistors']
    },

    // ── Sensors: thermistor is non-linear ─────────────────
    {
        type: 'tf',
        id: 'thermistor-non-linear',
        prompt: 'A 10K thermistor\'s resistance changes by the same number of ohms per degree across its whole range, so a linear scale converts resistance to temperature accurately.',
        answer: false,
        explain: 'Thermistors are <em>steeply non-linear</em> — the resistance-vs-temperature curve is exponential, with far more ohms-per-degree at cold temperatures than at hot ones. That\'s why a controller stores a lookup curve (or the Steinhart-Hart coefficients) for each thermistor type rather than a single slope. Treat it as linear and your error grows toward the ends of the range. RTDs, by contrast, are close enough to linear that a slope-and-offset gets you most of the way.',
        learnMore: { href: '/tools/thermistor-calculator.html', label: 'Thermistor / RTD Calculator' },
        tags: ['field-wiring-sensors', 'sensors', 'thermistors']
    },

    // ── Sensors: a curve mismatch at the hot end ──────────
    {
        type: 'mcq',
        id: 'curve-mismatch-hot-end',
        prompt: 'A heating-water sensor is a 10K <strong>Type III</strong> part, but its point is configured as <strong>10K Type II</strong>. At 185 °F (85.0 °C) the published tables put a Type II element at about <code>1.07 kΩ</code> and a Type III at about <code>1.26 kΩ</code>. With the water truly at 185 °F (85.0 °C), what does the point read?',
        choices: [
            { id: 'a', text: 'High by several degrees: the Type III part puts more ohms on the input, and more ohms reads hotter.' },
            { id: 'b', text: 'Low by several degrees: on a Type II curve, those extra ohms belong to water colder than this.', correct: true },
            { id: 'c', text: 'High by several degrees, just as a Type III part on a Type II config reads high near freezing.' },
            { id: 'd', text: 'Dead-on: the input finds the part\'s own curve from the wire, so the config setting is moot.' }
        ],
        explain: 'The input sees the Type III part\'s 1.26 kΩ and, unable to tell a curve from the wire, looks it up on the Type II curve it was given; a 10K thermistor\'s resistance rises as it cools, and on that curve 185 °F (85.0 °C) is 1.07 kΩ, so 1.26 kΩ belongs to colder water and the point reads <strong>low</strong>, plausibly, by several degrees. Near freezing the mismatch runs the other way: at 32 °F (0.0 °C) the Type III part reads about 29.5 kΩ against the Type II curve\'s 32.7 kΩ, fewer ohms, so there the point reads high. The two curves agree only at 77 °F (25.0 °C), so "Type III on a Type II config reads high" holds on a cold morning and is backwards on a hot pipe. And on an NTC, more ohms never means hotter.',
        learnMore: { href: '/tools/thermistor-calculator.html', label: 'Thermistor / RTD Calculator' },
        tags: ['field-wiring-sensors', 'sensors', 'thermistors']
    },

    // ── Sensors: 3-wire RTD lead compensation ─────────────
    {
        type: 'mcq',
        id: 'rtd-three-wire-purpose',
        prompt: 'A 100Ω platinum RTD is run on a long cable. Why is it usually landed as a 3-wire device instead of 2-wire?',
        choices: [
            { id: 'a', text: 'The third wire carries a backup signal, so the reading survives if one conductor breaks.' },
            { id: 'b', text: 'The third wire lets the input measure the lead resistance and subtract it out.', correct: true },
            { id: 'c', text: 'The third wire powers the element, the same way a 3-wire transmitter takes its supply.' },
            { id: 'd', text: 'Three wires are required by code for any platinum sensor, on short runs as well as long.' }
        ],
        explain: 'An RTD measures temperature <em>as resistance</em>, and the copper lead wires have their own resistance in series with the element — on a long run that\'s real ohms, and the input would read them as extra degrees. The 3-wire arrangement gives the input a way to measure the lead resistance and subtract it, so the reading reflects the element alone. A <strong>4-wire</strong> RTD (true Kelvin sensing) cancels lead resistance even more completely and is used where lab-grade accuracy matters; 2-wire is fine only on short runs.',
        tags: ['field-wiring-sensors', 'sensors', 'rtd']
    },

    // ── Signals: 4-20 mA live zero ────────────────────────
    {
        type: 'mcq',
        id: 'live-zero-broken-wire',
        prompt: 'Two pressure transmitters feed two controllers. One is 0-10 V, one is 4-20 mA. A field wire breaks on each loop. What does each controller read?',
        choices: [
            { id: 'a', text: 'Both read 0 — 0 V on one, 0 mA on the other — and both controllers flag the break as a fault.' },
            { id: 'b', text: 'The 0-10 V input reads ~0 V, a valid-looking low; the 4-20 mA input reads 0 mA, below its 4 mA live zero.', correct: true },
            { id: 'c', text: 'Both hold their last good value until rebooted, so neither graphic shows the break at all.' },
            { id: 'd', text: 'The 4-20 mA input reads 4 mA, a valid-looking low pressure; the 0-10 V input drops to 0 V and faults.' }
        ],
        explain: 'This is the whole argument for 4-20 mA on a field run. A 0-10 V signal uses <em>0 V as a legitimate value</em> (0% of range), so a broken wire reads ~0 V and looks like a real low reading — the controller has no way to tell "zero pressure" from "no wire." 4-20 mA uses a <strong>live zero</strong>: 0% of range is 4 mA, not 0 mA. Anything below ~3.8 mA can only mean a broken loop, lost power, or an open terminal, so the controller can flag it instead of believing it.',
        learnMore: { href: '/tools/signal-scaling.html', label: 'Signal Scaling Calculator' },
        tags: ['field-wiring-sensors', 'signals', '4-20ma']
    },

    // ── Signals: a current span with no live zero ─────────
    {
        type: 'gotcha',
        id: 'zero-twenty-ma-no-live-zero',
        prompt: 'A tech sets a 3-wire pressure transmitter for a 0&ndash;20 mA output and configures the input to match, sure that a current loop always shows a broken wire. Months later a field wire breaks. What does the point show?',
        snippet: '<pre class="quiz-snippet">xmtr output: 0-20 mA\nUI2 set for: 0-20 mA\nscale:       0-250 psi\nwire breaks: UI2 sees 0 mA</pre>',
        choices: [
            { id: 'a', text: 'A wire-break fault: a current loop that loses its wire always drops below its range.' },
            { id: 'b', text: 'The last good value: a current input holds its reading once the loop current stops.' },
            { id: 'c', text: '0 psi and no fault: on a 0–20 mA span, 0 mA is the bottom of the range, not below it.', correct: true },
            { id: 'd', text: 'A negative pressure: 0 mA scales below 0 psi, an impossible value no graphic can hide.' }
        ],
        explain: 'Live zero belongs to where the range <em>starts</em>, not to current versus voltage. A 4–20 mA span puts 0 % at 4 mA, so a dead loop\'s 0 mA lands below the range, where no real reading lives, and the input can call it a fault. A 0–20 mA span puts 0 % at 0 mA, so the input scales the same break to plain range-min: 0 psi, no flag, nothing negative and nothing held, exactly like 0 V on a 0–10 V input. If a broken wire has to announce itself, the signal needs a live zero, such as 4–20 mA.',
        learnMore: { href: '/tools/signal-scaling.html', label: 'Signal Scaling Calculator' },
        tags: ['field-wiring-sensors', 'signals', 'failure-modes']
    },

    // ── Signals: numeric scaling ──────────────────────────
    {
        type: 'numeric',
        id: 'scale-12ma-to-eu',
        prompt: 'A 4-20 mA transmitter is scaled 0-250 psi. The controller reads 12 mA. What pressure is that, in psi?',
        answer: 125,
        tolerance: 1,
        unit: 'psi',
        explain: '12 mA is the exact middle of the 4-20 mA span: <code>(12 − 4) / (20 − 4) = 8/16 = 50%</code> of range. 50% of 0-250 psi is <strong>125 psi</strong>. The trap is dividing by 20 instead of by the 16 mA span (which gives 60% → 150 psi) — the live zero means you subtract the 4 mA floor first, then divide by the 16 mA span, not the full 20.',
        learnMore: { href: '/tools/signal-scaling.html', label: 'Signal Scaling Calculator' },
        tags: ['field-wiring-sensors', 'signals', 'scaling']
    },

    // ── Signals: recovering a lost range from two points ──
    {
        type: 'numeric',
        id: 'two-point-recover-span',
        prompt: 'A 4&ndash;20 mA pressure transmitter\'s range label is gone. With a reference gauge on the same tap you record two steady points: <strong>6.0 mA at 25 psi</strong> and <strong>18.0 mA at 175 psi</strong>. Treating the output as the straight line it is built to be, what pressure does its 20 mA stand for, in psi?',
        answer: 200,
        tolerance: 1,
        unit: 'psi',
        explain: 'Two known pairs fix the whole line; that is the two-point slope-and-offset solve. The slope is <code>(175 − 25) / (18 − 6) = 150 / 12 = 12.5</code> psi per mA, and 20 mA sits 2 mA above the 18 mA point, so it stands for <code>175 + 2 × 12.5 = <strong>200 psi</strong></code>. Check the other end: 4 mA sits 2 mA below the 6 mA point, at <code>25 − 25 = 0 psi</code>, so this is a 0–200 psi part. The tempting slip is scaling from zero, <code>175 × 20 / 18 ≈ 194 psi</code>, which forgets that 0 psi lives at 4 mA, not at 0 mA.',
        learnMore: { href: '/tools/signal-scaling.html', label: 'Signal Scaling Calculator' },
        tags: ['field-wiring-sensors', 'signals', 'scaling']
    },

    // ── I/O: AI vs AO ─────────────────────────────────────
    {
        type: 'mcq',
        id: 'ai-vs-ao-direction',
        prompt: 'On a DDC controller, what\'s the difference between an AI and an AO point?',
        choices: [
            { id: 'a', text: 'AI is for temperature sensors and AO is for pressure sensors; both read a value from the field.' },
            { id: 'b', text: 'An AI reads a signal in from a sensor; an AO drives a signal out to an actuator or drive.', correct: true },
            { id: 'c', text: 'AI is an alternating-current input and AO an alternating-current output, like the 24 VAC terminals.' },
            { id: 'd', text: 'They\'re interchangeable — any analog terminal can read a sensor or drive an actuator.' }
        ],
        explain: 'AI = <strong>Analog Input</strong>: a varying signal arriving from the field (a 10K thermistor, a 4-20 mA transmitter, a 0-10 V humidity sensor) that the controller <em>measures</em>. AO = <strong>Analog Output</strong>: a varying signal the controller <em>generates</em> to position something — a 0-10 V damper actuator, a 4-20 mA valve, a VFD speed reference. The terminals are physically different circuits (one senses, one sources), so you can\'t land an actuator on an input. Their digital cousins are BI/BO (binary in/out) for two-state points.',
        learnMore: { href: '/education/bacnet-basics.html#objects', label: 'BACnet Basics — the object model' },
        tags: ['field-wiring-sensors', 'io', 'ai-ao']
    },

    // ── Wiring: loop power / 2-wire vs 3-wire transmitter ──
    {
        type: 'mcq',
        id: 'two-wire-transmitter-power',
        prompt: 'A "2-wire" 4-20 mA transmitter is wired with only two conductors. How does it get powered?',
        choices: [
            { id: 'a', text: 'It runs on a tiny internal battery, which is why it needs only two conductors.' },
            { id: 'b', text: 'It runs on the loop current itself, so the loop must provide DC power (often 24 VDC).', correct: true },
            { id: 'c', text: 'It is self-powered by the process — the pressure or flow it measures spins a generator.' },
            { id: 'd', text: 'It doesn\'t need power — it\'s passive on two wires, just like a 10K thermistor.' }
        ],
        explain: 'A 2-wire (loop-powered) transmitter is clever: it sits in series in the current loop and regulates how much current flows — 4 mA minimum, up to 20 mA — and that same current is what runs its electronics. The minimum is 4 mA partly because the device needs <em>some</em> current just to stay alive, which is another reason the zero is "live." But it only works if the loop actually has a DC supply in it; if the controller\'s input is passive (no loop power) you must add an external 24 VDC supply, or nothing reads. A <strong>3-wire</strong> transmitter takes separate power and signal conductors instead.',
        learnMore: { href: '/education/controller-wiring.html#inputs', label: 'Controller Wiring — inputs & loop power' },
        tags: ['field-wiring-sensors', 'wiring', 'loop-power']
    },

    // ── Wiring: the return leg of a dedicated loop supply ──
    {
        type: 'gotcha',
        id: 'external-loop-supply-return',
        prompt: 'This controller has no loop-power terminal, so a tech adds a dedicated 24 VDC supply for a 2-wire 4&ndash;20 mA transmitter on UI3, set for current. Every landed conductor buzzes out continuous, yet UI3 reads 0 mA. What does the landing below still need?',
        snippet: '<pre class="quiz-snippet">24 VDC +  -> xmtr +\nxmtr -    -> UI3 (mA)\n24 VDC -  -> (nothing landed)\nUI3 reads 0 mA, flat</pre>',
        choices: [
            { id: 'a', text: 'A jumper belongs from UI3 to COM: without one, the input\'s internal resistor has no path to the common.' },
            { id: 'b', text: 'The supply\'s − belongs on COM: the loop current leaves UI3 through COM and needs that path back home.', correct: true },
            { id: 'c', text: 'The supply\'s − belongs on the transmitter\'s −, so the full 24 VDC sits directly across the transmitter.' },
            { id: 'd', text: 'The transmitter\'s + belongs on 24V~ instead, so the controller\'s own transformer drives the loop.' }
        ],
        explain: 'Walk the loop the lesson describes: DC out to the transmitter\'s +, through the transmitter, into the input on the − side, and through a small internal resistor whose bottom sits on <strong>COM</strong>. LOOP+ is the controller\'s own supply, referenced to COM like everything else on it, so that path closes inside the controller; a dedicated supply has no such link, so its − has to land on COM for the current to get home, and left floating the loop is open and UI3 reads 0 mA, like a broken wire. Tie the − to the transmitter\'s − instead and the transmitter runs, but its current goes straight home around UI3, which still reads nothing. A jumper from UI3 to COM leaves the supply\'s − floating, so the loop stays open; the resistor\'s bottom already sits on COM inside the controller. And 24V~ is the AC hot leg, with no DC for the transmitter to regulate.',
        learnMore: { href: '/education/controller-wiring.html#inputs', label: 'Controller Wiring — inputs & loop power' },
        tags: ['field-wiring-sensors', 'wiring', 'loop-power']
    },

    // ── Wiring: shield grounding (gotcha) ─────────────────
    {
        type: 'gotcha',
        id: 'shield-ground-one-end',
        prompt: 'A tech lands a shielded analog cable and bonds the drain/shield to ground at BOTH the panel end and the field-device end, figuring more grounding is better. The signal gets noisier. What\'s wrong?',
        snippet: '<pre class="quiz-snippet">panel end:  shield → ground  ✓\nfield end:  shield → ground  ✓   ← both ends grounded\nsymptom:    analog value noisier than before</pre>',
        choices: [
            { id: 'a', text: 'Nothing — grounding both ends is the correct practice, giving noise two paths to ground.' },
            { id: 'b', text: 'If the two grounds sit at different potentials, a ground-loop current flows on the shield and couples noise in.', correct: true },
            { id: 'c', text: 'The shield should never be grounded at all; any bond to ground lets building noise onto the cable.' },
            { id: 'd', text: 'The drain wire is too small a gauge to carry ground current from both ends at once.' }
        ],
        explain: 'A shield works by giving interference a path to ground, but it should be grounded at <strong>one end only</strong> — conventionally the panel/controller end. Ground both ends and, if those two ground points sit at even slightly different potentials (they usually do across a building), a current flows along the shield itself. That ground-loop current is exactly the noise source the shield was supposed to block, now coupled straight onto your signal pair. Land the drain at the panel, tape back the shield at the device, and the loop is broken.',
        learnMore: { href: '/education/controller-wiring.html#power', label: 'Controller Wiring — power & the shared common' },
        tags: ['field-wiring-sensors', 'wiring', 'shielding', 'noise']
    },

    // ── Wiring: sourcing vs sinking DI ────────────────────
    {
        type: 'mcq',
        id: 'sourcing-sinking-input',
        prompt: 'A binary input won\'t change state no matter what the field contact does. The wiring is continuous. What\'s the most likely configuration mistake?',
        choices: [
            { id: 'a', text: 'The input expects sinking but is wired as sourcing (or vice-versa), so its common is on the wrong side.', correct: true },
            { id: 'b', text: 'The contact must be a normally-open type; a normally-closed contact can never change the input\'s state.' },
            { id: 'c', text: 'Binary inputs can\'t read dry contacts; they only see a change from an externally powered (wet) contact.' },
            { id: 'd', text: 'The input needs a 4-20 mA transmitter in the circuit before it can register a contact change.' }
        ],
        explain: 'A digital input detects a circuit being completed, but it matters <em>which way the current is meant to flow</em>. Inputs come in two kinds: on one the field device switches the terminal to the supply, on the other to common/0 V. They are called <strong>sinking</strong> and <strong>sourcing</strong>, but manufacturers do not all attach the two names to the same kind, so the name alone does not tell you which. Wire a dry contact against the input\'s expected polarity — or land the input\'s common on the wrong rail — and the contact closes but the input never sees the transition it\'s looking for. Check the controller\'s input-wiring diagram for which side the shared common belongs on; many inputs are jumper- or config-selectable.',
        learnMore: { href: '/education/controller-wiring.html#inputs', label: 'Controller Wiring — a binary input\'s return to COM' },
        tags: ['field-wiring-sensors', 'wiring', 'binary-input']
    },

    // ── Sensors: failure mode reasoning ───────────────────
    {
        type: 'mcq',
        id: 'thermistor-open-vs-short',
        prompt: 'A controller input is set up for a 10K thermistor with the curve mapped so cold = high resistance. The wire to the sensor is cut clean (open circuit). Which way does the displayed temperature go?',
        choices: [
            { id: 'a', text: 'It reads a plausible mid-range value, so the cut hides behind a normal-looking number.' },
            { id: 'b', text: 'It pins to the cold extreme, because an open reads as infinite resistance.', correct: true },
            { id: 'c', text: 'It pins to the hot extreme, the same rail a shorted sensor drives toward.' },
            { id: 'd', text: 'It reads exactly 0°, the value an input shows when it gets no signal at all.' }
        ],
        explain: 'A 10K thermistor\'s resistance rises as it gets colder, so an <strong>open</strong> circuit (effectively infinite ohms) drives the reading to the <em>cold</em> rail — a sensor showing −40°F outside on a mild day is the classic "cut wire / loose terminal" signature, not real weather. A <strong>shorted</strong> sensor (near-zero ohms) does the opposite and pins <em>hot</em>. Knowing which rail a fault drives toward lets you read the failure direction off the value: extreme cold ⇒ suspect open, extreme hot ⇒ suspect short. (A 0-10 V or 4-20 mA sensor fails differently — that\'s the live-zero advantage in another question.)',
        learnMore: { href: '/tools/thermistor-calculator.html', label: 'Thermistor / RTD Calculator' },
        tags: ['field-wiring-sensors', 'sensors', 'failure-modes']
    },

    // ── Sensors: which rail an RTD's open pins to ─────────
    {
        type: 'mcq',
        id: 'rtd-open-reads-hot',
        prompt: 'A Pt1000 RTD on a chilled-water supply pipe suddenly pins at the <strong>hot</strong> end of its range and stays there. Which fault fits that reading?',
        choices: [
            { id: 'a', text: 'A short: a reading pinned at the hot rail means a short, on an RTD the same as on a 10K thermistor.' },
            { id: 'b', text: 'Lead resistance: a long 2-wire run adds ohms, and enough of them drive an RTD up to its top rail.' },
            { id: 'c', text: 'An open: RTD ohms rise with temperature, so a cut lead\'s infinite ohms read as the hottest value.', correct: true },
            { id: 'd', text: 'Induced noise: a shield grounded at both ends couples in enough to drive the input to its top rail.' }
        ],
        explain: 'Which rail a fault drives toward follows the sensor\'s curve, not a rule of thumb: a 10K thermistor\'s resistance rises as it cools, so an open\'s infinite ohms read cold and a short\'s near-zero ohms read hot. An RTD runs the other way, its resistance rising with temperature, so the same cut lead reads <strong>hot</strong> and a short reads cold; "hot rail means short" is the thermistor\'s rule, and on an RTD it sends you hunting the wrong fault. Lead resistance on a 2-wire RTD reads as steady extra degrees, not a rail. A shield grounded at both ends makes a reading noisier, not pinned.',
        learnMore: { href: '/tools/thermistor-calculator.html', label: 'Thermistor / RTD Calculator' },
        tags: ['field-wiring-sensors', 'sensors', 'failure-modes', 'rtd']
    }
];
