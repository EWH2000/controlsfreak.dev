// Not a spec. The words the wiring simulator's page does not have, and the
// readers that find them in a script's source. controller-wiring.spec.js scans
// what the page can print today, cw-jobs.spec.js the words of the jobs.

// Each would promise or hint at something the page does not have. Each is
// whole: it may not touch a letter, a digit, an underscore or a hyphen.
const WORDS = ['mock-up', 'does nothing yet', 'job', 'commissioning', 'ready', 'kill power', 'level', 'meter',
    'layout test', 'free bench', 'no check yet', 'check\\s+\\d+'];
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

// The JOBS literal of cw-program-host.js, and the two kinds of part in it that
// are found by their indentation: one job's entry, and the `text` inside one.
const JOBS_LITERAL = /\n {4}const JOBS = deepFreeze\(\{[\s\S]*?\n {4}\}\);/;
const ENTRY = /\n {8}'([\w-]+)': \{[\s\S]*?\n {8}\},/g;
const TEXT = /\n {12}text: \{[\s\S]*?\n {12}\},/;

function jobsLiteral(host) {
    const found = host.match(JOBS_LITERAL);
    if (!found) throw new Error('the host has no JOBS literal');
    return found[0];
}

// The host's source less what a page with the free bench alone never paints:
// the `text` of `shown`, the job whose host is the free bench, and every other
// job's whole entry. `cut` names what was taken out.
function lessUnpainted(host, shown) {
    const cut = [];
    const jobs = jobsLiteral(host).replace(ENTRY, (entry, key) => {
        if (key !== shown) { cut.push(key); return ''; }
        return entry.replace(TEXT, () => { cut.push(key + ' text'); return ''; });
    });
    return { source: host.replace(JOBS_LITERAL, () => jobs), cut };
}

module.exports = { WORDS, anyOf, literals, jobsLiteral, lessUnpainted };
