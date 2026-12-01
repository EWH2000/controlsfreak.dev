// Question bank for the Boolean Logic & Latches quiz, exposed to
// Nunjucks as `quizzes['boolean-logic-latches']`. Lives in _data/ so
// two consumers read one source: the page's inline JS (mounts the
// engine in the browser) and the FAQPage JSON-LD emitter in head.njk
// (indexable Q&A for search).
//
// Schema lives in html/scripts/quiz-engine.js's header. `id`s are
// kebab-case and stable across edits — they namespace the
// cf_quiz_boolean-logic-latches_* localStorage keys. Pairs with the
// Boolean Logic & Latches lesson; learnMore hrefs deep-link its <h2>
// anchors. Latch questions teach the SET-DOMINANT semantics of the
// site's FB editor (fbe-engine.js: S wins when S and R are both true).
//
// The bank is deliberately larger than the page's defaultCount (10):
// the engine samples an overflowing bank, so each run draws a
// different subset (buildQueue() in quiz-engine.js). Coverage tracks
// the lesson's sections — the permissive chain (AND, OR and NOT,
// two-input ANDs chained into one permit, fail-safe normally closed
// wiring and the NOT that fixes a trip-sense signal), the SR latch
// (why a safety latches and comfort logic usually doesn't,
// set-dominance, the manual-reset idiom, and a reset-dominant latch
// behind a reset switch left in RESET), and the small idioms (XOR on
// command versus status, the damper end-switch pair where XOR TRUE is
// health, and the feedback wire's one-scan memory). The end-switch
// gotcha sits AHEAD of the command/status XOR question on purpose:
// that question's explanation mentions pairs that must never read
// alike, which would hint the gotcha in a sequential run.

module.exports = [
    // ── The permissive chain: AND, OR, NOT ─────────────────
    {
        type: 'mcq',
        id: 'bll-permissive-combination',
        prompt: 'An AHU enable is wired <code>OCCUPIED AND OAT-OK AND NOT FREEZE-TRIP</code>. Which set of live values enables the unit?',
        choices: [
            { id: 'a', text: 'OCCUPIED TRUE, OAT-OK TRUE, FREEZE-TRIP FALSE.', correct: true },
            { id: 'b', text: 'OCCUPIED TRUE, OAT-OK TRUE, FREEZE-TRIP TRUE.' },
            { id: 'c', text: 'OCCUPIED FALSE, OAT-OK TRUE, FREEZE-TRIP FALSE.' },
            { id: 'd', text: 'OCCUPIED TRUE, OAT-OK FALSE, FREEZE-TRIP FALSE.' }
        ],
        explain: 'Read the chain as a sentence: run only when occupied AND the outdoor air is OK AND the freeze stat is NOT tripped. The AND needs every input TRUE, and the NOT flips the trip signal to OK-sense — so FREEZE-TRIP must be FALSE for its leg to read TRUE. Only OCCUPIED TRUE, OAT-OK TRUE, FREEZE-TRIP FALSE satisfies all three; each of the others has one leg FALSE, and one FALSE anywhere drops the permit.',
        learnMore: { href: '/education/boolean-logic-latches.html#permissives', label: 'Boolean Logic & Latches — The permissive chain' },
        tags: ['boolean-logic-latches', 'logic', 'permissives']
    },
    {
        type: 'mcq',
        id: 'bll-or-common-alarm',
        prompt: 'Three trouble contacts — filter, condensate overflow, smoke — should light one common alarm when any of them trips. Which block combines them?',
        choices: [
            { id: 'a', text: 'AND — every contact must agree before the alarm is real.' },
            { id: 'b', text: 'OR — TRUE when at least one input is TRUE.', correct: true },
            { id: 'c', text: 'XOR — TRUE when the inputs disagree.' },
            { id: 'd', text: 'NOT — invert each contact first.' }
        ],
        explain: 'The sentence is "any one of these is enough" — that\'s OR, which outputs TRUE when at least one input is TRUE. An AND would stay silent until every trouble tripped at once. The permissive chain is the mirror image: AND for "every proof required," OR for "any trip counts."',
        learnMore: { href: '/education/boolean-logic-latches.html#permissives', label: 'Boolean Logic & Latches — The permissive chain' },
        tags: ['boolean-logic-latches', 'logic', 'permissives']
    },
    {
        type: 'tf',
        id: 'bll-chained-two-input-and',
        prompt: 'A palette that offers only two-input <code>AND</code> blocks can\'t build a three-proof permissive chain — that job needs a multi-input <code>AND</code>.',
        answer: false,
        explain: 'False. Chain them: two proofs into one <code>AND</code>, then its output and the third proof into a second <code>AND</code>. An <code>AND</code> of <code>AND</code>s is still an <code>AND</code> — the final output is TRUE only while every proof in the chain is TRUE, and one FALSE anywhere drops the permit. Production palettes usually offer multi-input <code>AND</code> and <code>OR</code> blocks, but a two-input palette builds the same permit.',
        learnMore: { href: '/education/boolean-logic-latches.html#permissives', label: 'Boolean Logic & Latches — The permissive chain' },
        tags: ['boolean-logic-latches', 'logic', 'permissives']
    },
    {
        type: 'mcq',
        id: 'bll-nc-fail-safe',
        prompt: 'Hardwired safeties — freeze stats, high-static switches — are almost always wired normally closed, so the binary input reads TRUE while the device is healthy. Why?',
        choices: [
            { id: 'a', text: 'Normally closed contacts respond faster than normally open ones, so the trip lands sooner.' },
            { id: 'b', text: 'A broken wire or dead device reads FALSE — the same as a trip — so the equipment stops.', correct: true },
            { id: 'c', text: 'TRUE signals use less controller memory than FALSE signals, so healthy points cost less.' },
            { id: 'd', text: 'It lets the safety share one wire with the fan command, so the panel needs fewer conductors.' }
        ],
        explain: 'It\'s a fail-safe choice: healthy = circuit closed = TRUE, so the safety actively proves itself every scan. If the wire breaks or the device dies, the circuit opens and the point reads FALSE — indistinguishable from a trip — and the permissive chain drops the equipment. Silence is treated as a trip, which is exactly what you want from a circuit whose job is protection.',
        learnMore: { href: '/education/boolean-logic-latches.html#permissives', label: 'Boolean Logic & Latches — The permissive chain' },
        tags: ['boolean-logic-latches', 'logic', 'fail-safe']
    },
    {
        type: 'gotcha',
        id: 'bll-missing-not',
        prompt: 'Every device on this unit is healthy, but the fan will not start. The freeze stat\'s trip signal is wired straight into the run-permit AND. What\'s wrong?',
        snippet: '<pre class="quiz-snippet">FREEZE-TRIP (BI):   FALSE   (stat healthy)\nPROOF OK    (BI):   TRUE\n        │ both wired directly into\n        ▼\nAND → RUN PERMIT:   FALSE   (fan never starts)</pre>',
        choices: [
            { id: 'a', text: 'The AND block itself is faulty and should be replaced, since every device on the unit is healthy.' },
            { id: 'b', text: 'The AND should be an OR — then the permit would come on with PROOF OK reading TRUE.' },
            { id: 'c', text: 'FREEZE-TRIP is trip-sense (TRUE = tripped); it needed a NOT to flip it to OK-sense before the AND.', correct: true },
            { id: 'd', text: 'PROOF OK should read FALSE until the fan is running, so the proof input is the one at fault.' }
        ],
        explain: 'The AND wants OK-sense inputs — TRUE when healthy. FREEZE-TRIP arrives in the opposite polarity (TRUE = tripped), so on a perfectly healthy day it feeds the AND a FALSE and the permit can never rise. One NOT between the trip signal and the AND fixes it. Swapping the AND for an OR would "fix" the symptom while wrecking the logic — the fan would then run on proof alone, freeze trip or not. Signal sense is a classic day-one commissioning bug: everything healthy, nothing runs.',
        learnMore: { href: '/education/boolean-logic-latches.html#permissives', label: 'Boolean Logic & Latches — The permissive chain' },
        tags: ['boolean-logic-latches', 'logic', 'fail-safe', 'gotcha']
    },

    // ── The SR latch ───────────────────────────────────────
    {
        type: 'mcq',
        id: 'bll-why-latch-a-safety',
        prompt: 'A freeze stat trips and stops the fan. With no airflow, the coil warms up and the stat clears itself. Why is the trip wired through an SR latch instead of plain combinational logic?',
        choices: [
            { id: 'a', text: 'A latch evaluates faster than an AND, so the trip drops the fan sooner and the coil sees less cold air.' },
            { id: 'b', text: 'Plain logic restarts the fan once the stat clears; the latch holds the trip until a person acknowledges it.', correct: true },
            { id: 'c', text: 'A latch is required whenever a binary input is normally closed, and hardwired safeties almost always are.' },
            { id: 'd', text: 'The latch filters electrical noise off the freeze stat wiring, so a flicker on the input cannot drop the fan.' }
        ],
        explain: 'The fault clearing is not the same thing as the problem being fixed. Combinational logic has no memory: stat clears, permit returns, fan restarts, coil freezes, stat trips — around and around, invisibly. Latching the trip keeps the unit off and the alarm standing until someone resets it deliberately and goes looking for why the coil was freezing in the first place.',
        learnMore: { href: '/education/boolean-logic-latches.html#sr-latch', label: 'Boolean Logic & Latches — The SR latch' },
        tags: ['boolean-logic-latches', 'logic', 'latch']
    },
    {
        type: 'mcq',
        id: 'bll-latch-vs-and',
        prompt: 'A freeze stat trips for 30 seconds, then clears. Sheet A runs the trip through combinational logic straight into the fan permit; sheet B sets an SR latch that drops the fan. After the trip clears, what\'s the difference?',
        choices: [
            { id: 'a', text: 'No difference — both fans stay off until a reset arrives, because the trip stopped both.' },
            { id: 'b', text: 'Sheet A restores the fan by itself; sheet B keeps it off until a reset arrives.', correct: true },
            { id: 'c', text: 'Sheet B restores the fan by itself; sheet A keeps it off until a reset arrives.' },
            { id: 'd', text: 'No difference — both fans restore by themselves one scan after the trip clears.' }
        ],
        explain: 'Combinational logic is a pure function of the inputs right now — the trip clears and sheet A\'s permit comes straight back. The latch remembers: sheet B\'s Q stays TRUE with both inputs FALSE, holding the fan off until R is pulsed. That flat stretch of Q after the fault clears is the memory, and it\'s the entire difference between a nuisance trip that self-heals and a safety that stands until acknowledged.',
        learnMore: { href: '/education/boolean-logic-latches.html#sr-latch', label: 'Boolean Logic & Latches — The SR latch' },
        tags: ['boolean-logic-latches', 'logic', 'latch']
    },
    {
        type: 'tf',
        id: 'bll-comfort-logic-forgets',
        prompt: 'Combinational logic has no memory, so good practice is to run comfort logic through SR latches too — a zone\'s cooling call should hold until someone resets it.',
        answer: false,
        explain: 'False. For comfort logic, forgetting is usually exactly what you want: the zone got warm, the zone cooled off, move on — an output that follows the inputs right now is the point. The latch earns its place on a safety, where the fault clearing is not the same thing as the problem being fixed, so the trip must stand until a person acknowledges it. Latch the safeties; comfort logic can usually just follow its inputs.',
        learnMore: { href: '/education/boolean-logic-latches.html#sr-latch', label: 'Boolean Logic & Latches — The SR latch' },
        tags: ['boolean-logic-latches', 'logic', 'latch']
    },
    {
        type: 'tf',
        id: 'bll-set-dominant',
        prompt: 'On a set-dominant SR latch, if S and R are both TRUE on the same scan, Q is TRUE — the set wins.',
        answer: true,
        explain: 'True — that\'s what set-dominant means, and it\'s the right behavior for a safety: while the fault is still standing (S TRUE), holding the reset does nothing. You cannot reset your way past a live fault; the reset only lands once the fault has cleared. Palettes vary — reset-dominant flavors exist, where R wins — so check which one your palette gives you before trusting it with a safety.',
        learnMore: { href: '/education/boolean-logic-latches.html#sr-latch', label: 'Boolean Logic & Latches — The SR latch' },
        tags: ['boolean-logic-latches', 'logic', 'latch']
    },
    {
        type: 'mcq',
        id: 'bll-manual-reset',
        prompt: 'After a latched freeze trip, the coil warms back up and the freeze stat closes again. In the latch + manual-reset idiom, what actually restores the fan?',
        choices: [
            { id: 'a', text: 'The freeze stat closing again — the latch follows its set input, so Q drops as S goes FALSE.' },
            { id: 'b', text: 'A deliberate reset on the latch\'s R input; the stat clearing changes nothing on its own.', correct: true },
            { id: 'c', text: 'The fan proof switch closing, proving airflow so the latch can release.' },
            { id: 'd', text: 'The occupancy schedule flipping to occupied and calling for the fan again.' }
        ],
        explain: 'That\'s the idiom: S comes from the safety, R comes from a person — a reset button on a graphic, a software point the BMS writes, a physical switch. Once latched, Q holds TRUE with both inputs FALSE — the stat clearing is invisible to the output. Only a pulse on R drops the latch and restores the fan, which is the point: a human acknowledges the trip and looks for the cause before the equipment gets its permit back.',
        learnMore: { href: '/education/boolean-logic-latches.html#sr-latch', label: 'Boolean Logic & Latches — The SR latch' },
        tags: ['boolean-logic-latches', 'logic', 'latch']
    },
    {
        type: 'mcq',
        id: 'bll-reset-held-while-tripped',
        prompt: 'An operator holds RESET (R TRUE) while the freeze stat is still tripped (S TRUE) on a set-dominant latch — and keeps holding it as the stat finally clears. What does Q do?',
        choices: [
            { id: 'a', text: 'Q clears the moment RESET is first pressed, even with S still TRUE.' },
            { id: 'b', text: 'Q stays TRUE while S is TRUE, then clears the first scan after S drops.', correct: true },
            { id: 'c', text: 'Q stays TRUE until RESET is released and pressed a second time.' },
            { id: 'd', text: 'Q toggles between TRUE and FALSE every scan while S and R are both TRUE.' }
        ],
        explain: 'Walk it scan by scan with set-dominance: while S is TRUE, S wins and Q holds TRUE no matter what R says. On the first scan where S has dropped and R is still TRUE, the reset finally lands and Q clears. The held reset isn\'t queued or remembered — it simply keeps losing to S until the fault is gone, then takes effect.',
        learnMore: { href: '/education/boolean-logic-latches.html#sr-latch', label: 'Boolean Logic & Latches — The SR latch' },
        tags: ['boolean-logic-latches', 'logic', 'latch']
    },
    {
        type: 'mcq',
        id: 'bll-reset-dominant-maintained',
        prompt: 'A freeze stat latch takes its reset from a maintained switch — one that stays where it\'s put — and the switch has been left in RESET. The palette\'s latch is reset-dominant (R wins when S and R are both TRUE). What does that do to the safety?',
        choices: [
            { id: 'a', text: 'It never holds the trip — R reads TRUE every scan, so every clash goes to R.', correct: true },
            { id: 'b', text: 'It holds while the stat stays tripped, then the standing reset releases it.' },
            { id: 'c', text: 'It holds as normal until someone cycles the switch out of RESET and back.' },
            { id: 'd', text: 'It holds as normal — dominance only matters on the rare scan S and R meet.' }
        ],
        explain: 'Reset-dominant means R wins whenever S and R are both TRUE, and a switch left in RESET makes R TRUE on every scan — so the trip can never take hold. That\'s the lesson\'s warning: behind a maintained reset switch, a reset-dominant latch never holds the trip at all. The latch answers a TRUE on R, not a fresh press, so cycling the switch isn\'t what it waits for, and with R pinned TRUE the two meet on every scan the stat is tripped, not on a rare one. Holding until the stat clears and then releasing is how a set-dominant latch treats a held reset — not this one.',
        learnMore: { href: '/education/boolean-logic-latches.html#sr-latch', label: 'Boolean Logic & Latches — The SR latch' },
        tags: ['boolean-logic-latches', 'logic', 'latch']
    },

    // ── Small idioms ───────────────────────────────────────
    // The end-switch gotcha deliberately precedes bll-xor-disagreement:
    // that question's explanation mentions pairs that must never read
    // alike, which would hint this one in a sequential run.
    {
        type: 'gotcha',
        id: 'bll-damper-end-switch-xor',
        prompt: 'A two-position damper\'s open and closed end switches are wired into an <code>XOR</code> whose output drives a damper alarm. The damper is sitting healthy at full open, yet the alarm is lit. What\'s wrong?',
        snippet: '<pre class="quiz-snippet">OPEN END SW   (BI): TRUE\nCLOSED END SW (BI): FALSE\n      │ both into\n      ▼\nXOR → DMPR ALARM:   TRUE\n(damper at full open)</pre>',
        choices: [
            { id: 'a', text: 'The open end switch is lying — an XOR only goes TRUE when one of its signals is wrong.' },
            { id: 'b', text: 'The alarm needs a few seconds of delay, so the damper can finish its stroke first.' },
            { id: 'c', text: 'The XOR should be an AND, so the alarm needs both end switches TRUE to sound.' },
            { id: 'd', text: 'This pair should always disagree, so XOR TRUE is health — the alarm wants its FALSE.', correct: true }
        ],
        explain: 'Command versus status is a pair that should agree, so there an <code>XOR</code> TRUE is the alarm. A two-position damper\'s end switches are the other kind of pair: one should always read TRUE and the other FALSE, so <code>XOR</code> TRUE is health, and FALSE means a switch — or the actuator — is lying. The alarm belongs on the <code>XOR</code>\'s FALSE, through a <code>NOT</code>. The switches here are telling the truth, a delay can\'t help a damper that is sitting still, and an <code>AND</code> would catch both switches reading TRUE but miss both reading FALSE.',
        learnMore: { href: '/education/boolean-logic-latches.html#idioms', label: 'Boolean Logic & Latches — Small idioms' },
        tags: ['boolean-logic-latches', 'logic', 'xor', 'gotcha']
    },
    {
        type: 'mcq',
        id: 'bll-xor-disagreement',
        prompt: 'A fan\'s command (BO) and its proof contact (BI) are wired into one block whose output should go TRUE exactly when the two don\'t match — commanded with no proof, or proved with no command. Which block?',
        choices: [
            { id: 'a', text: 'AND — TRUE when both agree.' },
            { id: 'b', text: 'OR — TRUE when either is TRUE.' },
            { id: 'c', text: 'XOR — TRUE when the inputs disagree.', correct: true },
            { id: 'd', text: 'An SR latch — set on command, reset on proof.' }
        ],
        explain: 'XOR is the disagreement detector: TRUE only when its inputs differ. Command TRUE with status FALSE catches a broken belt or tripped overload; status TRUE with no command catches a welded contactor or a hand switch left in HAND. The same shape checks any pair of states that must never read alike. In practice the mismatch alarm waits a few seconds before sounding so the equipment has time to actually move — <a href="/education/timers-and-delays.html#proof">that proof window</a> is its own lesson in this chapter.',
        learnMore: { href: '/education/boolean-logic-latches.html#idioms', label: 'Boolean Logic & Latches — Small idioms' },
        tags: ['boolean-logic-latches', 'logic', 'xor']
    },
    {
        type: 'mcq',
        id: 'bll-feedback-wire-memory',
        prompt: 'The SR latch is the one block in the boolean family with memory: Q can sit TRUE with both inputs FALSE. Where does that memory come from?',
        choices: [
            { id: 'a', text: 'The trip stays TRUE in the alarm log, and the latch keeps reading it.' },
            { id: 'b', text: 'The controller re-runs the latch each scan until Q settles, then keeps it.' },
            { id: 'c', text: 'A hidden timer keeps Q TRUE after S drops, until R cancels the timer.' },
            { id: 'd', text: 'Its output feeds back into its own decision, carrying last scan\'s value.', correct: true }
        ],
        explain: 'A latch is secretly a loop: its output feeds back into its own decision, and a sheet resolves any feedback wire by letting it carry last scan\'s value. So each scan the latch decides from its own last-scan output, and that one-scan memory is exactly what lets Q hold. Nothing reads the trip back out of an alarm log, no timer is running, and the loop is not re-run until it settles: the feedback wire simply carries the previous scan\'s value.',
        learnMore: { href: '/education/boolean-logic-latches.html#idioms', label: 'Boolean Logic & Latches — Small idioms' },
        tags: ['boolean-logic-latches', 'logic', 'latch']
    }
];
