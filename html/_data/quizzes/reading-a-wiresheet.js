// Question bank for the Reading a Wiresheet quiz, exposed to Nunjucks
// as `quizzes['reading-a-wiresheet']`. Lives in _data/ so two consumers
// read one source: the page's inline JS (mounts the engine in the
// browser) and the FAQPage JSON-LD emitter in head.njk (indexable Q&A
// for search).
//
// Schema lives in html/scripts/quiz-engine.js's header. `id`s are
// kebab-case and stable across edits — they namespace the
// cf_quiz_reading-a-wiresheet_* localStorage keys. Pairs with the
// Reading a Wiresheet lesson; learnMore hrefs deep-link its <h2>
// anchors.
//
// SCOPE (owner-decided split): this bank stays CONCEPT + METHOD level
// — first moves, trace-order reasoning, feedback/scan observation,
// idiom identification, one LIGHT one-lie gotcha. The intentionally
// hard multi-block trace programs belong to the dedicated "Wiresheet
// Traces" practice DRILL that ships right after this lesson — do NOT
// add them here. (A second gotcha, the grey branch, came in when the
// bank grew. It is a reading habit and traces nothing, so it sits on
// this side of the split. That call was the assistant's and is not
// part of the owner's decision.)
//
// The bank is deliberately larger than the page's defaultCount (10):
// the engine samples an overflowing bank, so each run draws a
// different subset, kept in bank order (buildQueue() in
// quiz-engine.js). Coverage tracks the lesson's sections — working
// backward (the first move, which leg the trace follows, the two ways
// a block lies, where checkout ends and a trace begins), what the
// scan means for what you see, idiom recognition (naming a cluster,
// and the trace order a named mode switch sets), the worked trace's
// reading habits (grey is not dead, symptoms that reverse with the
// weather) and its one-lie gotcha, and the break-one-yourself lesson
// that the lie can be a constant. That last one is a numeric computed
// on the worked sheet's own figures, never on the editor's example,
// so it deep-links #raw-try-it for the idea alone. The bank-order
// placement is deliberate: the config-lie true/false and the
// reversing-symptoms question sit ABOVE the low-limit gotcha, whose
// explanation would otherwise answer them. Sheet values stay bare
// numbers, as on a live sheet; a temperature written in °F in prose
// carries a static metric parenthetical per the rounding policy.

module.exports = [
    // ── Work backward from the wrong output ────────────────
    {
        type: 'mcq',
        id: 'raw-first-move',
        prompt: 'You are called to a unit you have never seen: the heat will not run, and the wiresheet on the controller is live in front of you. What is the fastest first move?',
        choices: [
            { id: 'a', text: 'Start at the inputs on the left and verify each block forward, in the order the sheet evaluates.' },
            { id: 'b', text: 'Find the heat output on the sheet and step upstream from it, one wire at a time.', correct: true },
            { id: 'c', text: 'Reboot the controller and see if the fault clears.' },
            { id: 'd', text: 'Force the heat output ON to confirm the equipment works, then read the sheet.' }
        ],
        explain: 'A broken sheet is still mostly healthy — one block is lying and the rest are doing their jobs. Reading forward from the inputs inspects the whole healthy majority before touching the fault; starting at the wrong output and tracing upstream prunes everything that is not on the fault path. Forward is how you learn a sheet; backward is how you fix one. (Forcing the output has its place as an experiment — but as a first move it proves the equipment, not the logic, and an undisciplined force on an occupied building is its own hazard.)',
        learnMore: { href: '/education/reading-a-wiresheet.html#raw-backward', label: 'Reading a Wiresheet — work backward' },
        tags: ['reading-a-wiresheet', 'logic', 'method']
    },
    {
        type: 'mcq',
        id: 'raw-false-leg',
        prompt: 'Tracing backward from an OFF heat output, you reach the gate AND. Its permit leg reads TRUE; its call leg reads FALSE. Where does the trace go next?',
        choices: [
            { id: 'a', text: 'Up the permit leg — verify every proof in the permissive chain individually.' },
            { id: 'b', text: 'Up the FALSE call leg — the TRUE permit leg clears its whole chain in one look.', correct: true },
            { id: 'c', text: 'Back to the physical inputs on the left, to rule out the sensors before any logic.' },
            { id: 'd', text: 'Up both legs in parallel, so neither side of the gate goes unchecked.' }
        ],
        explain: 'The AND is honest — given TRUE and FALSE, FALSE is the right output — so the fault is upstream of one of its legs. A TRUE leg makes sense, which retires the entire subtree that built it: the permissive chain is cleared without being walked. The FALSE leg is the one that fails to match what the sequence needs (there is a call for heat), so the trace follows it. Backward tracing is a pruning strategy — the sheet gets smaller at every hop.',
        learnMore: { href: '/education/reading-a-wiresheet.html#raw-worked', label: 'Reading a Wiresheet — the worked trace' },
        tags: ['reading-a-wiresheet', 'logic', 'trace-order']
    },
    {
        type: 'tf',
        id: 'raw-lie-is-config',
        prompt: 'When a backward trace corners the block that is lying, the usual culprit is how the block was configured, not broken math inside it.',
        answer: true,
        explain: 'True — broken math is the rare way a block lies; blocks compute what they are told with total reliability. The common way is the wrong sentence configured into it: a comparator pointed the wrong direction, a missing inversion, a constant somebody typed wrong, a swapped pair of wires. A block like that answers its own question faithfully, forever, which is why the hop question asks what the sequence needs the output to say, not merely what the block\'s label computes.',
        learnMore: { href: '/education/reading-a-wiresheet.html#raw-backward', label: 'Reading a Wiresheet — two ways a block lies' },
        tags: ['reading-a-wiresheet', 'logic', 'method']
    },

    // ── What the scan means for what you see ───────────────
    {
        type: 'mcq',
        id: 'raw-latch-s-false',
        prompt: 'A live sheet shows an SR latch with Q reading TRUE while its S input reads FALSE. Is the latch broken?',
        choices: [
            { id: 'a', text: 'Yes — the output is on with nothing turning it on, so the latch has stuck.' },
            { id: 'b', text: 'No — Q is state; S only needed to be TRUE once, possibly thousands of scans ago.', correct: true },
            { id: 'c', text: 'Yes — on a healthy latch Q follows S, so a TRUE Q over a FALSE S has to be a fault.' },
            { id: 'd', text: 'Only if R is also FALSE — then nothing would be holding Q on.' }
        ],
        explain: 'A latch remembering is the idiom working, not a fault. Q is state, held across scans; S is a momentary cause that may be long gone. At a stateful block the hop question shifts tense: not "given these inputs, is this output right?" but "given these inputs and a legitimate past, is it right?" — so you ask what could have fired S, not just what S says now. A latched trip whose cause has cleared looks exactly like this, on purpose, until someone resets it.',
        learnMore: { href: '/education/reading-a-wiresheet.html#raw-scan', label: 'Reading a Wiresheet — feedback and state' },
        tags: ['reading-a-wiresheet', 'logic', 'feedback']
    },
    {
        type: 'numeric',
        id: 'raw-feedback-scans',
        prompt: 'On a sheet with a feedback loop — a wire carrying a block\'s output back into its own chain — the value on that feedback wire is how many scans old?',
        answer: 1,
        tolerance: 0,
        unit: 'scan(s)',
        inputmode: 'numeric',
        explain: 'Exactly one. The controller evaluates blocks in dependency order within each scan, and a wire that loops back cannot be fresh and be an input at the same time — so it carries the previous scan\'s value, one scan stale, by design. That one-scan memory is why a latch can hold, why a loop resolves instead of chasing itself, and why a feedback wire\'s display can legitimately disagree with the value you would compute from this scan\'s inputs.',
        learnMore: { href: '/education/reading-a-wiresheet.html#raw-scan', label: 'Reading a Wiresheet — the scan, observed' },
        tags: ['reading-a-wiresheet', 'logic', 'scan']
    },
    {
        type: 'tf',
        id: 'raw-values-crawl',
        prompt: 'On a live wiresheet you can watch a signal work its way across the sheet — the comparator updates, then the AND a moment later, then the output.',
        answer: false,
        explain: 'False — a whole combinational chain settles within one scan, in dependency order, and the controller scans far faster than the display repaints. Live values move together between paints; you never see a value in flight. The diagnostic corollary: a chain that disagrees with itself — TRUE and TRUE into an AND showing FALSE — is not propagation delay, because there is none to see. That block is your NO.',
        learnMore: { href: '/education/reading-a-wiresheet.html#raw-scan', label: 'Reading a Wiresheet — values move together' },
        tags: ['reading-a-wiresheet', 'logic', 'scan']
    },
    {
        type: 'mcq',
        id: 'raw-force-ripple',
        prompt: 'You suspect a fault somewhere between a temperature input and the heat output, several blocks deep. What is the fastest experiment a live sheet offers?',
        choices: [
            { id: 'a', text: 'Swap the temperature sensor for a known-good one and watch the sheet for a change.' },
            { id: 'b', text: 'Force the temperature input to a value that should demand heat and watch the ripple.', correct: true },
            { id: 'c', text: 'Wait for the space to drift to a value that exercises the logic naturally.' },
            { id: 'd', text: 'Download a fresh copy of the program and see whether the fault goes away.' }
        ],
        explain: 'Because the whole sheet settles every scan, a forced input ripples through everything downstream before the next repaint — comparators, latch, gate, and output all answer at once. A yes moves the fault upstream of your force; a no keeps it downstream — a binary search that converges in a few forces. The discipline that keeps it safe is commissioning\'s override rulebook: log every force, clear every force. A forgotten force is a live hazard wearing a disguise.',
        learnMore: { href: '/education/reading-a-wiresheet.html#raw-scan', label: 'Reading a Wiresheet — forcing an input' },
        tags: ['reading-a-wiresheet', 'logic', 'method']
    },
    {
        type: 'tf',
        id: 'raw-commissioning-boundary',
        prompt: 'Point-to-point checkout and live-wiresheet troubleshooting are the same activity under two names.',
        answer: false,
        explain: 'False — they answer different questions. Commissioning proves a CORRECT program was installed: point-to-point checkout walks every physical point against the sequence, with override discipline and a signed record. Troubleshooting a live sheet assumes the install and asks which block is lying now. They share tools — forces, live values, the sequence of operations — but checkout is systematic proof over every point, and a trace is targeted pursuit of one fault. Knowing which job you are doing tells you whether to walk everything or prune everything.',
        learnMore: { href: '/education/reading-a-wiresheet.html#raw-backward', label: 'Reading a Wiresheet — the boundary' },
        tags: ['reading-a-wiresheet', 'logic', 'commissioning']
    },

    // ── Idiom recognition ──────────────────────────────────
    {
        type: 'mcq',
        id: 'raw-idiom-reset-chain',
        prompt: 'An unfamiliar sheet shows the outdoor-air temperature feeding a MULTIPLY with a negative constant, then an ADD, then a LIMIT clamped between two values, and out to a hot-water setpoint. What are you looking at?',
        choices: [
            { id: 'a', text: 'A band-edge cluster — math blocks building the deadband edges around a setpoint.' },
            { id: 'b', text: 'A reset chain — a setpoint computed from a condition: y = mx + b with a clamp.', correct: true },
            { id: 'c', text: 'A mode switch — a boolean picking which of two setpoints flows on to the output.' },
            { id: 'd', text: 'A proof window — a patience timer on a start, alarming only when a failure outlasts it.' }
        ],
        explain: 'MUL → ADD → LIMIT fed by a condition is the reset chain: the multiply is the slope, the add is the intercept, and the limit clamps the line to a sane band — a hot-water setpoint that slides down as the day warms. Recognize it and the trace collapses: if the setpoint looks wrong, check the input, the two constants, and the clamp values — four numbers, not four blocks of mystery. A setpoint that appears typed-in but keeps moving is almost always one of these.',
        learnMore: { href: '/education/reading-a-wiresheet.html#raw-idioms', label: 'Reading a Wiresheet — idiom recognition' },
        tags: ['reading-a-wiresheet', 'logic', 'idiom']
    },
    {
        type: 'mcq',
        id: 'raw-idiom-band-edge',
        prompt: 'On an unfamiliar sheet you find: an ADD and a SUBTRACT building setpoint-plus and setpoint-minus values, a greater-than and a less-than comparing the space temperature against them, and an SR latch fed by both comparators. What are you looking at?',
        choices: [
            { id: 'a', text: 'A reset chain — an ADD and a SUBTRACT computing a setpoint from a condition.' },
            { id: 'b', text: 'A band-edge cluster — a thermostat that switches once per crossing instead of chattering.', correct: true },
            { id: 'c', text: 'A permissive chain — two comparator proofs that must both be TRUE to make a run permit.' },
            { id: 'd', text: 'A proof window — a fail-to-start alarm, latched once a failure outlasts its timer.' }
        ],
        explain: 'SP ± DB → GT/LT → SR latch is the band-edge cluster: math builds the two edges, the comparators watch them, and the latch holds between crossings — hysteresis built from stock blocks. Naming it collapses five blocks into one word, and the word tells you what every pin should be doing: set fires past one edge, reset past the other, and anything else is your NO. Reading idioms first means the trace hops between patterns, not between blocks.',
        learnMore: { href: '/education/reading-a-wiresheet.html#raw-idioms', label: 'Reading a Wiresheet — idiom recognition' },
        tags: ['reading-a-wiresheet', 'logic', 'idiom']
    },
    {
        type: 'mcq',
        id: 'raw-idiom-mode-select',
        prompt: 'A space is holding its unoccupied setpoint in the middle of an occupied day. Tracing backward, you reach a mode switch: a mode bit feeding a SELECT that picks between an occupied and an unoccupied value, and the SELECT is passing the unoccupied one. Which input do you follow next?',
        choices: [
            { id: 'a', text: 'The occupied value — it is the number that should be flowing on.' },
            { id: 'b', text: 'The unoccupied value — it is the number reaching the output.' },
            { id: 'c', text: 'The mode bit — it decides which of the two values flows onward.', correct: true },
            { id: 'd', text: 'Both values — check each one against the sequence, then the bit.' }
        ],
        explain: 'Trace the selector bit before either value. A SELECT passes whichever value its bit picks, so while the bit says unoccupied, the occupied number could be perfect and still never reach the output — checking either value first inspects a candidate, not the cause. If the bit does read unoccupied, the SELECT is honest and the question moves upstream to whatever drives the bit. Inside a recognized idiom you already know what every pin should be doing; the interesting hop is the seam.',
        learnMore: { href: '/education/reading-a-wiresheet.html#raw-idioms', label: 'Reading a Wiresheet — the mode switch' },
        tags: ['reading-a-wiresheet', 'logic', 'idiom', 'trace-order']
    },

    // ── Reading habits from the worked trace ───────────────
    {
        type: 'gotcha',
        id: 'raw-gotcha-grey-branch',
        prompt: 'Partway through a backward trace from a heat output that will not run, a colleague points at the freeze-trip lamp branch — a NOT off the freeze stat driving a trip lamp, grey from the NOT onward: "There\'s your dead branch." It reads as below. Is it the fault?',
        snippet: '<pre class="quiz-snippet">FRZ STAT (NC BI):  OK\nNOT (output):      FALSE\nTRIP LAMP (BO):    OFF\nwire to HEAT:      none</pre>',
        choices: [
            { id: 'a', text: 'Yes — grey means no signal, so the branch has lost a wire somewhere.' },
            { id: 'b', text: 'No — grey only means FALSE, and nothing on it reaches the heat output.', correct: true },
            { id: 'c', text: 'Yes — the NOT should pass the freeze stat\'s OK straight through to the lamp.' },
            { id: 'd', text: 'No — the lamp is honest, but clear the branch before the heat path.' }
        ],
        explain: 'Grey only means FALSE, and FALSE is exactly what a healthy trip lamp shows: the freeze stat reads OK, the NOT turns that into "not tripped", and the lamp is honestly off. More to the point, nothing on the branch reaches the heat output, so the backward trace owes it nothing however suspicious it looks. A NOT that passed OK straight through would light the trip lamp with the freeze stat reading OK; and stopping to clear the branch spends a glance on something that, for this trace, does not exist.',
        learnMore: { href: '/education/reading-a-wiresheet.html#raw-worked', label: 'Reading a Wiresheet — what the trace never touched' },
        tags: ['reading-a-wiresheet', 'logic', 'trace']
    },
    {
        type: 'mcq',
        id: 'raw-reversing-symptoms',
        prompt: 'An air handler\'s program went in this fall. On the first real cold morning the heat will not come on — and the occupants mention that on a mild afternoon last week the same unit ran away hot. Before you open the sheet, what does that pair of symptoms most suggest?',
        choices: [
            { id: 'a', text: 'A failed heat output — the equipment no longer follows its command.' },
            { id: 'b', text: 'A forgotten force — an input someone overrode and never cleared.' },
            { id: 'c', text: 'Feedback lag — a latch acting on a value that is one scan stale.' },
            { id: 'd', text: 'A backwards comparison — a comparator that tests the opposite way.', correct: true }
        ],
        explain: 'Symptoms that reverse with conditions smell like a backwards comparison: an inverted test flips the whole sequence\'s sense with the weather. The worked sheet\'s A > B set leg is the pattern — it blocks heat on a cold morning and would have run it away hot on a mild afternoon, because S fires anywhere above the 67 edge, and past 69, where R finally objects, the set-dominant latch lets S win. A failed output or a forgotten force each fails one way whatever the weather, and a feedback wire\'s one-scan lag is by design: it inverts nothing.',
        learnMore: { href: '/education/reading-a-wiresheet.html#raw-worked', label: 'Reading a Wiresheet — symptoms that reverse' },
        tags: ['reading-a-wiresheet', 'logic', 'method']
    },

    // ── Break one yourself: the constant that lies ─────────
    {
        type: 'numeric',
        id: 'raw-constant-lie-edge',
        prompt: 'The worked sheet\'s band-edge cluster builds its lower edge with a SUBTRACT: the setpoint constant minus the deadband constant, DB — the amount subtracted from and added to the setpoint to make the two edges, not the full gap between them. With SP 68 and DB 1 that edge is 67. The set-leg comparator has been corrected to A &lt; B, and then somebody types 5 into DB. What is the lower edge now — the value the space must fall below before the set leg calls for heat? Answer in the sheet\'s units (°F).',
        answer: 63,
        tolerance: 0,
        unit: '°F',
        inputmode: 'numeric',
        explain: '68 − 5 = 63. A space at 65 °F (18.3 °C) now sits inside the band, above the 63 °F (17.2 °C) lower edge, so the corrected set leg honestly answers FALSE — and once the latch has released, no heat call sets again on a space that cool. Trace that quiet heat backward and every block is honest — the gate, the latch, the comparator — until the lie retreats all the way to a number somebody typed. Faults don\'t always live in the logic; sometimes the block that\'s lying is a constant.',
        learnMore: { href: '/education/reading-a-wiresheet.html#raw-try-it', label: 'Reading a Wiresheet — break one yourself' },
        tags: ['reading-a-wiresheet', 'logic', 'trace']
    },

    // ── One LIGHT trace gotcha ─────────────────────────────
    {
        type: 'gotcha',
        id: 'raw-gotcha-low-limit',
        prompt: 'A mixed-air low-limit should trip when the mixed-air temperature falls below 45 °F (7.2 °C). The live sheet reads as below — and the unit is tripped on a healthy 55 °F (12.8 °C) morning. Which block is lying?',
        snippet: '<pre class="quiz-snippet">MA TEMP (analog in):   55\nLIMIT SP (constant):   45\ncomparator  A > B:     TRUE\nLOW LIMIT TRIP (BO):   ON</pre>',
        choices: [
            { id: 'a', text: 'The analog input — the unit is tripped, so the 55 must be a bad reading.' },
            { id: 'b', text: 'The comparator — its arithmetic is honest, but the low-limit needs A < B.', correct: true },
            { id: 'c', text: 'The binary output — it should not repeat a TRUE input while the air is warm.' },
            { id: 'd', text: 'Nothing — every value on the sheet is honest arithmetic, so the sheet is correct.' }
        ],
        explain: 'Walk it backward: the BO honestly repeats its TRUE input; the comparator honestly computes 55 > 45 = TRUE. The first hop where an output stops matching what the sequence needs is the comparator — a low-limit must answer "has the temperature fallen BELOW the limit?", which is A < B. Someone configured a greater-than where a less-than belongs, so the trip is on whenever the air is comfortably warm and would clear in a freeze — the exact backwards behavior a swapped comparison always produces. The config is the lie; the arithmetic never was.',
        learnMore: { href: '/education/reading-a-wiresheet.html#raw-worked', label: 'Reading a Wiresheet — cornering a config lie' },
        tags: ['reading-a-wiresheet', 'logic', 'trace']
    }
];
