// A page's category lives in two places (codebase-issues #92): the
// `category` frontmatter of the page, which files it under a row of the
// nav dropdown (NAV_CATEGORIES in .eleventy.js), and the `category` of its
// navCard() call on the section landing, which files its card under a
// filter chip. navCategoryGuard checks the frontmatter against
// NAV_CATEGORIES and nothing else, so a card moved to another chip, or a
// page moved to another dropdown row, could leave the two disagreeing with
// a green build. This spec reads both from the source and holds them
// together on the Tools, Education and Practice landings. Simulators have
// no NAV_CATEGORIES entry and their cards' categories live on the landing
// alone, so there is nothing to tie there.
//
// What this adds to its neighbours: landing-completeness.spec.js checks
// that every page in a section has a card (by href), and
// landing-chip-counts.spec.js that each chip's count equals the cards its
// click shows. Neither reads a page's `category` frontmatter, so a card
// filed under one chip while its page sits in another dropdown row passes
// both.
//
// Education is the one landing where the two keys differ by design: its
// cards keep granular keys (control, drives, ...) that a catch-all chip
// gathers, while their pages carry that chip's key. The landing's own
// filter script says which keys a catch-all gathers
// (`slug === '<chip>' ? <SET>.has(cat) : cat === slug`, with
// `const <SET> = new Set([...])`); this spec reads that expression and that
// Set from the landing's source rather than keeping a copy here, and the
// Education landing must have one. Every other key is compared as it
// stands, as on the other two landings.
//
// Pure Node over the source, no browser and no build: the `page` fixture
// is deliberately unused, as in landing-completeness.spec.js.

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { test, expect } = require('@playwright/test');

const SRC = path.join(__dirname, '..', 'html');

// One navCard({ ... }) call; its fields are read one per line below, the
// shape every landing writes them in.
const CALL_RE = /navCard\(\{([\s\S]*?)\}\)/g;
const field = (body, key) => {
    const m = body.match(new RegExp(`^\\s*${key}:\\s*(['"])(.*?)\\1`, 'm'));
    return m ? m[2] : null;
};
const frontmatterCategory = (file) => {
    const fm = fs.readFileSync(file, 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/);
    const m = fm && fm[1].match(/^category:[ \t]*['"]?([^'"\r\n]*?)['"]?[ \t]*$/m);
    return m ? m[1] : null;
};

// The catch-all chips a landing's filter script defines: chip slug → the
// card keys it gathers. Empty on a landing whose filter compares a card's
// key with the chip as it stands.
function catchAlls(src) {
    const out = new Map();
    for (const [, chip, setName] of src.matchAll(/slug === '([a-z-]+)' \? ([A-Za-z_$][\w$]*)\.has\(cat\)/g)) {
        const decl = src.match(new RegExp(`const ${setName.replace(/\$/g, '\\$')} = new Set\\(\\[([^\\]]*)\\]\\)`));
        expect(decl, `the filter script declares ${setName}`).not.toBeNull();
        const keys = [...decl[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
        expect(keys.length, `${setName} gathers at least one card key`).toBeGreaterThan(0);
        out.set(chip, new Set(keys));
    }
    return out;
}

for (const section of ['tools', 'education', 'practice']) {
    test(`${section}/ landing: each card's category agrees with its page's frontmatter`, () => {
        const src = fs.readFileSync(path.join(SRC, section, 'index.html'), 'utf8');
        const calls = [...src.matchAll(CALL_RE)].map((m) => m[1]);
        // A change to the macro's call shape must not turn this into a
        // silent pass: every navCard( on the landing is a call read here.
        expect(calls.length, `sanity: ${section} landing yielded navCard() calls`).toBeGreaterThan(0);
        expect(calls.length, 'every navCard( on the landing is parsed as a call')
            .toBe((src.match(/navCard\(/g) || []).length);

        const gathers = catchAlls(src);
        if (section === 'education') {
            expect(gathers.size, 'the Education landing\'s filter script defines its catch-all chip').toBeGreaterThan(0);
        }
        const chipOf = (key) => {
            for (const [chip, keys] of gathers) if (keys.has(key)) return chip;
            return key;
        };

        const offenders = [];
        let checked = 0;
        for (const body of calls) {
            const href = field(body, 'href');
            const card = field(body, 'category');
            expect(href, `a card on /${section}/ has an href`).toBeTruthy();
            expect(card, `${href}: the card has a category`).toBeTruthy();
            const file = path.join(SRC, href.split('#')[0]);
            expect(fs.existsSync(file), `${href}: the card's page exists in html/`).toBe(true);
            // A card for a page in another section files that page under
            // this landing's chips only; its nav row belongs to its own
            // section, so there is nothing to compare.
            if (!href.startsWith(`/${section}/`)) continue;
            const page = frontmatterCategory(file);
            checked++;
            if (chipOf(card) !== page) {
                offenders.push(`  ${href}: card category "${card}"`
                    + (chipOf(card) !== card ? ` (chip "${chipOf(card)}")` : '')
                    + `, page frontmatter category "${page}"`);
            }
        }
        expect(checked, `sanity: ${section} landing cards pages of its own section`).toBeGreaterThan(0);
        expect(offenders, `a card's category on /${section}/, read through any catch-all chip, must be its page's category frontmatter`).toEqual([]);
    });
}
