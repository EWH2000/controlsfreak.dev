// Link text that names a page (codebase-issues #191). On the Practice
// landing an anchor's visible text is a page's name. link-integrity.spec.js
// checks where an anchor points and not what it says, so a rename of that
// page's title could leave the old name on the anchor, with a green build.
//
// The rule, on every landing and topic hub (each index.html under html/,
// read as built in _site/), for every anchor inside <main> whose href
// starts with "/", nav cards aside (EXEMPT_CLASSES below): a run
// of two or more Title-Case words in the anchor's text must appear, word
// for word and in order, among the words of the cleaned title (the `title`
// frontmatter without " — controlsfreak.dev", as the cleanTitle filter in
// .eleventy.js strips it) of the page the anchor points at. A short form
// made of a piece of the title passes ("Duct Static" for Duct Static
// Control); a name the title no longer carries fails.
//
// A run is home-hero.spec.js's shape for a page name in a desc: words of at
// least three letters, a capital and then a lower-case letter, side by
// side, cut at . ! ? ; : and an em dash. Two things differ from that guard,
// each on purpose: the run is held against the title of the page the
// anchor points at, not against any page's title, so a right name on a
// wrong link fails too; and it is matched as a sequence of words, not as a
// substring, so the '&' a run skips over ("Superheat & Subcooling") does
// not make it miss its own title.
//
// What it cannot see: a label of one word or of acronyms ("Basics",
// "MS/TP") makes no run and is not checked. A net, not a proof, as
// home-hero.spec.js says of its own guard.
//
// Titles are read from the SOURCE frontmatter and the anchors from the
// built pages, for the reason home-hero.spec.js gives: Eleventy does not
// clean _site/, so a retired page can linger there as an orphan.
//
// Pure Node, no browser: the `page` fixture is deliberately unused, as in
// link-integrity.spec.js.

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');

const SITE = path.join(__dirname, '..', '_site');
const SRC = path.join(__dirname, '..', 'html');

// Anchors whose class marks them as something other than a link written
// into prose or a list, each with its reason. An entry that no longer
// matches an anchor on any landing fails the test, so an exemption cannot
// outlive what it was for.
const EXEMPT_CLASSES = new Map([
    ['nav-card', 'a card\'s text runs its short title, its full title, its'
        + ' description and its pills together, and a description may name'
        + ' another page ("Pairs with the Controller Wiring Simulator");'
        + ' the home page\'s descriptions are home-hero.spec.js\'s to check'],
]);

const decode = (s) => s
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
const COMMENT_RE = /<!--[\s\S]*?-->/g;
const WORD_RE = /[A-Za-z][A-Za-z'’-]*/g;
const isNameWord = (w) => w.length >= 3 && /^[A-Z][a-z][A-Za-z'’-]*$/.test(w);

function nameRuns(text) {
    const runs = [];
    for (const sentence of text.split(/[.!?;:—]/)) {
        let run = [];
        for (const word of sentence.match(WORD_RE) || []) {
            if (isNameWord(word)) {
                run.push(word);
                continue;
            }
            if (run.length >= 2) runs.push(run);
            run = [];
        }
        if (run.length >= 2) runs.push(run);
    }
    return runs;
}
const inOrder = (run, words) => words.some((_, i) => run.every((w, j) => words[i + j] === w));

// The page an internal href names, as a source file: a directory URL, the
// authored .html form, or the clean form the Worker redirects to.
function sourceFile(href) {
    const p = href.split('#')[0].split('?')[0];
    const rel = p.endsWith('/') ? p + 'index.html' : (p.endsWith('.html') ? p : p + '.html');
    return path.join(SRC, rel);
}
function cleanTitle(file) {
    if (!fs.existsSync(file)) return null;
    const fm = fs.readFileSync(file, 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/);
    const m = fm && fm[1].match(/^title:[ \t]*(.+?)[ \t]*$/m);
    return m ? m[1].replace(/\s+—\s+controlsfreak\.dev\s*$/, '') : null;
}

// Every landing and topic hub: html/index.html and each top-level
// directory's index.html.
const landings = ['/'].concat(fs.readdirSync(SRC, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith('_')
        && fs.existsSync(path.join(SRC, e.name, 'index.html')))
    .map((e) => `/${e.name}/`)
    .sort());

test('link text that names a page on the landings and hubs is in that page\'s title', () => {
    expect(landings, 'sanity: the Practice landing is among the pages read').toContain('/practice/');

    const offenders = [];
    const exemptSeen = new Set();
    const checked = [];
    for (const url of landings) {
        const html = fs.readFileSync(path.join(SITE, url, 'index.html'), 'utf8').replace(COMMENT_RE, ' ');
        const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/);
        expect(main, `sanity: ${url} has a <main>`).not.toBeNull();
        for (const [, attrs, inner] of main[1].matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)) {
            const href = (attrs.match(/\shref="([^"]*)"/) || [])[1];
            if (!href || !href.startsWith('/')) continue;
            const classes = ((attrs.match(/\sclass="([^"]*)"/) || [])[1] || '').split(/\s+/);
            const exempt = classes.find((c) => EXEMPT_CLASSES.has(c));
            if (exempt) {
                exemptSeen.add(exempt);
                continue;
            }
            const text = decode(inner.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
            const title = cleanTitle(sourceFile(href));
            const titleWords = title === null ? [] : title.match(WORD_RE) || [];
            for (const run of nameRuns(text)) {
                checked.push({ url, href });
                if (!inOrder(run, titleWords)) {
                    offenders.push(`  ${url}: "${text}" → ${href}: "${run.join(' ')}" is not in `
                        + (title === null ? 'any page title (no source page or no title)' : `the title "${title}"`));
                }
            }
        }
    }

    // The #191 anchor must still be one this reads, or the guard has gone
    // hollow (a changed anchor shape, a changed run rule). Matched by where
    // it points, so the page's name is not written here.
    expect(checked.some((c) => c.url === '/practice/' && c.href === '/practice/surviving-first-months.html'),
        'sanity: the Practice landing\'s in-prose link of codebase-issues #191 is checked').toBe(true);
    for (const cls of EXEMPT_CLASSES.keys()) {
        expect(exemptSeen.has(cls), `the exemption for class "${cls}" still matches an anchor`).toBe(true);
    }
    expect(offenders, 'link text that names a page must be in that page\'s title').toEqual([]);
});
