// Question bank for the Function Blocks quiz, exposed to Nunjucks as
// `quizzes['function-blocks']`. Lives in _data/ so two consumers read
// one source: the page's inline JS (mounts the engine in the browser)
// and the FAQPage JSON-LD emitter in head.njk (indexable Q&A for
// search).
//
// Schema lives in html/scripts/quiz-engine.js's header. `id`s are
// kebab-case and stable across edits — they namespace the
// cf_quiz_function-blocks_* localStorage keys. Pairs with the
// Function-Block Basics lesson; learnMore hrefs deep-link its <h2>
// anchors.
//
// The bank is deliberately larger than the page's defaultCount (10):
// the engine samples an overflowing bank, so each run draws a
// different subset (buildQueue() in quiz-engine.js), and the page's
// default sequential order keeps the bank's own order inside that
// subset. Coverage tracks the lesson's sections — a block, its pins
// and the two signal flavors; the block families (the constant among
// the inputs and outputs, the comparator and its bundled deadband
// (hysteresis) variant, the SR latch, the on-delay timer, math blocks
// averaging a pair of sensors, and what the PID block's output wire
// carries); what one scan does (read the inputs, work through the
// blocks, write the outputs), dependency order and the feedback
// wire's previous-scan value; the worked economizer-enable sheet; and
// why controls people work this way. Order guards against giveaways
// under that default: the deadband comparator sits after the SR latch
// and the on-delay timer, whose questions its choices and explain
// would otherwise hint at; the constant question follows the
// comparator-bridge question, whose answer its prompt and explain
// name (the outdoor air is compared against the constant), yet still
// comes before the PID gotcha, so that snippet (a setpoint drawn as a
// constant) never precedes it.

module.exports = [
    // ── Blocks and wiresheets ──────────────────────────────
    {
        type: 'mcq',
        id: 'fb-what-is-a-block',
        prompt: 'What is a function block?',
        choices: [
            { id: 'a', text: 'A small box that does one job, with inputs on its left pins and a result on its right.', correct: true },
            { id: 'b', text: 'A line of structured-text code, typed in place of a diagram.' },
            { id: 'c', text: 'A physical terminal on the controller, where a sensor or a contact is wired.' },
            { id: 'd', text: 'A rung of PLC ladder logic, redrawn to fit the sheet\'s left-to-right flow.' }
        ],
        explain: 'A function block is a box that does one job: inputs on the left pins, output on the right. An AND outputs TRUE only when both inputs are TRUE; an ADD outputs the sum of its two inputs. A wiresheet is a page of these blocks joined by wires, and reading one is most of what it takes to understand what a controller is doing.',
        learnMore: { href: '/education/function-blocks.html#blocks', label: 'Function Blocks — Blocks and wiresheets' },
        tags: ['function-blocks', 'logic']
    },
    {
        type: 'tf',
        id: 'fb-runs-once',
        prompt: 'A function block runs once and finishes, like a line of a script.',
        answer: false,
        explain: 'False. A block is re-evaluated continuously — many times a second — so its output always reflects whatever its inputs are right now. That continuous evaluation is what lets a live wiresheet track the real world moment to moment, and it\'s the key difference from sequential script that runs top-to-bottom once.',
        learnMore: { href: '/education/function-blocks.html#blocks', label: 'Function Blocks — Blocks and wiresheets' },
        tags: ['function-blocks', 'logic']
    },
    {
        type: 'mcq',
        id: 'fb-signal-flavors',
        prompt: 'Wires on a sheet carry two flavors of signal that a tool won\'t let you cross-connect. What are they?',
        choices: [
            { id: 'a', text: 'Input (a value read from the field) and output (a command sent to equipment).' },
            { id: 'b', text: 'Digital (a plain true/false) and analog (a number, such as a temperature).', correct: true },
            { id: 'c', text: 'Fast (updated every scan) and slow (updated only now and then).' },
            { id: 'd', text: 'High-voltage (line power) and low-voltage (control and sensor wiring).' }
        ],
        explain: 'A digital (binary/boolean) wire carries a plain true/false; an analog wire carries a number (a temperature, a percent, a setpoint). The editor won\'t let you wire one into the other — they\'re different data types. Data flows left to right across the sheet: inputs that read the real world, through the logic, to outputs that command equipment.',
        learnMore: { href: '/education/function-blocks.html#blocks', label: 'Function Blocks — Blocks and wiresheets' },
        tags: ['function-blocks', 'logic']
    },

    // ── The block families ─────────────────────────────────
    {
        type: 'mcq',
        id: 'fb-comparator-bridge',
        prompt: 'Which block family is the bridge from the analog world to the digital one — watching a number against a threshold and outputting a true/false?',
        choices: [
            { id: 'a', text: 'Math blocks (add, subtract, multiply, min, max).' },
            { id: 'b', text: 'Comparators (greater-than, less-than, equal).', correct: true },
            { id: 'c', text: 'Timers (on-delay TON, off-delay TOF).' },
            { id: 'd', text: 'Boolean logic blocks (AND, OR, NOT, XOR).' }
        ],
        explain: 'A comparator watches a number against a threshold and outputs a true/false the logic blocks can use — that\'s the analog-to-digital bridge in a sequence. Math blocks compute a value (a number out); boolean blocks combine true/false signals; timers delay or hold a signal. Naming the families is most of reading any new sheet.',
        learnMore: { href: '/education/function-blocks.html#families', label: 'Function Blocks — The block families' },
        tags: ['function-blocks', 'logic', 'comparators']
    },
    {
        type: 'mcq',
        id: 'fb-constant-block',
        prompt: 'On the worked economizer-enable sheet, the outdoor-air temperature arrives through an analog input. What kind of block supplies the changeover setpoint of 60 that it is compared against?',
        choices: [
            { id: 'a', text: 'A constant: a fixed number typed into the sheet and left there.', correct: true },
            { id: 'b', text: 'An analog input: a setpoint dial wired in from the occupied space.' },
            { id: 'c', text: 'A math block: a base value plus an offset, computed every scan.' },
            { id: 'd', text: 'A binary input: a switch that picks between two stored values.' }
        ],
        explain: 'The changeover setpoint is a <em>constant</em> — a fixed number typed into the sheet, such as a setpoint or a limit. Constants belong to the inputs-and-outputs family, beside the analog and binary inputs that bring in sensors and contacts. A math block can build a setpoint from a base value and an offset, and a reset schedule slides one with outdoor temperature, but this sheet does neither: the 60 is typed in, and the comparator checks the outdoor air against it every scan.',
        learnMore: { href: '/education/function-blocks.html#families', label: 'Function Blocks — The block families' },
        tags: ['function-blocks', 'logic']
    },
    {
        type: 'mcq',
        id: 'fb-sr-latch',
        prompt: 'Interlocks, permissives, and safety chains lean on one boolean block that remembers a state — once set, it stays set until something resets it. Which block?',
        choices: [
            { id: 'a', text: 'An AND block.' },
            { id: 'b', text: 'An SR latch.', correct: true },
            { id: 'c', text: 'A comparator.' },
            { id: 'd', text: 'An on-delay timer.' }
        ],
        explain: 'An SR latch remembers: once set, it holds until a reset arrives. That memory is what builds interlocks, permissives, and safety chains — a freeze stat that latches the fan off, for instance, and won\'t un-latch on its own. AND/OR/NOT/XOR are combinational (their output is purely a function of the present inputs); the latch is the one with state.',
        learnMore: { href: '/education/function-blocks.html#families', label: 'Function Blocks — The block families' },
        tags: ['function-blocks', 'logic', 'boolean']
    },
    {
        type: 'mcq',
        id: 'fb-on-delay-timer',
        prompt: 'What does an on-delay timer (TON) do?',
        choices: [
            { id: 'a', text: 'Holds a signal true for a while after its input drops.' },
            { id: 'b', text: 'Waits a set time before passing a true signal through.', correct: true },
            { id: 'c', text: 'Inverts a true/false signal.' },
            { id: 'd', text: 'Counts the number of times an input goes true.' }
        ],
        explain: 'An on-delay (TON) waits before passing a true through — good for debouncing a noisy input or enforcing a minimum-off before a restart. The mirror is the off-delay (TOF), which holds a signal true for a while after its input drops. Together they debounce, enforce minimum run times, and stop short-cycling.',
        learnMore: { href: '/education/function-blocks.html#families', label: 'Function Blocks — The block families' },
        tags: ['function-blocks', 'logic', 'timers']
    },
    {
        type: 'mcq',
        id: 'fb-deadband-comparator',
        prompt: 'Beside the plain greater-than and less-than, most production palettes also bundle a <em>deadband</em> (hysteresis) comparator. What does that one block give you?',
        choices: [
            { id: 'a', text: 'A built-in delay before its output may change, like an on-delay timer.' },
            { id: 'b', text: 'An output that ramps from 0 to 100 % as its input crosses the band.' },
            { id: 'c', text: 'Separate on and off thresholds, like two comparators feeding a latch.', correct: true },
            { id: 'd', text: 'A threshold that slides with outdoor temperature, like a reset schedule.' }
        ],
        explain: 'Deadband here means the hysteresis gap inside one block: separate on and off thresholds, so the output switches on and off chatter-free. Without it you would wire two comparators into an SR latch by hand to get the same clean on/off. It is still a comparator — a number in, a true/false out — so nothing about it ramps; a delay is a timer\'s job, and a threshold that slides with outdoor temperature is a reset schedule built from math blocks.',
        learnMore: { href: '/education/function-blocks.html#families', label: 'Function Blocks — The block families' },
        tags: ['function-blocks', 'logic', 'comparators', 'deadband']
    },
    {
        type: 'numeric',
        id: 'fb-average-two-sensors',
        prompt: 'Two analog inputs, reading 69 and 73, both feed an <code>ADD</code> block. The <code>ADD</code> output feeds a divide block that divides it by a constant of 2. What does the divide block output?',
        answer: 71,
        tolerance: 0,
        unit: '',
        explain: 'Read it left to right, one small job per block: the <code>ADD</code> outputs 69 + 73 = 142, and the divide block outputs 142 ÷ 2 = 71. Averaging a pair of sensors is everyday math-block work, alongside building a setpoint from a base value and an offset. 142 is only the value on the wire between the two blocks; the sheet\'s average is what leaves the divide block.',
        learnMore: { href: '/education/function-blocks.html#families', label: 'Function Blocks — The block families' },
        tags: ['function-blocks', 'logic']
    },
    {
        type: 'gotcha',
        id: 'fb-pid-output-command',
        prompt: 'A tech reading a live sheet points at the loop below: "The PID says 62 and the sensor says 58 — one of them is out of calibration." What is the 62?',
        snippet: '<pre class="quiz-snippet">setpoint (constant):     55\nmeasurement (analog in): 58\nPID block output:        62</pre>',
        choices: [
            { id: 'a', text: 'A second temperature, so the sensor or the PID block is miscalibrated.' },
            { id: 'b', text: 'The loop\'s 0–100 % command, so it can\'t disagree with the sensor.', correct: true },
            { id: 'c', text: 'The setpoint after the PID block has added its own offset to it.' },
            { id: 'd', text: 'The temperature the PID block predicts the measurement will reach.' }
        ],
        explain: 'The <code>PID</code> block is a whole control loop in one box: feed it a setpoint and a measurement, and it outputs a 0–100 % command that drives the measurement toward the setpoint. So 62 is the loop\'s command, not a temperature, and it cannot disagree with the 58 — they are different kinds of number. Nor is it an offset setpoint (the setpoint arrives on its own wire, from the constant) or a prediction; a wire carries whatever the block on its left produced, so read the block before the number.',
        learnMore: { href: '/education/function-blocks.html#families', label: 'Function Blocks — The block families' },
        tags: ['function-blocks', 'logic', 'pid']
    },

    // ── How a wiresheet runs ───────────────────────────────
    {
        type: 'mcq',
        id: 'fb-scan-cycle',
        prompt: 'A controller evaluates its wiresheet on a fixed, repeating cycle called a <em>scan</em>. What does it do in each scan?',
        choices: [
            { id: 'a', text: 'Works through only the blocks whose inputs changed since the last scan.' },
            { id: 'b', text: 'Evaluates a single block, stepping one block to the right each scan.' },
            { id: 'c', text: 'Reads the inputs, works through the blocks, then writes the outputs.', correct: true },
            { id: 'd', text: 'Reads one input, then updates only the blocks wired to that input.' }
        ],
        explain: 'Each scan the controller reads the inputs, works through the blocks and writes the outputs, then does it all again. Scan rates vary, but think of it as several to ten times a second. The whole sheet is evaluated every scan — not just the blocks whose inputs changed, and not one block or one input at a time — which is why a live sheet keeps up with the real world.',
        learnMore: { href: '/education/function-blocks.html#scan', label: 'Function Blocks — How a wiresheet runs' },
        tags: ['function-blocks', 'logic', 'scan']
    },
    {
        type: 'mcq',
        id: 'fb-feedback-previous-scan',
        prompt: 'A wire loops a block\'s output back into its own chain (exactly what an SR latch is). How does the controller resolve this each scan without chasing itself or freezing?',
        choices: [
            { id: 'a', text: 'It evaluates that block thousands of times within the scan until it stabilizes.' },
            { id: 'b', text: 'The feedback wire carries the block\'s output from the previous scan.', correct: true },
            { id: 'c', text: 'Feedback wires are not allowed on a wiresheet; the editor refuses to draw one.' },
            { id: 'd', text: 'The controller skips the looped block each scan and runs the rest of the sheet.' }
        ],
        explain: 'A feedback wire carries the value from the previous scan. The latch reads where it was last scan, decides where it is now, and the loop resolves in one pass instead of recursing. That one-scan memory is why a latch can hold a state and why a sheet with a loop in it never freezes.',
        learnMore: { href: '/education/function-blocks.html#scan', label: 'Function Blocks — How a wiresheet runs' },
        tags: ['function-blocks', 'logic', 'scan']
    },
    {
        type: 'tf',
        id: 'fb-dependency-order',
        prompt: 'In a plain (non-looping) chain, a comparator\'s result reaches the AND block downstream of it within the same scan, because the controller evaluates blocks in dependency order — sources first.',
        answer: true,
        explain: 'True. The controller evaluates in dependency order: sources first, then whatever depends on them, so a plain chain settles all at once within one scan. Only a feedback loop needs the previous-scan trick — a straight left-to-right chain resolves in a single pass.',
        learnMore: { href: '/education/function-blocks.html#scan', label: 'Function Blocks — How a wiresheet runs' },
        tags: ['function-blocks', 'logic', 'scan']
    },

    // ── The worked sheet + why this way ────────────────────
    {
        type: 'gotcha',
        id: 'fb-economizer-and',
        prompt: 'On the economizer-enable sheet (OAT < changeover setpoint, AND cooling mode on), the live values read OAT = 62, setpoint = 60, cooling = ON. Is the economizer enabled?',
        snippet: '<pre class="quiz-snippet">OAT (analog in):     62\nchangeover SP:       60\ncomparator OAT&lt;SP:   ?\ncooling mode (DI):   ON\nAND → econ enable:   ?</pre>',
        choices: [
            { id: 'a', text: 'Yes — cooling mode is on, and one TRUE input is enough to pass the AND.' },
            { id: 'b', text: 'No — 62 is not less than 60, so the comparator is FALSE and the AND stays false.', correct: true },
            { id: 'c', text: 'Yes — with cooling called for, outdoor air is always usable for free cooling.' },
            { id: 'd', text: 'It depends on the scan rate — the AND may not have the comparator\'s result yet.' }
        ],
        explain: 'The AND needs both inputs TRUE. The OAT < SP comparator asks "is it cool enough?" — 62 is not below the 60 changeover, so that input is FALSE, and the AND output is false no matter what cooling mode says. The economizer only enables when outdoor air is genuinely cool enough AND the unit is calling for cooling; here the first condition fails.',
        learnMore: { href: '/education/function-blocks.html#worked-sheet', label: 'Function Blocks — A worked sheet' },
        tags: ['function-blocks', 'logic', 'worked-sheet']
    },
    {
        type: 'mcq',
        id: 'fb-watch-it-run',
        prompt: 'Why is "the diagram is the program" such an advantage when troubleshooting a function-block controller?',
        choices: [
            { id: 'a', text: 'It runs faster than scripted code, so the controller reacts to a fault sooner.' },
            { id: 'b', text: 'A live wiresheet shows the value on every wire, so you can trace a wrong output back.', correct: true },
            { id: 'c', text: 'It uses less controller memory than the same sequence written as a script.' },
            { id: 'd', text: 'It hides the logic from other technicians, so nobody changes the sequence by mistake.' }
        ],
        explain: 'There\'s no gap between documentation and code — the wiresheet is both, and it\'s live: every wire shows its current value. Troubleshooting becomes "follow the wire back from the wrong output until the value stops making sense." That, plus a vocabulary that travels across platforms (an AND, a comparator, a PID block mean the same everywhere), is why function blocks won the building-automation world.',
        learnMore: { href: '/education/function-blocks.html#why', label: 'Function Blocks — Why controls people work this way' },
        tags: ['function-blocks', 'logic']
    }
];
