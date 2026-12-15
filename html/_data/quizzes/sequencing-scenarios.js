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
// Coverage: plant staging (why stage, the deadband, lead/lag rotation),
// the AHU economizer (what changeover does, dry-bulb vs enthalpy, the
// humidity sensors differential enthalpy needs and the warmer-but-drier
// air it can take, the two ends of a lockout, the non-integrated
// commissioning read, the low limit), dehumidification and reheat (dew
// point, and backing it out of a temperature-and-RH sensor), and the
// boiler plant's reset schedule. The learnMore anchors deep-link to each
// lesson's own section ids. Questions the Economizers and Equipment
// Staging banks already ask are left to them.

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

    // ── Economizer: "locked out" has two ends ─────────────
    {
        type: 'mcq',
        id: 'economizer-lockout-which-end',
        prompt: 'A service ticket reads only "AHU-3 economizer locked out." Before you chase anything, what is worth asking first?',
        choices: [
            { id: 'a', text: 'Which end tripped it: the high limit on warm or humid air, or the low limit at the cold end.', correct: true },
            { id: 'b', text: 'Nothing more: in the field, "locked out" means the high limit found the outdoor air too warm.' },
            { id: 'c', text: 'Why the outdoor-air damper is not fully shut, since a lockout should close it against all air.' },
            { id: 'd', text: 'Whether the enthalpy sensor drifted, since a lockout comes out of the enthalpy comparison.' }
        ],
        explain: 'The field uses <em>lockout</em> at both ends of the free-cooling range: a <strong>high-limit</strong> lockout when the outdoor air is too warm or too humid to be worth taking, and a <strong>low-limit</strong> or mixed-air lockout at the cold end, there to protect the coil. Those are two different problems, so a bare "locked out" does not say which one to chase: ask which end. The high limit belongs to every changeover, dry-bulb or enthalpy, not to enthalpy alone. And a lockout does not shut the outdoor air off, because minimum position is the ventilation floor while the building is occupied.',
        learnMore: { href: '/education/economizers.html#changeover', label: 'Economizers — The Changeover Decision' },
        tags: ['sequencing-scenarios', 'economizer', 'lockout']
    },

    // ── Economizer: the non-integrated commissioning read ─
    {
        type: 'gotcha',
        id: 'economizer-non-integrated-read',
        prompt: 'Commissioning an air handler with DX cooling on a mild day, you trend the economizer as the cooling load climbs past what 100 % outdoor air can carry. What does the trend say about the unit?',
        snippet: '<pre class="quiz-snippet">changeover    ECONOMIZE\nOA dmpr cmd   100 %\nDX stage 1    OFF -> ON\nOA dmpr cmd   100 % -> minimum\nchangeover    ECONOMIZE (unchanged)</pre>',
        choices: [
            { id: 'a', text: 'It runs non-integrated; worth asking whether that is its configuration or its vintage.', correct: true },
            { id: 'b', text: 'It runs integrated: the dampers step back so the compressor can carry its share of the load.' },
            { id: 'c', text: 'The high limit tripped as stage one started, so the dampers rode back to minimum as designed.' },
            { id: 'd', text: 'The damper actuator failed as stage one started, and the blades dropped back to minimum.' }
        ],
        explain: 'With the changeover still saying economize, the damper command fell to minimum the moment DX stage 1 started. That is a <em>non-integrated</em> economizer: mechanical cooling replaces the outdoor air instead of joining it. Older and simpler units work that way; an <em>integrated</em> one would hold the dampers wide open and let the compressor make up only the difference. On a unit you are commissioning, the question worth asking is whether it was configured that way or is simply an older unit built that way. The high limit can also send the dampers to minimum, but here the changeover never changed its answer, and it was the command itself that dropped to minimum, so the controller sent the dampers there; a failed actuator would leave the command where it was. Whether the blades followed is for MA-T to say: the command is a wish.',
        learnMore: { href: '/education/economizers.html#first-stage', label: 'Economizers — First Stage of Cooling' },
        tags: ['sequencing-scenarios', 'economizer', 'staging']
    },

    // ── Economizer: the sensors differential enthalpy needs ─
    {
        type: 'mcq',
        id: 'economizer-differential-enthalpy-sensors',
        prompt: 'A retrofit adds a differential enthalpy changeover to an air handler that has only dry-bulb sensors today. What humidity sensing has to be added?',
        choices: [
            { id: 'a', text: 'A humidity sensor in the outdoor air and a second one in the return air.', correct: true },
            { id: 'b', text: 'One outdoor humidity sensor; the return enthalpy comes from its dry-bulb.' },
            { id: 'c', text: 'One humidity sensor in the mixed air, where the economizer loop reads.' },
            { id: 'd', text: 'None; the controller works both enthalpies out from the dry-bulbs it has.' }
        ],
        explain: 'Enthalpy is total heat, sensible plus latent, and the latent half rides in the air\'s moisture, which a dry-bulb sensor cannot see. A differential enthalpy changeover compares the outdoor air\'s enthalpy against the return\'s, so each airstream needs its own humidity reading: two sensors, where a changeover against a fixed enthalpy limit needs only the outdoor one. Those sensors are part of the price of enthalpy changeover, and humidity sensors drift.',
        learnMore: { href: '/education/economizers.html#changeover', label: 'Economizers — The Changeover Decision' },
        tags: ['sequencing-scenarios', 'economizer', 'enthalpy']
    },

    // ── Economizer: enthalpy can take warmer air (True) ───
    {
        type: 'tf',
        id: 'economizer-enthalpy-warmer-oa',
        prompt: 'A differential enthalpy changeover can approve free cooling on outdoor air that reads warmer than the return air.',
        answer: true,
        explain: 'True. A differential enthalpy changeover compares total heat, the outdoor air\'s enthalpy against the return\'s, not temperature. Outdoor air that is warmer than the return but drier can carry less total heat, and then it genuinely is the better deal. A dry-bulb changeover sees only the warmer thermometer reading and says no, so that free cooling is missed. It is the mirror image of the deceptive air that reads cooler on the thermometer and carries more total heat in fact.',
        learnMore: { href: '/education/economizers.html#changeover', label: 'Economizers — The Changeover Decision' },
        tags: ['sequencing-scenarios', 'economizer', 'enthalpy']
    },

    // ── Dehumidification: dew point from DB + RH (False) ──
    {
        type: 'tf',
        id: 'dehum-dewpoint-from-db-rh',
        prompt: 'A space\'s only humidity sensing is a wall sensor that reports temperature and RH, so a dehumidification sequence there cannot control on dew point until a dedicated dew-point sensor goes in.',
        answer: false,
        explain: 'False. At a fixed pressure, moist air has two independent degrees of freedom: pick any two independent properties, dry-bulb and RH for instance, and dew point falls out as arithmetic along with the rest. Back the dew point out of the sensor you already have and you have the number to control on. A chilled-mirror dew-point sensor is a real instrument, but it is less common in HVAC. Temperature and RH is the everyday pair, and also the one with the most footguns, so a dew point worked out from it is only as good as the RH reading behind it.',
        learnMore: { href: '/education/psychrometrics-basics.html#two-lock', label: 'Psychrometrics Basics — Two Properties Lock the Rest' },
        tags: ['sequencing-scenarios', 'dehumidification', 'dew-point']
    }
];
