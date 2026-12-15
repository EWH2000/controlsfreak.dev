// Question bank for the Sequencing Scenarios field drill, exposed to
// Nunjucks as `quizzes['sequencing-scenarios']`. See the sibling
// modbus-decoding.js header for the data-vs-template rationale.
//
// Field drill (no single paired lesson): how real sequences of operation
// behave — chiller / boiler plant staging and deadbands, AHU economizer
// changeover, dehumidification + reheat cascades, and lead/lag rotation.
// Explanations are inline; learnMore points only at pages that exist and
// genuinely cover the concept, deep-linked to the relevant section where
// the lesson has one.
//
// Coverage: plant staging (the deadband, lead/lag rotation and keeping a
// standby honest), the AHU economizer (damper assembly and the mixing
// arithmetic, the changeover decision, where free cooling sits in the
// cooling sequence, field failures and the low limit), dehumidification
// and reheat, and the boiler plant's reset schedule. The
// learnMore anchors deep-link to each lesson's own section ids.

module.exports = [
    // ── Plant staging: why stage at all ───────────────────
    {
        type: 'mcq',
        id: 'why-stage-plant',
        prompt: 'A chilled-water plant has three identical 200-ton chillers. At a 250-ton load, why run two chillers part-loaded instead of one chiller maxed plus a second barely on?',
        choices: [
            { id: 'a', text: 'Chillers are most efficient at 100% load, so you always run as few as possible at full tilt.' },
            { id: 'b', text: 'Many chillers are most efficient at part load, so splitting 250 tons keeps both in an efficient band.', correct: true },
            { id: 'c', text: 'Running two chillers at once is what prevents the chilled-water pumps from cavitating at 250 tons.' },
            { id: 'd', text: 'It makes no difference: the plant draws the same total kW however the 250 tons is split between machines.' }
        ],
        explain: 'A common surprise: many chillers post their best kW/ton <em>below</em> full load, not at it, because condenser-water relief and reduced compressor lift help at part load. Splitting 250 tons as 125+125 can land both machines in a sweeter efficiency band than one at 200 and one at 50 — and you gain redundancy and gentler wear. That\'s the trade staging logic manages: the energy cost of an extra running machine vs. the efficiency and reliability of not pinning one unit at its limit. The optimum is plant-specific (read the kW/ton curves), but "fewest machines at full load" is not automatically best.',
        learnMore: { href: '/education/equipment-staging.html', label: 'Equipment Staging' },
        tags: ['sequencing-scenarios', 'staging', 'chiller-plant']
    },

    // ── Plant staging: anti short-cycle deadband ──────────
    {
        type: 'mcq',
        id: 'stage-deadband-purpose',
        prompt: 'A staging sequence stages UP at 95% of running capacity and stages DOWN at 40%. Why the wide gap instead of, say, up at 80% and down at 78%?',
        choices: [
            { id: 'a', text: 'The numbers are arbitrary; up at 80% and down at 78% would stage the plant every bit as well.' },
            { id: 'b', text: 'The gap is a deadband that stops the plant hunting (staging a unit on and off around one threshold).', correct: true },
            { id: 'c', text: 'Staging down at 40% rather than 78% keeps the running chillers warmer between stage changes.' },
            { id: 'd', text: 'The wide gap is required to keep the chilled-water pumps primed while chillers stage on and off.' }
        ],
        explain: 'If stage-up and stage-down sat right next to each other, a load hovering near the threshold would stage a machine on, drop the running %, immediately satisfy stage-down, stage it off, climb back up… short-cycling that wears compressors and never settles. The separation between the two thresholds is a <strong>deadband</strong>, and it\'s reinforced by a <em>minimum stage time</em> (a freshly-started machine must run N minutes before it\'s eligible to stage off) and a <em>stage delay</em> (the load must persist before adding capacity). Together they trade a little tightness for stability.',
        learnMore: { href: '/education/equipment-staging.html', label: 'Equipment Staging' },
        tags: ['sequencing-scenarios', 'staging', 'deadband']
    },

    // ── Plant staging: lead/lag rotation ──────────────────
    {
        type: 'tf',
        id: 'leadlag-rotation-runtime',
        prompt: 'With three equal chillers, always keeping the same unit as "lead" is fine as long as it\'s the newest machine.',
        answer: false,
        explain: 'Rotate the lead. If one machine is always first on and last off, it racks up the runtime hours and wear while its siblings sit; you get one worn-out chiller and two nearly-new ones, and your redundancy quietly erodes because the lead is the one most likely to fail. Lead/lag <strong>rotation</strong> — by runtime hours, by a schedule, or on each start — equalizes wear across the fleet so the machines age together and any one can cover. "Newest machine leads" just guarantees the newest becomes the most-worn first.',
        learnMore: { href: '/education/equipment-staging.html', label: 'Equipment Staging' },
        tags: ['sequencing-scenarios', 'staging', 'lead-lag']
    },

    // ── Economizer: changeover concept ────────────────────
    {
        type: 'mcq',
        id: 'economizer-what-it-does',
        prompt: 'An AHU economizer "changes over" to economizer mode. What is it actually doing?',
        choices: [
            { id: 'a', text: 'Switching the chiller over to a more efficient refrigerant whenever the outdoor air is cool.' },
            { id: 'b', text: 'Opening the outdoor-air dampers to cool with outdoor air, holding mechanical cooling back.', correct: true },
            { id: 'c', text: 'Shutting the AHU off while the outdoor air is cool, to save both fan and cooling energy.' },
            { id: 'd', text: 'Reversing the supply and return fans so outdoor air is drawn in through the return duct.' }
        ],
        explain: 'When outdoor air is cool (and, for an enthalpy economizer, dry) enough, the economizer brings in more outdoor air and lets it carry the cooling load instead of the compressor — "free cooling." The outdoor and return dampers modulate together (more OA, less return) while mechanical cooling is held back or staged off. The whole sequence hinges on the <strong>changeover decision</strong>: is outdoor air actually a better source than recirculated return air right now? Get that decision wrong and you either miss free cooling or drag in hot, humid air and pay to recondition it.',
        learnMore: { href: '/education/economizers.html#damper-assembly', label: 'Economizers — One Signal, Three Dampers' },
        tags: ['sequencing-scenarios', 'economizer', 'ahu']
    },

    // ── Economizer: dry-bulb vs enthalpy changeover ───────
    {
        type: 'mcq',
        id: 'economizer-enthalpy-vs-drybulb',
        prompt: 'In a hot-humid climate, a dry-bulb economizer changeover (e.g. "economize below 65°F (18.3 °C) OA") sometimes still drags the coil into a losing fight. Why does enthalpy changeover do better?',
        choices: [
            { id: 'a', text: 'Enthalpy sensors are simply more accurate thermometers, so the changeover point itself is more trustworthy.' },
            { id: 'b', text: 'Dry-bulb ignores moisture; enthalpy changeover compares total heat, so it rejects humid air dry-bulb would admit.', correct: true },
            { id: 'c', text: 'Enthalpy changeover opens the outdoor-air dampers faster, so free cooling picks up the load before the coil has to.' },
            { id: 'd', text: 'Dry-bulb changeover only works in winter, when the outdoor air is always the cooler source.' }
        ],
        explain: 'A dry-bulb decision looks only at temperature, but the cooling coil has to remove <em>total</em> heat — sensible plus latent. Outdoor air at 64°F (17.8 °C) and 90% RH holds a lot of moisture, so its enthalpy can exceed that of warmer-but-drier return air; admit it and the coil now has to wring out all that water (latent load) on top of cooling, which can cost more than just recirculating. <strong>Enthalpy</strong> (or differential-enthalpy) changeover compares total heat content of outdoor vs. return air and only economizes when outdoor air is genuinely the lower-enthalpy source. The cost is humidity sensors, which drift and need care — the classic reason a "smart" enthalpy economizer underperforms a simple dry-bulb one.',
        learnMore: { href: '/education/economizers.html#changeover', label: 'Economizers — The Changeover Decision' },
        tags: ['sequencing-scenarios', 'economizer', 'enthalpy']
    },

    // ── Economizer: low-limit / freeze (gotcha) ───────────
    {
        type: 'gotcha',
        id: 'economizer-low-limit',
        prompt: 'On a 20°F (−6.7 °C) morning the economizer is commanding the outdoor-air dampers wide open chasing a cool supply-air setpoint, and the mixed-air temperature is dropping toward freezing. What\'s missing from the sequence?',
        snippet: '<pre class="quiz-snippet">OA temp:        20°F / −6.7 °C\nOA damper:      100% open (economizing)\nmixed-air temp: 38°F / 3.3 °C and falling →\nlow-limit / mixed-air lockout:  ?</pre>',
        choices: [
            { id: 'a', text: 'Nothing: colder outdoor air just means more free cooling, so the dampers are right to stay wide open.' },
            { id: 'b', text: 'A mixed-air low-limit override that drives the dampers toward minimum, whatever the cooling demand.', correct: true },
            { id: 'c', text: 'A supply-fan speed override that runs the fan faster to warm the mixed air back up.' },
            { id: 'd', text: 'Opening the return dampers fully as well, so both sets of dampers sit wide open together.' }
        ],
        explain: 'Free cooling has a floor. A correct economizer sequence carries a <strong>low-limit</strong>: a mixed-air (or discharge) temperature override that forces the outdoor dampers back toward minimum position when mixed-air drops too low, plus a freeze stat as the hard backstop, plus an outdoor-air-temperature lockout that disables economizing below a setpoint. Without them, the loop happily drives the dampers wide chasing a cold supply target on a frigid morning and freezes a hydronic coil. The economizer\'s job is "use cool air <em>when safe</em>," and the low-limit is the "when safe" half.',
        learnMore: { href: '/education/economizers.html#field-failures', label: 'Economizers — Where Economizers Fail in the Field' },
        tags: ['sequencing-scenarios', 'economizer', 'freeze-protection']
    },

    // ── Dehumidification: overcool-and-reheat ─────────────
    {
        type: 'mcq',
        id: 'dehum-reheat-cascade',
        prompt: 'A space holds 74°F (23.3 °C) but humidity creeps up. The dehumidification sequence over-cools the supply air, then reheats it. Why deliberately cool past setpoint only to heat back up?',
        choices: [
            { id: 'a', text: 'It\'s a control error: cooling and heating the same air at once only wastes energy, so it should never happen.' },
            { id: 'b', text: 'Cooling below dew point condenses moisture out; reheat warms the dry air without re-adding water.', correct: true },
            { id: 'c', text: 'Reheat is only there to protect the coil from freezing while the sequence drives it colder than comfort needs.' },
            { id: 'd', text: 'The space sensor is reading the wrong value, and the over-cooling is the loop chasing that bad reading.' }
        ],
        explain: 'You can\'t remove moisture without taking the air below its <strong>dew point</strong> — that\'s what makes water condense on the coil and drain away. To dry the air hard you drive the coil colder than comfort temperature needs, which removes latent load but leaves the supply air too cold. <em>Reheat</em> then warms that now-dry air back up to a neutral delivery temperature, so the room gets dehumidified air at a comfortable temperature instead of cold clammy air. It costs energy (you\'re heating air you just paid to cool), which is why reheat is metered carefully and why dew-point-aware control matters — but for humidity control there\'s no way around going below dew point first.',
        learnMore: { href: '/education/psychrometrics-basics.html', label: 'Psychrometrics Basics' },
        tags: ['sequencing-scenarios', 'dehumidification', 'reheat']
    },

    // ── Dehumidification: dew point is the lever ──────────
    {
        type: 'tf',
        id: 'dehum-watch-dewpoint',
        prompt: 'To judge whether a space will feel muggy or condensation will form on cold surfaces, dew point is a more direct number to watch than relative humidity.',
        answer: true,
        explain: 'Dew point is an <em>absolute</em> measure of how much moisture the air actually holds; relative humidity is moisture <em>relative to the current temperature</em>, so the same RH means very different real moisture at 60°F vs 80°F. Condensation forms whenever a surface drops below the air\'s dew point — so dew point directly predicts sweating windows, cold-supply-duct drips, and pool-room fog. Two rooms at "50% RH" can have very different dew points and very different mugginess. Controls that target a dew-point setpoint hold real comfort better than ones chasing RH, which moves every time the temperature does.',
        learnMore: { href: '/education/psychrometrics-basics.html', label: 'Psychrometrics Basics' },
        tags: ['sequencing-scenarios', 'dehumidification', 'dew-point']
    },

    // ── Boiler plant: reset + condensing (numeric-ish mcq) ─
    {
        type: 'mcq',
        id: 'hw-reset-condensing-boiler',
        prompt: 'A condensing boiler plant runs an outdoor-air-reset hot-water schedule: colder outside ⇒ higher supply temp. Why also keep return-water temperature as LOW as the load allows?',
        choices: [
            { id: 'a', text: 'Low return water prevents the pumps from overheating as the reset schedule pushes supply water hotter in cold weather.' },
            { id: 'b', text: 'A condensing boiler only reaches its high efficiency with return water cool enough (roughly below ~130°F / ~54 °C) to condense flue-gas water vapor.', correct: true },
            { id: 'c', text: 'Low return water is required to satisfy the freeze stat, whatever supply temperature the outdoor-air reset schedule is asking for.' },
            { id: 'd', text: 'It has no effect: boiler efficiency depends only on the supply temperature that the outdoor-air reset schedule sets.' }
        ],
        explain: 'A condensing boiler earns its name (and its efficiency premium) by cooling the flue gas enough to condense the water vapor in it and capture that latent heat — but that only happens when the <strong>return</strong> water is below the flue-gas dew point, roughly the mid-120s to low-130s °F. Run the return hot and the boiler never condenses; you\'ve bought a condensing boiler and operate it like a conventional one. So the sequence pairs outdoor-air-reset (lowest supply temp that still meets load) with system design that keeps return water low — wide ΔT, no needless bypass — to stay in the condensing band as much of the season as possible.',
        learnMore: { href: '/education/setpoint-math-reset.html#reset', label: 'Setpoint Math — The Linear Reset' },
        tags: ['sequencing-scenarios', 'boiler-plant', 'reset']
    },

    // ── AHU: supply-air-temp reset interaction ────────────
    {
        type: 'mcq',
        id: 'sat-reset-vs-dehum-conflict',
        prompt: 'A VAV AHU uses supply-air-temperature reset (warm the supply air up when zones aren\'t calling hard, to save energy). On a humid day this can backfire. Why?',
        choices: [
            { id: 'a', text: 'Resetting the supply air warmer pushes the cooling coil toward freezing, so it ices over on a humid day.' },
            { id: 'b', text: 'The reset lifts the coil leaving temperature above the air\'s dew point, so the coil stops dehumidifying.', correct: true },
            { id: 'c', text: 'Warmer supply air leaves the VAV boxes unable to open far enough to keep the zones satisfied.' },
            { id: 'd', text: 'Warmer supply air always uses more fan energy, and on a humid day that outweighs what the reset saves.' }
        ],
        explain: 'Supply-air-temp reset saves reheat and chiller energy by not over-cooling when the zones don\'t need it — great for <em>sensible</em> load. But dehumidification depends on the coil running <strong>below the dew point</strong>; reset the supply air warm enough and the coil leaving temp rises above dew point and latent removal stops. On a humid day the zones can be satisfied for temperature while space humidity quietly climbs. That\'s why good SAT-reset sequences include a humidity high-limit that suspends or limits the reset when space (or return) RH/dew-point rises — the two objectives, energy and moisture, pull against each other and the sequence has to arbitrate.',
        learnMore: { href: '/education/psychrometrics-basics.html', label: 'Psychrometrics Basics' },
        tags: ['sequencing-scenarios', 'ahu', 'sat-reset']
    },

    // ── Economizer: the mixing arithmetic, run backwards ──
    {
        type: 'numeric',
        id: 'economizer-oa-percent',
        prompt: 'On a cool morning the outdoor air is 55 °F (12.8 °C) and the return air is 75 °F (23.9 °C). The economizer loop wants 60 °F (15.6 °C) mixed air. Assuming a straight-line mix, what percent outdoor air should the dampers deliver?',
        answer: 75,
        tolerance: 1,
        unit: '% OA',
        inputmode: 'decimal',
        explain: 'Free cooling is the mixing-box arithmetic run backwards: <code>% OA = (MA − RA) ÷ (OA − RA) × 100</code>. Here that is (60 − 75) ÷ (55 − 75) × 100 = 75 %, or (15.6 − 23.9) ÷ (12.8 − 23.9) × 100 ≈ 75 % in metric. Three-quarters outdoor air lands on the mixed-air setpoint, so the coil valve never has to open. The dampers still never close below minimum position while the building is occupied.',
        learnMore: { href: '/education/economizers.html#damper-assembly', label: 'Economizers — One Signal, Three Dampers' },
        tags: ['sequencing-scenarios', 'economizer', 'mixing']
    },

    // ── Economizer: where free cooling sits in the sequence ─
    {
        type: 'mcq',
        id: 'economizer-first-stage',
        prompt: 'An air handler calls for cooling on a mild day, and the changeover check says outdoor air is a better deal than return air. What does the sequence do first?',
        choices: [
            { id: 'a', text: 'Starts the first compressor stage or opens the chilled-water valve, with the dampers held at minimum.' },
            { id: 'b', text: 'Modulates the dampers up from minimum toward 100 % outdoor air, keeping mechanical cooling off for now.', correct: true },
            { id: 'c', text: 'Runs mechanical cooling and the dampers together, so neither one has to carry the whole load.' },
            { id: 'd', text: 'Drives the dampers to 100 % outdoor air at once and holds them there until the call ends.' }
        ],
        explain: 'When the unit needs cooling and the changeover gate is open, free cooling is stage one: the dampers modulate up from minimum to hold the mixed-air setpoint, and mechanical cooling stays off. Only when the dampers reach 100 % outdoor air and the load is still unmet does the compressor or chilled-water valve join in. An integrated economizer then keeps the dampers open while mechanical cooling makes up the difference; an older non-integrated unit snaps the dampers back to minimum the moment the first compressor stage starts.',
        learnMore: { href: '/education/economizers.html#first-stage', label: 'Economizers — First Stage of Cooling' },
        tags: ['sequencing-scenarios', 'economizer', 'staging']
    },

    // ── Economizer: stuck dampers show up in MA-T (gotcha) ─
    {
        type: 'gotcha',
        id: 'economizer-stuck-damper-trend',
        prompt: 'A tech commands the economizer to 100 % outdoor air on a cool day. The trend shows mixed-air temperature sitting right on return-air temperature. What does that say?',
        snippet: '<pre class="quiz-snippet">cmd:   OA damper 100 %\nOA-T:  cool\nRA-T:  warm\nMA-T:  tracks RA-T</pre>',
        choices: [
            { id: 'a', text: 'The economizer is working, and mixed air is simply slow to settle after the command.' },
            { id: 'b', text: 'The blades never moved: with the dampers truly open, mixed air would track outdoor air.', correct: true },
            { id: 'c', text: 'The mixed-air sensor is the problem, so that reading proves nothing about damper position.' },
            { id: 'd', text: 'The dampers are hunting, and the mixed-air reading averages out to return-air temperature.' }
        ],
        explain: 'The command is a wish; mixed-air temperature is the witness, because the same mixing arithmetic that sizes the damper position also predicts what the sensor should read. Commanded to 100 % on a cool day with MA-T on top of RA-T, the blades never moved: a seized actuator, a broken linkage or a loose set screw. Hunting would show as mixed air swinging, not sitting still, and a settling delay would not hold it on return-air temperature. The same check run the other way catches a damper stuck open on a cold morning.',
        learnMore: { href: '/education/economizers.html#field-failures', label: 'Economizers — Where Economizers Fail in the Field' },
        tags: ['sequencing-scenarios', 'economizer', 'diagnosis']
    },

    // ── Economizer: worst-case dry-bulb limit (True) ──────
    {
        type: 'tf',
        id: 'economizer-worst-case-limit',
        prompt: 'A building with no humidity sensor can still keep its economizer from importing heat, by setting a fixed dry-bulb changeover limit near 62.4 °F (16.9 °C) for a 75 °F (23.9 °C), 50 % RH return, at the price of giving up some warm-but-dry free-cooling hours.',
        answer: true,
        explain: 'Below that dry-bulb temperature even saturated outdoor air carries less total heat than the return air, so no humidity can make economizing a bad deal. The psychrometrics are done once, on paper, and the limit is set at the worst case. The price is the warm-but-dry mornings that an enthalpy changeover would have used, but the economizer can never be tricked into heating the building with "free cooling." It is also why a trustworthy humidity sensor is the real upgrade: without one, the worst-case limit is the safe choice.',
        learnMore: { href: '/education/economizers.html#changeover', label: 'Economizers — The Changeover Decision' },
        tags: ['sequencing-scenarios', 'economizer', 'enthalpy']
    },

    // ── Plant staging: a standby that never runs (False) ──
    {
        type: 'tf',
        id: 'standby-never-runs',
        prompt: 'An idle standby pump that never runs is being preserved, so keeping it out of the lead rotation is the safe way to protect it for the day it is needed.',
        answer: false,
        explain: 'A pump that never runs is not being preserved; it is deteriorating a different way. Bearings take a set and seals dry out, so the day it is finally called on is the day you find it does not work. Rotating the lead, ideally by accumulated runtime, keeps every unit proven, and many sequences add a brief scheduled exercise of an idle pump for the same reason. Redundancy is only real if the standby has been run and the swap to it is automatic.',
        learnMore: { href: '/education/equipment-staging.html#rotation', label: 'Equipment Staging — Lead/Lag and Rotation' },
        tags: ['sequencing-scenarios', 'staging', 'lead-lag']
    }
];
