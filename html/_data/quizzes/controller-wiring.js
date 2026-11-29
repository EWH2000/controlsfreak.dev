// Question bank for the Controller Wiring quiz, exposed to Nunjucks as
// `quizzes['controller-wiring']`. Lives in _data/ so two consumers read
// one source: the page's inline JS (mounts the engine in the browser)
// and the FAQPage JSON-LD emitter in head.njk.
//
// Schema lives in html/scripts/quiz-engine.js's header. `id`s are
// kebab-case and stable across edits — they namespace the
// cf_quiz_controller-wiring_* localStorage keys. Pairs with the
// Controller Wiring lesson; learnMore hrefs deep-link its <h2>
// anchors. Sequential order is the lesson walk: power & the shared
// common → inputs → outputs.
//
// Deliberate scope split: the field-wiring-sensors drill already owns
// sensor identification — thermistor/RTD curves, the live-zero meaning,
// mA→EU scaling, shield practice. This bank stays on the LANDINGS —
// the shared COM reference, transformer phasing, LOOP+ vs the AC hot
// leg (which terminal and why), wet vs dry contacts, and the
// output-side power-vs-signal traps. Don't drift questions across
// that line when editing either bank.
//
// The bank is deliberately larger than the page's defaultCount (10):
// the engine samples an overflowing bank, so each run draws a
// different subset (buildQueue() in quiz-engine.js), and 'sequential'
// restores bank order inside the draw. Coverage tracks the lesson's
// sections — power and the shared common (the COM row, the blown fuse
// as a message, the out-of-phase transformer pair, crossed legs on one
// shared secondary), the input landings (UI vs BI, the unpolarized
// thermistor, the 2-wire loop, the three-wire 0-10 V transmitter, the
// BI contact whose far leg floats, wet vs dry contacts), and the
// output landings (signal vs power, the unfed BO-C, triacs, floating
// actuators). The whole-controller section (#putting-together) has no
// question of its own: its prose is the two output traps put back
// together, so a capstone there could only repeat what the explains of
// those two questions already state.
// Placement breaks the lesson walk in two spots on purpose, because
// an explain earlier in the walk would otherwise answer a later
// question: the dead-short and out-of-phase questions sit AHEAD of the
// crossed-legs pair, whose explains name the blown fuse's message and
// the 48 V figure; and the 0-10 V gotcha sits AFTER the 2-wire loop
// question, because its explain says what LOOP+ feeds.

module.exports = [
    // ── Power & the shared common ─────────────────────────
    {
        type: 'mcq',
        id: 'com-shared-reference',
        prompt: 'A controller gives you a whole row of COM terminals next to its inputs, all internally bonded to 24COM. Why does every sensor return, every AO common, and the far leg of every contact come back to this same point?',
        choices: [
            { id: 'a', text: 'COM is the 0 V reference every measurement is taken against — a return that never reaches it leaves the reading meaningless.', correct: true },
            { id: 'b', text: 'Each COM terminal is individually fused, so spreading the returns across the row keeps a fault on one field circuit off the rest.' },
            { id: 'c', text: 'The returns carry the controller\'s own operating current, so splitting it across many small common wires beats one large one.' },
            { id: 'd', text: 'It\'s a housekeeping convention only — any continuous wire back to the panel, COM or not, would give the input the same reading.' }
        ],
        explain: 'This is the single most important idea in the whole panel: <strong>COM is the shared reference for everything.</strong> A measurement is always a difference between two points, and the controller takes every one of them against its 0 V — the voltage across a transmitter\'s output, the resistance pushed through a thermistor, the wetting circuit through a contact. The COM row exists purely so you have somewhere to land all those returns; the screws are the <em>same node</em> as 24COM, just more of it. No fuses, no current-sharing trick — reference, not plumbing.',
        learnMore: { href: '/education/controller-wiring.html#power', label: 'Controller Wiring — power & the shared common' },
        tags: ['signals', 'controller-wiring', 'power']
    },
    {
        type: 'mcq',
        id: 'secondary-dead-short-fuse',
        prompt: 'You energize a panel and the 24 VAC control transformer\'s fuse blows instantly. What is the panel telling you?',
        choices: [
            { id: 'a', text: 'The fuse was a dud — fit an identical one and power up again before you start pulling wires.' },
            { id: 'b', text: 'The fuse is the weak link in the panel — a larger one would let it run, so upsize it.' },
            { id: 'c', text: 'The circuit is wrong — likely a dead short, hot tied straight to COM with no load between.', correct: true },
            { id: 'd', text: 'Normal on a brand-new panel\'s first power-up — fit a fresh fuse and it will settle and run.' }
        ],
        explain: 'A fuse that blows the instant power lands is the panel telling you, loudly, that <strong>the circuit is wrong</strong> — the textbook case is a dead short across the secondary, hot tied straight to COM with no load between. That\'s by design: the fuse is cheaper than the controller, so it is the part that gives way. An identical fuse into the same short just blows again, a bigger one argues with the message instead of reading it, and an instant blow at power-up is never normal start-up behavior. Find the short before the next fuse goes in.',
        learnMore: { href: '/education/controller-wiring.html#power', label: 'Controller Wiring — power & the shared common' },
        tags: ['signals', 'controller-wiring', 'power']
    },
    {
        type: 'numeric',
        id: 'out-of-phase-transformers-voltage',
        prompt: 'Two controllers in one panel each run off their <strong>own</strong> 24 VAC transformer, and the two transformers are wired out of phase. At worst, about how many volts can sit between the two devices\' "commons"?',
        answer: 48,
        tolerance: 2,
        unit: 'V',
        explain: 'Close to <strong>48 V</strong> — the famous <em>"almost 48 volts"</em> war story. With <strong>two separate transformers</strong> wired out of phase, the two "commons" really can sit nearly twice the secondary voltage apart. The fix is the phasing rule: phase them, or fuse and separate them.',
        learnMore: { href: '/education/controller-wiring.html#power', label: 'Controller Wiring — power & the shared common' },
        tags: ['signals', 'controller-wiring', 'power']
    },
    {
        type: 'mcq',
        id: 'shared-transformer-crossed-legs',
        prompt: 'Two controllers share one 24 VAC transformer to save space and VA. Controller A\'s 24COM lands on one secondary leg; controller B\'s 24COM lands on the other. Each controller powers up and runs fine on its own bench test. What\'s waiting to happen in the panel?',
        choices: [
            { id: 'a', text: 'Any "common" wire they share — a sensor, a shield, a jumper — bridges the two legs: a dead short, a blown fuse, or a fried input.', correct: true },
            { id: 'b', text: 'Nothing — 24 VAC is alternating, so neither leg is "positive", and which leg each controller calls its COM can\'t matter.' },
            { id: 'c', text: 'Crossed legs double the voltage: both controllers see 48 VAC and burn out the moment power is applied.' },
            { id: 'd', text: 'The controllers run normally, but with their commons on opposite legs, every analog reading on both comes out inverted.' }
        ],
        explain: 'It\'s true that neither AC leg is "positive" — but many controllers <strong>half-wave rectify</strong> their 24 VAC internally, which makes them polarity-sensitive: whichever leg lands on 24COM becomes that device\'s 0 V. Cross the legs between two devices and their two "commons" sit a full 24 V apart, so the first genuinely shared conductor completes a short across the secondary. The blown fuse is the panel telling you, loudly, that the circuit is wrong — by design, since the fuse is cheaper than the controller. The rule is simple and absolute: <strong>on a shared transformer, every COM lands on the same leg.</strong> (The famous 48 V figure belongs to a different fault: two separate transformers wired out of phase.)',
        learnMore: { href: '/education/controller-wiring.html#power', label: 'Controller Wiring — power & the shared common' },
        tags: ['signals', 'controller-wiring', 'power']
    },
    {
        type: 'numeric',
        id: 'crossed-commons-voltage',
        prompt: 'Two devices share one 24 VAC transformer, but one device\'s COM is tied to one secondary leg and the other device\'s COM to the opposite leg. Before anything bridges them, about how many volts sit between the two "commons"?',
        answer: 24,
        tolerance: 1,
        unit: 'V',
        explain: 'The two "commons" are the two ends of the same secondary winding, so they sit the <strong>full secondary voltage</strong> apart — 24 V. The famous <em>"almost 48 volts"</em> war story is a different animal: that one needs <strong>two separate transformers wired out of phase</strong>, where the two commons really can sit nearly twice the secondary voltage apart. On one shared secondary the answer is 24, and either way the fix is the same phasing rule — every COM on the same leg; phase them, or fuse and separate them, never cross them.',
        learnMore: { href: '/education/controller-wiring.html#power', label: 'Controller Wiring — power & the shared common' },
        tags: ['signals', 'controller-wiring', 'power']
    },

    // ── Inputs ────────────────────────────────────────────
    {
        type: 'mcq',
        id: 'ui-vs-bi-roles',
        prompt: 'A field controller\'s point list shows eight UIs and four BIs. What\'s the difference between the two input types?',
        choices: [
            { id: 'a', text: 'A UI is configured per point to read resistance, voltage, or current; a BI is dedicated to an on/off contact.', correct: true },
            { id: 'b', text: 'A UI reads AC signals, such as anything fed off the 24 VAC side; a BI reads only DC signals.' },
            { id: 'c', text: 'A UI can also be written by the BMS and run as an output; a BI is strictly a read-only input.' },
            { id: 'd', text: 'A UI accepts only powered transmitters that send their own signal; a BI accepts only a passive thermistor.' }
        ],
        explain: 'A universal input is one set of terminals with several personalities: configured for <strong>resistance</strong> it reads a thermistor, for <strong>voltage</strong> a 0–10 V transmitter, for <strong>current</strong> a 4–20 mA loop. The wiring and the configuration have to agree — a UI set for the wrong quantity (or the wrong thermistor curve) reads confidently and wrongly. A BI (binary input) is simpler by design: it watches a contact make or break the circuit back to COM. Neither type is an output, and neither cares about AC vs DC as a category — that\'s set by what the point is configured to read.',
        learnMore: { href: '/education/controller-wiring.html#inputs', label: 'Controller Wiring — inputs' },
        tags: ['signals', 'controller-wiring', 'inputs']
    },
    {
        type: 'tf',
        id: 'thermistor-no-polarity',
        prompt: 'A 10K thermistor has to be landed with the right polarity — one lead is + and must go on the UI, the other on COM.',
        answer: false,
        explain: 'A 10K thermistor is the simplest input on the controller: <strong>two leads, no polarity, no power.</strong> One lead lands on the UI and the other on COM, either way round — the controller, configured for resistance, pushes its own tiny known current through the element and measures the voltage drop. What does matter is that the return actually reaches COM. Polarity and power are the powered transmitters\' worries, not a passive resistance\'s.',
        learnMore: { href: '/education/controller-wiring.html#inputs', label: 'Controller Wiring — inputs' },
        tags: ['signals', 'controller-wiring', 'inputs']
    },
    {
        type: 'mcq',
        id: 'two-wire-loop-terminal',
        prompt: 'You\'re landing a 2-wire 4-20 mA transmitter on a controller. Which terminal should feed the transmitter\'s + lead, and why that one?',
        choices: [
            { id: 'a', text: 'LOOP+ (or a dedicated 24 VDC supply) — the transmitter\'s electronics ride on the loop and need DC to regulate.', correct: true },
            { id: 'b', text: 'The 24V~ hot terminal — a 2-wire loop can run straight off the 24 VAC hot leg that already powers the controller.' },
            { id: 'c', text: 'An AO terminal — analog outputs can source a 4-20 mA signal of their own, so one can double as loop power.' },
            { id: 'd', text: 'COM — the loop draws its power from the controller\'s common, the same point every input return lands on.' }
        ],
        explain: 'A 2-wire transmitter regulates the current flowing through the loop it sits in, and because its own electronics ride on that loop, the loop must be powered with <strong>DC</strong> — typically 12–30 VDC from the controller\'s loop-power terminal or a separate 24 VDC supply. The path: DC out of <strong>LOOP+</strong>, into the transmitter\'s +, through the transmitter, and back into the input (configured for current) on the − side, where a small internal resistor turns the current into a voltage read against COM. Land the + on the AC hot leg instead and there\'s no DC to regulate — the point reads 0 mA, dead, exactly as if you\'d never powered it at all.',
        learnMore: { href: '/education/controller-wiring.html#inputs', label: 'Controller Wiring — inputs' },
        tags: ['signals', 'controller-wiring', 'inputs', 'loop-power']
    },
    {
        type: 'gotcha',
        id: 'zero-ten-xmtr-unpowered',
        prompt: 'A freshly landed 0-10 V transmitter reads 0 and sits there, no matter what it is measuring. The landing sheet reads:',
        snippet: '<pre class="quiz-snippet">UI2 set for voltage        ✓\nxmtr OUT  → UI2            ✓\nxmtr COM  → COM            ✓\nxmtr PWR  → (nothing landed)\nUI2 reads 0 V, flat</pre>',
        choices: [
            { id: 'a', text: 'The transmitter is dead — signal and common are both landed, which is a complete circuit, so swap the device.' },
            { id: 'b', text: 'It\'s a three-wire device: no power, no signal. That 0 is an unpowered transmitter, not a real low reading.', correct: true },
            { id: 'c', text: 'The reading is genuine — whatever it measures really is sitting at the very bottom of the transmitter\'s range.' },
            { id: 'd', text: 'It wants DC loop power from LOOP+ on its signal wire, the same way a 2-wire 4-20 mA transmitter does.' }
        ],
        explain: 'A 0–10 V transmitter needs <strong>three</strong> conductors: power (often 24 V from the same control transformer), the 0–10 V signal out to the UI, and its own common back to COM so the controller reads that signal against the same reference. Signal and common alone look complete on a landing sheet, but with no power there is no signal — the point reads 0 and sits there looking like a sensor pegged at the bottom of its range. So don\'t condemn the device or believe the reading until the power terminal is fed. LOOP+ is the 2-wire 4–20 mA loop\'s terminal: there, no separate signal wire exists and the loop itself carries the transmitter\'s supply.',
        learnMore: { href: '/education/controller-wiring.html#inputs', label: 'Controller Wiring — inputs' },
        tags: ['signals', 'controller-wiring', 'inputs']
    },
    {
        type: 'gotcha',
        id: 'bi-floating-return',
        prompt: 'A fan\'s proof-of-flow paddle is landed on BI1. The fan is running and you can see the paddle has swung over, yet BI1 shows OPEN and stays there. The landing sheet reads:',
        snippet: '<pre class="quiz-snippet">paddle leg 1 → BI1          ✓\npaddle leg 2 → (nothing landed)\nfan running, paddle swung over\nBI1 reads OPEN, every time</pre>',
        choices: [
            { id: 'a', text: 'Leg 2 never reaches COM, so the paddle has no circuit to complete — BI1 reads OPEN whatever the fan does.', correct: true },
            { id: 'b', text: 'The paddle switch has failed inside — it swung over but its contacts aren\'t making, so replace it.' },
            { id: 'c', text: 'The landing is fine — one leg on BI1 is all a binary input needs, so OPEN means the fan really is moving no air.' },
            { id: 'd', text: 'Move leg 1 to a UI — a universal input can read a contact with only one leg landed.' }
        ],
        explain: 'A BI reads a contact as a circuit: one leg on the BI terminal, the other on <strong>COM</strong>, and the contact either completes that path (CLOSED) or doesn\'t (OPEN). With the far leg landed nowhere there is no path to complete — the paddle can swing all it likes and the input reads <strong>OPEN no matter what the equipment does</strong>. A perfectly good switch reads exactly the same way, so don\'t condemn it, or believe the OPEN, until that leg lands on COM. A UI is no way round it: every input measures between its own terminal and COM, and a return that never reaches COM leaves it nothing to read.',
        learnMore: { href: '/education/controller-wiring.html#inputs', label: 'Controller Wiring — inputs' },
        tags: ['signals', 'controller-wiring', 'inputs']
    },
    {
        type: 'tf',
        id: 'wet-vs-dry-contact',
        prompt: 'A binary input just watches a contact open and close, so it makes no difference whether the field contact is dry or externally powered ("wet") — the BI reads it correctly either way.',
        answer: false,
        explain: 'The BI isn\'t a passive observer — it supplies its own low-voltage <strong>wetting current</strong> out the terminal, and a <strong>dry</strong> contact (a relay, a switch, a proof-of-flow paddle) simply completes that circuit back to COM or doesn\'t. A <strong>wet</strong> contact already carries a voltage from another panel; land it as if it were dry and you back-feed one panel from another — the controller\'s manual calls out how externally powered contacts must be landed. Know which kind you have <em>before</em> you land it. (And either way, the return has to actually reach COM — a contact with its far leg floating can never make the circuit and reads OPEN no matter what the equipment does.)',
        learnMore: { href: '/education/controller-wiring.html#inputs', label: 'Controller Wiring — inputs' },
        tags: ['signals', 'controller-wiring', 'inputs']
    },

    // ── Outputs ───────────────────────────────────────────
    {
        type: 'mcq',
        id: 'ao-signal-not-power',
        prompt: 'A tech lands a 0-10 V damper actuator with two conductors: AO1 to the actuator\'s signal input, and the actuator\'s signal common back to the controller\'s COM. The controller commands 60% and the actuator never moves. What\'s missing?',
        choices: [
            { id: 'a', text: 'The actuator\'s own 24 VAC power — the AO is a signal, not a power source; 10 V at a few milliamps won\'t swing a damper.', correct: true },
            { id: 'b', text: 'Nothing — signal plus its common is a complete two-wire circuit, so the actuator itself has failed and should be replaced.' },
            { id: 'c', text: 'The AO should be reconfigured for 4-20 mA, since a current output carries enough to drive the actuator\'s motor.' },
            { id: 'd', text: 'The signal common should be lifted — tied to the controller\'s COM, it shorts the command signal straight back to 0 V.' }
        ],
        explain: 'The recurring output-side mistake: <strong>the controller\'s signal is not the load\'s power.</strong> A 0–10 V actuator needs three things, and a tech in a hurry lands two of them — 24 VAC to run the motor, the control signal from the AO, and the signal common back to the controller\'s COM so both devices measure that 0–10 V against the same reference. Skip the power and it sits dead while the controller cheerfully commands 60%; land power and signal but float the common and the command has no shared reference and drifts. Neither mA re-configuration nor lifting the common fixes a missing motor supply.',
        learnMore: { href: '/education/controller-wiring.html#outputs', label: 'Controller Wiring — outputs' },
        tags: ['signals', 'controller-wiring', 'outputs']
    },
    {
        type: 'gotcha',
        id: 'bo-c-never-fed',
        prompt: 'The controller commands a fan on. The BO relay audibly clicks — and the contactor never pulls in. The landing sheet reads:',
        snippet: '<pre class="quiz-snippet">BO1  → contactor coil        ✓\ncoil return → 24COM          ✓\nBO-C → (nothing landed)\ncommand ON → relay clicks, fan never starts</pre>',
        choices: [
            { id: 'a', text: 'BO-C was never fed from the hot leg, so the relay — a dry contact — is closing onto a leg with no power on it.', correct: true },
            { id: 'b', text: 'The contactor coil is wired backwards — swap its two leads so the coil sees the right polarity and pulls in.' },
            { id: 'c', text: 'A relay output can\'t switch a 24 VAC coil — this load needs a triac BO, so re-land the coil on one of those outputs.' },
            { id: 'd', text: 'The coil\'s return should land on the hot leg, not 24COM — the coil needs 24 VAC across it to pull in.' }
        ],
        explain: 'The click is the relay doing its job perfectly — closing two terminals together and switching <em>nothing of its own</em>. To make a BO do something you pass a circuit <strong>through</strong> it: 24 VAC hot to <strong>BO-C</strong> (the relay\'s source terminal), the switched side out BO1 to the load, and the load back to 24COM. With BO-C left empty, the relay closes onto dead copper. A 24 VAC coil has no polarity, so "backwards" isn\'t a thing here; relays switch 24 VAC all day; and moving the return to the hot leg just guarantees a different wrong circuit. Feed BO-C from the hot leg, or the relay clicks and nothing runs — the classic head-scratcher.',
        learnMore: { href: '/education/controller-wiring.html#outputs', label: 'Controller Wiring — outputs' },
        tags: ['signals', 'controller-wiring', 'outputs']
    },
    {
        type: 'mcq',
        id: 'triac-vs-relay-bo',
        prompt: 'Some controllers\' binary outputs are triacs instead of relay contacts. Which loads is a triac BO the wrong choice for?',
        choices: [
            { id: 'a', text: 'DC circuits, and anything that needs a truly isolated contact or must be provably de-energized.', correct: true },
            { id: 'b', text: '24 VAC contactor coils and other inductive loads, which a solid-state triac can\'t switch.' },
            { id: 'c', text: 'Floating actuators — their open and close commands need relay outputs, not solid-state switches.' },
            { id: 'd', text: 'Every load — triacs only work as inputs, so a triac BO can\'t switch any load at all.' }
        ],
        explain: 'The wiring intent is the same as a relay — switch a 24 VAC leg to a load — and with no moving contacts to wear out, triacs are a good fit for loads that cycle constantly. But a triac is not a dry contact: it handles <strong>24 VAC only</strong> (it latches on and can\'t interrupt a DC load), it isn\'t a floating, isolated contact, and its small off-state leakage can hold a sensitive load partly energized. Between those three, it\'s the wrong switch for a DC circuit and the wrong proof that a circuit is truly dead. Switching 24 VAC coils is exactly what triacs are built for — including, very commonly, floating actuators.',
        learnMore: { href: '/education/controller-wiring.html#outputs', label: 'Controller Wiring — outputs' },
        tags: ['signals', 'controller-wiring', 'outputs']
    },
    {
        type: 'mcq',
        id: 'floating-actuator-triacs',
        prompt: 'How does a controller drive a floating (tristate) actuator?',
        choices: [
            { id: 'a', text: 'With two binary outputs — one inches it open, the other closed; with neither on, it holds position.', correct: true },
            { id: 'b', text: 'With one AO — the actuator follows a 0-10 V position signal, so the controller sets its exact position.' },
            { id: 'c', text: 'With one BO — on drives the actuator full open, off drives it full closed, with nothing in between.' },
            { id: 'd', text: 'With a 4-20 mA loop — the actuator tracks the loop current, so 12 mA means it sits half open.' }
        ],
        explain: 'A floating actuator has no analog position input — the controller nudges it with <strong>two outputs</strong>, an <em>open</em> command and a <em>close</em> command, inching it in each direction and letting it sit when neither is driven. That\'s why triac pairs are so common here: the two outputs cycle constantly in small pulses, and solid-state switches don\'t wear. The 0–10 V position signal is the <em>modulating</em> actuator story from the AO side — a different device with a different landing (power + signal + common). One BO open/closed is a two-position damper, not floating; and 4–20 mA positioning is again the analog world, not tristate.',
        learnMore: { href: '/education/controller-wiring.html#outputs', label: 'Controller Wiring — outputs' },
        tags: ['signals', 'controller-wiring', 'outputs']
    }
];
