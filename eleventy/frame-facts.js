// frame-facts.js — the `frameFacts` transform: what a page says about
// itself, read off its own rendered HTML and written into the v4 frame.
//
// Registered from .eleventy.js AFTER the `gloss` transform, so nothing
// written here is re-scanned by the gloss checks and the gloss panels at
// the end of <body> are outside the span this reads. It lives in its own
// module, apart from the filters and guards in .eleventy.js, because it
// brings a tokenizer of its own.
//
// ── Why a transform, and not a script in the browser ─────────────────────
// The facts sit in the view strip and in the lesson's pane, above the
// fold. Filled at run time they would repaint after load on every lesson,
// and with scripts off the pane would be empty. Read at build time they
// are also the same number for every visitor and every spec, and a lesson
// heading with no id fails the build here instead of becoming a silently
// generated public anchor.
//
// ── Which pages ──────────────────────────────────────────────────────────
// The page KIND is read from the body class the layout wrote (FRAME_KINDS
// in .eleventy.js is the only place a kind is decided):
//   wk-lesson                       everything below
//   wk-toolpage, wk-quiz, wk-sim    the tag fact only
//   any other kind                  untouched
//
// ── The placeholders ─────────────────────────────────────────────────────
// The partials leave HTML comments where a body-derived fact goes; this
// transform replaces each one, so none reaches a served page.
//   <!--cf-frame:facts-->    frame-view.njk, in span.wk-view-right
//       lesson:           <span>about N min</span><span>N parts</span>
//                         <span>N diagrams</span>   (a zero count is left out)
//       tool, quiz, sim:  <span>TAG</span>, the text of the page's first
//                         .tool-tag; nothing when the page has no tag
//   <!--cf-frame:minutes-->  frame-dock.njk, the pane head's "about N min"
//   <!--cf-frame:outline-->  frame-dock.njk, the <li> rows of the outline
//   <!--cf-frame:related-->  frame-dock.njk, the pane's Related block
//                            (div.wk-dock-rel) after its divider
//                            (div.wk-sash#wk-sash-dock, the line between
//                            the outline and the Related pane: see
//                            frame-dock.njk), or nothing when the page has
//                            no related links to list
//
// ── What a lesson's body gains ───────────────────────────────────────────
//   <main data-parts="N" id="main" style="counter-reset: wkpart 0 wktotal N">
//       N is the part count. lessons.css counts h2.subhead up in `wkpart`
//       and prints "part n of N". The reset is on <main>, not on a
//       .tool-body, because a lesson may have more than one .tool-body.
//       data-parts says the same number to a selector, which a counter
//       cannot: the sheet leaves "part 1 of 1" off a one-part lesson.
//   <div class="wk-fig-head" id="wk-fig-K">glyph <b>Diagram</b>
//       <span>CAPTION</span></div>
//       inserted before the K-th figure (before its box, for a boxed
//       figure: see What counts); the caption is the figure's own
//       <title>. With more than one figure on the page the word is
//       "Diagram K". The figure's <svg> also gains the class `wk-fig`, so
//       the lesson sheet can treat every figure alike whatever its own
//       class is.
//
// ── What counts ──────────────────────────────────────────────────────────
//   part     an h2.subhead that is a DIRECT child of a div.tool-body
//            inside <main>, in document order. Every one counts,
//            including a closing "what this page left out" heading.
//   figure   an <svg> that is a DIRECT child of a div.tool-body inside
//            <main>, whatever its class; and an <svg role="img"> that is
//            the only <svg> child of a div.bal-valve-fig that is itself a
//            direct child of a div.tool-body (the balancing lesson's valve
//            drawings, each boxed with its own caption line). Such a
//            figure's strip goes before its box, not inside it. Any other
//            <svg> inside a widget, a callout or a table is that block's
//            business, not a figure.
//   minutes  the words of <main> up to its related links, without
//            comments, <svg>, <script>, <style> and tags, at 230 words a
//            minute, never less than 1.
//
// ── What fails the build ─────────────────────────────────────────────────
// Per page, every problem is collected and then thrown as one error:
//   • a part heading with no id, or two part headings sharing one
//   • an h2.subhead inside <main> that is NOT a direct child of a
//     div.tool-body (the outline could not place it; it also catches an
//     unclosed tag above it, which would otherwise drop a part silently)
//   • a page that already uses an id this transform writes (wk-fig-K),
//     or whose <main> already carries data-parts
//   • a missing or repeated placeholder, or a missing <main id="main">
//   • an icon key with no drawing (the `frameIcon` helper throws)
"use strict";

const PLACEHOLDER = (name) => `<!--cf-frame:${name}-->`;
const WORDS_PER_MINUTE = 230;

// Elements with no end tag, and elements whose content is not markup.
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
const RAW = new Set(["script", "style", "textarea"]);
// End tags an author may leave out, as a browser reads them: a start tag
// in the first set closes a <p> still open above it, an <li> closes the
// <li> before it, and a <dd> or <dt> the one before it. The search for
// the element to close stops at a SCOPE boundary. Other omitted end tags
// (table rows and cells, <option>) are not modelled.
const CLOSES_P = new Set(["address", "article", "aside", "blockquote", "details", "div", "dl", "fieldset", "figcaption", "figure", "footer", "form", "h1", "h2", "h3", "h4", "h5", "h6", "header", "hgroup", "hr", "main", "menu", "nav", "ol", "p", "pre", "section", "table", "ul"]);
const SCOPE = new Set(["button", "td", "th", "caption", "table", "svg", "foreignobject", "object", "template"]);
const TAG_RE = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;

// Walk the tags of html[from, to) keeping the stack of open elements, and
// call onOpen(el, parent) for each start tag. `el` is { name, attrs, cls,
// id, start, openEnd }. An end tag that matches nothing open is ignored;
// one that matches an element further up closes everything above it.
// It is a tokenizer, not an HTML parser (the build has none and this
// module adds no dependency): it reads the well-formed markup the site's
// templates write, plus the omitted end tags listed above.
function walkElements(html, from, to, onOpen) {
    const stack = [];
    const lower = html.toLowerCase();
    TAG_RE.lastIndex = from;
    let m;
    while ((m = TAG_RE.exec(html)) !== null && m.index < to) {
        if (m[0].startsWith("<!--")) continue;
        const name = m[2].toLowerCase();
        if (m[1]) {
            let i = stack.length - 1;
            while (i >= 0 && stack[i].name !== name) i--;
            if (i >= 0) stack.length = i;
            continue;
        }
        // Close what this start tag closes by its mere arrival.
        const implied = (targets, walls) => {
            for (let i = stack.length - 1; i >= 0; i--) {
                if (targets.includes(stack[i].name)) { stack.length = i; return; }
                if (SCOPE.has(stack[i].name) || walls.includes(stack[i].name)) return;
            }
        };
        if (CLOSES_P.has(name)) implied(["p"], []);
        if (name === "li") implied(["li"], ["ul", "ol"]);
        else if (name === "dd" || name === "dt") implied(["dd", "dt"], ["dl"]);
        const attrs = m[3];
        const cls = (/\bclass="([^"]*)"/.exec(attrs) || [null, ""])[1].split(/\s+/).filter(Boolean);
        const id = (/\bid="([^"]*)"/.exec(attrs) || [null, null])[1];
        const el = { name, attrs, cls, id, start: m.index, openEnd: m.index + m[0].length };
        onOpen(el, stack[stack.length - 1] || null);
        if (VOID.has(name) || /\/\s*$/.test(attrs)) continue;
        if (RAW.has(name)) {
            const close = lower.indexOf(`</${name}`, TAG_RE.lastIndex);
            if (close < 0) break;
            TAG_RE.lastIndex = close;
        }
        stack.push(el);
    }
}

const textOf = (markup) => markup.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// Replace one placeholder. Exactly one copy must be there.
function fill(html, name, value, offenders) {
    const mark = PLACEHOLDER(name);
    const count = html.split(mark).length - 1;
    if (count !== 1) {
        offenders.push(`  ${mark} appears ${count} times in the rendered page; the frame's partials must write it exactly once`);
        return html;
    }
    return html.replace(mark, () => value);
}

// The <main id="main"> start tag and the end of its content.
function findMain(html, offenders) {
    const opens = [...html.matchAll(/<main\b[^>]*\bid="main"[^>]*>/g)];
    if (opens.length !== 1) {
        offenders.push(`  the page has ${opens.length} <main id="main"> start tags; exactly one is needed`);
        return null;
    }
    const open = opens[0];
    const end = html.indexOf("</main>", open.index);
    if (end < 0) {
        offenders.push("  <main id=\"main\"> is never closed");
        return null;
    }
    return { start: open.index, openEnd: open.index + open[0].length, tag: open[0], end };
}

// The first .tool-tag's text, for the view strip of a tool, quiz or
// simulator page. No tag (some pages have none) means no fact.
function tagFact(html, main) {
    let tag = null;
    walkElements(html, main.openEnd, main.end, (el) => {
        if (tag !== null || !el.cls.includes("tool-tag")) return;
        const close = html.indexOf(`</${el.name}>`, el.openEnd);
        if (close > 0) tag = textOf(html.slice(el.openEnd, close));
    });
    return tag ? `<span>${tag}</span>` : "";
}

// Everything a lesson says about itself.
function readLesson(html, main, offenders) {
    const parts = [];
    const figures = [];
    const boxes = new Set();   // the div.bal-valve-fig boxes that sit directly in a .tool-body
    walkElements(html, main.openEnd, main.end, (el, parent) => {
        const inBody = parent !== null && parent.name === "div" && parent.cls.includes("tool-body");
        if (el.name === "div" && inBody && el.cls.includes("bal-valve-fig")) {
            el.svgs = 0;
            boxes.add(el);
        }
        if (el.name === "h2" && el.cls.includes("subhead")) {
            const close = html.indexOf("</h2>", el.openEnd);
            const title = close > 0 ? textOf(html.slice(el.openEnd, close)) : "";
            if (!inBody) {
                offenders.push(`  <h2 class="subhead"> "${title}" is not a direct child of a <div class="tool-body">, so the outline cannot place it (or a tag above it is never closed)`);
                return;
            }
            if (!el.id) {
                offenders.push(`  <h2 class="subhead"> "${title}" has no id; a part of a lesson needs one for the outline to link to (kebab-case of the heading, unique on the page)`);
                return;
            }
            if (parts.some((p) => p.id === el.id)) {
                offenders.push(`  two part headings share id="${el.id}"`);
                return;
            }
            parts.push({ id: el.id, title, at: el.start });
        } else if (el.name === "svg" && (inBody || boxes.has(parent))) {
            const box = inBody ? null : parent;
            if (box) box.svgs++;
            if (box && !/\brole="img"/.test(el.attrs)) return;
            const close = html.indexOf("</svg>", el.openEnd);
            const inner = close > 0 ? html.slice(el.openEnd, close) : "";
            const caption = /<title\b[^>]*>([\s\S]*?)<\/title>/.exec(inner);
            // start: where the strip goes; svgStart to openEnd: the tag that is marked
            figures.push({ start: box ? box.start : el.start, svgStart: el.start, openEnd: el.openEnd, box, attrs: el.attrs, cls: el.cls, caption: caption ? textOf(caption[1]) : "" });
        }
    });
    // A box with more than one drawing in it is not one figure.
    for (let i = figures.length - 1; i >= 0; i--) if (figures[i].box && figures[i].box.svgs !== 1) figures.splice(i, 1);

    const related = html.indexOf('<aside class="related-links"', main.openEnd);
    const proseEnd = related > 0 && related < main.end ? related : main.end;
    const words = html.slice(main.openEnd, proseEnd)
        .replace(/<!--[\s\S]*?-->/g, " ")
        .replace(/<(svg|script|style)\b[\s\S]*?<\/\1>/g, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/&nbsp;/g, " ")
        .split(/\s+/).filter(Boolean).length;

    figures.forEach((fig, i) => {
        fig.n = i + 1;
        fig.id = `wk-fig-${fig.n}`;
        fig.word = figures.length > 1 ? `Diagram ${fig.n}` : "Diagram";
        if (html.includes(`id="${fig.id}"`)) offenders.push(`  the page already uses id="${fig.id}"; the wk-fig-<n> ids belong to the build`);
    });

    return { parts, figures, words, minutes: Math.max(1, Math.round(words / WORDS_PER_MINUTE)) };
}

// The page's own related links, as the pane's second block. A link the
// pane already shows as its "Test yourself" row is left out, and so is a
// group that this leaves empty.
function relatedBlock(html, main, frameIcon, frameIcons) {
    const start = html.indexOf('<aside class="related-links"', main.openEnd);
    if (start < 0 || start > main.end) return "";
    const end = html.indexOf("</aside>", start);
    if (end < 0) return "";
    const quiz = /<a\b[^>]*\bid="wk-dock-quiz"[^>]*>/.exec(html);
    const quizHref = quiz ? (/\bhref="([^"]*)"/.exec(quiz[0]) || [null, null])[1] : null;
    const iconFor = (href) => {
        if (frameIcons.guide[href]) return frameIcons.guide[href];
        const section = (/^\/([a-z-]+)\//.exec(href) || [null, ""])[1];
        return frameIcons.page[section] || frameIcons.section[section] || frameIcons.section.guides;
    };
    let count = 0;
    let body = "";
    const aside = html.slice(start, end);
    for (const group of aside.matchAll(/<h2 class="related-label">([\s\S]*?)<\/h2>\s*<ul>([\s\S]*?)<\/ul>/g)) {
        const links = [...group[2].matchAll(/<a href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].filter((a) => a[1] !== quizHref);
        if (!links.length) continue;
        count += links.length;
        body += `<p class="wk-dock-rel-h">${textOf(group[1])}</p>`
            + links.map((a) => `<a href="${a[1]}">${frameIcon(iconFor(a[1]))}<span>${textOf(a[2])}</span></a>`).join("");
    }
    if (!count) return "";
    // The divider between the outline above and this pane: frame-dock.njk
    // says what it is, lessons.css draws it, scripts/frame-lesson.js wires it.
    return '<div class="wk-sash" id="wk-sash-dock" role="separator" aria-orientation="horizontal" tabindex="0" aria-label="This lesson and Related panes: resize" aria-controls="wk-outline" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50" hidden></div>'
        + '<div class="wk-dock-rel">'
        + `<div class="wk-pane-head">${frameIcon("glyph:list", "wk-g")}<b>Related</b><span class="wk-pane-meta">${plural(count, "page")}</span></div>`
        + `<div class="wk-dock-rel-body">${body}</div>`
        + "</div>";
}

function lessonFacts(html, main, frameIcon, frameIcons, offenders) {
    const lesson = readLesson(html, main, offenders);
    const { parts, figures } = lesson;

    // Read the related links before the body is edited: the block is
    // built from the page as the templates rendered it.
    const related = relatedBlock(html, main, frameIcon, frameIcons);

    // The outline: one row per part, and under a part one row per figure
    // that sits in it (a figure above the first part comes first).
    const row = (href, n, label, extra) => `<li class="nt-leaf" style="--d:0"><a class="nt-row${extra}" href="#${href}"${n ? ` data-part="${n}"` : ""}>`
        + (n ? `<span class="wk-ol-n">${n}</span>` : `<span class="wk-ol-n wk-ol-fig">${frameIcon("glyph:figure")}</span>`)
        + `<span class="nt-lbl">${label}</span></a></li>`;
    const figureRows = (from, to) => figures.filter((f) => f.start >= from && f.start < to).map((f) => row(f.id, 0, f.word, " wk-ol-sub")).join("");
    let outline = figureRows(main.openEnd, parts.length ? parts[0].at : main.end);
    parts.forEach((part, i) => {
        outline += row(part.id, i + 1, part.title, "");
        outline += figureRows(part.at, i + 1 < parts.length ? parts[i + 1].at : main.end);
    });

    // Edit the body from the end backwards, so every index recorded above
    // still points at the same characters when its turn comes.
    let out = html;
    for (let i = figures.length - 1; i >= 0; i--) {
        const fig = figures[i];
        const lineStart = out.lastIndexOf("\n", fig.start) + 1;
        const indent = /^[ \t]*$/.test(out.slice(lineStart, fig.start)) ? out.slice(lineStart, fig.start) : "";
        const strip = `<div class="wk-fig-head" id="${fig.id}">${frameIcon("glyph:figure")}<b>${fig.word}</b>`
            + (fig.caption ? `<span>${fig.caption}</span>` : "") + `</div>\n${indent}`;
        const openTag = out.slice(fig.svgStart, fig.openEnd);
        const marked = /\bclass="/.test(openTag)
            ? openTag.replace(/\bclass="([^"]*)"/, (all, cls) => `class="${cls} wk-fig"`)
            : openTag.replace(/^<svg\b/, '<svg class="wk-fig"');
        out = out.slice(0, fig.start) + strip + out.slice(fig.start, fig.svgStart) + marked + out.slice(fig.openEnd);
    }
    const counters = `counter-reset: wkpart 0 wktotal ${parts.length}`;
    if (/\bdata-parts=/.test(main.tag)) offenders.push("  <main> already carries data-parts; that attribute belongs to the build");
    const mainTag = (/\bstyle="/.test(main.tag)
        ? main.tag.replace(/\bstyle="([^"]*)"/, (all, css) => `style="${css.replace(/;?\s*$/, "")}; ${counters}"`)
        : main.tag.replace(/>$/, ` style="${counters}">`)
    ).replace(/^<main\b/, `<main data-parts="${parts.length}"`);
    out = out.slice(0, main.start) + mainTag + out.slice(main.openEnd);

    const facts = `<span>about ${lesson.minutes} min</span>`
        + (parts.length ? `<span>${plural(parts.length, "part")}</span>` : "")
        + (figures.length ? `<span>${plural(figures.length, "diagram")}</span>` : "");
    out = fill(out, "facts", facts, offenders);
    out = fill(out, "minutes", `about ${lesson.minutes} min`, offenders);
    out = fill(out, "outline", outline, offenders);
    out = fill(out, "related", related, offenders);
    return out;
}

// frameIcon(key, cls, size) and the frameIcons data are handed in by
// .eleventy.js, which owns both.
module.exports = function registerFrameFacts(eleventyConfig, { frameIcon, frameIcons }) {
    eleventyConfig.addTransform("frameFacts", function (content, outputPath) {
        const out = (this.page && this.page.outputPath) || outputPath;
        if (typeof out !== "string" || !out.endsWith(".html")) return content;
        const body = /<body class="wk (wk-[a-z]+)/.exec(content);
        const kind = body ? body[1] : null;
        if (kind !== "wk-lesson" && kind !== "wk-toolpage" && kind !== "wk-quiz" && kind !== "wk-sim") return content;

        const inputPath = (this.page && this.page.inputPath) || out;
        const offenders = [];
        let result = content;
        const main = findMain(content, offenders);
        if (main) {
            result = kind === "wk-lesson"
                ? lessonFacts(content, main, frameIcon, frameIcons, offenders)
                : fill(content, "facts", tagFact(content, main), offenders);
        }
        if (offenders.length) {
            throw new Error(
                `frameFacts: ${inputPath} cannot be given its frame facts `
                + `(what counts and what is written is in the header of eleventy/frame-facts.js):\n${offenders.join("\n")}`
            );
        }
        return result;
    });
};
