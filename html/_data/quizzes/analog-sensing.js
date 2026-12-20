// Question bank for the Analog Sensing quiz, exposed to Nunjucks as
// `quizzes['analog-sensing']`. See the sibling modbus-decoding.js header
// for the data-vs-template rationale.
//
// Paired 1:1 with education/analog-sensing.html (the Signals & Sensing
// chapter anchor) — every question maps to one of its three sections:
// ranges and scaling (the published-range promise, the span-mismatch
// failure mode), live zero as diagnosis at the graphic, and railed
// signals as ceilings. Deliberately angled at the READING side — what
// the workstation shows and when to disbelieve it. The wiring-side
// story (loop power, landings) lives in field-wiring-sensors.js /
// controller-wiring; the overlapping concepts here (live zero, scaling
// arithmetic) use different numbers and a diagnosis framing so the two
// banks drill different muscles.
//
// Later growth: the slope-and-offset form of the scaling line,
// scaling versus calibration, the 2-10 V live-zero variant, a signal
// above range max, and what a percent-of-full-scale accuracy spec
// costs on a too-generous range.
// Each of these anchors its learnMore at the section that teaches the
// idea (ranges-scaling, live-zero, railed); none needed a parent fallback.

module.exports = [
    // ── Ranges: what the nameplate promises ───────────────
    {
        type: 'mcq',
        id: 'published-range-promise',
        prompt: 'A pressure transmitter\'s nameplate reads <strong>0&ndash;250 psi / 4&ndash;20 mA</strong>. What exactly is that line promising?',
        choices: [
            { id: 'a', text: 'The sensor is accurate to within 250 psi of the true pressure at any point.' },
            { id: 'b', text: 'It drives exactly 4 mA at 0 psi, exactly 20 mA at 250 psi, and a straight line in between.', correct: true },
            { id: 'c', text: 'It is rated to survive pressures up to 250 psi without damage to the sensor.' },
            { id: 'd', text: 'The signal will never leave the 4–20 mA band, whatever happens to the pressure or the wiring.' }
        ],
        explain: 'The published range is a <em>contract</em>: two endpoints plus linearity, nothing more. Everything the graphic ever shows for the point is read off that straight line, which is why the software\'s scale has to copy <strong>both</strong> endpoints exactly. Note that the never-leaves-the-band claim is false in a useful way — the signal absolutely can leave the band, and the space outside it (under 4 mA, saturated above 20 mA) is exactly the diagnostic vocabulary the other questions in this quiz drill. Survivable overpressure is a separate spec on the datasheet, not the range.',
        learnMore: { href: '/education/analog-sensing.html#ranges-scaling', label: 'Analog Sensing — ranges and scaling' },
        tags: ['analog-sensing', 'signals', 'scaling']
    },

    // ── Ranges: numeric scaling at the graphic ────────────
    {
        type: 'numeric',
        id: 'graphic-scale-16ma',
        prompt: 'A 4&ndash;20 mA transmitter is spanned 0&ndash;200 psi (0&ndash;1379 kPa). The point\'s raw signal reads <strong>16 mA</strong>. What value should the graphic show, in psi?',
        answer: 150,
        tolerance: 1,
        unit: 'psi',
        explain: '16 mA sits at <code>(16 − 4) / (20 − 4) = 12/16 = 75%</code> of the signal span, and 75% of 0–200 psi is <strong>150 psi</strong> (75% of 0–1379 kPa is 1034 kPa — the same fraction on any scale). The classic slip is dividing by 20 instead of the 16 mA span: <code>16/20 = 80%</code> → 160 psi, wrong by just enough to look right. Subtract the live-zero floor first, then divide by the span.',
        learnMore: { href: '/tools/signal-scaling.html', label: 'Signal Scaling Calculator' },
        tags: ['analog-sensing', 'signals', 'scaling']
    },

    // ── Ranges: the span-mismatch gotcha ──────────────────
    {
        type: 'gotcha',
        id: 'config-span-mismatch',
        prompt: 'A tech commissions a duct-static point. The value tracks smoothly with the fan and looks healthy — but a hand gauge at the sensor tap reads about <em>half</em> what the graphic says. Here\'s the point config. What\'s wrong?',
        snippet: '<pre class="quiz-snippet">point:   SF-1 DUCT STATIC\ninput:   UI4  (0-10 V)\nxmtr:    nameplate 0-2.5 in. w.c., output 0-10 V\nscale:   0 V   →  0.0 in. w.c.\n         10 V  →  5.0 in. w.c.\nsymptom: graphic reads ≈ 2× the hand gauge</pre>',
        choices: [
            { id: 'a', text: 'Nothing is wrong in the config — the transducer has drifted and needs recalibrating against the gauge.' },
            { id: 'b', text: 'The software scale (0–5) doesn\'t match the nameplate (0–2.5), so every reading is exactly double.', correct: true },
            { id: 'c', text: 'The input should be 4–20 mA — a 0–10 V signal can\'t carry a static-pressure reading.' },
            { id: 'd', text: 'The transducer is wired backwards, inverting the signal so high static reads low.' }
        ],
        explain: 'The two endpoints are the whole contract, and here the software broke it: the sensor\'s 10 V means <strong>2.5</strong>, the scale says <strong>5.0</strong>. Nothing alarms, the value moves with the process, and the loop will happily control to a number that\'s twice the truth. The field tell is the <em>ratio</em>: calibration drift is small and uneven, but a reading wrong by an exactly round factor (2×, 10×) is a span mismatch. Fix the scale to the nameplate, then re-check against the gauge.',
        learnMore: { href: '/education/analog-sensing.html#ranges-scaling', label: 'Analog Sensing — ranges and scaling' },
        tags: ['analog-sensing', 'signals', 'scaling', 'range-mismatch']
    },

    // ── Ranges: numeric range-mismatch diagnosis ──────────
    {
        type: 'numeric',
        id: 'span-mismatch-true-static',
        prompt: 'A graphic shows duct static at <strong>1.8 in. w.c.</strong> (450 Pa). You discover the software point is scaled 0&ndash;5 in. w.c., but the transducer nameplate says 0&ndash;2.5 in. w.c. (both sides are 0&ndash;10 V). What is the duct <em>really</em> at, in in. w.c.?',
        answer: 0.9,
        tolerance: 0.05,
        unit: 'in. w.c.',
        explain: 'Work back to the wire, then forward through the <em>right</em> range. The software shows 1.8 on a 0–5 scale, so the signal is <code>1.8 / 5 = 36%</code> of span → 3.6 V. The transducer drives 3.6 V when it measures 36% of <em>its</em> range: <code>0.36 × 2.5 = <strong>0.9 in. w.c.</strong></code> (225 Pa). Same wire, same volts — the graphic is reading the sensor\'s honest answer through the wrong ruler, and every value comes out exactly double.',
        learnMore: { href: '/education/analog-sensing.html#ranges-scaling', label: 'Analog Sensing — ranges and scaling' },
        tags: ['analog-sensing', 'signals', 'scaling', 'range-mismatch']
    },

    // ── Live zero: information content ────────────────────
    {
        type: 'tf',
        id: 'zero-signal-information',
        prompt: 'A 4&ndash;20 mA input reading 0 mA and a 0&ndash;10 V input reading 0 V tell you the same thing.',
        answer: false,
        explain: 'They could not be more different. On a 4–20 mA point, <strong>0 mA is below the live zero</strong> — no real measurement can produce it, so it can only mean a broken loop, lost power, or an open terminal: the value itself testifies to the fault. On a 0–10 V point, 0 V is a <em>legal value</em> — the bottom of the range — so the same reading is ambiguous between "truly at range-min" and "broken wire," and the graphic cannot tell you which. That asymmetry is the entire diagnostic payoff of the live zero.',
        learnMore: { href: '/education/analog-sensing.html#live-zero', label: 'Analog Sensing — live zero' },
        tags: ['analog-sensing', 'signals', 'live-zero']
    },

    // ── Live zero: the impossible number ──────────────────
    {
        type: 'mcq',
        id: 'impossible-negative-reading',
        prompt: 'A chilled-water pressure point on the graphic reads <strong>&minus;62.5 psi</strong>. The point is a 4&ndash;20 mA transmitter scaled 0&ndash;250 psi. What is that number telling you?',
        choices: [
            { id: 'a', text: 'The transmitter\'s zero has drifted out of calibration and needs a trim against a reference.' },
            { id: 'b', text: 'The input is at 0 mA, below the live zero — the loop is broken, unpowered, or open.', correct: true },
            { id: 'c', text: 'The chilled-water loop is pulling a vacuum, and the transmitter is reporting it.' },
            { id: 'd', text: 'The software span was entered inverted (250–0 instead of 0–250).' }
        ],
        explain: 'Scale 0 mA through the line and you get <code>(0 − 4) / 16 = −25%</code> of span → −62.5 psi: the <strong>b</strong> in the point\'s y = mx + b, and a number no real gauge could ever read. That impossibility is the feature — a dead 4–20 loop announces itself with a value that can\'t be mistaken for data. Calibration drift is small and plausible-looking, not a quarter of the range negative; a vacuum doesn\'t reach −62.5 psi; an inverted span would read high, not impossible-low.',
        learnMore: { href: '/education/analog-sensing.html#live-zero', label: 'Analog Sensing — live zero' },
        tags: ['analog-sensing', 'signals', 'live-zero', 'failure-modes']
    },

    // ── Live zero: clamped displays / the raw-value habit ─
    {
        type: 'mcq',
        id: 'clamped-min-check-raw',
        prompt: 'You suspect a 4&ndash;20 mA pressure loop is dead, but the graphic just shows <strong>0.0 psi</strong> — the bottom of the range — with no fault flag. This front end clamps under-range values at range-min. How do you confirm from the workstation?',
        choices: [
            { id: 'a', text: 'Trend the scaled value overnight: a flat line at range-min proves the loop is dead.' },
            { id: 'b', text: 'Open the point\'s detail and read the raw signal: a value near 0 mA can only be a fault.', correct: true },
            { id: 'c', text: 'Command the point out of service and back to force a refresh of the displayed value.' },
            { id: 'd', text: 'You can\'t — the clamped display looks the same either way, so only a meter on the loop can tell.' }
        ],
        explain: 'Scaled values are a <em>presentation</em> — they can clamp, round, or default, and this front end clamps. The raw signal is the wire\'s own testimony: anything below ~3.8 mA sits under the live zero where no real measurement lives, so 0 mA raw settles it without leaving the chair. (A flat trend is consistent with a dead loop but also with a dead-calm process; and note the same trick is weaker on a 0–10 V point, where 0 V raw is still ambiguous — the live-zero advantage restated.)',
        learnMore: { href: '/education/analog-sensing.html#live-zero', label: 'Analog Sensing — live zero' },
        tags: ['analog-sensing', 'signals', 'live-zero', 'diagnosis']
    },

    // ── Live zero: catching a dead 0-10 V sensor anyway ───
    {
        type: 'mcq',
        id: 'catch-dead-0-10v',
        prompt: 'A 0&ndash;10 V input can\'t distinguish a broken wire from a genuine zero — both read 0 V. So how do you ever catch a dead 0&ndash;10 V sensor from the graphic?',
        choices: [
            { id: 'a', text: 'You can\'t — a broken wire and a true zero both read 0 V, so only a meter on the wires can tell.' },
            { id: 'b', text: 'Process knowledge: a flatline at a range-min the process can\'t plausibly produce, like 0% RH outdoors.', correct: true },
            { id: 'c', text: 'The controller automatically flags any 0 V reading on a 0–10 V input as a sensor fault.' },
            { id: 'd', text: 'Watch for the value to go negative, below range-min — the impossible number a dead loop shows.' }
        ],
        explain: 'The signal can\'t tell you, but the physics can: outdoor air is never at 0% RH, a proven-on fan never moves zero air, an occupied space is never at 0 ppm CO2. A 0–10 V point pinned at range-min for hours is a <em>suspicion</em> the graphic can raise even though only a meter can confirm it — which is the half-truth in the only-a-meter-can-tell answer. Watching for readings below range-min is the 4–20 mA story, not the 0–10 V one: with no live zero there\'s no below-range space for a fault to land in. This ambiguity is exactly why critical points earn live-zero signals.',
        learnMore: { href: '/education/analog-sensing.html#live-zero', label: 'Analog Sensing — live zero' },
        tags: ['analog-sensing', 'signals', 'live-zero', 'diagnosis']
    },

    // ── Railed: reading the flatline ──────────────────────
    {
        type: 'mcq',
        id: 'flatline-at-range-top',
        prompt: 'A duct-static trend climbs during a fan ramp, then flatlines at exactly <strong>2.5 in. w.c.</strong> (625 Pa) — the top of the sensor\'s 0&ndash;2.5 range — and holds there, perfectly smooth, for hours. What is the trend actually telling you?',
        choices: [
            { id: 'a', text: 'The loop is holding its setpoint unusually well.' },
            { id: 'b', text: 'The static is at least 2.5 — the sensor is railed at full scale.', correct: true },
            { id: 'c', text: 'The sensor has failed, and the flat value tells you nothing about the duct.' },
            { id: 'd', text: 'The trend\'s sample rate is too slow to catch the variation.' }
        ],
        explain: 'A railed reading carries exactly one bit: <em>the truth is at least this much</em>. It\'s a ceiling, not a measurement. The tells are all there — a round number, sitting exactly at range max, suspiciously smooth (real processes wander; ceilings don\'t). Note the sensor-has-failed verdict misses the point in a dangerous way: the sensor hasn\'t failed, it\'s answering honestly at the edge of what it can say — and whatever pushed the duct past its range is still out there, above the flatline.',
        learnMore: { href: '/education/duct-static-control.html#static-is-not-flow', label: 'Duct Static Control — the railed transducer, in the field' },
        tags: ['analog-sensing', 'signals', 'railed']
    },

    // ── Railed: picking the range ─────────────────────────
    {
        type: 'mcq',
        id: 'range-pick-mid-span',
        prompt: 'You\'re selecting a static-pressure transducer for a duct that will control to <strong>1.5 in. w.c.</strong> (375 Pa). Which range serves the graphic best?',
        choices: [
            { id: 'a', text: '0–1.5 in. w.c. — matched exactly to the setpoint for the finest resolution.' },
            { id: 'b', text: '0–10 in. w.c. — so much headroom that it can never rail, whatever the fan does.' },
            { id: 'c', text: '0–2.5 in. w.c. — the operating point lives mid-span, with resolution and headroom.', correct: true },
            { id: 'd', text: 'Any range works — once the software scale matches the nameplate, they all read correctly.' }
        ],
        explain: 'Both extremes fail, in opposite directions. Range-topped at the setpoint, the sensor rails during exactly the events you most need to see — every abnormal excursion vanishes over the ceiling. Oversized, normal operation lives in the bottom 15% of the scale, where an accuracy spec written as a percent <em>of full scale</em> becomes a big slice of the reading. Mid-span buys both resolution and headroom. And the any-range-works answer confuses <em>correct</em> with <em>useful</em>: scaling faithfully maps whatever the sensor can say — it can\'t add precision or extend the ceiling.',
        learnMore: { href: '/education/analog-sensing.html#railed', label: 'Analog Sensing — railed signals' },
        tags: ['analog-sensing', 'signals', 'railed', 'range-selection']
    },

    // ── Ranges: slope and offset ──────────────────────────
    {
        type: 'numeric',
        id: 'slope-psi-per-ma',
        prompt: 'The software stores a 4&ndash;20 mA point as a slope and an offset, <code>y = mx + b</code>. For a transmitter spanned <strong>0&ndash;250 psi</strong> (0&ndash;1724 kPa), what is the slope <code>m</code>, in psi per mA?',
        answer: 15.625,
        tolerance: 0.03,
        unit: 'psi/mA',
        explain: 'The signal span is 20 − 4 = 16 mA, and it has to cover 250 psi, so <code>m = 250 / 16 = <strong>15.625</strong></code> psi for every mA. The offset follows from the live zero: at 4 mA the value must be 0, so <code>b = −4 × 15.625 = −62.5 psi</code>. Check it at 8 mA: <code>15.625 × 8 − 62.5 = 62.5 psi</code>, the 25%-of-span answer. Dividing 250 by 20 (forgetting the live zero) gives 12.5 and is the tempting slip.',
        learnMore: { href: '/education/analog-sensing.html#ranges-scaling', label: 'Analog Sensing — ranges and scaling' },
        tags: ['analog-sensing', 'signals', 'scaling']
    },

    // ── Ranges: scaling versus calibration ────────────────
    {
        type: 'gotcha',
        id: 'scaling-vs-calibration-trim',
        prompt: 'A 0&ndash;250 psi transmitter reads a touch high against a reference gauge at one known pressure. Here is the point config. What is the right move?',
        snippet: '<pre class="quiz-snippet">nameplate: 0-250 psi\n           4-20 mA\nscale:     4 mA  ->   0 psi\n           20 mA -> 250 psi\nsymptom:   reads a touch high\n           at one known point</pre>',
        choices: [
            { id: 'a', text: 'Leave the scale alone and apply a calibration trim against the reference.', correct: true },
            { id: 'b', text: 'Change the range max in the software until the graphic matches the gauge.' },
            { id: 'c', text: 'Swap the input to 0–10 V so that the scaling arithmetic comes out cleaner.' },
            { id: 'd', text: 'Treat it as a span mismatch and rescale both endpoints by the same factor.' }
        ],
        explain: 'Scaling is the line; calibration is a nudge to it. The endpoints already copy the nameplate, so this is not a range problem, and moving them would break the promise for every other reading just to hide an error at one. A span mismatch looks different: a suspiciously round factor like 2× at every point. A small error at one known point is a trim against a reference.',
        learnMore: { href: '/education/analog-sensing.html#ranges-scaling', label: 'Analog Sensing — ranges and scaling' },
        tags: ['analog-sensing', 'signals', 'scaling', 'calibration']
    },

    // ── Live zero: the 2-10 V variant ─────────────────────
    {
        type: 'mcq',
        id: 'two-ten-volt-live-zero',
        prompt: 'A point is wired as <strong>2&ndash;10 V</strong> rather than 0&ndash;10 V. A raw reading of 0 V arrives at the input. How does that compare with 0 V on a 0&ndash;10 V point?',
        choices: [
            { id: 'a', text: 'It means the same thing: 0 V is range-min on either signal and looks like a valid low.' },
            { id: 'b', text: 'It is below the 2 V floor, so it can only be a fault, as 0 mA is on a 4–20 mA point.', correct: true },
            { id: 'c', text: 'It is the legitimate range-min, and 2 V simply marks where the point starts to move.' },
            { id: 'd', text: 'It is worse, since a voltage input cannot show a broken wire at all.' }
        ],
        explain: 'A 2–10 V signal is the voltage version of a live zero: the bottom of the range is a real 2 V, so the space below it is somewhere no genuine measurement can land. That moves "broken" out of the legal range, exactly as 4 mA does for a current loop. A plain 0–10 V input has no such space, so there 0 V stays ambiguous.',
        learnMore: { href: '/education/analog-sensing.html#live-zero', label: 'Analog Sensing — live zero' },
        tags: ['analog-sensing', 'signals', 'live-zero']
    },

    // ── Railed: a signal above range max ──────────────────
    {
        type: 'mcq',
        id: 'above-range-max-signal',
        prompt: 'A 4&ndash;20 mA point is scaled 0&ndash;250 psi. Its raw signal reads <strong>22 mA</strong>, which an unclamped graphic scales to 281.25 psi (1939 kPa). How should that be read?',
        choices: [
            { id: 'a', text: 'As a real pressure above range max, since the transmitter keeps tracking past 20 mA.' },
            { id: 'b', text: 'As the same fault as 0 mA, since either extreme of the loop means a dead wire.' },
            { id: 'c', text: 'As a calibration error, fixed by trimming the zero against a reference gauge.' },
            { id: 'd', text: 'As railed or faulted, not data: past 20 mA is where no real measurement lives.', correct: true }
        ],
        explain: 'Above 20 mA is the mirror image of the live-zero space: a real transmitter saturates just above full scale, so a reading out there is not a trustworthy measurement. Treat it as railed or faulted, and at best a ceiling that says the truth is at least range max. It is not the same story as 0 mA, which points at a dead loop, and a zero trim cannot cure it.',
        learnMore: { href: '/education/analog-sensing.html#railed', label: 'Analog Sensing — railed signals' },
        tags: ['analog-sensing', 'signals', 'railed', 'failure-modes']
    },

    // ── Railed: the price of too much headroom ────────────
    {
        type: 'numeric',
        id: 'full-scale-error-ratio',
        prompt: 'Two duct-static transducers carry the same accuracy spec, written as a percent <em>of full scale</em>. One is ranged 0&ndash;2.5 in. w.c. (0&ndash;625 Pa), the other 0&ndash;10 in. w.c. (0&ndash;2500 Pa), and both read a duct holding <strong>1.5 in. w.c.</strong> (375 Pa). At that reading, the 0&ndash;10 unit\'s allowed error is how many times the 0&ndash;2.5 unit\'s?',
        answer: 4,
        tolerance: 0.1,
        unit: 'times',
        explain: 'A percent of full scale is a fixed band sized by the range max, not by the reading: the same percent of 10 is <code>10 / 2.5 = <strong>4</strong></code> times the band it makes of 2.5, wherever the duct sits. Both units read the same 1.5 in. w.c. (375 Pa), so the 0–10 unit\'s band is four times as large a share of that reading too. An answer of 1 takes "same spec" to mean "same accuracy", which would hold only for a spec written as a percent of the reading. That is the cost of the too-generous range: normal operation sits in the bottom sixth of the 0–10 scale, where a full-scale band becomes a large fraction of the reading.',
        learnMore: { href: '/education/analog-sensing.html#railed', label: 'Analog Sensing — railed signals' },
        tags: ['analog-sensing', 'signals', 'railed', 'range-selection']
    }
];
