// Node-side guard on the true/false ANSWERS in every quiz bank under
// html/_data/quizzes/ (codebase-issues #353). Same pattern as
// quiz-choice-length.spec.js: the Playwright workers are Node
// processes, so this runs under the one `npm test` with the `page`
// fixture unused.
//
// The problem it guards: a bank whose true/false questions all have
// the same answer teaches the answer. A quiz-taker who has met "False"
// three times running stops reading the statement. Drafters lean that
// way without meaning to: a false statement is the easy way to plant a
// misconception, so a wave of new questions can come back all False.
//
// The rule, per BANK: a bank that holds THRESHOLD or more true/false
// questions must key both True and False among them. Below the
// threshold there is nothing to learn from: two questions with the
// same answer are no habit.
//
// What it does NOT hold: the lean across the whole site, and whether a
// True statement is worth asking. Both are a reviewer's call. The
// growth workflow (.claude/workflows/quiz-bank-growth.js) tells its
// drafters and reviewers the same rule and adds what a reviewer can
// judge and a test cannot: new true/false questions are not all keyed
// one way, a True statement has to make the reader apply the lesson,
// and a False one is false for the reason the lesson gives.
//
// A failing bank is fixed in the bank: rewrite one statement as its
// opposite, from the lesson, change its `answer`, and re-read its
// `explain` sentence by sentence, since more than the first word
// usually has to change. Never raise the threshold to pass.

const fs   = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');

const BANK_DIR  = path.join(__dirname, '..', 'html', '_data', 'quizzes');
const THRESHOLD = 3;

const bankFiles = fs.readdirSync(BANK_DIR).filter(f => f.endsWith('.js')).sort();

// → null when the bank is fine, else a sentence saying what is wrong.
function problem(questions) {
    const tf = questions.filter(q => q && q.type === 'tf');
    if (tf.length < THRESHOLD) return null;
    const trues = tf.filter(q => q.answer === true).length;
    if (trues === 0) return `all ${tf.length} true/false questions are keyed False: ${tf.map(q => q.id).join(', ')}`;
    if (trues === tf.length) return `all ${tf.length} true/false questions are keyed True: ${tf.map(q => q.id).join(', ')}`;
    return null;
}

test('the measure still bites (anti-vacuity, #353)', () => {
    const tf = (id, answer) => ({ type: 'tf', id, answer });
    const mcq = { type: 'mcq', id: 'm', choices: [] };
    // three of a kind is a habit, either way round
    expect(problem([tf('a', false), tf('b', false), tf('c', false)])).toContain('keyed False');
    expect(problem([tf('a', true), tf('b', true), tf('c', true), mcq])).toContain('keyed True');
    // one of the other kind is enough
    expect(problem([tf('a', false), tf('b', false), tf('c', true)])).toBeNull();
    // two of a kind is under the threshold, and other types never count
    expect(problem([tf('a', false), tf('b', false), mcq, mcq])).toBeNull();
    expect(problem([mcq])).toBeNull();
});

test('quiz bank directory is populated', () => {
    expect(bankFiles.length).toBeGreaterThan(0);
});

for (const file of bankFiles) {
    test(`true/false answers — ${file}`, () => {
        expect(problem(require(path.join(BANK_DIR, file))), file).toBeNull();
    });
}
