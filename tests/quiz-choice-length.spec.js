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
// `gotcha`. A choice's length is its VISIBLE text: tags stripped, an
// entity counted as one character, whitespace collapsed. Per question:
//   keyed-longest   the keyed choice is strictly longer than every
//                   other choice (a tie is not "longest")
//   keyed-shortest  strictly shorter than every other choice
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
// Target 4 is the one a single new question can break by itself.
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
        .replace(/&nbsp;/g, ' ')
        .replace(/&[a-z]+;|&#\d+;|&#x[0-9a-f]+;/gi, 'x')
        .replace(/\s+/g, ' ')
        .trim()
        .length;
}

function measure(bank) {
    const rows = [];
    for (const q of bank) {
        if (q.type !== 'mcq' && q.type !== 'gotcha') continue;
        const choices = q.choices || [];
        const keyed = choices.findIndex(c => c && c.correct);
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
    // Markup and entities are not length.
    expect(visibleLength('<strong>48&nbsp;&deg;F</strong>  and   up')).toBe('48 xF and up'.length);

    // Every keyed choice long: targets 1, 3 and 4 all fail.
    const long = [1, 2, 3, 4, 5].map(i => fake(`q${i}`, [120, 40, 45, 50]));
    const longProblems = problems(measure(long));
    expect(longProblems.length).toBe(3);

    // The same tell turned inside out: every keyed choice short.
    const short = [1, 2, 3, 4, 5].map(i => fake(`q${i}`, [20, 60, 65, 70]));
    expect(problems(measure(short)).length).toBeGreaterThan(0);

    // One standout in an otherwise balanced bank is enough.
    const balanced = [
        fake('a', [60, 62, 58, 61]), fake('b', [58, 60, 63, 57]), fake('c', [61, 59, 60, 64]),
        fake('d', [57, 61, 62, 60]), fake('e', [63, 60, 59, 58]),
    ];
    expect(problems(measure(balanced))).toEqual([]);
    const oneStandout = balanced.slice(0, 4).concat([fake('e', [100, 60, 59, 58])]);
    expect(problems(measure(oneStandout)).some(p => p.includes('more than'))).toBe(true);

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
