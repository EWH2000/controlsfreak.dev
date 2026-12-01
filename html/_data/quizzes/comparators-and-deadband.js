// Question bank for the Comparators & Deadband quiz, exposed to
// Nunjucks as `quizzes['comparators-and-deadband']`. Lives in _data/
// so two consumers read one source: the page's inline JS (mounts the
// engine in the browser) and the FAQPage JSON-LD emitter in head.njk
// (indexable Q&A for search).
//
// Schema lives in html/scripts/quiz-engine.js's header. `id`s are
// kebab-case and stable across edits — they namespace the
// cf_quiz_comparators-and-deadband_* localStorage keys. Pairs with the
// Comparators & Deadband lesson; learnMore hrefs deep-link its <h2>
// anchors. Metric parentheticals are static text (the units walker
// doesn't reach engine-painted DOM) and follow the displayed-operand
// rounding policy.
//
// The bank is deliberately larger than the page's defaultCount (10):
// the engine samples an overflowing bank, so each run draws a
// different subset (buildQueue() in quiz-engine.js), shown in bank
// order under the page's sequential default. Coverage tracks the
// lesson's sections — the comparator family, chatter, building the
// deadband (the band-edge math, the latch's memory between the lines,
// the lesson sheet's DB constant being half the band, direct and
// reverse action and where a rewired heating stat lets go, how wide
// to draw the band, and the PID loop modulating equipment gets
// instead), which sense a band's numbers carry (centered or
// one-sided edges, and the several meanings of "differential"), and
// the walk through the band. "Deadband" in this
// bank always means the gap between one switched output's set and
// reset lines, and a question says so where another reading could
// intrude. The conventions questions deep-link #which-sense, a
// paragraph id inside "Building the deadband" rather than a subhead,
// so their learnMore label names that section.

module.exports = [
    // ── The comparator family ──────────────────────────────
    {
        type: 'mcq',
        id: 'cdb-which-comparator',
        prompt: 'The sequence reads: <em>trip low-limit protection when the mixed-air temperature falls below 38 °F (3.3 °C).</em> Which comparator is that sentence?',
        choices: [
            { id: 'a', text: 'A > B — TRUE above the line.' },
            { id: 'b', text: 'A < B — TRUE below the line.', correct: true },
            { id: 'c', text: 'A = B — equal within a tolerance.' },
            { id: 'd', text: 'A ≠ B — TRUE whenever the values differ.' }
        ],
        explain: '"Falls below" is a less-than: mixed-air temperature into A, the 38 °F (3.3 °C) limit into B, and A < B goes TRUE on the cold side of the line. Direction is the part of a comparator that deserves your attention — which side of the threshold reads TRUE — because on a measured value the boundary case itself is a knife-edge that never matters.',
        learnMore: { href: '/education/comparators-and-deadband.html#comparators', label: 'Comparators & Deadband — The comparator family' },
        tags: ['comparators-and-deadband', 'logic', 'comparators']
    },
    {
        type: 'tf',
        id: 'cdb-eq-on-analog',
        prompt: 'An EQ (A = B) comparator is a dependable way to detect a space temperature reaching exactly 72.0 °F (22.2 °C).',
        answer: false,
        explain: 'False. A measured value is a float that never holds still, and computed decimals rarely match bit-for-bit — a value can display 72.0 while being 71.999999 underneath. That is why the Function-Block Editor\'s EQ tests "within a tiny tolerance" rather than exact equality, and production palettes do the same. Even then, equality on a moving measurement is true for a scan or two while the value passes through. Save EQ for genuinely discrete values — mode numbers, stage counts.',
        learnMore: { href: '/education/comparators-and-deadband.html#comparators', label: 'Comparators & Deadband — The comparator family' },
        tags: ['comparators-and-deadband', 'logic', 'comparators']
    },
    {
        type: 'tf',
        id: 'cdb-gt-vs-ge',
        prompt: 'On a measured analog value like a space temperature, swapping A > B for A ≥ B changes the behavior in a way you would notice in the field.',
        answer: false,
        explain: 'False. The two differ in exactly one case — the values precisely equal — and on a continuously varying measurement that case is one value out of a continuum, gone by the next scan. Nothing observable changes. What does matter is the comparison\'s direction and where the line sits; that is where a review of the sheet should spend its time.',
        learnMore: { href: '/education/comparators-and-deadband.html#comparators', label: 'Comparators & Deadband — The comparator family' },
        tags: ['comparators-and-deadband', 'logic', 'comparators']
    },

    // ── Chatter ────────────────────────────────────────────
    {
        type: 'mcq',
        id: 'cdb-chatter-mechanism',
        prompt: 'A cooling call is a single comparator: space temperature > setpoint. The space has settled right at the setpoint. Why does the output flip on and off, over and over?',
        choices: [
            { id: 'a', text: 'The comparator block is faulty and needs replacing — a healthy one would hold steady at setpoint.' },
            { id: 'b', text: 'Sensor noise jitters the value back and forth across the line, and each scan re-answers the question.', correct: true },
            { id: 'c', text: 'The setpoint constant is drifting, so the line keeps moving under a settled space temperature.' },
            { id: 'd', text: 'The comparator should have been A ≥ B instead of A > B, so the boundary would be included.' }
        ],
        explain: 'The comparator is doing its job: every scan — several times a second — it re-asks "above the line?", and a value riding the line with a few tenths of noise keeps changing the answer. The trap is structural — a controlled variable spends its life near its setpoint, so a single threshold at the setpoint guarantees the value hovers exactly where the comparison is least stable. The fix is a deadband, not a different comparator.',
        learnMore: { href: '/education/comparators-and-deadband.html#chatter', label: 'Comparators & Deadband — Chatter' },
        tags: ['comparators-and-deadband', 'logic', 'chatter']
    },
    {
        type: 'mcq',
        id: 'cdb-band-too-narrow',
        prompt: 'A tech tightens a compressor stage\'s deadband to 0.2 °F (0.1 °C) "for accuracy." What shows up next?',
        choices: [
            { id: 'a', text: 'Nothing — a narrower band is strictly more accurate, so the space just holds closer to setpoint.' },
            { id: 'b', text: 'Short-cycling: the band is now inside the sensor noise, so the compressor starts and stops constantly.', correct: true },
            { id: 'c', text: 'The space temperature drifts further from setpoint, and the occupants ride a wider swing.' },
            { id: 'd', text: 'The comparators stop evaluating once set and reset sit that close together.' }
        ],
        explain: 'A band narrower than the noise riding the signal is barely a band at all — set and reset sit close enough that ordinary jitter and the space\'s natural swing walk the value across both lines continuously. A compressor rated for a handful of starts an hour gets asked for far more, and every start is inrush current, contactor arcing, and an oil-return cycle that never completes. The anti-short-cycle timer will fight back, but a sequence that leans on the safety timer to clean up its own chatter has a bug in it.',
        learnMore: { href: '/education/comparators-and-deadband.html#chatter', label: 'Comparators & Deadband — Chatter' },
        tags: ['comparators-and-deadband', 'logic', 'chatter', 'short-cycling']
    },

    // ── Building the deadband ──────────────────────────────
    {
        type: 'numeric',
        id: 'cdb-band-edge-set-point',
        prompt: 'A cooling thermostat is built set/reset style around a 72 °F (22.2 °C) setpoint with a 2 °F (1.2 °C) band centered on it — half above, half below. Where is the set line — the temperature the space must rise above before the cooling call latches ON? Enter the answer in °F.',
        answer: 73,
        tolerance: 0,
        unit: '°F',
        explain: 'Half of the 2 °F (1.2 °C) band sits each side of setpoint: set at 72 + 1 = 73 °F, reset at 72 − 1 = 71 °F (in °C: 22.2 + 0.6 = 22.8, and 22.2 − 0.6 = 21.6). Cooling latches on above 73 °F, holds straight through the band, and releases only below 71 °F. The 2 °F between the two lines is the deadband — the space the latch\'s memory covers.',
        learnMore: { href: '/education/comparators-and-deadband.html#deadband', label: 'Comparators & Deadband — Building the deadband' },
        tags: ['comparators-and-deadband', 'logic', 'deadband']
    },
    {
        type: 'mcq',
        id: 'cdb-inside-band-memory',
        prompt: 'In the deadband thermostat (set above SP + ½ band, reset below SP − ½ band), the space temperature is sitting between the two lines. Both comparators read FALSE. Why doesn\'t the cooling call drop?',
        choices: [
            { id: 'a', text: 'The comparators\' outputs are ignored while the temperature is inside the band.' },
            { id: 'b', text: 'An SR latch that is neither being set nor reset holds its last state.', correct: true },
            { id: 'c', text: 'The greater-than block keeps outputting TRUE until the less-than fires.' },
            { id: 'd', text: 'The binary output holds the value on its own.' }
        ],
        explain: 'Between the lines, neither S nor R is true — and a latch with both inputs FALSE holds wherever it was. That hold is the whole trick: plain comparators can only answer "right now," so the "stay put" between the edges has to come from the one boolean block with memory. If the call was on when the space entered the band, it stays on until the reset line fires; if it was off, it stays off until the set line fires.',
        learnMore: { href: '/education/comparators-and-deadband.html#deadband', label: 'Comparators & Deadband — Building the deadband' },
        tags: ['comparators-and-deadband', 'logic', 'deadband', 'latch']
    },
    {
        type: 'gotcha',
        id: 'cdb-db-constant-is-half',
        prompt: 'A start-up note says the cooling stat below "holds the space within a 1 °F (0.6 °C) deadband." Reading the sheet itself, how wide is that deadband — the gap between the set line and the reset line? (Read the sheet\'s plain numbers as °F.)',
        snippet: '<pre class="quiz-snippet">SP const           74\nDB const            1\nTEMP &gt; SP + DB  ──→  S\nTEMP &lt; SP − DB  ──→  R\nlatch Q         ──→  COOL</pre>',
        choices: [
            { id: 'a', text: '1 °F (0.6 °C): the DB constant names the full band.' },
            { id: 'b', text: '1 °F (0.6 °C): the setpoint is one edge of the band.' },
            { id: 'c', text: '2 °F (1.2 °C): DB is applied once up and once down.', correct: true },
            { id: 'd', text: 'No telling: vendors split on full versus half width.' }
        ],
        explain: 'Read the edges, not the label. The sheet applies the DB constant twice — the latch sets above SP + DB, 1 °F (0.6 °C) over the 74 °F (23.3 °C) setpoint, and resets below SP − DB, 1 °F (0.6 °C) under it — so the space swings 2 °F (1.2 °C) from set to reset, the setpoint sits in the middle, and the constant is <em>half</em> the band. Vendors really do split on whether a deadband parameter means the full width or the half, which is exactly why a sheet that builds its edges in the open settles the question: the two values the output switches at are right there to read. The start-up note took the label for the width.',
        learnMore: { href: '/education/comparators-and-deadband.html#deadband', label: 'Comparators & Deadband — Building the deadband' },
        tags: ['comparators-and-deadband', 'logic', 'deadband', 'vendor-conventions']
    },
    {
        type: 'mcq',
        id: 'cdb-reverse-acting',
        prompt: 'A thermostat\'s output rises when the measured temperature falls below the band and drops when it climbs above. What is that called?',
        choices: [
            { id: 'a', text: 'Direct-acting — the output follows the measurement up, as a cooling call does.' },
            { id: 'b', text: 'Reverse-acting — the output rises as the measurement falls.', correct: true },
            { id: 'c', text: 'Fail-safe action — the output goes to a defined state when the circuit fails.' },
            { id: 'd', text: 'Proportional action — the output is proportional to the current error.' }
        ],
        explain: 'Output rising as the measurement falls is reverse-acting — heating. Output rising with the measurement is direct-acting — cooling. In the set/reset construction the difference is nothing but which comparator feeds S and which feeds R: under-temp sets a heating call, over-temp sets a cooling call. The comparators themselves never change.',
        learnMore: { href: '/education/comparators-and-deadband.html#deadband', label: 'Comparators & Deadband — Building the deadband' },
        tags: ['comparators-and-deadband', 'logic', 'deadband', 'direct-reverse']
    },
    {
        type: 'numeric',
        id: 'cdb-heating-release-line',
        prompt: 'Take the lesson\'s cooling stat — a 74 °F (23.3 °C) setpoint, a 1 °F (0.6 °C) DB constant, SP + DB feeding the greater-than and SP − DB the less-than — and swap the two wires into the latch, so the same blocks make a heating stat. The heating call is ON and the space is warming. Above what temperature does the call drop? Enter the answer in °F.',
        answer: 75,
        tolerance: 0,
        unit: '°F',
        explain: 'Swapping the wires moves neither line — the edges are still SP + DB above and SP − DB below. What changes is which comparator sets: under-temperature now fires S and starts the heating call, over-temperature fires R and drops it. So once on, the call holds through the setpoint and straight across the band, and drops only when the space climbs above 75 °F (23.9 °C), the setpoint plus the DB constant. The comparators never change; only which one sets and which one resets.',
        learnMore: { href: '/education/comparators-and-deadband.html#deadband', label: 'Comparators & Deadband — Building the deadband' },
        tags: ['comparators-and-deadband', 'logic', 'deadband', 'direct-reverse']
    },
    {
        type: 'mcq',
        id: 'cdb-band-too-wide',
        prompt: 'A room thermostat\'s deadband gets widened to 6 °F (3.4 °C) total to "protect the equipment." The equipment is certainly resting now. What is the cost?',
        choices: [
            { id: 'a', text: 'The sequence stops working entirely — a band that wide never lets the call latch on.' },
            { id: 'b', text: 'Comfort: the space free-floats across the whole band, and occupants ride the swing.', correct: true },
            { id: 'c', text: 'The comparators chatter more, because the temperature spends longer inside the band.' },
            { id: 'd', text: 'The latch loses its memory over a band that wide and drops the call mid-band.' }
        ],
        explain: 'Band width is a straight trade: narrow is tight comfort and busy equipment, wide is rested equipment and a swing the occupants ride. Six degrees centered on 72 °F puts the set line near 75 °F and the reset near 69 °F (22.2 ± 1.7 °C displayed-operand: 23.9 and 20.5 °C) — nobody\'s idea of comfort. Room stats usually land around 1–2 °F (0.6–1.2 °C) of total band; and the same trade repeats at plant scale in equipment staging\'s stage-up/stage-down gap.',
        learnMore: { href: '/education/comparators-and-deadband.html#deadband', label: 'Comparators & Deadband — Building the deadband' },
        tags: ['comparators-and-deadband', 'logic', 'deadband', 'comfort']
    },
    {
        type: 'mcq',
        id: 'cdb-modulating-gets-pid',
        prompt: 'A set/reset deadband — a set line, a reset line and a latch holding between them — suits equipment that only switches: run or don\'t. When the equipment can <em>modulate</em> instead, what is the cleanest way to hold the space at its setpoint?',
        choices: [
            { id: 'a', text: 'Keep the set/reset pair and narrow the band to the sensor noise.' },
            { id: 'b', text: 'Swap the built-out pair for a bundled deadband or hysteresis block.' },
            { id: 'c', text: 'Use one comparator at setpoint behind an anti-short-cycle timer.' },
            { id: 'd', text: 'Stop drawing lines and close a PID loop around the setpoint.', correct: true }
        ],
        explain: 'When the equipment can modulate, the cleanest answer is to stop drawing lines altogether and close a PID loop around the setpoint. A narrower band is still lines, and narrow means busy equipment; a bundled deadband or hysteresis block is the same two lines and a memory in one box, still a switched decision; and a single threshold leaning on the safety timer to clean up its chatter is a sequence with a bug in it. Lines and a latch are for decisions — run or don\'t.',
        learnMore: { href: '/education/comparators-and-deadband.html#deadband', label: 'Comparators & Deadband — Building the deadband' },
        tags: ['comparators-and-deadband', 'logic', 'deadband', 'pid']
    },

    // ── Which sense: reading a band's conventions ──────────
    {
        type: 'mcq',
        id: 'cdb-centered-or-one-sided',
        prompt: 'Two cooling sheets each carry a 74 °F (23.3 °C) setpoint and the same deadband constant — deadband here meaning the gap between the set and reset lines. One centers that band on the setpoint; the other hangs it entirely on one side. What differs between the two sheets?',
        choices: [
            { id: 'a', text: 'The edges: on the second, the setpoint is itself one of the lines.', correct: true },
            { id: 'b', text: 'Nothing: one constant puts the edges in the same place on both.' },
            { id: 'c', text: 'The latch: a band hung on one side needs no memory to hold.' },
            { id: 'd', text: 'The action: hanging the band on one side turns cooling to heating.' }
        ],
        explain: 'Same constant, different edges. Centered, the setpoint is the middle of the swing with an edge either side of it; hung on one side, the setpoint is one of the two values the output switches at. Either way there are still two lines with nothing true between them, so the latch\'s memory still does the holding — and the action comes from which comparator sets the latch, not from where the band sits. That is why the constant alone never tells you the edges: find the two values the output actually switches at, and take the convention from those.',
        learnMore: { href: '/education/comparators-and-deadband.html#which-sense', label: 'Comparators & Deadband — Building the deadband: which sense' },
        tags: ['comparators-and-deadband', 'logic', 'deadband', 'terminology']
    },
    {
        type: 'tf',
        id: 'cdb-differential-many-senses',
        prompt: 'In controls work, a value labeled <em>differential</em> most often means the gap between the value that turns an output on and the value that turns it off.',
        answer: false,
        explain: 'False — the word moves. A thermostat\'s differential is its deadband, the gap between set and reset; a mechanical switch\'s is the spread between the value that trips it and the one that lets it go; a zone\'s is the separation held between the heating and cooling setpoints. And most days it means none of those — just a difference between two measured quantities, like the differential pressure across a fan or a pump. Find the two values the number lives between and take the meaning from those, not from the label.',
        learnMore: { href: '/education/comparators-and-deadband.html#which-sense', label: 'Comparators & Deadband — Building the deadband: which sense' },
        tags: ['comparators-and-deadband', 'logic', 'deadband', 'terminology']
    },

    // ── Walk the band yourself ─────────────────────────────
    {
        type: 'gotcha',
        id: 'cdb-swapped-latch-not-a-bug',
        prompt: 'Reviewing a thermostat sheet, a tech flags a bug: "the latch is wired backwards — the under-temperature comparator hits SET and the over-temperature comparator hits RESET, the opposite of the cooling stat we just looked at." What\'s the verdict?',
        snippet: '<pre class="quiz-snippet">TEMP &gt; SP + DB  ──→  SR latch R (reset)\nTEMP &lt; SP − DB  ──→  SR latch S (set)\nSR latch Q      ──→  HEAT CALL (binary out)</pre>',
        choices: [
            { id: 'a', text: 'Confirmed bug — set must always come from the greater-than, as on the cooling stat.' },
            { id: 'b', text: 'Not a bug — Q drives a HEAT call, so cold sets it and warm resets it.', correct: true },
            { id: 'c', text: 'Both wires should feed S, and R should be a manual reset.' },
            { id: 'd', text: 'The comparators are swapped, not the latch wires.' }
        ],
        explain: 'Read the output before judging the latch. Q drives a HEAT call, so the space being cold is the reason to turn on — under-temperature is the set condition, over-temperature the reset. A "swapped-looking" S/R pair is simply what reverse action looks like in this construction; the Function-Block Editor\'s heating-thermostat example ships wired exactly this way, and it differs from the cooling example by nothing but those two wires. The bug hunt starts with "what does the output mean?", not with pattern-matching against the last sheet.',
        learnMore: { href: '/education/comparators-and-deadband.html#try-it', label: 'Comparators & Deadband — Walk the band yourself' },
        tags: ['comparators-and-deadband', 'logic', 'deadband', 'direct-reverse']
    }
];
