// quiz-bank-growth.js — the quiz-growth lane as a named Workflow.
//
//   Workflow({ name: 'quiz-bank-growth', args: { banks: ['building-pressure', 'vav-systems'], sessionUrl: 'https://claude.ai/code/session_…' } })
//
// Grows each named bank from its current size toward the ruled target of
// 15 questions (owner, 2026-08-20). One bank → one worktree-isolated
// drafter (Opus unless args.draftModel says 'sonnet'), which commits
// and pushes a branch and opens NO pull request →
// up to three blind Opus reviews with an Opus fixer between them. A lane
// reports `clean` only when its LAST step was a review of the final head
// that came back with no must-fix: a fix is never the last thing that
// touched a clean bank, and that includes a fix that CUT a question —
// the head with the cut is reviewed once more like any other. Each
// review reads the new question ids off the diff, so a question a fixer
// replaced under a new id is still reviewed and still reported.
//
// THE SCRIPT, NOT THE REVIEWER, DECIDES WHAT A REVIEW COUNTS FOR. A
// review counts only for the commit the script asked it to read (its
// `headSha` must name that commit). The lane keeps its own list of the
// questions it added (the drafter's ids, less what a fixer cut, plus
// what a fixer added); a review that leaves one of them out of `newIds`
// is incomplete, and an id the reviewer finds that the lane did not
// know is kept and must be evidenced like the rest. `clean` is the
// reviewer's flag AND an empty must-fix list AND an evidence row for
// every one of those ids and for every existing question the diff
// changes; a lane with no question left is never clean, and a verdict
// that disagrees with itself ends the lane unclean. `status` says how a
// lane ended: 'reviewed' (read `clean`), 'nothing-added',
// 'draft-failed', 'branch-mismatch' (the drafter reported a branch other
// than the lane's), 'review-failed', 'review-sha-mismatch',
// 'review-inconsistent', 'review-incomplete', 'cut-not-made' (a review
// still finds a question a fixer said it cut), 'fix-failed',
// 'lane-threw'. `reviewedFinalHead` says a review that
// named the final head returned; `clean` says its verdict was also
// accepted. `open` is the must-fix list of the last review that returned
// for the commit it was asked to read (null if none did), and
// `lastReviewedSha` is that commit. When `reviewedFinalHead` is false a
// fixer may have moved the branch: after 'fix-failed', `headSha` is the
// last head the script knows, not necessarily the branch tip. The script
// takes a fixer's word for the commit it pushed: no stage checks that
// `headSha` is the tip of the branch on the remote. The orchestrator's
// byte-identity check below is the backstop for that.
//
// NO PR PER BANK (since 2026-11-28). The orchestrator keeps a run to a
// few pull requests, so the lanes stop at a pushed branch and the
// ORCHESTRATOR assembles the clean banks into one
// PR: merge each bank branch into one integration branch, check that
// every bank file there is byte-identical to the head its last review
// read (`git rev-parse <reviewedSha>:<path>` equals `HEAD:<path>`), then
// run the gate in CLAUDE.md §Workflow on that PR — green `test` on the
// head, a blind review of the final head, every `evidence` quote found in
// the cited source file (grep the quote; a quote that only matches a
// comment does not count), and each new question rendered once. A bank
// that is still not clean after the third review has the offending
// question CUT, not argued, or is left out of the PR. A lane that ended
// any other way (a failed draft, review or fixer, a verdict the script
// rejected, a stage that threw) is left out. A bank file the
// orchestrator changes after the lane's last review (a cut, a narrowed
// sentence) no longer matches its reviewed head: that change is read by
// the PR's blind review of the final head instead.
//
// MODELS: reviews and fixes are Opus. The draft is Opus unless
// args.draftModel says 'sonnet'. The owner, 2026-12-14: "question
// generation can be done with a cheap model and then a reviewer can
// check". One wave was drafted on Sonnet that night. How it compared
// with the Opus-drafted waves before it, and what to hand a Sonnet
// drafter before trying it again, is in docs/codebase-issues.md #363.
// The reviewer is what a bank's quality rests on, so it does not move
// down with the drafter. Every agent() call names its model, because
// a call that does not inherits the session's.
//
// args.banks        required — bank slugs (html/_data/quizzes/<slug>.js), or
//                   objects { slug, lesson?, why?, port? }. A slug whose
//                   paired lesson is html/education/<slug>.html needs no
//                   `lesson`; a FIELD DRILL (no such lesson — controller-swap,
//                   field-wiring-sensors, sequencing-scenarios,
//                   surviving-first-months, troubleshooting,
//                   wiresheet-traces as of 2026-11-28) must name its source
//                   lessons in `lesson` (a comma-separated list of
//                   /education/*.html paths).
// args.target       optional — bank size to reach (default 15).
// args.sessionUrl   optional — appended as the Claude-Session line in
//                   commits; omit it and only the Co-Authored-By line is
//                   written.
// args.draftModel   optional — the drafter's model: 'opus' (default)
//                   or 'sonnet'. Reviews and fixes stay Opus either way.
// args.coAuthor     optional — the Co-Authored-By name on a FIXER's
//                   commits (default 'Claude Opus 5.5', the model the
//                   fixers run on). A drafter's commits name the
//                   model that drafted.
// args.basePort     optional — first local port (default 9601; bank i uses
//                   basePort + 3i for the drafter and +2 for the fixer, so
//                   no two lanes ever share one; reviewers serve nothing).
//                   Ports 8000–8099 and 9474–9498 are taken on the owner's
//                   box.
// args.browserLock  optional — a file path. When given, every lane wraps
//                   each Playwright or browser command in `flock <path>`,
//                   so one browser job runs at a time across the lanes and
//                   the orchestrator. Pass it on a small box: without it
//                   parallel lanes can run browsers side by side.
//
// Owner stances the drafter and reviewer are told (rulings.md §18 and the
// 2026-11-26 rulings): no Td on reheat coils as a teaching default; coil
// valves are two-way or three-way; say "modulating" before claiming a
// 0–100 % command; house spelling "freeze stat"; pills on the practice
// landing describe the RUN, not the bank; owner field-gotchas beat invented
// questions, so the orchestrator's PR body invites a swap.
export const meta = {
  name: 'quiz-bank-growth',
  description: 'Grow named quiz banks toward the ruled 15-question target: Opus drafts (or Sonnet, args.draftModel), Opus reviews blind, one pushed branch per bank for the orchestrator to assemble into one PR and merge behind the gate',
  whenToUse: 'When the quiz-growth arc needs another wave of banks grown; pass the slugs in args.banks',
  phases: [
    { title: 'Draft', detail: 'Opus (or args.draftModel) writes the new questions per bank from the paired lesson(s)', model: 'opus' },
    { title: 'Review', detail: 'Opus checks every new question blind, from the diff and the source pages', model: 'opus' },
    { title: 'Fix', detail: 'Opus applies must-fix findings', model: 'opus' },
  ],
}

if (!args || !Array.isArray(args.banks) || args.banks.length === 0) {
  throw new Error("quiz-bank-growth needs args.banks — e.g. { banks: ['building-pressure', { slug: 'troubleshooting', lesson: '/education/status-and-proof.html, /education/controls-commissioning.html' }], sessionUrl: '…' }")
}
const TARGET = args.target || 15
const BASE_PORT = args.basePort || 9601
const SESSION = args.sessionUrl ? `\nClaude-Session: ${args.sessionUrl}` : ''
const DRAFT_MODEL = args.draftModel || 'opus'
if (DRAFT_MODEL !== 'sonnet' && DRAFT_MODEL !== 'opus') throw new Error(`quiz-bank-growth: args.draftModel must be 'sonnet' or 'opus', not ${JSON.stringify(args.draftModel)}`)
const attr = (name) => `Co-Authored-By: ${name} <noreply@anthropic.com>${SESSION}`
const ATTR_DRAFT = attr(DRAFT_MODEL === 'sonnet' ? 'Claude Sonnet 5.5' : 'Claude Opus 5.5')
const ATTR_FIX = attr(args.coAuthor || 'Claude Opus 5.5')
const LOCK = args.browserLock
  ? `ONE BROWSER JOB AT A TIME on this box: prefix EVERY command that starts Playwright or a browser with 'flock ${args.browserLock} ' (for example 'flock ${args.browserLock} npx playwright test -c playwright.local.config.js tests/quiz-banks.spec.js'). The command waits its turn; that wait is expected, so give it a long timeout and do not start a second one beside it.`
  : 'Run one Playwright command at a time, never two side by side.'

if (!args.browserLock) log('no args.browserLock: parallel lanes may run browser jobs side by side')

const BANKS = args.banks.map((b, i) => {
  const o = typeof b === 'string' ? { slug: b } : { ...b }
  o.lesson = o.lesson || `/education/${o.slug}.html`
  // A field drill names several lessons, comma-separated: prefix each.
  o.lessonPaths = o.lesson.split(',').map((p) => p.trim()).filter(Boolean).map((p) => `html${p}`).join(', ')
  o.why = o.why || 'next bank in the quiz-growth arc'
  o.port = o.port || BASE_PORT + i * 3
  o.branch = `feat/quiz-${o.slug}-${TARGET}`
  o.file = `html/_data/quizzes/${o.slug}.js`
  return o
})

// Inlined so no lane depends on being able to read html/scripts/quiz-engine.js
// (a lane was refused that read on 2026-10-06). The engine's header is the
// source of truth; if it changes, change this with it.
const INLINE_HTML = '<code>, <em>, <strong>, <br>'
const SCHEMA = `
QUESTION SCHEMA (from html/scripts/quiz-engine.js's header — the bank is 'module.exports = [ … ]'):
  every question: type ('mcq' | 'tf' | 'gotcha' | 'numeric'), id (kebab-case, unique in the file, stable across edits), prompt (inline HTML: ${INLINE_HTML} only), explain (same inline HTML), optional learnMore { href, label }, optional tags (string[]), optional figure (the kebab-case id of an <svg> already in the practice page's static figure bank — never put SVG in a prompt).
  mcq and gotcha: choices: [{ id, text, correct? }] with EXACTLY ONE correct: true. gotcha adds snippet (inline HTML, typically <pre class="quiz-snippet">…</pre>).
  tf: answer: true | false.
  numeric: answer (number), tolerance (number, absolute), unit (string, shown as a suffix), optional inputmode ('decimal' | 'numeric').
  A bank larger than the page's defaultCount (10) is SAMPLED per run, so every question must stand alone — none may refer to "the previous question".
  mcq and gotcha choices are SHUFFLED every time a question is shown (true/false is not), so nothing may point at a choice by letter or position, and "all of the above" / "none of the above" cannot be a choice.
  A numeric answer is typed into a text box the engine parses itself. A comma or a point may be read as the decimal mark, so never write a question whose answer times or divided by 1000 is also a believable answer, keep the tolerance tight, and never expect a typed unit or an exponent ('1e4').
`

// Not part of the engine's schema: a habit the banks must not have.
// Added 2026-12-01 after a wave whose eight new true/false questions were
// all drafted False (docs/codebase-issues.md #353).
// tests/quiz-tf-balance.spec.js holds the per-bank half of it.
const TF_RULE = `TRUE/FALSE BALANCE: a quiz-taker learns a bank's habit. (a) A bank that holds three or more true/false questions must key both True and False among them. (b) When a change adds two or more true/false questions, they are not all keyed the same way; drafters lean to False, so write a True statement first. (c) A True statement makes the reader apply the lesson: one that repeats a lesson sentence can be accepted from its wording and tests nothing. (d) A False statement is false for the reason the lesson gives, never by one swapped word.`

const OWNER_STANCES = `OWNER STANCES (docs/audits/2026-10-reentry/rulings.md §18 and the 2026-11-26 rulings — honour them in prompts and explains): derivative has limited use in HVAC (most programmers leave it at zero) and is never the first knob on a lagging coil; a coil or terminal valve may be two-way OR three-way (mixing or diverting); say "modulating" before you imply a 0–100 % command, because two-position valves exist; 'deadband' has two senses — disambiguate; the house spelling in visible text is "freeze stat" (two words); mixed-air temperature is not a fast loop; no vendor product names; never the phrase 'plain English'; no coming-soon promises; the practice landing's pills describe the RUN (defaultCount), not the bank, so do not touch them. Every fact in a prompt, a choice or an explain must be in the source lesson (or, for a neighbouring fact, in the lesson the explain names), above all every number, threshold, "first suspect" and trend snippet — never invent a field figure; if the lesson does not carry it, the question does not either. Where the lesson hedges ('most often', 'some', 'commonly'), a question says that or LESS, never more: several of those hedges are the owner's own field statements. An explain never tells the reader what ANOTHER page or tool will show when they try it ("the tuner shows…", "open the simulator and watch…"): nobody drove that page for this bank, and one such sentence shipped the opposite of what the page does.`

const writerRules = (attrLine) => `
GROUND RULES: you are worktree-isolated — run 'git rev-parse --show-toplevel' and 'git worktree list' first and never touch the primary checkout (the first line of 'git worktree list'). A fresh worktree has no node_modules: link the primary checkout's, 'ln -s <primary>/node_modules node_modules' (.gitignore ignores the link; never stage it; run 'npm ci' only if that directory does not exist). 'git fetch origin' first. Absolute paths; no 'cd' in compound commands. Stage files BY NAME — never 'git add -A' or 'git add .'. Ports 8000–8099 and 9474–9498 are taken on this box; use only the PORT given. Any throwaway Playwright config is named 'playwright.local.config.js' (.gitignore ignores it too), lives in your worktree root and is never staged or committed; it requires the repo's playwright.config.js, sets use.baseURL to http://localhost:<PORT>, testDir to your worktree's tests dir, and webServer { command: 'npm run build && python3 -m http.server <PORT> --directory _site', url: 'http://localhost:<PORT>/sitemap.xml', cwd: <worktree>, reuseExistingServer: false }. ${LOCK} Run Playwright in the foreground. Leave no server running ('pgrep -af "http.server <PORT>"' empty) when you finish. Never force-push, never rebase a pushed branch, never use sudo. You open NO pull request and you never merge: the orchestrator assembles the banks into one PR. Do not delete your worktree.
${OWNER_STANCES}
${SCHEMA}
${TF_RULE}
This brief is a hypothesis: if the repo disagrees with it, the repo wins — report the discrepancy in your notes rather than forcing the brief.
Commit messages end with exactly:
${attrLine}
`

function draftPrompt(b) {
  return `${writerRules(ATTR_DRAFT)}
LANE: grow the '${b.slug}' quiz bank to ${TARGET} questions (ruled bank target). Create branch '${b.branch}' from origin/main, PORT ${b.port}. Why this bank now: ${b.why}.

Read first, in this order: ${b.file} (the existing questions — header comment, id style, tags, learnMore anchors, tone; count them, that is your starting size), the source lesson(s) IN FULL: ${b.lessonPaths} — if that path does not exist this bank is a FIELD DRILL, so read html/practice/${b.slug}.html's intro and relatedLinks plus the existing bank's learnMore hrefs to find its source lessons and read those instead; every question must be answerable from a page the practice page already points at. Then one grown bank for the house shape ('git log --oneline -- html/_data/quizzes/air-handlers.js' and 'git show' the growth commit from PR #609: how the questions were added, how the header's coverage sentence was updated, how learnMore anchors were chosen). Also read tests/quiz-banks.spec.js and tests/metric-spans.js's header so you know what the shape and metric guards check. Then read the banks next door: for each source lesson, 'grep -l' its path (for example 'education/vfds.html') across html/_data/quizzes/*.js, and read every bank that points at it. A new question must not ask in substance what one of those banks, or this one, already asks, and must not be answered by one of their explains; on 2026-12-14 the first-round reviews sent nine drafts back for exactly that (docs/codebase-issues.md #363). FIELD DRILL TEST: a drill's question must make the reader do work that no lesson bank's question already makes them do: choose between two causes that live in two different lessons, put the steps of the job in order, or carry a lesson fact one step further than its lesson does, into something only this job creates. A lesson fact restated in the job's setting, with the same key as a question in that lesson's bank, repeats it in substance however well it fits the drill; on 2026-12-14 a last read cut three such questions of the five written for one drill (docs/codebase-issues.md #364). If too few questions pass this test to reach ${TARGET}, write fewer and say so in your notes: a drill that stops short is the right result.

Write the questions needed to reach ${TARGET} (a drill may stop short: see the FIELD DRILL TEST above), covering sections the existing bank does not test (name the coverage in the bank header's coverage sentence and keep that sentence countable-but-uncounted — never 'these fifteen questions'). ADD only: do not reword, re-key or remove an existing question; if an existing question would give away a new one, place the new one elsewhere in the file and say so in your notes. Mix types: at least one 'gotcha' (the field-trap shape — the thing a tech believes that is wrong), at least one 'numeric' if the source has arithmetic, the rest mcq/tf. Rules: ids kebab-case, stable, unique in the file; prompts are plain prose + inline ${INLINE_HTML} only (NO SVG — prompts are stripped to text for the FAQPage JSON-LD); every learnMore.href points at an id that EXISTS on the lesson ('grep -n 'id="' on the lesson; lesson subheads are <h2 class="subhead" id="…">); if the right section has no id, anchor the nearest parent section and say so in the header comment — do not add ids to the lesson in this lane); any °F figure with a metric twin uses the static parenthetical form '48 °F (8.9 °C)', metric to one decimal, deltas computed from the displayed operands (tests/metric-spans.spec.js checks these); every figure an explain cites must agree with the lesson AND with every other question in the bank; distractors are plausible field answers, each pointing the tempting way; the right answer must not be findable by its length: write all the choices of a question at about the same length and in the same grammatical shape, with the keyed choice sometimes the longest, sometimes the shortest and mostly neither, and put its reasoning in 'explain' (tests/quiz-choice-length.spec.js holds the whole bank to four targets given in its header; run it); 'explain' teaches the why in two to four sentences, says why the tempting wrong answers are wrong, never contradicts the lesson, and NEVER refers to a choice by its letter or position ("option b", "the first choice") — name the idea instead. A snippet keeps each line to 30 characters or fewer where it can, so it fits a phone without scrolling sideways (measure it at 375px if in doubt); a table that needs its columns may run wider, and then it scrolls with an edge marker. Tags follow the existing bank's vocabulary. Do NOT change defaultCount on the practice page, the landing card or its pills, README counts, or the lesson: '${b.file}' is the ONLY file your commit touches. The FAQPage JSON-LD grows automatically.

Verify: 'npm run build'; run tests/quiz-banks.spec.js, tests/quiz-choice-length.spec.js, tests/metric-spans.spec.js and tests/link-integrity.spec.js in full, then the smoke spec filtered to /practice/${b.slug}.html; also load the built practice page with a tiny Playwright script and confirm it mounts without console errors and a new question can be answered and revealed. Report counts.

Commit ('quiz: grow ${b.slug} bank to ${TARGET}'; subject under 72 chars; the body says which sections the new questions cover) and push the branch ('git push -u origin ${b.branch}'). Return: branch, headSha ('git rev-parse HEAD' after the push), fromCount (the bank's size before), the new ids with type + anchor + the section each tests, specs run with counts, and any lesson gap or brief discrepancy you noticed (notes).`
}

const DRAFT_SCHEMA = {
  type: 'object',
  properties: {
    branch: { type: 'string' }, headSha: { type: 'string' }, fromCount: { type: 'integer' },
    newQuestions: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, type: { type: 'string' }, anchor: { type: 'string' }, section: { type: 'string' } }, required: ['id', 'type', 'anchor'] } },
    specsRun: { type: 'array', items: { type: 'string' } }, notes: { type: 'string' },
  },
  required: ['branch', 'headSha', 'newQuestions', 'specsRun'],
}

function reviewPrompt(b, head, ids, round) {
  return `You are the adversarial REVIEWER (round ${round}) for the '${b.slug}' quiz-bank growth, commit ${head}. Default stance: every new question is wrong until you fail to break it.
You change no file and need no worktree, no build and no browser. 'git cat-file -t ${head}' must say commit (if it does not, 'git fetch origin ${b.branch}' once). The change is 'git diff origin/main...${head}'; the bank as reviewed is 'git show ${head}:${b.file}'. Read EVERY file from that commit, never from the working tree, which may sit on another branch: 'git show ${head}:<path>' (pipe it to 'grep -n' for line numbers).
You review BLIND: judge only that diff and the source pages. Do NOT read commit messages, 'git log', any pull request, or any earlier review or fix note — what the author says the change does is not evidence.
${OWNER_STANCES}
${SCHEMA}
${TF_RULE}
The new question ids, as far as the lane knows: ${JSON.stringify(ids)}. A fixer may have replaced or cut one, so the DIFF is the authority: review every question the diff adds and return ALL their ids as newIds (the script rejects a review that leaves out one the lane knows it added), and return the ids of existing questions the diff changes as editedExistingIds (an empty list if none).
For EACH new question in ${b.file}, and for any EXISTING question the diff changes (an earlier fix round may have edited one because a reviewer asked for it: judge the edited text exactly as you would new text), check against the source lesson(s) (${b.lessonPaths}, or the pages the practice page points at for a drill) and your own domain knowledge of building controls / HVAC (domain knowledge may REFUTE a question; it never stands in for a source the lesson does not carry):
1. Is the keyed answer actually correct? Could a competent tech defend a different choice? (A defensible alternative = must-fix: reword or re-key.)
2. Does the explain contradict the lesson, the site's other lessons, physics, or the OWNER STANCES above? Any number wrong? Any °F figure with no metric parenthetical, any parenthetical mis-rounded, or a delta not computed from the displayed operands? Does any fact, number, threshold, "first suspect" or trend snippet appear that the source lesson does not carry (an invented field figure = must-fix: remove it)? Does anything say MORE than the lesson where the lesson hedges (must-fix: use the lesson's hedge)? Does any explain say what another page or tool will show?
3. Does the prompt leak the answer, or does a 'gotcha' name the trap in the prompt? Does the question duplicate an existing one in this bank or a neighbouring bank in substance, or does an existing question in this bank give it away? In a FIELD DRILL a neighbouring bank is the bank of every lesson the drill's questions point at, and fitting the drill is no defence: a new question that restates a lesson fact in the job's setting, with the same key as a question in that lesson's bank, duplicates it in substance. That is a must-fix, not a note, and its remedy is to cut the question (the bank may stop short of ${TARGET}). Can the keyed choice be picked by its length or its shape (much longer or much shorter than the others, or the only one with a reason clause)? Does anything cite a choice by letter or position, or use "all / none of the above"? For a numeric: is the tolerance tight, and is the answer times or divided by 1000 clearly not believable? TRUE/FALSE BALANCE: count the true/false answers in the bank at this commit and among the questions the diff adds. A bank with three or more true/false questions all keyed one way, or two or more new ones all keyed one way, is a must-fix (rewrite one new question as the opposite statement, from the lesson). A new True statement that only repeats a lesson sentence is advisory. A remedy targets the NEW question (move it, reword it, cut it); name an edit to an existing question only when nothing else can work, and say in the fix that it is one.
4. Does the learnMore anchor exist as an id in the lesson source ('grep -n' it), and is it the RIGHT section?
5. Vendor product names, 'plain English', coming-soon promises, 'deadband' used ambiguously, a spelling other than "freeze stat" in visible text, HTML in prompts or explains beyond ${INLINE_HTML}? (Advisory only: a new snippet line over 30 characters that is not a table needing its columns.)
6. Did the header's coverage sentence stay countable-but-uncounted? Was an existing question changed? ${round === 1 ? 'This commit is the drafter\'s own, and a drafter may only add: any change to an existing question is a must-fix (restore it).' : 'An edit confined to what a give-away or a contradiction needs, and sound under items 1 to 5, is acceptable; any other change to an existing question is a must-fix (restore it).'} Was anything outside the bank file touched ('git diff origin/main...${head} --stat' must list ${b.file} and nothing else)?
Return mustFix (question id, exact problem, exact fix) and advisory (style nits); clean=true only when mustFix is empty (the script rejects a verdict whose flag and list disagree). Also return evidence: for EVERY new question, and for every existing question the diff changes (each id you list in editedExistingIds), at least one row whose id is that question's id (the script rejects a clean verdict that leaves one of them without a row), giving the one sentence in the source that makes its keyed answer correct — claim (what the question asserts), file (repo-relative path), line (number), quote (copied VERBATIM from that line of rendered prose or code, not from a comment, short enough to grep). The orchestrator greps each quote; a quote it cannot find counts against the question. And headSha: the commit you reviewed, in full ('git rev-parse ${head}').`
}

const REVIEW_SCHEMA = {
  type: 'object',
  properties: {
    clean: { type: 'boolean' },
    headSha: { type: 'string' },
    newIds: { type: 'array', items: { type: 'string' } },
    editedExistingIds: { type: 'array', items: { type: 'string' } },
    mustFix: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, problem: { type: 'string' }, fix: { type: 'string' } }, required: ['id', 'problem', 'fix'] } },
    advisory: { type: 'array', items: { type: 'string' } },
    evidence: { type: 'array', items: { type: 'object', properties: { id: { type: 'string' }, claim: { type: 'string' }, file: { type: 'string' }, line: { type: 'integer' }, quote: { type: 'string' } }, required: ['id', 'claim', 'file', 'quote'] } },
  },
  required: ['clean', 'headSha', 'newIds', 'editedExistingIds', 'mustFix', 'advisory', 'evidence'],
}

function fixPrompt(b, head, v) {
  return `${writerRules(ATTR_FIX)}
Fix the '${b.slug}' bank per the reviewer. The branch '${b.branch}' is checked out in the drafter's worktree, so do NOT check it out by name: in your own worktree run 'git fetch origin' then 'git checkout --detach ${head}'. PORT ${b.port + 2}. Apply EXACTLY these must-fix items to ${b.file}:
${JSON.stringify(v.mustFix, null, 2)}
Never change the id of a question you keep; a question you REPLACE with a different one gets a new id: list the old id in cutIds and the new one in addedIds. If a fix cannot be made without inventing a number or a claim the source lesson does not carry, CUT the question instead (the bank then ships one short of ${TARGET}) and list its id in cutIds. Touch no other file, and edit an EXISTING question only when a must-fix item names that edit (say so in notes). Re-run tests/quiz-banks.spec.js, tests/quiz-choice-length.spec.js, tests/metric-spans.spec.js and tests/link-integrity.spec.js. Commit ('quiz: review fixes to the ${b.slug} bank', the body naming each fix) and push with 'git push origin HEAD:refs/heads/${b.branch}' (a plain fast-forward; never force). Return headSha ('git rev-parse HEAD' after the push), cutIds (the ids you cut or replaced, or an empty list), addedIds (the ids of questions you added, or an empty list) and notes.`
}

const FIX_SCHEMA = {
  type: 'object',
  properties: { headSha: { type: 'string' }, cutIds: { type: 'array', items: { type: 'string' } }, addedIds: { type: 'array', items: { type: 'string' } }, notes: { type: 'string' } },
  required: ['headSha', 'cutIds', 'addedIds'],
}
const MAX_REVIEWS = 3

// A reviewer reports the commit it read; it counts only if that is the
// commit the script asked for (either may be an abbreviation of the other).
const sameCommit = (x, y) => typeof x === 'string' && typeof y === 'string' && x.length >= 7 && y.length >= 7 && (x.startsWith(y) || y.startsWith(x))

const results = await pipeline(
  BANKS,
  (b) => agent(draftPrompt(b), { label: `draft:${b.slug}`, phase: 'Draft', model: DRAFT_MODEL, isolation: 'worktree', schema: DRAFT_SCHEMA }),
  async (d, b) => {
    if (!d || !d.headSha) return { slug: b.slug, status: 'draft-failed', branch: b.branch, file: b.file, clean: false, reviewedFinalHead: false }
    // The fixers push to b.branch and the reviewers fetch it: a drafter
    // that pushed under another name leaves them on a branch nobody wrote.
    if (d.branch !== b.branch) return { slug: b.slug, status: 'branch-mismatch', branch: b.branch, file: b.file, headSha: d.headSha, clean: false, reviewedFinalHead: false, notes: `the drafter reported branch ${JSON.stringify(d.branch)}` }
    if (d.newQuestions.length === 0) return { slug: b.slug, status: 'nothing-added', branch: b.branch, file: b.file, headSha: d.headSha, clean: false, reviewedFinalHead: false, notes: d.notes }
    // review → fix → review → fix → review. The lane can only end clean on
    // an accepted REVIEW of `head`; a fixer that fails, or that pushed
    // something no review has read, leaves reviewedFinalHead false.
    let head = d.headSha
    // `ids` is the lane's own list of the questions it added: the drafter's,
    // less what a fixer cut, plus what a fixer or a reviewer adds to it. A
    // reviewer can add to it, never take from it.
    let ids = d.newQuestions.map((q) => q.id)
    const cut = []
    const fixNotes = []
    let last = null // the last review that returned for the commit it was asked to read
    let lastSha = null // that commit
    let reviewedFinalHead = false
    let isClean = false
    let status = 'reviewed'
    for (let round = 1; round <= MAX_REVIEWS; round++) {
      const v = await agent(reviewPrompt(b, head, ids, round), { label: `review:${b.slug}:r${round}`, phase: 'Review', model: 'opus', schema: REVIEW_SCHEMA })
      if (!v) { status = 'review-failed'; break }
      if (!sameCommit(v.headSha, head)) { status = 'review-sha-mismatch'; break }
      // A review read this commit. Whether its verdict is accepted is
      // decided below and reported as `clean`.
      last = v; lastSha = head; reviewedFinalHead = true
      // The review must cover every question the lane knows it added; one
      // the reviewer found in the diff that the lane did not know is kept.
      const unread = ids.filter((id) => !v.newIds.includes(id))
      // A question a fixer said it cut must be gone from the diff. One the
      // review still finds was not cut: end the lane, never put it back.
      if (v.newIds.some((id) => cut.includes(id))) { status = 'cut-not-made'; break }
      for (const id of v.newIds) { if (!ids.includes(id)) ids.push(id) }
      if (unread.length) { status = 'review-incomplete'; break }
      // The script decides what clean means, not the reviewer's flag alone.
      if (v.clean !== (v.mustFix.length === 0)) { status = 'review-inconsistent'; break }
      // A lane with no question left (a fixer cut them all) is never clean.
      // An existing question the diff changes needs its evidence row too.
      const evidenced = (id) => v.evidence.some((e) => e.id === id)
      if (v.clean && !(ids.length > 0 && ids.every(evidenced) && v.editedExistingIds.every(evidenced))) { status = 'review-incomplete'; break }
      isClean = v.clean
      if (isClean || round === MAX_REVIEWS) break
      // From here the branch may move, so nothing is "reviewed" until the
      // next review is accepted.
      reviewedFinalHead = false
      const f = await agent(fixPrompt(b, head, v), { label: `fix:${b.slug}:r${round}`, phase: 'Fix', model: 'opus', isolation: 'worktree', schema: FIX_SCHEMA })
      if (!f || !f.headSha) { status = 'fix-failed'; break }
      head = f.headSha
      if (f.notes) fixNotes.push(`r${round}: ${f.notes}`)
      for (const id of f.cutIds || []) { cut.push(id); ids = ids.filter((x) => x !== id) }
      for (const id of f.addedIds || []) { if (!ids.includes(id)) ids.push(id) }
    }
    return {
      slug: b.slug, status, branch: b.branch, file: b.file, headSha: head, fromCount: d.fromCount,
      // newIds and newQuestions always list the same questions; one that is
      // not in the drafter's list (a fixer's replacement, or a question the
      // drafter did not report) carries a placeholder that says only that.
      newIds: ids,
      newQuestions: ids.map((id) => d.newQuestions.find((q) => q.id === id) || { id, type: null, anchor: null, section: "not in the drafter's list" }),
      cutIds: cut, editedExistingIds: last ? last.editedExistingIds : [],
      clean: isClean && reviewedFinalHead, reviewedFinalHead, reviewedSha: reviewedFinalHead ? head : null, lastReviewedSha: lastSha,
      open: last ? last.mustFix : null, advisory: last ? last.advisory : [], evidence: last ? last.evidence : [],
      specsRun: d.specsRun, notes: d.notes, fixNotes,
    }
  },
)
// A lane whose stage threw comes back null; report it, never drop it.
const done = results.map((r, i) => r || { slug: BANKS[i].slug, status: 'lane-threw', branch: BANKS[i].branch, file: BANKS[i].file, clean: false, reviewedFinalHead: false })
log(`${done.length} bank lane(s) finished; ${done.filter((r) => r.clean).length} clean on their final head. What the orchestrator does with them, and the gate the assembled PR must pass, are in this file's header.`)
return { results: done }
