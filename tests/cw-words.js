// Not a spec. The words the wiring simulator's page does not have, and the
// readers that find them in a script's source. controller-wiring.spec.js scans
// what the page prints and the source of its scripts, cw-jobs.spec.js the words
// of the jobs.

// Each would promise or hint at something the page does not have. Each is
// whole: it may not touch a letter, a digit, an underscore or a hyphen.
const WORDS = ['mock-up', 'does nothing yet', 'level', 'meter', 'layout test', 'sample text'];
const anyOf = (words) => new RegExp('(?<![\\w-])(?:' + words.join('|') + ')(?![\\w-])', 'i');

// Every string literal of a script, comments left out.
function literals(js) {
    const found = [];
    for (let i = 0; i < js.length; i++) {
        const two = js.slice(i, i + 2);
        if (two === '//') i = js.indexOf('\n', i);
        else if (two === '/*') i = js.indexOf('*/', i) + 1;
        else if ('\'"`'.includes(js[i])) {
            let end = i + 1;
            while (js[end] !== js[i]) end += js[end] === '\\' ? 2 : 1;
            found.push(js.slice(i + 1, end));
            i = end;
        }
    }
    return found;
}

// The JOBS literal of cw-program-host.js.
const JOBS_LITERAL = /\n {4}const JOBS = deepFreeze\(\{[\s\S]*?\n {4}\}\);/;

function jobsLiteral(host) {
    const found = host.match(JOBS_LITERAL);
    if (!found) throw new Error('the host has no JOBS literal');
    return found[0];
}

module.exports = { WORDS, anyOf, literals, jobsLiteral };
