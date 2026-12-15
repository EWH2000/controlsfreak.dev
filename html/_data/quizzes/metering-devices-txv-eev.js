// Question bank for the TXVs vs. EEVs quiz, exposed to Nunjucks as
// `quizzes['metering-devices-txv-eev']`. Lives in _data/ so two
// consumers read one source: the page's inline JS (mounts the engine in
// the browser) and the FAQPage JSON-LD emitter in head.njk (indexable
// Q&A for search).
//
// Schema lives in html/scripts/quiz-engine.js's header. `id`s are
// kebab-case and stable across edits — they namespace the
// cf_quiz_metering-devices-txv-eev_* localStorage keys. Pairs with the
// TXVs vs. EEVs (Metering Devices) lesson; learnMore hrefs deep-link its
// <h2> anchors.
//
// The bank is deliberately larger than the page's defaultCount (10):
// the engine samples an overflowing bank, so each run draws a
// different subset (buildQueue() in quiz-engine.js). Coverage tracks
// the lesson's sections — what the metering device holds, the TXV's
// force balance and which way it moves on a load drop, the EEV's loop
// and its weak spots against the TXV, the two surfaces and one of the
// first things to check on a TXV that runs the wrong superheat, and
// the worked example's superheat arithmetic and needle motion. The
// surfaces question draws its wrong choices from both sides of the
// trade (a wrench move, a BMS habit, a belief about load), so the
// bulb is not the only choice a TXV could offer. Its wrench move
// tells a reader that turning the adjustment screw moves the
// superheat, as the EEV weak-spot question already does ("the wrench
// job is the TXV's"); neither names the spring the spring question
// asks about.
//
// The needle-motion question sits in the worked-example section its
// learnMore names, after the spring question. The two are written
// apart on purpose:
// its prompt says nothing of turns or a data sheet, and its explain
// ties "turns" to the adjustment screw without naming the spring or
// the target superheat the spring question asks about, so neither
// hands the other its answer in sequential or random order.
//
// Quiz prose is painted post-load (the units walker doesn't reach it),
// so temperatures carry static metric parentheticals per the
// metric-rounding policy — results close on the displayed operands.

module.exports = [
    // ── What the metering device does ──────────────────────
    {
        type: 'mcq',
        id: 'controlled-variable',
        prompt: 'Both a TXV and an EEV modulate how wide-open their port is. What variable are they modulating against — the thing they\'re trying to hold at a target?',
        choices: [
            { id: 'a', text: 'Discharge (head) pressure.' },
            { id: 'b', text: 'Evaporator-outlet superheat.', correct: true },
            { id: 'c', text: 'Condenser-outlet subcooling.' },
            { id: 'd', text: 'Compressor motor current.' }
        ],
        explain: 'Both valves modulate to hold evaporator-outlet superheat. Too little feed and the coil starves (superheat climbs); too much and liquid escapes the coil (superheat falls toward zero, then negative — floodback). The valve\'s whole job is keeping that number sitting at the target as load drifts. A fixed orifice can\'t — it has no feedback.',
        learnMore: { href: '/education/metering-devices-txv-eev.html#what-it-does', label: 'TXVs vs. EEVs — What the metering device does' },
        tags: ['refrigeration', 'metering']
    },

    // ── The TXV ────────────────────────────────────────────
    {
        type: 'mcq',
        id: 'txv-opens',
        prompt: 'Inside a TXV, three forces act on the diaphragm. Which force pushes the port OPEN?',
        choices: [
            { id: 'a', text: 'The adjustable spring that sets the target superheat.' },
            { id: 'b', text: 'The sensing-bulb pressure on top of the diaphragm.', correct: true },
            { id: 'c', text: 'The evaporator pressure from the external equalizer.' },
            { id: 'd', text: 'The high-side liquid pressure at the valve inlet.' }
        ],
        explain: 'The sensing bulb, strapped to the suction line, holds a refrigerant charge whose saturation pressure tracks the line temperature. That pressure, carried through the capillary, pushes DOWN on the top of the diaphragm — the opening force. A warmer bulb means more downward force, so the port opens and feeds more. The spring and the evaporator pressure on the bottom are the closing forces.',
        learnMore: { href: '/education/metering-devices-txv-eev.html#txv', label: 'TXVs vs. EEVs — The TXV' },
        tags: ['refrigeration', 'metering', 'txv']
    },
    {
        type: 'mcq',
        id: 'txv-closes',
        prompt: 'Which forces push a TXV\'s port toward CLOSED?',
        choices: [
            { id: 'a', text: 'The sensing-bulb pressure alone, fed through the capillary.' },
            { id: 'b', text: 'The adjustable spring plus the evaporator pressure.', correct: true },
            { id: 'c', text: 'The weight of the capillary tube on the diaphragm.' },
            { id: 'd', text: 'The discharge (head) pressure from the compressor.' }
        ],
        explain: 'On the bottom of the diaphragm, two forces push up (closing): the adjustable spring and the evaporator pressure fed to the lower chamber through the equalizer. The diaphragm settles where the bulb pressure on top balances the spring-plus-evaporator pressure on the bottom, and the needle settles into a matching port position. The whole thing is a control loop made of metal.',
        learnMore: { href: '/education/metering-devices-txv-eev.html#txv', label: 'TXVs vs. EEVs — The TXV' },
        tags: ['refrigeration', 'metering', 'txv']
    },
    {
        type: 'mcq',
        id: 'txv-load-drop',
        prompt: 'A milder day drops the load on a TXV-fed evaporator, and liquid starts lingering further into the coil. Which way does the valve move, and what moves it?',
        choices: [
            { id: 'a', text: 'It closes a touch: the bulb runs cooler, so its pressure falls.', correct: true },
            { id: 'b', text: 'It closes a touch: the bulb runs warmer, so its pressure rises.' },
            { id: 'c', text: 'It opens wider: suction pressure falls, so less force closes it.' },
            { id: 'd', text: 'It opens wider: the coil needs more feed to finish its boiling.' }
        ],
        explain: 'Less load means less boiling per pound of liquid fed, so liquid lingers and the suction line at the bulb runs cooler. The bulb charge cools with it, its pressure falls, the spring and evaporator pressure push the diaphragm up, and the port closes a touch — until the coil catches up and superheat settles back near its target with a smaller mass flow. Lingering liquid is a sign of too much feed, not too little; suction pressure changes only slightly on a load drop, so it is the bulb that tips the balance; and a warmer bulb would open the port, not close it.',
        learnMore: { href: '/education/metering-devices-txv-eev.html#txv', label: 'TXVs vs. EEVs — The TXV' },
        tags: ['refrigeration', 'metering', 'txv']
    },
    {
        type: 'tf',
        id: 'txv-no-power',
        prompt: 'A TXV needs no power supply, controller, or setpoint entry — it does its modulating continuously and silently as a self-contained mechanical loop.',
        answer: true,
        explain: 'True. The bulb, capillary, diaphragm, spring, and needle form a complete feedback loop with no electronics. Load drifts, the bulb temperature follows, the force balance shifts, the port repositions — all mechanically. That self-sufficiency is the TXV\'s charm and also its limit: there\'s nothing to put on a network, so a BMS watching a TXV unit sees only suction and discharge pressure.',
        learnMore: { href: '/education/metering-devices-txv-eev.html#txv', label: 'TXVs vs. EEVs — The TXV' },
        tags: ['refrigeration', 'metering', 'txv']
    },
    {
        type: 'mcq',
        id: 'txv-spring-sets-target',
        prompt: 'On a TXV, what sets the TARGET superheat the valve holds?',
        choices: [
            { id: 'a', text: 'The length of the capillary tube from the bulb.' },
            { id: 'b', text: 'The spring tension, set with an adjustment screw.', correct: true },
            { id: 'c', text: 'The size of the sensing bulb on the suction line.' },
            { id: 'd', text: 'The external equalizer line\'s diameter.' }
        ],
        explain: 'The spring sets the target. More spring force means a higher superheat target, because the bulb has to get warmer — more downward force — to balance it. Techs turn an adjustment screw in fractions of a turn to change it; the data sheet gives the degrees of superheat per turn. There\'s no keypad — adjusting a TXV target is a wrench job, which is exactly where the EEV\'s changeable setpoint becomes an advantage.',
        learnMore: { href: '/education/metering-devices-txv-eev.html#txv', label: 'TXVs vs. EEVs — The TXV' },
        tags: ['refrigeration', 'metering', 'txv']
    },
    {
        type: 'mcq',
        id: 'txv-external-equalizer',
        prompt: 'What does a TXV\'s external equalizer line do?',
        choices: [
            { id: 'a', text: 'It bleeds excess high-side head pressure back to the suction line.' },
            { id: 'b', text: 'It feeds suction pressure, tapped near the bulb, to the lower chamber.', correct: true },
            { id: 'c', text: 'It equalizes pressure between the high and low sides during the off cycle.' },
            { id: 'd', text: 'It tops up the sensing bulb\'s charge from the suction line.' }
        ],
        explain: 'Without the equalizer, the lower chamber feels the pressure right at the valve outlet — which, on a system with much evaporator pressure drop (a multi-circuit distributor, say), is meaningfully different from the pressure where the bulb actually lives. The external equalizer taps the suction line near the bulb and feeds that pressure to the lower chamber, so the force balance reflects the coil outlet. Tiny systems may use internally-equalized TXVs and skip it.',
        learnMore: { href: '/education/metering-devices-txv-eev.html#txv', label: 'TXVs vs. EEVs — The TXV' },
        tags: ['refrigeration', 'metering', 'txv']
    },
    {
        type: 'gotcha',
        id: 'txv-bulb-lookalike',
        prompt: 'On a packaged unit you spot a small bulb strapped tight to a line, fed by a thin tube into a body lower down. It looks like a duct-mounted return-air temperature sensor. What tells you it\'s a TXV sensing bulb instead?',
        snippet: '<pre class="quiz-snippet">seen:  small bulb strapped to a line\n       thin tube → body below\nlooks: like a strap-on temp sensor</pre>',
        choices: [
            { id: 'a', text: 'Nothing — a TXV bulb is just a strap-on temperature sensor.' },
            { id: 'b', text: 'It\'s on bare copper, and the body is piped, not wired.', correct: true },
            { id: 'c', text: 'The strap — a temperature sensor is never strapped to a line.' },
            { id: 'd', text: 'The bulb would be on the liquid line, not the suction line.' }
        ],
        explain: 'The silhouette really is the same as a strap-on temperature sensor — bulb on a line, thin lead into a box. The cue is what the bulb touches and what the body connects to: bare copper suction line (not duct wrap) and refrigerant pipe connections (not low-voltage wiring). The TXV bulb sits on the suction line just downstream of the evaporator. People who\'ve lived in BMS land but not in mechanical rooms mistake it once — and never again.',
        learnMore: { href: '/education/metering-devices-txv-eev.html#txv', label: 'TXVs vs. EEVs — The TXV' },
        tags: ['refrigeration', 'metering', 'txv', 'field']
    },

    // ── The EEV ────────────────────────────────────────────
    {
        type: 'mcq',
        id: 'eev-computes-superheat',
        prompt: 'How does an EEV\'s controller know the superheat it\'s controlling to?',
        choices: [
            { id: 'a', text: 'A sensing bulb on the suction line feeds it, same as a TXV.' },
            { id: 'b', text: 'It reads suction pressure and temperature: SH = T − T_sat(P).', correct: true },
            { id: 'c', text: 'It measures the valve position and infers superheat from it.' },
            { id: 'd', text: 'It reads only a pressure transducer on the discharge line.' }
        ],
        explain: 'The EEV replaces the mechanical force balance with a digital loop. A pressure transducer and a temperature sensor on the suction line wire into the controller; it computes saturation temperature from the pressure, subtracts from the measured temperature to get superheat, compares to a setpoint parameter, and commands the stepper a few steps wider or tighter. From the BMS you see superheat actual, superheat setpoint, and valve position as points.',
        learnMore: { href: '/education/metering-devices-txv-eev.html#eev', label: 'TXVs vs. EEVs — The EEV' },
        tags: ['refrigeration', 'metering', 'eev']
    },
    {
        type: 'tf',
        id: 'eev-holds-position',
        prompt: 'When power is removed, an EEV\'s stepper motor holds its last commanded position rather than springing fully open or fully closed.',
        answer: true,
        explain: 'True. The stepper holds position with no power — last commanded step stays put. That\'s worth knowing during troubleshooting: an EEV doesn\'t fail to a default opening the way some actuators do, so "where is it parked" depends on what it was last told. A typical EEV port has anywhere from a few hundred to a few thousand discrete steps from fully closed to fully open — that\'s the resolution the control loop works with.',
        learnMore: { href: '/education/metering-devices-txv-eev.html#eev', label: 'TXVs vs. EEVs — The EEV' },
        tags: ['refrigeration', 'metering', 'eev']
    },
    {
        type: 'mcq',
        id: 'eev-weak-spot',
        prompt: 'An EEV\'s electronics buy it real advantages over a TXV, and they bring weak spots of their own. Which of these is one of the EEV\'s weak spots?',
        choices: [
            { id: 'a', text: 'Its superheat target stays fixed, whatever the operating load.' },
            { id: 'b', text: 'Its response to a load step trails a bulb and diaphragm\'s.' },
            { id: 'c', text: 'Its sensors can drift unseen until something downstream complains.', correct: true },
            { id: 'd', text: 'Its superheat target can be changed only with a wrench and a screw.' }
        ],
        explain: 'The EEV\'s weak spots are the ones electronics tend to have: a sensor that drifts is invisible until something downstream complains, and a control algorithm that hunts will hunt with no mechanical damping to save it. The other three are its advantages turned backwards — an EEV reacts faster to a load step, can hold a different superheat at different operating conditions (a lower one at low load, say), and takes a new target without a wrench. The wrench job is the TXV\'s.',
        learnMore: { href: '/education/metering-devices-txv-eev.html#eev', label: 'TXVs vs. EEVs — The EEV' },
        tags: ['refrigeration', 'metering', 'eev']
    },
    {
        type: 'gotcha',
        id: 'eev-out-of-authority',
        prompt: 'On a trend graphic, an EEV\'s valve position is pinned hard at 100% open while superheat stays stubbornly above setpoint. The stepper is moving fine on command. What does this say?',
        snippet: '<pre class="quiz-snippet">valve position:  100%  (hard rail)\nsuperheat:       above setpoint, not falling\nstepper:         responds to commands</pre>',
        choices: [
            { id: 'a', text: 'The EEV is overfeeding — wide open means too much refrigerant.' },
            { id: 'b', text: 'The loop has run out of authority — feed isn\'t the limit anymore.', correct: true },
            { id: 'c', text: 'Normal — a healthy EEV sits at 100% open most of the time.' },
            { id: 'd', text: 'The stepper has failed closed and the position reading is false.' }
        ],
        explain: 'When valve position hard-rails at 0% or 100% with superheat still off-target, the loop is out of authority: it has opened (or closed) as far as it can and the process variable still won\'t come to setpoint, so the problem is no longer the metering device\'s opening. Wide open + high superheat means the coil simply isn\'t getting enough refrigerant for reasons upstream of the valve — undercharge, a restriction, a mis-measured load, or a drifting sensor. Chasing the valve is the wrong move.',
        learnMore: { href: '/education/metering-devices-txv-eev.html#eev', label: 'TXVs vs. EEVs — The EEV' },
        tags: ['refrigeration', 'metering', 'eev', 'troubleshooting']
    },

    // ── Same job, two different surfaces ───────────────────
    {
        type: 'gotcha',
        id: 'txv-off-target-first-move',
        prompt: 'A TXV-fed packaged unit is running its superheat off target, and a recheck later finds it still off. Which of these is one of the first moves worth making?',
        snippet: '<pre class="quiz-snippet">unit:    packaged, TXV-fed\nSH:      off target\nrecheck: still off target</pre>',
        choices: [
            { id: 'a', text: 'Check the BMS: it trends the TXV\'s valve position for you.' },
            { id: 'b', text: 'Leave it: a TXV\'s superheat just floats with the load.' },
            { id: 'c', text: 'Check the bulb: loose straps and lost bulb charges are common.', correct: true },
            { id: 'd', text: 'Turn the adjustment screw until the numbers come back right.' }
        ],
        explain: 'The bulb\'s spot on the suction line is one of the first things to check when a TXV runs the wrong superheat: a loose strap, missing insulation and a lost bulb charge are all common. Turning the screw until the numbers come back right retunes a valve that may be working fine, faithfully answering a bulb that no longer reads the line. Leaving it rests on a false belief too: a TXV doesn\'t let superheat float with the load. It modulates to hold its target, so a load swing moves superheat only until the system settles back near that target, and this one was still off at the recheck. And a TXV puts no position on a network; on the refrigerant side, a BMS watching a TXV unit usually sees only suction and discharge pressure.',
        learnMore: { href: '/education/metering-devices-txv-eev.html#surfaces', label: 'TXVs vs. EEVs — Same job, two different surfaces' },
        tags: ['refrigeration', 'metering', 'txv', 'field', 'troubleshooting']
    },

    // ── A worked example ───────────────────────────────────
    {
        type: 'numeric',
        id: 'eev-superheat-error',
        prompt: 'An R-410A split system runs an EEV with a 10 °F (5.6 °C) superheat setpoint. After a load drop, the pressure transducer reads 118 psig (814 kPag), where R-410A saturates at 40 °F (4.4 °C), and the suction-line temperature sensor reads 47 °F (8.3 °C). How many degrees below setpoint is the superheat the controller computes? Enter the answer in °F.',
        answer: 3,
        tolerance: 0.5,
        unit: '°F',
        explain: 'The controller subtracts: superheat = 47 − 40 = 7 °F (in SI: 8.3 − 4.4 = 3.9 °C), which is 10 − 7 = 3 °F below setpoint (in SI: 5.6 − 3.9 = 1.7 °C). Superheat below setpoint means the coil is being fed more than it can boil, so the algorithm decrements the port-position command a few steps, the stepper drives the needle in, and superheat climbs back to setpoint. Reading falling superheat as a call for more feed gets the direction backwards.',
        learnMore: { href: '/education/metering-devices-txv-eev.html#worked-example', label: 'TXVs vs. EEVs — A worked example' },
        tags: ['refrigeration', 'metering', 'eev']
    },
    {
        type: 'tf',
        id: 'txv-needle-motion',
        prompt: 'As a TXV modulates, it moves its port by rotating its needle a little further into or out of the seat.',
        answer: false,
        explain: 'False. The needle hangs off the diaphragm and slides straight up and down with it; nothing in that stroke rotates. As the force balance shifts, the diaphragm moves a little and the needle rides with it — a sliver of lift out of its total travel. "Turns" belong to the adjustment screw, a tech\'s wrench job, not part of the valve\'s own modulating.',
        learnMore: { href: '/education/metering-devices-txv-eev.html#worked-example', label: 'TXVs vs. EEVs — A worked example' },
        tags: ['refrigeration', 'metering', 'txv']
    }
];
