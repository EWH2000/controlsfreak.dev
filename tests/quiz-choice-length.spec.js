// Node-side guard on the LENGTH of answer choices in every quiz bank
// under html/_data/quizzes/ (codebase-issues #347). Same pattern as
// quiz-banks.spec.js: the Playwright workers are Node processes, so
// this runs under the one `npm test` with the `page` fixture unused.
//
// The problem it guards: when the keyed choice is a long, careful
// sentence and the wrong choices are short, "pick the longest" beats
// the quiz without reading it. The engine shuffles the choices
// (#335), which hides the right answer's POSITION and does nothing
// for its length.
//
// What is measured. A "multiple-choice question" is type `mcq` or
// `gotcha`, and its keyed choice is the one marked `correct: true`, as
// quiz-banks.spec.js requires. A choice's length is its VISIBLE text:
// tags stripped, a character reference (`&deg;`, `&frac12;`, `&#176;`,
// `&#xB0;`, `&nbsp;`) counted as one character, whitespace collapsed
// (an `&nbsp;` is counted before the collapse, so a space beside it is
// not merged into it, as a browser does not merge the two). A bare `<`
// with a `>` later in the same choice would be read as a tag, so write
// `&lt;` in choice text. Per question:
//   keyed-longest   the keyed choice is strictly longer than every
//                   other choice (a tie is not "longest")
//   keyed-shortest  strictly shorter than every other choice (a tie
//                   is not "shortest" either)
//   ratio           keyed length / mean length of the other choices
//   standout        keyed length > STANDOUT x the longest other choice
//
// The four targets are per BANK, not per question, on purpose. "The
// right answer is never the longest" would be the same tell turned
// inside out, so the keyed choice is allowed to be the longest some of
// the time, and the shortest some of the time: with four choices of
// unrelated lengths either happens about one time in four.
//   1. keyed-longest in at most SHARE of the bank's multiple-choice
//      questions (rounded down, never under 1)
//   2. keyed-shortest likewise
//   3. the bank's mean ratio between RATIO_MIN and RATIO_MAX
//   4. no standout question
// Target 4 is the one a single question breaks however balanced the
// rest of its bank is. In a bank already at a cap, or near an edge of
// the ratio band, one new question can break targets 1 to 3 too.
//
// What this does NOT measure. A tie is deliberately not "longest", so
// a keyed choice exactly as long as the longest wrong one passes
// target 1. And length is the whole of it: a keyed choice that stands
// out by its SHAPE (the one choice with a reason clause), or wrong
// choices padded to length, pass here and are for a reviewer to catch.
//
// Every bank meets the four targets, so there is no allowlist here. If
// a bank ever cannot meet one honestly, that is a decision to write
// down beside the exception, with its reason; never widen a target.

const fs   = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');

const BANK_DIR = path.join(__dirname, '..', 'html', '_data', 'quizzes');
const SHARE = 0.4;
const RATIO_MIN = 0.85;
const RATIO_MAX = 1.15;
const STANDOUT = 1.5;

const bankFiles = fs.readdirSync(BANK_DIR).filter(f => f.endsWith('.js')).sort();

function visibleLength(html) {
    return String(html)
        .replace(/<[^>]*>/g, '')
        .replace(/&[a-z][a-z0-9]*;|&#\d+;|&#x[0-9a-f]+;/gi, 'x')
        .replace(/\s+/g, ' ')
        .trim()
        .length;
}

function measure(bank) {
    const rows = [];
    for (const q of bank) {
        if (q.type !== 'mcq' && q.type !== 'gotcha') continue;
        const choices = q.choices || [];
        const keyed = choices.findIndex(c => c && c.correct === true);
        if (keyed < 0 || choices.length < 2) continue;   // quiz-banks.spec.js owns the shape
        const lengths = choices.map(c => visibleLength(c.text));
        const others = lengths.filter((_, i) => i !== keyed);
        const key = lengths[keyed];
        const longestOther = Math.max(...others);
        const mean = others.reduce((a, b) => a + b, 0) / others.length;
        rows.push({
            id: q.id,
            longest: key > longestOther,
            shortest: key < Math.min(...others),
            ratio: mean > 0 ? key / mean : 1,
            standout: key > STANDOUT * longestOther,
        });
    }
    const n = rows.length;
    return {
        n,
        cap: Math.max(1, Math.floor(n * SHARE)),
        longest: rows.filter(r => r.longest).map(r => r.id),
        shortest: rows.filter(r => r.shortest).map(r => r.id),
        standout: rows.filter(r => r.standout).map(r => r.id),
        meanRatio: n ? rows.reduce((a, r) => a + r.ratio, 0) / n : 1,
    };
}

function problems(m) {
    const out = [];
    if (m.n === 0) return out;
    if (m.longest.length > m.cap) {
        out.push(`the keyed choice is the longest in ${m.longest.length} of ${m.n} multiple-choice questions (at most ${m.cap}): ${m.longest.join(', ')}`);
    }
    if (m.shortest.length > m.cap) {
        out.push(`the keyed choice is the shortest in ${m.shortest.length} of ${m.n} multiple-choice questions (at most ${m.cap}): ${m.shortest.join(', ')}`);
    }
    if (m.meanRatio < RATIO_MIN || m.meanRatio > RATIO_MAX) {
        out.push(`mean ratio of keyed length to the other choices is ${m.meanRatio.toFixed(2)} (wanted ${RATIO_MIN} to ${RATIO_MAX})`);
    }
    if (m.standout.length) {
        out.push(`the keyed choice is more than ${STANDOUT} times the longest other choice in: ${m.standout.join(', ')}`);
    }
    return out;
}

// Build a question whose choices have exactly these visible lengths;
// the first one is keyed.
function fake(id, lengths) {
    return {
        id,
        type: 'mcq',
        choices: lengths.map((len, i) => ({ id: 'abcd'[i], text: 'x'.repeat(len), correct: i === 0 })),
    };
}

test('the measure still bites (anti-vacuity, #347)', () => {
    // Markup and character references are not length.
    expect(visibleLength('<strong>48&nbsp;&deg;F</strong>  and   up')).toBe('48 xF and up'.length);
    expect(visibleLength('1&frac12; in. at 70&#176;F or 21&#xB0;C')).toBe('1x in. at 70xF or 21xC'.length);
    // A no-break space beside a space is two characters on the page, so
    // it is not collapsed into the space.
    expect(visibleLength('a&nbsp; b')).toBe('ax b'.length);

    // The key is the choice marked `correct: true`. A merely truthy mark
    // is not one, so a question carrying no `true` is not measured.
    expect(measure([{ id: 'k', type: 'mcq', choices: [
        { id: 'a', text: 'x'.repeat(90), correct: 1 }, { id: 'b', text: 'x'.repeat(60) },
    ] }]).n).toBe(0);

    // Each target is broken ALONE by a fixture of its own, and the one
    // problem that comes back is checked by its wording. A target that
    // was deleted, or whose comparison was loosened, cannot hide behind
    // another target failing on the same fixture.
    const five = lengths => [1, 2, 3, 4, 5].map(i => fake(`q${i}`, lengths));
    const onlyProblem = (bank, wording) => {
        const found = problems(measure(bank));
        expect(found, JSON.stringify(found)).toHaveLength(1);
        expect(found[0]).toContain(wording);
    };
    // Target 1: keyed strictly longest in 5 of 5; ratio 62 / 59.3 = 1.04.
    onlyProblem(five([62, 58, 60, 60]), 'is the longest in 5 of 5');
    // Target 2: keyed strictly shortest in 5 of 5; ratio 57 / 61 = 0.93.
    onlyProblem(five([57, 60, 61, 62]), 'is the shortest in 5 of 5');
    // Target 3, high: the keyed choice TIES the longest, so target 1 is
    // quiet. 100 / 85 = 1.18 against the OTHER choices; against all four
    // it would be 400 / 355 = 1.13 and pass, so this pins the denominator.
    onlyProblem(five([100, 100, 78, 77]), 'mean ratio');
    // Target 3, low: ties the shortest; 40 / 60 = 0.67.
    onlyProblem(five([40, 40, 70, 70]), 'mean ratio');
    // Target 3's two edges, each a thousandth inside and a thousandth
    // outside the band (RATIO_MIN 0.85, RATIO_MAX 1.15). The keyed choice
    // ties one other, so targets 1 and 2 stay quiet, and the other three
    // add up to 3,000, so the ratio is the keyed length over 1,000. These
    // are lengths written out, not worked out from the two constants, so
    // moving either limit by more than a thousandth turns one of them.
    expect(problems(measure(five([1149, 1149, 926, 925])))).toEqual([]);    // 1.149
    onlyProblem(five([1151, 1151, 925, 924]), 'mean ratio');                 // 1.151
    expect(problems(measure(five([851, 851, 1075, 1074])))).toEqual([]);    // 0.851
    onlyProblem(five([849, 849, 1076, 1075]), 'mean ratio');                 // 0.849
    // Target 4: one standout (100 > 1.5 x 60) in an otherwise balanced
    // bank, whose mean ratio stays in band at 1.12.
    const balanced = [
        fake('a', [60, 62, 58, 61]), fake('b', [58, 60, 63, 57]), fake('c', [61, 59, 60, 64]),
        fake('d', [57, 61, 62, 60]), fake('e', [63, 60, 59, 58]),
    ];
    expect(problems(measure(balanced))).toEqual([]);
    onlyProblem(balanced.slice(0, 4).concat([fake('e', [100, 60, 59, 58])]), 'more than 1.5 times');

    // "Strictly": a keyed choice that ties the longest in every question,
    // or ties the shortest in every question, is neither.
    expect(problems(measure(five([60, 60, 55, 58])))).toEqual([]);
    expect(problems(measure(five([55, 55, 60, 58])))).toEqual([]);

    // The cap rounds DOWN: 40% of seven is 2.8, so two keyed-longest
    // questions pass and three do not. (Rounding to the nearest whole
    // number would allow three; a bank of six could not tell the two
    // apart, since 2.4 rounds to 2 either way.)
    const longest = i => fake(`l${i}`, [62, 58, 60, 60]);
    const neither = i => fake(`n${i}`, [60, 62, 58, 61]);
    expect(problems(measure([1, 2].map(longest).concat([1, 2, 3, 4, 5].map(neither))))).toEqual([]);
    onlyProblem([1, 2, 3].map(longest).concat([1, 2, 3, 4].map(neither)), 'is the longest in 3 of 7');
    // ...and never under one: in a bank of two, one keyed-longest passes.
    expect(problems(measure([longest(1), neither(1)]))).toEqual([]);

    // gotcha questions are measured as mcq ones are: the same five as
    // gotcha questions break target 1 alone.
    const asGotcha = q => Object.assign({}, q, { type: 'gotcha' });
    onlyProblem(five([62, 58, 60, 60]).map(asGotcha), 'is the longest in 5 of 5');
    expect(measure([asGotcha(fake('g', [60, 62, 58, 61]))]).n).toBe(1);

    // tf and numeric questions are not measured.
    expect(measure([{ id: 't', type: 'tf', answer: true }, { id: 'n', type: 'numeric', answer: 4 }]).n).toBe(0);
});

test('quiz bank directory is populated', () => {
    // An empty directory would make the loop below pass by doing nothing.
    expect(bankFiles.length).toBeGreaterThan(0);
});

for (const file of bankFiles) {
    test(`choice lengths — ${file}`, () => {
        const found = problems(measure(require(path.join(BANK_DIR, file))));
        expect(found, `${file}: the right answer can be picked by its length. Tighten the keyed choice to the claim itself, or give the wrong choices the same weight (see the header of this file)`).toEqual([]);
    });
}
